import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startAdminApp } from './helpers/adminHarness.js';
import { multipart, PNG } from './helpers/partnerHarness.js';
import { signAccessToken } from '../src/core/auth/token.js';
import { driverLicences, DriverLicence } from '../src/core/riders/driverLicence.js';
import { FoodDeliveryPartner } from '../src/verticals/food/domains/delivery/deliveryPartner.model.js';
import { QCDeliveryPartner } from '../src/verticals/quickCommerce/domains/delivery/deliveryPartner.model.js';
import { TaxiDriver } from '../src/verticals/taxi/domains/people/drivers/driver.model.js';

const PHONE = '9811100001';
const day = (n) => new Date(Date.now() + n * 86_400_000);
const iso = (d) => d.toISOString().slice(0, 10);

describe('driving licence expiry (real app)', () => {
    let app; let admin; let food; let qc; let taxi; let t;
    before(async () => { app = await startAdminApp(); await DriverLicence.init(); }, { timeout: 180000 });
    after(() => app.stop());
    beforeEach(async () => {
        await app.db.clear();
        admin = (await app.superAdmin()).token;
        food = await FoodDeliveryPartner.create({ phone: PHONE, name: 'Ravi', status: 'approved', isOnline: true, drivingLicenseNumber: 'MP0920190001234', drivingLicenseExpiry: day(-3) });
        qc = await QCDeliveryPartner.create({ phone: PHONE, name: 'Ravi', status: 'approved', isOnline: true, drivingLicenseExpiry: day(-3) });
        taxi = await TaxiDriver.create({ phone: PHONE, name: 'Ravi', status: 'approved', approve: true, isOnline: true, documents: { drivingLicence: { key: 'drivingLicence', fileKey: 'private/taxi-driver-docs/x.webp', expiryDate: iso(day(-3)), status: 'approved' } } });
        await FoodDeliveryPartner.create({ phone: '9811100002', name: 'Valid', status: 'approved', drivingLicenseExpiry: day(100) });
        await FoodDeliveryPartner.create({ phone: '9811100003', name: 'No date', status: 'approved' });
        t = { rider: signAccessToken({ userId: String(food._id), role: 'DELIVERY_PARTNER' }), qc: signAccessToken({ userId: String(qc._id), role: 'DELIVERY_PARTNER' }), driver: signAccessToken({ userId: String(taxi._id), role: 'DRIVER' }) };
    });
    const online = (area, token) => app.call('PATCH', `/${area}/delivery/availability`, { token, body: { status: 'online' } });
    const act = (name, body) => app.call('POST', `/food/admin/delivery/${food._id}/licence/${name}`, { token: admin, body });
    const names = async (licence) => (await app.call('GET', `/food/admin/delivery/partners?licence=${licence}`, { token: admin })).body.data.deliveryPartners.map((p) => p.name).sort();
    const send = (over = {}, token = t.rider, files = [{ name: 'photo', buffer: PNG }]) => {
        const mp = multipart({ number: 'mp09 20260009999', expiryDate: iso(day(900)), ...over }, files);
        return app.call('POST', '/driver-licence', { token, raw: mp.body, headers: { 'content-type': mp.contentType } });
    };

    test('the sweep takes every account of an expired driver off duty, and leaves the others alone', async () => {
        await driverLicences.sweep();
        for (const M of [FoodDeliveryPartner, QCDeliveryPartner, TaxiDriver]) {
            const d = await M.findOne({ phone: PHONE }).lean();
            assert.deepEqual([d.isOnline, d.licence.state], [false, 'expired'], M.modelName);
        }
        assert.equal((await FoodDeliveryPartner.findOne({ phone: '9811100002' }).lean()).licence.state, '');
        assert.deepEqual(await names('expired'), ['Ravi']);
        assert.deepEqual(await names(''), ['No date', 'Ravi', 'Valid']);
        const list = await app.call('GET', '/taxi/admin/drivers?licence=banned', { token: admin });
        assert.equal(list.body.data.results.length, 1, list.text);
    });

    test('going online is refused before any sweep has run; the licence valid through today still works', async () => {
        for (const [area, token] of [['food', t.rider], ['qc', t.qc]]) {
            const r = await online(area, token);
            assert.equal(r.status, 403, r.text);
            assert.match(r.text, /LICENCE_EXPIRED/);
        }
        await Promise.all([FoodDeliveryPartner, QCDeliveryPartner].map((M) => M.updateOne({ phone: PHONE }, { $set: { drivingLicenseExpiry: new Date(iso(new Date())) } })));
        assert.equal((await online('food', t.rider)).status, 200);
    });

    test('admin unbans, bans again; the bypass ends when a later licence expires', async () => {
        assert.equal((await act('unban')).body.data.state, 'bypassed');
        assert.equal((await online('food', t.rider)).status, 200);
        assert.equal((await online('qc', t.qc)).status, 200, 'every account of the driver');
        assert.deepEqual([await names('unbanned'), await names('banned')], [['Ravi'], []]);
        assert.equal((await act('ban')).body.data.state, 'expired');
        assert.equal((await online('food', t.rider)).status, 403);
        await act('unban');
        await FoodDeliveryPartner.updateOne({ phone: PHONE }, { $set: { drivingLicenseExpiry: day(-1) } });
        assert.equal((await online('food', t.rider)).status, 403, 'a different expiry date is a new ban');
    });

    test('a renewal needs approval; approval updates every account', async () => {
        assert.equal((await send({ expiryDate: iso(day(-1)) })).status, 400);
        assert.equal((await send({}, t.rider, [])).status, 400);
        const r = await send();
        assert.equal(r.status, 201, r.text);
        assert.deepEqual([r.body.data.state, r.body.data.renewal.status], ['expired', 'pending']);
        assert.equal((await online('food', t.rider)).status, 403, 'still banned while under review');
        assert.deepEqual(await names('review'), ['Ravi']);
        assert.equal((await act('reject', {})).status, 400);
        assert.equal((await act('reject', { reason: 'Photo is blurry' })).body.data.renewal.reason, 'Photo is blurry');
        assert.equal((await act('approve')).status, 409, 'nothing pending');
        await send({}, t.driver);
        assert.equal((await act('approve')).body.data.state, 'ok');
        assert.equal((await online('food', t.rider)).status, 200);
        const [f, q, d] = await Promise.all([FoodDeliveryPartner, QCDeliveryPartner, TaxiDriver].map((M) => M.findOne({ phone: PHONE }).lean()));
        assert.deepEqual([iso(f.drivingLicenseExpiry), iso(q.drivingLicenseExpiry), d.documents.drivingLicence.expiryDate], Array(3).fill(iso(day(900))));
        assert.equal(f.drivingLicenseNumber, 'MP0920260009999');
        assert.notEqual(d.documents.drivingLicence.fileKey, f.drivingLicensePhoto, 'the taxi account owns its own copy of the file');
    });

    test('a taxi driver cannot unblock themselves by editing the document', async () => {
        const r = await app.call('PATCH', '/taxi/drivers/documents/drivingLicence', { token: t.driver, body: { document: { expiryDate: '2099-01-01' } } });
        assert.equal(r.status, 409, r.text);
        assert.equal((await app.call('GET', '/driver-licence', { token: t.driver })).body.data.canWork, false);
    });

    test('an admin without write permission cannot unban', async () => {
        const { token } = await app.makeAdmin({ permissions: ['delivery.read'] });
        assert.equal((await app.call('POST', `/food/admin/delivery/${food._id}/licence/unban`, { token })).status, 403);
    });
});
