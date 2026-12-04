import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, Search, Star } from "lucide-react"

/**
 * Design kit for the six Master > Help & Support screens: a plain page header, a row of numbers,
 * then raised white panels. Colour only carries meaning (a status, the selection); icons take the
 * muted text colour. Class names are written out in full for Tailwind.
 */

/* ------------------------------------------------------------------ tokens */

const TONES = {
  indigo: { tile: "bg-slate-100 text-slate-600", soft: "bg-indigo-50 text-indigo-700", ring: "ring-indigo-600", dot: "bg-indigo-600", text: "text-indigo-700" },
  red: { tile: "bg-red-50 text-red-700", soft: "bg-red-50 text-red-700", ring: "ring-red-600", dot: "bg-red-600", text: "text-red-700" },
  amber: { tile: "bg-amber-50 text-amber-700", soft: "bg-amber-50 text-amber-700", ring: "ring-amber-500", dot: "bg-amber-500", text: "text-amber-700" },
  sky: { tile: "bg-slate-100 text-slate-600", soft: "bg-slate-50 text-slate-700", ring: "ring-slate-600", dot: "bg-slate-600", text: "text-slate-700" },
  emerald: { tile: "bg-emerald-50 text-emerald-700", soft: "bg-emerald-50 text-emerald-700", ring: "ring-emerald-600", dot: "bg-emerald-600", text: "text-emerald-700" },
  slate: { tile: "bg-slate-100 text-slate-600", soft: "bg-slate-100 text-slate-600", ring: "ring-slate-400", dot: "bg-slate-400", text: "text-slate-600" },
}
export const tone = (name) => TONES[name] || TONES.indigo

/** The raised white surface everything sits on. */
export const panelCls = "rounded-xl bg-white ring-1 ring-slate-900/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"

/** Inputs and selects: a soft filled well that turns white and ringed on focus. */
export const fieldCls =
  "h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-500 transition-colors duration-150 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 disabled:opacity-60"

export const timeAgo = (value) => {
  const t = new Date(value).getTime()
  if (!t) return ""
  const mins = Math.max(0, Math.round((Date.now() - t) / 60000))
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} hr ago`
  const days = Math.round(hrs / 24)
  return days < 30 ? `${days} day${days === 1 ? "" : "s"} ago` : new Date(t).toLocaleDateString()
}

/** A value that follows `value` after the user stops typing. */
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/* ------------------------------------------------------------------ page frame */

/**
 * The frame of every screen: the page title with its actions on the right, optional `hero` content
 * under it, then the `stats` row and the page's own content.
 */
export function PageShell({ icon: Icon, eyebrow = "Help & Support", title, subtitle, actions, hero, stats, children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl space-y-6 p-4 lg:p-8">
        <header className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {Icon ? (
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-900/[0.08]">
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
              ) : null}
        <div>
                <p className="text-xs text-slate-500">{eyebrow}</p>
                <h1 className="text-2xl font-medium text-slate-900">{title}</h1>
                {subtitle ? <p className="mt-1 max-w-xl text-sm text-slate-600">{subtitle}</p> : null}
                </div>
              </div>
              {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
            </div>
          {hero ? <div>{hero}</div> : null}
          </header>
        {stats ? <div>{stats}</div> : null}
        {children}
      </div>
    </div>
  )
}

const BTN_BASE = "inline-flex h-9 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"

/** Buttons in the page header: the main action in the accent, the others quiet. */
export function HeroButton({ variant = "glass", className = "", ...props }) {
  const v =
    variant === "solid"
      ? "bg-indigo-600 text-white hover:bg-indigo-700 focus-visible:ring-indigo-600/30"
      : "bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-100 focus-visible:ring-slate-300/50"
  return <button type="button" className={`${BTN_BASE} px-3.5 ${v} ${className}`} {...props} />
}

/** Buttons on white surfaces. */
export function Btn({ variant = "soft", size = "md", className = "", ...props }) {
  const v = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700 focus-visible:ring-indigo-600/30",
    success: "bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-600/30",
    danger: "bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600/30",
    soft: "bg-white text-slate-800 ring-1 ring-slate-200 hover:bg-slate-100 focus-visible:ring-slate-300/50",
    ghost: "text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-slate-300/50",
    ghostDanger: "text-slate-500 hover:bg-red-50 hover:text-red-600 focus-visible:ring-red-300/50",
  }[variant]
  const s = size === "sm" ? "h-8 px-3 text-[13px]" : "px-4"
  return <button type="button" className={`${BTN_BASE} ${s} ${v} ${className}`} {...props} />
}

/* ------------------------------------------------------------------ building blocks */

/** A number that doubles as a filter. Pass `onClick` to make it one. */
export function StatCard({ label, value, hint, accent = "slate", icon: Icon, active, onClick, pulse }) {
  const t = tone(accent)
  const Tag = onClick ? "button" : "div"
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={onClick ? Boolean(active) : undefined}
      className={`relative rounded-xl bg-white p-5 text-left transition-colors duration-150 ${
        onClick ? "hover:bg-slate-50" : ""
      } ${active ? `ring-2 ${t.ring}` : "ring-1 ring-slate-900/[0.08]"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate text-[13px] text-slate-600">{label}</span>
          {value === undefined ? <Bar className="mt-2 h-7 w-12" /> : <span className="mt-2 block text-[28px] font-medium leading-none tabular-nums text-slate-900">{value ?? "–"}</span>}
          {hint ? <span className="mt-1.5 block truncate text-xs text-slate-500">{hint}</span> : null}
        </span>
        {Icon ? (
          <span className="relative mt-0.5 text-slate-500">
            <Icon className="h-4 w-4" aria-hidden="true" />
            {pulse ? <span className={`absolute -right-1 -top-1 h-2 w-2 rounded-full ring-2 ring-white ${t.dot}`} /> : null}
        </span>
        ) : null}
      </div>
    </Tag>
  )
}

