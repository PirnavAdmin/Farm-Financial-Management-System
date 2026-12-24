import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import RoleFormModal from '../components/RoleFormModal.jsx'
import SaveToast from '../../components/SaveToast.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { PERMISSION_MODULES } from '../data/superAdminDemoData.js'
import {
  ACTIONS,
  areRolePermissionsEqual,
  canCurrentUserManageRoles,
  canDeleteCustomRole,
  canEditRoleMetadata,
  cloneRolePermissions,
  computeRolesKpis,
  formatRoleDisplayName,
  getCurrentSuperAdminSessionInfo,
  getRoleDescription,
  getRoleScopeMeta,
  getRoleTypeLabel,
  hasAnyEnabledPermission,
  isModuleActionApplicable,
  isPrimaryAdminRole,
  isProtectedSystemRole,
  isSystemRole,
  parseModuleDisplay,
  sanitizePermissionsForSave,
} from '../superAdminRoleUtils.js'

function normalizeRolesResponse(res) {
  const serverModules =
    Array.isArray(res?.modules) && res.modules.length > 0 ? res.modules : PERMISSION_MODULES
  const serverRoles = Array.isArray(res?.roles) ? res.roles : []

  const names = []
  const metaMap = {}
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
    metaMap[r.name] = meta
    matrixMap[r.name] = cloneRolePermissions(r.permissions || {}, serverModules)
    list.push({ ...meta, permissions: matrixMap[r.name] })
  })

  return { serverModules, names, metaMap, matrixMap, list }
}

function chooseSelectedRole(names, preferredRole) {
  if (preferredRole && names.includes(preferredRole)) return preferredRole
  if (names.includes('Farm Owner')) return 'Farm Owner'
  return names[0] || ''
}

