import { PERMISSION_MODULES, ROLE_DESCRIPTIONS } from './data/superAdminDemoData.js'

export const ACTIONS = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
]

// Verified against backend controllers (DashboardController, SuperAdminDashboardController,
// ReportsController, CropProfitabilityController) & DbInitializer (Dashboard.View, Reports.View).
const VIEW_ONLY_MODULES = new Set(['dashboard', 'reports'])

// System roles seeded by DbInitializer.cs and SuperAdminDbInitializer.cs.
const SYSTEM_ROLE_NAMES = new Set([
  'superadmin',
  'super admin',
  'administrator',
  'admin',
  'farm owner',
  'farm manager',
  'manager',
  'accountant',
  'agronomist',
  'field supervisor',
  'technician',
  'farmer',
  'field staff',
  'viewer',
])

const EXTENDED_ROLE_DESCRIPTIONS = {
  ...ROLE_DESCRIPTIONS,
  SuperAdmin: 'Platform-wide administrator managing companies, modules, users, and system health.',
  'Super Admin': 'Platform-wide administrator managing companies, modules, users, and system health.',
  Administrator: 'Full access to all system features and settings.',
  Admin: 'Full access to all system features and settings.',
  Manager: 'Can manage farm operations, inventory, and users.',
  Agronomist: 'Oversees crop planning, cultivation practices, and farm field observations.',
  Technician: 'Maintains farm equipment, machinery logs, and inventory tracking.',
  Farmer: 'Manages assigned crop activities and field harvests.',
}

export function formatRoleDisplayName(roleName) {
  const raw = String(roleName || '').trim()
  if (!raw) return ''
  if (raw.toLowerCase() === 'superadmin') return 'Super Admin'
  return raw
}

export function isSuperAdminRole(roleName) {
  const norm = String(roleName || '').trim().toLowerCase()
  return norm === 'superadmin' || norm === 'super admin'
}

export function isAdministratorRole(roleName) {
  const norm = String(roleName || '').trim().toLowerCase()
  return norm === 'administrator' || norm === 'admin'
}

export function isSystemRole(roleName) {
  const norm = String(roleName || '').trim().toLowerCase()
  return SYSTEM_ROLE_NAMES.has(norm)
}

export function getRoleTypeLabel(roleName) {
  return isSystemRole(roleName) ? 'System' : 'Custom'
}

export function isAuthorizedSuperAdminEditorRole(roleName) {
  return isSuperAdminRole(roleName) || isAdministratorRole(roleName)
}

export function canCurrentUserManageRoles(isLive, sessionInfo, hasServerSuperAdminAccess = false) {
  if (!isLive) return false
  if (isAuthorizedSuperAdminEditorRole(sessionInfo?.rawRole)) return true
  const perms = Array.isArray(sessionInfo?.permissions) ? sessionInfo.permissions : []
  if (perms.some((p) => String(p || '').trim().toLowerCase() === 'roles.manage')) return true
  if (!sessionInfo?.rawRole && hasServerSuperAdminAccess) return true
  return false
}

export function isProtectedSystemRole(roleName) {
  // SuperAdminDbInitializer and DbInitializer enforce full system privileges on both
  // SuperAdmin and Administrator, so they are read-only in the matrix to prevent lockouts.
  return isSuperAdminRole(roleName) || isAdministratorRole(roleName)
}

export function canEditRoleMetadata(roleOrName, canManageRoles) {
  if (!canManageRoles || !roleOrName) return false
  const roleName = typeof roleOrName === 'string' ? roleOrName : roleOrName?.name
  if (!roleName || isSystemRole(roleName)) return false
  if (typeof roleOrName === 'object' && roleOrName?.id !== undefined && roleOrName?.id !== null) {
    return Number(roleOrName.id) > 0
  }
  return true
}

export function canDeleteCustomRole(role, canManageRoles) {
  if (!canManageRoles || !role?.name || isSystemRole(role.name)) return false
  if (role?.id !== undefined && role?.id !== null && !(Number(role.id) > 0)) return false
  return (Number(role.userCount) || 0) === 0
}

