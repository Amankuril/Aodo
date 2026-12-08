import mongoose from 'mongoose';
import { logger } from '../../../../platform/logger/logger.js';
import { events as defaultEvents, EVENTS } from '../../../../core/realtime/events.js';
import { CustomerWallet, withBothDirections } from '../../../../core/wallet/wallet.model.js';
import { postEntries, toPaise } from '../../../../core/ledger/ledger.js';
import { getPushService } from '../../../../core/notifications/push.js';
import { FoodOrder } from '../../../../engines/commerce/orders/order.model.js';
import { FoodCashbackSettings } from './adminPages.models.js';

/**
 * Cashback, ported from the old cashback.service.js:
 *   - credited ONCE per order, when the order is DELIVERED (never on payment: a paid order that is cancelled earns none);
 *   - percentage of the item subtotal (capped by maxCashback) or a flat amount, in WHOLE rupees rounded down;
 *   - minOrderValue, firstOrderOnly and perUserLimit as before.
 * Changes from the old code:
 *   - the wallet credit is one atomic write keyed `cashback:<orderId>`; perUserLimit is checked inside that same write, so two
 *     orders delivered together cannot both pass a limit of 1;
 *   - the platform pays it, so it is posted to the ledger (platform debit, customer credit) under the same key;
 *   - the offer used is the newest enabled one whose dates cover the time the order was PLACED.
 * Never throws: a cashback problem must not affect the delivery that triggered it.
 */
const oid = (v) => new mongoose.Types.ObjectId(String(v));
export const CASHBACK_OFF = Object.freeze({ isEnabled: false, cashbackType: 'percentage', cashbackValue: 0, minOrderValue: 0, maxCashback: 0, firstOrderOnly: false, perUserLimit: 0 });

/** The offer in force at `at` (default now), or null. */
export const activeCashback = async (at = new Date()) => FoodCashbackSettings.findOne({
    isActive: true, isEnabled: true,
    $and: [{ $or: [{ startDate: null }, { startDate: { $lte: at } }] }, { $or: [{ endDate: null }, { endDate: { $gte: at } }] }],
}).sort({ createdAt: -1 }).lean();

/** What the customer app shows ("earn 5% cashback"): the live offer, or "off". */
export const publicCashbackSettings = async () => {
    const s = await activeCashback();
    if (!s) return { ...CASHBACK_OFF };
    return {
        isEnabled: true, title: s.title || '', cashbackType: s.cashbackType, cashbackValue: Number(s.cashbackValue) || 0, minOrderValue: Number(s.minOrderValue) || 0,
        maxCashback: Number(s.maxCashback) || 0, firstOrderOnly: Boolean(s.firstOrderOnly), perUserLimit: Number(s.perUserLimit) || 0, endDate: s.endDate || null,
    };
};

/** Pure: the cashback an order subtotal earns under `s`. */
export const computeCashbackAmount = (s, subtotal) => {
    if (!s?.isEnabled) return 0;
    const base = Number(subtotal) || 0;
    if (base <= 0 || base < (Number(s.minOrderValue) || 0)) return 0;
    const value = Number(s.cashbackValue) || 0;
    if (value <= 0) return 0;
    let amount = s.cashbackType === 'flat' ? value : (base * value) / 100;
    const cap = Number(s.maxCashback) || 0;
    if (s.cashbackType === 'percentage' && cap > 0) amount = Math.min(amount, cap);
    return Math.max(0, Math.floor(amount));
};

const isCashback = { $eq: ['$$t.metadata.source', 'cashback'] };

