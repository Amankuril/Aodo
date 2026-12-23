const PAGE = "/user/deposit"

/**
 * The server refused an order, ride or booking because this new customer still owes the Application Support Deposit: open the page where
 * they pay it. Called by every API client's error handler, so no checkout screen has to know about it. True when it was that refusal.
 */
export const openDepositIfRequired = (error) => {
  const body = error?.response?.data
  if (error?.response?.status !== 403 || body?.code !== "DEPOSIT_REQUIRED") return false
  if (typeof window !== "undefined" && !window.location.pathname.endsWith(PAGE)) window.location.assign(PAGE)
  return true
}
