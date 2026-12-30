import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Building2, Check, ChevronDown, Eye, EyeOff, Search, User, UserPlus, X } from 'lucide-react'
import { hasSuperAdminToken } from '../../services/superAdminService.js'
import {
  getFriendlyStatusError,
  isPrimaryAdminUser,
  validateUserForm,
} from '../superAdminUserUtils.js'

export default function AddUserModal({
  companies = [],
  roles = [],
  rolesLoading = false,
  rolesError = '',
  onRetryRoles,
  onClose,
  onConfirm,
}) {
  const isLive = hasSuperAdminToken()
  const defaultRole = roles[0]?.name || ''

  const [accountType, setAccountType] = useState('company') // 'individual' | 'company'
  const [form, setForm] = useState({
    name: '',
    email: '',
    mobile: '',
    altContact: '',
    role: defaultRole,
    companyId: companies[0]?.id ? String(companies[0].id) : '',
    status: 'Active',
    password: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // Searchable company combobox
  const [companyOpen, setCompanyOpen] = useState(false)
  const [companySearch, setCompanySearch] = useState('')
  const companyPickerRef = useRef(null)
  const companySearchRef = useRef(null)

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        if (companyOpen) {
          setCompanyOpen(false)
        } else {
          onClose?.()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, submitting, companyOpen])

  useEffect(() => {
    if (!companyOpen) return undefined
    const handlePointer = (e) => {
      if (companyPickerRef.current && !companyPickerRef.current.contains(e.target)) {
        setCompanyOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointer)
    const timer = window.setTimeout(() => companySearchRef.current?.focus(), 10)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      window.clearTimeout(timer)
    }
  }, [companyOpen])

  const selectedCompany = useMemo(
    () => companies.find((c) => String(c.id) === String(form.companyId)) || null,
    [companies, form.companyId]
  )

  const filteredCompanies = useMemo(() => {
    const q = companySearch.trim().toLowerCase()
    if (!q) return companies
    return companies.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.code || '').toLowerCase().includes(q)
    )
  }, [companies, companySearch])

  const selectedRoleMeta = useMemo(
    () => roles.find((r) => r.name.toLowerCase() === String(form.role || '').toLowerCase()) || null,
    [roles, form.role]
  )

  const clearFieldError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  const handleAccountTypeChange = (nextType) => {
    if (nextType === accountType || submitting) return
    setAccountType(nextType)
    if (nextType === 'individual') {
      setForm((p) => ({ ...p, companyId: '' }))
    }
    clearFieldError('companyId')
    setCompanyOpen(false)
    setSubmitError('')
  }

  const handleSelectCompany = (comp) => {
    setForm((p) => ({ ...p, companyId: String(comp.id) }))
    clearFieldError('companyId')
    setCompanyOpen(false)
    setCompanySearch('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    setSubmitError('')

    const nextErrors = validateUserForm(form, { mode: 'add', accountType })
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const basePayload = {
      accountType,
      name: form.name.trim(),
      email: form.email.trim(),
      mobile: form.mobile.trim(),
      role: form.role,
      status: form.status,
      ...(form.password ? { password: form.password } : {}),
    }

    const payload =
      accountType === 'individual'
        ? { ...basePayload, altContact: form.altContact.trim() }
        : { ...basePayload, companyId: Number(form.companyId) }

    setSubmitting(true)
    try {
      await onConfirm?.(payload)
    } catch (err) {
      setSubmitError(getFriendlyStatusError(err, 'Could not add user.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="sa-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.()
      }}
    >
      <form
        className="sa-modal sa-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-add-user-title"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="sa-modal-header sa-wizard-header">
          <h3 id="sa-add-user-title">Add User</h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close add user dialog"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          {!isLive && (
            <div className="sa-notice-inline" style={{ marginBottom: 12 }}>
              Preview Mode: Creates a sample user entry in this screen only. No live account is created.
            </div>
          )}

          {submitError && (
            <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
              <span>{submitError}</span>
            </div>
          )}

          <div className="sa-type-section" style={{ marginBottom: 12 }}>
            <p className="sa-type-heading" style={{ marginBottom: 6 }}>Select Account Type</p>
            <div className="sa-type-cards" role="radiogroup" aria-label="Select Account Type">
              <label className={`sa-type-card${accountType === 'individual' ? ' selected' : ''}`} style={{ padding: '9px 12px' }}>
                <input
                  type="radio"
                  name="userAccountType"
                  value="individual"
                  checked={accountType === 'individual'}
                  onChange={() => handleAccountTypeChange('individual')}
                  disabled={submitting}
                />
                <div>
                  <div className="sa-type-card-title">
                    <User size={14} aria-hidden="true" />
                    <span>Individual</span>
                  </div>
                  <div className="sa-type-card-desc">
                    Personal account — no company details required.
                  </div>
                </div>
              </label>

              <label className={`sa-type-card${accountType === 'company' ? ' selected' : ''}`} style={{ padding: '9px 12px' }}>
                <input
                  type="radio"
                  name="userAccountType"
                  value="company"
                  checked={accountType === 'company'}
                  onChange={() => handleAccountTypeChange('company')}
                  disabled={submitting}
                />
                <div>
                  <div className="sa-type-card-title">
                    <Building2 size={14} aria-hidden="true" />
                    <span>Company</span>
                  </div>
                  <div className="sa-type-card-desc">
                    Assign this user to a registered company account.
                  </div>
                </div>
              </label>
            </div>
          </div>

          <div className="sa-form-grid-compact">
            <div className="sa-field-compact">
              <label htmlFor="au-name">Full Name *</label>
              <input
                id="au-name"
                type="text"
                value={form.name}
                disabled={submitting}
                onChange={(e) => {
                  setForm((p) => ({ ...p, name: e.target.value }))
                  clearFieldError('name')
                }}
                placeholder="Enter full name"
                maxLength={100}
              />
              {errors.name && <span className="sa-field-error">{errors.name}</span>}
            </div>

            <div className="sa-field-compact">
              <label htmlFor="au-email">Email Address *</label>
              <input
                id="au-email"
                type="email"
                value={form.email}
                disabled={submitting}
                onChange={(e) => {
                  setForm((p) => ({ ...p, email: e.target.value }))
                  clearFieldError('email')
                }}
                placeholder="user@example.com"
                maxLength={150}
              />
              {errors.email && <span className="sa-field-error">{errors.email}</span>}
            </div>

            <div className="sa-field-compact">
              <label htmlFor="au-mobile">Mobile Number *</label>
              <input
                id="au-mobile"
                type="tel"
                value={form.mobile}
                disabled={submitting}
                onChange={(e) => {
                  setForm((p) => ({ ...p, mobile: e.target.value }))
                  clearFieldError('mobile')
                }}
                placeholder="+91 98765 43210"
                maxLength={20}
              />
              {errors.mobile && <span className="sa-field-error">{errors.mobile}</span>}
            </div>

            {accountType === 'individual' ? (
              <div className="sa-field-compact">
                <label htmlFor="au-alt">Alternative Contact (Optional)</label>
                <input
                  id="au-alt"
                  type="tel"
                  value={form.altContact}
                  disabled={submitting}
                  onChange={(e) => setForm((p) => ({ ...p, altContact: e.target.value }))}
                  placeholder="Optional backup number"
                  maxLength={20}
                />
              </div>
            ) : (
              <div className="sa-field-compact" ref={companyPickerRef}>
                <label htmlFor="au-company-trigger">Company *</label>
                <div className="sa-mod-combobox">
                  <button
                    id="au-company-trigger"
                    type="button"
                    className={`sa-mod-combobox-trigger${companyOpen ? ' open' : ''}`}
                    aria-haspopup="listbox"
                    aria-expanded={companyOpen}
                    disabled={submitting || companies.length === 0}
                    onClick={() => setCompanyOpen((prev) => !prev)}
                  >
                    <span className="sa-mod-combobox-value">
                      <Building2 size={14} aria-hidden="true" />
                      <span>
                        {selectedCompany
                          ? `${selectedCompany.name}${selectedCompany.code ? ` (${selectedCompany.code})` : ''}`
                          : companies.length === 0
                            ? 'No companies available'
                            : 'Select a company'}
                      </span>
                    </span>
                    <ChevronDown size={14} className="sa-mod-combobox-chevron" aria-hidden="true" />
                  </button>

                  {companyOpen && (
                    <div className="sa-mod-combobox-popover">
                      <div className="sa-mod-combobox-search">
                        <Search size={13} aria-hidden="true" />
                        <input
                          ref={companySearchRef}
                          type="text"
                          className="sa-mod-combobox-search-input"
                          placeholder="Search name or code..."
                          value={companySearch}
                          onChange={(e) => setCompanySearch(e.target.value)}
                          aria-label="Search companies"
                        />
                        {companySearch && (
                          <button
                            type="button"
                            className="sa-mod-combobox-clear"
                            onClick={() => setCompanySearch('')}
                            aria-label="Clear company search"
                          >
                            <X size={12} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <div className="sa-mod-combobox-list" role="listbox" aria-label="Companies">
                        {filteredCompanies.length === 0 ? (
                          <div className="sa-mod-combobox-empty">No matching companies.</div>
                        ) : (
                          filteredCompanies.map((c) => {
                            const isSelected = String(c.id) === String(form.companyId)
                            return (
                              <button
                                key={c.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className={`sa-mod-combobox-option${isSelected ? ' selected' : ''}`}
                                onClick={() => handleSelectCompany(c)}
                              >
                                <div className="sa-mod-combobox-option-main">
                                  <span className="sa-mod-combobox-option-name">{c.name}</span>
                                  {c.code && <span className="sa-mod-code-pill">{c.code}</span>}
                                </div>
                                <div className="sa-mod-combobox-option-right">
                                  <span className={`sa-status ${c.status === 'Active' ? 'sa-status-success' : 'sa-status-warning'}`}>
                                    {c.status}
                                  </span>
                                  {isSelected && <Check size={13} className="sa-mod-combobox-check" aria-hidden="true" />}
                                </div>
                              </button>
                            )
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
                {errors.companyId && <span className="sa-field-error">{errors.companyId}</span>}
              </div>
            )}

            <div className="sa-field-compact">
              <label htmlFor="au-role">Role *</label>
              <select
                id="au-role"
                value={roles.some((r) => r.name === form.role) ? form.role : ''}
                disabled={submitting || rolesLoading || roles.length === 0}
                onChange={(e) => {
                  setForm((p) => ({ ...p, role: e.target.value }))
                  clearFieldError('role')
                }}
              >
                <option value="">
                  {rolesLoading
                    ? 'Loading roles...'
                    : roles.length === 0
                      ? 'No roles available'
                      : 'Select role'}
                </option>
                {roles.map((r) => (
                  <option key={r.id ?? r.name} value={r.name}>{r.name}</option>
                ))}
              </select>
              {errors.role && <span className="sa-field-error">{errors.role}</span>}
              {!rolesLoading && (rolesError || roles.length === 0) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                  <span className="sa-field-error">
                    {rolesError || 'Unable to load roles from the server.'}
                  </span>
                  {onRetryRoles && (
                    <button
                      type="button"
                      className="sa-mod-link-btn"
                      onClick={() => onRetryRoles()}
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="sa-field-compact">
              <label htmlFor="au-status">Initial Status</label>
              <select
                id="au-status"
                value={form.status}
                disabled={submitting}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            {isLive && (
              <>
                <div className="sa-field-compact">
                  <label htmlFor="au-password">Password (Optional)</label>
                  <div className="sa-usr-password-wrap">
                    <input
                      id="au-password"
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      disabled={submitting}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, password: e.target.value }))
                        clearFieldError('password')
                      }}
                      placeholder="Min 6 chars (auto if blank)"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="sa-usr-eye-btn"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  {errors.password && <span className="sa-field-error">{errors.password}</span>}
                </div>

                <div className="sa-field-compact">
                  <label htmlFor="au-confirm-password">Confirm Password</label>
                  <div className="sa-usr-password-wrap">
                    <input
                      id="au-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      disabled={submitting}
                      onChange={(e) => {
                        setForm((p) => ({ ...p, confirmPassword: e.target.value }))
                        clearFieldError('confirmPassword')
                      }}
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="sa-usr-eye-btn"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  {errors.confirmPassword && <span className="sa-field-error">{errors.confirmPassword}</span>}
                </div>
              </>
            )}

            {selectedRoleMeta && (
              <div className="sa-field-compact sa-field-span-3">
                <div className="sa-notice-inline" style={{ marginBottom: 0 }}>
                  <strong>{selectedRoleMeta.name}</strong>
                  {isPrimaryAdminUser({ role: selectedRoleMeta.name }) && (
                    <span className="sa-primary-tag">Primary Admin</span>
                  )}
                  {' — '}
                  {selectedRoleMeta.description || 'Role configured in Roles & Permissions.'}
                  {selectedRoleMeta.name === 'Farm Owner' && ' (Separate from Landowner and Farmer.)'}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="sa-modal-footer sa-wizard-footer">
          <button type="button" className="sa-btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="sa-btn-accent" disabled={submitting || rolesLoading || (isLive && roles.length === 0)}>
            <UserPlus size={14} aria-hidden="true" />
            <span>
              {submitting ? 'Adding User...' : isLive ? 'Add User' : 'Add User (Preview)'}
            </span>
          </button>
        </div>
      </form>
    </div>
  )
}