export const createCashback = ({ Order = FoodOrder, push = null, log = logger } = {}) => {
    const awardOrderCashback = async (orderId) => {
        try {
            if (!mongoose.Types.ObjectId.isValid(String(orderId))) return { awarded: false, reason: 'invalid_order' };
            const order = await Order.findById(orderId).select('_id order_id userId pricing.subtotal orderStatus createdAt').lean();
            if (!order) return { awarded: false, reason: 'order_not_found' };
            if (order.orderStatus !== 'delivered') return { awarded: false, reason: 'not_delivered' };
            if (!order.userId) return { awarded: false, reason: 'no_customer' };
            const offer = await activeCashback(order.createdAt || new Date());
            if (!offer) return { awarded: false, reason: 'disabled' };
            const amount = computeCashbackAmount(offer, order.pricing?.subtotal);
            if (amount <= 0) return { awarded: false, reason: 'not_eligible' };

            const uid = oid(order.userId);
            const key = `cashback:${order._id}`;
            if (await CustomerWallet.exists({ userId: uid, 'transactions.referenceKey': key })) return { awarded: false, reason: 'already_awarded' };
            if (offer.firstOrderOnly && await Order.countDocuments({ userId: uid, orderStatus: 'delivered' }) > 1) return { awarded: false, reason: 'not_first_order' };

            const limit = Number(offer.perUserLimit) || 0;
            const filter = { userId: uid, 'transactions.referenceKey': { $ne: key } };
            if (limit > 0) filter.$expr = { $lt: [{ $size: { $filter: { input: { $ifNull: ['$transactions', []] }, as: 't', cond: isCashback } } }, limit] };
            const row = withBothDirections({
                type: 'addition', amount, status: 'Completed', title: 'Cashback', description: `Cashback on order ${order.order_id || order._id}`,
                metadata: { source: 'cashback', orderId: String(order._id), orderDisplayId: order.order_id || String(order._id), offerId: String(offer._id) },
                referenceKey: key, createdAt: new Date(), updatedAt: new Date(), _id: new mongoose.Types.ObjectId(),
            });
            // The wallet first (no-op when it exists): MongoDB refuses an upsert whose filter uses $expr.
            try {
                await CustomerWallet.collection.updateOne({ userId: uid }, { $setOnInsert: { userId: uid, balance: 0, transactions: [], createdAt: new Date(), updatedAt: new Date() } }, { upsert: true });
            } catch (err) { if (err?.code !== 11000) throw err; }
            const res = await CustomerWallet.collection.findOneAndUpdate(filter, [{ $set: {
                balance: { $round: [{ $add: [{ $ifNull: ['$balance', 0] }, amount] }, 2] },
                transactions: { $concatArrays: [{ $ifNull: ['$transactions', []] }, [{ $literal: row }]] },
            } }], { returnDocument: 'after', projection: { _id: 1 } });
            const doc = res?.value === undefined ? res : res.value;
            if (!doc) {
                // The filter missed: this order was already paid, or the customer reached the limit.
                const paid = await CustomerWallet.exists({ userId: uid, 'transactions.referenceKey': key });
                return { awarded: false, reason: paid ? 'already_awarded' : 'per_user_limit_reached' };
            }
            await postEntries(key, 'customer.cashback', [
                { account: 'platform', accountId: null, direction: 'debit', amountPaise: toPaise(amount) },
                { account: 'customer', accountId: uid, direction: 'credit', amountPaise: toPaise(amount) },
            ], { orderId: order._id, meta: { offerId: String(offer._id) } });
            try {
                await (push || getPushService()).deliver({ type: 'USER', id: uid }, {
                    title: 'Cashback credited', message: `Rs ${amount} cashback was added to your wallet for order #${order.order_id || ''}.`,
                    link: '/wallet', category: 'payment', dedupeKey: key, data: { type: 'cashback_credited', amount: String(amount), orderId: String(order._id) },
                });
            } catch (err) { log.error(`cashback push failed for ${order._id}: ${err.message}`); }
            return { awarded: true, amount };
        } catch (err) {
            log.error(`cashback award failed for ${orderId}: ${err.message}`);
            return { awarded: false, reason: 'error' };
        }
    };
    return { awardOrderCashback };
};

/** Award cashback whenever an order becomes delivered. One subscription per bus; returns the unsubscribe. */
const subscribed = new WeakMap();
export const startCashbackOnDelivery = ({ bus = defaultEvents, cashback = createCashback() } = {}) => {
    if (subscribed.has(bus)) return subscribed.get(bus);
    const off = bus.subscribe(async (event) => {
        if (event.type === EVENTS.ORDER_STATUS_CHANGED && event.payload?.to === 'delivered' && event.payload.orderMongoId) {
            await cashback.awardOrderCashback(event.payload.orderMongoId);
        }
    });
    const stop = () => { subscribed.delete(bus); off(); };
    subscribed.set(bus, stop);
    return stop;
};
