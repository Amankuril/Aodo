import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startAdminApp } from './helpers/adminHarness.js';
import { makeGateway } from './helpers/partnerHarness.js';
import { config } from '../src/platform/config/env.js';
import { createOtpService } from '../src/core/otp/otp.js';
import { createFoodModule } from '../src/verticals/food/food.module.js';
import { createDepositModule } from '../src/core/deposit/deposit.module.js';
import { createDeposits } from '../src/core/deposit/deposit.service.js';
import { Deposit, DepositMove, DepositOrder } from '../src/core/deposit/deposit.models.js';
import { Customer } from '../src/core/customers/customer.model.js';
import { credit, getBalance } from '../src/core/wallet/customerWallet.js';
import { CustomerWallet, CustomerWalletTransaction } from '../src/core/wallet/wallet.model.js';
import { LedgerEntry, accountBalance } from '../src/core/ledger/ledger.js';
import { announceTransition } from '../src/engines/commerce/orders/orderEvents.js';
import { FoodOrder } from '../src/engines/commerce/orders/order.model.js';

const RULES = { enabled: true, amount: 999, spendStep: 300, releaseAmount: 200, maxReleases: 0 };
const oid = () => new mongoose.Types.ObjectId();

describe('Application Support Deposit (real app, fake gateway)', () => {
    let app; let gw; let deposits; let admin; let codes; let seq = 0;
    before(async () => {
        gw = makeGateway();
        gw.refunds = []; gw.refund = async (id, rupees) => { gw.refunds.push([id, rupees]); return { success: true }; };
        const otp = createOtpService({ sender: { send: async (m) => { codes.push(m.code); } }, config, cooldownMs: 0, maxPerHour: 1000 });
        deposits = createDeposits({ gateway: gw });
        app = await startAdminApp({ swap: { food: createFoodModule({ gateway: gw, otp }), deposit: createDepositModule({ deposits }) } });
        await Promise.all([Deposit, DepositMove, DepositOrder, CustomerWallet, CustomerWalletTransaction, LedgerEntry, Customer].map((M) => M.init()));
    }, { timeout: 180000 });
    after(() => app.stop());
    beforeEach(async () => { await app.db.clear(); codes = []; gw.refunds.length = 0; admin = (await app.superAdmin()).token; });

    const save = (over = {}, token = admin) => app.call('PUT', '/admin/deposits/settings', { token, body: { ...RULES, ...over } });
    const adm = (method, path, body, token = admin) => app.call(method, `/admin/deposits${path}`, { token, body });
    const signUp = async () => {
        seq += 1;
        const phone = `98${String(20000000 + seq)}`;
        assert.ok((await app.call('POST', '/food/auth/user/request-otp', { body: { phone } })).status < 300);
        const r = await app.call('POST', '/food/auth/user/verify-otp', { body: { phone, otp: codes.at(-1), name: `User ${seq}` } });
        assert.equal(r.status, 200, r.text);
        const c = await Customer.findOne({ phone }).lean();
        return { id: c._id, token: r.body.data.accessToken, phone };
    };
    const mine = async (u) => (await app.call('GET', '/deposit', { token: u.token })).body.data;
    const start = async (u) => (await app.call('POST', '/deposit/order', { token: u.token })).body.data;
    const verify = (u, orderId, paymentId, signature = `sig:${orderId}:${paymentId}`) => app.call('POST', '/deposit/verify', { token: u.token, body: { razorpayOrderId: orderId, razorpayPaymentId: paymentId, razorpaySignature: signature } });
    const pay = async (u) => {
        const { razorpay } = await start(u); const id = `pay_${seq}_${razorpay.orderId}`;
        gw.capture(razorpay.orderId, id, razorpay.amount / 100);
        const r = await verify(u, razorpay.orderId, id);
        assert.equal(r.status, 200, r.text);
        return { orderId: razorpay.orderId, paymentId: id };
    };
    const foodOrder = (u, total, over = {}) => FoodOrder.create({
        userId: u.id, restaurantId: oid(), customerName: 'A', customerPhone: u.phone, items: [{ itemId: 'i1', name: 'Biryani', price: total, quantity: 1 }],
        deliveryAddress: { street: '12 MG Road', city: 'Indore', state: 'MP' }, pricing: { subtotal: total, total }, payment: { method: 'cash', status: 'cod_pending' }, orderStatus: 'delivered', ...over,
    });
    const raw = (model, doc) => mongoose.models[model].collection.insertOne({ createdAt: new Date(), ...doc });
    const ORDERS = ['/food/orders', '/qc/orders', '/taxi/rides', '/taxi/rental/bookings', '/services/bookings'];

    test('only customers who join while it is on owe it; they can browse but every kind of order is refused until they pay', async () => {
        const old = await signUp();
        assert.equal((await save()).status, 200);
        const u = await signUp();
        assert.equal((await mine(old)).visible, false);
        const d = await mine(u);
        assert.deepEqual([d.visible, d.required, d.status, d.amount, d.spendStep, d.releaseAmount], [true, true, 'due', 999, 300, 200]);
        for (const path of ORDERS) {
            const r = await app.call('POST', path, { token: u.token, body: {} });
            assert.equal(r.status, 403, `${path} ${r.text}`);
            assert.match(r.text, /DEPOSIT_REQUIRED/, path);
            assert.doesNotMatch((await app.call('POST', path, { token: old.token, body: {} })).text, /DEPOSIT_REQUIRED/, path);
        }
        assert.notEqual((await app.call('GET', '/food/orders', { token: u.token })).status, 403);
        await pay(u);
        for (const path of ORDERS) assert.doesNotMatch((await app.call('POST', path, { token: u.token, body: {} })).text, /DEPOSIT_REQUIRED/, path);
        const after = await mine(u);
        assert.deepEqual([after.status, after.required, after.balance, after.nextReleaseIn], ['active', false, 999, 300]);
        assert.equal(await getBalance(u.id), 0); // the deposit is not wallet money
        assert.equal((await app.call('POST', '/deposit/order', { token: u.token })).status, 409);
    });

    test('payment is checked: signature, owner, amount, capture; verify and webhook together count it once', async () => {
        await save();
        const [u, other] = [await signUp(), await signUp()];
        const { razorpay: { orderId } } = await start(u);
        gw.capture(orderId, 'pay_low', 1);
        assert.equal((await verify(u, orderId, 'pay_low', 'forged')).status, 400);
        assert.equal((await verify(u, orderId, 'pay_low')).status, 400);
        assert.equal((await verify(other, orderId, 'pay_low')).status, 400);
        assert.equal((await mine(u)).status, 'due');
        gw.capture(orderId, 'pay_ok', 999);
        const hook = () => app.call('POST', '/food/payments/webhook', { headers: { 'x-razorpay-signature': 'good', 'x-razorpay-event-id': `evt_${seq}_${Math.random()}` }, raw: JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_ok', order_id: orderId, status: 'captured', amount: 99900 } } } }) });
        const rs = await Promise.all([verify(u, orderId, 'pay_ok'), hook(), hook(), verify(u, orderId, 'pay_ok')]);
        assert.ok(rs.every((r) => r.status === 200), rs.map((r) => r.text).join('\n'));
        assert.equal((await mine(u)).balance, 999);
        assert.equal(await DepositMove.countDocuments({ kind: 'paid' }), 1);
        assert.equal(await accountBalance('deposit', u.id), 99900);
        assert.equal(gw.refunds.length, 0);
    });

    test('the webhook alone is enough, and a second payment is sent back', async () => {
        await save();
        const u = await signUp();
        const [a, b] = [(await start(u)).razorpay.orderId, (await start(u)).razorpay.orderId];
        const hook = (id, order) => app.call('POST', '/food/payments/webhook', { headers: { 'x-razorpay-signature': 'good' }, raw: JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id, order_id: order, status: 'captured', amount: 99900 } } } }) });
        await hook('pay_a', a);
        assert.equal((await mine(u)).balance, 999);
        await hook('pay_b', b);
        assert.deepEqual(gw.refunds, [['pay_b', 999]]);
        assert.equal((await mine(u)).balance, 999);
        assert.equal((await DepositOrder.findOne({ razorpayOrderId: b }).lean()).status, 'refunded');
    });

    test('each 300 spent moves 200 to the wallet until nothing is left; the last release is what remains', async () => {
        await save();
        const u = await signUp(); await pay(u);
        await foodOrder(u, 299); await deposits.recount(u.id);
        assert.equal(await getBalance(u.id), 0);
        assert.equal((await mine(u)).nextReleaseIn, 1);
        await foodOrder(u, 701); // 1000 in all: three steps
        await Promise.all([1, 2, 3, 4].map(() => deposits.recount(u.id)));
        assert.deepEqual([await getBalance(u.id), (await mine(u)).balance, (await mine(u)).releasesDone], [600, 399, 3]);
        await foodOrder(u, 5000); await deposits.recount(u.id);
        const d = await mine(u);
        assert.deepEqual([await getBalance(u.id), d.balance, d.nextReleaseIn, d.releasesDone], [999, 0, null, 5]);
        assert.equal(await accountBalance('deposit', u.id), 0);
        assert.equal(d.history.reduce((n, m) => n + (m.kind === 'auto' ? m.amount : 0), 0), 999);
    });

    test('a cap stops the automatic releases; the admin can still release the rest by hand', async () => {
        await save({ maxReleases: 3 });
        const u = await signUp(); await pay(u);
        await foodOrder(u, 9000); await deposits.recount(u.id);
        assert.deepEqual([await getBalance(u.id), (await mine(u)).balance, (await mine(u)).releasesLeft], [600, 399, 0]);
        const twice = await Promise.all([1, 2].map(() => adm('POST', `/${u.id}/release`, { amount: 100, note: 'goodwill' })));
        assert.ok(twice.some((r) => r.status === 200));
        assert.equal(await getBalance(u.id), 700); // a double click is one release
        assert.equal((await adm('POST', `/${u.id}/release`, { amount: 300 })).status, 400); // more than is left
        assert.equal((await adm('POST', `/${u.id}/release`, { amount: 0 })).status, 400);
        assert.equal((await adm('POST', `/${u.id}/release`, { amount: 299 })).status, 200);
        const d = (await adm('GET', `/${u.id}`)).body.data;
        assert.deepEqual([d.deposit.balance, d.deposit.releasesDone, d.history.length, await getBalance(u.id)], [0, 3, 6, 999]);
    });

    test('every service counts; cancelled, refunded, unpaid and earlier ones do not', async () => {
        await save();
        const u = await signUp();
        await foodOrder(u, 5000, { createdAt: new Date(Date.now() - 86_400_000) });
        await pay(u);
        await foodOrder(u, 100);
        await foodOrder(u, 4000, { orderStatus: 'cancelled_by_user' });
        await foodOrder(u, 500, { payment: { method: 'razorpay', status: 'paid', refund: { status: 'processed', amount: 450 } } }); // 50
        await raw('QCOrder', { userId: u.id, orderStatus: 'delivered', pricing: { total: 20.5 } });
        await raw('TaxiRide', { userId: u.id, status: 'completed', fare: 30, request_id: 'r1' });
        await raw('TaxiRide', { userId: u.id, status: 'cancelled', fare: 3000, request_id: 'r2' });
        await raw('TaxiRide', { userId: u.id, status: 'completed', fare: 3000, request_id: 'r3', parcel: { payer: 'receiver' } });
        await raw('TaxiRentalBookingRequest', { userId: u.id, status: 'completed', finalCharge: 40, bookingReference: 'b1' });
        await raw('SVBooking', { customerId: u.id, status: 'completed', finalPaise: 5950, payment: { status: 'paid', method: 'cash' }, number: 's1' });
        await raw('SVBooking', { customerId: u.id, status: 'completed', finalPaise: 500000, payment: { status: 'pending' }, number: 's2' });
        const d = await mine(u);
        assert.equal(d.spent, 300);
        assert.equal(await getBalance(u.id), 200);
    });

    test('a delivered order releases by itself, and the sweep finishes a release whose wallet credit never happened', async () => {
        await save();
        const u = await signUp(); await pay(u);
        const o = await foodOrder(u, 300);
        announceTransition(o.toObject(), { from: 'picked_up', to: 'delivered' });
        for (let i = 0; i < 100 && (await getBalance(u.id)) === 0; i++) await new Promise((r) => setTimeout(r, 30));
        assert.equal(await getBalance(u.id), 200);
        // The process died between taking the money out of the deposit and crediting the wallet.
        await Deposit.updateOne({ userId: u.id }, { $inc: { balancePaise: -20000, releases: 1 } });
        await DepositMove.collection.insertOne({ userId: u.id, kind: 'auto', amountPaise: 20000, balanceAfterPaise: 59900, key: 'x', credited: false, createdAt: new Date(Date.now() - 120_000) });
        await deposits.sweep(); await deposits.sweep();
        assert.equal(await getBalance(u.id), 400);
    });

    test('switched off: new customers never see it, unpaid ones are free to order, paid ones go on with the rules they paid under', async () => {
        await save();
        const [paid, due] = [await signUp(), await signUp()]; await pay(paid);
        await save({ enabled: false, amount: 500, spendStep: 1000, releaseAmount: 10, maxReleases: 1 });
        const fresh = await signUp();
        assert.equal((await mine(fresh)).visible, false);
        assert.equal((await mine(due)).visible, false);
        assert.doesNotMatch((await app.call('POST', '/food/orders', { token: due.token, body: {} })).text, /DEPOSIT_REQUIRED/);
        assert.equal((await app.call('POST', '/deposit/order', { token: due.token })).status, 409);
        await foodOrder(paid, 600);
        const d = await mine(paid);
        assert.deepEqual([d.visible, d.amount, d.spendStep, d.balance, await getBalance(paid.id)], [true, 999, 300, 599, 400]);
        await save();
        assert.equal((await mine(fresh)).visible, false); // joined while it was off
        assert.equal((await mine(due)).required, true);
    });

    test('admin: settings are checked, list and search, let a customer through, permissions', async () => {
        for (const bad of [{ amount: 0 }, { spendStep: 0 }, { releaseAmount: 1000 }, { maxReleases: 1.5 }, { amount: 'x' }, { amount: 9.999 }]) assert.equal((await save(bad)).status, 400, JSON.stringify(bad));
        await save();
        const [a, b] = [await signUp(), await signUp()]; await pay(a);
        const s = (await adm('GET', '/settings')).body.data;
        assert.deepEqual([s.settings.amount, s.totals.paid, s.totals.due, s.totals.held], [999, 1, 1, 999]);
        assert.deepEqual((await adm('GET', '/?status=due')).body.data.deposits.map((x) => x.phone), [b.phone]);
        assert.deepEqual((await adm('GET', `/?search=${a.phone}`)).body.data.deposits.map((x) => x.phone), [a.phone]);
        assert.equal((await adm('POST', `/${a.id}/waive`)).status, 409); // already paid
        assert.equal((await adm('POST', `/${b.id}/waive`)).status, 200);
        assert.equal((await mine(b)).visible, false);
        assert.doesNotMatch((await app.call('POST', '/food/orders', { token: b.token, body: {} })).text, /DEPOSIT_REQUIRED/);
        assert.equal((await adm('POST', `/${b.id}/require`)).status, 200);
        assert.equal((await mine(b)).required, true);
        const reader = (await app.makeAdmin({ permissions: ['wallet.read'] })).token;
        assert.equal((await adm('GET', '/', undefined, reader)).status, 200);
        assert.equal((await save({}, reader)).status, 403);
        assert.equal((await adm('POST', `/${a.id}/release`, { amount: 1 }, reader)).status, 403);
        const none = (await app.makeAdmin({ permissions: ['orders.write'] })).token;
        assert.equal((await adm('GET', '/', undefined, none)).status, 403);
        assert.equal((await app.call('GET', '/admin/deposits/settings', { token: a.token })).status, 403);
    });

    test('an account whose deposit still holds money cannot be deleted', async () => {
        await save();
        const u = await signUp(); await pay(u);
        const r = await app.call('DELETE', '/food/user/profile', { token: u.token });
        assert.equal(r.status, 409, r.text);
        assert.match(r.text, /DEPOSIT_BALANCE/);
    });

    test('a referral or other wallet credit does not touch the deposit', async () => {
        await save();
        const u = await signUp(); await pay(u);
        await credit(u.id, 50, { referenceKey: 'gift', title: 'Gift' });
        assert.deepEqual([(await mine(u)).balance, await getBalance(u.id)], [999, 50]);
    });
});
