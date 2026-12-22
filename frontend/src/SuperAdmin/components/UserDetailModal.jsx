import React, { useState } from 'react'
import { X } from 'lucide-react'
import { ROLE_DESCRIPTIONS, USER_ROLES } from '../data/superAdminDemoData.js'
import { hasSuperAdminToken } from '../../services/superAdminService.js'

export default function UserDetailModal({ user, companies = [], mode = 'view', onClose, onSave }) {
  const isLive = hasSuperAdminToken()
  const [form, setForm] = useState({
    name: user.name || '',
    companyId: user.companyId || '',
    email: user.email || '',
    mobile: user.mobile || '',
    role: user.role || 'Viewer',
  })

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    onSave?.(user.id, {
      name: form.name.trim(),
      companyId: Number(form.companyId) || user.companyId,
      email: form.email.trim(),
      mobile: form.mobile.trim(),
      role: form.role,
    })
  }

  return (
    <div className="sa-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sa-modal sa-modal-wide" role="dialog" aria-modal="true" onSubmit={handleSubmit}>
        <div className="sa-modal-header">
          <h3>{mode === 'edit' ? `Edit User — ${user.name}` : `User Details — ${user.name}`}</h3>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          {mode === 'view' ? (
            <div className="sa-detail-grid">
              <div className="sa-detail-item">
                <span className="sa-detail-label">User Name</span>
                <span className="sa-detail-value">
                  {user.name}
                  {user.role === 'Farm Owner' && <span className="sa-primary-tag">Primary Admin</span>}
                </span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Account Type</span>
                <span className="sa-detail-value">{user.accountType || (user.companyId ? 'Company' : 'Individual')}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Company</span>
                <span className="sa-detail-value">{user.companyName}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Email</span>
                <span className="sa-detail-value">{user.email}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Mobile Number</span>
                <span className="sa-detail-value">{user.mobile}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Role</span>
                <span className="sa-detail-value">{user.role}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Status</span>
                <span className="sa-detail-value">{user.status}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Last Login</span>
                <span className="sa-detail-value">{user.lastLogin}</span>
              </div>
              <div className="sa-detail-item full">
                <span className="sa-detail-label">Role Description</span>
                <span className="sa-detail-value">{ROLE_DESCRIPTIONS[user.role] || 'Standard account access.'}</span>
              </div>
            </div>
          ) : (
            <>
              {!isLive && (
                <div className="sa-notice-inline">
                  Preview only — edits update the sample list on screen and do not change live user accounts.
                </div>
              )}
              <div className="sa-form-grid">
                <div className="sa-field">
                  <label htmlFor="eu-name">User Name</label>
                  <input id="eu-name" type="text" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
                </div>
                <div className="sa-field">
                  <label htmlFor="eu-company">Company</label>
                  <select id="eu-company" value={form.companyId} onChange={(e) => setForm((p) => ({ ...p, companyId: e.target.value }))}>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sa-field">
                  <label htmlFor="eu-email">Email</label>
                  <input id="eu-email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} required />
                </div>
                <div className="sa-field">
                  <label htmlFor="eu-mobile">Mobile Number</label>
                  <input id="eu-mobile" type="tel" value={form.mobile} onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))} required />
                </div>
                <div className="sa-field sa-field-full">
                  <label htmlFor="eu-role">Role</label>
                  <select id="eu-role" value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}>
                    {USER_ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="sa-modal-footer">
          <button type="button" className="sa-btn-secondary" onClick={onClose}>
            {mode === 'edit' ? 'Cancel' : 'Close'}
          </button>
          {mode === 'edit' && (
            <button type="submit" className="sa-btn-accent">
              {isLive ? 'Save Changes' : 'Save Changes (Preview)'}
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
