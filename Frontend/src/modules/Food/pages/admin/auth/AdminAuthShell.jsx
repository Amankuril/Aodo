import { useAdminTheme } from "@food/components/admin/useAdminTheme"

/** Shared frame for the admin sign-in screens: the logo above one white card on a warm ground. */
export default function AdminAuthShell({ logo, name, children }) {
  useAdminTheme()

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#fbf2e5] px-4 py-10 text-slate-900">
      <div className="flex w-full max-w-lg flex-col items-center">
        <span className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-white p-4 drop-shadow-[0_12px_24px_rgba(0,0,0,0.18)]">
          <img src={logo} alt={name} className="h-full w-full object-contain" />
        </span>
        <p className="mb-5 mt-3 pl-[0.55em] text-sm font-semibold uppercase tracking-[0.55em] text-slate-700">{name}</p>
        <main className="w-full rounded-[28px] border border-white bg-white px-6 py-8 shadow-[0_30px_80px_-24px_rgba(140,70,20,0.35)] sm:px-14 sm:py-12">
          {children}
        </main>
        <p className="mt-6 text-xs text-slate-500">&copy; {new Date().getFullYear()} {name}</p>
      </div>
    </div>
  )
}

/* Shared control styles for the sign-in screens */
export const AUTH_INPUT =
  "h-14 rounded-xl border-slate-200 bg-white px-4 text-base shadow-none placeholder:text-slate-400 focus-visible:border-red-500 focus-visible:ring-2 focus-visible:ring-red-500/20 [&::-ms-reveal]:hidden [&::-webkit-password-reveal-button]:hidden"
export const AUTH_LABEL = "text-xs font-bold uppercase tracking-[0.18em] text-emerald-900"
export const AUTH_BUTTON =
  "h-14 w-full rounded-xl bg-gradient-to-b from-red-600 to-red-700 text-lg font-bold text-white shadow-[0_14px_30px_-10px_rgba(220,38,38,0.7)] transition-opacity hover:opacity-95 disabled:opacity-60"
export const AUTH_EYE =
  "absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:text-slate-800 disabled:opacity-50"
