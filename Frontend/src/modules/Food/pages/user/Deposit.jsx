import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, Check, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { userAPI } from "@food/api"
import { initRazorpayPayment } from "@food/utils/razorpay"
import { getCompanyNameAsync } from "@food/utils/businessSettings"
import useAppBackNavigation from "@food/hooks/useAppBackNavigation"
import AnimatedPage from "@food/components/user/AnimatedPage"

const NAME = "Application Support Deposit"
const rs = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
const errOf = (e, fallback) => e?.response?.data?.message || e?.message || fallback
const when = (d) => new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
const MOVE = { paid: "Deposit paid", auto: "Moved to your wallet", manual: "Moved to wallet by our team" }

/** The customer's Application Support Deposit: paying it, then what is left, how the next release is earned and the history. */
export default function Deposit() {
  const goBack = useAppBackNavigation()
  const [d, setD] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)

  const load = useCallback(async () => {
    try {
      setD((await userAPI.getDeposit())?.data?.data || null)
      setError("")
    } catch (e) {
      setError(errOf(e, "Could not load your deposit"))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const done = () => { lock.current = false; setBusy(false) }
  const pay = async () => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      const { razorpay } = (await userAPI.createDepositOrder()).data.data
      const [company, profile] = await Promise.all([getCompanyNameAsync(), userAPI.getProfile().catch(() => null)])
      const user = profile?.data?.data?.user || {}
      await initRazorpayPayment({
        key: razorpay.key, amount: razorpay.amount, currency: razorpay.currency || "INR", order_id: razorpay.orderId, name: company, description: NAME,
        prefill: { name: user.name || "", email: user.email || "", contact: String(user.phone || "").replace(/\D/g, "").slice(-10) },
        handler: async (r) => {
          try {
            const res = await userAPI.verifyDeposit({ razorpayOrderId: r.razorpay_order_id, razorpayPaymentId: r.razorpay_payment_id, razorpaySignature: r.razorpay_signature })
            setD(res.data.data)
            toast.success("Deposit paid. You can order and book rides now.")
          } catch (e) {
            toast.error(errOf(e, "Could not confirm the payment. If money was deducted it will be added automatically."))
            load()
          } finally { done() }
        },
        onError: (e) => { toast.error(e?.description || "Payment failed. Please try again."); done() },
        onClose: done,
      })
    } catch (e) {
      toast.error(errOf(e, "Could not start the payment. Please try again."))
      done()
      load()
    }
  }

  const due = Boolean(d?.required)
  const card = "rounded-xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-[#1a1a1a] p-5"
  return (
    <AnimatedPage className="min-h-screen bg-gray-50 dark:bg-[#0a0a0a]">
      <div className="sticky top-0 z-10 bg-white dark:bg-[#1a1a1a] border-b border-gray-100 dark:border-gray-800">
        <div className="max-w-2xl mx-auto flex items-center gap-3 px-4 py-4">
          <button type="button" aria-label="Go back" onClick={goBack} className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800">
            <ArrowLeft className="h-5 w-5 text-gray-700 dark:text-white" />
          </button>
          <h1 className="text-lg font-bold text-gray-900 dark:text-white">{NAME}</h1>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-gray-500" /></div>
        ) : error ? (
          <div className={card}>
            <p className="text-sm text-red-600">{error}</p>
            <button type="button" onClick={load} className="mt-3 text-sm font-medium underline text-gray-800 dark:text-gray-200">Try again</button>
          </div>
        ) : !d?.visible ? (
          <div className={card}><p className="text-sm text-gray-600 dark:text-gray-300">There is no deposit to pay on your account.</p></div>
        ) : (
          <>
            <div className={card}>
              <p className="text-sm text-gray-500 dark:text-gray-400">{due ? "One-time deposit" : "Left in your deposit"}</p>
              <p className="text-4xl font-bold text-gray-900 dark:text-white mt-1">{rs(due ? d.amount : d.balance)}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                {due ? "You get it back in your wallet as you spend." : `Paid ${rs(d.amount)}, ${rs(d.released)} moved to your wallet.`}
              </p>
              {due ? (
                <button type="button" disabled={busy} onClick={pay} className="mt-5 w-full rounded-lg bg-green-600 hover:bg-green-700 text-white font-semibold py-3 disabled:opacity-60">
                  {busy ? "Please wait..." : `Pay ${rs(d.amount)}`}
                </button>
              ) : d.nextReleaseIn !== null ? (
                <p className="mt-4 text-sm font-medium text-gray-900 dark:text-white">
                  Spend {rs(d.nextReleaseIn)} more to get {rs(Math.min(d.releaseAmount, d.balance))}.
                  {d.releasesLeft !== null ? ` ${d.releasesLeft} of ${d.maxReleases} releases left.` : ""}
                </p>
              ) : (
                <p className="mt-4 text-sm font-medium text-gray-900 dark:text-white">
                  {d.balance > 0 ? `All ${d.maxReleases} releases are done. The rest stays in your deposit.` : "Your whole deposit is back in your wallet."}
                </p>
              )}
            </div>

            <div className={card}>
              <h2 className="font-semibold text-gray-900 dark:text-white">How it works</h2>
              <ul className="mt-3 space-y-2 text-sm text-gray-600 dark:text-gray-300">
                {[
                  due ? "You can browse without it. It is needed before your first order, ride or booking." : null,
                  `For every ${rs(d.spendStep)} you spend on completed orders, rides and services, ${rs(d.releaseAmount)} moves to your wallet.`,
                  d.maxReleases ? `This happens up to ${d.maxReleases} ${d.maxReleases === 1 ? "time" : "times"}. Anything left stays in your deposit.` : "This goes on until your whole deposit is back in your wallet.",
                ].filter(Boolean).map((t) => <li key={t} className="flex gap-2"><Check className="h-4 w-4 mt-0.5 shrink-0 text-green-600" />{t}</li>)}
              </ul>
            </div>

            {d.history?.length ? (
              <div className={card}>
                <h2 className="font-semibold text-gray-900 dark:text-white">History</h2>
                <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800">
                  {d.history.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">{MOVE[m.kind]}</p>
                        <p className="text-xs text-gray-500">{when(m.createdAt)}</p>
                      </div>
                      <span className="text-sm font-semibold text-gray-900 dark:text-white">{m.kind === "paid" ? "+" : "-"}{rs(m.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>
    </AnimatedPage>
  )
}
