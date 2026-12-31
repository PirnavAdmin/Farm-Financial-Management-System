import React, { useRef, useState } from 'react'
import { Blocks, Users, X } from 'lucide-react'
import { hasSuperAdminToken } from '../../services/superAdminService.js'
import {
  formatCompanyDate,
  formatRegistrationType,
  isValidEmail,
  isValidMobile,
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

  const validate = () => {
    const next = {}
    if (!form.name.trim()) next.name = 'Company / Account Name is required.'
    if (!form.ownerName.trim()) next.ownerName = 'Primary Farm Owner name is required.'
    if (!form.email.trim()) next.email = 'Email address is required.'
    else if (!isValidEmail(form.email)) next.email = 'Enter a valid email address.'
    if (!form.phone.trim()) next.phone = 'Contact number is required.'
    else if (!isValidMobile(form.phone)) next.phone = 'Enter a valid 10–15 digit phone number.'
    if (form.altContact.trim() && !isValidMobile(form.altContact)) {
      next.altContact = 'Enter a valid 10–15 digit alternative contact.'
    }
    if (!form.address.trim()) next.address = 'Address is required.'
    setErrors(next)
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
        if (e.target === e.currentTarget && !submitting) onClose?.()
      }}
    >
      <form className="sa-modal sa-modal-wide" role="dialog" aria-modal="true" onSubmit={handleSubmit}>
        <div className="sa-modal-header">
          <h3>
            {mode === 'edit'
              ? `Edit Company — ${company.code}`
              : `Company Details — ${company.code}`}
          </h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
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
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  />
                  {errors.name && <span className="sa-field-error">{errors.name}</span>}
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
                    onChange={(e) => setForm((p) => ({ ...p, ownerName: e.target.value }))}
                  />
                  {errors.ownerName && <span className="sa-field-error">{errors.ownerName}</span>}
                </div>

                <div className="sa-field">
                  <label htmlFor="ec-phone">Contact Number *</label>
                  <input
                    id="ec-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                  {errors.phone && <span className="sa-field-error">{errors.phone}</span>}
                </div>

                <div className="sa-field">
                  <label htmlFor="ec-alt">Alternative Contact</label>
                  <input
                    id="ec-alt"
                    type="tel"
                    value={form.altContact}
                    onChange={(e) => setForm((p) => ({ ...p, altContact: e.target.value }))}
                    placeholder="Optional backup phone"
                  />
                  {errors.altContact && <span className="sa-field-error">{errors.altContact}</span>}
                </div>

                <div className="sa-field">
                  <label htmlFor="ec-email">Email Address *</label>
                  <input
                    id="ec-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  />
                  {errors.email && <span className="sa-field-error">{errors.email}</span>}
                </div>

                <div className="sa-field sa-field-full">
                  <label htmlFor="ec-address">Address *</label>
                  <input
                    id="ec-address"
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  />
                  {errors.address && <span className="sa-field-error">{errors.address}</span>}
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
          <button type="button" className="sa-btn-secondary" onClick={onClose} disabled={submitting}>
            {mode === 'edit' ? 'Cancel' : 'Close'}
          </button>
          {mode === 'edit' && (
            <button type="submit" className="sa-btn-accent" disabled={submitting || !isLive}>
              {submitting ? 'Saving...' : 'Save Changes'}
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
