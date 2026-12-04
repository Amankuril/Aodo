import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { svAdmin, apiError } from "./api"
import { Card, PageHeader } from "./common"
import { ArrowUpRight, Loader2, RefreshCw } from "lucide-react"

/*
 * Home-services dashboard: one look at what needs attention. Built only from APIs that exist: booking counts + latest bookings
 * (GET /bookings), worker counts (GET /workers), withdrawal requests (GET /payouts), the money summary (GET /finance/summary) and
 * support tickets waiting for an answer (GET /support/tickets?waiting=1).
 * Each part loads on its own, so an admin without money permission still sees bookings and workers.
 */
const ONGOING = ["accepted", "on_the_way", "arrived", "in_progress", "work_done"]
const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
const time = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" }) : "—")
const label = (s) => String(s || "").replace(/_/g, " ")


// Booking states: colour only where it means something (waiting, done, failed); the rest stays neutral.
const BOOKING_ROWS = [
  { key: "searching", label: "Looking for a worker", to: "/admin/sp/bookings/searching", color: "#d97706" },
  { key: "ongoing", label: "Ongoing", to: "/admin/sp/bookings/ongoing", color: "#525252" },
  { key: "completed", label: "Completed", to: "/admin/sp/bookings/completed", color: "#16a34a" },
  { key: "cancelled", label: "Cancelled", to: "/admin/sp/bookings/cancelled", color: "#a1a1aa" },
  { key: "no_worker", label: "No worker found", to: "/admin/sp/bookings/no_worker", color: "#dc2626" },
]

const STATUS_CHIP = {
  searching: "bg-amber-50 text-amber-800 ring-amber-600/20",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  cancelled: "bg-slate-50 text-slate-600 ring-slate-500/20",
  no_worker: "bg-red-50 text-red-700 ring-red-600/20",
}

function Figure({ label: name, value, note, to, lead = false }) {
  return (
    <Link to={to} className="group flex flex-col rounded-xl border border-slate-200 bg-white px-5 py-4 transition-colors hover:border-slate-300">
      <span className="flex items-center justify-between text-sm text-slate-500">
        {name}
        <ArrowUpRight className="h-4 w-4 text-slate-300 transition-colors group-hover:text-slate-500" strokeWidth={1.5} />
      </span>
      <span className={`mt-2 font-mono text-2xl leading-tight tabular-nums ${lead ? "text-[#c2410c]" : "text-slate-900"}`}>{value}</span>
      {note ? <span className="mt-1 text-xs text-slate-500">{note}</span> : null}
    </Link>
  )
}

function Row({ label: name, value, to, dot }) {
  return (
    <Link to={to} className="flex items-center justify-between gap-3 rounded-md px-1 py-2.5 text-sm transition-colors hover:bg-slate-50">
      <span className="flex items-center gap-2 text-slate-700">
        {dot ? <span className="h-2 w-2 rounded-full" style={{ background: dot }} /> : null}
        {name}
      </span>
      {value}
    </Link>
  )
}

