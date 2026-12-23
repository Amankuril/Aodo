import { useCallback, useEffect, useRef, useState } from "react"
import { Loader2, Search, ShieldCheck, X } from "lucide-react"
import { toast } from "sonner"
import { adminAPI } from "@food/api"
import { confirmDialog } from "@/core/components/confirm/confirmDialog"

const NAME = "Application Support Deposit"
const LIMIT = 20
const dataOf = (res) => res?.data?.data || {}
const errOf = (err, fallback) => err?.response?.data?.message || fallback
const rs = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "-")
const STATUS = {
  active: ["Paid", "bg-green-100 text-green-700"],
  due: ["Not paid", "bg-amber-100 text-amber-800"],
  waived: ["Let through", "bg-slate-100 text-slate-700"],
}
const MOVE = { paid: "Paid by customer", auto: "Released by spending", manual: "Released by admin" }
const TABS = [["", "All"], ["active", "Paid"], ["due", "Not paid"], ["waived", "Let through"]]
const input = "w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
const labelCls = "block text-sm font-semibold text-slate-700 mb-2"

const Badge = ({ status }) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS[status]?.[1] || ""}`}>{STATUS[status]?.[0] || status}</span>

/** What new customers have to pay and how they get it back. Customers who already paid keep the rules they paid under. */
function Settings({ onSaved }) {
  const [form, setForm] = useState(null)
  const [totals, setTotals] = useState(null)
  const [saved, setSaved] = useState(null)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const { settings: s, totals: t } = dataOf(await adminAPI.getDepositSettings())
      setForm({ amount: s.amount || "", spendStep: s.spendStep || "", releaseAmount: s.releaseAmount || "", capped: s.maxReleases > 0, maxReleases: s.maxReleases || "" })
      setSaved(s); setTotals(t); setError("")
    } catch (e) { setError(errOf(e, "Could not load the deposit settings")) }
  }, [])
  useEffect(() => { load() }, [load])

  if (error) return <div className="bg-white rounded-xl border border-slate-200 p-6 mb-6 text-sm text-red-600">{error} <button type="button" onClick={load} className="underline ml-2">Retry</button></div>
  if (!form) return <div className="bg-white rounded-xl border border-slate-200 p-10 mb-6 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const n = (k) => Number(form[k]) || 0
  const cap = form.capped ? n("maxReleases") : 0
  const ready = n("amount") > 0 && n("spendStep") > 0 && n("releaseAmount") > 0 && n("releaseAmount") <= n("amount") && (!form.capped || cap > 0)
  const times = ready ? Math.ceil(n("amount") / n("releaseAmount")) : 0
  const back = ready ? Math.min(n("amount"), n("releaseAmount") * (cap ? Math.min(cap, times) : times)) : 0

  const save = async (enabled) => {
    if (!ready) { toast.error(n("releaseAmount") > n("amount") ? "The release amount cannot be more than the deposit" : "Fill in every amount first"); return }
    if (enabled !== saved.enabled) {
      const question = enabled
        ? `Switch on the ${NAME}? Customers who sign up from now on must pay ${rs(n("amount"))} before their first order, ride or booking. Existing customers are not affected.`
        : `Switch off the ${NAME}? New customers will not see it, and customers who have not paid can order without it. Customers who already paid keep getting their money back as before.`
      if (!(await confirmDialog(question))) return
    }
    setSaving(true)
    try {
      await adminAPI.saveDepositSettings({ enabled, amount: n("amount"), spendStep: n("spendStep"), releaseAmount: n("releaseAmount"), maxReleases: cap })
      toast.success("Deposit settings saved")
      await load()
      onSaved()
    } catch (e) { toast.error(errOf(e, "Could not save the settings")) } finally { setSaving(false) }
  }

  const amount = (k, label, hint) => (
    <div>
      <label className={labelCls} htmlFor={`dep-${k}`}>{label}</label>
      <input id={`dep-${k}`} type="number" min="1" step="0.01" className={input} value={form[k]} onChange={(e) => set(k, e.target.value)} />
      <p className="text-xs text-slate-500 mt-1">{hint}</p>
    </div>
  )
  return (
    <>
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500 flex items-center justify-center"><ShieldCheck className="w-5 h-5 text-white" /></div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{NAME}</h1>
              <p className="text-sm text-slate-500">New customers pay it once and get it back in their wallet as they spend.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded-full text-sm font-semibold ${saved.enabled ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>{saved.enabled ? "On for new customers" : "Off"}</span>
            <button type="button" disabled={saving} onClick={() => save(!saved.enabled)} className={`px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-60 ${saved.enabled ? "border border-red-200 text-red-600" : "bg-green-600 text-white"}`}>
              {saved.enabled ? "Switch off" : "Switch on"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {amount("amount", "Deposit amount (₹)", "What a new customer pays, for example 999")}
          {amount("spendStep", "On every spend of (₹)", "Completed orders, rides and services, for example 300")}
          {amount("releaseAmount", "Release to wallet (₹)", "Moves from the deposit to the wallet, for example 200")}
          <div>
            <label className={labelCls} htmlFor="dep-cap">How many times</label>
            <select id="dep-cap" className={`${input} bg-white`} value={form.capped ? "cap" : "all"} onChange={(e) => set("capped", e.target.value === "cap")}>
              <option value="all">Until the deposit is empty</option>
              <option value="cap">Only a set number of times</option>
            </select>
            {form.capped ? <input type="number" min="1" step="1" aria-label="Number of releases" placeholder="For example 3" className={`${input} mt-2`} value={form.maxReleases} onChange={(e) => set("maxReleases", e.target.value)} /> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 mt-6">
          <p className="text-sm text-slate-600 max-w-2xl">
            {ready ? `The customer pays ${rs(n("amount"))}. Every ${rs(n("spendStep"))} spent returns ${rs(n("releaseAmount"))}, so ${rs(back)} comes back${back < n("amount") ? ` and ${rs(n("amount") - back)} stays in the deposit until you release it` : " in full"}.` : "Fill in the amounts to see how it works out."}
            {" "}Changes apply to customers who pay from now on.
          </p>
          <button type="button" disabled={saving} onClick={() => save(saved.enabled)} className="px-6 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60">{saving ? "Saving..." : "Save"}</button>
        </div>
      </div>
      {totals ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[["Customers who paid", totals.paid], ["Not paid yet", totals.due], ["Held in deposits", rs(totals.held)], ["Released to wallets", rs(totals.released)]].map(([k, v]) => (
            <div key={k} className="bg-white rounded-xl border border-slate-200 p-4"><p className="text-xs text-slate-500">{k}</p><p className="text-xl font-bold text-slate-900 mt-1">{v}</p></div>
          ))}
        </div>
      ) : null}
      {totals?.refundsToCheck ? <p className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{totals.refundsToCheck} double payment(s) could not be refunded automatically. Please refund them in Razorpay.</p> : null}
    </>
  )
}

/** One customer: the numbers, a manual release, and the history. */
function Detail({ userId, onClose, onChanged }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState("")
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { setData(dataOf(await adminAPI.getDepositDetail(userId))); setError("") } catch (e) { setError(errOf(e, "Could not load this customer")) }
  }, [userId])
  useEffect(() => { load() }, [load])

  const act = async (question, call, done) => {
    if (busy || !(await confirmDialog(question))) return
    setBusy(true)
    try {
      setData(dataOf(await call()))
      setAmount(""); setNote("")
      toast.success(done)
      onChanged()
    } catch (e) { toast.error(errOf(e, "Could not save. Please try again.")) } finally { setBusy(false) }
  }
  const d = data?.deposit
  const value = Number(amount) || 0
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Customer deposit">
      <div className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-bold text-slate-900">{d ? d.name || d.phone || "Customer" : "Customer"}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 text-slate-500 hover:text-slate-800"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6">
          {error ? <p className="text-sm text-red-600">{error} <button type="button" onClick={load} className="underline ml-2">Retry</button></p> : !d ? <Loader2 className="w-6 h-6 animate-spin text-slate-500 mx-auto" /> : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600"><Badge status={d.status} />{d.phone}{d.customerCode ? <span>{d.customerCode}</span> : null}{d.paidAt ? <span>Paid on {when(d.paidAt)}</span> : null}</div>
              {d.status === "active" ? (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[["Deposit", rs(d.amount)], ["Left", rs(d.balance)], ["Released", rs(d.released)], ["Spent since paying", rs(d.spent)]].map(([k, v]) => <div key={k}><p className="text-xs text-slate-500">{k}</p><p className="text-lg font-bold text-slate-900">{v}</p></div>)}
                  </div>
                  <p className="text-sm text-slate-600">
                    Every {rs(d.spendStep)} spent releases {rs(d.releaseAmount)}. {d.releasesDone} automatic {d.releasesDone === 1 ? "release" : "releases"} done{d.maxReleases ? ` of ${d.maxReleases}` : ""}.
                    {d.nextReleaseIn !== null ? ` Next one after ${rs(d.nextReleaseIn)} more.` : ""}
                  </p>
                  {d.balance > 0 ? (
                    <div className="rounded-lg border border-slate-200 p-4">
                      <p className="text-sm font-semibold text-slate-800 mb-3">Release money to the wallet by hand</p>
                      <div className="flex flex-wrap gap-3">
                        <input type="number" min="1" max={d.balance} step="0.01" aria-label="Amount to release" placeholder={`Up to ${d.balance}`} className={`${input} !w-36`} value={amount} onChange={(e) => setAmount(e.target.value)} />
                        <input aria-label="Note" maxLength={300} placeholder="Note (only admins see it)" className={`${input} !w-auto flex-1 min-w-[180px]`} value={note} onChange={(e) => setNote(e.target.value)} />
                        <button type="button" disabled={busy || !(value >= 1) || value > d.balance} className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium disabled:opacity-50"
                          onClick={() => act(`Move ${rs(value)} from the deposit to this customer's wallet? This cannot be undone.`, () => adminAPI.releaseDeposit(userId, { amount: value, note: note.trim() }), `${rs(value)} moved to the wallet`)}>
                          {busy ? "Please wait..." : "Release"}
                        </button>
                        <button type="button" onClick={() => setAmount(String(d.balance))} className="text-sm text-blue-600 underline">All of it</button>
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-slate-600">{d.status === "due" ? "This customer cannot order until they pay the deposit." : "This customer can order without paying the deposit."}</p>
                  {d.status === "due"
                    ? <button type="button" disabled={busy} className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700" onClick={() => act("Let this customer order without the deposit?", () => adminAPI.waiveDeposit(userId), "Customer can order now")}>Let through without paying</button>
                    : <button type="button" disabled={busy} className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700" onClick={() => act("Ask this customer for the deposit again?", () => adminAPI.requireDeposit(userId), "Customer has to pay the deposit")}>Ask for the deposit</button>}
                </div>
              )}
              {data.history?.length ? (
                <div>
                  <p className="text-sm font-semibold text-slate-800 mb-2">History</p>
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {data.history.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                        <div><p className="font-medium text-slate-900">{MOVE[m.kind]}</p><p className="text-xs text-slate-500">{when(m.createdAt)}{m.note ? ` · ${m.note}` : ""}{m.credited ? "" : " · reaching the wallet shortly"}</p></div>
                        <div className="text-right"><p className="font-semibold text-slate-900">{m.kind === "paid" ? "+" : "-"}{rs(m.amount)}</p><p className="text-xs text-slate-500">Left {rs(m.balanceAfter)}</p></div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function SupportDeposits() {
  const [status, setStatus] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [list, setList] = useState({ rows: [], pages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [open, setOpen] = useState("")
  const [version, setVersion] = useState(0) // bumped after a release so the totals reload
  const latest = useRef(0)

  const load = useCallback(async () => {
    const mine = ++latest.current
    setLoading(true)
    try {
      const d = dataOf(await adminAPI.getDeposits({ page, limit: LIMIT, ...(status ? { status } : {}), ...(search.trim() ? { search: search.trim() } : {}) }))
      if (mine !== latest.current) return // a newer search answered first
      setList({ rows: d.deposits || [], pages: d.pagination?.pages || 1, total: d.pagination?.total || 0 })
      setError("")
    } catch (e) {
      if (mine === latest.current) setError(errOf(e, "Could not load the deposits"))
    } finally {
      if (mine === latest.current) setLoading(false)
    }
  }, [page, status, search])
  useEffect(() => {
    const t = setTimeout(load, 300)
    return () => clearTimeout(t)
  }, [load])

  const th = "px-4 py-3 text-left text-xs font-semibold text-slate-600"
  return (
    <div className="p-4 lg:p-6 bg-slate-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <Settings key={version} onSaved={load} />
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div className="flex gap-2">
              {TABS.map(([k, name]) => (
                <button key={k} type="button" onClick={() => { setStatus(k); setPage(1) }} className={`px-3 py-1.5 rounded-lg text-sm font-medium ${status === k ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}>{name}</button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input aria-label="Search customers" placeholder="Name, phone or customer ID" className={`${input} pl-10`} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
            </div>
          </div>
          {error ? <p className="text-sm text-red-600 mb-4">{error} <button type="button" onClick={load} className="underline ml-2">Retry</button></p> : null}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200"><tr>{["Customer", "Status", "Deposit", "Left", "Released", "Spent", "Releases", ""].map((h) => <th key={h || "action"} className={th}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {loading && !list.rows.length ? (
                  <tr><td colSpan={8} className="py-12 text-center"><Loader2 className="w-6 h-6 animate-spin text-slate-500 mx-auto" /></td></tr>
                ) : !list.rows.length ? (
                  <tr><td colSpan={8} className="py-12 text-center text-sm text-slate-500">{search || status ? "No customers match." : "No customers yet. They appear here when they sign up while the deposit is on."}</td></tr>
                ) : list.rows.map((d) => (
                  <tr key={d.userId} className="hover:bg-slate-50 text-sm text-slate-700">
                    <td className="px-4 py-3"><p className="font-medium text-slate-900">{d.name || "No name"}</p><p className="text-xs text-slate-500">{d.phone || "Account deleted"}</p></td>
                    <td className="px-4 py-3"><Badge status={d.status} /></td>
                    {d.status === "active"
                      ? <><td className="px-4 py-3">{rs(d.amount)}</td><td className="px-4 py-3 font-semibold text-slate-900">{rs(d.balance)}</td><td className="px-4 py-3">{rs(d.released)}</td><td className="px-4 py-3">{rs(d.spent)}</td><td className="px-4 py-3">{d.releasesDone}{d.maxReleases ? ` of ${d.maxReleases}` : ""}</td></>
                      : <td className="px-4 py-3 text-slate-400" colSpan={5}>-</td>}
                    <td className="px-4 py-3 text-right"><button type="button" onClick={() => setOpen(d.userId)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium">Manage</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.pages > 1 ? (
            <div className="flex items-center justify-between mt-4 text-sm text-slate-600">
              <span>{list.total} customers</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-lg border border-slate-300 disabled:opacity-50">Previous</button>
                <span>Page {page} of {list.pages}</span>
                <button type="button" disabled={page >= list.pages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-lg border border-slate-300 disabled:opacity-50">Next</button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      {open ? <Detail userId={open} onClose={() => setOpen("")} onChanged={() => { load(); setVersion((v) => v + 1) }} /> : null}
    </div>
  )
}
