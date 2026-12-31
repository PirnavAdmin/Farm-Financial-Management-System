import React, { useEffect } from 'react'
import { Lock, Shield, Users, X } from 'lucide-react'
import {
  formatRoleDisplayName,
  getRoleDescription,
  getRoleTypeLabel,
  isPrimaryAdminRole,
  isProtectedSystemRole,
} from '../superAdminRoleUtils.js'

export default function RoleDetailsModal({ role, onManageUsers, onClose }) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!role) return null

  const displayName = formatRoleDisplayName(role.name)
  const isProtected = isProtectedSystemRole(role.name)
  const roleType = getRoleTypeLabel(role.name)
  const desc = getRoleDescription(role.name, role.description)

  return (
    <div
      className="sa-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-role-details-title">
        <div className="sa-modal-header">
          <div className="sa-mod-detail-head">
            <span className="sa-mod-icon-badge" aria-hidden="true">
              <Shield size={18} />
            </span>
            <div>
              <h3 id="sa-role-details-title">{displayName}</h3>
              <span className="sa-mod-key-code">{roleType} Role</span>
            </div>
          </div>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
            aria-label="Close role details"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body">
          <div className="sa-detail-grid">
            <div className="sa-detail-item">
              <span className="sa-detail-label">Role Name</span>
              <span className="sa-detail-value">
                <strong>{displayName}</strong>
                {isPrimaryAdminRole(role.name) && <span className="sa-primary-tag">Primary Admin</span>}
              </span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Role Type</span>
              <span className="sa-detail-value">
                <span className={`sa-role-type-pill ${role.isSystem ? 'system' : 'custom'}`}>
                  {roleType}
                </span>
              </span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Status</span>
              <span className="sa-detail-value">
                <span className={`sa-status ${role.isActive ? 'sa-status-success' : 'sa-status-danger'}`}>
                  {role.isActive ? 'Active' : 'Inactive'}
                </span>
              </span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Assigned Users</span>
              <span className="sa-detail-value">
                {role.userCount} {role.userCount === 1 ? 'User' : 'Users'}
              </span>
            </div>
            <div className="sa-detail-item full">
              <span className="sa-detail-label">Description</span>
              <span className="sa-detail-value">{desc}</span>
            </div>
            {isProtected && (
              <div className="sa-detail-item full">
                <span className="sa-notice-inline" style={{ marginBottom: 0 }}>
                  <Lock size={13} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />
                  This is a protected system role. Its permissions are read-only to prevent administrative lockout.
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="sa-modal-footer">
          {onManageUsers && (
            <button
              type="button"
              className="sa-btn-secondary"
              onClick={() => {
                onClose?.()
                onManageUsers(role)
              }}
            >
              <Users size={14} aria-hidden="true" />
              <span>View Assigned Users</span>
            </button>
          )}
          <button type="button" className="sa-btn-accent" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