function Panel({ title, action, children, className = "" }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white ${className}`}>
      <div className="flex items-center justify-between gap-4 px-5 pt-4">
        <h2 className="text-base font-medium text-slate-900">{title}</h2>
        {action}
      </div>
      <div className="px-5 pb-4 pt-2">{children}</div>
    </section>
  )
}

const num = (n) => <span className="font-mono tabular-nums text-slate-900">{Number(n || 0).toLocaleString("en-IN")}</span>

export default function Dashboard() {
  const [d, setD] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const [b, w, p, f, t] = await Promise.allSettled([
      svAdmin.bookings.list({ limit: 8 }),
      svAdmin.workers.list({ limit: 1 }),
      svAdmin.finance.payouts({ status: "pending", limit: 1 }),
      svAdmin.finance.summary(),
      svAdmin.tickets.list({ waiting: "1", limit: 1 }),
    ])
    const val = (r) => (r.status === "fulfilled" ? r.value?.data?.data : null)
    setD({
      bookings: val(b), workers: val(w), payouts: val(p), money: val(f)?.summary || null, tickets: val(t),
      errors: [b, w, p, f, t].filter((r) => r.status === "rejected").map((r) => apiError(r.reason, "")).filter(Boolean),
    })
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  if (loading && !d) return <div className="p-10 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>

  const bc = d?.bookings?.counts || {}
  const wc = d?.workers?.counts || {}
  const all = Object.values(bc).reduce((n, x) => n + x, 0)
  const ongoing = ONGOING.reduce((n, k) => n + (bc[k] || 0), 0)
  const pendingPay = d?.payouts?.counts?.pending
  const m = d?.money

  const counts = { ...bc, ongoing }
  const revenue = m ? Number(m.online?.gross || 0) + Number(m.cash?.gross || 0) : 0
  const attention = (n, tone = "#d97706") => (n ? tone : "#d4d4d8")

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <PageHeader title="Dashboard" subtitle="Home services: bookings, workers and money"
        action={
          <button type="button" onClick={load} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} strokeWidth={1.5} />
            Refresh
          </button>
        } />
      {d?.errors?.length ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">Some parts could not load: {[...new Set(d.errors)].join(" · ")}</p> : null}

      {d?.bookings ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Bookings" action={<Link to="/admin/sp/bookings/all" className="font-mono text-sm tabular-nums text-slate-500 hover:text-slate-900">{all.toLocaleString("en-IN")} in all</Link>} className="lg:col-span-2">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
              {all > 0 && BOOKING_ROWS.map((r) => (
                <span key={r.key} style={{ width: `${((counts[r.key] || 0) / all) * 100}%`, background: r.color }} />
              ))}
            </div>
            <div className="mt-2 grid gap-x-8 sm:grid-cols-2">
              {BOOKING_ROWS.map((r) => (
                <Row key={r.key} label={r.label} to={r.to} dot={r.color}
                  value={<span className="flex items-baseline gap-3">{num(counts[r.key])}<span className="w-10 text-right font-mono text-xs tabular-nums text-slate-400">{all > 0 ? `${Math.round(((counts[r.key] || 0) / all) * 100)}%` : "–"}</span></span>} />
              ))}
            </div>
          </Panel>

          {d?.workers || d?.payouts || d?.tickets ? (
            <Panel title="Needs attention">
              <div className="divide-y divide-slate-100">
                {d?.workers ? <Row label="Workers waiting for approval" to="/admin/sp/workers/pending" dot={attention(wc.pending)} value={num(wc.pending)} /> : null}
                {d?.tickets ? <Row label="Tickets waiting for an answer" to="/admin/sp/support/open" dot={attention(d.tickets.total)} value={num(d.tickets.total)} /> : null}
                {d?.tickets ? <Row label="Refund requests open" to="/admin/sp/support/refund" dot={attention(d.tickets.counts?.refundOpen, "#dc2626")} value={num(d.tickets.counts?.refundOpen)} /> : null}
                {d?.payouts ? <Row label="Withdrawals waiting" to="/admin/sp/money/pending" dot={attention(pendingPay?.count)}
                  value={<span className="font-mono tabular-nums text-slate-900">{pendingPay?.count ? `${pendingPay.count} · ${rupees(pendingPay.amount)}` : 0}</span>} /> : null}
                {d?.workers ? <Row label="Approved workers" to="/admin/sp/workers/approved" value={num(wc.approved)} /> : null}
                {d?.workers ? <Row label="Suspended workers" to="/admin/sp/workers/suspended" value={num(wc.suspended)} /> : null}
              </div>
            </Panel>
          ) : null}
        </div>
      ) : d?.workers || d?.payouts || d?.tickets ? (
        <Panel title="Needs attention">
          <div className="divide-y divide-slate-100">
            {d?.workers ? <Row label="Workers waiting for approval" to="/admin/sp/workers/pending" dot={attention(wc.pending)} value={num(wc.pending)} /> : null}
            {d?.tickets ? <Row label="Tickets waiting for an answer" to="/admin/sp/support/open" dot={attention(d.tickets.total)} value={num(d.tickets.total)} /> : null}
            {d?.payouts ? <Row label="Withdrawals waiting" to="/admin/sp/money/pending" dot={attention(pendingPay?.count)} value={num(pendingPay?.count)} /> : null}
          </div>
        </Panel>
      ) : null}

      {m ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Figure label="Admin commission" value={rupees(m.commissionTotal)} note="All time" to="/admin/sp/finance" lead />
          <Figure label="Revenue from paid jobs" value={rupees(revenue)} note="Online and cash, all time" to="/admin/sp/finance" />
          <Figure label="Worker wallets" value={rupees(m.workerBalances)} note="Held for workers" to="/admin/sp/finance" />
          <Figure label="Workers owe in cash" value={rupees(m.owed)} note={m.owed ? "To collect" : "Nothing to collect"} to="/admin/sp/finance" />
        </div>
      ) : null}

      {d?.bookings ? (
        <Card>
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <span className="text-base font-medium text-slate-900">Latest bookings</span>
            <Link to="/admin/sp/bookings/all" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
              View all <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>
          {d.bookings.bookings?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y border-slate-100 bg-slate-50 text-left text-xs text-slate-500">
                    <th className="px-5 py-2 font-medium">Booking</th>
                    <th className="px-5 py-2 font-medium">Service</th>
                    <th className="px-5 py-2 font-medium">Customer</th>
                    <th className="px-5 py-2 font-medium">When</th>
                    <th className="px-5 py-2 text-right font-medium">Total</th>
                    <th className="px-5 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.bookings.bookings.map((b) => (
                    <tr key={b.id} className="border-t border-slate-100 first:border-t-0">
                      <td className="px-5 py-2.5 font-mono text-xs text-slate-700">{b.number}</td>
                      <td className="px-5 py-2.5 text-slate-900">{b.service?.name}</td>
                      <td className="px-5 py-2.5 text-slate-700">{b.customer?.name || "—"}</td>
                      <td className="px-5 py-2.5 text-slate-600">{b.instant ? "Instant" : time(b.scheduledFor)}</td>
                      <td className="px-5 py-2.5 text-right font-mono tabular-nums text-slate-900">{rupees(b.total)}</td>
                      <td className="px-5 py-2.5">
                        <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${STATUS_CHIP[b.status] || "bg-slate-50 text-slate-700 ring-slate-500/20"}`}>
                          {label(b.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="px-5 py-10 text-center text-sm text-slate-500">No bookings yet</div>}
        </Card>
      ) : null}
    </div>
  )
}
