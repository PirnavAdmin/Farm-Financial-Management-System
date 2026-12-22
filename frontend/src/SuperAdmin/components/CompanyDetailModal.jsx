import React, { useState } from 'react'
import { X } from 'lucide-react'
import { hasSuperAdminToken } from '../../services/superAdminService.js'

export default function CompanyDetailModal({ company, mode = 'view', userCount = 0, onClose, onSave }) {
  const isLive = hasSuperAdminToken()
  const [form, setForm] = useState({
    name: company.name || '',
    type: company.type || 'Organization',
    ownerName: company.ownerName || '',
    email: company.email || '',
    phone: company.phone || '',
    address: company.address || '',
  })

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return
    onSave?.(company.id, {
      name: form.name.trim(),
      type: form.type,
      ownerName: form.ownerName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
    })
  }

  return (
    <div className="sa-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sa-modal sa-modal-wide" role="dialog" aria-modal="true" onSubmit={handleSubmit}>
        <div className="sa-modal-header">
          <h3>{mode === 'edit' ? `Edit Company — ${company.code}` : `Company Details — ${company.code}`}</h3>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          {mode === 'view' ? (
            <div className="sa-detail-grid">
              <div className="sa-detail-item">
                <span className="sa-detail-label">Company ID</span>
                <span className="sa-detail-value">{company.code}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Status</span>
                <span className="sa-detail-value">{company.status}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Company Name</span>
                <span className="sa-detail-value">{company.name}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Company Type</span>
                <span className="sa-detail-value">{company.type}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Primary Farm Owner</span>
                <span className="sa-detail-value">{company.ownerName}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Users in Company</span>
                <span className="sa-detail-value">{userCount}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Email</span>
                <span className="sa-detail-value">{company.email}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Contact Number</span>
                <span className="sa-detail-value">{company.phone}</span>
              </div>
              <div className="sa-detail-item">
                <span className="sa-detail-label">Registration Date</span>
                <span className="sa-detail-value">{company.registrationDate}</span>
              </div>
              <div className="sa-detail-item full">
                <span className="sa-detail-label">Address</span>
                <span className="sa-detail-value">{company.address}</span>
              </div>
            </div>
          ) : (
            <>
              {!isLive && (
                <div className="sa-notice-inline">
                  Preview only — edits update the sample list on screen and are not saved to a live database.
                </div>
              )}
              <div className="sa-form-grid">
                <div className="sa-field">
                  <label htmlFor="ec-name">Company Name</label>
                  <input id="ec-name" type="text" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
                </div>
                <div className="sa-field">
                  <label htmlFor="ec-type">Company Type</label>
                  <select id="ec-type" value={form.type} onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}>
                    <option value="Organization">Organization</option>
                    <option value="Individual">Individual</option>
                  </select>
                </div>
                <div className="sa-field">
                  <label htmlFor="ec-owner">Farm Owner</label>
                  <input id="ec-owner" type="text" value={form.ownerName} onChange={(e) => setForm((p) => ({ ...p, ownerName: e.target.value }))} required />
                </div>
                <div className="sa-field">
                  <label htmlFor="ec-phone">Contact Number</label>
                  <input id="ec-phone" type="tel" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} required />
                </div>
                <div className="sa-field sa-field-full">
                  <label htmlFor="ec-email">Email</label>
                  <input id="ec-email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} required />
                </div>
                <div className="sa-field sa-field-full">
                  <label htmlFor="ec-address">Address</label>
                  <input id="ec-address" type="text" value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} required />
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
