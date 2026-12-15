import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestDb } from './helpers/testDb.js';
import { startPartnerApp } from './helpers/partnerHarness.js';
import { PlatformProfile } from '../src/core/settings/platformProfile.model.js';
import { CmsPage } from '../src/core/content/cms.models.js';

describe('partner app: public config before sign-in', () => {
    let db; let app;
    before(async () => { db = await startTestDb(); app = await startPartnerApp(); }, { timeout: 180000 });
    after(async () => { await app?.close(); await db?.stop(); });
    beforeEach(async () => { await db.clear(); });

    test('nothing set in Master settings: empty values, so the app keeps its built-in look', async () => {
        const r = await app.call('GET', '/partner-app/config');
        assert.equal(r.status, 200);
        assert.deepEqual(r.body.data, { loginImageUrl: '', verifyImageUrl: '', welcomeImageUrl: '', primaryColor: '', headerColorFrom: '', headerColorTo: '', tagline: '', promo: { title: '', subtitle: '', button: '', imageUrl: '' }, brandName: '', sounds: { orderUrl: '', rideUrl: '' }, mapsApiKey: '', legal: { terms: false, privacy: false, refund: false, cancellation: false, shipping: false }, features: { food: true, taxi: true, qc: true, services: true } });
    });

    test('saved values come back; verify image falls back to the login image; a bad colour is never served', async () => {
        await PlatformProfile.create({ _id: 'platform', brand: { name: 'Aodo' }, partnerApp: { loginImageUrl: 'https://cdn.test/a.png', primaryColor: '#12ab34', headerColorFrom: '#0b1b3a', headerColorTo: 'navy', tagline: 'Great Mood', promoTitle: 'Flat 20% OFF', promoImageUrl: '/api/v1/files/p.png', orderSoundUrl: '/api/v1/files/o.mp3', rideSoundUrl: 'https://cdn.test/r.mp3' } });
        let d = (await app.call('GET', '/partner-app/config')).body.data;
        assert.equal(d.loginImageUrl, 'https://cdn.test/a.png');
        assert.equal(d.verifyImageUrl, 'https://cdn.test/a.png');
        assert.equal(d.welcomeImageUrl, '');
        assert.equal(d.primaryColor, '#12ab34');
        assert.equal(d.headerColorFrom, '#0b1b3a');
        assert.equal(d.tagline, 'Great Mood');
        assert.equal(d.promo.title, 'Flat 20% OFF');
        assert.match(d.sounds.orderUrl, /^http.*\/api\/v1\/files\/o\.mp3$/, 'a stored sound path becomes a full link');
        assert.equal(d.sounds.rideUrl, 'https://cdn.test/r.mp3');
        assert.match(d.promo.imageUrl, /^http.*\/api\/v1\/files\/p\.png$/, 'a stored path becomes a full link');
        assert.equal(d.headerColorTo, '', 'a bad header colour is never served');
        assert.equal(d.brandName, 'Aodo');
        await PlatformProfile.updateOne({ _id: 'platform' }, { $set: { 'partnerApp.primaryColor': 'red', 'partnerApp.verifyImageUrl': 'https://cdn.test/b.png' } });
        d = (await app.call('GET', '/partner-app/config')).body.data;
        assert.equal(d.primaryColor, '');
        assert.equal(d.verifyImageUrl, 'https://cdn.test/b.png');
    });

    test('legal pages are served as plain text; unknown pages are 404', async () => {
        await PlatformProfile.create({ _id: 'platform', legal: { terms: '<h1>Terms</h1><p>Be fair &amp; honest.</p>' } });
        assert.equal((await app.call('GET', '/partner-app/config')).body.data.legal.terms, true);
        assert.equal((await app.call('GET', '/partner-app/config')).body.data.legal.privacy, false);
        const t = (await app.call('GET', '/partner-app/legal/terms')).body.data;
        assert.match(t.text, /Terms\nBe fair & honest\./);
        assert.doesNotMatch(t.text, /</);
        assert.equal((await app.call('GET', '/partner-app/legal/nope')).status, 404);
    });

    test('every policy page the admin can write is listed and served: refund, cancellation and shipping too, each with its own title', async () => {
        await PlatformProfile.create({ _id: 'platform', legal: { refund: '<p>Refunds in 5 days</p>', cancellation: '<p>Cancel before prep</p>', shipping: '   ' } });
        const legal = (await app.call('GET', '/partner-app/config')).body.data.legal;
        assert.deepEqual(legal, { terms: false, privacy: false, refund: true, cancellation: true, shipping: false }, 'a page with only blanks counts as not written');
        const refund = (await app.call('GET', '/partner-app/legal/refund')).body.data;
        assert.deepEqual([refund.kind, refund.title, refund.text], ['refund', 'Refund Policy', 'Refunds in 5 days']);
        assert.equal((await app.call('GET', '/partner-app/legal/cancellation')).body.data.title, 'Cancellation Policy');
        const blank = (await app.call('GET', '/partner-app/legal/shipping')).body.data;
        assert.deepEqual([blank.title, blank.text], ['Shipping Policy', '']);
    });

    test('Terms and Privacy come from the CMS pages, each app its own; the platform text is only the fallback', async () => {
        await PlatformProfile.create({ _id: 'platform', legal: { terms: '<p>Old shared terms</p>', refund: '<p>Refunds</p>' } });
        await CmsPage.create([{ key: 'privacy', content: '<h1>Customer</h1><ul><li>Name</li><li>Phone &amp; email</li></ul>' }, { key: 'privacy_restaurant', content: '<p>Partner</p>' }, { key: 'privacy_delivery', content: '<p>Rider</p>' }, { key: 'terms', content: '<p><br></p>' }, { key: 'terms_delivery', content: '<p>Rider terms</p>' }]);
        const text = async (path) => (await app.call('GET', `/partner-app/legal/${path}`)).body.data.text;
        assert.equal(await text('privacy?app=user'), 'Customer\n\u2022 Name\n\u2022 Phone & email');
        assert.equal(await text('privacy?app=restaurant'), 'Partner');
        assert.equal(await text('privacy?app=delivery'), 'Rider');
        assert.match(await text('privacy'), /^Customer/, 'an older app that does not say which it is gets the customer page');
        assert.match(await text('privacy?app=constructor'), /^Customer/);
        assert.equal(await text('terms?app=user'), 'Old shared terms', 'a blank CMS page falls back');
        assert.equal(await text('terms?app=delivery'), 'Rider terms');
        assert.equal(await text('refund?app=delivery'), 'Refunds');
        assert.deepEqual((await app.call('GET', '/partner-app/config')).body.data.legal, { terms: true, privacy: true, refund: true, cancellation: false, shipping: false });
        assert.equal((await app.call('GET', '/partner-app/delivery-config')).body.data.legal.privacy, true);
    });

    test('delivery app config: empty by default, saved values served, bad colour dropped, pictures fall back, partner app untouched', async () => {
        const empty = (await app.call('GET', '/partner-app/delivery-config')).body.data;
        assert.deepEqual(empty, { loginImageUrl: '', verifyImageUrl: '', welcomeImageUrl: '', primaryColor: '', headerColorFrom: '', headerColorTo: '', tagline: '', requestSoundUrl: '', rideSoundUrl: '', mapsApiKey: '', welcomeTitle: '', welcomeSubtitle: '', welcomePerks: [], brandName: '', legal: { terms: false, privacy: false, refund: false, cancellation: false, shipping: false }, features: { food: true, taxi: true, qc: true, services: true } });
        await PlatformProfile.create({ _id: 'platform', partnerApp: { primaryColor: '#111111' }, deliveryApp: { loginImageUrl: '/api/v1/files/l.webp', primaryColor: '#12ab34', headerColorFrom: '#064e3b', headerColorTo: 'green', tagline: 'Ride on', requestSoundUrl: '/api/v1/files/ring.mp3', mapsApiKey: 'AIzaSyDemoKeyForTests_1234567890abcd', welcomeTitle: 'Ride with us', welcomeSubtitle: 'Earn every day', welcomePerk1: 'Daily pay', welcomePerk2: '  ', welcomePerk3: 'Any shift' } });
        const d = (await app.call('GET', '/partner-app/delivery-config')).body.data;
        assert.match(d.loginImageUrl, /^http.*\/api\/v1\/files\/l\.webp$/);
        assert.equal(d.verifyImageUrl, d.loginImageUrl, 'verify falls back to login');
        assert.equal(d.primaryColor, '#12ab34');
        assert.equal(d.headerColorFrom, '#064e3b');
        assert.equal(d.headerColorTo, '', 'a bad colour is never served');
        assert.equal(d.tagline, 'Ride on');
        assert.equal(d.mapsApiKey, 'AIzaSyDemoKeyForTests_1234567890abcd');
        assert.match(d.requestSoundUrl, /^http.*\/api\/v1\/files\/ring\.mp3$/, 'the ring is served as a full address');
        assert.deepEqual([d.welcomeTitle, d.welcomeSubtitle, d.welcomePerks], ['Ride with us', 'Earn every day', ['Daily pay', 'Any shift']], 'blank points are dropped');
        assert.equal((await app.call('GET', '/partner-app/config')).body.data.primaryColor, '#111111', 'the restaurant app keeps its own look');
    });
});
