import { useState, useEffect, useMemo } from "react"
import { useNavigate } from "react-router-dom"
import { MapPin, Plus, Search, Pencil, Trash2, Eye, Map, Bike, Hexagon, Circle, CheckCircle2, AlertCircle, X, Loader2, User } from "lucide-react"
import { toast } from "sonner"
import { adminAPI } from "@food/api"
import { currentAdminBase } from "@food/components/admin/AdminSidebar"

/*
 * These screens serve the food, quick-commerce and medical panels. A hardcoded
 * /admin/food path sent the medical panel's Add/Edit/View into FOOD zone setup,
 * so a "medical" zone was drawn and saved as a food zone, and every save landed
 * back in food. The base follows the panel the admin is in.
 */
const zoneSetupBase = () => `${currentAdminBase(window.location.pathname)}/zone-setup`
const debugError = (...args) => {}

const FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "inactive", label: "Inactive" },
]

const APPROVAL_FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
]

const zoneId = (z) => z._id || z.id

const describeShape = (zone) => {
  if (zone.boundary_mode === "circle") {
    const m = Number(zone.circle_radius_meters) || 0
    const val = zone.unit === "miles" ? `${(m / 1609.344).toFixed(1)} mi` : `${(m / 1000).toFixed(m % 1000 ? 1 : 0)} km`
    return { icon: Circle, label: "Circle", detail: m ? `${val} radius` : "" }
  }
  const n = zone.coordinates?.length || 0
  return { icon: Hexagon, label: "Polygon", detail: n ? `${n} points` : "" }
}

function StatCard({ label, value, dot }) {
  return (
    <div className="px-5 py-4">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
        {label}
      </div>
      <div className="mt-1 font-mono text-2xl tabular-nums text-slate-900">{value}</div>
    </div>
  )
}

