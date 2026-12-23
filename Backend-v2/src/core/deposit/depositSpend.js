import mongoose from 'mongoose';

/**
 * What a customer really spent since `since`, over every service, in paise: work that was finished and paid for, less anything refunded.
 * Cancelled and unfinished bookings are not spending. Counted from the bookings themselves each time, so nothing can be counted twice
 * or missed. The models are found by name (core does not import a vertical); one that is not loaded counts as nothing.
 */
const num = (path) => ({ $ifNull: [path, 0] });
const SOURCES = [
    ...['FoodOrder', 'QCOrder'].map((model) => ({ // a Dailyneeds return is written to the same refund field
        model, user: 'userId', match: { orderStatus: 'delivered' }, rupees: { $subtract: [num('$pricing.total'), num('$payment.refund.amount')] },
    })),
    { model: 'TaxiRide', user: 'userId', match: { status: 'completed', 'parcel.payer': { $ne: 'receiver' } }, rupees: num('$fare') }, // rides, parcels, outstation
    { model: 'TaxiRentalBookingRequest', user: 'userId', match: { status: 'completed' }, rupees: num('$finalCharge') },
    { model: 'SVBooking', user: 'customerId', match: { status: 'completed', 'payment.status': 'paid', 'payment.method': { $ne: 'waived' } }, rupees: { $divide: [num('$finalPaise'), 100] } },
];

export const spentSince = async (userId, since) => {
    const id = new mongoose.Types.ObjectId(String(userId));
    const parts = await Promise.all(SOURCES.map(async ({ model, user, match, rupees }) => {
        const M = mongoose.models[model];
        if (!M) return 0;
        const [r] = await M.aggregate([
            { $match: { [user]: id, createdAt: { $gte: since }, ...match } },
            { $group: { _id: null, paise: { $sum: { $round: [{ $multiply: [{ $max: [rupees, 0] }, 100] }, 0] } } } },
        ]);
        return Math.round(r?.paise || 0);
    }));
    return parts.reduce((a, b) => a + b, 0);
};
