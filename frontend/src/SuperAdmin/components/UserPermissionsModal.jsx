import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Lock, RefreshCw, Save, ShieldCheck, X } from 'lucide-react'
import superAdminService from '../../services/superAdminService.js'
import { ACTIONS, formatRoleDisplayName } from '../superAdminRoleUtils.js'
import { getFriendlyStatusError, getUserStatusBadgeClass } from '../superAdminUserUtils.js'

/**
 * Individual user-specific permission overrides modal.
 * Calls ONLY GET/PUT /api/v1/users/{id}/permissions (additive direct grants).
 * NEVER calls shared role permission update APIs.
 */
export default function UserPermissionsModal({
  user,
  companyLabel = '',
  modules = [],
  onClose,
  onSaved,
}) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rolePermSet, setRolePermSet] = useState(() => new Set())
  const [savedDirectSet, setSavedDirectSet] = useState(() => new Set())
  const [draftDirectSet, setDraftDirectSet] = useState(() => new Set())
  const [disabledModuleKeys, setDisabledModuleKeys] = useState(() => new Set())

  const [showConfirm, setShowConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const userId = user?.id
  const userCompanyId = user?.companyId

  const loadData = async () => {
    if (!userId) return
    setLoading(true)
    setError('')
    try {
      const [permRes, modRes] = await Promise.allSettled([
        superAdminService.getUserPermissions(userId),
        userCompanyId ? superAdminService.getModules(Number(userCompanyId)) : Promise.resolve([]),
      ])

      if (permRes.status !== 'fulfilled') {
        throw permRes.reason
      }

      const data = permRes.value || {}
      const rPerms = Array.isArray(data.rolePermissions) ? data.rolePermissions : []
      const dPerms = Array.isArray(data.directPermissions) ? data.directPermissions : []

      setRolePermSet(new Set(rPerms.map((p) => String(p).toLowerCase())))
      const directLower = new Set(dPerms.map((p) => String(p).toLowerCase()))
      setSavedDirectSet(directLower)
      setDraftDirectSet(new Set(directLower))

      if (modRes.status === 'fulfilled' && Array.isArray(modRes.value)) {
        const disabled = new Set()
        modRes.value.forEach((m) => {
          const eff = m.enabled !== false && m.companyEnabled !== false
          if (!eff && m.key) disabled.add(String(m.key).toLowerCase())
        })
        setDisabledModuleKeys(disabled)
      } else {
        setDisabledModuleKeys(new Set())
      }
    } catch (err) {
      setError(getFriendlyStatusError(err, 'Unable to load individual user permissions.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    ;(async () => {
      if (!userId) return
      setLoading(true)
      setError('')
      try {
        const [permRes, modRes] = await Promise.allSettled([
          superAdminService.getUserPermissions(userId),
          userCompanyId ? superAdminService.getModules(Number(userCompanyId)) : Promise.resolve([]),
        ])
        if (!active) return
        if (permRes.status !== 'fulfilled') throw permRes.reason

        const data = permRes.value || {}
        const rPerms = Array.isArray(data.rolePermissions) ? data.rolePermissions : []
        const dPerms = Array.isArray(data.directPermissions) ? data.directPermissions : []

        setRolePermSet(new Set(rPerms.map((p) => String(p).toLowerCase())))
        const directLower = new Set(dPerms.map((p) => String(p).toLowerCase()))
        setSavedDirectSet(directLower)
        setDraftDirectSet(new Set(directLower))

        if (modRes.status === 'fulfilled' && Array.isArray(modRes.value)) {
          const disabled = new Set()
          modRes.value.forEach((m) => {
            const eff = m.enabled !== false && m.companyEnabled !== false
            if (!eff && m.key) disabled.add(String(m.key).toLowerCase())
          })
          setDisabledModuleKeys(disabled)
        }
      } catch (err) {
        if (active) setError(getFriendlyStatusError(err, 'Unable to load individual user permissions.'))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [userId, userCompanyId])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) {
        if (showConfirm) setShowConfirm(false)
        else onClose?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [saving, showConfirm, onClose])

  const isDirty = useMemo(() => {
    if (savedDirectSet.size !== draftDirectSet.size) return true
    for (const p of draftDirectSet) {
      if (!savedDirectSet.has(p)) return true
    }
    return false
  }, [savedDirectSet, draftDirectSet])

  const toggleDirectPermission = (permKey) => {
    const norm = permKey.toLowerCase()
    if (rolePermSet.has(norm) || saving) return
    setSaveError('')
    setDraftDirectSet((prev) => {
      const next = new Set(prev)
      if (next.has(norm)) next.delete(norm)
      else next.add(norm)
      return next
    })
  }

  const handleConfirmSave = async () => {
    if (saving || !isDirty) return
    setSaving(true)
    setSaveError('')
    try {
      const nextList = Array.from(draftDirectSet).sort()
      await superAdminService.updateUserPermissions(userId, nextList)
      setSavedDirectSet(new Set(nextList))
      setShowConfirm(false)
      onSaved?.(user, nextList.length)
    } catch (err) {
      setSaveError(getFriendlyStatusError(err, 'Could not save user-specific permissions.'))
      setShowConfirm(false)
    } finally {
      setSaving(false)
    }
  }

  if (!user) return null

  const scopeDisplay = companyLabel || user.companyName || 'Individual (Personal)'

  return (
    <div
      className="sa-modal-backdrop"
      style={{ zIndex: 145 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose?.()
      }}
    >
      <div
        className="sa-modal sa-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-user-perms-title"
      >
        <div className="sa-modal-header">
          <div>
            <h3 id="sa-user-perms-title">Manage User Permissions</h3>
            <span className="sa-mod-key-code">
              Individual overrides only · Other users with the same role remain unaffected
            </span>
          </div>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={onClose}
            disabled={saving}
            aria-label="Close user permissions modal"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="sa-modal-body sa-modal-body-scroll">
          <div className="sa-detail-grid" style={{ marginBottom: 14 }}>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Selected User</span>
              <span className="sa-detail-value"><strong>{user.name}</strong></span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Company / Account</span>
              <span className="sa-detail-value">{scopeDisplay}</span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Current Role</span>
              <span className="sa-detail-value">
                <span className="sa-status sa-status-info">{formatRoleDisplayName(user.role)}</span>
              </span>
            </div>
            <div className="sa-detail-item">
              <span className="sa-detail-label">Account Status</span>
              <span className="sa-detail-value">
                <span className={`sa-status ${getUserStatusBadgeClass(user.status)}`}>
                  {user.status}
                </span>
              </span>
            </div>
          </div>

          <div className="sa-notice-inline" style={{ marginBottom: 12 }}>
            <ShieldCheck size={14} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />
            Changes here save directly to <strong>{user.name}</strong> via the user-specific permissions API
            and never modify shared <strong>{formatRoleDisplayName(user.role)}</strong> role permissions.
            Permissions inherited from the role are additive (read-only here).
          </div>

          {saveError && (
            <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
              <span>{saveError}</span>
            </div>
          )}

          {loading ? (
            <div className="sa-empty-state">
              <strong>Loading user permissions...</strong>
              <span>Fetching inherited and direct permissions for {user.name}.</span>
            </div>
          ) : error ? (
            <div className="sa-empty-state" role="alert">
              <strong>Unable to load user permissions</strong>
              <span style={{ display: 'block', marginBottom: 12 }}>{error}</span>
              <button type="button" className="sa-btn-accent sa-btn-sm" onClick={loadData}>
                <RefreshCw size={13} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Module</th>
                    {ACTIONS.map((act) => (
                      <th key={act.key} style={{ textAlign: 'center' }}>{act.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {modules.map((mod) => {
                    const modKeyLower = String(mod.key || '').toLowerCase()
                    const companyBlocked = disabledModuleKeys.has(modKeyLower)
                    return (
                      <tr key={mod.key} className={companyBlocked ? 'sa-usr-row-blocked' : undefined}>
                        <td>
                          <strong>{mod.label || mod.name || mod.key}</strong>
                          {companyBlocked && (
                            <span className="sa-mru-reason" style={{ display: 'block' }}>
                              <Lock size={10} aria-hidden="true" style={{ verticalAlign: -1, marginRight: 3 }} />
                              Disabled for company
                            </span>
                          )}
                        </td>
                        {ACTIONS.map((act) => {
                          const permKey = `${modKeyLower}.${act.key}`
                          const inherited = rolePermSet.has(permKey)
                          const directGranted = draftDirectSet.has(permKey)
                          return (
                            <td key={act.key} style={{ textAlign: 'center' }}>
                              {inherited ? (
                                <span
                                  className="sa-status sa-status-info"
                                  title={`Inherited from ${formatRoleDisplayName(user.role)} role (shared)`}
                                >
                                  Role
                                </span>
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={directGranted}
                                  disabled={companyBlocked || saving}
                                  onChange={() => toggleDirectPermission(permKey)}
                                  aria-label={`${mod.label || mod.key} ${act.label} override for ${user.name}`}
                                />
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {showConfirm && (
            <div className="sa-feedback-banner error" role="alert" style={{ marginTop: 14 }}>
              <div>
                <AlertTriangle size={14} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />
                <strong>
                  Apply changes only to {user.name} ({scopeDisplay})?
                </strong>{' '}
                Other users with the {formatRoleDisplayName(user.role)} role will remain unaffected.
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setShowConfirm(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="sa-btn-accent sa-btn-sm"
                  onClick={handleConfirmSave}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="sa-modal-footer">
          <button type="button" className="sa-btn-secondary" onClick={onClose} disabled={saving}>
            Close
          </button>
          <button
            type="button"
            className="sa-btn-accent"
            disabled={!isDirty || loading || Boolean(error) || saving}
            onClick={() => setShowConfirm(true)}
          >
            <Save size={14} aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save User Permissions'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
