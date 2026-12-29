import React, { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import {
  formatMobileDisplay,
  formatUserDateTime,
  getFriendlyStatusError,
  getUserStatusBadgeClass,
  isPrimaryAdminUser,
  resolveUserCompanyDisplay,
  validateUserForm,
} from '../superAdminUserUtils.js'

export default function UserDetailModal({
  user,
  companies = [],
  roles = [],
  mode = 'view',
  onClose,
  onSave,
}) {
  const isLive = hasSuperAdminToken()
  const [detailUser, setDetailUser] = useState(user)
  const [loadingDetail, setLoadingDetail] = useState(Boolean(isLive && mode === 'view' && user?.id))
  const [detailError, setDetailError] = useState('')

  const [form, setForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    mobile: user?.mobile || '',
    altContact: user?.altContact || '',
    role: user?.role || '',
  })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false)

  const isDirty = useMemo(() => {
    if (mode !== 'edit' || !user) return false
    return (
      form.name.trim() !== String(user.name || '').trim() ||
      form.email.trim() !== String(user.email || '').trim() ||
      form.mobile.trim() !== String(user.mobile || '').trim() ||
      form.altContact.trim() !== String(user.altContact || '').trim() ||
      form.role !== String(user.role || '')
    )
  }, [mode, user, form])

  useEffect(() => {
    if (!isLive || mode !== 'view' || !user?.id) return undefined
    let active = true
    ;(async () => {
      setLoadingDetail(true)
      setDetailError('')
      try {
        const fresh = await superAdminService.getUser(user.id)
        if (active && fresh) setDetailUser(fresh)
      } catch (err) {
        if (active) setDetailError(getFriendlyStatusError(err, 'Could not refresh latest user details.'))
      } finally {
        if (active) setLoadingDetail(false)
      }
    })()
    return () => {
      active = false
    }
  }, [isLive, mode, user?.id])

  const attemptClose = () => {
    if (submitting) return
    if (isDirty && !showUnsavedPrompt) {
      setShowUnsavedPrompt(true)
      return
    }
    onClose?.()
  }

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        if (showUnsavedPrompt) {
          setShowUnsavedPrompt(false)
        } else {
          attemptClose()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (!user) return null

  const activeUser = detailUser || user
  const companyInfo = resolveUserCompanyDisplay(activeUser, companies)
  const roleMeta = roles.find(
    (r) => r.name.toLowerCase() === String(activeUser.role || '').trim().toLowerCase()
  )
  const primaryAdmin = isPrimaryAdminUser(activeUser)

  const clearFieldError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting || mode !== 'edit') return
    setSubmitError('')

    const nextErrors = validateUserForm(form, { mode: 'edit' })
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmitting(true)
    try {
      await onSave?.(user.id, {
        name: form.name.trim(),
        email: form.email.trim(),
        mobile: form.mobile.trim(),
        altContact: form.altContact.trim(),
        role: form.role,
        ...(user.companyId ? { companyId: Number(user.companyId) } : {}),
      })
    } catch (err) {
      setSubmitError(getFriendlyStatusError(err, 'Could not update user.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="sa-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) attemptClose()
      }}
    >
      <form
        className="sa-modal sa-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-user-detail-title"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="sa-modal-header">
          <h3 id="sa-user-detail-title">
            {mode === 'edit' ? `Edit User — ${user.name}` : `User Details — ${activeUser.name}`}
          </h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={attemptClose}
            disabled={submitting}
            aria-label="Close user dialog"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          {showUnsavedPrompt && (
            <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
              <span>You have unsaved changes. Discard them and close?</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setShowUnsavedPrompt(false)}
                >
                  Keep Editing
                </button>
                <button type="button" className="sa-btn-danger sa-btn-sm" onClick={() => onClose?.()}>
                  Discard
                </button>
              </div>
            </div>
          )}

          {mode === 'view' ? (
            <>
              {loadingDetail && (
                <div className="sa-notice-inline" style={{ marginBottom: 12 }}>
                  Refreshing latest user details from server...
                </div>
              )}
              {detailError && (
                <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
                  <span>{detailError} Showing cached row data.</span>
                </div>
              )}
              <div className="sa-detail-grid">
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Full Name</span>
                  <span className="sa-detail-value">
                    {activeUser.name || '—'}
                    {primaryAdmin && <span className="sa-primary-tag">Primary Admin</span>}
                  </span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">User Code / ID</span>
                  <span className="sa-detail-value">{activeUser.userCode || `#${activeUser.id}`}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Account Type</span>
                  <span className="sa-detail-value">
                    {companyInfo.isIndividual ? 'Individual' : activeUser.accountType || 'Company'}
                  </span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Company Name</span>
                  <span className="sa-detail-value">{companyInfo.label}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Company Code</span>
                  <span className="sa-detail-value">{companyInfo.code || '—'}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Email Address</span>
                  <span className="sa-detail-value">{activeUser.email || '—'}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Mobile Number</span>
                  <span className="sa-detail-value">{formatMobileDisplay(activeUser.mobile)}</span>
                </div>
                {activeUser.altContact && (
                  <div className="sa-detail-item">
                    <span className="sa-detail-label">Alternative Contact</span>
                    <span className="sa-detail-value">{formatMobileDisplay(activeUser.altContact)}</span>
                  </div>
                )}
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Assigned Role</span>
                  <span className="sa-detail-value">
                    <span className="sa-status sa-status-info">{activeUser.role || '—'}</span>
                  </span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Account Status</span>
                  <span className="sa-detail-value">
                    <span className={`sa-status ${getUserStatusBadgeClass(activeUser.status)}`}>
                      {activeUser.status || '—'}
                    </span>
                  </span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Primary Admin Status</span>
                  <span className="sa-detail-value">{primaryAdmin ? 'Yes (Primary Admin)' : 'No'}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Last Login</span>
                  <span className="sa-detail-value">{formatUserDateTime(activeUser.lastLogin, 'Never')}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Created Date</span>
                  <span className="sa-detail-value">{formatUserDateTime(activeUser.createdAt, 'Not recorded')}</span>
                </div>
                {roleMeta?.description && (
                  <div className="sa-detail-item full">
                    <span className="sa-detail-label">Role Description</span>
                    <span className="sa-detail-value">{roleMeta.description}</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {!isLive && (
                <div className="sa-notice-inline" style={{ marginBottom: 12 }}>
                  Preview only — edits update the sample list on screen and do not change live user accounts.
                </div>
              )}
              {submitError && (
                <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
                  <span>{submitError}</span>
                </div>
              )}
              <div className="sa-form-grid">
                <div className="sa-field">
                  <label htmlFor="eu-name">Full Name *</label>
                  <input
                    id="eu-name"
                    type="text"
                    value={form.name}
                    disabled={submitting}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, name: e.target.value }))
                      clearFieldError('name')
                    }}
                    maxLength={100}
                  />
                  {errors.name && <span className="sa-field-error">{errors.name}</span>}
                </div>
                <div className="sa-field">
                  <label htmlFor="eu-company">Company (Read-only)</label>
                  <input
                    id="eu-company"
                    type="text"
                    value={`${companyInfo.label}${companyInfo.code ? ` (${companyInfo.code})` : ''}`}
                    readOnly
                    disabled
                    title="Company reassignment is not supported on Edit User."
                  />
                </div>
                <div className="sa-field">
                  <label htmlFor="eu-email">Email Address *</label>
                  <input
                    id="eu-email"
                    type="email"
                    value={form.email}
                    disabled={submitting}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, email: e.target.value }))
                      clearFieldError('email')
                    }}
                    maxLength={150}
                  />
                  {errors.email && <span className="sa-field-error">{errors.email}</span>}
                </div>
                <div className="sa-field">
                  <label htmlFor="eu-mobile">Mobile Number *</label>
                  <input
                    id="eu-mobile"
                    type="tel"
                    value={form.mobile}
                    disabled={submitting}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, mobile: e.target.value }))
                      clearFieldError('mobile')
                    }}
                    maxLength={20}
                  />
                  {errors.mobile && <span className="sa-field-error">{errors.mobile}</span>}
                </div>
                <div className="sa-field">
                  <label htmlFor="eu-alt">Alternative Contact</label>
                  <input
                    id="eu-alt"
                    type="tel"
                    value={form.altContact}
                    disabled={submitting}
                    onChange={(e) => setForm((p) => ({ ...p, altContact: e.target.value }))}
                    placeholder="Optional backup number"
                    maxLength={20}
                  />
                </div>
                <div className="sa-field">
                  <label htmlFor="eu-role">Role *</label>
                  <select
                    id="eu-role"
                    value={form.role}
                    disabled={submitting || roles.length === 0}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, role: e.target.value }))
                      clearFieldError('role')
                    }}
                  >
                    <option value="">Select role</option>
                    {roles.map((r) => (
                      <option key={r.name} value={r.name}>{r.name}</option>
                    ))}
                  </select>
                  {errors.role && <span className="sa-field-error">{errors.role}</span>}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="sa-modal-footer">
          <button type="button" className="sa-btn-secondary" onClick={attemptClose} disabled={submitting}>
            {mode === 'edit' ? 'Cancel' : 'Close'}
          </button>
          {mode === 'edit' && (
            <button type="submit" className="sa-btn-accent" disabled={submitting}>
              {submitting ? 'Saving...' : isLive ? 'Save Changes' : 'Save Changes (Preview)'}
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
