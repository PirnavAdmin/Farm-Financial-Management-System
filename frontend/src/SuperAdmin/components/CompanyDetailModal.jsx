import React, { useEffect, useRef, useState } from 'react'
import { Blocks, Users, X } from 'lucide-react'
import { hasSuperAdminToken } from '../../services/superAdminService.js'
import {
  COMPANY_VALIDATION_MESSAGES,
  formatCompanyDate,
  formatRegistrationType,
  isValidCompanyName,
  isValidEmail,
  isValidMobile,
  sanitizeCompanyNameInput,
  sanitizeEmailInput,
  sanitizeMobileInput,
} from '../superAdminCompanyUtils.js'

export default function CompanyDetailModal({
  company,
  mode = 'view',
  userCount = 0,
  submitting = false,
  submitError = '',
  onClearSubmitError,
  onManageUsers,
  onManageModules,
  onClose,
  onSave,
}) {
  const isLive = hasSuperAdminToken()
  const registrationTypeLabel = formatRegistrationType(company.type)
  const isOrg = registrationTypeLabel === 'Company'
  const submittingRef = useRef(false)

  const [form, setForm] = useState({
    name: company.name || '',
    registrationNumber: company.registrationNumber || '',
    ownerName: company.ownerName || '',
    email: company.email || '',
    phone: company.phone || '',
    altContact: company.altContact || '',
    address: company.address || '',
  })
  const [errors, setErrors] = useState({})
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const validationTimersRef = useRef({})

  useEffect(() => {
    const timers = validationTimersRef.current
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t))
    }
  }, [])

  const clearTimer = (field) => {
    if (validationTimersRef.current[field]) {
      window.clearTimeout(validationTimersRef.current[field])
      delete validationTimersRef.current[field]
    }
  }

  const scheduleValidation = (field, rawValue, delayMs = 500) => {
    clearTimer(field)
    if (!String(rawValue ?? '').trim()) return
    validationTimersRef.current[field] = window.setTimeout(() => {
      const msg = validateField(field, rawValue)
      setErrors((prev) => {
        if (!msg) {
          if (!prev[field]) return prev
          const next = { ...prev }
          delete next[field]
          return next
        }
        return { ...prev, [field]: msg }
      })
    }, delayMs)
  }

  const isDirty =
    mode === 'edit' &&
    (form.name !== (company.name || '') ||
      form.registrationNumber !== (company.registrationNumber || '') ||
      form.ownerName !== (company.ownerName || '') ||
      form.email !== (company.email || '') ||
      form.phone !== (company.phone || '') ||
      form.altContact !== (company.altContact || '') ||
      form.address !== (company.address || ''))

  const requestClose = () => {
    if (submitting) return
    if (isDirty) {
      setConfirmDiscard(true)
      return
    }
    onClose?.()
  }

  const validateField = (field, rawValue) => {
    const value = String(rawValue ?? '').trim()
    if (field === 'name') {
      if (!isValidCompanyName(value)) {
        return isOrg ? COMPANY_VALIDATION_MESSAGES.companyName : 'Please enter a valid farm owner name.'
      }
      return ''
    }
    if (field === 'ownerName') {
      if (!isValidCompanyName(value)) return 'Please enter a valid primary farm owner name.'
      return ''
    }
    if (field === 'email') {
      if (!isValidEmail(value)) return COMPANY_VALIDATION_MESSAGES.email
      return ''
    }
    if (field === 'phone') {
      if (!isValidMobile(value)) return COMPANY_VALIDATION_MESSAGES.mobile
      return ''
    }
    if (field === 'altContact') {
      if (value && !isValidMobile(value)) return COMPANY_VALIDATION_MESSAGES.mobile
      return ''
    }
    if (field === 'address') {
      if (!value) return 'Address is required.'
      return ''
    }
    return ''
  }

  const FIELD_ID_MAP = {
    name: 'ec-name',
    ownerName: 'ec-owner',
    phone: 'ec-phone',
    altContact: 'ec-alt',
    email: 'ec-email',
    address: 'ec-address',
  }

  const handleFieldChange = (field, rawValue) => {
    let nextValue = rawValue
    let forceInvalidMsg = ''

    if (field === 'name' || field === 'ownerName') {
      nextValue = sanitizeCompanyNameInput(rawValue)
    } else if (field === 'email') {
      nextValue = sanitizeEmailInput(rawValue)
    } else if (field === 'phone' || field === 'altContact') {
      const res = sanitizeMobileInput(rawValue, form[field])
      if (res.blocked) return
      nextValue = res.value
      if (res.invalidPaste) {
        forceInvalidMsg = COMPANY_VALIDATION_MESSAGES.mobile
      }
    }

    setForm((p) => ({ ...p, [field]: nextValue }))
    clearTimer(field)

    if (forceInvalidMsg) {
      setErrors((prev) => ({ ...prev, [field]: forceInvalidMsg }))
      return
    }

    const msg = validateField(field, nextValue)
    // Clear error immediately as soon as the field becomes valid
    if (!msg) {
      if (errors[field]) {
        setErrors((prev) => {
          const next = { ...prev }
          delete next[field]
          return next
        })
      }
      return
    }

    // If field already has an error, keep it updated live; otherwise show after 500ms pause for email/mobile
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: msg }))
    } else if (field === 'email' || field === 'phone' || field === 'altContact') {
      scheduleValidation(field, nextValue, 500)
    }
  }

  const handleFieldBlur = (field) => {
    clearTimer(field)
    const msg = validateField(field, form[field])
    setErrors((prev) => {
      if (!msg) {
        if (!prev[field]) return prev
        const next = { ...prev }
        delete next[field]
        return next
      }
      return { ...prev, [field]: msg }
    })
  }

  const validate = () => {
    const fields = ['name', 'ownerName', 'phone', 'altContact', 'email', 'address']
    const next = {}
    for (const field of fields) {
      const msg = validateField(field, form[field])
      if (msg) next[field] = msg
    }
    setErrors(next)
    const firstKey = fields.find((f) => Boolean(next[f]))
    if (firstKey && FIELD_ID_MAP[firstKey]) {
      const el = document.getElementById(FIELD_ID_MAP[firstKey])
      if (el && typeof el.focus === 'function') el.focus()
    }
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting || submittingRef.current) return
    onClearSubmitError?.()
    if (!validate()) return

    submittingRef.current = true
    try {
      await onSave?.(company.id, {
        name: form.name.trim(),
        type: company.type || (isOrg ? 'Organization' : 'Individual'),
        registrationNumber: form.registrationNumber.trim() || null,
        ownerName: form.ownerName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        altContact: form.altContact.trim() || null,
        address: form.address.trim(),
      })
    } finally {
      submittingRef.current = false
    }
  }

  const displayUsersCount =
    typeof company.userCount === 'number' ? company.userCount : userCount
  const displayModulesCount =
    typeof company.enabledModuleCount === 'number' ? company.enabledModuleCount : '—'

  return (
    <div
      className="sa-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) requestClose()
      }}
    >
      <form className="sa-modal sa-modal-wide" role="dialog" aria-modal="true" noValidate onSubmit={handleSubmit}>
        <div className="sa-modal-header">
          <h3>
            {mode === 'edit'
              ? `Edit Company — ${company.code}`
              : `Company Details — ${company.code}`}
          </h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={requestClose}
            disabled={submitting}
            aria-label="Close"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          {mode === 'view' ? (
            <>
              <div className="sa-detail-grid" style={{ marginBottom: 16 }}>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Company / Account ID</span>
                  <span className="sa-detail-value"><strong>{company.code}</strong></span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Current Status</span>
                  <span className="sa-detail-value">
                    <span
                      className={`sa-status ${
                        company.status === 'Active'
                          ? 'sa-status-success'
                          : company.status === 'Suspended'
                            ? 'sa-status-danger'
                            : 'sa-status-warning'
                      }`}
                    >
                      {company.status}
                    </span>
                  </span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Company / Individual Name</span>
                  <span className="sa-detail-value">{company.name}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Type</span>
                  <span className="sa-detail-value">{registrationTypeLabel}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Number</span>
                  <span className="sa-detail-value">{company.registrationNumber || '—'}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Primary Farm Owner</span>
                  <span className="sa-detail-value">{company.ownerName}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Email Address</span>
                  <span className="sa-detail-value">{company.email}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Contact Number</span>
                  <span className="sa-detail-value">
                    {company.phone}
                    {company.altContact ? ` / Alt: ${company.altContact}` : ''}
                  </span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Date</span>
                  <span className="sa-detail-value">{formatCompanyDate(company.registrationDate)}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Assigned Users / Enabled Modules</span>
                  <span className="sa-detail-value">
                    {displayUsersCount} {displayUsersCount === 1 ? 'user' : 'users'} • {displayModulesCount} modules
                  </span>
                </div>
                <div className="sa-detail-item full">
                  <span className="sa-detail-label">Address</span>
                  <span className="sa-detail-value">{company.address}</span>
                </div>
                {company.statusReason && (
                  <div className="sa-detail-item full">
                    <span className="sa-detail-label">Status Note</span>
                    <span className="sa-detail-value">{company.statusReason}</span>
                  </div>
                )}
              </div>

              {(onManageUsers || onManageModules) && (
                <div className="sa-mod-detail-links">
                  {onManageUsers && (
                    <button
                      type="button"
                      className="sa-btn-secondary"
                      onClick={() => {
                        onClose?.()
                        onManageUsers(company)
                      }}
                    >
                      <Users size={14} aria-hidden="true" />
                      <span>Manage Users</span>
                    </button>
                  )}
                  {onManageModules && (
                    <button
                      type="button"
                      className="sa-btn-secondary"
                      onClick={() => {
                        onClose?.()
                        onManageModules(company)
                      }}
                    >
                      <Blocks size={14} aria-hidden="true" />
                      <span>Manage Modules</span>
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="sa-detail-grid" style={{ marginBottom: 14 }}>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Company / Account ID (Immutable)</span>
                  <span className="sa-detail-value"><strong>{company.code}</strong></span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Type (Immutable)</span>
                  <span className="sa-detail-value">{registrationTypeLabel}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Registration Date (Immutable)</span>
                  <span className="sa-detail-value">{formatCompanyDate(company.registrationDate)}</span>
                </div>
                <div className="sa-detail-item">
                  <span className="sa-detail-label">Current Status</span>
                  <span className="sa-detail-value">{company.status}</span>
                </div>
              </div>

              <div className="sa-form-grid">
                <div className="sa-field">
                  <label htmlFor="ec-name">
                    {isOrg ? 'Company Name *' : 'Farm Owner / Account Name *'}
                  </label>
                  <input
                    id="ec-name"
                    type="text"
                    value={form.name}
                    className={errors.name ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.name)}
                    onChange={(e) => handleFieldChange('name', e.target.value)}
                    onBlur={() => handleFieldBlur('name')}
                  />
                  {errors.name && <span className="sa-field-error" role="alert">{errors.name}</span>}
                </div>

                {isOrg && (
                  <div className="sa-field">
                    <label htmlFor="ec-regno">Registration Number / CIN</label>
                    <input
                      id="ec-regno"
                      type="text"
                      value={form.registrationNumber}
                      onChange={(e) => setForm((p) => ({ ...p, registrationNumber: e.target.value }))}
                      placeholder="Optional CIN / Registration No"
                    />
                  </div>
                )}

                <div className="sa-field">
                  <label htmlFor="ec-owner">Primary Farm Owner *</label>
                  <input
                    id="ec-owner"
                    type="text"
                    value={form.ownerName}
                    className={errors.ownerName ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.ownerName)}
                    onChange={(e) => handleFieldChange('ownerName', e.target.value)}
                    onBlur={() => handleFieldBlur('ownerName')}
                  />
                  {errors.ownerName && <span className="sa-field-error" role="alert">{errors.ownerName}</span>}
                </div>

                <div className="sa-field">
                  <label htmlFor="ec-phone">Contact Number *</label>
                  <input
                    id="ec-phone"
                    type="tel"
                    value={form.phone}
                    className={errors.phone ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.phone)}
                    onChange={(e) => handleFieldChange('phone', e.target.value)}
                    onBlur={() => handleFieldBlur('phone')}
                    placeholder="+91 98765 43210"
                  />
                  {errors.phone && <span className="sa-field-error" role="alert">{errors.phone}</span>}
                </div>

                <div className="sa-field">
                  <label htmlFor="ec-alt">Alternative Contact</label>
                  <input
                    id="ec-alt"
                    type="tel"
                    value={form.altContact}
                    className={errors.altContact ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.altContact)}
                    onChange={(e) => handleFieldChange('altContact', e.target.value)}
                    onBlur={() => handleFieldBlur('altContact')}
                    placeholder="Optional backup phone"
                  />
                  {errors.altContact && <span className="sa-field-error" role="alert">{errors.altContact}</span>}
                </div>

                <div className="sa-field">
                  <label htmlFor="ec-email">Email Address *</label>
                  <input
                    id="ec-email"
                    type="email"
                    value={form.email}
                    className={errors.email ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.email)}
                    onChange={(e) => handleFieldChange('email', e.target.value)}
                    onBlur={() => handleFieldBlur('email')}
                    placeholder="company@example.com"
                  />
                  {errors.email && <span className="sa-field-error" role="alert">{errors.email}</span>}
                </div>

                <div className="sa-field sa-field-full">
                  <label htmlFor="ec-address">Address *</label>
                  <input
                    id="ec-address"
                    type="text"
                    value={form.address}
                    className={errors.address ? 'sa-input-invalid' : ''}
                    aria-invalid={Boolean(errors.address)}
                    onChange={(e) => handleFieldChange('address', e.target.value)}
                    onBlur={() => handleFieldBlur('address')}
                  />
                  {errors.address && <span className="sa-field-error" role="alert">{errors.address}</span>}
                </div>
              </div>

              {submitError && (
                <div className="sa-feedback-banner error" role="alert" style={{ marginTop: 14, marginBottom: 0 }}>
                  <span>{submitError}</span>
                </div>
              )}
            </>
          )}
        </div>

        <div className="sa-modal-footer">
          {confirmDiscard ? (
            <div className="sa-cmp-discard-bar" role="alert">
              <span>You have unsaved changes. Discard them?</span>
              <div className="sa-cmp-discard-actions">
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setConfirmDiscard(false)}
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  className="sa-btn-danger sa-btn-sm"
                  onClick={() => onClose?.()}
                >
                  Discard Changes
                </button>
              </div>
            </div>
          ) : (
            <>
              <button type="button" className="sa-btn-secondary" onClick={requestClose} disabled={submitting}>
                {mode === 'edit' ? 'Cancel' : 'Close'}
              </button>
              {mode === 'edit' && (
                <button type="submit" className="sa-btn-accent" disabled={submitting || !isLive}>
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              )}
            </>
          )}
        </div>
      </form>
    </div>
  )
}
