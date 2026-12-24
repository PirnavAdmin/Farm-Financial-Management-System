import React, { useState } from 'react'
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { authRequest } from '../auth.js'
import './superAdmin.css'

const ALLOWED_ADMIN_ROLES = ['superadmin', 'super admin', 'administrator', 'admin']

function normalizeRoleEntries(candidate) {
  if (!candidate) return []
  if (Array.isArray(candidate)) {
    return candidate
      .map((item) => {
        if (!item) return ''
        if (typeof item === 'string') return item.trim()
        if (typeof item === 'object') return String(item.name || item.role || item.roleName || '').trim()
        return String(item).trim()
      })
      .filter(Boolean)
  }
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.split(',').map((s) => s.trim()).filter(Boolean)
  }
  return []
}

function decodeJwtRoleClaims(token) {
  try {
    const parts = String(token || '').split('.')
    if (parts.length < 2) return []
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const claims = JSON.parse(atob(padded))
    const collected = []
    Object.entries(claims || {}).forEach(([k, v]) => {
      const lower = k.toLowerCase()
      if (lower === 'role' || lower === 'roles' || lower.endsWith('/role') || lower.endsWith('/roles')) {
        collected.push(...normalizeRoleEntries(v))
      }
    })
    return collected
  } catch {
    return []
  }
}

function extractUserRoles(user, token) {
  const fromUser = user
    ? [
        ...normalizeRoleEntries(user.roles),
        ...normalizeRoleEntries(user.userRoles),
        ...normalizeRoleEntries(user.roleNames),
        ...normalizeRoleEntries(user.role),
        ...normalizeRoleEntries(user.roleName),
        ...normalizeRoleEntries(user.primaryRole),
      ]
    : []
  if (fromUser.length > 0) return fromUser
  return decodeJwtRoleClaims(token)
}

export default function SuperAdminLogin({ onLogin, onDirectAccess, onBackToHome, sessionNotice = '' }) {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    const cleanId = identifier.trim()
    if (!cleanId) {
      setError('Please enter your email address or mobile number.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const result = await authRequest('login', {
        body: {
          identifier: cleanId,
          password,
          rememberMe: false,
        },
      })

      const rawToken =
        result.accessToken ||
        result.access_token ||
        result.token ||
        result.jwtToken ||
        result.data?.accessToken ||
        result.data?.access_token ||
        result.data?.token
      const token = typeof rawToken === 'string' ? rawToken.trim() : ''
      const refreshToken =
        result.refreshToken ||
        result.refresh_token ||
        result.data?.refreshToken ||
        result.data?.refresh_token
      const user = result.user || result.data?.user || null

      if (!token) {
        setError('The server did not return a login token.')
        return
      }

      const roles = extractUserRoles(user, token)
      const isAuthorizedAdmin = roles.some((role) =>
        ALLOWED_ADMIN_ROLES.includes(role.toLowerCase())
      )
      if (!isAuthorizedAdmin) {
        setError('Access denied. This portal requires an Administrator or Super Admin account.')
        return
      }

      const normalizedUser = user || (roles.length > 0 ? { roles } : null)
      onLogin?.({ user: normalizedUser, token, refreshToken })
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please check your credentials and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="sa-login-root">
      <div className="sa-login-card">
        <div className="sa-login-brand">
          <img src="/agriman-logo.png" alt="AGRIMAN Logo" className="sa-login-logo" />
          <div className="sa-login-brand-text">
            <span className="sa-login-title">AGRIMAN</span>
            <span className="sa-login-subtitle">Admin Panel</span>
          </div>
        </div>

        <h1 className="sa-login-heading">Super Admin Sign In</h1>
        <p className="sa-login-desc">
          Sign in with your Administrator or Super Admin credentials to continue.
        </p>

        {(error || sessionNotice) && (
          <div
            className="sa-preview-alert"
            role="alert"
            style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c' }}
          >
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span>{error || sessionNotice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="sa-form-group">
            <label className="sa-form-label" htmlFor="sa-email">Email or Mobile Number</label>
            <div className="sa-input-wrap">
              <Mail size={16} className="sa-input-icon" aria-hidden="true" />
              <input
                id="sa-email"
                type="text"
                autoComplete="username"
                className="sa-input"
                placeholder="Enter email or mobile number"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                disabled={busy}
                required
              />
            </div>
          </div>

          <div className="sa-form-group">
            <label className="sa-form-label" htmlFor="sa-password">Password</label>
            <div className="sa-input-wrap">
              <Lock size={16} className="sa-input-icon" aria-hidden="true" />
              <input
                id="sa-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="sa-input"
                style={{ paddingRight: 40 }}
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: 10,
                  background: 'none',
                  border: 'none',
                  color: '#64748b',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'inline-flex',
                }}
              >
                {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <button type="submit" className="sa-btn-primary" disabled={busy}>
            <span>{busy ? 'Signing in...' : 'Sign In'}</span>
            {!busy && <ArrowRight size={16} aria-hidden="true" />}
          </button>

          {import.meta.env?.DEV && onDirectAccess && (
            <button
              type="button"
              className="sa-btn-secondary"
              style={{ width: '100%', height: 40, marginTop: 10 }}
              onClick={onDirectAccess}
              disabled={busy}
            >
              Continue directly to Admin Panel
            </button>
          )}
        </form>

        <div className="sa-login-divider" />

        <button type="button" className="sa-login-back" onClick={onBackToHome}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Back to website</span>
        </button>
      </div>
    </main>
  )
}
