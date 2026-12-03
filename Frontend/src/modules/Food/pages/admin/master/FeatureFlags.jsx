import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { AlertTriangle, Flag, Loader2, RefreshCw } from "lucide-react"
import { platformSettingsAPI } from "@food/api"
import { Switch } from "@food/components/ui/switch"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@food/components/ui/card"
import { setFeatureFlagsLocal } from "@/config/featureFlags"

/**
 * Master > Feature flags (developer admin only; the server answers 403 to everyone else).
 *
 * Switches a whole module on or off for this deployment. Off, the module is gone everywhere: its API answers 404,
 * and the admin panel, the website and the three apps hide it. Nothing is deleted; on again, everything is back.
 */

const MODULES = [
  { key: "food", label: "Food", hint: "Restaurants, food orders, dining. Master settings, customers and admin sign-in stay." },
  { key: "taxi", label: "Taxi (Rides)", hint: "Bike taxi, parcel, outstation, rental, drivers." },
  { key: "qc", label: "Quick Commerce (Dailyneeds)", hint: "Grocery and medical stores, their products and orders." },
  { key: "services", label: "Home Services", hint: "Service providers (workers) and their bookings." },
]

const errText = (err, fallback) => err?.response?.data?.message || err?.message || fallback

export default function FeatureFlags() {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [saving, setSaving] = useState(false)
  const [values, setValues] = useState(null)
  const [saved, setSaved] = useState(null)
  const savingRef = useRef(false) // guards a double click before the button re-renders as disabled

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError("")
    try {
      const res = await platformSettingsAPI.getFeatureFlags()
      const flags = res?.data?.data?.flags
      if (!flags) throw new Error("No flags in the answer")
      setValues(flags)
      setSaved(flags)
    } catch (err) {
      setLoadError(errText(err, "Could not load feature flags"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const changed = values && saved ? MODULES.filter((m) => values[m.key] !== saved[m.key]).map((m) => m.key) : []
  const allOff = values ? MODULES.every((m) => values[m.key] === false) : false

  const save = async () => {
    if (savingRef.current || !changed.length) return
    savingRef.current = true
    setSaving(true)
    try {
      const body = Object.fromEntries(changed.map((k) => [k, values[k] === true]))
      const res = await platformSettingsAPI.updateFeatureFlags(body)
      const flags = res?.data?.data?.flags || values
      setValues(flags)
      setSaved(flags)
      setFeatureFlagsLocal(flags) // the sidebar and routes of this tab follow at once
      toast.success("Feature flags saved")
    } catch (err) {
      toast.error(errText(err, "Could not save feature flags"))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50 p-4 lg:p-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-neutral-900">
            <Flag className="h-5 w-5" /> Feature flags
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Which modules this platform offers. A module switched off disappears from the admin panel, the website and all three apps,
            and its API stops answering. No data is deleted: switch it on again and everything is back.
          </p>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Modules</CardTitle>
            <CardDescription>Only you (the developer admin) can see this page. Apps pick up a change the next time they open or come to the front.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <div className="flex items-center gap-2 py-6 text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading</div>
            ) : loadError ? (
              <div className="flex flex-col items-start gap-3 py-4">
                <p className="text-sm text-red-600">{loadError}</p>
                <button
                  type="button"
                  onClick={load}
                  className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800 hover:bg-neutral-100"
                >
                  <RefreshCw className="h-4 w-4" /> Try again
                </button>
              </div>
            ) : (
              <>
                {MODULES.map((m) => (
                  <label key={m.key} className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white px-4 py-3">
                    <span>
                      <span className="block text-sm font-medium text-neutral-900">{m.label}</span>
                      <span className="block text-xs text-neutral-500">{m.hint}</span>
                    </span>
                    <Switch
                      checked={values?.[m.key] === true}
                      disabled={saving}
                      onCheckedChange={(on) => setValues((v) => ({ ...v, [m.key]: on }))}
                      aria-label={m.label}
                    />
                  </label>
                ))}

                {allOff && (
                  <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Every module is off: the apps will show "service not available" and the panel keeps only Master.
                  </p>
                )}

                <div className="flex items-center justify-end gap-3 pt-1">
                  {changed.length > 0 && <span className="text-xs text-neutral-500">{changed.length} unsaved change{changed.length > 1 ? "s" : ""}</span>}
                  <button
                    type="button"
                    onClick={save}
                    disabled={saving || changed.length === 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save
                  </button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
