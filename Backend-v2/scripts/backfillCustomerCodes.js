/**
 * Gives every customer who has no customer number yet one (AODO100001, AODO100002, ...), oldest account first.
 * New sign-ups get theirs automatically (core/customers/customer.model.js); this is for the accounts made before that.
 * Safe to repeat: an account that already has a number is never touched.
 *
 *   node scripts/backfillCustomerCodes.js            report only
 *   node scripts/backfillCustomerCodes.js --apply    give the missing numbers
 */
import mongoose from 'mongoose';
import { config } from '../src/platform/config/env.js';
import { Customer, ensureCustomerCode } from '../src/core/customers/customer.model.js';

const apply = process.argv.includes('--apply');
const missing = { customerCode: { $not: { $type: 'string' } } };

await mongoose.connect(config.mongo?.uri || process.env.MONGODB_URI, { serverSelectionTimeoutMS: 30000 });
const total = await Customer.countDocuments({});
const todo = await Customer.countDocuments(missing);
console.log(`customers: ${total}, without a number: ${todo}`);

if (apply) await Customer.createIndexes(); // only adds missing indexes (the unique one on customerCode); never drops one

if (apply && todo) {
    let done = 0;
    const cursor = Customer.find(missing).select('_id createdAt').sort({ createdAt: 1, _id: 1 }).lean().cursor();
    for await (const c of cursor) {
        await ensureCustomerCode(c);
        done += 1;
        if (done % 200 === 0) console.log(`  ${done}/${todo}`);
    }
    console.log(`numbered ${done} customers`);
} else if (todo) {
    console.log('run again with --apply to give them numbers');
}

await mongoose.disconnect();