export function isPrimaryAdminRole(roleName) {
  return String(roleName || '').trim().toLowerCase() === 'farm owner'
}

export function getRoleScopeMeta(roleName) {
  if (isSuperAdminRole(roleName)) {
    return { label: 'Platform-wide', tone: 'platform' }
  }
  if (isAdministratorRole(roleName)) {
    return { label: 'System & Platform', tone: 'system' }
  }
  return { label: 'Company Account', tone: 'company' }
}

export function getRoleDescription(roleName, serverDescription = '') {
  const cleanServer = String(serverDescription || '').trim()
  if (cleanServer) return cleanServer
  const raw = String(roleName || '').trim()
  return (
    EXTENDED_ROLE_DESCRIPTIONS[raw] ||
    EXTENDED_ROLE_DESCRIPTIONS[formatRoleDisplayName(raw)] ||
    (isSystemRole(raw) ? 'Standard system role.' : 'Custom application role.')
  )
}

export function parseModuleDisplay(mod) {
  const rawLabel = String(mod?.label || mod?.key || '').trim()
  const match = rawLabel.match(/^([^(]+?)\s*\(([^)]+)\)\s*$/)
  if (match) {
    return {
      title: match[1].trim(),
      submodules: match[2].trim(),
    }
  }
  return {
    title: rawLabel,
    submodules: '',
  }
}

export function isModuleActionApplicable(moduleKey, actionKey) {
  const mod = String(moduleKey || '').trim().toLowerCase()
  const act = String(actionKey || '').trim().toLowerCase()
  if (VIEW_ONLY_MODULES.has(mod) && act !== 'view') {
    return false
  }
  return true
}

function decodeJwtPayload(token) {
  try {
    const parts = String(token || '').split('.')
    if (parts.length < 2) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const json = atob(padded)
    return JSON.parse(json)
  } catch {
    return null
  }
}

function extractStringItem(item) {
  if (!item) return ''
  if (typeof item === 'string') return item.trim()
  if (typeof item === 'object') {
    return String(item.name || item.role || item.roleName || '').trim()
  }
  return String(item).trim()
}

function normalizeStringList(candidate) {
  if (!candidate) return []
  if (Array.isArray(candidate)) {
    return candidate.map(extractStringItem).filter(Boolean)
  }
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}

function extractClaimsMatching(claims, suffixKeys) {
  if (!claims || typeof claims !== 'object') return []
  const results = []
  Object.entries(claims).forEach(([key, val]) => {
    const lowerKey = key.toLowerCase()
    if (suffixKeys.some((suffix) => lowerKey === suffix || lowerKey.endsWith(`/${suffix}`))) {
      results.push(...normalizeStringList(val))
    }
  })
  return results
}

function pickPrimarySessionRole(roles) {
  if (!Array.isArray(roles) || roles.length === 0) return ''
  const superAdminMatch = roles.find((r) => isSuperAdminRole(r))
  if (superAdminMatch) return superAdminMatch
  const adminMatch = roles.find((r) => isAdministratorRole(r))
  if (adminMatch) return adminMatch
  return roles[0]
}

