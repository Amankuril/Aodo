import mongoose from 'mongoose';
import { ApiError } from '../../platform/errors/ApiError.js';
import { config as defaultConfig } from '../../platform/config/env.js';
import { logger } from '../../platform/logger/logger.js';
import { razorpay as defaultGateway } from '../payments/razorpay.js';
import { postEntries } from '../ledger/ledger.js';
import { credit, fromPaise } from '../wallet/customerWallet.js';
import { tellAccount } from '../notifications/accountNotice.js';
import { Deposit, DepositMove, DepositOrder, DepositSettings } from './deposit.models.js';
import { spentSince } from './depositSpend.js';

export const DEPOSIT_NAME = 'Application Support Deposit';
const TERMS = ['amountPaise', 'spendStepPaise', 'releasePaise', 'maxReleases'];
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const pick = (o) => Object.fromEntries(TERMS.map((k) => [k, o?.[k] || 0]));
const text = (v, max = 200) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null);
const rs = (p) => `₹${fromPaise(p).toLocaleString('en-IN')}`;

/** The rules as the screens read them, in rupees. */
export const termsView = (t) => ({ amount: fromPaise(t?.amountPaise), spendStep: fromPaise(t?.spendStepPaise), releaseAmount: fromPaise(t?.releasePaise), maxReleases: t?.maxReleases || 0 });
export const moveView = (m) => ({ id: String(m._id), kind: m.kind, amount: fromPaise(m.amountPaise), balanceAfter: fromPaise(m.balanceAfterPaise), note: m.note || '', createdAt: m.createdAt });
const capped = (d) => d.maxReleases > 0 && d.releases >= d.maxReleases;

/** One customer's deposit, in rupees. */
export const depositView = (d) => ({
    status: d.status, ...termsView(d), balance: fromPaise(d.balancePaise), released: fromPaise(d.releasedPaise), spent: fromPaise(d.spentPaise),
    releasesDone: d.releases, releasesLeft: d.maxReleases > 0 ? Math.max(0, d.maxReleases - d.releases) : null,
    // how much more spending brings the next release; null when there is none to come
    nextReleaseIn: d.status === 'active' && d.balancePaise > 0 && !capped(d) ? fromPaise(Math.max(0, d.spendStepPaise * (d.releases + 1) - d.spentPaise)) : null,
    paidAt: d.paidAt,
});

