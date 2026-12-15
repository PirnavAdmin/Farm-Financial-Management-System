import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mail,
  Sprout,
} from 'lucide-react'
import './login.css'
import farmBg from './assets/agriman-farm-bg.jpg'
import { authRequest } from './auth.js'
import { useLocalization } from './LocalizationContext.jsx'

function SproutIcon() {
  return <Sprout className="feature-icon" size={30} strokeWidth={1.85} aria-hidden="true" />
}

function BarChartIcon() {
  return <BarChart3 className="feature-icon" size={30} strokeWidth={1.85} aria-hidden="true" />
}

function LayersIcon() {
  return <Layers className="feature-icon" size={30} strokeWidth={1.85} aria-hidden="true" />
}

function MailIcon() {
  return <Mail className="input-icon" size={18} strokeWidth={1.9} aria-hidden="true" />
}

function LockIcon() {
  return <Lock className="input-icon" size={18} strokeWidth={1.9} aria-hidden="true" />
}

function EyeIcon({ visible }) {
  return visible ? (
    <EyeOff className="toggle-password-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
  ) : (
    <Eye className="toggle-password-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
  )
}

function ArrowRightIcon() {
  return <ArrowRight className="btn-arrow-icon" size={18} strokeWidth={2.2} aria-hidden="true" />
}

