import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import {
  ACTIONS,
  buildEmptyPermissionsMatrix,
  cloneRolePermissions,
  isModuleActionApplicable,
  parseModuleDisplay,
} from '../superAdminRoleUtils.js'

/**
 * Modal dialog for creating a custom application role or editing an existing custom role's
 * name, description, active status, and (on creation) initial module permissions.
 */
export default function RoleFormModal({
  mode = 'create',
  initialRole = null,
  modules = [],
  existingNames = [],
  submitting = false,
  submitError = '',
  onSubmit,
  onClose,
}) {
  const isEdit = mode === 'edit'
  const [name, setName] = useState(() => (isEdit ? initialRole?.name || '' : ''))
  const [description, setDescription] = useState(() => (isEdit ? initialRole?.description || '' : ''))
  const [isActive, setIsActive] = useState(() =>
    isEdit ? initialRole?.isActive !== false : true
  )
  const [initialPerms, setInitialPerms] = useState(() =>
    isEdit
      ? cloneRolePermissions(initialRole?.permissions || {}, modules)
      : buildEmptyPermissionsMatrix(modules)
  )
  const [validationError, setValidationError] = useState('')

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, submitting])

  const handleTogglePermission = (moduleKey, actionKey) => {
    if (submitting || !isModuleActionApplicable(moduleKey, actionKey)) return
    setInitialPerms((prev) => ({
      ...prev,
      [moduleKey]: {
        ...(prev?.[moduleKey] || {}),
        [actionKey]: !prev?.[moduleKey]?.[actionKey],
      },
    }))
  }

  const handleFormSubmit = (e) => {
    e.preventDefault()
    if (submitting) return

    const trimmedName = name.trim()
    const trimmedDesc = description.trim()

    if (trimmedName.length < 2 || trimmedName.length > 50) {
      setValidationError('Role name must be between 2 and 50 characters.')
      return
    }
    if (trimmedDesc.length > 250) {
      setValidationError('Description must not exceed 250 characters.')
      return
    }

    const currentLower = String(initialRole?.name || '').trim().toLowerCase()
    const duplicate = existingNames.some((n) => {
      const candidate = String(n || '').trim().toLowerCase()
      if (!candidate) return false
      if (isEdit && candidate === currentLower) return false
      return candidate === trimmedName.toLowerCase()
    })
    if (duplicate) {
      setValidationError(`A role named "${trimmedName}" already exists.`)
      return
    }

    setValidationError('')
    onSubmit({
      name: trimmedName,
      description: trimmedDesc,
      isActive,
      permissions: initialPerms,
    })
  }

  const errorBanner = validationError || submitError

  return (
    <div
      className="sa-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
    >
      <div
        className={`sa-modal ${isEdit ? '' : 'sa-modal-role-create'}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-role-modal-title"
      >
        <div className="sa-modal-header">
          <h3 id="sa-role-modal-title">{isEdit ? 'Edit Custom Role' : 'Create Custom Role'}</h3>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close role dialog"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} noValidate>
          <div className="sa-modal-body sa-role-modal-body">
            {errorBanner && (
              <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 14 }}>
                <span>{errorBanner}</span>
              </div>
            )}

            <div className="sa-form-grid">
              <div className="sa-field sa-field-full">
                <label htmlFor="sa-role-name-input">
                  Role Name <span className="sa-required-star">*</span>
                </label>
                <input
                  id="sa-role-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (validationError) setValidationError('')
                  }}
                  maxLength={50}
                  placeholder="e.g. Storekeeper, Operations Lead"
                  disabled={submitting}
                  autoFocus
                  required
                />
                <span className="sa-field-hint">2–50 characters. Must be unique.</span>
              </div>

              <div className="sa-field sa-field-full">
                <label htmlFor="sa-role-desc-input">Description</label>
                <textarea
                  id="sa-role-desc-input"
                  className="sa-textarea"
                  rows={2}
                  maxLength={250}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value)
                    if (validationError) setValidationError('')
                  }}
                  placeholder="Describe the responsibilities and scope of this role."
                  disabled={submitting}
                />
                <span className="sa-field-hint">{description.trim().length}/250 characters</span>
              </div>

              <div className="sa-field sa-field-full">
                <label className="sa-checkbox-row" htmlFor="sa-role-active-toggle">
                  <input
                    id="sa-role-active-toggle"
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    disabled={submitting}
                  />
                  <span>
                    <strong>Active Role</strong>
                    <span className="sa-checkbox-sub">
                      Inactive roles cannot be actively used for standard role assignment workflows.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            {!isEdit && modules.length > 0 && (
              <div className="sa-role-modal-perms">
                <div className="sa-section-label">
                  <span>Initial Module Permissions (Optional)</span>
                  <span className="sa-pin-hint">You can also refine these anytime in the matrix</span>
                </div>
                <div className="sa-table-wrap sa-modal-perms-wrap">
                  <table className="sa-table sa-modal-perms-table">
                    <thead>
                      <tr>
                        <th scope="col">Module</th>
                        {ACTIONS.map((a) => (
                          <th key={a.key} scope="col" className="sa-roles-col-action">
                            {a.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {modules.map((mod) => {
                        const { title } = parseModuleDisplay(mod)
                        return (
                          <tr key={mod.key}>
                            <th scope="row" className="sa-modal-perm-mod">
                              {title}
                            </th>
                            {ACTIONS.map((a) => {
                              const applicable = isModuleActionApplicable(mod.key, a.key)
                              if (!applicable) {
                                return (
                                  <td key={a.key} className="sa-roles-action-cell">
                                    <span
                                      className="sa-perm-na"
                                      aria-label={`${title} ${a.label}: Not applicable`}
                                    >
                                      —
                                    </span>
                                  </td>
                                )
                              }
                              const checked = Boolean(initialPerms?.[mod.key]?.[a.key])
                              return (
                                <td key={a.key} className="sa-roles-action-cell">
                                  <input
                                    type="checkbox"
                                    className="sa-perm-checkbox"
                                    aria-label={`${title} ${a.label}`}
                                    checked={checked}
                                    disabled={submitting}
                                    onChange={() => handleTogglePermission(mod.key, a.key)}
                                  />
                                </td>
                              )
                            })}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="sa-modal-footer">
            <button
              type="button"
              className="sa-btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="sa-btn-accent" disabled={submitting}>
              {submitting
                ? isEdit
                  ? 'Saving...'
                  : 'Creating...'
                : isEdit
                  ? 'Save Role'
                  : 'Create Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