export default function ZoneSetup() {
  const navigate = useNavigate()
  const [zones, setZones] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const [notice, setNotice] = useState(null) // { type: 'error' | 'success', text }
  const [confirmZone, setConfirmZone] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [togglingId, setTogglingId] = useState(null)
  const [approvalFilter, setApprovalFilter] = useState("all")
  const [pendingCount, setPendingCount] = useState(0)
  const [rejectZoneRow, setRejectZoneRow] = useState(null)
  const [rejectReason, setRejectReason] = useState("")
  const [deciding, setDeciding] = useState(null) // zone id being approved/rejected

  useEffect(() => {
    fetchZones()
  }, [approvalFilter])

  const fetchPendingCount = async () => {
    try {
      const res = await adminAPI.getZones({ approvalStatus: "pending", limit: 100 })
      setPendingCount((res?.data?.data?.zones || []).length)
    } catch {
      // the badge is optional
    }
  }

  useEffect(() => {
    fetchPendingCount()
  }, [])

  const handleApprove = async (zone) => {
    const id = zoneId(zone)
    try {
      setDeciding(id)
      await adminAPI.approveZone(id)
      toast.success(zone.isEdit ? `Change to "${zone.name}" approved` : `"${zone.name}" approved`)
      fetchZones()
      fetchPendingCount()
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not approve the zone")
    } finally {
      setDeciding(null)
    }
  }

  const handleReject = async () => {
    if (!rejectZoneRow) return
    const reason = rejectReason.trim()
    if (reason.length < 3) {
      toast.error("Please give a reason (at least 3 characters)")
      return
    }
    const id = zoneId(rejectZoneRow)
    try {
      setDeciding(id)
      await adminAPI.rejectZone(id, reason)
      toast.success(`"${rejectZoneRow.name}" rejected`)
      setRejectZoneRow(null)
      setRejectReason("")
      fetchZones()
      fetchPendingCount()
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not reject the zone")
    } finally {
      setDeciding(null)
    }
  }

  const fetchZones = async () => {
    try {
      setLoading(true)
      const response = await adminAPI.getZones(approvalFilter === "all" ? {} : { approvalStatus: approvalFilter })
      if (response.data?.success && response.data.data?.zones) {
        setZones(response.data.data.zones)
      } else {
        setZones([])
      }
    } catch (error) {
      debugError("Error fetching zones:", error)
      setZones([])
      setNotice({ type: "error", text: error.response?.data?.message || "Could not load zones. Check your connection and try again." })
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteZone = async () => {
    if (!confirmZone) return
    try {
      setDeleting(true)
      await adminAPI.deleteZone(zoneId(confirmZone))
      setNotice({ type: "success", text: `"${confirmZone.name}" was deleted.` })
      setConfirmZone(null)
      fetchZones()
    } catch (error) {
      debugError("Error deleting zone:", error)
      setConfirmZone(null)
      setNotice({ type: "error", text: error.response?.data?.message || "Failed to delete zone" })
    } finally {
      setDeleting(false)
    }
  }

  const handleToggleActive = async (zone) => {
    const id = zoneId(zone)
    const next = !zone.isActive
    setTogglingId(id)
    setZones((prev) => prev.map((z) => (zoneId(z) === id ? { ...z, isActive: next } : z)))
    try {
      await adminAPI.updateZone(id, { isActive: next })
    } catch (error) {
      debugError("Error updating zone:", error)
      setZones((prev) => prev.map((z) => (zoneId(z) === id ? { ...z, isActive: !next } : z)))
      setNotice({ type: "error", text: error.response?.data?.message || "Could not change the zone status" })
    } finally {
      setTogglingId(null)
    }
  }

  const counts = useMemo(() => {
    const active = zones.filter((z) => z.isActive).length
    return { total: zones.length, active, inactive: zones.length - active }
  }, [zones])

  const filteredZones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return zones.filter((zone) => {
      if (filter === "active" && !zone.isActive) return false
      if (filter === "inactive" && zone.isActive) return false
      if (!q) return true
      return zone.name?.toLowerCase().includes(q) || zone.serviceLocation?.toLowerCase().includes(q)
    })
  }, [zones, searchQuery, filter])

  const hasAnyZone = zones.length > 0

  return (
    <div className="min-h-screen bg-slate-50 p-4 lg:p-6">
      <div className="mx-auto w-full max-w-7xl">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-slate-900">Zones</h1>
            <p className="mt-1 text-sm text-slate-500">Delivery areas where customers can order. Every restaurant belongs to one.</p>
          </div>
          <div className="flex shrink-0 flex-nowrap items-center gap-2 overflow-x-auto">
            <button
              onClick={() => navigate(`${zoneSetupBase()}/delivery-boy-view`)}
              className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <Bike className="h-4 w-4 text-slate-500" strokeWidth={1.5} /> Rider view
            </button>
            <button
              onClick={() => navigate(`${zoneSetupBase()}/map`)}
              className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <Map className="h-4 w-4 text-slate-500" strokeWidth={1.5} /> All zones map
            </button>
            <button
              onClick={() => navigate(`${zoneSetupBase()}/add`)}
              className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} /> Add zone
            </button>
          </div>
        </div>

        {/* Notice */}
        {notice && (
          <div
            role="status"
            className={`mb-4 flex items-start gap-2 rounded-lg border px-4 py-3 text-sm ${
              notice.type === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            {notice.type === "error" ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <span className="flex-1">{notice.text}</span>
            <button onClick={() => setNotice(null)} className="shrink-0 opacity-60 hover:opacity-100" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Stats */}
        <div className="mb-4 grid grid-cols-1 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <StatCard label="All zones" value={counts.total} />
          <StatCard label="On" value={counts.active} dot="bg-emerald-500" />
          <StatCard label="Off" value={counts.inactive} dot="bg-slate-300" />
        </div>

        {/* Search + filter */}
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" strokeWidth={1.5} />
            <input
              type="text"
              placeholder="Search zones"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-400 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-slate-200/70 p-0.5">
              {APPROVAL_FILTERS.map((f) => (
                <button
                  key={f.key}
                  onClick={() => setApprovalFilter(f.key)}
                  className={`flex-1 rounded-md px-3 py-1 text-sm transition-colors md:flex-none ${
                    approvalFilter === f.key ? "bg-white font-medium text-slate-900 shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            {pendingCount > 0 && (
              <button
                onClick={() => setApprovalFilter("pending")}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20 hover:bg-amber-100"
              >
                <span className="font-mono tabular-nums">{pendingCount}</span> waiting for approval
              </button>
            )}
          </div>
          <div className="flex rounded-lg bg-slate-200/70 p-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`flex-1 rounded-md px-3 py-1 text-sm transition-colors md:flex-none ${
                  filter === f.key ? "bg-white font-medium text-slate-900 shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Zones */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : filteredZones.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <MapPin className="mx-auto mb-3 h-6 w-6 text-slate-400" strokeWidth={1.5} />
            <h3 className="mb-1 text-base font-medium text-slate-900">{hasAnyZone ? "No zones match" : "No zones yet"}</h3>
            <p className="mx-auto mb-6 max-w-sm text-sm text-slate-500">
              {hasAnyZone
                ? "Try a different search or filter."
                : "Draw your first delivery area on the map. You need a zone before you can add restaurants."}
            </p>
            {!hasAnyZone && (
              <button
                onClick={() => navigate(`${zoneSetupBase()}/add`)}
                className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} /> Add your first zone
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredZones.map((zone) => {
              const id = zoneId(zone)
              const shape = describeShape(zone)
              const ShapeIcon = shape.icon
              return (
                <div
                  key={id}
                  className={`group rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 ${
                    zone.isActive ? "" : "bg-slate-50/60"
                  }`}
                >
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                        <ShapeIcon className="h-4 w-4" strokeWidth={1.5} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-medium text-slate-900">{zone.name || "Unnamed zone"}</h3>
                        <p className="truncate text-xs text-slate-500">{zone.serviceLocation || zone.country || "India"}</p>
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${zone.isActive ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-slate-50 text-slate-600 ring-slate-500/20"}`}>
                      {zone.isActive ? "On" : "Off"}
                    </span>
                  </div>

                  {(zone.approvalStatus && zone.approvalStatus !== "approved") || zone.isEdit || zone.ownerRestaurantId ? (
                    <div className="mb-3 flex flex-wrap items-center gap-1.5">
                      {zone.isEdit ? (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20">Edit of a live zone</span>
                      ) : zone.approvalStatus === "pending" ? (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20">Pending approval</span>
                      ) : zone.approvalStatus === "rejected" ? (
                        <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-600/20">Rejected</span>
                      ) : null}
                      {zone.ownerRestaurantId && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-500/20">
                          <User className="h-3 w-3" strokeWidth={1.5} /> Owner zone
                        </span>
                      )}
                    </div>
                  ) : null}

                  {zone.isEdit && Array.isArray(zone.edits) && zone.edits.length > 0 && (
                    <ul className="mb-3 space-y-1 rounded-lg border border-amber-100 bg-amber-50/50 p-3 text-xs text-slate-700">
                      {zone.edits.map((e) => (
                        <li key={e.key}>
                          <span className="font-medium">{e.label}:</span> {String(e.before ?? "—")} <span className="text-slate-400">→</span> {String(e.after ?? "—")}
                        </li>
                      ))}
                    </ul>
                  )}

                  {zone.approvalStatus === "rejected" && zone.rejectionReason && (
                    <p className="mb-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">Reason: {zone.rejectionReason}</p>
                  )}

                  {(zone.approvalStatus === "pending" || zone.isEdit) && (
                    <div className="mb-3 flex gap-2">
                      <button
                        onClick={() => handleApprove(zone)}
                        disabled={deciding === id}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {deciding === id && <Loader2 className="h-4 w-4 animate-spin" />} Approve
                      </button>
                      <button
                        onClick={() => { setRejectReason(""); setRejectZoneRow(zone) }}
                        disabled={deciding === id}
                        className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50 disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </div>
                  )}

                  <dl className="mb-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Shape</dt>
                      <dd className="font-medium text-slate-900">{shape.label}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">{zone.boundary_mode === "circle" ? "Size" : "Boundary"}</dt>
                      <dd className="font-medium text-slate-900">{shape.detail || "—"}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-slate-500">Distance unit</dt>
                      <dd className="font-medium text-slate-900">{zone.unit === "miles" ? "Miles (mi)" : "Kilometers (km)"}</dd>
                    </div>
                  </dl>

                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => handleToggleActive(zone)}
                      disabled={togglingId === id}
                      role="switch"
                      aria-checked={!!zone.isActive}
                      title={zone.isActive ? "Switch off" : "Switch on"}
                      className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 disabled:opacity-60"
                    >
                      <span className={`relative h-5 w-9 rounded-full transition-colors ${zone.isActive ? "bg-indigo-600" : "bg-slate-300"}`}>
                        <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${zone.isActive ? "translate-x-4" : ""}`} />
                      </span>
                      {zone.isActive ? "On" : "Off"}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => navigate(`${zoneSetupBase()}/view/${id}`)}
                        className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                        title="View"
                        aria-label="View"
                      >
                        <Eye className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                      <button
                        onClick={() => navigate(`${zoneSetupBase()}/edit/${id}`)}
                        className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                        title="Edit"
                        aria-label="Edit"
                      >
                        <Pencil className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                      <button
                        onClick={() => setConfirmZone(zone)}
                        className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                        title="Delete"
                        aria-label="Delete"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Reject dialog */}
      {rejectZoneRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => deciding == null && setRejectZoneRow(null)}>
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-[0_16px_48px_rgba(0,0,0,0.16)]" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 className="text-base font-semibold text-slate-900">Reject "{rejectZoneRow.name}"?</h3>
            <p className="mt-2 text-sm text-slate-500">The owner will see this reason. Minimum 3 characters.</p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="Reason for rejection"
              className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setRejectZoneRow(null)}
                disabled={deciding != null}
                className="h-9 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={deciding != null || rejectReason.trim().length < 3}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60"
              >
                {deciding != null && <Loader2 className="h-4 w-4 animate-spin" />} Reject zone
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {confirmZone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => !deleting && setConfirmZone(null)}>
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-[0_16px_48px_rgba(0,0,0,0.16)]" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 className="text-base font-semibold text-slate-900">Delete "{confirmZone.name}"?</h3>
            <p className="mt-2 text-sm text-slate-500">
              This cannot be undone. If restaurants are still in this zone it will not be deleted. Switch it off instead, or move those restaurants first.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setConfirmZone(null)}
                disabled={deleting}
                className="h-9 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteZone}
                disabled={deleting}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />} Delete zone
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
