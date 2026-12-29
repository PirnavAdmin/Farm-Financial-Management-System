import React, { useEffect, useState } from 'react'
import { ShieldCheck, X } from 'lucide-react'
import { getFriendlyStatusError, isPrimaryAdminUser } from '../superAdminUserUtils.js'

/**
 * Dedicated modal for changing a user's assigned role using the existing
 * PUT /api/v1/super-admin/users/{id} contract.
 */
export default function ChangeRoleModal({
  user,
  roles = [],
  companyLabel = '',
  isLive = false,
  onClose,
  onConfirm,
}) {
  const [selectedRole, setSelectedRole] = useState(user?.role || '')
  const [step, setStep] = useState('select') // 'select' | 'confirm'
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, submitting])

  if (!user) return null

  const isUnchanged =
    String(selectedRole || '').trim().toLowerCase() ===
    String(user.role || '').trim().toLowerCase()

  const selectedRoleMeta = roles.find(
    (r) => r.name.toLowerCase() === String(selectedRole || '').trim().toLowerCase()
  )

  const handleProceed = (e) => {
    e.preventDefault()
    if (!selectedRole) {
      setError('Please select a role.')
      return
    }
    if (isUnchanged) {
      setError('Select a different role from the user’s current role.')
      return
    }
    setError('')
    setStep('confirm')
  }

  const handleConfirmSave = async () => {
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      await onConfirm?.(user, selectedRole)
    } catch (err) {
      setError(getFriendlyStatusError(err, 'Could not change user role.'))
      setStep('select')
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
      <div
        className="sa-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-change-role-title"
      >
        <div className="sa-modal-header">
          <h3 id="sa-change-role-title">
            {step === 'confirm' ? 'Confirm Role Change' : 'Change User Role'}
          </h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close change role dialog"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body">
          <div className="sa-detail-grid" style={{ marginBottom: 14 }}>
            <div className="sa-detail-item">
              <span className="sa-detail-label">User</span>
              <span className="sa-detail-value">
                {user.name}
                {isPrimaryAdminUser(user) && <span className="sa-primary-tag">Primary Admin</span>}
              </span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Company</span>
              <span className="sa-detail-value">{companyLabel || user.companyName || '—'}</span>
            </div>
            <div className="sa-detail-item full">
              <span className="sa-detail-label">Current Role</span>
              <span className="sa-detail-value">
                <span className="sa-status sa-status-info">{user.role}</span>
              </span>
            </div>
          </div>

          {error && (
            <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
              <span>{error}</span>
            </div>
          )}

          {step === 'select' ? (
            <form id="sa-change-role-form" onSubmit={handleProceed}>
              <div className="sa-field">
                <label htmlFor="cr-role-select">New Role *</label>
                <select
                  id="cr-role-select"
                  value={selectedRole}
                  onChange={(e) => {
                    setSelectedRole(e.target.value)
                    setError('')
                  }}
                  disabled={submitting || roles.length === 0}
                >
                  <option value="">Select a role</option>
                  {roles.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
                {roles.length === 0 && (
                  <span className="sa-field-error">No active roles available from the server.</span>
                )}
              </div>

              {selectedRoleMeta?.description && (
                <div className="sa-notice-inline" style={{ marginTop: 12, marginBottom: 0 }}>
                  <ShieldCheck size={14} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />
                  <strong>{selectedRoleMeta.name}</strong> — {selectedRoleMeta.description}
                </div>
              )}

              {isPrimaryAdminUser(user) && (
                <p className="sa-pin-hint" style={{ marginTop: 10, marginBottom: 0 }}>
                  This user is a Primary Admin (Farm Owner). Verify that another active administrator exists before changing their role.
                </p>
              )}
            </form>
          ) : (
            <div className="sa-notice-inline" style={{ marginBottom: 0 }}>
              Change <strong>{user.name}</strong>’s role from <strong>{user.role}</strong> to{' '}
              <strong>{selectedRole}</strong>
              {!isLive ? ' (preview only)' : ''}?
            </div>
          )}
        </div>

        <div className="sa-modal-footer">
          <button
            type="button"
            className="sa-btn-secondary"
            onClick={() => (step === 'confirm' ? setStep('select') : onClose?.())}
            disabled={submitting}
          >
            {step === 'confirm' ? 'Back' : 'Cancel'}
          </button>

          {step === 'select' ? (
            <button
              type="submit"
              form="sa-change-role-form"
              className="sa-btn-accent"
              disabled={submitting || isUnchanged || !selectedRole || roles.length === 0}
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              className="sa-btn-accent"
              onClick={handleConfirmSave}
              disabled={submitting}
            >
              {submitting ? 'Updating Role...' : isLive ? 'Confirm Change' : 'Confirm (Preview)'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
