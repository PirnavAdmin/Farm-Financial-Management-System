import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Eye,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import TableActionMenu from '../../components/TableActionMenu.jsx'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import RoleFormModal from '../components/RoleFormModal.jsx'
import RoleDetailsModal from '../components/RoleDetailsModal.jsx'
import RolePermissionsDrawer from '../components/RolePermissionsDrawer.jsx'
import AssignedUsersDrawer from '../components/AssignedUsersDrawer.jsx'
import SaveToast from '../../components/SaveToast.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { PERMISSION_MODULES } from '../data/superAdminDemoData.js'
import {
  canCurrentUserManageRoles,
  canDeleteCustomRole,
  canEditRoleMetadata,
  cloneRolePermissions,
  formatRoleDisplayName,
  getCurrentSuperAdminSessionInfo,
  getRoleDescription,
  getRoleTypeLabel,
  hasAnyEnabledPermission,
  isPrimaryAdminRole,
  isProtectedSystemRole,
  isSystemRole,
  sanitizePermissionsForSave,
} from '../superAdminRoleUtils.js'

function normalizeRolesResponse(res) {
  const serverModules =
    Array.isArray(res?.modules) && res.modules.length > 0 ? res.modules : PERMISSION_MODULES
  const serverRoles = Array.isArray(res?.roles) ? res.roles : []

  const names = []
  const matrixMap = {}
  const list = []

  serverRoles.forEach((r) => {
    if (!r?.name) return
    const meta = {
      id: r.id,
      name: r.name,
      description: r.description || '',
      isActive: r.isActive !== false,
      userCount: typeof r.userCount === 'number' ? r.userCount : 0,
      isSystem: isSystemRole(r.name),
    }
    names.push(r.name)
    matrixMap[r.name] = cloneRolePermissions(r.permissions || {}, serverModules)
    list.push({ ...meta, permissions: matrixMap[r.name] })
  })

  return { serverModules, names, matrixMap, list }
}

