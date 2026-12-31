import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Blocks,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import superAdminService from '../../services/superAdminService.js'
import {
  buildCompanyFriendlyError,
  filterCompanyAuditLogs,
  formatCompanyDate,
  formatCompanyPhone,
  formatCompanyTimestamp,
  formatRegistrationType,
  normalizeAuditLogsList,
  normalizeCompanyUsersList,
  normalizeModulesList,
  summarizeCompanyRoles,
} from '../superAdminCompanyUtils.js'

const DRAWER_TABS = [
  { key: 'details', label: 'Company Details', icon: Building2 },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'roles', label: 'Roles & Permissions', icon: ShieldCheck },
  { key: 'modules', label: 'Module Access', icon: Blocks },
  { key: 'activity', label: 'Activity History', icon: Activity },
]

const USERS_PAGE_SIZE = 8

function getStatusBadgeClass(status) {
  const s = String(status || '').trim().toLowerCase()
  if (s === 'active') return 'sa-status-success'
  if (s === 'suspended') return 'sa-status-danger'
  return 'sa-status-warning'
}

function isUserActive(u) {
  if (typeof u?.isActive === 'boolean') return u.isActive
  const s = String(u?.status || '').trim().toLowerCase()
  return s === 'active'
}

function isPrimaryAdminUser(u, company) {
  if (u?.isPrimaryAdmin || u?.isPrimaryOwner) return true
  const ownerEmail = String(company?.email || '').trim().toLowerCase()
  const userEmail = String(u?.email || '').trim().toLowerCase()
  if (ownerEmail && userEmail && ownerEmail === userEmail) return true
  const ownerName = String(company?.ownerName || '').trim().toLowerCase()
  const userName = String(u?.name || u?.fullName || '').trim().toLowerCase()
  if (ownerName && userName && ownerName === userName) return true
  return false
}

