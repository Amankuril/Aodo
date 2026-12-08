import mongoose from 'mongoose';
import { ApiError } from '../../../../platform/errors/ApiError.js';
import { round2 } from '../../../../core/pricing/money.js';
import { CustomerWallet } from '../../../../core/wallet/wallet.model.js';

/**
 * Pay-with-wallet and refund-to-wallet on the customer's wallet (rupees). Every move carries a `referenceKey`; a
 * move whose key is already on the wallet changes nothing, so a retried order or a repeated refund cannot
 * double-spend or double-credit. The balance check and the deduction are ONE conditional update.
 */
const uid = (id) => new mongoose.Types.ObjectId(String(id));

export const debitCustomerWallet = async (userId, rupees, { key, description = 'Order payment', orderId = null } = {}) => {
    const amount = round2(rupees);
    if (!(amount > 0)) throw ApiError.badRequest('Invalid wallet amount');
    const r = await CustomerWallet.updateOne(
        { userId: uid(userId), balance: { $gte: amount }, 'transactions.referenceKey': { $ne: key } },
        { $inc: { balance: -amount }, $push: { transactions: { type: 'deduction', amount, description, referenceKey: key, metadata: { orderId: orderId && String(orderId) } } } },
    );
    if (r.modifiedCount) return { applied: true };
    if (await CustomerWallet.exists({ userId: uid(userId), 'transactions.referenceKey': key })) return { applied: false };
    throw ApiError.badRequest('Insufficient wallet balance', { code: 'INSUFFICIENT_FUNDS' });
};

export const creditCustomerWallet = async (userId, rupees, { key, description = 'Order refund', orderId = null, type = 'refund' } = {}) => {
    const amount = round2(rupees);
    if (!(amount > 0)) return { applied: false };
    const attempt = () => CustomerWallet.updateOne(
        { userId: uid(userId), 'transactions.referenceKey': { $ne: key } },
        { $inc: { balance: amount }, $push: { transactions: { type, amount, description, referenceKey: key, metadata: { orderId: orderId && String(orderId) } } } },
    );
    let r = await attempt();
    if (r.modifiedCount) return { applied: true };
    if (await CustomerWallet.exists({ userId: uid(userId), 'transactions.referenceKey': key })) return { applied: false };
    // No wallet yet: create an empty one (a concurrent creator is fine) and apply again.
    try { await CustomerWallet.create({ userId: uid(userId), balance: 0 }); } catch (err) { if (err?.code !== 11000) throw err; }
    r = await attempt();
    return { applied: Boolean(r.modifiedCount) };
};
