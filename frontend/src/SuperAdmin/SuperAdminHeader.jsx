import React from 'react'
import { LogOut, Menu, Shield } from 'lucide-react'
import { SUPER_ADMIN_SCREEN_LABELS } from './SuperAdminSidebar.jsx'

export default function SuperAdminHeader({ active, onToggleMobile, onExitPreview }) {
  const currentLabel = SUPER_ADMIN_SCREEN_LABELS[active] || 'Dashboard'

  return (
    <header className="sa-header">
      <div className="sa-header-left">
        <button
          type="button"
          className="sa-mobile-menu-btn"
          onClick={onToggleMobile}
          aria-label="Open menu"
        >
          <Menu size={18} aria-hidden="true" />
        </button>
        <div className="sa-breadcrumb">
          <span>Admin Panel</span>
          <span aria-hidden="true">/</span>
          <strong>{currentLabel}</strong>
        </div>
      </div>

      <div className="sa-header-right">
        <span className="sa-admin-badge">
          <Shield size={12} aria-hidden="true" />
          Admin
        </span>

        <button type="button" className="sa-btn-secondary" onClick={onExitPreview}>
          <LogOut size={14} aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  )
}