export function getCurrentSuperAdminSessionInfo() {
  try {
    if (typeof window === 'undefined') {
      return { rawRole: '', displayRole: 'Administrator', permissions: [], isDevBypass: false }
    }
    const rawUser = window.sessionStorage?.getItem('agriman_sa_user')
    const token = window.sessionStorage?.getItem('agriman_sa_access_token')
    const claims = token ? decodeJwtPayload(token) : null

    const claimPermissions = extractClaimsMatching(claims, ['permission', 'permissions'])

    if (rawUser) {
      const parsedUser = JSON.parse(rawUser)
      const userRoles = [
        ...normalizeStringList(parsedUser?.roles),
        ...normalizeStringList(parsedUser?.userRoles),
        ...normalizeStringList(parsedUser?.roleNames),
        ...normalizeStringList(parsedUser?.role),
        ...normalizeStringList(parsedUser?.roleName),
      ]
      const userPermissions = [
        ...normalizeStringList(parsedUser?.permissions),
        ...claimPermissions,
      ]
      const chosen = pickPrimarySessionRole(userRoles)
      if (chosen) {
        return {
          rawRole: chosen,
          displayRole: formatRoleDisplayName(chosen),
          permissions: userPermissions,
          isDevBypass: false,
        }
      }
    }

    if (token) {
      const claimRoles = extractClaimsMatching(claims, ['role', 'roles'])
      const chosen = pickPrimarySessionRole(claimRoles)
      if (chosen) {
        return {
          rawRole: chosen,
          displayRole: formatRoleDisplayName(chosen),
          permissions: claimPermissions,
          isDevBypass: false,
        }
      }
      return {
        rawRole: 'Administrator',
        displayRole: 'Administrator',
        permissions: claimPermissions,
        isDevBypass: false,
      }
    }

    if (window.sessionStorage?.getItem('agriman_sa_dev_bypass') === '1') {
      return { rawRole: '', displayRole: 'Administrator', permissions: [], isDevBypass: true }
    }
  } catch {
    // ignore storage/parse failures
  }

  return { rawRole: '', displayRole: 'Administrator', permissions: [], isDevBypass: false }
}

export function buildEmptyPermissionsMatrix(modules = PERMISSION_MODULES) {
  const empty = {}
  modules.forEach((mod) => {
    empty[mod.key] = {
      view: false,
      create: false,
      edit: false,
      delete: false,
    }
  })
  return empty
}

export function cloneRolePermissions(rolePerms = {}, modules = PERMISSION_MODULES) {
  const cloned = {}
  modules.forEach((mod) => {
    const existing = rolePerms?.[mod.key] || {}
    cloned[mod.key] = {
      view: Boolean(existing.view),
      create: Boolean(existing.create),
      edit: Boolean(existing.edit),
      delete: Boolean(existing.delete),
    }
  })
  return cloned
}

export function sanitizePermissionsForSave(draftPerms = {}, savedPerms = {}, modules = PERMISSION_MODULES) {
  const payload = {}
  modules.forEach((mod) => {
    payload[mod.key] = {}
    ACTIONS.forEach((act) => {
      payload[mod.key][act.key] = isModuleActionApplicable(mod.key, act.key)
        ? Boolean(draftPerms?.[mod.key]?.[act.key])
        : Boolean(savedPerms?.[mod.key]?.[act.key])
    })
  })
  return payload
}

export function hasAnyEnabledPermission(matrix = {}, modules = PERMISSION_MODULES) {
  return modules.some((mod) =>
    ACTIONS.some(
      (act) => isModuleActionApplicable(mod.key, act.key) && Boolean(matrix?.[mod.key]?.[act.key])
    )
  )
}

export function areRolePermissionsEqual(a = {}, b = {}, modules = PERMISSION_MODULES) {
  return modules.every((mod) =>
    ACTIONS.every((act) => {
      if (!isModuleActionApplicable(mod.key, act.key)) return true
      return Boolean(a?.[mod.key]?.[act.key]) === Boolean(b?.[mod.key]?.[act.key])
    })
  )
}

export function computeRolesKpis({ isLive, loading, hasLoaded, loadError, roles = [], modules = [] }) {
  if (loading && !hasLoaded) {
    return {
      status: 'loading',
      totalRoles: '...',
      activeRoles: '...',
      totalModules: '...',
      totalAssignedUsers: '...',
    }
  }
  if (!isLive || (loadError && !hasLoaded)) {
    return {
      status: 'unavailable',
      totalRoles: '—',
      activeRoles: '—',
      totalModules: '—',
      totalAssignedUsers: '—',
    }
  }
  const totalRoles = roles.length
  const activeRoles = roles.filter((r) => r.isActive !== false).length
  const totalModules = modules.length
  const totalAssignedUsers = roles.reduce((sum, r) => sum + (Number(r.userCount) || 0), 0)

  return {
    status: 'ready',
    totalRoles,
    activeRoles,
    totalModules,
    totalAssignedUsers,
  }
}