/** The grid the stat cards sit in. */
export function StatGrid({ children, cols = 4 }) {
  const c = cols === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"
  return <div className={`grid grid-cols-2 gap-3 ${c}`}>{children}</div>
}

/** A raised white surface. */
export function Panel({ className = "", children, ...rest }) {
  return (
    <section className={`${panelCls} ${className}`} {...rest}>
      {children}
    </section>
  )
}

/** The strip at the top of a panel: what it shows, and its count. */
export function PanelHeader({ title, count, right }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
      <div className="flex items-center gap-2.5">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {count !== undefined ? <span className="font-mono text-xs tabular-nums text-slate-500">{count}</span> : null}
      </div>
      {right}
    </div>
  )
}

/** Search and filters, on one raised bar. */
export function Toolbar({ children }) {
  return <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-slate-900/[0.08]">{children}</div>
}

export function SearchField({ value, onChange, placeholder }) {
  return (
    <div className="relative min-w-[220px] flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${fieldCls} w-full pl-9`} />
    </div>
  )
}

/** Segmented tabs. Each tab: { key, label, icon?, badge? }. */
export function Tabs({ tabs, value, onChange, accent = "indigo" }) {
  const t = tone(accent)
  return (
    <div role="tablist" className="inline-flex gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-900/[0.08]">
      {tabs.map((x) => {
        const active = x.key === value
        const Icon = x.icon
        return (
          <button
            key={x.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(x.key)}
            className={`inline-flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors duration-150 ${
 active ? "bg-slate-100 text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null}
            {x.label}
            {x.badge > 0 ? <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-medium leading-none tabular-nums text-white">{x.badge > 99 ? "99+" : x.badge}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

/** A small coloured label. Pass the colour classes in `className`. */
export function Pill({ className = "", children }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ${className}`}>{children}</span>
}

export function EmptyState({ icon: Icon, title, text, accent = "indigo" }) {
  const t = tone(accent)
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <p className="text-sm font-medium text-slate-800">{title}</p>
      {text ? <p className="max-w-xs text-sm leading-relaxed text-slate-500">{text}</p> : null}
    </div>
  )
}

export function Pager({ page, pages, total, noun = "items", onPage }) {
  if (pages <= 1) return null
  const btn = "rounded-lg bg-white p-2 text-slate-600 ring-1 ring-slate-200 transition-colors duration-150 hover:bg-slate-100 disabled:opacity-40"
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
      <span>
        Page <b className="font-medium text-slate-800">{page}</b> of {pages} · {total} {noun}
      </span>
      <div className="flex gap-1.5">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={btn} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className={btn} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

/** Initials in a quiet disc. */
export function Avatar({ name = "", size = "h-10 w-10" }) {
  const initials = String(name).trim().split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "?"
  return (
    <span className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-medium text-slate-700`}>
      {initials}
    </span>
  )
}

/** Five stars, `value` of them filled. */
export function Stars({ value, size = "h-3.5 w-3.5" }) {
  if (!value) return null
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`${size} ${n <= value ? "fill-amber-400 text-amber-400" : "fill-slate-100 text-slate-200"}`} />
      ))}
    </span>
  )
}

/* ------------------------------------------------------------------ loading placeholders */

/** A shimmering block. Pass the size and shape with className. */
export function Bar({ className = "" }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-slate-200/70 ${className}`} />
}

/** `rows` copies of one row skeleton, inside the list element the real rows use. */
export function SkeletonList({ row: Row, rows = 5 }) {
  return (
    <ul className="divide-y divide-slate-100" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Row key={i} />
      ))}
    </ul>
  )
}

export function TicketRowSkeleton() {
  return (
    <li className="flex" aria-hidden="true">
      <span className="w-1 shrink-0 bg-slate-200" />
      <div className="flex min-w-0 flex-1 items-start gap-3.5 px-5 py-4">
        <Bar className="h-11 w-11 shrink-0 !rounded-full" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-center gap-2">
            <Bar className="h-4 w-2/5" />
            <Bar className="h-3 w-14" />
          </div>
          <Bar className="h-3.5 w-4/5" />
          <Bar className="h-3 w-1/3" />
        </div>
        <Bar className="h-6 w-20 shrink-0 !rounded-full" />
      </div>
    </li>
  )
}

export function SafetyRowSkeleton() {
  return (
    <li className="flex" aria-hidden="true">
      <span className="w-1 shrink-0 bg-slate-200" />
      <div className="min-w-0 flex-1 space-y-3.5 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Bar className="h-6 w-24 !rounded-full" />
          <Bar className="h-4 w-32" />
          <Bar className="h-4 w-24" />
          <span className="ml-auto flex items-center gap-2">
            <Bar className="h-6 w-16 !rounded-full" />
            <Bar className="h-6 w-16 !rounded-full" />
          </span>
        </div>
        <div className="space-y-2">
          <Bar className="h-3.5 w-full" />
          <Bar className="h-3.5 w-3/4" />
        </div>
        <div className="flex items-center gap-4">
          <Bar className="h-3 w-16" />
          <Bar className="h-3 w-20" />
          <Bar className="h-3 w-24" />
        </div>
        <div className="flex items-center gap-2 border-t border-slate-100 pt-3.5">
          <Bar className="h-9 w-28 !rounded-xl" />
          <Bar className="h-9 w-24 !rounded-xl" />
          <Bar className="h-9 w-32 !rounded-xl" />
          <Bar className="ml-auto h-9 w-20 !rounded-xl" />
        </div>
      </div>
    </li>
  )
}

export function MessageRowSkeleton() {
  return (
    <li className="flex gap-3.5 p-5" aria-hidden="true">
      <Bar className="h-11 w-11 shrink-0 !rounded-full" />
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Bar className="h-4 w-28" />
          <Bar className="h-3.5 w-20" />
          <Bar className="h-6 w-16 !rounded-full" />
          <Bar className="ml-auto h-3 w-16" />
        </div>
        <div className="flex items-center gap-4">
          <Bar className="h-3 w-36" />
          <Bar className="h-3 w-24" />
        </div>
        <div className="space-y-2">
          <Bar className="h-3.5 w-full" />
          <Bar className="h-3.5 w-5/6" />
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Bar className="h-9 w-36 !rounded-xl" />
          <Bar className="h-9 w-24 !rounded-xl" />
        </div>
      </div>
    </li>
  )
}

/** Emergency Contacts: the six cards and the phone preview. */
export function EmergencySkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]" aria-busy="true" aria-label="Loading">
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className={`${panelCls} space-y-4 p-5`}>
            <div className="flex items-center gap-3.5">
              <Bar className="h-12 w-12 !rounded-2xl" />
              <div className="flex-1 space-y-2">
                <Bar className="h-4 w-1/2" />
                <Bar className="h-3 w-3/4" />
              </div>
            </div>
            <Bar className="h-12 w-full !rounded-xl" />
          </div>
        ))}
      </div>
      <div className={`${panelCls} flex justify-center p-6`}>
        <Bar className="h-[30rem] w-60 !rounded-[2.5rem]" />
      </div>
    </div>
  )
}

