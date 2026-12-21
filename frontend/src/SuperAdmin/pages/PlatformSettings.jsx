import React, { useEffect, useState } from 'react'
import { Save, X } from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'

const DEFAULTS = {
  otpChannel: 'sms-email',
  otpExpiryMinutes: 15,
  sessionTimeoutHours: 8,
  defaultLanguage: 'en',
  allowSelfRegistration: true,
  requireCompanyApproval: true,
  maintenanceMode: false,
}

export default function PlatformSettings() {
  const isLive = hasSuperAdminToken()
  const [form, setForm] = useState(DEFAULTS)
  const [loading, setLoading] = useState(isLive)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!isLive) return
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const res = await superAdminService.getSettings()
        if (active && res) setForm({ ...DEFAULTS, ...res })
      } catch (err) {
        if (active) setMessage(err?.friendlyMessage || err?.message || 'Could not load settings.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [isLive])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!isLive) return
    setSaving(true)
    setMessage('')
    try {
      const updated = await superAdminService.updateSettings({
        otpChannel: form.otpChannel,
        otpExpiryMinutes: Number(form.otpExpiryMinutes) || 15,
        sessionTimeoutHours: Number(form.sessionTimeoutHours) || 8,
        defaultLanguage: form.defaultLanguage,
        allowSelfRegistration: Boolean(form.allowSelfRegistration),
        requireCompanyApproval: Boolean(form.requireCompanyApproval),
        maintenanceMode: Boolean(form.maintenanceMode),
      })
      setForm({ ...DEFAULTS, ...updated })
      setMessage('Platform settings saved successfully.')
    } catch (err) {
      setMessage(err?.friendlyMessage || err?.message || 'Could not save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Settings
            {!isLive && <DemoDataBadge label="Preview Only" />}
          </h1>
          <p className="sa-page-desc">
            Default preferences for sign-in, password reset codes, and language across AGRIMAN.
          </p>
        </div>
      </div>

      {!isLive && (
        <div className="sa-notice-inline">
          These settings are read-only in preview mode and will be editable once signed in with a live Super Admin account.
        </div>
      )}
      {message && (
        <div className="sa-feedback-banner" role="status">
          <span>{message}</span>
          <button type="button" className="sa-feedback-close" onClick={() => setMessage('')} aria-label="Dismiss message">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
      {loading && <div className="sa-notice-inline">Loading platform settings...</div>}

      <form className="sa-card" onSubmit={handleSubmit}>
        <div className="sa-card-header">
          <h2 className="sa-card-title">General &amp; Sign-In Defaults</h2>
          {isLive && (
            <button type="submit" className="sa-btn-accent" disabled={saving}>
              <Save size={14} aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          )}
        </div>
        <div className="sa-card-body">
          <div className="sa-form-grid">
            <div className="sa-field">
              <label htmlFor="ps-otp-channel">Password Reset Code Delivery</label>
              <select
                id="ps-otp-channel"
                disabled={!isLive}
                value={form.otpChannel}
                onChange={(e) => setForm((p) => ({ ...p, otpChannel: e.target.value }))}
              >
                <option value="sms-email">Mobile SMS OTP + Email</option>
                <option value="email">Email Only</option>
                <option value="sms">Mobile SMS Only</option>
              </select>
            </div>
            <div className="sa-field">
              <label htmlFor="ps-otp-expiry">Code Valid Time (Minutes)</label>
              <input
                id="ps-otp-expiry"
                type="number"
                min={1}
                max={120}
                value={form.otpExpiryMinutes}
                onChange={(e) => setForm((p) => ({ ...p, otpExpiryMinutes: e.target.value }))}
                disabled={!isLive}
              />
            </div>
            <div className="sa-field">
              <label htmlFor="ps-session">Auto Sign-Out After (Hours)</label>
              <input
                id="ps-session"
                type="number"
                min={1}
                max={720}
                value={form.sessionTimeoutHours}
                onChange={(e) => setForm((p) => ({ ...p, sessionTimeoutHours: e.target.value }))}
                disabled={!isLive}
              />
            </div>
            <div className="sa-field">
              <label htmlFor="ps-language">Default Language</label>
              <select
                id="ps-language"
                disabled={!isLive}
                value={form.defaultLanguage}
                onChange={(e) => setForm((p) => ({ ...p, defaultLanguage: e.target.value }))}
              >
                <option value="en">English</option>
                <option value="te">Telugu</option>
                <option value="hi">Hindi</option>
              </select>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
