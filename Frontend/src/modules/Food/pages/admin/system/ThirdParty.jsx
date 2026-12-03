import { useCallback, useEffect, useState } from "react"
import { Settings, Info, Eye, EyeOff, CheckCircle, XCircle, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { adminAPI, platformSettingsAPI } from "@food/api"

const dataOf = (res) => res?.data?.data || {}
const errOf = (err, fallback) => err?.response?.data?.message || fallback

/**
 * The integrations the backend really uses: Razorpay (payments), SMS (sign-in codes), e-mail (admin mails) and Google
 * Maps. Same store as the platform settings, so a key saved here is the one in use everywhere. Secrets are never sent
 * back: the page shows bullets and the last four characters, and saving a field you did not change leaves the stored
 * secret alone. Changing payment, SMS or e-mail keys needs a super admin.
 */
const SERVICES = [
  {
    id: "razorpay", name: "Razorpay", category: "Payment gateway", test: "razorpay",
    fields: [
      { key: "keyId", label: "Key ID", type: "text" },
      { key: "keySecret", label: "Key secret", type: "password" },
      { key: "webhookSecret", label: "Webhook secret", type: "password" },
    ],
  },
  {
    id: "sms", name: "SMS", category: "Sign-in codes", test: "sms",
    fields: [
      { key: "apiKey", label: "API key", type: "password" },
      { key: "senderId", label: "Sender ID", type: "text" },
      { key: "templateId", label: "Template ID", type: "text" },
      { key: "templateText", label: "Template text", type: "text" },
    ],
  },
  {
    id: "email", name: "E-mail (SMTP)", category: "Admin e-mails", test: "email",
    fields: [
      { key: "host", label: "Mail server", type: "text" },
      { key: "port", label: "Port", type: "number" },
      { key: "user", label: "User name", type: "text" },
      { key: "pass", label: "Password", type: "password" },
      { key: "from", label: "From address", type: "text" },
    ],
  },
  {
    id: "maps", name: "Google Maps", category: "Maps and distance",
    fields: [
      { key: "googleMapsApiKey", label: "Browser key (Maps JavaScript)", type: "text" },
      { key: "googleMapsServerKey", label: "Server key (Distance Matrix)", type: "password" },
    ],
  },
]

export default function ThirdParty() {
  const [values, setValues] = useState({})
  const [initial, setInitial] = useState({})
  const [status, setStatus] = useState({})
  const [shown, setShown] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [profile, maps] = await Promise.all([platformSettingsAPI.getProfile(), adminAPI.getMapSettings()])
      const ig = dataOf(profile).integrations || {}
      const m = dataOf(maps)
      const v = {
        razorpay: { keyId: ig.razorpay?.keyId || "", keySecret: ig.razorpay?.keySecret || "", webhookSecret: ig.razorpay?.webhookSecret || "" },
        sms: { apiKey: ig.sms?.apiKey || "", senderId: ig.sms?.senderId || "", templateId: ig.sms?.templateId || "", templateText: ig.sms?.templateText || "" },
        email: { host: ig.email?.host || "", port: ig.email?.port ?? "", user: ig.email?.user || "", pass: ig.email?.pass || "", from: ig.email?.from || "" },
        maps: { googleMapsApiKey: m.googleMapsApiKey || "", googleMapsServerKey: m.googleMapsServerKey || "" },
      }
      setValues(v)
      setInitial(JSON.parse(JSON.stringify(v)))
      setStatus({
        razorpay: Boolean(ig.razorpay?.inUse?.configured), sms: Boolean(ig.sms?.inUse?.configured), email: Boolean(ig.email?.inUse?.configured),
        maps: Boolean(m.googleMapsApiKey || m.hasEnvFallback),
      })
    } catch (err) {
      toast.error(errOf(err, "Could not load the integrations"))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const changes = (id) => Object.fromEntries(Object.entries(values[id] || {}).filter(([k, v]) => String(v ?? "") !== String(initial[id]?.[k] ?? "")))

  const save = async (service) => {
    const diff = changes(service.id)
    if (!Object.keys(diff).length) return toast.info("Nothing changed")
    setSaving(service.id)
    try {
      if (service.id === "maps") await adminAPI.updateMapSettings(diff)
      else {
        if (diff.port !== undefined) diff.port = diff.port === "" ? null : Number(diff.port)
        await platformSettingsAPI.updateProfile({ integrations: { [service.id]: diff } })
      }
      toast.success(`${service.name} saved`)
      load()
    } catch (err) {
      toast.error(errOf(err, "Could not save"))
    } finally {
      setSaving(null)
    }
  }

  const test = async (service) => {
    try {
      const r = await platformSettingsAPI.testIntegration(service.test, changes(service.id))
      toast.success(r?.data?.message || "The settings look complete")
    } catch (err) {
      toast.error(errOf(err, "Check failed"))
    }
  }

  return (
    <div className="p-4 lg:p-6 bg-slate-50 min-h-screen">
      <div className="max-w-5xl mx-auto">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-blue-500 flex items-center justify-center"><Settings className="w-5 h-5 text-white" /></div>
            <h1 className="text-2xl font-bold text-slate-900">Third Party Configuration</h1>
          </div>
          <div className="flex items-start gap-2 text-sm text-slate-600 bg-blue-50 border border-blue-100 rounded-lg p-3">
            <Info className="w-4 h-4 mt-0.5 text-blue-600 shrink-0" />
            <span>Saved keys are shown as bullets with their last four characters. Leave a secret as it is to keep it. Changing payment, SMS or e-mail keys needs a super admin. The check button only checks the format; it does not contact the provider.</span>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500"><Loader2 className="w-5 h-5 animate-spin inline mr-2" />Loading...</div>
        ) : (
          <div className="space-y-6">
            {SERVICES.map((s) => (
              <div key={s.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{s.name}</h2>
                    <p className="text-xs text-slate-500">{s.category}</p>
                  </div>
                  <span className={`flex items-center gap-1 text-xs font-medium ${status[s.id] ? "text-green-700" : "text-slate-500"}`}>
                    {status[s.id] ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}{status[s.id] ? "Configured" : "Not configured"}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {s.fields.map((f) => {
                    const id = `${s.id}.${f.key}`
                    const secret = f.type === "password"
                    return (
                      <div key={f.key}>
                        <label className="block text-sm font-semibold text-slate-700 mb-1.5" htmlFor={id}>{f.label}</label>
                        <div className="relative">
                          <input id={id} type={secret && !shown[id] ? "password" : f.type === "number" ? "number" : "text"} autoComplete="off"
                            value={values[s.id]?.[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [s.id]: { ...v[s.id], [f.key]: e.target.value } }))}
                            className="w-full px-4 py-2.5 pr-10 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                          {secret && (
                            <button type="button" onClick={() => setShown((x) => ({ ...x, [id]: !x[id] }))} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label="Show or hide">
                              {shown[id] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="flex justify-end gap-3 mt-5">
                  {s.test && <button type="button" onClick={() => test(s)} className="px-5 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50">Check</button>}
                  <button type="button" onClick={() => save(s)} disabled={saving === s.id} className="px-5 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 flex items-center gap-2">{saving === s.id && <Loader2 className="w-4 h-4 animate-spin" />}Save</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