export default function SuperAdminRoles() {
  const isLive = hasSuperAdminToken()
  const sessionInfo = getCurrentSuperAdminSessionInfo()

  const [modules, setModules] = useState([])
  const [rolesList, setRolesList] = useState([])
  const [roleNames, setRoleNames] = useState([])
  const [roleMetaMap, setRoleMetaMap] = useState({})
  const [savedMatrix, setSavedMatrix] = useState({})
  const [selectedRole, setSelectedRole] = useState('')
  const [draftPerms, setDraftPerms] = useState({})

  const [loading, setLoading] = useState(isLive)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')

  const canManageRoles = canCurrentUserManageRoles(isLive, sessionInfo, hasLoaded)

  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const cardTabRefs = useRef({})
  const permissionsPanelRef = useRef(null)
  const selectionSyncSeqRef = useRef(0)
  const dirtyDuringSyncRef = useRef(false)

  const [pendingAction, setPendingAction] = useState(null) // { type: 'switch' | 'refresh', targetRole?: string }
  const [roleModalState, setRoleModalState] = useState(null) // { mode: 'create' | 'edit', role?: object }
  const [modalSubmitting, setModalSubmitting] = useState(false)
  const [roleToDelete, setRoleToDelete] = useState(null)
  const [deletingRole, setDeletingRole] = useState(false)
  const [toast, setToast] = useState(null)
  const toastSeqRef = useRef(0)

  const showToast = ({ variant = 'success', title, message = '' }) => {
    toastSeqRef.current += 1
    setToast({
      id: toastSeqRef.current,
      variant,
      title,
      message,
    })
  }

  const applyNormalizedData = (res, preferredRole) => {
    const { serverModules, names, metaMap, matrixMap, list } = normalizeRolesResponse(res)
    const nextSelected = chooseSelectedRole(names, preferredRole)
    setModules(serverModules)
    setRolesList(list)
    setRoleNames(names)
    setRoleMetaMap(metaMap)
    setSavedMatrix(matrixMap)
    setSelectedRole(nextSelected)
    setDraftPerms(cloneRolePermissions(matrixMap[nextSelected] || {}, serverModules))
    setHasLoaded(true)
    setLoadError('')
  }

  const reloadRoles = async ({ preferredRole, notifyOnSuccess = false } = {}) => {
    if (!isLive) return
    setLoading(true)
    setLoadError('')
    try {
      const res = await superAdminService.getRoles()
      applyNormalizedData(res, preferredRole)
      if (notifyOnSuccess) {
        showToast({ variant: 'success', title: 'Roles refreshed successfully!' })
      }
    } catch (err) {
      const msg = err?.friendlyMessage || err?.message || 'Could not load roles from server.'
      setLoadError(msg)
      showToast({ variant: 'error', title: 'Failed to load roles', message: msg })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isLive) return undefined
    let active = true
    ;(async () => {
      try {
        const res = await superAdminService.getRoles()
        if (!active) return
        const { serverModules, names, metaMap, matrixMap, list } = normalizeRolesResponse(res)
        const nextSelected = chooseSelectedRole(names)
        setModules(serverModules)
        setRolesList(list)
        setRoleNames(names)
        setRoleMetaMap(metaMap)
        setSavedMatrix(matrixMap)
        setSelectedRole(nextSelected)
        setDraftPerms(cloneRolePermissions(matrixMap[nextSelected] || {}, serverModules))
        setHasLoaded(true)
        setLoadError('')
      } catch (err) {
        if (!active) return
        const msg = err?.friendlyMessage || err?.message || 'Could not load roles from server.'
        setLoadError(msg)
        toastSeqRef.current += 1
        setToast({
          id: toastSeqRef.current,
          variant: 'error',
          title: 'Failed to load roles',
          message: msg,
        })
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [isLive])

  const kpis = useMemo(
    () =>
      computeRolesKpis({
        isLive,
        loading,
        hasLoaded,
        loadError,
        roles: rolesList,
        modules,
      }),
    [hasLoaded, isLive, loadError, loading, modules, rolesList]
  )

  const kpiSubtext = useMemo(() => {
    if (kpis.status === 'loading') {
      return {
        totalRoles: 'Loading live roles...',
        activeRoles: 'Checking status...',
        totalModules: 'Loading modules...',
        assignedUsers: 'Calculating assignments...',
      }
    }
    if (kpis.status === 'unavailable') {
      return {
        totalRoles: 'Live backend data unavailable',
        activeRoles: 'Live backend data unavailable',
        totalModules: 'Live backend data unavailable',
        assignedUsers: 'Live backend data unavailable',
      }
    }
    const systemCount = rolesList.filter((r) => r.isSystem).length
    const customCount = rolesList.length - systemCount
    const inactiveCount = rolesList.length - Number(kpis.activeRoles)
    return {
      totalRoles: `${systemCount} system · ${customCount} custom`,
      activeRoles: `${inactiveCount} inactive`,
      totalModules: 'Permission-controlled areas',
      assignedUsers: 'Across all configured roles',
    }
  }, [kpis.activeRoles, kpis.status, rolesList])

  const savedRolePerms = useMemo(
    () => savedMatrix[selectedRole] || {},
    [savedMatrix, selectedRole]
  )
  const selectedRoleMeta = roleMetaMap[selectedRole] || null
  const selectedRoleDisplay = formatRoleDisplayName(selectedRole)
  const scopeMeta = getRoleScopeMeta(selectedRole)
  const isProtectedRole = isProtectedSystemRole(selectedRole)
  const isReadOnlyRole = !canManageRoles || isProtectedRole

  const hasUnsavedChanges = useMemo(() => {
    if (isReadOnlyRole || !selectedRole) return false
    return !areRolePermissionsEqual(draftPerms, savedRolePerms, modules)
  }, [draftPerms, isReadOnlyRole, modules, savedRolePerms, selectedRole])

  const scrollToPermissionsPanel = () => {
    if (typeof window === 'undefined') return
    window.requestAnimationFrame(() => {
      permissionsPanelRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }

  const syncSelectedRoleFromServer = async (targetRole) => {
    if (!isLive || !targetRole) return
    const reqSeq = ++selectionSyncSeqRef.current
    try {
      const res = await superAdminService.getRoles()
      if (selectionSyncSeqRef.current !== reqSeq) return
      const { serverModules, names, metaMap, matrixMap, list } = normalizeRolesResponse(res)
      setModules(serverModules)
      setRolesList(list)
      setRoleNames(names)
      setRoleMetaMap(metaMap)
      setSavedMatrix(matrixMap)
      setHasLoaded(true)
      setLoadError('')
      if (!dirtyDuringSyncRef.current && names.includes(targetRole)) {
        setDraftPerms(cloneRolePermissions(matrixMap[targetRole] || {}, serverModules))
      }
    } catch {
      // Keep currently loaded role permissions if background refresh fails
    }
  }

  const applyRoleSelection = (nextRole, { scrollToTable = false } = {}) => {
    dirtyDuringSyncRef.current = false
    setSelectedRole(nextRole)
    setDraftPerms(cloneRolePermissions(savedMatrix[nextRole] || {}, modules))
    if (scrollToTable) {
      scrollToPermissionsPanel()
    }
    syncSelectedRoleFromServer(nextRole)
  }

  const requestRoleSwitch = (nextRole, { scrollToTable = true } = {}) => {
    if (!nextRole || saving || loading) return
    if (nextRole === selectedRole) {
      if (scrollToTable) {
        scrollToPermissionsPanel()
      }
      return
    }
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'switch', targetRole: nextRole })
      return
    }
    applyRoleSelection(nextRole, { scrollToTable })
  }

  const requestRefresh = () => {
    if (!isLive || loading || saving || modalSubmitting || deletingRole) return
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'refresh', targetRole: selectedRole })
      return
    }
    reloadRoles({ preferredRole: selectedRole, notifyOnSuccess: true })
  }

  const handleConfirmPendingAction = () => {
    if (!pendingAction) return
    const currentAction = pendingAction
    setPendingAction(null)
    if (currentAction.type === 'switch' && currentAction.targetRole) {
      showToast({ variant: 'warning', title: 'Unsaved changes discarded.' })
      applyRoleSelection(currentAction.targetRole, { scrollToTable: true })
      return
    }
    if (currentAction.type === 'refresh') {
      reloadRoles({ preferredRole: selectedRole, notifyOnSuccess: true })
    }
  }

  const handleCardTabKeyDown = (e, idx) => {
    if (roleNames.length === 0) return
    let targetIdx = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      targetIdx = (idx + 1) % roleNames.length
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      targetIdx = (idx - 1 + roleNames.length) % roleNames.length
    } else if (e.key === 'Home') {
      targetIdx = 0
    } else if (e.key === 'End') {
      targetIdx = roleNames.length - 1
    }
    if (targetIdx === null) return
    e.preventDefault()
    const nextRole = roleNames[targetIdx]
    cardTabRefs.current[nextRole]?.focus()
    requestRoleSwitch(nextRole, { scrollToTable: true })
  }

  const handleToggleCell = (moduleKey, actionKey) => {
    if (isReadOnlyRole || saving) return
    if (!isModuleActionApplicable(moduleKey, actionKey)) return
    dirtyDuringSyncRef.current = true
    setDraftPerms((prev) => ({
      ...prev,
      [moduleKey]: {
        ...(prev?.[moduleKey] || {}),
        [actionKey]: !prev?.[moduleKey]?.[actionKey],
      },
    }))
  }

  const handleDiscard = () => {
    if (saving || !selectedRole) return
    dirtyDuringSyncRef.current = false
    setDraftPerms(cloneRolePermissions(savedRolePerms, modules))
    showToast({ variant: 'warning', title: 'Unsaved changes discarded.' })
  }

  const handleSavePermissions = async () => {
    if (isReadOnlyRole || !hasUnsavedChanges || !selectedRole || savingRef.current) return
    savingRef.current = true
    setSaving(true)

    const payloadPermissions = sanitizePermissionsForSave(draftPerms, savedRolePerms, modules)

    try {
      await superAdminService.replaceRolePermissions(selectedRole, payloadPermissions)
      const committed = cloneRolePermissions(payloadPermissions, modules)
      setSavedMatrix((prev) => ({
        ...prev,
        [selectedRole]: committed,
      }))
      setRolesList((prev) =>
        prev.map((r) => (r.name === selectedRole ? { ...r, permissions: committed } : r))
      )
      setDraftPerms(cloneRolePermissions(committed, modules))
      showToast({ variant: 'success', title: 'Permissions saved successfully!' })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Failed to save permissions',
        message:
          err?.friendlyMessage ||
          err?.message ||
          `Failed to save permissions for ${selectedRoleDisplay}. Your unsaved changes have been retained.`,
      })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const openCreateRoleModal = () => {
    if (!canManageRoles) return
    setRoleModalState({ mode: 'create', role: null })
  }

  const openEditRoleModal = (role) => {
    if (!canEditRoleMetadata(role, canManageRoles)) return
    setRoleModalState({ mode: 'edit', role })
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
            const emptySaved = {}
            const payloadPerms = sanitizePermissionsForSave(permissions, emptySaved, modules)
            await superAdminService.replaceRolePermissions(createdName, payloadPerms)
          } catch (permErr) {
            permissionWarning = permErr?.friendlyMessage || permErr?.message || 'Initial permissions failed to save.'
          }
        }
        setRoleModalState(null)
        await reloadRoles({ preferredRole: createdName })
        if (permissionWarning) {
          showToast({
            variant: 'warning',
            title: 'Role created with partial changes',
            message: `Role "${createdName}" created, but initial permissions failed: ${permissionWarning}`,
          })
        } else {
          showToast({ variant: 'success', title: 'Role created successfully!' })
        }
      } else {
        const targetRole = roleModalState.role
        const updated = await superAdminService.updateRole(targetRole.id, {
          name,
          description: description ?? '',
          isActive,
        })
        const nextName = updated?.name || name
        const preferred =
          selectedRole === targetRole.name ? nextName : selectedRole || nextName
        setRoleModalState(null)
        await reloadRoles({ preferredRole: preferred })
        showToast({ variant: 'success', title: 'Role updated successfully!' })
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: roleModalState.mode === 'create' ? 'Failed to create role' : 'Failed to update role',
        message: err?.friendlyMessage || err?.message || 'Failed to save role.',
      })
    } finally {
      setModalSubmitting(false)
    }
  }

  const handleConfirmDeleteRole = async () => {
    if (!roleToDelete || deletingRole) return
    setDeletingRole(true)

    const target = roleToDelete
    try {
      await superAdminService.deleteRole(target.id)
      setRoleToDelete(null)
      const fallbackRole =
        selectedRole === target.name ? undefined : selectedRole
      await reloadRoles({ preferredRole: fallbackRole })
      showToast({ variant: 'success', title: 'Role deleted successfully!' })
    } catch (err) {
      setRoleToDelete(null)
      showToast({
        variant: 'error',
        title: 'Failed to delete role',
        message:
          err?.friendlyMessage ||
          err?.message ||
          `Failed to delete role "${formatRoleDisplayName(target.name)}".`,
      })
    } finally {
      setDeletingRole(false)
    }
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">Roles &amp; Permissions</h1>
          <p className="sa-page-desc">Manage application roles and module-level access.</p>
        </div>

        <div className="sa-page-actions">
          <button
            type="button"
            className="sa-btn-secondary"
            onClick={requestRefresh}
            disabled={!isLive || loading || saving || modalSubmitting || deletingRole}
          >
            <RefreshCw
              size={14}
              className={loading ? 'sa-spin' : undefined}
              aria-hidden="true"
            />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          {canManageRoles && (
            <button
              type="button"
              className="sa-btn-accent"
              onClick={openCreateRoleModal}
              disabled={loading || saving || modalSubmitting || deletingRole}
            >
              <Plus size={15} aria-hidden="true" />
              <span>Add Role</span>
            </button>
          )}
        </div>
      </div>

      <div className="sa-kpi-grid sa-roles-kpi-grid" aria-label="Roles and permissions summary">
        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Roles</span>
            <span className="sa-kpi-icon">
              <Shield size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-total-roles">
            {kpis.totalRoles}
          </div>
          <div className="sa-kpi-meta">{kpiSubtext.totalRoles}</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Active Roles</span>
            <span className="sa-kpi-icon">
              <ShieldCheck size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-active-roles">
            {kpis.activeRoles}
          </div>
          <div className="sa-kpi-meta">{kpiSubtext.activeRoles}</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Modules</span>
            <span className="sa-kpi-icon">
              <Layers size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-total-modules">
            {kpis.totalModules}
          </div>
          <div className="sa-kpi-meta">{kpiSubtext.totalModules}</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Users Assigned to Roles</span>
            <span className="sa-kpi-icon">
              <Users size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-assigned-users">
            {kpis.totalAssignedUsers}
          </div>
          <div className="sa-kpi-meta">{kpiSubtext.assignedUsers}</div>
        </div>
      </div>

      <section className="sa-card" aria-label="Application role selection">
        <div className="sa-card-header">
          <h2 className="sa-card-title">
            <span>Application Roles</span>
            {kpis.status === 'ready' && (
              <span className="sa-count-tag">{rolesList.length} roles</span>
            )}
          </h2>
          <span className="sa-roles-helper-text">
            Select a role below to inspect and manage its module permissions.
          </span>
        </div>

        {!isLive ? (
          <div className="sa-empty-state">
            <strong>Live Authentication Required</strong>
            <span>
              Sign in with an authorized Super Admin or Administrator account to load live roles,
              KPIs, and module permissions.
            </span>
          </div>
        ) : loading && !hasLoaded ? (
          <div className="sa-empty-state">
            <strong>Loading roles...</strong>
            <span>Fetching configured roles and user assignments from the server.</span>
          </div>
        ) : loadError && !hasLoaded ? (
          <div className="sa-empty-state">
            <strong>Unable to load roles</strong>
            <span style={{ display: 'block', marginBottom: 12 }}>{loadError}</span>
            <button type="button" className="sa-btn-accent" onClick={() => reloadRoles()}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : rolesList.length === 0 ? (
          <div className="sa-empty-state">
            <strong>No roles configured</strong>
            <span>No roles were returned by the server.</span>
          </div>
        ) : (
          <div className="sa-roles-grid-wrap">
            <div className="sa-roles-grid" role="tablist" aria-label="Select a role">
              {rolesList.map((role, idx) => {
                const isSelected = selectedRole === role.name
                const displayName = formatRoleDisplayName(role.name)
                const roleType = getRoleTypeLabel(role.name)
                const editableMeta = canEditRoleMetadata(role, canManageRoles)
                const deletable = canDeleteCustomRole(role, canManageRoles)
                const descriptionText = getRoleDescription(role.name, role.description)

                return (
                  <div
                    key={role.id || role.name}
                    className={`sa-role-card${isSelected ? ' active' : ''}${role.isActive ? '' : ' inactive'}`}
                    onClick={() => requestRoleSwitch(role.name)}
                  >
                    <button
                      ref={(el) => {
                        if (el) cardTabRefs.current[role.name] = el
                        else delete cardTabRefs.current[role.name]
                      }}
                      type="button"
                      role="tab"
                      id={`sa-role-tab-${idx}`}
                      aria-selected={isSelected}
                      aria-controls="sa-role-permissions-panel"
                      tabIndex={isSelected ? 0 : -1}
                      className="sa-role-card-select"
                      onClick={(e) => {
                        e.stopPropagation()
                        requestRoleSwitch(role.name)
                      }}
                      onKeyDown={(e) => handleCardTabKeyDown(e, idx)}
                    >
                      <div className="sa-role-card-top">
                        <span className="sa-role-card-name">
                          {displayName}
                          {isPrimaryAdminRole(role.name) && (
                            <span className="sa-primary-tag">Primary Admin</span>
                          )}
                        </span>
                        <span
                          className={`sa-role-type-pill ${role.isSystem ? 'system' : 'custom'}`}
                        >
                          {roleType}
                        </span>
                      </div>

                      <p className="sa-role-card-desc" title={descriptionText}>
                        {descriptionText}
                      </p>
                    </button>

                    <div className="sa-role-card-footer">
                      <div className="sa-role-card-stats">
                        <span
                          className={`sa-status ${role.isActive ? 'sa-status-success' : 'sa-status-warning'}`}
                        >
                          {role.isActive ? 'Active' : 'Inactive'}
                        </span>
                        <span className="sa-role-card-users" title="Assigned users">
                          <Users size={12} aria-hidden="true" />
                          <span>
                            {role.userCount} {role.userCount === 1 ? 'user' : 'users'}
                          </span>
                        </span>
                      </div>

                      {editableMeta && (
                        <div className="sa-role-card-actions">
                          <button
                            type="button"
                            className="sa-icon-btn"
                            onClick={(e) => {
                              e.stopPropagation()
                              openEditRoleModal(role)
                            }}
                            aria-label={`Edit ${displayName}`}
                            title={`Edit ${displayName}`}
                            disabled={loading || saving || modalSubmitting || deletingRole}
                          >
                            <Pencil size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="sa-icon-btn danger"
                            onClick={(e) => {
                              e.stopPropagation()
                              if (!deletable) return
                              setRoleToDelete(role)
                            }}
                            aria-label={
                              deletable
                                ? `Delete ${displayName}`
                                : `Cannot delete ${displayName} while ${role.userCount} user(s) are assigned`
                            }
                            title={
                              deletable
                                ? `Delete ${displayName}`
                                : `Reassign ${role.userCount} user(s) before deleting`
                            }
                            disabled={!deletable || loading || saving || modalSubmitting || deletingRole}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {selectedRole && hasLoaded && (
        <section
          ref={permissionsPanelRef}
          id="sa-role-permissions-panel"
          className="sa-card sa-roles-permissions-card"
          role="tabpanel"
          aria-labelledby={
            roleNames.includes(selectedRole)
              ? `sa-role-tab-${roleNames.indexOf(selectedRole)}`
              : undefined
          }
        >
          <div className="sa-card-header sa-roles-header">
            <div className="sa-roles-meta">
              <div className="sa-roles-title-row">
                <h2 className="sa-card-title">{selectedRoleDisplay} Permissions</h2>
                {isPrimaryAdminRole(selectedRole) && (
                  <span className="sa-primary-tag">Primary Admin</span>
                )}
                <span
                  className={`sa-role-type-pill ${selectedRoleMeta?.isSystem ? 'system' : 'custom'}`}
                >
                  {getRoleTypeLabel(selectedRole)}
                </span>
                <span
                  className={`sa-status ${selectedRoleMeta?.isActive !== false ? 'sa-status-success' : 'sa-status-warning'}`}
                >
                  {selectedRoleMeta?.isActive !== false ? 'Active' : 'Inactive'}
                </span>
                <span className={`sa-scope-tag ${scopeMeta.tone}`}>{scopeMeta.label}</span>
                {isProtectedRole && (
                  <span className="sa-lock-tag" title="Protected system role">
                    <Lock size={11} aria-hidden="true" />
                    Read-only
                  </span>
                )}
                {selectedRoleMeta && (
                  <span className="sa-count-tag">
                    {selectedRoleMeta.userCount}{' '}
                    {selectedRoleMeta.userCount === 1 ? 'user' : 'users'}
                  </span>
                )}
              </div>
              <p className="sa-page-desc" style={{ marginTop: 4 }}>
                {getRoleDescription(selectedRole, selectedRoleMeta?.description)}
              </p>
            </div>

            {!isReadOnlyRole && hasUnsavedChanges && (
              <div className="sa-roles-save-bar" role="region" aria-label="Unsaved permission changes">
                <span className="sa-unsaved-badge">Unsaved changes</span>
                <button
                  type="button"
                  className="sa-btn-secondary"
                  onClick={handleDiscard}
                  disabled={saving}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Discard</span>
                </button>
                <button
                  type="button"
                  className="sa-btn-accent"
                  onClick={handleSavePermissions}
                  disabled={saving}
                >
                  <Save size={14} aria-hidden="true" />
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            )}
          </div>

          {isReadOnlyRole && (
            <div className="sa-roles-readonly-note" role="note">
              <ShieldAlert size={15} aria-hidden="true" />
              <span>
                {isProtectedRole
                  ? `${selectedRoleDisplay} privileges are system-enforced and read-only to protect platform administration access.`
                  : 'Your current account role has read-only access to role permissions.'}
              </span>
            </div>
          )}

          <div className="sa-table-wrap sa-roles-table-wrap">
            <table className="sa-table sa-roles-table">
              <thead>
                <tr>
                  <th scope="col" className="sa-roles-col-module">
                    Module
                  </th>
                  {ACTIONS.map((a) => (
                    <th key={a.key} scope="col" className="sa-roles-col-action">
                      {a.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {modules.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="sa-empty-state">
                      <strong>No permission modules available</strong>
                      No permission modules were returned by the server.
                    </td>
                  </tr>
                ) : (
                  modules.map((mod) => {
                    const { title, submodules } = parseModuleDisplay(mod)
                    return (
                      <tr key={mod.key}>
                        <th scope="row" className="sa-roles-module-cell">
                          <div className="sa-roles-module-name">{title}</div>
                          {submodules && (
                            <div className="sa-roles-module-sub">{submodules}</div>
                          )}
                        </th>
                        {ACTIONS.map((a) => {
                          const applicable = isModuleActionApplicable(mod.key, a.key)
                          const sourcePerms = isReadOnlyRole ? savedRolePerms : draftPerms
                          const allowed = Boolean(sourcePerms?.[mod.key]?.[a.key])

                          if (!applicable) {
                            return (
                              <td key={a.key} className="sa-roles-action-cell">
                                <span
                                  className="sa-perm-na"
                                  aria-label={`${title} ${a.label}: Not applicable`}
                                  title="Not applicable for this module"
                                >
                                  —
                                </span>
                              </td>
                            )
                          }

                          if (isReadOnlyRole) {
                            return (
                              <td key={a.key} className="sa-roles-action-cell">
                                <span
                                  className={`sa-perm-badge ${allowed ? 'allowed' : 'denied'}`}
                                  aria-label={`${selectedRoleDisplay} ${a.label} ${title}: ${allowed ? 'Allowed' : 'Denied'}`}
                                >
                                  {allowed ? (
                                    <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                                  ) : (
                                    <X size={13} strokeWidth={2.4} aria-hidden="true" />
                                  )}
                                  <span>{allowed ? 'Allowed' : 'Denied'}</span>
                                </span>
                              </td>
                            )
                          }

                          return (
                            <td key={a.key} className="sa-roles-action-cell">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={allowed}
                                aria-label={`${selectedRoleDisplay} ${a.label} ${title}: ${allowed ? 'Allowed' : 'Denied'}`}
                                disabled={saving}
                                className={`sa-perm-toggle ${allowed ? 'allowed' : 'denied'}`}
                                onClick={() => handleToggleCell(mod.key, a.key)}
                              >
                                {allowed ? (
                                  <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                                ) : (
                                  <X size={13} strokeWidth={2.4} aria-hidden="true" />
                                )}
                                <span>{allowed ? 'Allowed' : 'Denied'}</span>
                              </button>
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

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

      {pendingAction && (
        <ConfirmActionModal
          title="Unsaved Permission Changes"
          message={
            pendingAction.type === 'refresh'
              ? `You have unsaved permission changes for ${selectedRoleDisplay}. Refreshing now will discard those edits.`
              : `You have unsaved permission changes for ${selectedRoleDisplay}. Switching to ${formatRoleDisplayName(pendingAction.targetRole)} will discard those changes.`
          }
          confirmLabel={
            pendingAction.type === 'refresh' ? 'Discard & Refresh' : 'Discard & Switch Role'
          }
          tone="success"
          onConfirm={handleConfirmPendingAction}
          onCancel={() => setPendingAction(null)}
        />
      )}

      {roleToDelete && (
        <ConfirmActionModal
          title="Delete Custom Role"
          message={`Are you sure you want to permanently delete the custom role "${formatRoleDisplayName(roleToDelete.name)}"? This action cannot be undone.`}
          confirmLabel={deletingRole ? 'Deleting...' : 'Delete Role'}
          tone="danger"
          onConfirm={handleConfirmDeleteRole}
          onCancel={() => {
            if (!deletingRole) setRoleToDelete(null)
          }}
        />
      )}

      <SaveToast
        toast={toast}
        onDismiss={() => setToast(null)}
        duration={3500}
      />
    </div>
  )
}
