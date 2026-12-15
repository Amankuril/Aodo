import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestDb } from '../../../../tests/helpers/testDb.js';
import { Customer, ensureCustomerCode } from '../customer.model.js';

describe('customer number (AODO100001, ...)', () => {
    let db;
    before(async () => {
        db = await startTestDb();
        await Customer.init();
    }, { timeout: 180000 });
    after(async () => { await db?.stop(); });
    beforeEach(async () => { await db.clear(); });

    test('new customers get the next number, starting at AODO100001', async () => {
        const a = await Customer.create({ phone: '9300000001' });
        const b = await Customer.create({ phone: '9300000002' });
        assert.equal(a.customerCode, 'AODO100001');
        assert.equal(b.customerCode, 'AODO100002');
    });

    test('sign-ups at the same moment never share a number', async () => {
        const rows = await Promise.all(Array.from({ length: 20 }, (_, i) => Customer.create({ phone: `94000000${String(i).padStart(2, '0')}` })));
        assert.equal(new Set(rows.map((r) => r.customerCode)).size, 20);
    });

    test('an older account without a number gets one once, and keeps it', async () => {
        await Customer.collection.insertOne({ phone: '9300000009', createdAt: new Date() });
        const old = await Customer.findOne({ phone: '9300000009' }).lean();
        assert.equal(old.customerCode, undefined);
        const [x, y] = await Promise.all([ensureCustomerCode({ ...old }), ensureCustomerCode({ ...old })]);
        assert.match(x, /^AODO1\d{5}$/);
        assert.equal(x, y);
        assert.equal((await Customer.findById(old._id).lean()).customerCode, x);
        assert.equal(await ensureCustomerCode(await Customer.findById(old._id).lean()), x);
    });
});