export default function SuperAdminRoles() {
  const isLive = hasSuperAdminToken()
  const sessionInfo = getCurrentSuperAdminSessionInfo()

  const [modules, setModules] = useState([])
  const [rolesList, setRolesList] = useState([])
  const [roleNames, setRoleNames] = useState([])
  const [savedMatrix, setSavedMatrix] = useState({})

  const [loading, setLoading] = useState(isLive)
  const [refreshing, setRefreshing] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')

  // Search & Filters
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all') // 'all' | 'system' | 'custom'
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'active' | 'inactive'

  // Drawers & Modals
  const [permissionsRole, setPermissionsRole] = useState(null)
  const [assignedUsersRole, setAssignedUsersRole] = useState(null)
  const [detailsRole, setDetailsRole] = useState(null)
  const [roleModalState, setRoleModalState] = useState(null) // { mode: 'create' | 'edit', role }
  const [modalSubmitting, setModalSubmitting] = useState(false)
  const [roleToDelete, setRoleToDelete] = useState(null)
  const [deletingRole, setDeletingRole] = useState(false)
  const [roleStatusTarget, setRoleStatusTarget] = useState(null)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [createdRolePrompt, setCreatedRolePrompt] = useState(null)

  const [toast, setToast] = useState(null)
  const toastSeqRef = useRef(0)
  const reqSeqRef = useRef(0)

  const canManageRoles = canCurrentUserManageRoles(isLive, sessionInfo, hasLoaded)

  const showToast = ({ variant = 'success', title, message = '' }) => {
    toastSeqRef.current += 1
    setToast({ id: toastSeqRef.current, variant, title, message })
  }

  const applyData = (res) => {
    const { serverModules, names, matrixMap, list } = normalizeRolesResponse(res)
    setModules(serverModules)
    setRolesList(list)
    setRoleNames(names)
    setSavedMatrix(matrixMap)
  }

  const reloadRoles = async ({ notifyOnSuccess = false, showSpinner = false } = {}) => {
    if (!isLive) return
    reqSeqRef.current += 1
    const seq = reqSeqRef.current
    if (showSpinner) setRefreshing(true)
    else setLoading(true)
    setLoadError('')
    try {
      const res = await superAdminService.getRoles()
      if (seq !== reqSeqRef.current) return
      applyData(res)
      setHasLoaded(true)
      if (notifyOnSuccess) {
        showToast({ variant: 'success', title: 'Roles refreshed successfully!' })
      }
    } catch (err) {
      if (seq !== reqSeqRef.current) return
      const msg = err?.friendlyMessage || err?.message || 'Unable to load roles.'
      setLoadError(msg)
      if (notifyOnSuccess) {
        showToast({ variant: 'error', title: 'Refresh failed', message: msg })
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }

  useEffect(() => {
    if (!isLive) return undefined
    let active = true
    ;(async () => {
      reqSeqRef.current += 1
      const seq = reqSeqRef.current
      setLoading(true)
      setLoadError('')
      try {
        const res = await superAdminService.getRoles()
        if (!active || seq !== reqSeqRef.current) return
        const { serverModules, names, matrixMap, list } = normalizeRolesResponse(res)
        setModules(serverModules)
        setRolesList(list)
        setRoleNames(names)
        setSavedMatrix(matrixMap)
        setHasLoaded(true)
      } catch (err) {
        if (!active || seq !== reqSeqRef.current) return
        setLoadError(err?.friendlyMessage || err?.message || 'Unable to load roles.')
      } finally {
        if (active && seq === reqSeqRef.current) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [isLive])

  // Compact KPI summary counts (from full dynamic list)
  const kpis = useMemo(() => {
    if (loading && !hasLoaded) {
      return {
        loading: true,
        totalRoles: '...',
        activeRoles: '...',
        customRoles: '...',
        assignedUsers: '...',
      }
    }
    if (!isLive || (loadError && !hasLoaded)) {
      return {
        loading: false,
        totalRoles: '—',
        activeRoles: '—',
        customRoles: '—',
        assignedUsers: '—',
      }
    }
    return {
      loading: false,
      totalRoles: rolesList.length,
      activeRoles: rolesList.filter((r) => r.isActive).length,
      customRoles: rolesList.filter((r) => !r.isSystem).length,
      assignedUsers: rolesList.reduce((sum, r) => sum + (Number(r.userCount) || 0), 0),
    }
  }, [isLive, loading, hasLoaded, loadError, rolesList])

  // Filtered roles table rows
  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rolesList.filter((r) => {
      if (typeFilter === 'system' && !r.isSystem) return false
      if (typeFilter === 'custom' && r.isSystem) return false
      if (statusFilter === 'active' && !r.isActive) return false
      if (statusFilter === 'inactive' && r.isActive) return false
      if (!q) return true
      const displayName = formatRoleDisplayName(r.name).toLowerCase()
      const desc = getRoleDescription(r.name, r.description).toLowerCase()
      return displayName.includes(q) || desc.includes(q)
    })
  }, [rolesList, search, typeFilter, statusFilter])

  const hasFilters = Boolean(search.trim() || typeFilter !== 'all' || statusFilter !== 'all')

  const handleClearFilters = () => {
    setSearch('')
    setTypeFilter('all')
    setStatusFilter('all')
  }

  const handleSaveRolePermissions = async (targetRoleName, payloadPermissions) => {
    try {
      await superAdminService.replaceRolePermissions(targetRoleName, payloadPermissions)
      const committed = cloneRolePermissions(payloadPermissions, modules)
      setSavedMatrix((prev) => ({ ...prev, [targetRoleName]: committed }))
      setRolesList((prev) =>
        prev.map((r) => (r.name === targetRoleName ? { ...r, permissions: committed } : r))
      )
      showToast({ variant: 'success', title: 'Permissions saved successfully!' })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Failed to save permissions',
        message: err?.friendlyMessage || err?.message || 'Unable to save permissions.',
      })
      throw err
    }
  }

  const handleRoleFormSubmit = async ({ name, description, isActive, permissions }) => {
    if (!roleModalState || modalSubmitting) return
    setModalSubmitting(true)
    try {
      if (roleModalState.mode === 'create') {
        const created = await superAdminService.createRole({
          name,
          description: description || null,
          isActive,
        })
        const createdName = created?.name || name
        let permissionWarning = ''
        if (hasAnyEnabledPermission(permissions, modules)) {
          try {
            const payloadPerms = sanitizePermissionsForSave(permissions, {}, modules)
            await superAdminService.replaceRolePermissions(createdName, payloadPerms)
          } catch (permErr) {
            permissionWarning =
              permErr?.friendlyMessage || permErr?.message || 'Initial permissions could not be saved.'
          }
        }
        setRoleModalState(null)
        await reloadRoles()
        if (permissionWarning) {
          showToast({
            variant: 'warning',
            title: 'Role created with partial changes',
            message: permissionWarning,
          })
        } else {
          showToast({ variant: 'success', title: 'Role created successfully!' })
        }
        setCreatedRolePrompt({
          id: created?.id ?? createdName,
          name: createdName,
          description: description || '',
          isActive,
          userCount: 0,
          isSystem: false,
        })
      } else {
        const target = roleModalState.role
        await superAdminService.updateRole(target.id, {
          name,
          description: description ?? '',
          isActive,
        })
        setRoleModalState(null)
        await reloadRoles()
        showToast({ variant: 'success', title: 'Role updated successfully!' })
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: roleModalState.mode === 'create' ? 'Failed to create role' : 'Failed to update role',
        message: err?.friendlyMessage || err?.message || 'Unable to save role.',
      })
    } finally {
      setModalSubmitting(false)
    }
  }

  const handleConfirmToggleRoleStatus = async () => {
    if (!roleStatusTarget || updatingStatus) return
    setUpdatingStatus(true)
    const target = roleStatusTarget
    const nextActive = !target.isActive
    try {
      await superAdminService.updateRole(target.id, {
        name: target.name,
        description: target.description || '',
        isActive: nextActive,
      })
      setRoleStatusTarget(null)
      await reloadRoles()
      showToast({
        variant: 'success',
        title: `Role ${nextActive ? 'activated' : 'deactivated'} successfully!`,
      })
    } catch (err) {
      setRoleStatusTarget(null)
      showToast({
        variant: 'error',
        title: 'Status update failed',
        message: err?.friendlyMessage || err?.message || 'Could not update role status.',
      })
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleConfirmDeleteRole = async () => {
    if (!roleToDelete || deletingRole) return
    setDeletingRole(true)
    const target = roleToDelete
    try {
      await superAdminService.deleteRole(target.id)
      setRoleToDelete(null)
      await reloadRoles()
      showToast({ variant: 'success', title: 'Role deleted successfully!' })
    } catch (err) {
      setRoleToDelete(null)
      showToast({
        variant: 'error',
        title: 'Failed to delete role',
        message: err?.friendlyMessage || err?.message || 'Could not delete role.',
      })
    } finally {
      setDeletingRole(false)
    }
  }

  return (
    <div className="sa-roles-page">
      {/* Page Header */}
      <div className="sa-page-header sa-usr-page-header">
        <div className="sa-usr-header-left">
          <h1 className="sa-page-title">Roles &amp; Permissions</h1>
          <p className="sa-page-desc">
            Manage user roles and control access to application features.
          </p>
        </div>

        <div className="sa-page-actions sa-usr-header-actions">
          <button
            type="button"
            className="sa-btn-secondary"
            onClick={() => reloadRoles({ notifyOnSuccess: true, showSpinner: true })}
            disabled={!isLive || loading || refreshing}
          >
            <RefreshCw
              size={14}
              className={refreshing ? 'sa-spin' : undefined}
              aria-hidden="true"
            />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          {canManageRoles && (
            <button
              type="button"
              className="sa-btn-accent"
              onClick={() => setRoleModalState({ mode: 'create', role: null })}
              disabled={loading && !hasLoaded}
            >
              <Plus size={15} aria-hidden="true" />
              <span>Add Role</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Compact Summary Cards */}
      <div className="sa-kpi-grid sa-usr-kpi-grid" aria-label="Roles summary">
        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Roles</span>
            <span className="sa-kpi-icon">
              <Shield size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-total-roles">
            {kpis.loading ? <span className="sa-kpi-skeleton" /> : kpis.totalRoles}
          </div>
          <div className="sa-kpi-meta">System &amp; custom roles</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Active Roles</span>
            <span className="sa-kpi-icon">
              <ShieldCheck size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-active-roles">
            {kpis.loading ? <span className="sa-kpi-skeleton" /> : kpis.activeRoles}
          </div>
          <div className="sa-kpi-meta">Available for assignment</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Custom Roles</span>
            <span className="sa-kpi-icon">
              <CheckCircle2 size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-custom-roles">
            {kpis.loading ? <span className="sa-kpi-skeleton" /> : kpis.customRoles}
          </div>
          <div className="sa-kpi-meta">Organization-created roles</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Assigned Users</span>
            <span className="sa-kpi-icon">
              <Users size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-assigned-users">
            {kpis.loading ? <span className="sa-kpi-skeleton" /> : kpis.assignedUsers}
          </div>
          <div className="sa-kpi-meta">Total role assignments</div>
        </div>
      </div>

      {/* Main Roles Table Card */}
      <div className="sa-card">
        <div className="sa-toolbar sa-usr-toolbar">
          <div className="sa-search-wrap sa-usr-search-wrap">
            <Search size={15} className="sa-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="sa-search"
              placeholder="Search roles by name or description..."
              aria-label="Search roles"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="sa-mod-clear-search"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="sa-usr-filters">
            {hasLoaded && (
              <span className="sa-count-tag">
                {filteredRoles.length} of {rolesList.length}
              </span>
            )}
            <select
              className="sa-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by role type"
            >
              <option value="all">All Role Types</option>
              <option value="system">System Roles</option>
              <option value="custom">Custom Roles</option>
            </select>
            <select
              className="sa-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            {hasFilters && (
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
          <table className="sa-table sa-roles-compact-table">
            <thead>
              <tr>
                <th>Role Name</th>
                <th>Description</th>
                <th>Role Type</th>
                <th>Assigned Users</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!isLive ? (
                <tr>
                  <td colSpan={6}>
                    <div className="sa-empty-state">
                      <strong>Sign in required</strong>
                      <span>Please sign in with an authorized administrator account to view and manage roles.</span>
                    </div>
                  </td>
                </tr>
              ) : loading && !hasLoaded ? (
                <tr>
                  <td colSpan={6}>
                    <div className="sa-empty-state">
                      <strong>Loading roles...</strong>
                      <span>Fetching roles and user counts from the server.</span>
                    </div>
                  </td>
                </tr>
              ) : loadError && !hasLoaded ? (
                <tr>
                  <td colSpan={6}>
                    <div className="sa-empty-state" role="alert">
                      <strong>Unable to load roles</strong>
                      <span style={{ display: 'block', marginBottom: 12 }}>{loadError}</span>
                      <button
                        type="button"
                        className="sa-btn-accent sa-btn-sm"
                        onClick={() => reloadRoles()}
                      >
                        <RefreshCw size={13} aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : filteredRoles.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="sa-empty-state">
                      <strong>No roles found</strong>
                      <span>
                        {hasFilters
                          ? 'Try adjusting your search or clearing the active filters.'
                          : 'No roles are currently available.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRoles.map((role) => {
                  const displayName = formatRoleDisplayName(role.name)
                  const description = getRoleDescription(role.name, role.description)
                  const roleType = getRoleTypeLabel(role.name)
                  const isProtected = isProtectedSystemRole(role.name)
                  const editableMeta = canEditRoleMetadata(role, canManageRoles)
                  const deletable = canDeleteCustomRole(role, canManageRoles)

                  const menuItems = [
                    {
                      label: 'View Role Details',
                      icon: <Eye size={14} aria-hidden="true" />,
                      onClick: () => setDetailsRole(role),
                    },
                    {
                      label: 'Manage Users',
                      icon: <Users size={14} aria-hidden="true" />,
                      onClick: () => setAssignedUsersRole(role),
                    },
                    ...(editableMeta
                      ? [
                          {
                            label: 'Edit Role',
                            icon: <Pencil size={14} aria-hidden="true" />,
                            onClick: () => setRoleModalState({ mode: 'edit', role }),
                          },
                          {
                            label: role.isActive ? 'Deactivate' : 'Activate',
                            icon: <CheckCircle2 size={14} aria-hidden="true" />,
                            danger: role.isActive,
                            success: !role.isActive,
                            onClick: () => setRoleStatusTarget(role),
                          },
                        ]
                      : []),
                    ...(deletable
                      ? [
                          {
                            label: 'Delete Role',
                            icon: <Trash2 size={14} aria-hidden="true" />,
                            danger: true,
                            onClick: () => setRoleToDelete(role),
                          },
                        ]
                      : []),
                  ]

                  return (
                    <tr key={role.id || role.name}>
                      <td>
                        <div className="sa-usr-name-cell">
                          <strong>{displayName}</strong>
                          {isProtected && (
                            <Lock
                              size={13}
                              className="sa-role-lock-icon"
                              title="Protected system role"
                              aria-label="Protected system role"
                            />
                          )}
                          {isPrimaryAdminRole(role.name) && (
                            <span className="sa-primary-tag">Primary Admin</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="sa-role-desc-cell" title={description}>
                          {description}
                        </span>
                      </td>
                      <td>
                        <span className={`sa-role-type-pill ${role.isSystem ? 'system' : 'custom'}`}>
                          {roleType}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="sa-role-count-link"
                          onClick={() => setAssignedUsersRole(role)}
                          title={`View or manage users assigned to ${displayName}`}
                        >
                          {role.userCount} {role.userCount === 1 ? 'User' : 'Users'}
                        </button>
                      </td>
                      <td>
                        <span
                          className={`sa-status ${role.isActive ? 'sa-status-success' : 'sa-status-danger'}`}
                        >
                          {role.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="sa-role-row-actions">
                          <button
                            type="button"
                            className="sa-btn-secondary sa-btn-sm sa-role-perm-btn"
                            onClick={() => setPermissionsRole(role)}
                          >
                            {isProtected ? <Eye size={13} aria-hidden="true" /> : <Shield size={13} aria-hidden="true" />}
                            <span>{isProtected ? 'View Permissions' : 'Manage Permissions'}</span>
                          </button>
                          <TableActionMenu
                            ariaLabel={`More actions for ${displayName}`}
                            items={menuItems}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dedicated Manage Permissions Drawer (not permanently below table) */}
      {permissionsRole && (
        <RolePermissionsDrawer
          key={permissionsRole.id || permissionsRole.name}
          role={permissionsRole}
          modules={modules}
          savedPermissions={savedMatrix[permissionsRole.name] || {}}
          canManageRoles={canManageRoles}
          onSaveRolePermissions={handleSaveRolePermissions}
          onViewAffectedUsers={(targetRole) => {
            setPermissionsRole(null)
            setAssignedUsersRole(targetRole)
          }}
          onShowToast={showToast}
          onClose={() => setPermissionsRole(null)}
        />
      )}

      {/* Assigned Users & Assign Users Drawer */}
      {assignedUsersRole && (
        <AssignedUsersDrawer
          key={assignedUsersRole.id || assignedUsersRole.name}
          role={assignedUsersRole}
          allRoles={rolesList}
          modules={modules}
          canManageRoles={canManageRoles}
          onRolesChanged={() => reloadRoles()}
          onShowToast={showToast}
          onClose={() => setAssignedUsersRole(null)}
        />
      )}

      {/* View Role Details Modal */}
      {detailsRole && (
        <RoleDetailsModal
          role={detailsRole}
          onManageUsers={(r) => setAssignedUsersRole(r)}
          onClose={() => setDetailsRole(null)}
        />
      )}

      {/* Add / Edit Role Modal */}
      {roleModalState && (
        <RoleFormModal
          mode={roleModalState.mode}
          initialRole={roleModalState.role}
          modules={modules}
          existingNames={roleNames}
          submitting={modalSubmitting}
          onSubmit={handleRoleFormSubmit}
          onClose={() => {
            if (!modalSubmitting) setRoleModalState(null)
          }}
        />
      )}

      {/* Prompt to configure permissions right after creating a new role */}
      {createdRolePrompt && (
        <ConfirmActionModal
          title="Role Created!"
          message={`"${formatRoleDisplayName(createdRolePrompt.name)}" has been created. Would you like to configure its permissions now?`}
          confirmLabel="Configure Permissions"
          cancelLabel="Later"
          tone="success"
          onConfirm={() => {
            const match =
              rolesList.find((r) => r.name === createdRolePrompt.name) || createdRolePrompt
            setCreatedRolePrompt(null)
            setPermissionsRole(match)
          }}
          onCancel={() => setCreatedRolePrompt(null)}
        />
      )}

      {/* Activate / Deactivate Custom Role Confirmation */}
      {roleStatusTarget && (
        <ConfirmActionModal
          title={roleStatusTarget.isActive ? 'Deactivate Role?' : 'Activate Role?'}
          message={
            roleStatusTarget.isActive
              ? `Deactivate "${formatRoleDisplayName(roleStatusTarget.name)}"? New users cannot be assigned to an inactive role.`
              : `Activate "${formatRoleDisplayName(roleStatusTarget.name)}" so users can be assigned to it?`
          }
          confirmLabel={updatingStatus ? 'Updating...' : roleStatusTarget.isActive ? 'Deactivate' : 'Activate'}
          tone={roleStatusTarget.isActive ? 'danger' : 'success'}
          onConfirm={handleConfirmToggleRoleStatus}
          onCancel={() => !updatingStatus && setRoleStatusTarget(null)}
        />
      )}

      {/* Delete Custom Role Confirmation */}
      {roleToDelete && (
        <ConfirmActionModal
          title="Delete Custom Role"
          message={`Are you sure you want to delete "${formatRoleDisplayName(roleToDelete.name)}"? This action cannot be undone.`}
          confirmLabel={deletingRole ? 'Deleting...' : 'Delete Role'}
          tone="danger"
          onConfirm={handleConfirmDeleteRole}
          onCancel={() => !deletingRole && setRoleToDelete(null)}
        />
      )}

      <SaveToast toast={toast} onDismiss={() => setToast(null)} duration={3500} />
    </div>
  )
}
