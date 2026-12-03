import { useState, useRef, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { Button } from "@food/components/ui/button"
import { Input } from "@food/components/ui/input"
import { Label } from "@food/components/ui/label"
import { Mail, ArrowLeft, Shield, Eye, EyeOff, Check } from "lucide-react"
import brandLogo from "@food/assets/super-app-logo.png"
import { adminAPI } from "@food/api"
import { useCompanyName } from "@food/hooks/useCompanyName"
import { loadBusinessSettings, getCachedSettings, normalizeCompanyName } from "@food/utils/businessSettings"
import { useSettings } from "../../../../Taxi/shared/context/SettingsContext"

export default function AdminForgotPassword() {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const { activeLogo, settings: taxiSettings } = useSettings() || {}
  const [step, setStep] = useState(1) // 1: email, 2: OTP, 3: new password
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState(["", "", "", "", "", ""])
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  // Errors are shown as a top-right toast instead of an inline banner
  const setError = (message) => {
    if (message) toast.error(message, { position: "top-right" })
  }
  const [resendTimer, setResendTimer] = useState(0)
  const [businessLogo, setBusinessLogo] = useState(() => getCachedSettings()?.logo?.url || null)
  const inputRefs = useRef(Array(6).fill(null).map(() => null))

  const resolvedLogo = activeLogo ||
    taxiSettings?.customization?.logos?.admin ||
    taxiSettings?.logos?.admin ||
    taxiSettings?.customization?.logos?.landing ||
    taxiSettings?.logos?.landing ||
    taxiSettings?.general?.logo ||
    businessLogo;

  // Fetch business settings logo on mount
  useEffect(() => {
    const fetchLogo = async () => {
      try {
        const settings = await loadBusinessSettings()
        if (settings?.logo?.url) {
          setBusinessLogo(settings.logo.url)
        }
      } catch (error) {
        // Silently fail
      }
    }
    fetchLogo()

    // Listen for business settings updates
    const handleSettingsUpdate = async () => {
      const settings = await loadBusinessSettings();
      if (settings?.logo?.url) {
        setBusinessLogo(settings.logo.url);
      }
    };
    window.addEventListener('businessSettingsUpdated', handleSettingsUpdate);
    return () => window.removeEventListener('businessSettingsUpdated', handleSettingsUpdate);
  }, [])

  const handleEmailSubmit = async (e) => {
    e.preventDefault()
    setError("")

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail) {
      setError("Email is required")
      return
    }

    setIsLoading(true)
    try {
      await adminAPI.requestForgotPasswordOtp(trimmedEmail)
      setEmail(trimmedEmail)
      toast.success(`Verification code sent to ${trimmedEmail}`)
      setStep(2)
      setResendTimer(60)
      const timer = setInterval(() => {
        setResendTimer((prev) => {
          if (prev <= 1) {
            clearInterval(timer)
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "This email is not registered as an admin account or something went wrong."
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return

    const newOtp = [...otp]
    newOtp[index] = value.slice(-1)
    setOtp(newOtp)

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handleOtpPaste = (e) => {
    e.preventDefault()
    const pastedData = e.clipboardData.getData("text")
    const digits = pastedData.replace(/\D/g, "").slice(0, 6).split("")
    const newOtp = [...otp]
    digits.forEach((digit, i) => {
      if (i < 6) {
        newOtp[i] = digit
      }
    })
    setOtp(newOtp)
    if (digits.length === 6) {
      inputRefs.current[5]?.focus()
    } else {
      inputRefs.current[digits.length]?.focus()
    }
  }

  const handleOtpSubmit = (e) => {
    e.preventDefault()
    setError("")

    const otpCode = otp.join("")
    if (otpCode.length !== 6) {
      setError("Please enter the complete 6-digit OTP")
      return
    }
    toast.info("Code entered. Now set your new password.")
    setStep(3)
  }

  const handleResendOtp = async () => {
    if (resendTimer > 0) return

    setIsLoading(true)
    setError("")
    try {
      await adminAPI.requestForgotPasswordOtp(email)
      toast.success("A new verification code has been sent")
      setResendTimer(60)
      const timer = setInterval(() => {
        setResendTimer((prev) => {
          if (prev <= 1) {
            clearInterval(timer)
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Failed to resend OTP. Please try again."
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    setError("")

    if (!newPassword || !confirmPassword) {
      setError("Please fill in all fields")
      return
    }

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long")
      return
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match")
      return
    }

    setIsLoading(true)
    try {
      await adminAPI.resetPasswordWithOtp(email, otp.join(""), newPassword)

      navigate("/admin/login", {
        state: { message: "Password reset successfully. Please login with your new password." },
      })
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Failed to reset password. Please try again."
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }

  const logoSrc = resolvedLogo || brandLogo
  const titles = ["Forgot password?", "Check your email", "Set a new password"]
  const subtitles = [
    "Enter your admin email and we will send a verification code.",
    "Enter the 6-digit code we sent to your email.",
    "Choose a strong password you have not used before.",
  ]

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3">
            <img src={logoSrc} alt={companyName || "Super App"} className="h-12 w-12 object-contain" />
            <span className="text-xl font-extrabold text-slate-900">{companyName || "Super App"}</span>
          </div>

          {/* Step indicator */}
          <ol className="mb-8 flex items-center" aria-label="Progress">
            {[1, 2, 3].map((n) => (
              <li key={n} className="flex flex-1 items-center last:flex-none">
                <span
                  aria-current={step === n ? "step" : undefined}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors ${
                    step > n ? "bg-indigo-600 text-white" : step === n ? "bg-indigo-600 text-white ring-4 ring-indigo-100" : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {step > n ? <Check className="h-4 w-4" /> : n}
                </span>
                {n < 3 && <span className={`mx-2 h-0.5 flex-1 rounded ${step > n ? "bg-indigo-600" : "bg-slate-200"}`} />}
              </li>
            ))}
          </ol>

          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">{titles[step - 1]}</h2>
          <p className="mt-2 text-slate-600">{subtitles[step - 1]}</p>

          {step === 1 && (
            <form onSubmit={handleEmailSubmit} className="mt-6 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-semibold text-slate-800">Email address</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                    <Mail className="h-5 w-5" />
                  </span>
                  <Input
                    id="email"
                    type="email"
                    placeholder="admin@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading}
                    autoComplete="email"
                    required
                    className="h-12 rounded-xl border-slate-300 bg-white text-base focus-visible:ring-indigo-500 pl-10"
                  />
                </div>
              </div>
              <Button type="submit" className="h-12 w-full rounded-xl bg-indigo-600 text-base font-semibold text-white shadow-lg shadow-indigo-600/25 transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2" disabled={isLoading}>
                {isLoading ? "Sending..." : "Send verification code"}
              </Button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleOtpSubmit} className="mt-6 space-y-6">
              <div className="space-y-3">
                <Label className="block text-sm font-semibold text-slate-800">Verification code</Label>
                <div className="flex justify-between gap-2">
                  {otp.map((digit, index) => (
                    <Input
                      key={index}
                      ref={(el) => {
                        if (inputRefs.current) {
                          inputRefs.current[index] = el
                        }
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? "one-time-code" : "off"}
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      onPaste={index === 0 ? handleOtpPaste : undefined}
                      aria-label={`Digit ${index + 1}`}
                      className="h-14 w-full min-w-0 rounded-xl border-2 border-slate-300 bg-white text-center text-2xl font-bold text-slate-900 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500"
                      disabled={isLoading}
                    />
                  ))}
                </div>
                <p className="text-sm text-slate-500">
                  Code sent to <span className="font-semibold text-slate-800">{email}</span>
                </p>
              </div>

              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex items-center gap-2 text-slate-600 transition-colors hover:text-slate-900"
                  disabled={isLoading}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Change email
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendTimer > 0 || isLoading}
                  className="font-semibold text-indigo-600 hover:underline disabled:text-slate-400 disabled:no-underline"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend code"}
                </button>
              </div>

              <Button type="submit" className="h-12 w-full rounded-xl bg-indigo-600 text-base font-semibold text-white shadow-lg shadow-indigo-600/25 transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2" disabled={isLoading}>
                {isLoading ? "Verifying..." : "Verify code"}
              </Button>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="newPassword" className="text-sm font-semibold text-slate-800">New password</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                    <Shield className="h-5 w-5" />
                  </span>
                  <Input
                    id="newPassword"
                    type={showPassword ? "text" : "password"}
                    placeholder="At least 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={isLoading}
                    autoComplete="new-password"
                    required
                    className="h-12 rounded-xl border-slate-300 bg-white text-base focus-visible:ring-indigo-500 pl-10 pr-12 selection:bg-indigo-200 selection:text-slate-900 [&:-webkit-autofill]:[-webkit-box-shadow:0_0_0_1000px_white_inset] [&:-webkit-autofill]:[-webkit-text-fill-color:#0f172a] [&::-ms-reveal]:hidden [&::-webkit-password-reveal-button]:hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    disabled={isLoading}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-sm font-semibold text-slate-800">Confirm password</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                    <Shield className="h-5 w-5" />
                  </span>
                  <Input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Re-enter the new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={isLoading}
                    autoComplete="new-password"
                    required
                    className="h-12 rounded-xl border-slate-300 bg-white text-base focus-visible:ring-indigo-500 pl-10 pr-12 selection:bg-indigo-200 selection:text-slate-900 [&:-webkit-autofill]:[-webkit-box-shadow:0_0_0_1000px_white_inset] [&:-webkit-autofill]:[-webkit-text-fill-color:#0f172a] [&::-ms-reveal]:hidden [&::-webkit-password-reveal-button]:hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    disabled={isLoading}
                  >
                    {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <Button type="submit" className="h-12 w-full rounded-xl bg-indigo-600 text-base font-semibold text-white shadow-lg shadow-indigo-600/25 transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2" disabled={isLoading}>
                {isLoading ? "Resetting..." : "Reset password"}
              </Button>
            </form>
          )}

          <button
            type="button"
            onClick={() => navigate("/admin/login")}
            className="mt-8 flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to login
          </button>
        </div>
      </div>
    </div>
  )
}
