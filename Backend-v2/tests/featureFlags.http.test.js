import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startAdminApp } from './helpers/adminHarness.js';
import { flagForPath, clearFeatureFlagsCache } from '../src/core/settings/featureFlags.js';

/** Master > Feature flags: only the developer admin may read or change them; a module switched off answers 404 everywhere. */
describe('feature flags (real app)', () => {
    let app; let dev; let sa;
    before(async () => { app = await startAdminApp(); }, { timeout: 180000 });
    after(async () => { await app?.stop(); });
    beforeEach(async () => {
        await app.db.clear();
        clearFeatureFlagsCache(); // the flags are cached in this process; the cleared database must not be hidden behind it
        dev = await app.superAdmin({ isDeveloper: true });
        sa = await app.superAdmin();
    });
    const flags = (token) => app.call('GET', '/platform/feature-flags', { token });
    const save = (token, body) => app.call('PATCH', '/platform/feature-flags', { token, body });

    test('all on at first; only the developer admin can read or change them', async () => {
        const r = await flags(dev.token);
        assert.equal(r.status, 200, r.text);
        assert.deepEqual(r.body.data.flags, { food: true, taxi: true, qc: true, services: true });
        assert.equal((await flags(sa.token)).status, 403);
        assert.equal((await save(sa.token, { taxi: false })).status, 403);
        const sub = await app.makeAdmin({ permissions: ['*'] });
        assert.equal((await flags(sub.token)).status, 403);
        assert.equal((await flags(undefined)).status, 401);
        assert.deepEqual((await flags(dev.token)).body.data.flags, { food: true, taxi: true, qc: true, services: true });
    });

    test('isDeveloper comes back on /me and cannot be set through the API', async () => {
        assert.equal((await app.call('GET', '/platform/admins/me', { token: dev.token })).body.data.isDeveloper, true);
        assert.equal((await app.call('GET', '/platform/admins/me', { token: sa.token })).body.data.isDeveloper, false);
        await app.call('PATCH', '/auth/admin/profile', { token: sa.token, body: { name: 'X', isDeveloper: true } });
        assert.equal((await flags(sa.token)).status, 403);
    });

    test('a bad body is refused', async () => {
        assert.equal((await save(dev.token, { hotel: false })).status, 400);
        assert.equal((await save(dev.token, { taxi: 'no' })).status, 400);
    });

    test('a module switched off answers 404; switched on again it is back', async () => {
        assert.notEqual((await app.call('GET', '/taxi/health')).status, 404);
        assert.notEqual((await app.call('GET', '/qc/health')).status, 404);
        assert.notEqual((await app.call('GET', '/services/health')).status, 404);

        const r = await save(dev.token, { taxi: false, qc: false, services: false });
        assert.equal(r.status, 200, r.text);
        assert.deepEqual(r.body.data.flags, { food: true, taxi: false, qc: false, services: false });
        for (const p of ['/taxi/health', '/taxi/rides/x', '/qc/health', '/qc/restaurant/categories/public', '/services/health', '/services/catalog']) {
            assert.equal((await app.call('GET', p)).status, 404, p);
        }
        // the admin's own routes of a switched-off module are gone too
        assert.equal((await app.call('GET', '/taxi/admin/dashboard', { token: sa.token })).status, 404);

        await save(dev.token, { taxi: true, qc: true, services: true });
        assert.notEqual((await app.call('GET', '/taxi/health')).status, 404);
        assert.notEqual((await app.call('GET', '/qc/health')).status, 404);
        assert.notEqual((await app.call('GET', '/services/health')).status, 404);
    });

    test('food off: food-only routes 404, the shared /food routes keep working', async () => {
        assert.equal((await app.call('GET', '/food/restaurant/categories/public')).status, 200);
        assert.equal((await save(dev.token, { food: false })).status, 200);
        for (const p of ['/food/restaurant/categories/public', '/food/restaurant/restaurants', '/food/orders', '/food/delivery/me', '/food/dining/categories/public', '/food/search/unified?q=a', '/food/zones/public']) {
            assert.equal((await app.call('GET', p)).status, 404, p);
        }
        // admin sign-in, the admin panel and Master settings, public settings, the flags themselves
        const login = await app.call('POST', '/food/auth/admin/login', { body: { email: sa.admin.email, password: sa.password } });
        assert.equal(login.status, 200, login.text);
        assert.equal((await app.call('GET', '/platform/admins/me', { token: sa.token })).status, 200);
        assert.equal((await app.call('GET', '/platform/settings/profile', { token: sa.token })).status, 200);
        assert.equal((await app.call('GET', '/food/admin/business-settings/public')).status, 200);
        assert.equal((await app.call('GET', '/food/admin/fee-settings/public')).status, 200);
        assert.equal((await app.call('GET', '/food/showcase-items/public?module=taxi')).status, 200);
        assert.equal((await flags(dev.token)).status, 200);
        // the customer's own profile lives under /food/user and is shared with quick commerce: still there (asks for sign-in, not 404)
        assert.equal((await app.call('GET', '/food/user/profile')).status, 401);
    });

    test('app-config and the partner app configs carry the flags; a module off is off in enabledServices whatever the admin switch says', async () => {
        let c = (await app.call('GET', '/app-config')).body.data;
        assert.deepEqual(c.features, { food: true, taxi: true, qc: true, services: true });
        assert.deepEqual(c.enabledServices, { food: true, rides: true, dailyneeds: true, services: true });
        await save(dev.token, { food: false, taxi: false });
        c = (await app.call('GET', '/app-config')).body.data;
        assert.deepEqual(c.features, { food: false, taxi: false, qc: true, services: true });
        assert.deepEqual(c.enabledServices, { food: false, rides: false, dailyneeds: true, services: true });
        // the admin's own switch still turns a module that is on off
        await app.call('PATCH', '/platform/settings/profile', { token: sa.token, body: { customerApp: { enabledServices: { services: false } } } });
        assert.equal((await app.call('GET', '/app-config')).body.data.enabledServices.services, false);
        assert.deepEqual((await app.call('GET', '/partner-app/config')).body.data.features, { food: false, taxi: false, qc: true, services: true });
        assert.deepEqual((await app.call('GET', '/partner-app/delivery-config')).body.data.features, { food: false, taxi: false, qc: true, services: true });
    });
});

describe('flagForPath', () => {
    test('maps each module prefix; shared food paths are not gated', () => {
        assert.equal(flagForPath('/v1/taxi/rides'), 'taxi');
        assert.equal(flagForPath('/v1/taxi'), 'taxi');
        assert.equal(flagForPath('/v1/taxicab'), null);
        assert.equal(flagForPath('/v1/qc/user/profile'), 'qc');
        assert.equal(flagForPath('/v1/services/bookings'), 'services');
        assert.equal(flagForPath('/v1/food/restaurant/orders'), 'food');
        assert.equal(flagForPath('/v1/food/delivery/me'), 'food');
        for (const p of ['/v1/food/auth/admin/login', '/v1/food/auth/me', '/v1/food/user/profile', '/v1/food/admin/orders', '/v1/platform/settings', '/v1/food/chat/x', '/v1/food/notifications/inbox', '/v1/food/showcase-items/public', '/v1/app-config', '/v1/partner-app/config', '/v1/fcm-tokens/x', '/v1/food/payments/webhook', '/v1/food/restaurants-x']) {
            assert.equal(flagForPath(p), null, p);
        }
    });
});
