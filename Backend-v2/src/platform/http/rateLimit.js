import rateLimit, { MemoryStore } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { logger } from '../logger/logger.js';

/**
 * Rate limiting.
 *
 * ONE STORE, TWO BACKENDS. The limiters count in memory until Redis is actually connected, then move
 * to Redis. In-memory counting is per PROCESS: every instance and every worker keeps its own tally, so
 * the real ceiling is the configured limit multiplied by the number of processes, and a restart resets
 * it. The store is created lazily because RedisStore's constructor fires an unawaited SCRIPT LOAD: made
 * at import time (before Redis connects) that promise rejects with nothing attached, which Node treats
 * as an unhandled rejection and kills the process on startup. If Redis fails mid-flight the limiter
 * drops back to memory rather than failing every request.
 *
 * KEYING. A purely IP-keyed limiter makes thousands of mobile subscribers behind one carrier NAT share a
 * bucket (mass false 429s in the evening) while an abusive client on its own IP stays under the limit.
 * So a request carrying a VERIFIED token is bucketed per user, and everything else per IP. The identity
 * is signature-checked, never just decoded: otherwise an attacker could invent tokens to get a fresh
 * bucket per request and have no limit at all. A forged token falls through to the IP bucket, so it is
 * never better than sending none.
 *
 * Limiters before authentication stay IP-keyed (the auth limiter also keys on the identifier being
 * targeted, so one NAT'd IP cannot lock out every real user behind it and one attacker cannot spray
 * across many numbers from a single IP).
 */

export class LazyRedisStore {
    constructor({ prefix, getRedis, log = logger, redisEnabled = true, memoryStore = new MemoryStore() }) {
        this.prefix = prefix;
        this.getRedis = getRedis;
        this.log = log;
        this.redisEnabled = redisEnabled;
        this.memoryStore = memoryStore;
        this.redisStore = null;
        this.redisStoreFailed = false;
        this.options = null;
    }

    init(options) {
        this.options = options;
        this.memoryStore.init(options);
    }

    active() {
        if (this.redisStore) return this.redisStore;
        if (this.redisStoreFailed || !this.redisEnabled) return this.memoryStore;
        const client = this.getRedis?.();
        if (!client || !client.isReady) return this.memoryStore;
        try {
            const store = new RedisStore({ prefix: this.prefix, sendCommand: (...args) => client.sendCommand(args) });
            // The constructor starts two SCRIPT LOADs and keeps their promises WITHOUT awaiting them. If Redis is
            // "ready" but fails at exactly that moment, nobody is listening yet and Node raises an unhandled
            // rejection (which can take the process down). The real error is thrown again from increment(), where
            // it is caught and the limiter falls back to memory; these catches only stop the early, orphaned one.
            for (const pending of [store.incrementScriptSha, store.getScriptSha]) pending?.catch?.(() => {});
            if (this.options) store.init(this.options);
            this.redisStore = store;
            this.log.info(`Rate limiter: using Redis store (${this.prefix})`);
            return store;
        } catch (err) {
            this.redisStoreFailed = true;
            this.log.warn(`Rate limiter: could not switch to Redis (${this.prefix}), staying on memory: ${err.message}`);
            return this.memoryStore;
        }
    }

    async increment(key) {
        try {
            return await this.active().increment(key);
        } catch (err) {
            if (this.redisStore) {
                // Redis was live and this call failed (a blip): fall back to memory instead of failing every request.
                this.redisStoreFailed = true;
                this.redisStore = null;
                this.log.warn(`Rate limiter: Redis error (${this.prefix}), falling back to memory: ${err.message}`);
                return this.memoryStore.increment(key);
            }
            throw err;
        }
    }

    async decrement(key) { return this.active().decrement(key); }
    async resetKey(key) { return this.active().resetKey(key); }
}

/**
 * An IP as a rate-limit key. IPv6 clients are routinely handed a whole /64, so keying on the full address
 * lets one host cycle through addresses and reset its bucket at will: collapse to the first four hextets.
 * IPv4 (including the ::ffff: mapped form) is used as it is.
 */
export const normaliseIp = (ip) => {
    if (!ip) return 'unknown';
    const raw = String(ip).replace(/^::ffff:/, '');
    if (!raw.includes(':')) return raw;
    return `${raw.split(':').slice(0, 4).join(':')}::/64`;
};

/** Key by the VERIFIED user when there is one, else by IP. Only safe AFTER authentication. */
export const identityKey = (req) => {
    const userId = req.user?.userId || req.user?.id || req.user?.sub;
    return userId ? `u:${userId}` : `ip:${normaliseIp(req.ip)}`;
};

/**
 * Payment webhooks must not be throttled by the per-IP limiter. They arrive from a few provider IPs and
 * are retried aggressively on a non-2xx: counting them against one bucket means a burst of legitimate
 * callbacks starts returning 429, the provider reads that as failure and retries harder, and payments
 * silently stop reconciling. HMAC signature verification is their real gate.
 */
const isWebhookPath = (req) => (req.originalUrl || req.url || '').includes('/payments/webhook');

/**
 * @param {object} deps
 * @param {object} deps.config           { isProd, rateLimit: { windowMinutes, max, authWindowMinutes, authMax, adminMax, userMax }, redis: { enabled } }
 * @param {() => object|null} deps.getRedis
 * @param {(token: string) => object} deps.verifyToken   throws on an invalid token
 */