export const createDeposits = ({ gateway = defaultGateway, config = defaultConfig, now = () => new Date(), log = logger, tell = tellAccount, spent = spentSince } = {}) => {
    const mock = config.payments?.mockGateway === true;

    // ------------------------------------------------------------------------------------------ settings
    const settings = async () => ({ enabled: false, ...pick(null), ...(await DepositSettings.findById('main').lean()) });
    const saveSettings = async ({ enabled, ...terms }, by = null) => {
        if (terms.releasePaise > terms.amountPaise) throw ApiError.badRequest('The release amount cannot be more than the deposit');
        return DepositSettings.findByIdAndUpdate('main', { $set: { enabled, ...pick(terms), updatedBy: by } }, { upsert: true, new: true }).lean();
    };

    // ------------------------------------------------------------------------------------------ who owes one
    /** A new customer account. While the feature is on they owe the deposit; accounts made while it is off never do. Never fails a sign-up. */
    const onSignup = async (userId) => {
        try {
            const s = await settings();
            if (!s.enabled) return;
            await Deposit.updateOne({ userId: oid(userId) }, { $setOnInsert: { userId: oid(userId), status: 'due', ...pick(s) } }, { upsert: true });
        } catch (err) { log.error(`deposit: could not open one for ${userId}: ${err.message}`); }
    };

    /** Before any order, ride or booking is placed: a customer who still owes the deposit is asked to pay it first. */
    const assertPaid = async (userId) => {
        if (!(await Deposit.exists({ userId: oid(userId), status: 'due' }))) return;
        const s = await settings();
        if (!s.enabled) return;
        throw ApiError.forbidden(`Please pay the ${DEPOSIT_NAME} of ${rs(s.amountPaise)} to place orders and book rides. You get it back in your wallet as you spend.`, { code: 'DEPOSIT_REQUIRED', details: { amount: fromPaise(s.amountPaise) } });
    };

    /** The customer's own screen. `visible:false` = show nothing about deposits at all. */
    const mine = async (userId) => {
        const d0 = await Deposit.findOne({ userId: oid(userId) }).lean();
        const off = { name: DEPOSIT_NAME, visible: false, required: false, status: 'none' };
        if (!d0 || d0.status === 'waived') return off;
        if (d0.status === 'due') {
            const s = await settings();
            return s.enabled ? { ...depositView({ ...d0, ...pick(s) }), name: DEPOSIT_NAME, visible: true, required: true, history: [] } : off;
        }
        await recount(userId).catch((err) => log.error(`deposit recount of ${userId} failed: ${err.message}`));
        const [d, moves] = await Promise.all([Deposit.findOne({ userId: oid(userId) }).lean(), DepositMove.find({ userId: oid(userId) }).sort({ createdAt: -1, _id: -1 }).limit(100).lean()]);
        return { ...depositView(d), name: DEPOSIT_NAME, visible: true, required: false, history: moves.map(moveView) };
    };

    // ------------------------------------------------------------------------------------------ paying it
    const createOrder = async (userId) => {
        const [d, s] = await Promise.all([Deposit.findOne({ userId: oid(userId) }).lean(), settings()]);
        if (d?.status === 'active') throw ApiError.conflict('You have already paid the deposit', { code: 'DEPOSIT_PAID' });
        if (d?.status !== 'due' || !s.enabled) throw ApiError.conflict('No deposit is needed on your account', { code: 'DEPOSIT_NOT_NEEDED' });
        if (!(mock || (await gateway.isConfigured()))) throw ApiError.unavailable('Online payments are not available right now. Please try again later.');
        let order;
        try { order = await gateway.createCheckoutOrder({ amountPaise: s.amountPaise, receipt: `deposit_${String(userId).slice(-10)}` }); } catch (err) { log.error(`deposit: could not create gateway order: ${err.message}`); }
        if (!order?.orderId || Number(order.amount) !== s.amountPaise) throw ApiError.unavailable('Could not start the payment. Please try again.');
        // The rules shown now are the ones this customer gets, even if the admin changes them while the payment sheet is open.
        await DepositOrder.create({ userId: oid(userId), razorpayOrderId: String(order.orderId), ...pick(s) });
        return { razorpay: { key: order.key, orderId: String(order.orderId), amount: s.amountPaise, currency: order.currency || 'INR' }, amount: fromPaise(s.amountPaise) };
    };

    /** The gateway confirmed `paymentId` for this order. Runs from the app's verify and from the webhook, in any order, any number of times. */
    const settle = async (o, paymentId) => {
        const session = await mongoose.startSession();
        let result = '';
        try {
            await session.withTransaction(async () => {
                result = '';
                const took = await DepositOrder.updateOne({ _id: o._id, status: 'created' }, { $set: { status: 'paid', razorpayPaymentId: paymentId } }, { session });
                if (!took.modifiedCount) return;
                const d = await Deposit.findOneAndUpdate({ userId: o.userId, status: { $ne: 'active' } }, { $set: { status: 'active', ...pick(o), balancePaise: o.amountPaise, paidAt: now() } }, { new: true, session }).lean();
                if (!d) { // a second payment for a deposit that is already paid: it goes back
                    await DepositOrder.updateOne({ _id: o._id }, { $set: { status: 'refunding' } }, { session });
                    result = 'extra';
                    return;
                }
                await DepositMove.create([{ userId: o.userId, kind: 'paid', amountPaise: o.amountPaise, balanceAfterPaise: o.amountPaise, key: `paid:${paymentId}` }], { session });
                result = 'paid';
            });
        } finally { await session.endSession(); }
        if (result === 'extra') {
            const r = await gateway.refund(paymentId, fromPaise(o.amountPaise), { reason: 'Deposit was already paid' });
            await DepositOrder.updateOne({ _id: o._id }, { $set: { status: r?.success ? 'refunded' : 'refund_failed' } });
            if (!r?.success) log.error(`deposit: second payment ${paymentId} could not be refunded (needs a manual refund): ${r?.error || 'unknown'}`);
            return { changed: true };
        }
        const cur = await DepositOrder.findById(o._id).select('status razorpayPaymentId').lean();
        if (cur?.status === 'paid') { // keyed, so a retry after a crash posts it once
            await postEntries(`deposit-paid:${cur.razorpayPaymentId}`, 'deposit.paid', [
                { account: 'gateway', direction: 'debit', amountPaise: o.amountPaise },
                { account: 'deposit', accountId: o.userId, direction: 'credit', amountPaise: o.amountPaise },
            ], { meta: { orderId: o.razorpayOrderId } });
        }
        if (result === 'paid') await tell('USER', o.userId, { title: 'Deposit received', message: `${rs(o.amountPaise)} is in your ${DEPOSIT_NAME}. You can place orders and book rides now.`, link: '/deposit', kind: 'deposit_paid', key: paymentId });
        return { changed: result === 'paid' };
    };

    const verify = async (userId, body = {}) => {
        const orderId = text(body.razorpayOrderId);
        const paymentId = text(body.razorpayPaymentId);
        const signature = text(body.razorpaySignature, 500);
        if (!orderId || !paymentId || !signature) throw ApiError.badRequest('Payment details are missing');
        const o = await DepositOrder.findOne({ razorpayOrderId: orderId, userId: oid(userId) }).lean();
        if (!o) throw ApiError.badRequest('Payment does not belong to this account');
        if (o.status === 'created') {
            if (!(await gateway.verifySignature(orderId, paymentId, signature))) throw ApiError.badRequest('Payment verification failed');
            if (!(mock && paymentId.startsWith('mock_'))) {
                let remote;
                try { remote = await gateway.fetchPayment(paymentId); } catch {
                    throw ApiError.unavailable('Could not confirm the payment with the gateway. If money was deducted it will be added automatically.');
                }
                if (remote?.order_id !== orderId) throw ApiError.badRequest('Payment does not belong to this order');
                if (remote?.status !== 'captured') throw ApiError.badRequest('Payment has not been completed');
                if (Number(remote.amount) !== o.amountPaise) {
                    log.error(`deposit ${orderId}: gateway amount ${remote?.amount} != expected ${o.amountPaise}`);
                    throw ApiError.badRequest('Paid amount does not match the deposit. Please contact support.');
                }
            }
            await settle(o, paymentId);
        }
        return mine(userId);
    };

    /** The webhook's `payment.captured`, when the payment is not an order's or a wallet top-up's. */
    const settleCaptured = async (payment = {}) => {
        const orderId = text(payment.order_id);
        const paymentId = text(payment.id);
        const o = orderId && paymentId ? await DepositOrder.findOne({ razorpayOrderId: orderId }).lean() : null;
        if (!o) return { handled: false, reason: 'not a deposit' };
        if (o.status !== 'created') return { handled: true, changed: false };
        if (payment.status !== 'captured') return { handled: false, reason: 'not captured yet' };
        if (Number(payment.amount) !== o.amountPaise) {
            log.error(`deposit ${orderId}: webhook amount ${payment.amount} != expected ${o.amountPaise}`);
            return { handled: false, reason: 'amount mismatch' };
        }
        return { handled: true, ...(await settle(o, paymentId)) };
    };

    // ------------------------------------------------------------------------------------------ giving it back
    /** Hand a recorded release to the wallet. Keyed by the move, so repeating it pays once. */
    const payOut = async (m) => {
        await credit(String(m.userId), fromPaise(m.amountPaise), {
            referenceKey: `deposit-release:${m._id}`, type: 'addition', title: `${DEPOSIT_NAME} released`,
            description: m.kind === 'manual' ? 'Released by our team' : 'Released because of your spending', metadata: { source: 'deposit_release', moveId: String(m._id) },
        });
        await postEntries(`deposit-release:${m._id}`, 'deposit.release', [
            { account: 'deposit', accountId: m.userId, direction: 'debit', amountPaise: m.amountPaise },
            { account: 'customer', accountId: m.userId, direction: 'credit', amountPaise: m.amountPaise },
        ]);
        const first = await DepositMove.updateOne({ _id: m._id, credited: false }, { $set: { credited: true } });
        if (first.modifiedCount) await tell('USER', m.userId, { title: 'Money added to your wallet', message: `${rs(m.amountPaise)} from your ${DEPOSIT_NAME} is now in your wallet.`, link: '/wallet', kind: 'deposit_released', key: String(m._id) });
    };

    /**
     * Take money out of the deposit and record the move in one transaction; the wallet is credited right after (and by the sweep if that
     * fails). `filter` must still match the deposit, which is what stops two releases at once from both counting. Null when it did not match.
     */
    const release = async (userId, amountPaise, { kind, key, filter = {}, note = '', by = null }) => {
        const session = await mongoose.startSession();
        let m = null;
        try {
            await session.withTransaction(async () => {
                m = null;
                const d = await Deposit.findOneAndUpdate(
                    { userId: oid(userId), status: 'active', balancePaise: { $gte: amountPaise }, ...filter },
                    { $inc: { balancePaise: -amountPaise, releasedPaise: amountPaise, ...(kind === 'auto' ? { releases: 1 } : {}) } }, { new: true, session },
                ).lean();
                if (!d) return;
                [m] = await DepositMove.create([{ userId: oid(userId), kind, amountPaise, balanceAfterPaise: d.balancePaise, key, note, by, credited: false }], { session });
            });
        } finally { await session.endSession(); }
        if (m) await payOut(m).catch((err) => log.error(`deposit release ${m._id}: wallet credit failed, the sweep will retry: ${err.message}`));
        return m;
    };

    /** Count the customer's spending again and make every release it has earned. Safe to call at any time. */
    const recount = async (userId) => {
        let d = await Deposit.findOne({ userId: oid(userId), status: 'active' }).lean();
        if (!d || !d.paidAt) return 0;
        const spentPaise = await spent(userId, d.paidAt);
        await Deposit.updateOne({ _id: d._id }, { $set: { spentPaise, checkedAt: now() } });
        let made = 0;
        while (d && d.balancePaise > 0 && d.spendStepPaise > 0 && d.releasePaise > 0 && !capped(d) && spentPaise >= d.spendStepPaise * (d.releases + 1)) {
            const m = await release(userId, Math.min(d.releasePaise, d.balancePaise), { kind: 'auto', key: `auto:${d._id}:${d.releases + 1}`, filter: { releases: d.releases, balancePaise: d.balancePaise } });
            if (m) made += 1;
            d = await Deposit.findOne({ _id: d._id }).lean(); // a null `m` = another run was faster: look again
        }
        return made;
    };
    /** Something this customer bought was just completed. Never throws: it must not affect the order or ride that called it. */
    const onSpend = async (userId) => { try { if (userId) await recount(String(userId)); } catch (err) { log.error(`deposit recount of ${userId} failed (the sweep will retry): ${err.message}`); } };

    /** Safety net for a missed event or a crash: pays out recorded releases, then recounts the deposits looked at longest ago. */
    const sweep = async ({ limit = 300 } = {}) => {
        for (const m of await DepositMove.find({ credited: false, createdAt: { $lt: new Date(+now() - 60_000) } }).limit(limit).lean()) await payOut(m).catch((err) => log.error(`deposit release ${m._id}: ${err.message}`));
        const rows = await Deposit.find({ status: 'active', balancePaise: { $gt: 0 }, $or: [{ maxReleases: 0 }, { $expr: { $lt: ['$releases', '$maxReleases'] } }] }).sort({ checkedAt: 1 }).limit(limit).select('userId').lean();
        for (const r of rows) await onSpend(r.userId);
        return rows.length;
    };

    // ------------------------------------------------------------------------------------------ the admin's side
    const releaseManually = async (userId, amountPaise, { by = null, note = '' } = {}) => {
        const d = await Deposit.findOne({ userId: oid(userId) }).lean();
        if (d?.status !== 'active') throw ApiError.conflict('This customer has not paid a deposit', { code: 'DEPOSIT_NOT_PAID' });
        const m = await release(userId, amountPaise, { kind: 'manual', key: `manual:${new mongoose.Types.ObjectId()}`, note, by });
        if (!m) throw ApiError.badRequest(`Only ${rs(d.balancePaise)} is left in this deposit`, { code: 'DEPOSIT_TOO_LOW' });
        return m;
    };
    /** waived <-> due. A deposit that was paid is not touched. */
    const setWaived = async (userId, waived) => {
        const r = await Deposit.updateOne({ userId: oid(userId), status: waived ? 'due' : 'waived' }, { $set: { status: waived ? 'waived' : 'due' } });
        if (!r.modifiedCount) throw ApiError.conflict(waived ? 'Only a customer who still has to pay can be let through' : 'This customer was not let through', { code: 'DEPOSIT_STATE' });
    };
    const heldBy = async (userId) => fromPaise((await Deposit.findOne({ userId: oid(userId) }).select('balancePaise').lean())?.balancePaise);

    return { settings, saveSettings, onSignup, assertPaid, mine, createOrder, verify, settleCaptured, recount, onSpend, sweep, releaseManually, setWaived, heldBy };
};

export const deposits = createDeposits();

/** Route middleware for everything that places an order, ride or booking. Goes before `idempotency`, so a refusal is never replayed after paying. */
export const needDeposit = (req, _res, next) => { deposits.assertPaid(req.user.userId).then(() => next(), next); };
