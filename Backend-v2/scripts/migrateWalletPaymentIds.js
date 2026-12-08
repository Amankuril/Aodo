/**
 * One-off, safe to repeat: moves the wallet payment-id uniqueness from the old multikey index on `transactions.razorpayPaymentId`
 * (which collided on null between two wallets that each had a top-up, so a wallet payment failed) to the new `paymentIds` array.
 *
 *   node scripts/migrateWalletPaymentIds.js
 */
import mongoose from 'mongoose';
import { config } from '../src/platform/config/env.js';

await mongoose.connect(config.mongo?.uri || process.env.MONGODB_URI, { serverSelectionTimeoutMS: 30000 });
const c = mongoose.connection.db.collection('food_user_wallets');
for (const ix of await c.indexes()) {
    if (JSON.stringify(ix.key) === JSON.stringify({ 'transactions.razorpayPaymentId': 1 })) { await c.dropIndex(ix.name); console.log('dropped old index', ix.name); }
}
const cur = c.find({ 'transactions.razorpayPaymentId': { $type: 'string' } });
let n = 0;
for await (const w of cur) {
    const ids = [...new Set((w.transactions || []).map((t) => t.razorpayPaymentId).filter((x) => typeof x === 'string' && x))];
    await c.updateOne({ _id: w._id }, { $set: { paymentIds: ids } });
    n += 1;
}
console.log('wallets backfilled:', n);
await c.createIndex({ paymentIds: 1 }, { unique: true, partialFilterExpression: { paymentIds: { $type: 'string' } } });
console.log('new index ready');
await mongoose.disconnect();
