import { getModuleKeyForScreen } from '../SuperAdmin/superAdminModuleUtils.js'

const FULL_ACCESS_ROLES = new Set([
  'superadmin',
  'super admin',
  'administrator',
  'admin',
])

const EXTRA_SCREEN_MODULE_MAP = {
  settings: 'settings',
  users: 'settings',
  roles: 'settings',
  'roles & permissions': 'settings',
  'company settings': 'settings',
  'activity history': 'settings',
  'ai pro': null, // Common assistant feature (not gated by a CRUD permission module)
  'help & support': null, // Intentionally common help screen
}

export function resolvePermissionModuleKey(screenName) {
  if (!screenName) return null
  const raw = String(screenName).trim()
  const lower = raw.toLowerCase()
  if (Object.prototype.hasOwnProperty.call(EXTRA_SCREEN_MODULE_MAP, lower)) {
    return EXTRA_SCREEN_MODULE_MAP[lower]
  }
  return getModuleKeyForScreen(raw)
}

export function hasFullAccessRole(role = '', roles = []) {
  const candidates = [
    ...(Array.isArray(roles) ? roles : []),
    role,
  ]
  return candidates.some((r) => FULL_ACCESS_ROLES.has(String(r || '').trim().toLowerCase()))
}

export function extractUserPermissions(user) {
  if (!user || typeof user !== 'object') return null
  if (Array.isArray(user.permissions)) {
    return user.permissions.map((p) => String(p || '').trim().toLowerCase()).filter(Boolean)
  }
  if (Array.isArray(user.effectivePermissions)) {
    return user.effectivePermissions.map((p) => String(p || '').trim().toLowerCase()).filter(Boolean)
  }
  return null
}

export function extractUserRoles(user, fallbackRole = '') {
  if (Array.isArray(user?.roles) && user.roles.length > 0) {
    return user.roles.map((r) => String(r || '').trim()).filter(Boolean)
  }
  const single = String(user?.role || fallbackRole || '').trim()
  return single ? [single] : []
}

export function hasActionPermission(moduleKey, action = 'view', userPermissions = null, role = '', roles = []) {
  if (!moduleKey) return true
  if (hasFullAccessRole(role, roles)) return true
  if (!Array.isArray(userPermissions)) {
    // Fail-closed: never grant full access when permission data is missing/unavailable
    return false
  }
  const target = `${String(moduleKey).trim().toLowerCase()}.${String(action).trim().toLowerCase()}`
  return userPermissions.some((p) => String(p || '').trim().toLowerCase() === target)
}

export function hasModuleViewPermission(moduleKey, userPermissions = null, role = '', roles = []) {
  return hasActionPermission(moduleKey, 'view', userPermissions, role, roles)
}

export function canView(moduleKey, { userPermissions = null, role = '', roles = [] } = {}) {
  return hasActionPermission(moduleKey, 'view', userPermissions, role, roles)
}

export function canCreate(moduleKey, { userPermissions = null, role = '', roles = [] } = {}) {
  return hasActionPermission(moduleKey, 'create', userPermissions, role, roles)
}

export function canEdit(moduleKey, { userPermissions = null, role = '', roles = [] } = {}) {
  return hasActionPermission(moduleKey, 'edit', userPermissions, role, roles)
}

export function canDelete(moduleKey, { userPermissions = null, role = '', roles = [] } = {}) {
  return hasActionPermission(moduleKey, 'delete', userPermissions, role, roles)
}

export function hasModuleAccess(
  moduleKey,
  { enabledModules = null, userPermissions = null, role = '', roles = [] } = {}
) {
  if (!moduleKey) return true
  if (!isCompanyModuleEnabled(moduleKey, enabledModules)) return false
  return hasModuleViewPermission(moduleKey, userPermissions, role, roles)
}

export function hasFarmAccess(farmId, allowedFarmIds = null, role = '', roles = []) {
  if (hasFullAccessRole(role, roles)) return true
  if (farmId === null || farmId === undefined || farmId === '') return false
  if (!Array.isArray(allowedFarmIds)) {
    // Fail-closed when authorized farm list is unavailable
    return false
  }
  const target = String(farmId).trim()
  return allowedFarmIds.some((id) => String(id).trim() === target)
}

export function isCompanyModuleEnabled(moduleKey, enabledModules = null) {
  if (!moduleKey) return true
  // `settings` is an app-level configuration module (not toggled in platform_modules)
  if (String(moduleKey).trim().toLowerCase() === 'settings') return true
  if (!Array.isArray(enabledModules)) return true
  const target = String(moduleKey).trim().toLowerCase()
  return enabledModules.some((k) => String(k || '').trim().toLowerCase() === target)
}

export function getModuleAccessStatus({
  screenName,
  enabledModules = null,
  userPermissions = null,
  role = '',
  roles = [],
  permissionsLoading = false,
}) {
  const moduleKey = resolvePermissionModuleKey(screenName)
  if (!moduleKey) {
    return { allowed: true, reason: 'ok', moduleKey: null }
  }
  if (permissionsLoading && !hasFullAccessRole(role, roles) && !Array.isArray(userPermissions)) {
    return { allowed: false, reason: 'loading', moduleKey }
  }
  if (!isCompanyModuleEnabled(moduleKey, enabledModules)) {
    return { allowed: false, reason: 'module_disabled', moduleKey }
  }
  if (!hasModuleViewPermission(moduleKey, userPermissions, role, roles)) {
    return { allowed: false, reason: 'permission_denied', moduleKey }
  }
  return { allowed: true, reason: 'ok', moduleKey }
}

/**
 * Filters sidebar menu groups by BOTH company-level enabled modules
 * AND the authenticated user's effective `<module>.view` permissions.
 * Hides parent groups when no accessible children remain.
 */
export function filterSidebarMenuByAccess(
  menuGroups = [],
  { enabledModules = null, userPermissions = null, role = '', roles = [], permissionsLoading = false } = {}
) {
  if (!Array.isArray(menuGroups)) return []
  return menuGroups.reduce((acc, group) => {
    const groupKey = resolvePermissionModuleKey(group.label)

    // Intentionally common items (e.g. Help & Support) remain accessible
    if (!groupKey) {
      acc.push(group)
      return acc
    }

    const groupAccess = getModuleAccessStatus({
      screenName: group.label,
      enabledModules,
      userPermissions,
      role,
      roles,
      permissionsLoading,
    })

    if (!groupAccess.allowed) {
      return acc
    }

    if (Array.isArray(group.children) && group.children.length > 0) {
      const allowedChildren = group.children.filter((child) => {
        const childAccess = getModuleAccessStatus({
          screenName: child,
          enabledModules,
          userPermissions,
          role,
          roles,
          permissionsLoading,
        })
        return childAccess.allowed
      })
      if (allowedChildren.length === 0) return acc
      acc.push({ ...group, children: allowedChildren })
      return acc
    }

    acc.push(group)
    return acc
  }, [])
}
