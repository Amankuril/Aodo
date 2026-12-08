import mongoose from 'mongoose';
import { ApiError } from '../../platform/errors/ApiError.js';
import { CustomerWallet, withBothDirections } from './wallet.model.js';

/**
 * A customer's spendable wallet. Amounts are rupees (the collection's unit), rounded to paise on every move.
 *
 * EVERY MOVE IS ONE ATOMIC WRITE on one document, and carries a `referenceKey` (e.g. `order-debit:<orderId>`,
 * `topup:<razorpayPaymentId>`). A move whose key is already on the wallet does nothing and says so, so a retried
 * request, a replayed webhook or a double tap cannot pay or charge twice. Debit also needs `balance >= amount` in the
 * same write, so two orders racing for the last Rs 100 cannot both win. No multi-document transaction, so it works on
 * a standalone MongoDB too.
 *
 * Returns { applied, duplicate, balance }. `duplicate:true` means "this exact move was already done": callers treat
 * that as success.
 */
const MAX_CREDIT_ATTEMPTS = 5;
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const oid = (v) => new mongoose.Types.ObjectId(String(v));

const validAmount = (amount) => {
    const a = round2(amount);
    if (!Number.isFinite(a) || a <= 0) throw ApiError.badRequest('Amount must be more than zero');
    return a;
};
const needKey = (key) => {
    if (!key || typeof key !== 'string') throw new Error('wallet movement needs a referenceKey');
    return key;
};

const row = (type, amount, key, { description = '', title = '', metadata = {}, razorpayOrderId = null, razorpayPaymentId = null } = {}) =>
    withBothDirections({
        type, amount, status: 'Completed', description, title, metadata, razorpayOrderId, razorpayPaymentId, referenceKey: key,
        createdAt: new Date(), updatedAt: new Date(),
    });

export const getBalance = async (userId) => (await CustomerWallet.findOne({ userId: oid(userId) }).select('balance').lean())?.balance ?? 0;

/** Add money. `type` is 'addition' (top-up, gift) or 'refund' (money returned from an order). */
export const credit = async (userId, amount, { referenceKey, type = 'addition', ...details } = {}) => {
    const a = validAmount(amount);
    const key = needKey(referenceKey);
    const uid = oid(userId);
    const payId = typeof details.razorpayPaymentId === 'string' && details.razorpayPaymentId ? details.razorpayPaymentId : null;
    const update = [
        {
            $set: {
                balance: { $round: [{ $add: [{ $ifNull: ['$balance', 0] }, a] }, 2] },
                transactions: { $concatArrays: [{ $ifNull: ['$transactions', []] }, [{ $literal: { ...row(type, a, key, details), _id: new mongoose.Types.ObjectId() } }]] },
                paymentIds: { $concatArrays: [{ $ifNull: ['$paymentIds', []] }, payId ? [payId] : []] },
            },
        },
    ];
    // The filter excludes a wallet that already has this key, so the upsert tries to INSERT in two situations that both end in a
    // duplicate-key error on `userId`: (1) this key was already applied (a replay: say so), or (2) another credit created this
    // brand-new wallet a moment ago and this one simply lost the race to create the document (apply it now, on the wallet that
    // exists). Treating (2) as a replay silently dropped the money, so look at the wallet to tell them apart and retry.
    for (let attempt = 0; attempt < MAX_CREDIT_ATTEMPTS; attempt += 1) {
        try {
            const res = await CustomerWallet.collection.findOneAndUpdate(
                { userId: uid, 'transactions.referenceKey': { $ne: key } },
                update,
                { upsert: true, returnDocument: 'after', projection: { balance: 1 } },
            );
            const doc = res?.value === undefined ? res : res.value;
            return { applied: true, duplicate: false, balance: doc?.balance ?? 0 };
        } catch (err) {
            if (err?.code !== 11000) throw err;
            // This gateway payment is already on another wallet.
            if (/razorpayPaymentId|paymentIds/.test(err.message || '')) {
                throw ApiError.conflict('This payment has already been added to a wallet', { code: 'PAYMENT_ALREADY_USED' });
            }
            if (await hasMove(uid, key)) return { applied: false, duplicate: true, balance: await getBalance(uid) };
            // The wallet exists but does not have this key: the race above. Try again; it now updates instead of inserting.
        }
    }
    throw ApiError.unavailable('Could not update the wallet right now. Please try again.');
};

/** Spend money. Fails with 400 INSUFFICIENT_FUNDS rather than going negative. */
export const debit = async (userId, amount, { referenceKey, ...details } = {}) => {
    const a = validAmount(amount);
    const key = needKey(referenceKey);
    const uid = oid(userId);
    const res = await CustomerWallet.collection.findOneAndUpdate(
        { userId: uid, balance: { $gte: a }, 'transactions.referenceKey': { $ne: key } },
        [
            {
                $set: {
                    balance: { $round: [{ $subtract: ['$balance', a] }, 2] },
                    transactions: { $concatArrays: [{ $ifNull: ['$transactions', []] }, [{ $literal: { ...row('deduction', a, key, details), _id: new mongoose.Types.ObjectId() } }]] },
                },
            },
        ],
        { returnDocument: 'after', projection: { balance: 1 } },
    );
    const doc = res?.value === undefined ? res : res.value;
    if (doc) return { applied: true, duplicate: false, balance: doc.balance };

    // Nothing matched: this key was already used (replay), or the balance is short.
    const existing = await CustomerWallet.findOne({ userId: uid, 'transactions.referenceKey': key }).select('balance').lean();
    if (existing) return { applied: false, duplicate: true, balance: existing.balance };
    throw ApiError.badRequest('Insufficient wallet balance', { code: 'INSUFFICIENT_FUNDS' });
};

/** Has this key been applied to this wallet? */
export const hasMove = async (userId, referenceKey) =>
    Boolean(await CustomerWallet.exists({ userId: oid(userId), 'transactions.referenceKey': referenceKey }));