export default function Login({ onLogin, onBackToHome }) {
  const { language, setLanguage, t, languages } = useLocalization()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [view, setView] = useState('login')
  const [otp, setOtp] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [formExiting, setFormExiting] = useState(false)
  const [pendingAuth, setPendingAuth] = useState(null)
  const [countdown, setCountdown] = useState(3)
  const completedRef = useRef(false)
  const fadeTimerRef = useRef(null)

  const completeLogin = useCallback(() => {
    if (completedRef.current || !pendingAuth) return
    completedRef.current = true
    onLogin(
      pendingAuth.user,
      pendingAuth.token,
      pendingAuth.rememberMe,
      pendingAuth.identifier,
      pendingAuth.refreshToken
    )
  }, [onLogin, pendingAuth])

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (view !== 'login-success' || !pendingAuth) return undefined
    if (countdown <= 0) {
      completeLogin()
      return undefined
    }
    const timer = setTimeout(() => {
      setCountdown((prev) => prev - 1)
    }, 1000)
    return () => clearTimeout(timer)
  }, [view, pendingAuth, countdown, completeLogin])

  async function runRequest(action) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
    } catch (requestError) {
      setError(t(requestError.message || 'Unable to complete the request. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  function handleSignInSubmit(event) {
    event.preventDefault()
    const trimmedEmail = (typeof identifier === 'string' ? identifier : '').trim()
    if (!trimmedEmail) {
      setError(t('Please enter your email address or mobile number.'))
      return
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    const digitsOnly = trimmedEmail.replace(/\D/g, '')
    const isMobile = digitsOnly.length >= 10
    if (!emailRegex.test(trimmedEmail) && !isMobile) {
      setError(t('authentication:errors.invalidEmailOrMobile'))
      return
    }
    if (!password) {
      setError(t('Please enter your password.'))
      return
    }

    runRequest(async () => {
      const result = await authRequest('login', {
        body: {
          identifier: trimmedEmail,
          password,
          rememberMe,
        },
      })
      const token =
        result.accessToken ||
        result.access_token ||
        result.token ||
        result.jwtToken ||
        result.data?.accessToken ||
        result.data?.access_token ||
        result.data?.token
      const user = result.user || result.data?.user || { email: trimmedEmail }
      if (!token) throw new Error(t('The server did not return a login token.'))
      const refreshToken =
        result.refreshToken ||
        result.refresh_token ||
        result.data?.refreshToken ||
        result.data?.refresh_token

      completedRef.current = false
      setPendingAuth({
        user,
        token,
        rememberMe,
        identifier: trimmedEmail,
        refreshToken,
      })
      setCountdown(3)
      setFormExiting(true)
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = setTimeout(() => {
        setView('login-success')
        setFormExiting(false)
      }, 220)
    })
  }

  function openForgotPassword() {
    setError('')
    setNotice('')
    setView('request-otp')
  }

  function backToLogin() {
    setError('')
    setNotice('')
    setView('login')
  }

  const titles = {
    login: ['Welcome Back', 'Sign in to manage your farm with confidence.'],
    'request-otp': ['Forgot password?', 'Enter your account email to receive a verification code.'],
    'verify-otp': ['Check your email', `Enter the 6-digit code sent to ${identifier}.`],
    'reset-password': ['Set a new password', 'Choose a new password for your account.'],
    complete: ['Password updated', 'Your password has been changed. You can now sign in.'],
  }

  return (
    <main className="agriman-login-container" style={{ backgroundImage: `url(${farmBg})` }}>
      {/* LEFT SECTION: Introduction & Feature Highlights */}
      <section className="agriman-left-intro">
        <div className="agriman-intro-content">
          <h1 className="agriman-main-heading">
            <span className="heading-line-dark">{t('Smart Farming.')}</span>
            <span className="heading-line-green">{t('Better Yields.')}</span>
          </h1>

          <div className="heading-accent-bar" aria-hidden="true" />

          <p className="agriman-intro-description">
            {t('Plan, Monitor and Manage your Farm Operations')}
            <br />
            with AGRIMAN.
          </p>
        </div>

        {/* Three Feature Highlights evenly spaced in a compact 3-column grid */}
        <div className="agriman-features-row" role="region" aria-label="Key Features">
          <div className="feature-item">
            <div className="feature-icon-wrapper">
              <SproutIcon />
            </div>
            <span className="feature-label">{t('Crop Management')}</span>
          </div>

          <div className="feature-item">
            <div className="feature-icon-wrapper">
              <BarChartIcon />
            </div>
            <span className="feature-label">{t('Farm Analytics')}</span>
          </div>

          <div className="feature-item">
            <div className="feature-icon-wrapper">
              <LayersIcon />
            </div>
            <span className="feature-label">{t('Resource Planning')}</span>
          </div>
        </div>
      </section>

      {/* RIGHT SECTION: Translucent Frosted Glass Login Panel */}
      <section className="agriman-right-panel" aria-label="Login Panel">
        <div className="agriman-glass-card">
          {/* Header with Top-Left Back to Home and Centered AGRIMAN Logo */}
          <div className="agriman-card-header">
            {onBackToHome && (
              <button
                type="button"
                className="agriman-back-home-btn"
                onClick={onBackToHome}
                aria-label={t('Back to Home')}
                title={t('Back to Home')}
              >
                <ArrowLeft size={22} className="back-arrow-icon" aria-hidden="true" />
              </button>
            )}

            <div className="agriman-logo-header">
              <a
                href="/"
                onClick={(e) => {
                  if (onBackToHome) {
                    e.preventDefault()
                    onBackToHome()
                  }
                }}
                className="agriman-logo-link"
                aria-label="Return to AGRIMAN home"
              >
                <img
                  src="/agriman-logo.png"
                  alt="AGRIMAN Farm Management Logo"
                  className="agriman-brand-logo"
                />
              </a>
            </div>
          </div>

          {view !== 'login-success' && (
            <div className={`panel-headings${formExiting ? ' is-fading-out' : ''}`}>
              <h2 className="panel-title">{t(titles[view][0])}</h2>
              <p className="panel-subtitle">{t(titles[view][1])}</p>
            </div>
          )}

          {error && (
            <div className="auth-alert auth-error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="auth-alert auth-success" role="status">
              {notice}
            </div>
          )}

          {/* VIEW: Login Form */}
          {view === 'login' && (
            <form
              className={`login-form-body${formExiting ? ' is-fading-out' : ''}`}
              onSubmit={handleSignInSubmit}
              noValidate
            >
              {/* Email Field */}
              <div className="input-group">
                <span className="input-leading-icon" aria-hidden="true">
                  <MailIcon />
                </span>
                <input
                  id="agriman-email-input"
                  className="pill-input"
                  type="text"
                  autoComplete="username"
                  placeholder={t('Enter your email or mobile')}
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value)
                    if (error) setError('')
                  }}
                  required
                />
              </div>

              {/* Password Field */}
              <div className="input-group">
                <span className="input-leading-icon" aria-hidden="true">
                  <LockIcon />
                </span>
                <input
                  id="agriman-password-input"
                  className="pill-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder={t('Enter your password')}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (error) setError('')
                  }}
                  required
                />
                <button
                  type="button"
                  className="input-trailing-action"
                  aria-label={t(showPassword ? 'Hide password' : 'Show password')}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  <EyeIcon visible={showPassword} />
                </button>
              </div>

              {/* Options: Remember me & Forgot password */}
              <div className="account-options-row">
                <label className="remember-me-toggle">
                  <input
                    type="checkbox"
                    className="custom-checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>{t('Remember me')}</span>
                </label>
                <button
                  type="button"
                  className="forgot-password-link"
                  onClick={openForgotPassword}
                >
                  {t('Forgot password?')}
                </button>
              </div>

              {/* Sign In Button */}
              <button
                type="submit"
                className="btn-primary-sign-in"
                disabled={busy}
              >
                <span>{t(busy ? 'Signing in...' : 'Sign In')}</span>
                {!busy && <ArrowRightIcon />}
              </button>

              <label className="btn-secondary-register login-language-picker" htmlFor="login-language">
                <span>{t('authentication:login.language')}</span>
                <select
                  id="login-language"
                  aria-label={t('landing:navbar.selectLanguage')}
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                >
                  {languages.map(({ code, label }) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
              </label>
            </form>
          )}

          {/* VIEW: Login Success */}
          {view === 'login-success' && pendingAuth && (() => {
            const u = pendingAuth.user || {}
            const displayName = u.fullName || u.name || u.email || u.phoneNumber || pendingAuth.identifier || 'User'
            const emailLine = u.email || u.Email || pendingAuth.identifier || ''
            const roleLabel = u.role || 'User'
            const initials = String(displayName)
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0]?.toUpperCase() || '')
              .join('') || 'U'

            return (
              <div className="login-success-panel" role="status" aria-live="polite">
                <div className="login-success-check-wrap" aria-hidden="true">
                  <svg className="login-success-svg" viewBox="0 0 56 56">
                    <circle className="login-success-circle" cx="28" cy="28" r="24" />
                    <path className="login-success-tick" d="M18 29l6.5 6.5L38 21" />
                  </svg>
                </div>

                <h2 className="login-success-title">{t("You're in!")}</h2>
                <p className="login-success-subtitle">
                  {t('Welcome back to AGRIMAN. Your workspace is ready.')}
                </p>

                <div className="login-success-user-card">
                  <div className="login-success-avatar" aria-hidden="true">
                    {initials}
                  </div>
                  <div className="login-success-user-meta">
                    <strong className="login-success-user-name">{displayName}</strong>
                    {emailLine && (
                      <span className="login-success-user-email">{emailLine}</span>
                    )}
                  </div>
                  <span className="login-success-role-badge">{roleLabel}</span>
                </div>

                <button
                  type="button"
                  className="btn-primary-sign-in login-success-cta"
                  onClick={completeLogin}
                >
                  <span>{t('Go to Dashboard')}</span>
                  <ArrowRightIcon />
                </button>

                <div className="login-success-countdown">
                  <span>
                    {t('Redirecting to dashboard in')} <strong>{Math.max(countdown, 0)}s</strong>…
                  </span>
                  <div className="login-success-progress-track" aria-hidden="true">
                    <div className="login-success-progress-fill" />
                  </div>
                </div>
              </div>
            )
          })()}

          {/* VIEW: Request OTP */}
          {view === 'request-otp' && (
            <form
              className="login-form-body"
              onSubmit={(e) => {
                e.preventDefault()
                runRequest(async () => {
                  const result = await authRequest('forgot-password', {
                    body: { identifier: identifier.trim() },
                  })
                  setOtp('')
                  setResetToken('')
                  setView('verify-otp')
                  setNotice(
                    result.message ||
                      'If an account exists for this email, a verification code has been sent.'
                  )
                })
              }}
            >
              <div className="input-group">
                <span className="input-leading-icon" aria-hidden="true">
                  <MailIcon />
                </span>
                <input
                  className="pill-input"
                  type="email"
                  autoComplete="username"
                  placeholder={t('Enter your account email')}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn-primary-sign-in"
                disabled={busy}
              >
                <span>{busy ? t('Sending Code...') : t('Send Verification Code')}</span>
                <ArrowRightIcon />
              </button>

              <button
                type="button"
                className="btn-back-link"
                onClick={backToLogin}
              >
                {t('Back to Sign In')}
              </button>
            </form>
          )}

          {/* VIEW: Verify OTP */}
          {view === 'verify-otp' && (
            <form
              className="login-form-body"
              onSubmit={(e) => {
                e.preventDefault()
                runRequest(async () => {
                  const result = await authRequest('verify-otp', {
                    body: { identifier: identifier.trim(), otp },
                  })
                  setResetToken(result.resetToken || result.reset_token || result.token || '')
                  setView('reset-password')
                  setNotice(result.message || 'Verification successful. Choose a new password.')
                })
              }}
            >
              <div className="input-group">
                <input
                  className="pill-input otp-code-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder={t('Enter 6-digit code')}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn-primary-sign-in"
                disabled={busy}
              >
                <span>{busy ? t('Verifying...') : t('Verify Code')}</span>
                <ArrowRightIcon />
              </button>

              <button
                type="button"
                className="btn-back-link"
                onClick={() => {
                  setView('request-otp')
                  setOtp('')
                  setNotice('')
                  setError('')
                }}
              >
                {t('Resend code or use different email')}
              </button>
            </form>
          )}

          {/* VIEW: Reset Password */}
          {view === 'reset-password' && (
            <form
              className="login-form-body"
              onSubmit={(e) => {
                e.preventDefault()
                if (newPassword !== confirmPassword) {
                  setError(t('authentication:errors.passwordMismatch'))
                  return
                }
                runRequest(async () => {
                  const result = await authRequest('reset-password', {
                    body: {
                      identifier: identifier.trim(),
                      ...(resetToken ? { resetToken } : { otp }),
                      newPassword,
                      confirmPassword,
                    },
                  })
                  setView('complete')
                  setPassword('')
                  setNewPassword('')
                  setConfirmPassword('')
                  setNotice(result.message || 'Your password was updated successfully.')
                })
              }}
            >
              <div className="input-group">
                <span className="input-leading-icon" aria-hidden="true">
                  <LockIcon />
                </span>
                <input
                  className="pill-input"
                  type={showNewPassword ? 'text' : 'password'}
                  placeholder={t('New password (min 8 chars)')}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="input-trailing-action"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                >
                  <EyeIcon visible={showNewPassword} />
                </button>
              </div>

              <div className="input-group">
                <span className="input-leading-icon" aria-hidden="true">
                  <LockIcon />
                </span>
                <input
                  className="pill-input"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder={t('Confirm new password')}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="input-trailing-action"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                >
                  <EyeIcon visible={showConfirmPassword} />
                </button>
              </div>

              <button
                type="submit"
                className="btn-primary-sign-in"
                disabled={busy}
              >
                <span>{busy ? t('Updating...') : t('Update Password')}</span>
                <ArrowRightIcon />
              </button>
            </form>
          )}

          {/* VIEW: Complete */}
          {view === 'complete' && (
            <div className="login-form-body">
              <button
                type="button"
                className="btn-primary-sign-in"
                onClick={backToLogin}
              >
                <span>{t('Back to Sign In')}</span>
                <ArrowRightIcon />
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
