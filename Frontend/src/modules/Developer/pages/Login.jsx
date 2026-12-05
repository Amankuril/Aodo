import { useRef, useState } from "react"
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react"
import { developerAPI, errText } from "../api"
import { useBrand } from "../brand"

const field = "h-14 w-full rounded-xl border border-slate-200 bg-white pl-14 pr-4 text-base text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20 disabled:opacity-60"
const labelCls = "mb-2.5 block text-xs font-bold uppercase tracking-[0.18em] text-emerald-900"
const iconCls = "pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500"

export default function Login() {
  const brand = useBrand()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false) // guards a double submit before the button re-renders as disabled

  const submit = async (e) => {
    e.preventDefault()
    if (busyRef.current) return
    if (!email.trim() || !password) {
      setError("Enter your email and password")
      return
    }
    busyRef.current = true
    setBusy(true)
    setError("")
    try {
      await developerAPI.login(email.trim(), password) // the routes move on by themselves once signed in
    } catch (err) {
      setError(errText(err, "Sign in failed"))
      setBusy(false)
      busyRef.current = false
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#fbf2e5] px-4 py-10">
      <div className="flex w-full max-w-lg flex-col items-center">
        <span className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-white p-4 drop-shadow-[0_12px_24px_rgba(0,0,0,0.18)]">
          <img src={brand.logo} alt={brand.name} className="h-full w-full object-contain" />
        </span>
        <p className="mb-5 mt-3 pl-[0.55em] text-sm font-semibold uppercase tracking-[0.55em] text-slate-700">{brand.name}</p>
        <div className="w-full rounded-[28px] border border-white bg-white px-6 py-8 shadow-[0_30px_80px_-24px_rgba(140,70,20,0.35)] sm:px-14 sm:py-12">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-slate-900">Developer Entry</h1>
          <div className="mb-4 mt-3 h-1 w-14 rounded-full bg-red-600" />
          <p className="text-base leading-relaxed text-slate-500">For accounts with developer access only.</p>
          <form onSubmit={submit} noValidate className="mt-8 space-y-6">
            <div>
              <label htmlFor="developer-email" className={labelCls}>Email</label>
              <div className="relative">
                <Mail className={iconCls} />
                <input id="developer-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} className={field} />
              </div>
            </div>
            <div>
              <label htmlFor="developer-password" className={labelCls}>Password</label>
              <div className="relative">
                <Lock className={iconCls} />
                <input id="developer-password" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} className={`${field} pr-14`} />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-4 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800">
                  {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
            {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
            <button type="submit" disabled={busy} className="flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-b from-red-600 to-red-700 text-lg font-bold text-white shadow-[0_14px_30px_-10px_rgba(220,38,38,0.7)] disabled:opacity-60">
              {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <>Sign in <ArrowRight className="h-5 w-5" /></>}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
