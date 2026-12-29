import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  Lock,
  RotateCcw,
  Save,
  Search,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react'
import superAdminService from '../../services/superAdminService.js'
import UserPermissionsModal from './UserPermissionsModal.jsx'
import {
  ACTIONS,
  cloneRolePermissions,
  formatRoleDisplayName,
  getRoleTypeLabel,
  isModuleActionApplicable,
  isProtectedSystemRole,
  parseModuleDisplay,
  sanitizePermissionsForSave,
} from '../superAdminRoleUtils.js'
import { resolveUserCompanyDisplay } from '../superAdminUserUtils.js'

/**
 * Wide right-side drawer for managing Role Permissions (shared) OR
 * launching Individual User Permissions (additive user-specific overrides).
 * Never calls shared role APIs for individual user permission changes.
 */
export default function RolePermissionsDrawer({
  role,
  modules = [],
  savedPermissions = {},
  canManageRoles = false,
  onSaveRolePermissions,
  onViewAffectedUsers,
  onShowToast,
  onClose,
}) {
  const roleName = role?.name || ''
  const displayName = formatRoleDisplayName(roleName)
  const roleType = getRoleTypeLabel(roleName)
  const userCount = typeof role?.userCount === 'number' ? role.userCount : 0
  const isProtected = isProtectedSystemRole(roleName)
  const isReadOnly = isProtected || !canManageRoles

  // Scope tab: 'role' | 'individual'
  const [scopeTab, setScopeTab] = useState('role')

  // Role permissions draft state (no auto-save!)
  const baseSaved = useMemo(
    () => cloneRolePermissions(savedPermissions, modules),
    [savedPermissions, modules]
  )
  const [draftPerms, setDraftPerms] = useState(() => cloneRolePermissions(savedPermissions, modules))
  const [showConfirmSave, setShowConfirmSave] = useState(false)
  const [showUnsavedClose, setShowUnsavedClose] = useState(false)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)

  // Individual user scope selector state
  const [indAccountType, setIndAccountType] = useState('company') // 'company' | 'individual'
  const [companies, setCompanies] = useState([])
  const [selectedCompanyId, setSelectedCompanyId] = useState('')
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false)
  const [companyQuery, setCompanyQuery] = useState('')
  const [roleUsers, setRoleUsers] = useState([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [selectedUserId, setSelectedUserId] = useState('')
  const [userPermsModalTarget, setUserPermsModalTarget] = useState(null)

  const companyPickerRef = useRef(null)

  // Compute added / removed permission diffs
  const diff = useMemo(() => {
    const added = []
    const removed = []
    modules.forEach((mod) => {
      const modLabel = parseModuleDisplay(mod).title || mod.key
      ACTIONS.forEach((act) => {
        if (!isModuleActionApplicable(mod.key, act.key)) return
        const prevVal = Boolean(baseSaved?.[mod.key]?.[act.key])
        const nextVal = Boolean(draftPerms?.[mod.key]?.[act.key])
        if (!prevVal && nextVal) added.push(`${modLabel} · ${act.label}`)
        if (prevVal && !nextVal) removed.push(`${modLabel} · ${act.label}`)
      })
    })
    return { added, removed, total: added.length + removed.length }
  }, [modules, baseSaved, draftPerms])

  const attemptClose = () => {
    if (saving) return
    if (diff.total > 0 && !showUnsavedClose) {
      setShowUnsavedClose(true)
      return
    }
    onClose?.()
  }

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving && !userPermsModalTarget) {
        if (showConfirmSave) setShowConfirmSave(false)
        else if (showUnsavedClose) setShowUnsavedClose(false)
        else if (companyMenuOpen) setCompanyMenuOpen(false)
        else if (diff.total > 0) setShowUnsavedClose(true)
        else onClose?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  useEffect(() => {
    if (!companyMenuOpen) return undefined
    const handlePointer = (e) => {
      if (companyPickerRef.current && !companyPickerRef.current.contains(e.target)) {
        setCompanyMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointer)
    return () => document.removeEventListener('mousedown', handlePointer)
  }, [companyMenuOpen])

  // Load companies & role users when switching to Individual User Permissions tab
  useEffect(() => {
    if (scopeTab !== 'individual' || !roleName) return undefined
    let active = true
    ;(async () => {
      setUsersLoading(true)
      try {
        const [cmpRes, usrRes] = await Promise.allSettled([
          superAdminService.getCompanies({ pageSize: 200 }),
          superAdminService.getUsers({ role: roleName, page: 1, pageSize: 200 }),
        ])
        if (!active) return
        if (cmpRes.status === 'fulfilled') {
          const items = Array.isArray(cmpRes.value?.items) ? cmpRes.value.items : []
          setCompanies(items.filter((c) => String(c.type || '').toLowerCase() !== 'individual'))
        }
        if (usrRes.status === 'fulfilled') {
          setRoleUsers(Array.isArray(usrRes.value?.items) ? usrRes.value.items : [])
        }
      } finally {
        if (active) setUsersLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [scopeTab, roleName])

  const filteredCompanies = useMemo(() => {
    const q = companyQuery.trim().toLowerCase()
    if (!q) return companies
    return companies.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.code || '').toLowerCase().includes(q)
    )
  }, [companies, companyQuery])

  const selectedCompany = companies.find((c) => String(c.id) === String(selectedCompanyId)) || null

  const scopedUsers = useMemo(
    () =>
      roleUsers.filter((u) => {
        const uType = String(u.accountType || '').toLowerCase()
        const hasCompanyId = u.companyId != null && Number(u.companyId) > 0
        if (indAccountType === 'individual') {
          return uType === 'individual' && !hasCompanyId
        }
        if (!selectedCompanyId) return false
        return String(u.companyId) === String(selectedCompanyId)
      }),
    [roleUsers, indAccountType, selectedCompanyId]
  )

  const selectedUserObj = scopedUsers.find((u) => String(u.id) === String(selectedUserId)) || null

  const toggleCell = (moduleKey, actionKey) => {
    if (isReadOnly || saving || !isModuleActionApplicable(moduleKey, actionKey)) return
    setDraftPerms((prev) => ({
      ...prev,
      [moduleKey]: {
        ...(prev?.[moduleKey] || {}),
        [actionKey]: !prev?.[moduleKey]?.[actionKey],
      },
    }))
  }

  const handleSelectAll = (enabled) => {
    if (isReadOnly || saving) return
    const next = cloneRolePermissions(draftPerms, modules)
    modules.forEach((mod) => {
      ACTIONS.forEach((act) => {
        if (isModuleActionApplicable(mod.key, act.key)) {
          next[mod.key][act.key] = enabled
        }
      })
    })
    setDraftPerms(next)
  }

  const handleResetChanges = () => {
    if (saving) return
    setDraftPerms(cloneRolePermissions(baseSaved, modules))
    setShowUnsavedClose(false)
    onShowToast?.({ variant: 'warning', title: 'Unsaved changes discarded.' })
  }

  const handleConfirmSave = async () => {
    if (isReadOnly || diff.total === 0 || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      const payload = sanitizePermissionsForSave(draftPerms, baseSaved, modules)
      await onSaveRolePermissions?.(roleName, payload)
      setShowConfirmSave(false)
      onClose?.()
    } catch {
      setShowConfirmSave(false)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  if (!role) return null

  return (
    <div
      className="sa-drawer-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) attemptClose()
      }}
    >
      <aside
        className="sa-submod-drawer sa-rpd-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-rpd-title"
      >
        <div className="sa-submod-drawer-header">
          <div className="sa-mod-detail-head">
            <span className="sa-mod-icon-badge" aria-hidden="true">
              {isProtected ? <Lock size={18} /> : <Shield size={18} />}
            </span>
            <div>
              <h3 id="sa-rpd-title" className="sa-submod-drawer-title">
                {isProtected ? 'View Permissions' : 'Manage Permissions'}
              </h3>
              <span className="sa-mod-key-code">
                Role: {displayName} · {roleType} · {userCount} {userCount === 1 ? 'User' : 'Users'} ·{' '}
                {role.isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={attemptClose}
            disabled={saving}
            aria-label="Close permissions drawer"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {/* Scope Tabs: Role Permissions (shared) | Individual User Permissions */}
        <div className="sa-mru-tabs" role="tablist" aria-label="Permission scope">
          <button
            type="button"
            role="tab"
            aria-selected={scopeTab === 'role'}
            className={`sa-mru-tab${scopeTab === 'role' ? ' active' : ''}`}
            onClick={() => setScopeTab('role')}
            disabled={saving}
          >
            <Users size={14} aria-hidden="true" />
            <span>Role Permissions</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scopeTab === 'individual'}
            className={`sa-mru-tab${scopeTab === 'individual' ? ' active' : ''}`}
            onClick={() => setScopeTab('individual')}
            disabled={saving}
          >
            <User size={14} aria-hidden="true" />
            <span>Individual User Permissions</span>
          </button>
        </div>

        <div className="sa-submod-drawer-body">
          {showUnsavedClose && (
            <div className="sa-feedback-banner error" role="alert">
              <span>You have {diff.total} unsaved permission change(s). Discard and close?</span>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setShowUnsavedClose(false)}
                >
                  Keep Editing
                </button>
                <button type="button" className="sa-btn-danger sa-btn-sm" onClick={() => onClose?.()}>
                  Discard
                </button>
              </div>
            </div>
          )}

          {scopeTab === 'role' ? (
            <>
              <div className="sa-rpd-info-bar">
                <div className="sa-rpd-info-text">
                  {isProtected ? (
                    <>
                      <Lock size={14} aria-hidden="true" />
                      <span>
                        <strong>{displayName}</strong> is a protected system role. Permissions are view-only.
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>
                        Changes will apply to all <strong>{userCount}</strong>{' '}
                        {userCount === 1 ? 'user' : 'users'} assigned to the <strong>{displayName}</strong> role.
                      </span>
                    </>
                  )}
                </div>
                {onViewAffectedUsers && (
                  <button
                    type="button"
                    className="sa-mod-link-btn"
                    onClick={() => onViewAffectedUsers(role)}
                  >
                    View Affected Users
                  </button>
                )}
              </div>

              {!isReadOnly && (
                <div className="sa-rpd-bulk-bar">
                  <span className="sa-mod-key-code">Module Access Matrix</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="sa-btn-secondary sa-btn-sm"
                      onClick={() => handleSelectAll(true)}
                      disabled={saving}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      className="sa-btn-secondary sa-btn-sm"
                      onClick={() => handleSelectAll(false)}
                      disabled={saving}
                    >
                      Clear All
                    </button>
                  </div>
                </div>
              )}

              <div className="sa-table-wrap sa-rpd-matrix-wrap">
                <table className="sa-table sa-rpd-matrix">
                  <thead>
                    <tr>
                      <th>Module Name</th>
                      {ACTIONS.map((act) => (
                        <th key={act.key} style={{ textAlign: 'center', width: 84 }}>
                          {act.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {modules.map((mod) => {
                      const { title, subtitle } = parseModuleDisplay(mod)
                      return (
                        <tr key={mod.key}>
                          <td>
                            <strong className="sa-rpd-mod-title">{title}</strong>
                            {subtitle && <span className="sa-rpd-mod-sub">{subtitle}</span>}
                          </td>
                          {ACTIONS.map((act) => {
                            const applicable = isModuleActionApplicable(mod.key, act.key)
                            const allowed = Boolean(draftPerms?.[mod.key]?.[act.key])
                            if (!applicable) {
                              return (
                                <td key={act.key} style={{ textAlign: 'center' }}>
                                  <span
                                    className="sa-rpd-dash"
                                    title={`${act.label} is not applicable for ${title}`}
                                  >
                                    —
                                  </span>
                                </td>
                              )
                            }
                            return (
                              <td key={act.key} style={{ textAlign: 'center' }}>
                                <label
                                  className="sa-rpd-check-wrap"
                                  title={
                                    isReadOnly
                                      ? `${displayName} permissions are locked`
                                      : `${allowed ? 'Remove' : 'Grant'} ${act.label} for ${title}`
                                  }
                                >
                                  <input
                                    type="checkbox"
                                    className="sa-rpd-checkbox"
                                    checked={allowed}
                                    disabled={isReadOnly || saving}
                                    onChange={() => toggleCell(mod.key, act.key)}
                                    aria-label={`${title} ${act.label}`}
                                  />
                                </label>
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            /* ─── Individual User Permissions Scope ─────────────────────────────── */
            <div className="sa-rpd-ind-panel">
              <div className="sa-notice-inline" style={{ marginBottom: 0 }}>
                Select one specific user below to customize their extra permissions without changing shared{' '}
                <strong>{displayName}</strong> role permissions.
              </div>

              <div>
                <span className="sa-detail-label" style={{ display: 'block', marginBottom: 6 }}>
                  Account Type
                </span>
                <div className="sa-acc-toggle" role="radiogroup" aria-label="Account type">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={indAccountType === 'company'}
                    className={`sa-acc-toggle-btn${indAccountType === 'company' ? ' active' : ''}`}
                    onClick={() => {
                      setIndAccountType('company')
                      setSelectedUserId('')
                      setCompanyMenuOpen(false)
                    }}
                  >
                    <Building2 size={14} aria-hidden="true" />
                    <span>Company</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={indAccountType === 'individual'}
                    className={`sa-acc-toggle-btn${indAccountType === 'individual' ? ' active' : ''}`}
                    onClick={() => {
                      setIndAccountType('individual')
                      setSelectedCompanyId('')
                      setSelectedUserId('')
                      setCompanyMenuOpen(false)
                    }}
                  >
                    <User size={14} aria-hidden="true" />
                    <span>Individual</span>
                  </button>
                </div>
              </div>

              {indAccountType === 'company' && (
                <div ref={companyPickerRef}>
                  <span className="sa-detail-label" style={{ display: 'block', marginBottom: 6 }}>
                    Company
                  </span>
                  <div className="sa-mod-combobox">
                    <button
                      type="button"
                      className={`sa-mod-combobox-trigger${companyMenuOpen ? ' open' : ''}`}
                      onClick={() => setCompanyMenuOpen((prev) => !prev)}
                    >
                      <span className="sa-mod-combobox-value">
                        <Building2 size={14} aria-hidden="true" />
                        <span>
                          {selectedCompany
                            ? `${selectedCompany.name}${selectedCompany.code ? ` (${selectedCompany.code})` : ''}`
                            : 'Select a company...'}
                        </span>
                      </span>
                      <ChevronDown size={14} className="sa-mod-combobox-chevron" />
                    </button>
                    {companyMenuOpen && (
                      <div className="sa-mod-combobox-popover">
                        <div className="sa-mod-combobox-search">
                          <Search size={13} aria-hidden="true" />
                          <input
                            type="text"
                            className="sa-mod-combobox-search-input"
                            placeholder="Search company name or code..."
                            value={companyQuery}
                            onChange={(e) => setCompanyQuery(e.target.value)}
                          />
                        </div>
                        <div className="sa-mod-combobox-list" role="listbox">
                          {filteredCompanies.length === 0 ? (
                            <div className="sa-mod-combobox-empty">No matching companies.</div>
                          ) : (
                            filteredCompanies.map((c) => {
                              const isSel = String(c.id) === String(selectedCompanyId)
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  role="option"
                                  aria-selected={isSel}
                                  className={`sa-mod-combobox-option${isSel ? ' selected' : ''}`}
                                  onClick={() => {
                                    setSelectedCompanyId(String(c.id))
                                    setSelectedUserId('')
                                    setCompanyMenuOpen(false)
                                    setCompanyQuery('')
                                  }}
                                >
                                  <div className="sa-mod-combobox-option-main">
                                    <span className="sa-mod-combobox-option-name">{c.name}</span>
                                    {c.code && <span className="sa-mod-code-pill">{c.code}</span>}
                                  </div>
                                  {isSel && <Check size={13} className="sa-mod-combobox-check" />}
                                </button>
                              )
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="sa-field">
                <label htmlFor="rpd-user-select">Select User</label>
                <select
                  id="rpd-user-select"
                  value={selectedUserId}
                  disabled={usersLoading || scopedUsers.length === 0 || (indAccountType === 'company' && !selectedCompanyId)}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                >
                  <option value="">
                    {usersLoading
                      ? 'Loading users...'
                      : indAccountType === 'company' && !selectedCompanyId
                        ? 'Select a company first'
                        : scopedUsers.length === 0
                          ? `No ${displayName} users found`
                          : 'Choose a user...'}
                  </option>
                  {scopedUsers.map((u) => (
                    <option key={u.id} value={String(u.id)}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
              </div>

              {selectedUserObj && (
                <div className="sa-sel-user-panel">
                  <div className="sa-sel-user-grid">
                    <div>
                      <span className="sa-detail-label">User Name</span>
                      <strong>{selectedUserObj.name}</strong>
                    </div>
                    <div>
                      <span className="sa-detail-label">Account</span>
                      <span>{resolveUserCompanyDisplay(selectedUserObj, companies).label}</span>
                    </div>
                    <div>
                      <span className="sa-detail-label">Role</span>
                      <span className="sa-status sa-status-info">{displayName}</span>
                    </div>
                    <div>
                      <span className="sa-detail-label">Status</span>
                      <span className={`sa-status ${selectedUserObj.status === 'Active' ? 'sa-status-success' : 'sa-status-danger'}`}>
                        {selectedUserObj.status}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="sa-btn-accent sa-btn-sm"
                    onClick={() => setUserPermsModalTarget(selectedUserObj)}
                  >
                    <Shield size={13} aria-hidden="true" />
                    <span>Open User Permissions Editor</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="sa-submod-drawer-footer sa-assigned-drawer-footer">
          {scopeTab === 'role' && !isReadOnly ? (
            <>
              <span className="sa-mru-selected-count">
                <strong>{diff.total}</strong> unsaved {diff.total === 1 ? 'change' : 'changes'}
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="sa-btn-secondary"
                  onClick={attemptClose}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="sa-btn-secondary"
                  onClick={handleResetChanges}
                  disabled={diff.total === 0 || saving}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset Changes</span>
                </button>
                <button
                  type="button"
                  className="sa-btn-accent"
                  disabled={diff.total === 0 || saving}
                  onClick={() => setShowConfirmSave(true)}
                >
                  <Save size={13} aria-hidden="true" />
                  <span>{saving ? 'Saving...' : 'Save Permissions'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <span />
              <button type="button" className="sa-btn-secondary" onClick={attemptClose}>
                Close
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Confirmation Modal showing affected users + added/removed permissions */}
      {showConfirmSave && (
        <div
          className="sa-modal-backdrop"
          style={{ zIndex: 145 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setShowConfirmSave(false)
          }}
        >
          <div className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-rpd-confirm-title">
            <div className="sa-modal-header">
              <h3 id="sa-rpd-confirm-title">Save permission changes for {displayName}?</h3>
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={() => setShowConfirmSave(false)}
                disabled={saving}
                aria-label="Close confirmation"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="sa-modal-body sa-modal-body-scroll">
              <div className="sa-notice-inline" style={{ marginBottom: 12 }}>
                These changes will affect <strong>{userCount}</strong> assigned{' '}
                {userCount === 1 ? 'user' : 'users'} with the <strong>{displayName}</strong> role.
              </div>
              {diff.added.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div className="sa-detail-label" style={{ marginBottom: 6 }}>
                    Permissions Added ({diff.added.length})
                  </div>
                  <div className="sa-mod-tag-list">
                    {diff.added.map((item) => (
                      <span key={item} className="sa-status sa-status-success">{item}</span>
                    ))}
                  </div>
                </div>
              )}
              {diff.removed.length > 0 && (
                <div>
                  <div className="sa-detail-label" style={{ marginBottom: 6 }}>
                    Permissions Removed ({diff.removed.length})
                  </div>
                  <div className="sa-mod-tag-list">
                    {diff.removed.map((item) => (
                      <span key={item} className="sa-status sa-status-danger">{item}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="sa-modal-footer">
              <button
                type="button"
                className="sa-btn-secondary"
                onClick={() => setShowConfirmSave(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="sa-btn-accent"
                onClick={handleConfirmSave}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {userPermsModalTarget && (
        <UserPermissionsModal
          user={userPermsModalTarget}
          companyLabel={resolveUserCompanyDisplay(userPermsModalTarget, companies).label}
          modules={modules}
          onClose={() => setUserPermsModalTarget(null)}
          onSaved={(u, count) => {
            setUserPermsModalTarget(null)
            onShowToast?.({
              variant: 'success',
              title: 'User permissions saved!',
              message: `Updated ${count} extra permission(s) only for ${u.name}.`,
            })
          }}
        />
      )}
    </div>
  )
}