/** Reviews: one review card. */
export function ReviewRowSkeleton() {
  return (
    <li className="p-5" aria-hidden="true">
      <div className="flex gap-3.5">
        <Bar className="h-11 w-11 shrink-0 !rounded-full" />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center gap-3">
            <Bar className="h-4 w-28" />
            <Bar className="h-3.5 w-24" />
            <Bar className="ml-auto h-3 w-16" />
          </div>
          <Bar className="h-3.5 w-full" />
          <Bar className="h-3.5 w-2/3" />
          <div className="flex items-center gap-2">
            <Bar className="h-6 w-28 !rounded-full" />
            <Bar className="h-6 w-20 !rounded-full" />
          </div>
        </div>
      </div>
    </li>
  )
}

/** Reviews: the rating summary card. */
export function RatingSummarySkeleton() {
  return (
    <div className={`${panelCls} space-y-4 p-6`} aria-hidden="true">
      <div className="flex items-end gap-4">
        <Bar className="h-16 w-24" />
        <div className="space-y-2">
          <Bar className="h-4 w-24" />
          <Bar className="h-3 w-32" />
        </div>
      </div>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Bar className="h-3 w-8" />
          <Bar className="h-3 flex-1 !rounded-full" />
          <Bar className="h-3 w-8" />
        </div>
      ))}
    </div>
  )
}

/** FAQs: the category list and the question cards. */
export function FaqSkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]" aria-busy="true" aria-label="Loading">
      <div className={`${panelCls} space-y-2 p-3`}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-2xl p-2.5">
            <Bar className="h-10 w-10 !rounded-xl" />
            <div className="flex-1 space-y-2">
              <Bar className="h-3.5 w-2/3" />
              <Bar className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-4">
        <div className={`${panelCls} p-4`}>
          <Bar className="h-11 w-full !rounded-xl" />
        </div>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className={`${panelCls} space-y-3 p-5`}>
            <Bar className="h-11 w-full !rounded-xl" />
            <Bar className="h-24 w-full !rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  )
}
