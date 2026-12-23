import mongoose from 'mongoose';
import { ApiError } from '../../platform/errors/ApiError.js';
import { logger } from '../../platform/logger/logger.js';
import { fileStorage, privateLink } from '../files/storage.js';
import { tellAccount } from '../notifications/accountNotice.js';

/**
 * A driver's licence and what its expiry does.
 *
 * One person has up to three accounts (Food rider, QC rider, taxi driver) that share only the phone number, so the licence is kept per PHONE:
 * expiring, an admin's unban and an approved renewal count on every account at once.
 *
 *   state 'ok'        not expired (or no expiry date on file)
 *         'expired'   expired: cannot go online, is offered nothing and cannot accept. Work already in hand may be finished.
 *         'bypassed'  expired, but an admin let this driver work ("unban"). Holds only for THAT expiry date: once a renewed licence
 *                     expires too, the automatic ban applies again. "Ban again" takes the bypass away.
 *
 * The date is read from the accounts (the latest one wins). The driver cannot change it: they send a RENEWAL (number, date, photo) and it is
 * written to the accounts only when an admin approves it.
 *
 * Each account carries a copy, `licence: { state, review, expiry }`, for dispatch filters and admin lists; `sync` writes it and the sweep keeps it
 * true as days pass. Going online and accepting work read the live answer, never the copy.
 */
const { Schema } = mongoose;
const schema = new Schema({
    phone: { type: String, required: true, unique: true },
    bypassExpiry: { type: Date, default: null }, // the expiry date an admin lets this driver work past
    bypassBy: { type: Schema.Types.ObjectId, default: null },
    bypassAt: { type: Date, default: null },
    renewal: {
        status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none' },
        number: { type: String, default: '' },
        expiryDate: { type: Date, default: null },
        photo: { type: String, default: '' }, // private file keys; the taxi account gets its own copy because it deletes the file it replaces
        taxiPhoto: { type: String, default: '' },
        submittedAt: { type: Date, default: null },
        reviewedAt: { type: Date, default: null },
        reviewedBy: { type: Schema.Types.ObjectId, default: null },
        reason: { type: String, default: '' },
    },
}, { collection: 'driver_licences', timestamps: true });
export const DriverLicence = mongoose.models.DriverLicence || mongoose.model('DriverLicence', schema);

/** The copy kept on each account (added to the three account models). */
export const licenceField = {
    state: { type: String, enum: ['', 'expired', 'bypassed'], default: '' },
    review: { type: Boolean, default: false }, // a renewal is waiting for an admin
    expiry: { type: Date, default: null },
};

export const EXPIRED_MESSAGE = 'Your driving licence has expired. Update it to take rides and orders again.';
const RIDERS = ['FoodDeliveryPartner', 'QCDeliveryPartner'];
const LICENCE_KEY = /licen[cs]e|^dl(front|back)?$/i;
const LICENCE_NUMBER = /^[A-Z0-9]{8,20}$/;
export const isLicenceKey = (key) => LICENCE_KEY.test(String(key));

const dayStart = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const asDate = (v) => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
const sameDay = (a, b) => Boolean(a && b) && +dayStart(a) === +dayStart(b);

/** The admin lists' `licence=` filter as a query on the account's copy (null = no such filter). */
export const licenceFilter = (word) => ({
    expired: { 'licence.state': { $in: ['expired', 'bypassed'] } },
    banned: { 'licence.state': 'expired' },
    unbanned: { 'licence.state': 'bypassed' },
    review: { 'licence.review': true },
}[word] || null);