export const createRateLimiters = ({ config, getRedis, verifyToken, log = logger }) => {
    const dev = !config.isProd && config.nodeEnv !== 'test';
    const rl = config.rateLimit;
    const store = (prefix) => new LazyRedisStore({ prefix, getRedis, log, redisEnabled: config.redis.enabled });
    const base = { standardHeaders: true, legacyHeaders: false, passOnStoreError: true }; // a failing store fails OPEN, never 500s all traffic

    // DISABLE_AUTH_LIMITS (development only, never production): no request is ever refused for being one too many.
    if (rl.authDisabled) {
        const open = (_req, _res, next) => next();
        return Object.fromEntries(['apiRateLimiter', 'webhookRateLimiter', 'authRateLimiter', 'sensitiveActionRateLimiter', 'realtimeRateLimiter', 'registrationRateLimiter'].map((k) => [k, open]));
    }

    /** The signature-checked identity on the request, or null. */
    const verifiedIdentity = (req) => {
        const header = req.headers?.authorization || '';
        if (!header.startsWith('Bearer ')) return null;
        try {
            const claims = verifyToken(header.slice(7).trim());
            const id = claims?.userId || claims?.id || claims?.sub || null;
            return id ? { id: String(id), role: String(claims?.role || '').toUpperCase() } : null;
        } catch {
            return null;
        }
    };

    // An admin screen is dozens of calls and a whole office shares one public IP, so a verified admin gets
    // their OWN, larger bucket. Not a hole: the identity is signature-checked, so the only way to get it is
    // to genuinely be an admin, and each admin is still bounded. The same for every signed-in user (a rider
    // polling every few seconds, a household on one Wi-Fi): only anonymous traffic is counted per IP.
    const general = rateLimit({
        ...base,
        windowMs: rl.windowMinutes * 60 * 1000,
        limit: (req) => {
            if (dev) return Math.max(rl.max, 2000);
            if (req.rateLimitWho?.role === 'ADMIN' || req.rateLimitWho?.role === 'SUPER_ADMIN') return rl.adminMax;
            if (req.rateLimitWho) return rl.userMax;
            return rl.max;
        },
        store: store('rl:api:'),
        keyGenerator: (req) => {
            const who = req.rateLimitWho;
            if (!who) return normaliseIp(req.ip);
            return who.role === 'ADMIN' || who.role === 'SUPER_ADMIN' ? `admin:${who.id}` : `user:${who.role || 'user'}:${who.id}`;
        },
        skip: isWebhookPath,
        message: { success: false, message: 'Too many requests, please try again later.' },
    });

    // The identity is resolved ONCE here and read by both the key and the limit, so the two can never disagree
    // (which would put an admin in one bucket and count them against another's ceiling).
    const apiRateLimiter = (req, res, next) => {
        req.rateLimitWho = verifiedIdentity(req);
        return general(req, res, next);
    };

    return {
        apiRateLimiter,

        /** A backstop against a runaway retry loop, not authentication. */
        webhookRateLimiter: rateLimit({
            ...base, windowMs: 60 * 1000, limit: 600, store: store('rl:webhook:'),
            keyGenerator: (req) => normaliseIp(req.ip),
            message: { success: false, message: 'Webhook rate limit exceeded.' },
        }),

        /** Auth routes (OTP, login, refresh). Pre-authentication: keyed by IP AND the identifier being targeted. */
        authRateLimiter: rateLimit({
            ...base, windowMs: rl.authWindowMinutes * 60 * 1000, limit: dev ? Math.max(rl.authMax, 100) : rl.authMax, store: store('rl:auth:'),
            keyGenerator: (req) => {
                const identifier = req.body?.phone || req.body?.email || req.body?.username || '';
                return `${normaliseIp(req.ip)}|${String(identifier).trim().toLowerCase()}`;
            },
            message: { success: false, message: 'Too many authentication attempts. Please try again later.' },
        }),

        /**
         * Money-moving and abuse-prone actions the generic limiter is too loose for: order creation, payment
         * verification, price calculation (a coupon-code oracle), wallet top-up. Behind authentication, so per
         * user: 30 per 5 minutes is a sane per-account ceiling but a hard outage if shared across an office NAT.
         */
        sensitiveActionRateLimiter: rateLimit({
            ...base, windowMs: 5 * 60 * 1000, limit: dev ? 300 : 30, store: store('rl:sensitive:'), keyGenerator: identityKey,
            message: { success: false, message: 'Too many attempts. Please slow down and try again in a few minutes.' },
        }),

        /** Driver location pings and order-status polling: every few seconds per session by design. */
        realtimeRateLimiter: rateLimit({
            ...base, windowMs: 60 * 1000, limit: dev ? 1000 : 120, store: store('rl:realtime:'), keyGenerator: identityKey,
            message: { success: false, message: 'Too many realtime updates. Please slow down.' },
        }),

        /** Restaurant / rider signup with files: rare for a real user, attractive for spam. Pre-auth, so IP only. */
        registrationRateLimiter: rateLimit({
            ...base, windowMs: 60 * 60 * 1000, limit: dev ? 100 : 10, store: store('rl:register:'),
            keyGenerator: (req) => normaliseIp(req.ip),
            message: { success: false, message: 'Too many registration attempts. Please try again later.' },
        }),
    };
};
