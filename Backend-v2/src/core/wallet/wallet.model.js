import mongoose from 'mongoose';

/**
 * A customer's wallet (collection `food_user_wallets`). One per person, whichever app they use it from: food and
 * taxi customers are the same `users` documents, so one balance. The fields are the union of what food and taxi
 * wrote, kept additive: nothing either side relied on is renamed or removed.
 *
 * ONE SCHEMA, deliberately. Two schemas over one collection means a `.save()` through either drops the fields only
 * the other declares. Every vertical imports THIS model.
 *
 * The amount on a transaction is always positive; the direction is `type` (food: addition/deduction/refund) and
 * `kind` (taxi: credit/debit). Both are filled on every row, so each side's screen can read every row.
 */
const transactionSchema = new mongoose.Schema(
    {
        type: { type: String, enum: ['addition', 'deduction', 'refund'] },
        kind: { type: String, enum: ['credit', 'debit'] },
        amount: { type: Number, required: true, min: 0 },
        status: { type: String, default: 'Completed' },
        description: { type: String, default: '' },
        title: { type: String, default: '', trim: true },
        metadata: { type: Object, default: {} },
        razorpayOrderId: { type: String, default: null },
        razorpayPaymentId: { type: String, default: null },
        razorpaySignature: { type: String, default: null },
        counterpartyPhone: { type: String, default: '', trim: true },
        provider: { type: String, default: '', trim: true },
        providerOrderId: { type: String, default: '', trim: true },
        providerPaymentId: { type: String, default: '', trim: true },
        // How one credit or debit is refused a second time: a move with a reference that is already on the wallet does nothing.
        referenceKey: { type: String, default: '', trim: true },
    },
    { _id: true, timestamps: true },
);

const KIND_OF_TYPE = Object.freeze({ addition: 'credit', refund: 'credit', deduction: 'debit' });
const TYPE_OF_KIND = Object.freeze({ credit: 'addition', debit: 'deduction' });

transactionSchema.pre('validate', function fillDirection(next) {
    if (!this.kind && this.type) this.kind = KIND_OF_TYPE[this.type];
    if (!this.type && this.kind) this.type = TYPE_OF_KIND[this.kind];
    next();
});

/** A row with BOTH direction fields set. `$push` skips subdocument hooks, so atomic writers wrap the row in this. */
export const withBothDirections = (tx = {}) => {
    const out = { ...tx };
    if (!out.kind && out.type) out.kind = KIND_OF_TYPE[out.type];
    if (!out.type && out.kind) out.type = TYPE_OF_KIND[out.kind];
    return out;
};

const walletSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, index: true },
        balance: { type: Number, default: 0, min: 0, index: true },
        // Taxi's refund balance: money returned from a ride, kept apart from money the customer topped up (a product decision, not a storage one).
        refundWallet: { type: Number, default: 0, min: 0 },
        referralEarnings: { type: Number, default: 0 },
        transactions: { type: [transactionSchema], default: [] },
        paymentIds: { type: [String], default: [] }, // the Razorpay payment ids that credited this wallet (see the unique index below)
    },
    { collection: 'food_user_wallets', timestamps: true },
);

// A Razorpay payment credits ONE wallet, ever. The unique index makes "already added to another wallet" a database fact instead
// of a scan of every wallet. It is on `paymentIds`, a plain array that holds ONLY the payment ids (never a null): the old index was on
// `transactions.razorpayPaymentId`, and on an array of rows MongoDB indexes the rows WITHOUT a payment id as null too, as soon as the same
// wallet has one top-up. Two such wallets then collided on null, and a wallet payment failed with "razorpayPaymentId is already in use".
walletSchema.index(
    { paymentIds: 1 },
    { unique: true, partialFilterExpression: { paymentIds: { $type: 'string' } } },
);

// Every atomic write, from either vertical, gets both direction fields.
function normalisePushedTransactions() {
    const update = this.getUpdate?.();
    const push = update?.$push?.transactions;
    if (!push) return;
    if (Array.isArray(push.$each)) push.$each = push.$each.map(withBothDirections);
    else if (typeof push === 'object') update.$push.transactions = withBothDirections(push);
}
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate']) walletSchema.pre(op, normalisePushedTransactions);

export const CustomerWallet = mongoose.models.CustomerWallet || mongoose.model('CustomerWallet', walletSchema);