export const createDriverLicences = ({ models = mongoose.models, storage = fileStorage, now = () => new Date(), tell = tellAccount } = {}) => {
    const accountsOf = async (phone) => {
        const [food, qc, taxi] = await Promise.all([...RIDERS, 'TaxiDriver'].map((name) => (models[name] ? models[name].findOne({ phone, deletedAt: null }).lean() : null)));
        return { food, qc, taxi };
    };
    const taxiDocs = (taxi) => Object.entries(taxi?.documents || {}).filter(([k, d]) => isLicenceKey(k) && d && typeof d === 'object');
    const expiryOf = ({ food, qc, taxi }) => {
        const dates = [food?.drivingLicenseExpiry, qc?.drivingLicenseExpiry, ...taxiDocs(taxi).map(([, d]) => d.expiryDate)].map(asDate).filter(Boolean);
        return dates.length ? new Date(Math.max(...dates.map(Number))) : null;
    };
    const stateFrom = (expiry, doc) => {
        if (!expiry || dayStart(expiry) >= dayStart(now())) return 'ok'; // valid through the printed day
        return sameDay(doc?.bypassExpiry, expiry) ? 'bypassed' : 'expired';
    };

    const read = async (phone) => {
        const [accounts, doc] = await Promise.all([accountsOf(phone), DriverLicence.findOne({ phone }).lean()]);
        const expiry = expiryOf(accounts);
        return { accounts, doc, expiry, state: stateFrom(expiry, doc) };
    };

    /** Bring the copy on every account in line with the truth. A driver who just became banned goes off duty and is told once. */
    const sync = async (phone) => {
        const r = await read(phone);
        const copy = { state: r.state === 'ok' ? '' : r.state, review: r.doc?.renewal?.status === 'pending', expiry: r.expiry };
        const differs = { $or: [{ 'licence.state': { $ne: copy.state } }, { 'licence.review': { $ne: copy.review } }, { 'licence.expiry': { $ne: copy.expiry } }] };
        const live = [...RIDERS, 'TaxiDriver'].filter((name) => models[name]);
        let newly = false;
        for (const name of live) {
            const M = models[name];
            if (copy.state === 'expired') {
                const hit = await M.updateOne({ phone, deletedAt: null, 'licence.state': { $ne: 'expired' } }, { $set: { licence: copy } });
                newly = newly || hit.modifiedCount > 0;
                // A driver on a ride finishes it first; the next sweep takes them off duty.
                await M.updateOne({ phone, deletedAt: null, isOnline: true, ...(name === 'TaxiDriver' ? { isOnRide: { $ne: true } } : {}) }, { $set: { isOnline: false } });
            }
            await M.updateOne({ phone, deletedAt: null, ...differs }, { $set: { licence: copy } });
        }
        if (newly) await notify(r.accounts, { title: 'Driving licence expired', message: EXPIRED_MESSAGE, kind: 'licence_expired', key: r.expiry.toISOString() });
        return r;
    };

    /** One push per person: to the first account they have. */
    const notify = async ({ food, qc, taxi }, spec) => {
        const target = food || qc ? ['DELIVERY_PARTNER', (food || qc)._id] : taxi ? ['DRIVER', taxi._id] : null;
        if (target) await tell(target[0], target[1], spec);
    };

    const view = (r) => {
        const n = r.doc?.renewal;
        const taxiDoc = taxiDocs(r.accounts.taxi)[0]?.[1];
        const rider = r.accounts.food || r.accounts.qc;
        return {
            state: r.state, canWork: r.state !== 'expired', expiryDate: r.expiry,
            number: rider?.drivingLicenseNumber || taxiDoc?.identifyNumber || '',
            photo: privateLink(rider?.drivingLicensePhoto || taxiDoc?.fileKey, storage) || '',
            bypassedAt: r.state === 'bypassed' ? r.doc?.bypassAt || null : null,
            renewal: n && n.status !== 'none'
                ? { status: n.status, number: n.number, expiryDate: n.expiryDate, photo: privateLink(n.photo, storage) || '', submittedAt: n.submittedAt, reason: n.status === 'rejected' ? n.reason : '' }
                : null,
        };
    };
    const get = async (phone) => view(await read(phone));

    const isBanned = async (phone) => (phone ? (await read(phone)).state === 'expired' : false);
    /** Before new work is taken or given: throws when the licence has expired and no admin let the driver through. */
    const assertCanWork = async (phone) => {
        if (!(await isBanned(phone))) return;
        await sync(phone);
        throw ApiError.forbidden(EXPIRED_MESSAGE, { code: 'LICENCE_EXPIRED' });
    };

    // ------------------------------------------------------------------------------------------ the driver's side
    const submit = async (phone, body = {}, files = []) => {
        const number = String(body.number ?? '').toUpperCase().replace(/[\s-]/g, '');
        if (!LICENCE_NUMBER.test(number)) throw ApiError.badRequest('Enter a valid driving licence number');
        const expiryDate = /^\d{4}-\d{2}-\d{2}/.test(String(body.expiryDate ?? '')) ? asDate(body.expiryDate) : null;
        if (!expiryDate || expiryDate.getUTCFullYear() > 2100) throw ApiError.badRequest('Enter your licence expiry date');
        if (dayStart(expiryDate) < dayStart(now())) throw ApiError.badRequest('This licence has already expired. Send your renewed licence.', { code: 'LICENCE_EXPIRED' });
        const file = files.find((f) => f.field === 'photo') || files[0];
        if (!file?.buffer?.length) throw ApiError.badRequest('Add a photo of your new licence');
        const { taxi } = await accountsOf(phone);
        const put = () => storage.put({ buffer: file.buffer, folder: 'rider-docs', visibility: 'private', allow: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] });
        const photo = (await put()).key;
        const taxiPhoto = taxi ? (await put()).key : '';
        const old = await DriverLicence.findOne({ phone }).lean();
        await DriverLicence.updateOne({ phone }, { $set: { renewal: { status: 'pending', number, expiryDate: dayStart(expiryDate), photo, taxiPhoto, submittedAt: now(), reviewedAt: null, reviewedBy: null, reason: '' } } }, { upsert: true });
        // A photo that was never approved belongs to nothing any more.
        if (['pending', 'rejected'].includes(old?.renewal?.status)) for (const k of [old.renewal.photo, old.renewal.taxiPhoto].filter(Boolean)) await storage.remove(k).catch(() => {});
        return view(await sync(phone));
    };

    // ------------------------------------------------------------------------------------------ the admin's side
    const unban = async (phone, by = null) => {
        const r = await read(phone);
        if (r.state === 'bypassed') return view(r);
        if (r.state === 'ok') throw ApiError.conflict('This licence has not expired, so there is nothing to unban.', { code: 'LICENCE_NOT_EXPIRED' });
        await DriverLicence.updateOne({ phone }, { $set: { bypassExpiry: r.expiry, bypassBy: by, bypassAt: now() } }, { upsert: true });
        const out = await sync(phone);
        await notify(out.accounts, { title: 'You can work again', message: 'Our team has unblocked your account. Go online to take rides and orders. Please still update your licence.', kind: 'licence_unbanned', key: String(+now()) });
        return view(out);
    };
    const ban = async (phone) => {
        const r = await read(phone);
        if (r.state === 'ok') throw ApiError.conflict('This licence has not expired. Only drivers with an expired licence can be banned here.', { code: 'LICENCE_NOT_EXPIRED' });
        await DriverLicence.updateOne({ phone }, { $set: { bypassExpiry: null, bypassBy: null, bypassAt: null } });
        return view(await sync(phone));
    };

    /** pending -> approved | rejected is one conditional update, so two admins deciding at once decide it once. */
    const decide = async (phone, status, { by = null, reason = '' } = {}) => {
        const cur = await DriverLicence.findOne({ phone, 'renewal.status': 'pending' }).lean();
        const gone = () => ApiError.conflict('No licence is waiting for review.', { code: 'NO_PENDING_RENEWAL' });
        if (!cur) throw gone();
        const n = cur.renewal;
        if (status === 'approved' && dayStart(n.expiryDate) < dayStart(now())) throw ApiError.conflict('The licence they sent has expired as well. Reject it and ask for a valid one.', { code: 'LICENCE_EXPIRED' });
        // `submittedAt` pins the exact renewal the admin looked at: one sent meanwhile is not approved unseen.
        const claimed = await DriverLicence.updateOne({ phone, 'renewal.status': 'pending', 'renewal.submittedAt': n.submittedAt }, { $set: { 'renewal.status': status, 'renewal.reason': reason, 'renewal.reviewedAt': now(), 'renewal.reviewedBy': by } });
        if (!claimed.modifiedCount) throw gone();
        if (status === 'approved') {
            const { taxi } = await accountsOf(phone);
            for (const name of RIDERS) if (models[name]) await models[name].updateOne({ phone, deletedAt: null }, { $set: { drivingLicenseNumber: n.number, drivingLicenseExpiry: n.expiryDate, drivingLicensePhoto: n.photo } });
            const day = n.expiryDate.toISOString().slice(0, 10);
            const set = {};
            taxiDocs(taxi).forEach(([key, d], i) => {
                set[`documents.${key}`] = {
                    ...d, identifyNumber: n.number, expiryDate: day, status: 'approved', reviewNote: '', reviewedAt: now(), reviewedBy: by,
                    ...(i === 0 && n.taxiPhoto ? { fileKey: n.taxiPhoto, uploadedAt: now().toISOString(), secureUrl: undefined, previewUrl: undefined } : {}),
                };
            });
            if (Object.keys(set).length) await models.TaxiDriver.updateOne({ _id: taxi._id }, { $set: set });
        }
        const out = await sync(phone);
        await notify(out.accounts, status === 'approved'
            ? { title: 'Licence approved', message: 'Your new driving licence is approved. Go online to take rides and orders.', kind: 'licence_approved', key: String(+n.submittedAt) }
            : { title: 'Licence not accepted', message: `Reason: ${reason}. Open the app and send it again.`, kind: 'licence_rejected', key: String(+n.submittedAt) });
        return view(out);
    };

    /** Licences expire by the calendar, not by a request: find everyone whose copy may be out of date and set it right. */
    const sweep = async () => {
        const today = dayStart(now());
        const phones = new Set();
        for (const name of RIDERS) {
            if (!models[name]) continue;
            const rows = await models[name].find({ deletedAt: null, $or: [{ drivingLicenseExpiry: { $ne: null, $lt: today }, 'licence.state': { $nin: ['expired', 'bypassed'] } }, { 'licence.state': { $in: ['expired', 'bypassed'] } }] }).select('phone').lean();
            rows.forEach((x) => phones.add(x.phone));
        }
        if (models.TaxiDriver) {
            // Taxi documents are a free map, so their dates are looked at here.
            for await (const d of models.TaxiDriver.find({ deletedAt: null }).select('phone documents licence').lean().cursor()) {
                if (d.licence?.state || taxiDocs(d).some(([, x]) => asDate(x.expiryDate) && asDate(x.expiryDate) < today)) phones.add(d.phone);
            }
        }
        for (const phone of phones) await sync(phone).catch((err) => logger.error(`licence sync failed: ${err.message}`));
        return phones.size;
    };

    return { get, sync, submit, unban, ban, decide, isBanned, assertCanWork, sweep };
};

export const driverLicences = createDriverLicences();
