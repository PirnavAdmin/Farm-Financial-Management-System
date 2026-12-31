/**
 * Pure utility functions for Super Admin → Users (/super-admin/users).
 * Strictly aligned with backend SuperAdminUserDto and API contracts.
 */

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Validates Indian and international 10-to-15 digit mobile numbers,
 * handling optional +91 / 91 prefix and spaces/hyphens cleanly.
 */
export function normalizePhoneDigits(raw) {
  return String(raw || '').replace(/[^\d]/g, '')
}

export function isValidMobileNumber(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return false
  const digits = normalizePhoneDigits(trimmed)
  if (digits.length === 10) return /^[6-9]\d{9}$/.test(digits)
  if (digits.length === 12 && digits.startsWith('91')) {
    return /^[6-9]\d{9}$/.test(digits.slice(2))
  }
  return digits.length >= 10 && digits.length <= 15
}

export function formatMobileDisplay(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return '—'
  const digits = normalizePhoneDigits(trimmed)
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2)
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`
  }
  return trimmed
}

export function isValidEmailAddress(raw) {
  const trimmed = String(raw || '').trim()
  return trimmed.length > 0 && EMAIL_REGEX.test(trimmed)
}

export function isPrimaryAdminUser(user) {
  if (!user) return false
  return Boolean(
    user.isPrimaryOwner ||
      String(user.role || '').trim().toLowerCase() === 'farm owner'
  )
}

export function getUserStatusBadgeClass(status) {
  const s = String(status || '').trim().toLowerCase()
  if (s === 'active') return 'sa-status-success'
  if (s === 'inactive') return 'sa-status-danger'
  if (s === 'suspended') return 'sa-status-warning'
  if (s === 'pending' || s === 'pending approval') return 'sa-status-warning'
  return 'sa-status-info'
}

export function formatUserDateTime(value, fallback = '—') {
  if (!value) return fallback
  const raw = String(value).trim()
  if (!raw || raw.toLowerCase() === 'never') return raw || fallback
  if (raw.toLowerCase().includes('never')) return raw
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Resolves company display info without falsely labeling company users
 * as "Individual (Personal)" when company metadata is missing.
 */
export function resolveUserCompanyDisplay(user, companies = []) {
  if (!user) {
    return { label: 'Unavailable', code: '', isIndividual: false, unavailable: true }
  }

  const matched =
    user.companyId != null
      ? companies.find((c) => String(c.id) === String(user.companyId))
      : user.tenantId
        ? companies.find((c) => c.tenantId && String(c.tenantId) === String(user.tenantId))
        : null

  const accountTypeLower = String(user.accountType || '').trim().toLowerCase()
  const rawName = String(user.companyName || '').trim()

  if (matched) {
    const isInd = String(matched.type || '').trim().toLowerCase() === 'individual'
    return {
      label: matched.name || rawName || 'Company unavailable',
      code: matched.code || '',
      isIndividual: isInd,
      unavailable: false,
    }
  }

  if (user.companyId != null || accountTypeLower === 'company') {
    if (rawName && rawName.toLowerCase() !== 'individual (personal)' && rawName.toLowerCase() !== 'unassigned') {
      return { label: rawName, code: '', isIndividual: false, unavailable: false }
    }
    return {
      label: 'Company unavailable',
      code: '',
      isIndividual: false,
      unavailable: true,
    }
  }

  if (accountTypeLower === 'individual' || (!user.companyId && !user.tenantId)) {
    return {
      label: rawName && rawName.toLowerCase() !== 'unassigned' ? rawName : 'Individual (Personal)',
      code: '',
      isIndividual: true,
      unavailable: false,
    }
  }

  return {
    label: rawName || 'Unavailable',
    code: '',
    isIndividual: false,
    unavailable: !rawName,
  }
}

export function extractRolesList(rolesRes) {
  const raw = Array.isArray(rolesRes?.roles)
    ? rolesRes.roles
    : Array.isArray(rolesRes?.Roles)
      ? rolesRes.Roles
      : Array.isArray(rolesRes?.data?.roles)
        ? rolesRes.data.roles
        : Array.isArray(rolesRes?.items)
          ? rolesRes.items
          : Array.isArray(rolesRes)
            ? rolesRes
            : []

  const seen = new Set()
  const list = []
  for (const item of raw) {
    const name = typeof item === 'string' ? item.trim() : String(item?.name || item?.roleName || '').trim()
    if (!name) continue
    const isActive = typeof item === 'object' && item !== null && typeof item.isActive === 'boolean'
      ? item.isActive
      : true
    if (!isActive) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    list.push({
      id: item?.id ?? name,
      name,
      description: item?.description || '',
    })
  }
  return list
}

/**
 * Computes accurate summary KPIs ONLY when the full dataset is present.
 * Never fabricates global totals from a partial paginated slice.
 */
export function computeUserKpis({
  isLive,
  loading,
  hasLoaded,
  loadError,
  allUsers = [],
  totalCount = null,
}) {
  if (loading && !hasLoaded) {
    return {
      status: 'loading',
      totalUsers: '...',
      activeUsers: '...',
      inactiveUsers: '...',
      primaryAdmins: '...',
      isComplete: false,
    }
  }
  if (!isLive && !hasLoaded) {
    return {
      status: 'ready',
      totalUsers: allUsers.length,
      activeUsers: allUsers.filter((u) => u.status === 'Active').length,
      inactiveUsers: allUsers.filter((u) => u.status !== 'Active').length,
      primaryAdmins: allUsers.filter(isPrimaryAdminUser).length,
      isComplete: true,
    }
  }
  if (loadError && !hasLoaded) {
    return {
      status: 'unavailable',
      totalUsers: '—',
      activeUsers: '—',
      inactiveUsers: '—',
      primaryAdmins: '—',
      isComplete: false,
    }
  }

  const authoritativeTotal = typeof totalCount === 'number' ? totalCount : allUsers.length
  const isComplete = allUsers.length >= authoritativeTotal

  return {
    status: 'ready',
    totalUsers: authoritativeTotal,
    activeUsers: isComplete ? allUsers.filter((u) => u.status === 'Active').length : '—',
    inactiveUsers: isComplete ? allUsers.filter((u) => u.status === 'Inactive').length : '—',
    primaryAdmins: isComplete ? allUsers.filter(isPrimaryAdminUser).length : '—',
    isComplete,
  }
}

export function validateUserForm(form, { mode = 'add', accountType = 'company' } = {}) {
  const errors = {}
  const name = String(form?.name || '').trim()
  const email = String(form?.email || '').trim()
  const mobile = String(form?.mobile || '').trim()
  const role = String(form?.role || '').trim()
  const password = String(form?.password || '')
  const confirmPassword = String(form?.confirmPassword || '')

  if (!name) {
    errors.name = 'Full name is required.'
  } else if (name.length > 100) {
    errors.name = 'Full name must be 100 characters or fewer.'
  }

  if (!email) {
    errors.email = 'Email address is required.'
  } else if (!isValidEmailAddress(email)) {
    errors.email = 'Enter a valid email address.'
  }

  if (!mobile) {
    errors.mobile = 'Mobile number is required.'
  } else if (!isValidMobileNumber(mobile)) {
    errors.mobile = 'Enter a valid 10-digit Indian mobile number (with optional +91).'
  }

  if (mode === 'add' && accountType === 'company' && !form?.companyId) {
    errors.companyId = 'Please select a company.'
  }

  if (!role) {
    errors.role = 'Role is required.'
  }

  if (mode === 'add' && (password || confirmPassword)) {
    if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.'
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.'
    }
  }

  return errors
}

export function filterUsersLocal(users = [], { search = '', companyFilter = 'All', roleFilter = 'All', statusFilter = 'All' } = {}) {
  const q = String(search || '').trim().toLowerCase()
  const qDigits = normalizePhoneDigits(q)

  return users.filter((u) => {
    const matchesCompany =
      companyFilter === 'All' ||
      (companyFilter === 'Individual'
        ? u.companyId == null && String(u.accountType || '').toLowerCase() === 'individual'
        : String(u.companyId) === String(companyFilter))
    const matchesRole = roleFilter === 'All' || String(u.role || '').toLowerCase() === roleFilter.toLowerCase()
    const matchesStatus = statusFilter === 'All' || String(u.status || '').toLowerCase() === statusFilter.toLowerCase()

    if (!matchesCompany || !matchesRole || !matchesStatus) return false
    if (!q) return true

    const mobileRaw = String(u.mobile || '').toLowerCase()
    const mobileDigits = normalizePhoneDigits(u.mobile)
    return (
      String(u.name || '').toLowerCase().includes(q) ||
      String(u.companyName || '').toLowerCase().includes(q) ||
      String(u.email || '').toLowerCase().includes(q) ||
      String(u.userCode || '').toLowerCase().includes(q) ||
      mobileRaw.includes(q) ||
      (qDigits.length >= 3 && mobileDigits.includes(qDigits))
    )
  })
}

export function getFriendlyStatusError(err, fallback = 'Operation failed. Please try again.') {
  const status = err?.response?.status
  if (err?.friendlyMessage) return err.friendlyMessage
  const serverMsg = err?.response?.data?.message
  if (serverMsg) return serverMsg
  if (status === 400) return 'Validation failed. Please review the entered details.'
  if (status === 401) return 'Your Super Admin session has expired. Please sign in again.'
  if (status === 403) return 'You do not have permission to perform this action.'
  if (status === 404) return 'The requested user or company was not found.'
  if (status === 409) return 'A user with this email address already exists.'
  if (status >= 500) return 'Server error occurred. Please try again shortly.'
  return err?.message || fallback
}
