import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler } from '../../platform/http/asyncHandler.js';
import { sendResponse } from '../../platform/http/response.js';
import { ApiError } from '../../platform/errors/ApiError.js';
import { defineModule } from '../../platform/modules/defineModule.js';
import { requireRoles, ROLES } from '../auth/guards.js';
import { loadAdmin, need } from '../identity/adminGuard.js';
import { recordAudit } from '../audit/audit.js';
import { idempotency } from '../idempotency/idempotency.js';
import { events, EVENTS } from '../realtime/events.js';
import { Customer } from '../customers/customer.model.js';
import { fromPaise } from '../wallet/customerWallet.js';
import { Deposit, DepositMove, DepositOrder } from './deposit.models.js';
import { deposits as defaultDeposits, depositView, moveView, termsView } from './deposit.service.js';

/** Whole paise from a rupee amount with at most two decimals. */
const rupees = (label, min) => z.coerce.number({ message: `Enter ${label}` }).finite().min(min, `Enter ${label}, at least ₹${min}`).max(100_000, `Enter ${label}, at most ₹1,00,000`)
    .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, `Enter ${label} with at most two decimals`).transform((n) => Math.round(n * 100));
const settingsBody = z.object({
    enabled: z.boolean(), amount: rupees('the deposit amount', 1), spendStep: rupees('the spend amount', 1), releaseAmount: rupees('the release amount', 1),
    maxReleases: z.coerce.number().int('The cap must be a whole number').min(0).max(1000), // 0 = no cap
});
const releaseBody = z.object({ amount: rupees('the amount', 1), note: z.string().trim().max(300).optional().default('') });
const parse = (schema, body) => {
    const r = schema.safeParse(body ?? {});
    if (!r.success) throw ApiError.badRequest(r.error.issues[0].message);
    return r.data;
};
const idOf = (v) => {
    if (!mongoose.isValidObjectId(v)) throw ApiError.badRequest('Invalid customer id');
    return new mongoose.Types.ObjectId(String(v));
};
const ok = (res, data, message = 'OK') => sendResponse(res, 200, message, data);

/**
 * /v1/admin/deposits, with the `wallet` permission:
 *   GET /settings, PUT /settings { enabled, amount, spendStep, releaseAmount, maxReleases }   (rupees; for customers who pay from now on)
 *   GET /?status=active|due|waived&search=&page=&limit=
 *   GET /:userId      POST /:userId/release { amount, note }      POST /:userId/waive | /:userId/require
 */
