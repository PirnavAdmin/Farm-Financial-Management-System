import React, { useEffect, useState } from 'react'
import { Building2, User, UserPlus, X } from 'lucide-react'
import { ROLE_DESCRIPTIONS, USER_ROLES } from '../data/superAdminDemoData.js'
import { hasSuperAdminToken } from '../../services/superAdminService.js'

export default function AddUserModal({ companies = [], onClose, onConfirm }) {
  const isLive = hasSuperAdminToken()
  const [accountType, setAccountType] = useState('company') // 'individual' | 'company'
  const [form, setForm] = useState({
    name: '',
    email: '',
    mobile: '',
    altContact: '',
    role: 'Farm Manager',
    companyId: companies[0]?.id ? String(companies[0].id) : '',
    status: 'Active',
  })
  const [errors, setErrors] = useState({})

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleAccountTypeChange = (nextType) => {
    if (nextType === accountType) return
    setAccountType(nextType)
    setErrors((prev) => {
      if (!prev.companyId) return prev
      const next = { ...prev }
      delete next.companyId
      return next
    })
  }

  const validate = () => {
    const next = {}
    if (!form.name.trim()) next.name = 'Full name is required.'
    if (!form.email.trim()) next.email = 'Email address is required.'
    if (!form.mobile.trim()) next.mobile = 'Mobile number is required.'
    if (!form.role) next.role = 'Role is required.'
    if (accountType === 'company' && !form.companyId) {
      next.companyId = 'Please select a company.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!validate()) return

    if (accountType === 'individual') {
      onConfirm({
        accountType: 'individual',
        name: form.name.trim(),
        email: form.email.trim(),
        mobile: form.mobile.trim(),
        altContact: form.altContact.trim(),
        role: form.role,
        status: form.status,
      })
    } else {
      onConfirm({
        accountType: 'company',
        name: form.name.trim(),
        email: form.email.trim(),
        mobile: form.mobile.trim(),
        role: form.role,
        companyId: Number(form.companyId),
        status: form.status,
      })
    }
  }

  return (
    <div className="sa-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <form className="sa-modal sa-modal-wide" role="dialog" aria-modal="true" aria-labelledby="sa-add-user-title" onSubmit={handleSubmit}>
        <div className="sa-modal-header sa-wizard-header">
          <h3 id="sa-add-user-title">Add User</h3>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          {!isLive && (
            <div className="sa-notice-inline" style={{ marginBottom: 12 }}>
              Preview Mode: Creates a sample user entry in this screen only. Password setup and real account creation require backend integration. Frontend-only role labels are not enforced security permissions.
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
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Enter full name"
              />
              {errors.name && <span className="sa-field-error">{errors.name}</span>}
            </div>

            <div className="sa-field-compact">
              <label htmlFor="au-email">Email Address *</label>
              <input
                id="au-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="user@example.com"
              />
              {errors.email && <span className="sa-field-error">{errors.email}</span>}
            </div>

            <div className="sa-field-compact">
              <label htmlFor="au-mobile">Mobile Number *</label>
              <input
                id="au-mobile"
                type="tel"
                value={form.mobile}
                onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
                placeholder="+91 90000 00000"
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
                  onChange={(e) => setForm((p) => ({ ...p, altContact: e.target.value }))}
                  placeholder="Optional backup number"
                />
              </div>
            ) : (
              <div className="sa-field-compact">
                <label htmlFor="au-company">Company *</label>
                <select
                  id="au-company"
                  value={form.companyId}
                  onChange={(e) => setForm((p) => ({ ...p, companyId: e.target.value }))}
                >
                  <option value="">Select a company</option>
                  {companies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.status})
                    </option>
                  ))}
                </select>
                {errors.companyId && <span className="sa-field-error">{errors.companyId}</span>}
              </div>
            )}

            <div className="sa-field-compact">
              <label htmlFor="au-role">Role *</label>
              <select
                id="au-role"
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              {errors.role && <span className="sa-field-error">{errors.role}</span>}
            </div>

            <div className="sa-field-compact">
              <label htmlFor="au-status">Initial Status</label>
              <select
                id="au-status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div className="sa-field-compact sa-field-span-3">
              <div className="sa-notice-inline" style={{ marginBottom: 0 }}>
                <strong>{form.role}</strong>
                {form.role === 'Farm Owner' && <span className="sa-primary-tag">Primary Admin</span>}
                {' — '}
                {ROLE_DESCRIPTIONS[form.role] || 'Standard account access.'}
                {form.role === 'Farm Owner' && ' (Separate from Landowner and Farmer.)'}
              </div>
            </div>
          </div>
        </div>

        <div className="sa-modal-footer sa-wizard-footer">
          <button type="button" className="sa-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="sa-btn-accent">
            <UserPlus size={14} aria-hidden="true" />
            <span>{isLive ? 'Add User' : 'Add User (Preview)'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
