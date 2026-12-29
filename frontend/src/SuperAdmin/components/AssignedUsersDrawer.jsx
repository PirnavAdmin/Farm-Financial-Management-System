import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import superAdminService from '../../services/superAdminService.js'
import ChangeRoleModal from './ChangeRoleModal.jsx'
import UserPermissionsModal from './UserPermissionsModal.jsx'
import { formatRoleDisplayName } from '../superAdminRoleUtils.js'
import {
  formatMobileDisplay,
  getFriendlyStatusError,
  getUserStatusBadgeClass,
  isPrimaryAdminUser,
  resolveUserCompanyDisplay,
} from '../superAdminUserUtils.js'

const CONCURRENCY_LIMIT = 3

/**
 * Reusable dynamic "Manage Users" drawer for ALL system and custom roles.
 * Preserves two tabs:
 * 1. Assigned Users — inspect role members, change a single user's role, or manage user-specific permissions.
 * 2. Assign Users   — manually select 1+ eligible users via checkboxes (zero auto-select),
 *                     confirm single-role replacement, and submit ONLY explicitly selected user IDs.
 */
export default function AssignedUsersDrawer({
  role,
  allRoles = [],
  modules = [],
  canManageRoles = false,
  onRolesChanged,
  onShowToast,
  onClose,
}) {
  const roleName = role?.name || ''
  const displayName = formatRoleDisplayName(roleName)
  const isRoleActive = role?.isActive !== false
  const roleUserCount = typeof role?.userCount === 'number' ? role.userCount : 0

  const [activeTab, setActiveTab] = useState('assigned') // 'assigned' | 'assign'

  // Companies list for searchable company dropdown
  const [companies, setCompanies] = useState([])
  const [companiesLoading, setCompaniesLoading] = useState(true)

  // Shared user lists (separate per tab scope)
  const [assignedUsers, setAssignedUsers] = useState([])
  const [assignedLoading, setAssignedLoading] = useState(true)
  const [assignedError, setAssignedError] = useState('')
  const assignedSeqRef = useRef(0)

  const [allUsersPool, setAllUsersPool] = useState([])
  const [poolLoading, setPoolLoading] = useState(false)
  const [poolLoaded, setPoolLoaded] = useState(false)
  const [poolError, setPoolError] = useState('')
  const poolSeqRef = useRef(0)

  // Filters: Assigned Users tab
  const [assignedScope, setAssignedScope] = useState('all') // 'all' | 'company' | 'individual'
  const [assignedCompanyId, setAssignedCompanyId] = useState('')
  const [assignedSearch, setAssignedSearch] = useState('')

  // Filters: Assign Users tab
  const [assignScope, setAssignScope] = useState('all') // 'all' | 'company' | 'individual'
  const [assignCompanyId, setAssignCompanyId] = useState('')
  const [assignRoleFilter, setAssignRoleFilter] = useState('All')
  const [assignSearch, setAssignSearch] = useState('')

  // Searchable company dropdown UI state
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false)
  const [companyQuery, setCompanyQuery] = useState('')
  const companyPickerRef = useRef(null)
  const companySearchRef = useRef(null)

  // Temporary checkbox selection state (ONLY for Assign Users tab — NEVER pre-selected)
  const [selectedMap, setSelectedMap] = useState(() => new Map())
  const [showConfirm, setShowConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failedResults, setFailedResults] = useState([]) // [{ user, error }]
  const [showUnsavedClose, setShowUnsavedClose] = useState(false)

  // Single-user actions inside Assigned Users tab
  const [changeRoleUser, setChangeRoleUser] = useState(null)
  const [userPermsTarget, setUserPermsTarget] = useState(null)

  const selectedUsers = useMemo(() => Array.from(selectedMap.values()), [selectedMap])
  const selectedCount = selectedUsers.length

  const attemptClose = useCallback(() => {
    if (saving) return
    if (selectedCount > 0 && !showUnsavedClose) {
      setShowUnsavedClose(true)
      return
    }
    onClose?.()
  }, [saving, selectedCount, showUnsavedClose, onClose])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving && !changeRoleUser && !userPermsTarget) {
        if (companyMenuOpen) setCompanyMenuOpen(false)
        else if (showConfirm) setShowConfirm(false)
        else if (showUnsavedClose) setShowUnsavedClose(false)
        else attemptClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [saving, changeRoleUser, userPermsTarget, companyMenuOpen, showConfirm, showUnsavedClose, attemptClose])

  useEffect(() => {
    if (!companyMenuOpen) return undefined
    const handlePointer = (e) => {
      if (companyPickerRef.current && !companyPickerRef.current.contains(e.target)) {
        setCompanyMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointer)
    const timer = window.setTimeout(() => companySearchRef.current?.focus(), 10)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      window.clearTimeout(timer)
    }
  }, [companyMenuOpen])

  // Load organization companies for searchable dropdown
  useEffect(() => {
    let active = true
    ;(async () => {
      setCompaniesLoading(true)
      try {
        const res = await superAdminService.getCompanies({ pageSize: 200 })
        if (!active) return
        const items = Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : []
        const orgs = items.filter((c) => String(c.type || '').trim().toLowerCase() !== 'individual')
        setCompanies(orgs.length > 0 ? orgs : items)
      } catch {
        if (active) setCompanies([])
      } finally {
        if (active) setCompaniesLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const loadAssignedUsers = useCallback(async () => {
    if (!roleName) return
    assignedSeqRef.current += 1
    const seq = assignedSeqRef.current
    setAssignedLoading(true)
    setAssignedError('')
    try {
      const res = await superAdminService.getUsers({ role: roleName, page: 1, pageSize: 200 })
      if (seq !== assignedSeqRef.current) return
      setAssignedUsers(Array.isArray(res?.items) ? res.items : [])
    } catch (err) {
      if (seq !== assignedSeqRef.current) return
      setAssignedUsers([])
      setAssignedError(getFriendlyStatusError(err, 'Unable to load assigned users.'))
    } finally {
      if (seq === assignedSeqRef.current) setAssignedLoading(false)
    }
  }, [roleName])

  useEffect(() => {
    if (!roleName) return undefined
    let active = true
    ;(async () => {
      assignedSeqRef.current += 1
      const seq = assignedSeqRef.current
      setAssignedLoading(true)
      setAssignedError('')
      try {
        const res = await superAdminService.getUsers({ role: roleName, page: 1, pageSize: 200 })
        if (!active || seq !== assignedSeqRef.current) return
        setAssignedUsers(Array.isArray(res?.items) ? res.items : [])
      } catch (err) {
        if (!active || seq !== assignedSeqRef.current) return
        setAssignedUsers([])
        setAssignedError(getFriendlyStatusError(err, 'Unable to load assigned users.'))
      } finally {
        if (active && seq === assignedSeqRef.current) setAssignedLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [roleName])

  const loadUsersPool = useCallback(async () => {
    poolSeqRef.current += 1
    const seq = poolSeqRef.current
    setPoolLoading(true)
    setPoolError('')
    try {
      const res = await superAdminService.getUsers({ page: 1, pageSize: 200 })
      if (seq !== poolSeqRef.current) return
      setAllUsersPool(Array.isArray(res?.items) ? res.items : [])
      setPoolLoaded(true)
    } catch (err) {
      if (seq !== poolSeqRef.current) return
      setPoolError(getFriendlyStatusError(err, 'Unable to load users list.'))
    } finally {
      if (seq === poolSeqRef.current) setPoolLoading(false)
    }
  }, [])

  useEffect(() => {
    if (activeTab !== 'assign' || poolLoaded) return undefined
    let active = true
    ;(async () => {
      poolSeqRef.current += 1
      const seq = poolSeqRef.current
      setPoolLoading(true)
      setPoolError('')
      try {
        const res = await superAdminService.getUsers({ page: 1, pageSize: 200 })
        if (!active || seq !== poolSeqRef.current) return
        setAllUsersPool(Array.isArray(res?.items) ? res.items : [])
        setPoolLoaded(true)
      } catch (err) {
        if (!active || seq !== poolSeqRef.current) return
        setPoolError(getFriendlyStatusError(err, 'Unable to load users list.'))
      } finally {
        if (active && seq === poolSeqRef.current) setPoolLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [activeTab, poolLoaded])

  const matchesScopeAndCompany = (u, scope, companyId) => {
    const uType = String(u.accountType || '').trim().toLowerCase()
    const hasCompanyId = u.companyId != null && Number(u.companyId) > 0
    if (scope === 'individual') {
      return uType === 'individual' && !hasCompanyId
    }
    if (scope === 'company') {
      if (!hasCompanyId) return false
      if (companyId) return String(u.companyId) === String(companyId)
      return true
    }
    // 'all'
    if (companyId) return String(u.companyId) === String(companyId)
    return true
  }

  const matchesSearch = (u, query) => {
    const q = String(query || '').trim().toLowerCase()
    if (!q) return true
    const qDigits = q.replace(/[^\d]/g, '')
    const mDigits = String(u.mobile || '').replace(/[^\d]/g, '')
    return (
      String(u.name || '').toLowerCase().includes(q) ||
      String(u.email || '').toLowerCase().includes(q) ||
      String(u.companyName || '').toLowerCase().includes(q) ||
      String(u.mobile || '').toLowerCase().includes(q) ||
      (qDigits.length >= 3 && mDigits.includes(qDigits))
    )
  }

  const filteredAssigned = useMemo(
    () =>
      assignedUsers.filter(
        (u) =>
          matchesScopeAndCompany(u, assignedScope, assignedCompanyId) &&
          matchesSearch(u, assignedSearch)
      ),
    [assignedUsers, assignedScope, assignedCompanyId, assignedSearch]
  )

  const filteredCandidates = useMemo(
    () =>
      allUsersPool.filter((u) => {
        // Exclude users already assigned to the selected role
        if (String(u.role || '').trim().toLowerCase() === roleName.trim().toLowerCase()) {
          return false
        }
        if (!matchesScopeAndCompany(u, assignScope, assignCompanyId)) return false
        if (assignRoleFilter !== 'All' && String(u.role || '').toLowerCase() !== assignRoleFilter.toLowerCase()) {
          return false
        }
        return matchesSearch(u, assignSearch)
      }),
    [allUsersPool, roleName, assignScope, assignCompanyId, assignRoleFilter, assignSearch]
  )

  const getIneligibilityReason = (u) => {
    if (!isRoleActive) return 'Target role is inactive'
    if (String(u.role || '').trim().toLowerCase() === roleName.trim().toLowerCase()) {
      return `Already assigned to ${displayName}`
    }
    if (String(u.status || '').trim().toLowerCase() !== 'active') {
      return 'Account is inactive'
    }
    return ''
  }

  // Checkbox toggle ONLY updates temporary frontend state (NO API call!)
  const toggleUserCheckbox = (user) => {
    if (saving || getIneligibilityReason(user)) return
    setShowUnsavedClose(false)
    setSelectedMap((prev) => {
      const next = new Map(prev)
      if (next.has(user.id)) next.delete(user.id)
      else next.set(user.id, user)
      return next
    })
  }

  const handleCancelUnsaved = () => {
    if (saving) return
    setSelectedMap(new Map())
    setFailedResults([])
    setShowUnsavedClose(false)
    setShowConfirm(false)
  }

  // Execute ONLY explicitly selected user IDs via PUT /api/v1/super-admin/users/{id}
  const executeConfirmedAssignment = async (targets) => {
    if (!targets.length || saving || !isRoleActive) return
    setSaving(true)
    setShowConfirm(false)
    setFailedResults([])

    const successes = []
    const failures = []

    for (let i = 0; i < targets.length; i += CONCURRENCY_LIMIT) {
      const slice = targets.slice(i, i + CONCURRENCY_LIMIT)
      const results = await Promise.allSettled(
        slice.map((u) =>
          superAdminService.updateUser(u.id, {
            name: u.name,
            email: u.email,
            mobile: u.mobile,
            altContact: u.altContact || '',
            role: roleName,
            ...(u.companyId ? { companyId: Number(u.companyId) } : {}),
          })
        )
      )
      results.forEach((res, idx) => {
        const user = slice[idx]
        if (res.status === 'fulfilled') successes.push(user)
        else failures.push({ user, error: getFriendlyStatusError(res.reason, 'Assignment failed.') })
      })
    }

    // Clear only succeeded users; keep failed users selected for retry
    setSelectedMap(() => {
      const next = new Map()
      failures.forEach(({ user }) => next.set(user.id, user))
      return next
    })
    setFailedResults(failures)

    if (successes.length > 0) {
      await Promise.all([loadAssignedUsers(), loadUsersPool(), onRolesChanged?.()])
    }

    if (failures.length === 0) {
      onShowToast?.({
        variant: 'success',
        title: 'Users assigned successfully!',
        message: `${successes.length} ${successes.length === 1 ? 'user' : 'users'} assigned to ${displayName}. Unselected users remain unchanged.`,
      })
      setActiveTab('assigned')
    } else if (successes.length > 0) {
      onShowToast?.({
        variant: 'warning',
        title: 'Partial assignment completed',
        message: `${successes.length} assigned successfully. ${failures.length} failed — retry failed users below.`,
      })
    } else {
      onShowToast?.({
        variant: 'error',
        title: 'Assignment failed',
        message: `${failures.length} ${failures.length === 1 ? 'user' : 'users'} could not be updated.`,
      })
    }

    setSaving(false)
  }

  const handleSingleChangeRole = async (user, nextRole) => {
    await superAdminService.updateUser(user.id, {
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      altContact: user.altContact || '',
      role: nextRole,
      ...(user.companyId ? { companyId: Number(user.companyId) } : {}),
    })
    setChangeRoleUser(null)
    await Promise.all([
      loadAssignedUsers(),
      poolLoaded ? loadUsersPool() : Promise.resolve(),
      onRolesChanged?.(),
    ])
    onShowToast?.({
      variant: 'success',
      title: 'User role updated!',
      message: `${user.name} moved to ${formatRoleDisplayName(nextRole)}. Other users remain unaffected.`,
    })
  }

  const handleUserPermsSaved = (user, count) => {
    setUserPermsTarget(null)
    onShowToast?.({
      variant: 'success',
      title: 'User permissions saved!',
      message: `Saved ${count} direct override(s) only for ${user.name}. Shared ${displayName} permissions remain unchanged.`,
    })
  }

  const filteredCompanies = useMemo(() => {
    const q = companyQuery.trim().toLowerCase()
    if (!q) return companies
    return companies.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.code || '').toLowerCase().includes(q)
    )
  }, [companies, companyQuery])

  const activeScope = activeTab === 'assigned' ? assignedScope : assignScope
  const activeCompanyId = activeTab === 'assigned' ? assignedCompanyId : assignCompanyId
  const selectedCompanyObj = companies.find((c) => String(c.id) === String(activeCompanyId)) || null
  const activeRoleOptions = allRoles.filter((r) => r?.isActive !== false)
  const hasPrimarySelected = selectedUsers.some(isPrimaryAdminUser)

  const handleSelectCompanyOption = (compId) => {
    if (activeTab === 'assigned') {
      setAssignedCompanyId(compId)
    } else {
      setAssignCompanyId(compId)
      setSelectedMap(new Map())
      setShowUnsavedClose(false)
    }
    setCompanyMenuOpen(false)
    setCompanyQuery('')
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
        className="sa-submod-drawer sa-assigned-users-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-assigned-users-title"
      >
        <div className="sa-submod-drawer-header">
          <div className="sa-mod-detail-head">
            <span className="sa-mod-icon-badge" aria-hidden="true">
              <Users size={18} />
            </span>
            <div>
              <h3 id="sa-assigned-users-title" className="sa-submod-drawer-title">
                Manage Users
              </h3>
              <span className="sa-mod-key-code">
                Role: {displayName} · Assigned: {assignedLoading ? roleUserCount : assignedUsers.length}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={attemptClose}
            disabled={saving}
            aria-label="Close manage users drawer"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        {/* Preserved Two Tabs: Assigned Users | Assign Users */}
        <div className="sa-mru-tabs" role="tablist" aria-label="Manage users tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assigned'}
            className={`sa-mru-tab${activeTab === 'assigned' ? ' active' : ''}`}
            onClick={() => {
              setCompanyMenuOpen(false)
              setActiveTab('assigned')
            }}
            disabled={saving}
          >
            <Users size={14} aria-hidden="true" />
            <span>Assigned Users ({assignedLoading ? roleUserCount : assignedUsers.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assign'}
            className={`sa-mru-tab${activeTab === 'assign' ? ' active' : ''}`}
            onClick={() => {
              setCompanyMenuOpen(false)
              setActiveTab('assign')
            }}
            disabled={saving || !isRoleActive || !canManageRoles}
          >
            <UserPlus size={14} aria-hidden="true" />
            <span>Assign Users</span>
          </button>
        </div>

        <div className="sa-submod-drawer-body">
          {showUnsavedClose && (
            <div className="sa-feedback-banner error" role="alert">
              <span>
                You have {selectedCount} unsaved {selectedCount === 1 ? 'selection' : 'selections'}.
                Discard and close?
              </span>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="sa-btn-secondary sa-btn-sm"
                  onClick={() => setShowUnsavedClose(false)}
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  className="sa-btn-danger sa-btn-sm"
                  onClick={() => onClose?.()}
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* Account Type Filter Pills: All Accounts | Company Accounts | Individual Accounts */}
          <div className="sa-mru-filter-bar">
            <div className="sa-mru-scope-pills" role="group" aria-label="Account type filter">
              {[
                { id: 'all', label: 'All Accounts' },
                { id: 'company', label: 'Company Accounts' },
                { id: 'individual', label: 'Individual Accounts' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`sa-mru-scope-pill${activeScope === opt.id ? ' active' : ''}`}
                  onClick={() => {
                    if (activeTab === 'assigned') {
                      setAssignedScope(opt.id)
                      if (opt.id === 'individual') setAssignedCompanyId('')
                    } else {
                      setAssignScope(opt.id)
                      if (opt.id === 'individual') setAssignCompanyId('')
                      setSelectedMap(new Map())
                      setShowUnsavedClose(false)
                    }
                    setCompanyMenuOpen(false)
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Searchable Company Dropdown (hidden when Individual Accounts selected) */}
            {activeScope !== 'individual' && (
              <div ref={companyPickerRef} className="sa-mod-combobox">
                <button
                  type="button"
                  className={`sa-mod-combobox-trigger${companyMenuOpen ? ' open' : ''}`}
                  style={{ height: 36, fontSize: 12.5 }}
                  aria-haspopup="listbox"
                  aria-expanded={companyMenuOpen}
                  disabled={companiesLoading}
                  onClick={() => setCompanyMenuOpen((prev) => !prev)}
                >
                  <span className="sa-mod-combobox-value">
                    <Building2 size={13} aria-hidden="true" />
                    <span>
                      {selectedCompanyObj
                        ? `${selectedCompanyObj.name}${selectedCompanyObj.code ? ` (${selectedCompanyObj.code})` : ''}`
                        : companiesLoading
                          ? 'Loading companies...'
                          : 'All Companies'}
                    </span>
                  </span>
                  <ChevronDown size={13} className="sa-mod-combobox-chevron" aria-hidden="true" />
                </button>
                {companyMenuOpen && (
                  <div className="sa-mod-combobox-popover">
                    <div className="sa-mod-combobox-search">
                      <Search size={13} aria-hidden="true" />
                      <input
                        ref={companySearchRef}
                        type="text"
                        className="sa-mod-combobox-search-input"
                        placeholder="Search company name or code..."
                        value={companyQuery}
                        onChange={(e) => setCompanyQuery(e.target.value)}
                      />
                    </div>
                    <div className="sa-mod-combobox-list" role="listbox">
                      <button
                        type="button"
                        role="option"
                        aria-selected={!activeCompanyId}
                        className={`sa-mod-combobox-option${!activeCompanyId ? ' selected' : ''}`}
                        onClick={() => handleSelectCompanyOption('')}
                      >
                        <span className="sa-mod-combobox-option-name">All Companies</span>
                        {!activeCompanyId && <Check size={13} className="sa-mod-combobox-check" />}
                      </button>
                      {filteredCompanies.map((c) => {
                        const isSel = String(c.id) === String(activeCompanyId)
                        return (
                          <button
                            key={c.id}
                            type="button"
                            role="option"
                            aria-selected={isSel}
                            className={`sa-mod-combobox-option${isSel ? ' selected' : ''}`}
                            onClick={() => handleSelectCompanyOption(String(c.id))}
                          >
                            <div className="sa-mod-combobox-option-main">
                              <span className="sa-mod-combobox-option-name">{c.name}</span>
                              {c.code && <span className="sa-mod-code-pill">{c.code}</span>}
                            </div>
                            {isSel && <Check size={13} className="sa-mod-combobox-check" />}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Search by name, email, or mobile */}
            <div className="sa-mru-filter-row">
              <div className="sa-assigned-search-wrap" style={{ flex: 1 }}>
                <Search size={14} className="sa-search-icon" aria-hidden="true" />
                <input
                  type="search"
                  className="sa-search sa-assigned-search-input"
                  placeholder="Search name, email, or mobile..."
                  aria-label="Search users"
                  value={activeTab === 'assigned' ? assignedSearch : assignSearch}
                  onChange={(e) =>
                    activeTab === 'assigned'
                      ? setAssignedSearch(e.target.value)
                      : setAssignSearch(e.target.value)
                  }
                />
              </div>
              {activeTab === 'assign' && (
                <select
                  className="sa-select sa-mru-select"
                  style={{ flex: '0 0 135px' }}
                  value={assignRoleFilter}
                  onChange={(e) => setAssignRoleFilter(e.target.value)}
                  aria-label="Filter by current role"
                >
                  <option value="All">All Roles</option>
                  {allRoles.map((r) => (
                    <option key={r.name} value={r.name}>
                      {formatRoleDisplayName(r.name)}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={activeTab === 'assigned' ? loadAssignedUsers : loadUsersPool}
                disabled={activeTab === 'assigned' ? assignedLoading : poolLoading}
                aria-label="Refresh users"
                title="Refresh"
              >
                <RefreshCw
                  size={13}
                  className={(activeTab === 'assigned' ? assignedLoading : poolLoading) ? 'sa-spin' : ''}
                />
              </button>
            </div>
          </div>

          {activeTab === 'assigned' ? (
            <>
              {assignedLoading ? (
                <div className="sa-empty-state">
                  <strong>Loading assigned users...</strong>
                  <span>Fetching users assigned to {displayName}.</span>
                </div>
              ) : assignedError ? (
                <div className="sa-empty-state" role="alert">
                  <strong>Unable to load assigned users</strong>
                  <span style={{ display: 'block', marginBottom: 10 }}>{assignedError}</span>
                  <button type="button" className="sa-btn-accent sa-btn-sm" onClick={loadAssignedUsers}>
                    Retry
                  </button>
                </div>
              ) : filteredAssigned.length === 0 ? (
                <div className="sa-empty-state">
                  <strong>
                    {assignedUsers.length === 0
                      ? 'No users assigned to this role'
                      : 'No matching users found'}
                  </strong>
                  <span>
                    {assignedUsers.length === 0 && isRoleActive && canManageRoles
                      ? 'Switch to Assign Users to select and assign users.'
                      : 'Try adjusting your filters or search text.'}
                  </span>
                </div>
              ) : (
                <div className="sa-submod-list" role="list" aria-label={`Users assigned to ${displayName}`}>
                  {filteredAssigned.map((u) => {
                    const compInfo = resolveUserCompanyDisplay(u, companies)
                    return (
                      <div key={u.id} role="listitem" className="sa-assigned-user-card">
                        <div className="sa-assigned-user-top">
                          <div className="sa-usr-name-cell">
                            <strong className="sa-assigned-user-name">{u.name}</strong>
                            {isPrimaryAdminUser(u) && <span className="sa-primary-tag">Primary Admin</span>}
                          </div>
                          <span className={`sa-status ${getUserStatusBadgeClass(u.status)}`}>
                            {u.status}
                          </span>
                        </div>
                        <div className="sa-assigned-user-meta">
                          <span className="sa-assigned-meta-row">
                            <Building2 size={12} aria-hidden="true" />
                            <span>{compInfo.label}</span>
                          </span>
                          <span className="sa-assigned-meta-row">
                            <Mail size={12} aria-hidden="true" />
                            <span>{u.email || '—'}</span>
                          </span>
                          <span className="sa-assigned-meta-row">
                            <Phone size={12} aria-hidden="true" />
                            <span>{formatMobileDisplay(u.mobile)}</span>
                          </span>
                        </div>
                        <div className="sa-assigned-user-foot">
                          <span className="sa-status sa-status-info">{formatRoleDisplayName(u.role)}</span>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {canManageRoles && activeRoleOptions.length > 1 && (
                              <button
                                type="button"
                                className="sa-btn-secondary sa-btn-sm"
                                onClick={() => setChangeRoleUser(u)}
                              >
                                <ShieldCheck size={12} aria-hidden="true" />
                                <span>Change Role</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="sa-btn-secondary sa-btn-sm"
                              onClick={() => setUserPermsTarget(u)}
                            >
                              <Shield size={12} aria-hidden="true" />
                              <span>Permissions</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          ) : (
            /* ─── Assign Users Tab (Manual Checkbox Selection ONLY) ─────────── */
            <>
              {failedResults.length > 0 && (
                <div className="sa-feedback-banner error" role="alert">
                  <span>
                    <strong>{failedResults.length}</strong> assignment(s) failed. Retry only failed users.
                  </span>
                  <button
                    type="button"
                    className="sa-btn-secondary sa-btn-sm"
                    onClick={() => executeConfirmedAssignment(failedResults.map((f) => f.user))}
                    disabled={saving}
                  >
                    Retry Failed
                  </button>
                </div>
              )}

              {poolLoading ? (
                <div className="sa-empty-state">
                  <strong>Loading eligible users...</strong>
                  <span>Fetching user accounts from server.</span>
                </div>
              ) : poolError ? (
                <div className="sa-empty-state" role="alert">
                  <strong>Unable to load users</strong>
                  <span style={{ display: 'block', marginBottom: 10 }}>{poolError}</span>
                  <button type="button" className="sa-btn-accent sa-btn-sm" onClick={loadUsersPool}>
                    Retry
                  </button>
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div className="sa-empty-state">
                  <strong>No matching users found</strong>
                  <span>Try changing your account type, company, role, or search filters.</span>
                </div>
              ) : (
                <div className="sa-submod-list" role="list" aria-label="Select users to assign">
                  {filteredCandidates.map((u) => {
                    const reason = getIneligibilityReason(u)
                    const isDisabled = Boolean(reason)
                    const isChecked = selectedMap.has(u.id)
                    const compInfo = resolveUserCompanyDisplay(u, companies)
                    return (
                      <label
                        key={u.id}
                        role="listitem"
                        className={`sa-assigned-user-card sa-mru-pick-card${isChecked ? ' selected' : ''}${isDisabled ? ' disabled' : ''}`}
                      >
                        <div className="sa-assigned-user-top">
                          <div className="sa-mru-pick-left">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isDisabled || saving}
                              onChange={() => toggleUserCheckbox(u)}
                              aria-label={`Select ${u.name}`}
                            />
                            <strong className="sa-assigned-user-name">{u.name}</strong>
                            {isPrimaryAdminUser(u) && <span className="sa-primary-tag">Primary Admin</span>}
                          </div>
                          <span className={`sa-status ${getUserStatusBadgeClass(u.status)}`}>
                            {u.status}
                          </span>
                        </div>
                        <div className="sa-assigned-user-meta sa-mru-pick-meta">
                          <span className="sa-assigned-meta-row">
                            <Building2 size={12} aria-hidden="true" />
                            <span>{compInfo.label}</span>
                          </span>
                          <span className="sa-assigned-meta-row">
                            <Mail size={12} aria-hidden="true" />
                            <span>{u.email || '—'}</span>
                          </span>
                          <div className="sa-assigned-user-foot">
                            <span className="sa-status sa-status-info">{formatRoleDisplayName(u.role)}</span>
                            {reason && <span className="sa-mru-reason">{reason}</span>}
                          </div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer (visible while scrolling) */}
        <div className="sa-submod-drawer-footer sa-assigned-drawer-footer">
          {activeTab === 'assign' ? (
            <>
              <span className="sa-mru-selected-count">
                <strong>{selectedCount}</strong> {selectedCount === 1 ? 'User' : 'Users'} Selected
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="sa-btn-secondary"
                  onClick={handleCancelUnsaved}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="sa-btn-accent"
                  disabled={selectedCount === 0 || saving || !isRoleActive}
                  onClick={() => setShowConfirm(true)}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>{saving ? 'Assigning...' : 'Save & Assign'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="sa-mod-key-code">Role members</span>
              <button type="button" className="sa-btn-secondary" onClick={attemptClose}>
                Close
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Confirmation Modal (ONLY fires API on Confirm) */}
      {showConfirm && (
        <div
          className="sa-modal-backdrop"
          style={{ zIndex: 145 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setShowConfirm(false)
          }}
        >
          <div className="sa-modal" role="dialog" aria-modal="true" aria-labelledby="sa-mru-confirm-title">
            <div className="sa-modal-header">
              <h3 id="sa-mru-confirm-title">
                Assign {displayName} to {selectedCount} Selected {selectedCount === 1 ? 'User' : 'Users'}?
              </h3>
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={() => setShowConfirm(false)}
                disabled={saving}
                aria-label="Close confirmation"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="sa-modal-body sa-modal-body-scroll">
              <div className="sa-notice-inline" style={{ marginBottom: 12 }}>
                AGRIMAN uses a single-role model per user. Each selected user’s previous role will be{' '}
                <strong>replaced</strong> with <strong>{displayName}</strong>. Unselected users and shared
                role permissions remain completely unchanged.
              </div>
              {hasPrimarySelected && (
                <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 12 }}>
                  <span>
                    One or more selected users are Primary Admins (Farm Owner). Verify another active administrator remains for their company.
                  </span>
                </div>
              )}
              <div className="sa-table-wrap">
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Account Type</th>
                      <th>Company</th>
                      <th>Current Role</th>
                      <th>New Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedUsers.map((u) => {
                      const compInfo = resolveUserCompanyDisplay(u, companies)
                      return (
                        <tr key={u.id}>
                          <td><strong>{u.name}</strong></td>
                          <td>{compInfo.isIndividual ? 'Individual' : 'Company'}</td>
                          <td>{compInfo.label}</td>
                          <td><span className="sa-status sa-status-warning">{formatRoleDisplayName(u.role)}</span></td>
                          <td><span className="sa-status sa-status-success">{displayName}</span></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="sa-modal-footer">
              <button
                type="button"
                className="sa-btn-secondary"
                onClick={() => setShowConfirm(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="sa-btn-accent"
                onClick={() => executeConfirmedAssignment(selectedUsers)}
                disabled={saving}
              >
                {saving ? 'Assigning...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {changeRoleUser && (
        <ChangeRoleModal
          user={changeRoleUser}
          roles={activeRoleOptions}
          companyLabel={resolveUserCompanyDisplay(changeRoleUser, companies).label}
          isLive
          onClose={() => setChangeRoleUser(null)}
          onConfirm={handleSingleChangeRole}
        />
      )}

      {userPermsTarget && (
        <UserPermissionsModal
          user={userPermsTarget}
          companyLabel={resolveUserCompanyDisplay(userPermsTarget, companies).label}
          modules={modules}
          onClose={() => setUserPermsTarget(null)}
          onSaved={handleUserPermsSaved}
        />
      )}
    </div>
  )
}