export const createDepositAdminRouter = ({ deposits = defaultDeposits } = {}) => {
    const r = express.Router();
    const read = need('wallet');
    const write = need('wallet', 'write');
    const settingsView = (s) => ({ enabled: Boolean(s.enabled), ...termsView(s), updatedAt: s.updatedAt || null });

    r.get('/settings', read, asyncHandler(async (_req, res) => {
        const [s, rows, failed] = await Promise.all([
            deposits.settings(),
            Deposit.aggregate([{ $group: { _id: '$status', n: { $sum: 1 }, held: { $sum: '$balancePaise' }, released: { $sum: '$releasedPaise' } } }]),
            DepositOrder.countDocuments({ status: { $in: ['refund_failed', 'refunding'] } }),
        ]);
        const by = (k) => rows.find((x) => x._id === k);
        ok(res, { settings: settingsView(s), totals: { paid: by('active')?.n || 0, due: by('due')?.n || 0, waived: by('waived')?.n || 0, held: fromPaise(by('active')?.held), released: fromPaise(by('active')?.released), refundsToCheck: failed } });
    }));
    r.put('/settings', write, asyncHandler(async (req, res) => {
        const b = parse(settingsBody, req.body);
        const before = await deposits.settings();
        const s = await deposits.saveSettings({ enabled: b.enabled, amountPaise: b.amount, spendStepPaise: b.spendStep, releasePaise: b.releaseAmount, maxReleases: b.maxReleases }, req.admin.id);
        await recordAudit(req, 'deposit.settings', { entity: 'deposit_settings', entityId: 'main', before: settingsView(before), after: settingsView(s) });
        ok(res, { settings: settingsView(s) }, 'Deposit settings saved');
    }));

    const withCustomers = async (rows) => {
        const people = new Map((await Customer.find({ _id: { $in: rows.map((d) => d.userId) } }).select('name phone customerCode').lean()).map((c) => [String(c._id), c]));
        return rows.map((d) => {
            const c = people.get(String(d.userId)) || {};
            return { userId: String(d.userId), name: c.name || '', phone: /^\d/.test(c.phone || '') ? c.phone : '', customerCode: c.customerCode || '', createdAt: d.createdAt, ...depositView(d) };
        });
    };
    r.get('/', read, asyncHandler(async (req, res) => {
        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit)) || 20));
        const filter = ['active', 'due', 'waived'].includes(req.query.status) ? { status: req.query.status } : {};
        const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 60) : '';
        if (search) {
            const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            filter.userId = { $in: (await Customer.find({ $or: [{ name: re }, { phone: re }, { customerCode: re }] }).select('_id').limit(500).lean()).map((c) => c._id) };
        }
        const [rows, total] = await Promise.all([Deposit.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), Deposit.countDocuments(filter)]);
        ok(res, { deposits: await withCustomers(rows), pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
    }));

    const one = async (userId) => {
        const d = await Deposit.findOne({ userId }).lean();
        if (!d) throw ApiError.notFound('This customer has no deposit');
        const [[row], moves] = await Promise.all([withCustomers([d]), DepositMove.find({ userId }).sort({ createdAt: -1, _id: -1 }).limit(200).lean()]);
        return { deposit: row, history: moves.map((m) => ({ ...moveView(m), credited: m.credited })) };
    };
    r.get('/:userId', read, asyncHandler(async (req, res) => ok(res, await one(idOf(req.params.userId)))));
    // A double click on "Release" is one release.
    r.post('/:userId/release', write, idempotency({ implicitWindowMs: 10_000 }), asyncHandler(async (req, res) => {
        const id = idOf(req.params.userId);
        const b = parse(releaseBody, req.body);
        const m = await deposits.releaseManually(id, b.amount, { by: req.admin.id, note: b.note });
        await recordAudit(req, 'deposit.release', { entity: 'customer', entityId: String(id), meta: { amount: fromPaise(b.amount), note: b.note, moveId: String(m._id) } });
        ok(res, await one(id), `₹${fromPaise(b.amount)} moved to the customer's wallet`);
    }));
    for (const [path, waived, message] of [['waive', true, 'This customer can order without the deposit'], ['require', false, 'This customer has to pay the deposit']]) {
        r.post(`/:userId/${path}`, write, asyncHandler(async (req, res) => {
            const id = idOf(req.params.userId);
            await deposits.setWaived(id, waived);
            await recordAudit(req, `deposit.${path}`, { entity: 'customer', entityId: String(id) });
            ok(res, await one(id), message);
        }));
    }
    return r;
};

/**
 * The customer's side, signed in as a USER:
 *   GET /v1/deposit      POST /v1/deposit/order      POST /v1/deposit/verify { razorpayOrderId, razorpayPaymentId, razorpaySignature }
 */
export const createDepositModule = ({ deposits = defaultDeposits, bus = events } = {}) => {
    let off = null;
    return defineModule({
        name: 'deposit',
        mounts: ({ auth, limiters }) => {
            const me = express.Router();
            me.get('/', asyncHandler(async (req, res) => ok(res, await deposits.mine(req.user.userId))));
            me.post('/order', limiters.sensitiveActionRateLimiter, asyncHandler(async (req, res) => ok(res, await deposits.createOrder(req.user.userId), 'Payment started')));
            me.post('/verify', limiters.sensitiveActionRateLimiter, asyncHandler(async (req, res) => ok(res, await deposits.verify(req.user.userId, req.body || {}), 'Deposit paid')));
            // Food and Dailyneeds say when an order is delivered; rides, rentals and services call onSpend where they finish.
            off ??= bus.subscribe(async (e) => { if (e.type === EVENTS.ORDER_STATUS_CHANGED && e.payload?.to === 'delivered') await deposits.onSpend(e.payload.userId); });
            return [
                { path: '/v1/deposit', handlers: [auth.authenticate, requireRoles(ROLES.USER), me] },
                { path: '/v1/admin/deposits', handlers: [auth.authenticate, requireRoles(ROLES.ADMIN), loadAdmin, createDepositAdminRouter({ deposits })] },
            ];
        },
        jobs: [{ name: 'deposit-releases', everyMs: 5 * 60_000, runOnStart: true, run: () => deposits.sweep() }],
        onStop: () => { off?.(); off = null; },
    });
};
export const depositModule = createDepositModule();
