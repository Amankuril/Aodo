import mongoose from 'mongoose';

/**
 * The Application Support Deposit: money a new customer pays once when they join, kept apart from the wallet and given back to the
 * wallet bit by bit as they spend. All amounts are integer paise.
 *
 *   payment_deposit_settings  one document: what the admin set for NEW customers.
 *   payment_deposits          one per customer the deposit applies to. The rules are copied here when the customer pays, so a later change
 *                             (or switching the feature off) never changes what a paid customer was promised.
 *   payment_deposit_moves     every rupee in or out of a deposit; rows are never changed except `credited` (the wallet got it).
 *   payment_deposit_orders    gateway payments started for a deposit.
 */
const { ObjectId } = mongoose.Schema.Types;
const paise = (extra = {}) => ({ type: Number, default: 0, min: 0, validate: { validator: Number.isSafeInteger, message: 'amounts are whole paise' }, ...extra });
const terms = () => ({ amountPaise: paise(), spendStepPaise: paise(), releasePaise: paise(), maxReleases: { type: Number, default: 0, min: 0 } }); // maxReleases 0 = no cap

const settingsSchema = new mongoose.Schema({ _id: { type: String, default: 'main' }, enabled: { type: Boolean, default: false }, ...terms(), updatedBy: { type: ObjectId, default: null } }, { collection: 'payment_deposit_settings', timestamps: true });

const depositSchema = new mongoose.Schema({
    userId: { type: ObjectId, required: true, unique: true },
    // due: has to pay before ordering | active: paid | waived: the admin let them order without it
    status: { type: String, enum: ['due', 'active', 'waived'], default: 'due' },
    ...terms(),
    balancePaise: paise(),
    releases: { type: Number, default: 0, min: 0 }, // automatic releases so far; the cap counts these only
    releasedPaise: paise(), // automatic + manual
    spentPaise: paise(), // completed spending since paying, as last counted
    paidAt: { type: Date, default: null },
    checkedAt: { type: Date, default: null },
}, { collection: 'payment_deposits', timestamps: true });
depositSchema.index({ status: 1, checkedAt: 1 });
depositSchema.index({ createdAt: -1 });

const moveSchema = new mongoose.Schema({
    userId: { type: ObjectId, required: true },
    kind: { type: String, enum: ['paid', 'auto', 'manual'], required: true },
    amountPaise: paise({ min: 1, required: true }),
    balanceAfterPaise: paise(),
    key: { type: String, required: true, unique: true },
    note: { type: String, default: '' },
    by: { type: ObjectId, default: null }, // the admin, for a manual release
    credited: { type: Boolean, default: true }, // false until the wallet has the money
}, { collection: 'payment_deposit_moves', timestamps: true });
moveSchema.index({ userId: 1, createdAt: -1 });
moveSchema.index({ credited: 1, createdAt: 1 }, { partialFilterExpression: { credited: false } });

const orderSchema = new mongoose.Schema({
    userId: { type: ObjectId, required: true, index: true },
    razorpayOrderId: { type: String, required: true, unique: true },
    ...terms(),
    status: { type: String, enum: ['created', 'paid', 'refunding', 'refunded', 'refund_failed'], default: 'created' },
    razorpayPaymentId: { type: String, default: '' },
}, { collection: 'payment_deposit_orders', timestamps: true });
orderSchema.index({ razorpayPaymentId: 1 }, { unique: true, partialFilterExpression: { razorpayPaymentId: { $gt: '' } } });

const model = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);
export const DepositSettings = model('DepositSettings', settingsSchema);
export const Deposit = model('Deposit', depositSchema);
export const DepositMove = model('DepositMove', moveSchema);
export const DepositOrder = model('DepositOrder', orderSchema);
