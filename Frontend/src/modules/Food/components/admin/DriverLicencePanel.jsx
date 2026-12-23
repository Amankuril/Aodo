import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import apiClient from "@/services/api/axios"
import { confirmDialog } from "@/core/components/confirm/confirmDialog"

/**
 * One driver's driving licence: valid / expired (banned) / expired but unbanned by an admin, plus the renewed licence waiting for review.
 * Drivers with an expired licence are banned automatically; "Unban" lets them work anyway, "Ban again" takes that back.
 * Used on the Food / Quick rider details and the Taxi driver page. The licence belongs to the person, so it is the same on every service.
 *
 *   kind="rider" id = rider id        -> /food/admin/delivery/:id/licence
 *   kind="taxi"  id = taxi driver id  -> /taxi/admin/drivers/:id/licence
 */
const errText = (e, fallback) => e?.response?.data?.message || e?.message || fallback
const day = (v) => (v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "Not given")

export const LICENCE_FILTERS = [
  ["", "All licences"],
  ["expired", "Expired licence (all)"],
  ["banned", "Expired: banned"],
  ["unbanned", "Expired: unbanned by admin"],
  ["review", "New licence to review"],
]

/** Small badge for list rows. `licence` = { state: '' | 'expired' | 'bypassed', review } from the list API. */
export function LicenceBadge({ licence }) {
  const { state, review } = licence || {}
  if (!state && !review) return null
  return (
    <span className="inline-flex flex-wrap gap-1">
      {state === "expired" ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">Licence expired</span> : null}
      {state === "bypassed" ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">Expired, unbanned</span> : null}
      {review ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">Review licence</span> : null}
    </span>
  )
}

const btn = "px-3 py-1 rounded-lg text-sm font-medium disabled:opacity-50"

export default function DriverLicencePanel({ kind = "rider", id, onChange }) {
  const base = kind === "taxi" ? `/taxi/admin/drivers/${id}/licence` : `/food/admin/delivery/${id}/licence`
  const [licence, setLicence] = useState(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState("")

  const load = useCallback(async () => {
    setError("")
    try {
      const res = await apiClient.get(base, { contextModule: "admin" })
      setLicence(res?.data?.data || null)
    } catch (e) {
      setLicence(null)
      setError(errText(e, "Could not load the driving licence"))
    }
  }, [base])

  useEffect(() => { setRejecting(false); setReason(""); load() }, [load])

  const act = async (action, { question, done, body } = {}) => {
    if (busy) return
    if (question && !(await confirmDialog(question))) return
    setBusy(true)
    try {
      const res = await apiClient.post(`${base}/${action}`, body || {}, { contextModule: "admin" })
      setLicence(res?.data?.data || null)
      setRejecting(false)
      setReason("")
      toast.success(done)
      onChange?.()
    } catch (e) {
      toast.error(errText(e, "Could not save. Please try again."))
      load()
    } finally {
      setBusy(false)
    }
  }

  const renewal = licence?.renewal
  const pending = renewal?.status === "pending"
  return (
    <div className="col-span-2">
      <label className="text-xs font-semibold text-slate-500 uppercase">Driving licence</label>
      {error ? (
        <div className="mt-1 flex items-center gap-3 text-sm text-red-600">
          {error}
          <button type="button" onClick={load} className="px-2 py-1 rounded border border-slate-300 text-slate-700">Retry</button>
        </div>
      ) : !licence ? (
        <p className="mt-1 text-sm text-slate-500">Loading...</p>
      ) : (
        <div className="mt-1 rounded-lg border border-slate-200 divide-y divide-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
            <div className="text-sm text-slate-900">
              <span className="font-medium">{licence.number || "No number"}</span>
              <span className="text-slate-500"> · valid until {day(licence.expiryDate)}</span>
              {licence.photo ? <a href={licence.photo} target="_blank" rel="noreferrer" className="ml-2 text-blue-600 underline">Photo</a> : null}
              <div className="mt-1">
                {licence.state === "ok"
                  ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">{licence.expiryDate ? "Valid" : "No expiry date on file"}</span>
                  : <LicenceBadge licence={{ state: licence.state }} />}
              </div>
            </div>
            {licence.state === "expired" ? (
              <button type="button" disabled={busy} className={`${btn} bg-green-600 text-white`}
                onClick={() => act("unban", { question: "Unban this driver? They can take rides and orders although their licence has expired. You can ban them again at any time.", done: "Driver unbanned" })}>
                Unban
              </button>
            ) : null}
            {licence.state === "bypassed" ? (
              <button type="button" disabled={busy} className={`${btn} border border-red-200 text-red-600`}
                onClick={() => act("ban", { question: "Ban this driver again? They cannot take rides or orders until their new licence is approved.", done: "Driver banned again" })}>
                Ban again
              </button>
            ) : null}
          </div>
          {pending ? (
            <div className="px-3 py-2 space-y-2 bg-blue-50">
              <p className="text-sm text-slate-900">
                <span className="font-medium">New licence sent for review:</span> {renewal.number} · valid until {day(renewal.expiryDate)}
                {renewal.photo ? <a href={renewal.photo} target="_blank" rel="noreferrer" className="ml-2 text-blue-600 underline">Open photo</a> : null}
              </p>
              {rejecting ? (
                <div className="flex flex-wrap gap-2">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} autoFocus placeholder="Reason (the driver sees this)"
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
                  <button type="button" disabled={busy || reason.trim().length < 3} className={`${btn} bg-red-600 text-white`}
                    onClick={() => act("reject", { body: { reason: reason.trim() }, done: "Licence rejected" })}>Reject</button>
                  <button type="button" disabled={busy} className={`${btn} border border-slate-300 text-slate-700`} onClick={() => setRejecting(false)}>Cancel</button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button type="button" disabled={busy} className={`${btn} bg-green-600 text-white`}
                    onClick={() => act("approve", { question: "Approve this licence? It replaces the old one and the driver can work again.", done: "Licence approved" })}>Approve</button>
                  <button type="button" disabled={busy} className={`${btn} border border-red-200 text-red-600`} onClick={() => setRejecting(true)}>Reject</button>
                </div>
              )}
            </div>
          ) : null}
          {renewal?.status === "rejected" ? <p className="px-3 py-2 text-sm text-slate-600">Last licence sent was rejected: {renewal.reason}</p> : null}
        </div>
      )}
    </div>
  )
}
