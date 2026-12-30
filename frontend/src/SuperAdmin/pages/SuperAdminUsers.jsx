import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users as UsersIcon,
  X,
} from 'lucide-react'
import TableActionMenu from '../../components/TableActionMenu.jsx'
import SaveToast from '../../components/SaveToast.jsx'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import AddUserModal from '../components/AddUserModal.jsx'
import UserDetailModal from '../components/UserDetailModal.jsx'
import ChangeRoleModal from '../components/ChangeRoleModal.jsx'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import { USER_ROLES } from '../data/superAdminDemoData.js'
import { useSuperAdminPreview } from '../SuperAdminPreviewContext.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import {
  computeUserKpis,
  extractRolesList,
  filterUsersLocal,
  formatMobileDisplay,
  formatUserDateTime,
  getFriendlyStatusError,
  getUserStatusBadgeClass,
  isPrimaryAdminUser,
  resolveUserCompanyDisplay,
} from '../superAdminUserUtils.js'

const PAGE_SIZE_OPTIONS = [10, 20, 50]

export default function SuperAdminUsers({ initialCompanyId = 'All' }) {
  const isLive = hasSuperAdminToken()
  const preview = useSuperAdminPreview()

  // Live API state
  const [liveUsers, setLiveUsers] = useState([])
  const [liveTotalCount, setLiveTotalCount] = useState(0)
  const [liveCompanies, setLiveCompanies] = useState([])
  const [liveRoles, setLiveRoles] = useState([])
  const [rolesLoading, setRolesLoading] = useState(isLive)
  const [rolesError, setRolesError] = useState('')
  const [summaryUsers, setSummaryUsers] = useState([])
  const [summaryTotalCount, setSummaryTotalCount] = useState(null)

  const [loading, setLoading] = useState(isLive)
  const [refreshing, setRefreshing] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(!isLive)
  const [loadError, setLoadError] = useState('')
  const [statusUpdating, setStatusUpdating] = useState(false)

  // Filters & pagination
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [companyFilter, setCompanyFilter] = useState(() =>
    initialCompanyId ? String(initialCompanyId) : 'All'
  )
  const [roleFilter, setRoleFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Modals & toast
  const [showAddModal, setShowAddModal] = useState(false)
  const [modal, setModal] = useState(null) // { mode: 'view' | 'edit', user }
  const [roleTarget, setRoleTarget] = useState(null) // user
  const [confirmTarget, setConfirmTarget] = useState(null) // user
  const [toast, setToast] = useState(null)

  const toastSeqRef = useRef(0)
  const usersReqSeqRef = useRef(0)

  const showToast = useCallback((nextToast) => {
    toastSeqRef.current += 1
    setToast({ id: toastSeqRef.current, ...nextToast })
  }, [])

  // Debounce search input for live server-side search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Load roles independently so Add/Edit/ChangeRole always get clear loading/error state
  const loadRoles = useCallback(async () => {
    if (!isLive) return
    setRolesLoading(true)
    setRolesError('')
    try {
      const rolesRes = await superAdminService.getRoles()
      const parsed = extractRolesList(rolesRes)
      setLiveRoles(parsed)
      if (parsed.length === 0) {
        setRolesError('No active roles were returned by the server.')
      }
    } catch (err) {
      setLiveRoles([])
      setRolesError(getFriendlyStatusError(err, 'Unable to load roles from server.'))
    } finally {
      setRolesLoading(false)
    }
  }, [isLive])

  // Load reference data (companies, roles, and unfiltered summary snapshot)
  const fetchReferenceData = useCallback(async () => {
    if (!isLive) return
    const [cmpResult, allUsrResult] = await Promise.allSettled([
      superAdminService.getCompanies({ pageSize: 200 }),
      superAdminService.getUsers({ page: 1, pageSize: 200 }),
      loadRoles(),
    ])
    if (cmpResult.status === 'fulfilled') {
      const cmpRes = cmpResult.value
      const cmpItems = Array.isArray(cmpRes?.items)
        ? cmpRes.items
        : Array.isArray(cmpRes)
          ? cmpRes
          : []
      setLiveCompanies(cmpItems)
    }
    if (allUsrResult.status === 'fulfilled') {
      const allUsrRes = allUsrResult.value
      const allItems = Array.isArray(allUsrRes?.items) ? allUsrRes.items : []
      setSummaryUsers(allItems)
      setSummaryTotalCount(
        typeof allUsrRes?.totalCount === 'number' ? allUsrRes.totalCount : allItems.length
      )
    }
  }, [isLive, loadRoles])

  // Fetch paginated / filtered users from server
  const fetchUsersPage = useCallback(
    async ({ targetPage = page, targetPageSize = pageSize, search = debouncedSearch } = {}) => {
      if (!isLive) return
      usersReqSeqRef.current += 1
      const reqSeq = usersReqSeqRef.current

      try {
        // Individual-only filter has no backend query parameter yet; fetch broad slice & filter accurately
        const isIndividualFilter = companyFilter === 'Individual'
        const params = {
          page: isIndividualFilter ? 1 : targetPage,
          pageSize: isIndividualFilter ? 200 : targetPageSize,
          ...(search ? { search } : {}),
          ...(companyFilter !== 'All' && !isIndividualFilter
            ? { companyId: Number(companyFilter) }
            : {}),
          ...(roleFilter !== 'All' ? { role: roleFilter } : {}),
          ...(statusFilter !== 'All' ? { status: statusFilter } : {}),
        }

        const res = await superAdminService.getUsers(params)
        if (reqSeq !== usersReqSeqRef.current) return

        const rawItems = Array.isArray(res?.items) ? res.items : []
        if (isIndividualFilter) {
          const onlyIndividual = filterUsersLocal(rawItems, {
            search,
            companyFilter: 'Individual',
            roleFilter,
            statusFilter,
          })
          const start = (targetPage - 1) * targetPageSize
          setLiveUsers(onlyIndividual.slice(start, start + targetPageSize))
          setLiveTotalCount(onlyIndividual.length)
        } else {
          setLiveUsers(rawItems)
          setLiveTotalCount(typeof res?.totalCount === 'number' ? res.totalCount : rawItems.length)
        }
        setHasLoaded(true)
        setLoadError('')
      } catch (err) {
        if (reqSeq !== usersReqSeqRef.current) return
        setLoadError(getFriendlyStatusError(err, 'Unable to load users from server.'))
      }
    },
    [isLive, page, pageSize, debouncedSearch, companyFilter, roleFilter, statusFilter]
  )

  // Initial load in live mode
  useEffect(() => {
    if (!isLive) return undefined
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        await Promise.all([fetchReferenceData(), fetchUsersPage({ targetPage: 1 })])
      } catch (err) {
        if (active) setLoadError(getFriendlyStatusError(err, 'Unable to load users data.'))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive])

  // Re-fetch when search / filters / pagination change after initial load
  useEffect(() => {
    if (!isLive || !hasLoaded) return
    fetchUsersPage()
  }, [isLive, hasLoaded, page, pageSize, debouncedSearch, companyFilter, roleFilter, statusFilter, fetchUsersPage])

  // Active data sources (live vs preview)
  const companies = isLive ? liveCompanies : preview.companies
  const roles = useMemo(
    () => (isLive ? liveRoles : extractRolesList(USER_ROLES)),
    [isLive, liveRoles]
  )

  // Preview mode filtered + paginated slice
  const previewFiltered = useMemo(() => {
    if (isLive) return []
    return filterUsersLocal(preview.users, {
      search: searchInput,
      companyFilter,
      roleFilter,
      statusFilter,
    })
  }, [isLive, preview.users, searchInput, companyFilter, roleFilter, statusFilter])

  const totalRecords = isLive ? liveTotalCount : previewFiltered.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))
  const safePage = Math.min(page, totalPages)

  const displayedUsers = useMemo(() => {
    if (isLive) return liveUsers
    const start = (safePage - 1) * pageSize
    return previewFiltered.slice(start, start + pageSize)
  }, [isLive, liveUsers, previewFiltered, safePage, pageSize])

  const kpis = useMemo(
    () =>
      computeUserKpis({
        isLive,
        loading,
        hasLoaded,
        loadError,
        allUsers: isLive ? summaryUsers : preview.users,
        totalCount: isLive ? summaryTotalCount : preview.users.length,
      }),
    [isLive, loading, hasLoaded, loadError, summaryUsers, summaryTotalCount, preview.users]
  )

  const hasActiveFilters = Boolean(
    searchInput.trim() || companyFilter !== 'All' || roleFilter !== 'All' || statusFilter !== 'All'
  )

  const handleClearFilters = () => {
    setSearchInput('')
    setDebouncedSearch('')
    setCompanyFilter('All')
    setRoleFilter('All')
    setStatusFilter('All')
    setPage(1)
  }

  const handleRefresh = async () => {
    if (!isLive || refreshing) return
    setRefreshing(true)
    try {
      await Promise.all([fetchReferenceData(), fetchUsersPage()])
      showToast({ variant: 'success', title: 'Users refreshed successfully!' })
    } catch (err) {
      const msg = getFriendlyStatusError(err, 'Unable to refresh users.')
      setLoadError(msg)
      showToast({ variant: 'error', title: 'Refresh failed', message: msg })
    } finally {
      setRefreshing(false)
    }
  }

  const handleAddUser = async (payload) => {
    if (isLive) {
      const created = await superAdminService.createUser(payload)
      setShowAddModal(false)
      await Promise.all([fetchReferenceData(), fetchUsersPage()])
      showToast({
        variant: 'success',
        title: 'User created successfully!',
        message: `${created?.name || payload.name} assigned as ${created?.role || payload.role}.`,
      })
      return
    }
    const created = await preview.addUser(payload)
    setShowAddModal(false)
    showToast({
      variant: 'success',
      title: 'User added (Preview)',
      message: `${created.name} added as ${created.role}.`,
    })
  }

  const handleSaveUser = async (id, updates) => {
    if (isLive) {
      await superAdminService.updateUser(id, updates)
      setModal(null)
      await Promise.all([fetchReferenceData(), fetchUsersPage()])
      showToast({
        variant: 'success',
        title: 'User updated successfully!',
        message: `Saved changes for ${updates.name}.`,
      })
      return
    }
    await preview.updateUser(id, updates)
    setModal(null)
    showToast({
      variant: 'success',
      title: 'User updated (Preview)',
      message: `Saved changes for ${updates.name}.`,
    })
  }

  const handleChangeRole = async (user, nextRole) => {
    const payload = {
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      altContact: user.altContact || '',
      role: nextRole,
      ...(user.companyId ? { companyId: Number(user.companyId) } : {}),
    }
    if (isLive) {
      await superAdminService.updateUser(user.id, payload)
      setRoleTarget(null)
      await Promise.all([fetchReferenceData(), fetchUsersPage()])
      showToast({
        variant: 'success',
        title: 'Role updated successfully!',
        message: `${user.name} is now assigned the ${nextRole} role.`,
      })
      return
    }
    await preview.updateUser(user.id, payload)
    setRoleTarget(null)
    showToast({
      variant: 'success',
      title: 'Role updated (Preview)',
      message: `${user.name} is now assigned the ${nextRole} role.`,
    })
  }

  const handleConfirmToggle = async () => {
    if (!confirmTarget || statusUpdating) return
    const isCurrentlyActive = confirmTarget.status === 'Active'
    const nextStatus = isCurrentlyActive ? 'Inactive' : 'Active'
    setStatusUpdating(true)
    try {
      if (isLive) {
        await superAdminService.updateUserStatus(confirmTarget.id, !isCurrentlyActive)
        await Promise.all([fetchReferenceData(), fetchUsersPage()])
        showToast({
          variant: 'success',
          title: `User ${isCurrentlyActive ? 'deactivated' : 'activated'} successfully!`,
          message: `${confirmTarget.name} is now ${nextStatus}.`,
        })
      } else {
        await preview.toggleUserStatus(confirmTarget.id, confirmTarget.status)
        showToast({
          variant: 'success',
          title: `User ${isCurrentlyActive ? 'deactivated' : 'activated'} (Preview)`,
          message: `${confirmTarget.name} is now ${nextStatus}.`,
        })
      }
      setConfirmTarget(null)
    } catch (err) {
      const msg = getFriendlyStatusError(err, 'Could not update user status.')
      showToast({ variant: 'error', title: 'Status update failed', message: msg })
      setConfirmTarget(null)
    } finally {
      setStatusUpdating(false)
    }
  }

  const confirmCompanyLabel = confirmTarget
    ? resolveUserCompanyDisplay(confirmTarget, companies).label
    : ''

  const showingFrom = totalRecords === 0 ? 0 : (safePage - 1) * pageSize + 1
  const showingTo = Math.min(totalRecords, safePage * pageSize)

  return (
    <div className="sa-users-page">
      <div className="sa-page-header sa-usr-page-header">
        <div className="sa-usr-header-left">
          <h1 className="sa-page-title">
            Users
            {!isLive && <DemoDataBadge />}
          </h1>
          <p className="sa-page-desc">
            Manage user accounts and access across companies.
          </p>
        </div>
        <div className="sa-page-actions sa-usr-header-actions">
          {isLive && (
            <button
              type="button"
              className="sa-btn-secondary"
              onClick={handleRefresh}
              disabled={loading || refreshing}
            >
              <RefreshCw size={14} className={refreshing ? 'sa-spin' : ''} aria-hidden="true" />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          )}
          <button
            type="button"
            className="sa-btn-accent"
            onClick={() => setShowAddModal(true)}
            disabled={isLive && loading && !hasLoaded}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {/* 4 Equal-Sized Summary KPI Cards (Global Totals) */}
      <div className="sa-kpi-grid sa-usr-kpi-grid" aria-label="User summary counts">
        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Users</span>
            <span className="sa-kpi-icon">
              <UsersIcon size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-total-users">
            {kpis.status === 'loading' ? <span className="sa-kpi-skeleton" /> : kpis.totalUsers}
          </div>
          <div className="sa-kpi-meta">All registered accounts</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Active Users</span>
            <span className="sa-kpi-icon">
              <UserCheck size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-active-users">
            {kpis.status === 'loading' ? <span className="sa-kpi-skeleton" /> : kpis.activeUsers}
          </div>
          <div className="sa-kpi-meta">
            {kpis.isComplete || kpis.status !== 'ready'
              ? 'Enabled login access'
              : 'Summary API required (>200)'}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Inactive Users</span>
            <span className="sa-kpi-icon sa-mod-kpi-icon-muted">
              <UserX size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-inactive-users">
            {kpis.status === 'loading' ? <span className="sa-kpi-skeleton" /> : kpis.inactiveUsers}
          </div>
          <div className="sa-kpi-meta">
            {kpis.isComplete || kpis.status !== 'ready'
              ? 'Deactivated accounts'
              : 'Summary API required (>200)'}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Primary Admins</span>
            <span className="sa-kpi-icon">
              <ShieldCheck size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-primary-admins">
            {kpis.status === 'loading' ? <span className="sa-kpi-skeleton" /> : kpis.primaryAdmins}
          </div>
          <div className="sa-kpi-meta">
            {kpis.isComplete || kpis.status !== 'ready'
              ? 'Farm Owner administrators'
              : 'Summary API required (>200)'}
          </div>
        </div>
      </div>

      {isLive && loadError && (
        <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 16 }}>
          <span>{loadError}</span>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={handleRefresh}>
            <RefreshCw size={13} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <div className="sa-card">
        <div className="sa-toolbar sa-usr-toolbar">
          <div className="sa-search-wrap sa-usr-search-wrap">
            <Search size={15} className="sa-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="sa-search"
              placeholder="Search name, company, email, or mobile..."
              aria-label="Search users"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            {searchInput && (
              <button
                type="button"
                className="sa-mod-clear-search"
                onClick={() => {
                  setSearchInput('')
                  setDebouncedSearch('')
                  setPage(1)
                }}
                aria-label="Clear search"
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="sa-usr-filters">
            <select
              className="sa-select"
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value)
                setPage(1)
              }}
              aria-label="Filter by company"
            >
              <option value="All">All Companies</option>
              <option value="Individual">Individual Accounts</option>
              {companies.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                  {c.code ? ` (${c.code})` : ''}
                </option>
              ))}
            </select>

            <select
              className="sa-select"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value)
                setPage(1)
              }}
              aria-label="Filter by role"
            >
              <option value="All">All Roles</option>
              {roles.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              className="sa-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              aria-label="Filter by status"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={handleClearFilters}
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>User Name</th>
                <th>Company</th>
                <th>Email</th>
                <th>Mobile Number</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last Login</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && !hasLoaded ? (
                <tr>
                  <td colSpan={8}>
                    <div className="sa-empty-state">
                      <strong>Loading users...</strong>
                      <span>Fetching registered user accounts from the server.</span>
                    </div>
                  </td>
                </tr>
              ) : displayedUsers.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <div className="sa-empty-state">
                      <strong>No users found</strong>
                      <span>
                        {loadError
                          ? 'Unable to load users due to a server error. Click Retry above.'
                          : hasActiveFilters
                            ? 'Try a different search word or clear your active filters.'
                            : 'No registered user accounts exist yet.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                displayedUsers.map((u) => {
                  const isActive = u.status === 'Active'
                  const companyInfo = resolveUserCompanyDisplay(u, companies)
                  const primaryAdmin = isPrimaryAdminUser(u)
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="sa-usr-name-cell">
                          <span className="sa-usr-truncate" title={u.name}>
                            <strong>{u.name}</strong>
                          </span>
                          {primaryAdmin && <span className="sa-primary-tag">Primary Admin</span>}
                        </div>
                        {u.userCode && <span className="sa-usr-code-sub">{u.userCode}</span>}
                      </td>
                      <td>
                        <span
                          className={`sa-usr-truncate${companyInfo.unavailable ? ' sa-usr-muted' : ''}`}
                          title={
                            companyInfo.unavailable
                              ? 'Company information unavailable for this account'
                              : `${companyInfo.label}${companyInfo.code ? ` (${companyInfo.code})` : ''}`
                          }
                        >
                          {companyInfo.label}
                        </span>
                      </td>
                      <td>
                        <span className="sa-usr-truncate sa-usr-email" title={u.email}>
                          {u.email || '—'}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatMobileDisplay(u.mobile)}</td>
                      <td>
                        <span className="sa-status sa-status-info">{u.role}</span>
                      </td>
                      <td>
                        <span className={`sa-status ${getUserStatusBadgeClass(u.status)}`}>
                          {u.status}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {formatUserDateTime(u.lastLogin, 'Never')}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <TableActionMenu
                          ariaLabel={`Actions for ${u.name}`}
                          items={[
                            {
                              label: 'View Details',
                              icon: 'view',
                              onClick: () => setModal({ mode: 'view', user: u }),
                            },
                            {
                              label: 'Edit User',
                              icon: 'edit',
                              onClick: () => setModal({ mode: 'edit', user: u }),
                            },
                            {
                              label: 'Change Role',
                              icon: <ShieldCheck size={14} aria-hidden="true" />,
                              onClick: () => setRoleTarget(u),
                            },
                            isActive
                              ? {
                                  label: 'Deactivate',
                                  icon: <Power size={14} aria-hidden="true" />,
                                  danger: true,
                                  onClick: () => setConfirmTarget(u),
                                }
                              : {
                                  label: 'Activate',
                                  icon: <Power size={14} aria-hidden="true" />,
                                  type: 'activate',
                                  success: true,
                                  onClick: () => setConfirmTarget(u),
                                },
                          ]}
                        />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="sa-usr-pagination">
          <div className="sa-usr-page-info">
            Showing <strong>{showingFrom}–{showingTo}</strong> of <strong>{totalRecords}</strong>{' '}
            {totalRecords === 1 ? 'user' : 'users'}
          </div>
          <div className="sa-usr-page-controls">
            <label className="sa-usr-pagesize-label" htmlFor="sa-usr-page-size">
              Rows
            </label>
            <select
              id="sa-usr-page-size"
              className="sa-select sa-usr-pagesize-select"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
            >
              {PAGE_SIZE_OPTIONS.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="sa-btn-secondary sa-btn-sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1 || loading}
              aria-label="Previous page"
            >
              <ChevronLeft size={14} aria-hidden="true" />
              <span>Previous</span>
            </button>
            <span className="sa-usr-page-indicator">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              className="sa-btn-secondary sa-btn-sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages || loading}
              aria-label="Next page"
            >
              <span>Next</span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {showAddModal && (
        <AddUserModal
          companies={companies}
          roles={roles}
          rolesLoading={isLive ? rolesLoading : false}
          rolesError={isLive ? rolesError : ''}
          onRetryRoles={loadRoles}
          onClose={() => setShowAddModal(false)}
          onConfirm={handleAddUser}
        />
      )}

      {modal && (
        <UserDetailModal
          user={modal.user}
          companies={companies}
          roles={roles}
          mode={modal.mode}
          onClose={() => setModal(null)}
          onSave={handleSaveUser}
        />
      )}

      {roleTarget && (
        <ChangeRoleModal
          user={roleTarget}
          roles={roles}
          companyLabel={resolveUserCompanyDisplay(roleTarget, companies).label}
          isLive={isLive}
          onClose={() => setRoleTarget(null)}
          onConfirm={handleChangeRole}
        />
      )}

      {confirmTarget && (
        <ConfirmActionModal
          title={confirmTarget.status === 'Active' ? 'Deactivate User?' : 'Activate User?'}
          message={
            confirmTarget.status === 'Active'
              ? `Are you sure you want to deactivate "${confirmTarget.name}" (${confirmCompanyLabel})? Current status: Active → Requested status: Inactive. This user will lose login access${isLive ? '.' : ' (preview only).'}`
              : `Are you sure you want to activate "${confirmTarget.name}" (${confirmCompanyLabel})? Current status: Inactive → Requested status: Active. This user will regain login access${isLive ? '.' : ' (preview only).'}`
          }
          confirmLabel={
            statusUpdating
              ? 'Updating...'
              : confirmTarget.status === 'Active'
                ? 'Deactivate'
                : 'Activate'
          }
          tone={confirmTarget.status === 'Active' ? 'danger' : 'success'}
          onConfirm={handleConfirmToggle}
          onCancel={() => !statusUpdating && setConfirmTarget(null)}
        />
      )}

      <SaveToast toast={toast} onDismiss={() => setToast(null)} duration={3500} />
    </div>
  )
}