export default function CompanyOverviewDrawer({
  company,
  initialTab = 'details',
  onClose,
  onEdit,
  onManageUsers,
  onManageModules,
}) {
  const [activeTab, setActiveTab] = useState(() =>
    DRAWER_TABS.some((t) => t.key === initialTab) ? initialTab : 'details'
  )
  const [reloadNonce, setReloadNonce] = useState(0)

  const [detailData, setDetailData] = useState(company)
  const [companyUsers, setCompanyUsers] = useState([])
  const [rolesCatalog, setRolesCatalog] = useState([])
  const [modulesList, setModulesList] = useState([])
  const [auditLogs, setAuditLogs] = useState([])

  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState({
    users: '',
    roles: '',
    modules: '',
    activity: '',
  })

  const [userSearch, setUserSearch] = useState('')
  const [userPage, setUserPage] = useState(1)

  const reqSeqRef = useRef(0)

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  useEffect(() => {
    if (!company?.id) return undefined
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    ;(async () => {
      const [detailRes, usersRes, rolesRes, modulesRes, auditRes] = await Promise.allSettled([
        superAdminService.getCompany(company.id),
        superAdminService.getCompanyUsers(company.id),
        superAdminService.getRoles(),
        superAdminService.getModules(company.id),
        superAdminService.getAuditLogs({ page: 1, pageSize: 100 }),
      ])

      if (reqSeqRef.current !== seq) return

      if (detailRes.status === 'fulfilled' && detailRes.value) {
        setDetailData((prev) => ({
          ...prev,
          ...detailRes.value,
        }))
      }

      const nextErrors = { users: '', roles: '', modules: '', activity: '' }

      if (usersRes.status === 'fulfilled') {
        setCompanyUsers(normalizeCompanyUsersList(usersRes.value))
      } else {
        nextErrors.users = buildCompanyFriendlyError(usersRes.reason, 'load')
      }

      if (rolesRes.status === 'fulfilled') {
        const rawRoles = Array.isArray(rolesRes.value?.roles)
          ? rolesRes.value.roles
          : Array.isArray(rolesRes.value)
            ? rolesRes.value
            : []
        setRolesCatalog(rawRoles)
      } else {
        nextErrors.roles = buildCompanyFriendlyError(rolesRes.reason, 'load')
      }

      if (modulesRes.status === 'fulfilled') {
        setModulesList(normalizeModulesList(modulesRes.value))
      } else {
        nextErrors.modules = buildCompanyFriendlyError(modulesRes.reason, 'load')
      }

      if (auditRes.status === 'fulfilled') {
        const allLogs = normalizeAuditLogsList(auditRes.value)
        const targetCompany =
          detailRes.status === 'fulfilled' && detailRes.value
            ? { ...company, ...detailRes.value }
            : company
        setAuditLogs(filterCompanyAuditLogs(allLogs, targetCompany))
      } else {
        nextErrors.activity = buildCompanyFriendlyError(auditRes.reason, 'load')
      }

      setErrors(nextErrors)
      setLoading(false)
    })()

    return () => {
      // Stale responses are discarded via reqSeqRef
    }
  }, [company, reloadNonce])

  const effectiveCompany = detailData || company
  const regType = formatRegistrationType(effectiveCompany?.type)

  const totalUsersCount = errors.users
    ? typeof effectiveCompany?.userCount === 'number'
      ? effectiveCompany.userCount
      : '—'
    : companyUsers.length

  const activeUsersCount = errors.users
    ? '—'
    : companyUsers.filter((u) => isUserActive(u)).length

  const roleSummaries = useMemo(
    () => summarizeCompanyRoles(companyUsers, rolesCatalog),
    [companyUsers, rolesCatalog]
  )

  const enabledModulesCount = errors.modules
    ? typeof effectiveCompany?.enabledModuleCount === 'number'
      ? effectiveCompany.enabledModuleCount
      : '—'
    : modulesList.filter((m) =>
        Boolean(m?.companyEnabled ?? m?.isEnabledForCompany ?? m?.isEnabled ?? m?.enabled)
      ).length

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    if (!q) return companyUsers
    return companyUsers.filter((u) => {
      const hay = [
        u?.name,
        u?.fullName,
        u?.email,
        u?.phone,
        u?.mobileNumber,
        u?.roleName,
        u?.role,
        ...(Array.isArray(u?.roles) ? u.roles : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [companyUsers, userSearch])

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PAGE_SIZE))
  const safeUserPage = Math.min(userPage, totalUserPages)
  const pagedUsers = filteredUsers.slice(
    (safeUserPage - 1) * USERS_PAGE_SIZE,
    safeUserPage * USERS_PAGE_SIZE
  )

  const handleRetry = () => {
    setLoading(true)
    setErrors({ users: '', roles: '', modules: '', activity: '' })
    setReloadNonce((n) => n + 1)
  }

  if (!company) return null

  return (
    <div
      className="sa-drawer-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <aside
        className="sa-drawer sa-cmp-overview-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-cmp-overview-title"
      >
        {/* Header */}
        <div className="sa-drawer-header sa-cmp-overview-header">
          <div className="sa-cmp-overview-title-block">
            <div className="sa-cmp-overview-heading-row">
              <h2 id="sa-cmp-overview-title" className="sa-drawer-title">
                {effectiveCompany.name}
              </h2>
              <span className="sa-mod-code-pill">{effectiveCompany.code}</span>
              <span className={`sa-status ${getStatusBadgeClass(effectiveCompany.status)}`}>
                {effectiveCompany.status}
              </span>
            </div>
            <div className="sa-cmp-overview-meta">
              <span>
                <UserCheck size={13} aria-hidden="true" />
                {effectiveCompany.ownerName || 'No Primary Admin'}
              </span>
              <span>•</span>
              <span>{regType}</span>
              <span>•</span>
              <span>Registered {formatCompanyDate(effectiveCompany.registrationDate)}</span>
            </div>
          </div>

          <div className="sa-cmp-overview-header-actions">
            <button
              type="button"
              className="sa-btn-secondary sa-btn-sm"
              onClick={handleRetry}
              disabled={loading}
              aria-label="Refresh company overview"
            >
              <RefreshCw size={13} className={loading ? 'sa-spin' : ''} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              className="sa-drawer-close"
              onClick={onClose}
              aria-label="Close company overview"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Metrics strip */}
        <div className="sa-cmp-overview-metrics" aria-label="Company summary metrics">
          <div className="sa-cmp-metric-tile">
            <span className="sa-cmp-metric-label">Total Users</span>
            <strong className="sa-cmp-metric-value">{loading ? '...' : totalUsersCount}</strong>
          </div>
          <div className="sa-cmp-metric-tile">
            <span className="sa-cmp-metric-label">Active Users</span>
            <strong className="sa-cmp-metric-value">{loading ? '...' : activeUsersCount}</strong>
          </div>
          <div className="sa-cmp-metric-tile">
            <span className="sa-cmp-metric-label">Assigned Roles</span>
            <strong className="sa-cmp-metric-value">
              {loading ? '...' : errors.users ? '—' : roleSummaries.length}
            </strong>
          </div>
          <div className="sa-cmp-metric-tile">
            <span className="sa-cmp-metric-label">Enabled Modules</span>
            <strong className="sa-cmp-metric-value">{loading ? '...' : enabledModulesCount}</strong>
          </div>
        </div>

        {/* Tabs */}
        <div className="sa-cmp-overview-tabs" role="tablist" aria-label="Company overview sections">
          {DRAWER_TABS.map((tab) => {
            const Icon = tab.icon
            const selected = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`sa-cmp-overview-tab ${selected ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* Body */}
        <div className="sa-drawer-body sa-cmp-overview-body">
          {activeTab === 'details' && (
            <div className="sa-cmp-overview-panel">
              <div className="sa-cmp-detail-grid">
                <div className="sa-cmp-detail-item">
                  <span className="sa-cmp-detail-label">Company / Account Name</span>
                  <strong className="sa-cmp-detail-val">{effectiveCompany.name || '—'}</strong>
                </div>
                <div className="sa-cmp-detail-item">
                  <span className="sa-cmp-detail-label">Company Code</span>
                  <span className="sa-mod-code-pill">{effectiveCompany.code || '—'}</span>
                </div>
                <div className="sa-cmp-detail-item">
                  <span className="sa-cmp-detail-label">Registration Type</span>
                  <span className="sa-cmp-detail-val">{regType}</span>
                </div>
                <div className="sa-cmp-detail-item">
                  <span className="sa-cmp-detail-label">Account Status</span>
                  <span className={`sa-status ${getStatusBadgeClass(effectiveCompany.status)}`}>
                    {effectiveCompany.status || '—'}
                  </span>
                </div>
                <div className="sa-cmp-detail-item">
                  <span className="sa-cmp-detail-label">Primary Farm Owner / Admin</span>
                  <span className="sa-cmp-detail-val">{effectiveCompany.ownerName || '—'}</span>
                </div>
                <div className="sa-cmp-detail-item">
                  <span className="sa-cmp-detail-label">Registration Date</span>
                  <span className="sa-cmp-detail-val">
                    {formatCompanyDate(effectiveCompany.registrationDate)}
                  </span>
                </div>
                <div className="sa-cmp-detail-item">
                  <span className="sa-cmp-detail-label">
                    <Mail size={12} aria-hidden="true" /> Email Address
                  </span>
                  <span className="sa-cmp-detail-val">{effectiveCompany.email || '—'}</span>
                </div>
                <div className="sa-cmp-detail-item">
                  <span className="sa-cmp-detail-label">
                    <Phone size={12} aria-hidden="true" /> Contact Number
                  </span>
                  <span className="sa-cmp-detail-val">
                    {formatCompanyPhone(effectiveCompany.phone)}
                  </span>
                </div>
                <div className="sa-cmp-detail-item sa-cmp-detail-span-2">
                  <span className="sa-cmp-detail-label">
                    <MapPin size={12} aria-hidden="true" /> Address
                  </span>
                  <span className="sa-cmp-detail-val">{effectiveCompany.address || '—'}</span>
                </div>
                {effectiveCompany.registrationNumber && (
                  <div className="sa-cmp-detail-item sa-cmp-detail-span-2">
                    <span className="sa-cmp-detail-label">Registration Number</span>
                    <span className="sa-cmp-detail-val">
                      {effectiveCompany.registrationNumber}
                    </span>
                  </div>
                )}
              </div>

              <div className="sa-cmp-overview-quick-actions">
                {onEdit && (
                  <button
                    type="button"
                    className="sa-btn-accent sa-btn-sm"
                    onClick={() => onEdit(effectiveCompany)}
                  >
                    <Pencil size={13} aria-hidden="true" />
                    <span>Edit Company</span>
                  </button>
                )}
                {onManageUsers && (
                  <button
                    type="button"
                    className="sa-btn-secondary sa-btn-sm"
                    onClick={() => onManageUsers(effectiveCompany.id)}
                  >
                    <Users size={13} aria-hidden="true" />
                    <span>Manage Users</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </button>
                )}
                {onManageModules && (
                  <button
                    type="button"
                    className="sa-btn-secondary sa-btn-sm"
                    onClick={() => onManageModules(effectiveCompany.id)}
                  >
                    <Blocks size={13} aria-hidden="true" />
                    <span>Manage Modules</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="sa-cmp-overview-panel">
              {loading ? (
                <div className="sa-empty-state">
                  <strong>Loading users...</strong>
                  <span>Fetching users assigned to {effectiveCompany.name}.</span>
                </div>
              ) : errors.users ? (
                <div className="sa-feedback-banner error" role="alert">
                  <span>{errors.users}</span>
                  <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={handleRetry}>
                    Retry
                  </button>
                </div>
              ) : (
                <>
                  <div className="sa-cmp-overview-toolbar">
                    <div className="sa-search-wrap" style={{ flex: 1 }}>
                      <Search size={14} className="sa-search-icon" aria-hidden="true" />
                      <input
                        type="search"
                        className="sa-search"
                        placeholder="Search users by name, email, phone, or role..."
                        value={userSearch}
                        onChange={(e) => {
                          setUserSearch(e.target.value)
                          setUserPage(1)
                        }}
                      />
                    </div>
                    <span className="sa-activity-meta">
                      {filteredUsers.length} {filteredUsers.length === 1 ? 'user' : 'users'}
                    </span>
                  </div>

                  {pagedUsers.length === 0 ? (
                    <div className="sa-empty-state">
                      <strong>No users found</strong>
                      <span>
                        {userSearch.trim()
                          ? 'No users match your search query in this company.'
                          : 'No login accounts are currently assigned to this company.'}
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="sa-cmp-overview-list">
                        {pagedUsers.map((u, idx) => {
                          const displayName = u.name || u.fullName || u.email || `User ${idx + 1}`
                          const roleLabel =
                            Array.isArray(u.roles) && u.roles.length > 0
                              ? u.roles.join(', ')
                              : u.roleName || u.role || 'Unassigned'
                          const active = isUserActive(u)
                          const primary = isPrimaryAdminUser(u, effectiveCompany)
                          return (
                            <div key={u.id || `${displayName}-${idx}`} className="sa-cmp-user-row">
                              <div className="sa-cmp-user-info">
                                <div className="sa-cmp-user-name-line">
                                  <strong>{displayName}</strong>
                                  {primary && (
                                    <span className="sa-cmp-primary-badge">Primary Admin</span>
                                  )}
                                </div>
                                <span className="sa-activity-meta">
                                  {u.email || '—'}
                                  {u.phone || u.mobileNumber
                                    ? ` • ${formatCompanyPhone(u.phone || u.mobileNumber)}`
                                    : ''}
                                </span>
                              </div>
                              <div className="sa-cmp-user-meta">
                                <span className="sa-mod-code-pill">{roleLabel}</span>
                                <span
                                  className={`sa-status ${
                                    active ? 'sa-status-success' : 'sa-status-warning'
                                  }`}
                                >
                                  {active ? 'Active' : 'Inactive'}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      {totalUserPages > 1 && (
                        <div className="sa-cmp-pagination" style={{ marginTop: 12 }}>
                          <span className="sa-activity-meta">
                            Page {safeUserPage} of {totalUserPages}
                          </span>
                          <div className="sa-cmp-pagination-btns">
                            <button
                              type="button"
                              className="sa-btn-secondary sa-btn-sm"
                              disabled={safeUserPage <= 1}
                              onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                            >
                              <ChevronLeft size={14} aria-hidden="true" />
                              <span>Prev</span>
                            </button>
                            <button
                              type="button"
                              className="sa-btn-secondary sa-btn-sm"
                              disabled={safeUserPage >= totalUserPages}
                              onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                            >
                              <span>Next</span>
                              <ChevronRight size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === 'roles' && (
            <div className="sa-cmp-overview-panel">
              {loading ? (
                <div className="sa-empty-state">
                  <strong>Loading roles summary...</strong>
                  <span>Summarizing roles assigned within {effectiveCompany.name}.</span>
                </div>
              ) : errors.users ? (
                <div className="sa-feedback-banner error" role="alert">
                  <span>{errors.users}</span>
                  <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={handleRetry}>
                    Retry
                  </button>
                </div>
              ) : roleSummaries.length === 0 ? (
                <div className="sa-empty-state">
                  <strong>No roles assigned yet</strong>
                  <span>Assign users to this company to see role coverage here.</span>
                </div>
              ) : (
                <>
                  {errors.roles && (
                    <div className="sa-feedback-banner warning" role="status" style={{ marginBottom: 12 }}>
                      <span>Role catalog metadata unavailable: {errors.roles}</span>
                    </div>
                  )}
                  <div className="sa-cmp-overview-list">
                    {roleSummaries.map((role) => (
                      <div key={role.roleKey} className="sa-cmp-role-row">
                        <div className="sa-cmp-user-info">
                          <div className="sa-cmp-user-name-line">
                            <strong>{role.displayName}</strong>
                            {role.isSystemRole && (
                              <span className="sa-cmp-type-badge company">System</span>
                            )}
                          </div>
                          <span className="sa-activity-meta">
                            {role.description ||
                              `Assigned to: ${role.users.slice(0, 4).join(', ')}${
                                role.users.length > 4 ? ` +${role.users.length - 4} more` : ''
                              }`}
                          </span>
                        </div>
                        <div className="sa-cmp-user-meta">
                          <span className="sa-mod-code-pill">
                            {role.userCount} {role.userCount === 1 ? 'user' : 'users'}
                          </span>
                          {role.permissionCount !== null && (
                            <span className="sa-activity-meta">
                              {role.permissionCount} permissions
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="sa-activity-meta" style={{ marginTop: 12 }}>
                    Read-only summary. Configure role permissions from Super Admin → Roles.
                  </p>
                </>
              )}
            </div>
          )}

          {activeTab === 'modules' && (
            <div className="sa-cmp-overview-panel">
              {loading ? (
                <div className="sa-empty-state">
                  <strong>Loading module access...</strong>
                  <span>Fetching module configuration for {effectiveCompany.name}.</span>
                </div>
              ) : errors.modules ? (
                <div className="sa-feedback-banner error" role="alert">
                  <span>{errors.modules}</span>
                  <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={handleRetry}>
                    Retry
                  </button>
                </div>
              ) : modulesList.length === 0 ? (
                <div className="sa-empty-state">
                  <strong>No module configuration returned</strong>
                  <span>No module entries were returned for this company.</span>
                </div>
              ) : (
                <>
                  {onManageModules && (
                    <div className="sa-cmp-overview-toolbar">
                      <span className="sa-activity-meta">
                        Read-only module access for {effectiveCompany.code}
                      </span>
                      <button
                        type="button"
                        className="sa-btn-accent sa-btn-sm"
                        onClick={() => onManageModules(effectiveCompany.id)}
                      >
                        <Blocks size={13} aria-hidden="true" />
                        <span>Manage Modules</span>
                      </button>
                    </div>
                  )}
                  <div className="sa-cmp-overview-modules-grid">
                    {modulesList.map((m) => {
                      const key = m.key || m.moduleKey || m.code || m.name
                      const enabled = Boolean(
                        m.companyEnabled ?? m.isEnabledForCompany ?? m.isEnabled ?? m.enabled
                      )
                      const globallyDisabled =
                        m.globallyEnabled === false || m.isGloballyEnabled === false
                      return (
                        <div key={key} className="sa-cmp-module-chip">
                          <div>
                            <strong>{m.name || m.displayName || key}</strong>
                            {globallyDisabled && (
                              <div className="sa-activity-meta">Disabled globally</div>
                            )}
                          </div>
                          <span
                            className={`sa-status ${
                              enabled && !globallyDisabled
                                ? 'sa-status-success'
                                : 'sa-status-warning'
                            }`}
                          >
                            {globallyDisabled ? 'Global Off' : enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'activity' && (
            <div className="sa-cmp-overview-panel">
              {loading ? (
                <div className="sa-empty-state">
                  <strong>Loading activity history...</strong>
                  <span>Fetching audit entries linked to {effectiveCompany.name}.</span>
                </div>
              ) : errors.activity ? (
                <div className="sa-feedback-banner error" role="alert">
                  <span>{errors.activity}</span>
                  <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={handleRetry}>
                    Retry
                  </button>
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="sa-empty-state">
                  <strong>No company activity found</strong>
                  <span>
                    No audit log entries matching {effectiveCompany.code} or {effectiveCompany.name}{' '}
                    were found in the latest 100 audit records.
                  </span>
                </div>
              ) : (
                <div className="sa-cmp-overview-list">
                  {auditLogs.map((log, idx) => (
                    <div key={log.id || `log-${idx}`} className="sa-cmp-activity-row">
                      <div className="sa-cmp-user-info">
                        <strong>{log.action || log.eventType || 'Audit Event'}</strong>
                        <span className="sa-activity-meta">
                          {log.description || log.details || log.message || '—'}
                        </span>
                        <span className="sa-activity-meta">
                          Actor: {log.actorName || log.userName || log.performedBy || 'System'}
                        </span>
                      </div>
                      <span className="sa-activity-meta" style={{ whiteSpace: 'nowrap' }}>
                        {formatCompanyTimestamp(log.timestamp || log.createdAt || log.date)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
