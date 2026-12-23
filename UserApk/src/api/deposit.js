import { api } from './client';

/**
 * The Application Support Deposit: money a new customer pays once and gets back in the wallet as they spend. In rupees:
 * { name, visible, required, status, amount, balance, released, spendStep, releaseAmount, maxReleases, releasesDone, releasesLeft, spent, nextReleaseIn, history }
 * `visible:false` = this customer has nothing to do with it and is shown nothing.
 */
export const getDeposit = () => api('/deposit');
/** The server makes the payment (the amount is never the app's); what comes back is what the Razorpay sheet needs. */
export const startDeposit = async () => (await api('/deposit/order', { method: 'POST', body: {} })).razorpay;
export const verifyDeposit = r => api('/deposit/verify', {
  method: 'POST',
  body: { razorpayOrderId: r.razorpay_order_id, razorpayPaymentId: r.razorpay_payment_id, razorpaySignature: r.razorpay_signature },
});
