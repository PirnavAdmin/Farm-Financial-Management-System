export function formatRegistrationType(rawType) {
  const t = String(rawType || '').trim().toLowerCase()
  if (t === 'individual') return 'Individual'
  return 'Company'
}

export function formatCompanyDate(value) {
  if (!value) return '—'
  const raw = String(value).trim()
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  if (isoDateOnly) {
    return `${isoDateOnly[3]}/${isoDateOnly[2]}/${isoDateOnly[1]}`
  }
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) return raw
  const dd = String(dt.getDate()).padStart(2, '0')
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const yyyy = dt.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

export function formatCompanyTimestamp(value) {
  if (!value) return '—'
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return formatCompanyDate(value)
  const dd = String(dt.getDate()).padStart(2, '0')
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const yyyy = dt.getFullYear()
  const hh = String(dt.getHours()).padStart(2, '0')
  const min = String(dt.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`
}

export function formatCompanyPhone(value) {
  const raw = String(value || '').trim()
  if (!raw) return '—'
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`
  }
  return raw
}

const RAW_INTERNAL_ERROR_RE =
  /MySqlRetryingExecutionStrategy|user-initiated transactions|Npgsql|SqlException|MySqlException|DbUpdateException|StackTrace|at\s+[A-Z][\w.]+\(|<!DOCTYPE|<html/i

export function buildCompanyFriendlyError(err, action = 'load') {
  const status = err?.response?.status ?? err?.status
  const rawText = [
    typeof err?.response?.data === 'string' ? err.response.data : '',
    err?.response?.data?.message || '',
    err?.response?.data?.detail || '',
    err?.response?.data?.error || '',
    err?.response?.data?.title || '',
    err?.friendlyMessage || '',
    err?.message || '',
  ]
    .filter(Boolean)
    .join(' ')

  if (
    /MySqlRetryingExecutionStrategy/i.test(rawText) ||
    /user-initiated transactions/i.test(rawText)
  ) {
    if (action === 'create_individual') {
      return 'Unable to complete Individual Account registration. Please verify the account status before retrying.'
    }
    if (action === 'create' || action === 'register') {
      return 'Unable to complete company registration. Please verify the company status before retrying.'
    }
    return 'Unable to complete the database operation right now. Please verify the current record status before retrying.'
  }

  if (status === 401) {
    return 'Your Super Admin session has expired. Please sign in again.'
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.'
  }
  if (status === 404) {
    if (action === 'load') return 'Company records endpoint could not be found on the server.'
    return 'The selected company record could not be found. It may have been removed.'
  }
  if (status === 409) {
    if (rawText && !RAW_INTERNAL_ERROR_RE.test(rawText) && rawText.length < 180) {
      return (
        err?.response?.data?.message ||
        err?.friendlyMessage ||
        'A company or email with these details already exists.'
      )
    }
    return 'A company or email with these details already exists.'
  }
  if (status === 400 || status === 422) {
    const clean =
      err?.response?.data?.message ||
      err?.response?.data?.title ||
      (Array.isArray(err?.response?.data?.errors) ? err.response.data.errors[0] : '')
    if (clean && !RAW_INTERNAL_ERROR_RE.test(clean)) return clean
    return 'Please review the entered company details and try again.'
  }
  if (status === 502 || status === 503 || status === 504 || /ERR_NGROK_3200/i.test(rawText)) {
    return 'The backend server is currently offline or unreachable. Please try again once the server is running.'
  }
  if (status >= 500) {
    if (action === 'create_individual') {
      return 'Unable to complete Individual Account registration. Please verify the account status before retrying.'
    }
    if (action === 'create' || action === 'register') {
      return 'Unable to complete company registration. Please verify the company status before retrying.'
    }
    return 'The server encountered an error while processing your request. Please try again later.'
  }
  if (err?.code === 'ECONNABORTED' || /timeout/i.test(rawText)) {
    return 'The request timed out. Please check your connection and try again.'
  }
  if (err?.code === 'ERR_NETWORK' || /network error|failed to fetch/i.test(rawText)) {
    return 'Unable to reach the backend server. Check your internet connection or server status.'
  }

  const candidate = err?.friendlyMessage || err?.response?.data?.message || err?.message || ''
  if (candidate && !RAW_INTERNAL_ERROR_RE.test(candidate)) {
    return candidate
  }

  if (action === 'create' || action === 'register') {
    return 'Unable to complete company registration. Please verify the company status before retrying.'
  }
  if (action === 'update') return 'Unable to update company details right now. Please try again.'
  if (action === 'status') return 'Unable to update company status right now. Please try again.'
  if (action === 'delete') return 'Unable to delete company right now. Please try again.'
  return 'Unable to load companies from the server. Please try again.'
}

export function normalizeCompanyUsersList(res) {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.items)) return res.items
  if (Array.isArray(res?.users)) return res.users
  if (Array.isArray(res?.data)) return res.data
  return []
}

export function normalizeModulesList(res) {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.modules)) return res.modules
  if (Array.isArray(res?.items)) return res.items
  return []
}

export function normalizeAuditLogsList(res) {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.items)) return res.items
  if (Array.isArray(res?.logs)) return res.logs
  return []
}

export function filterCompanyAuditLogs(logs, company) {
  if (!Array.isArray(logs) || !company) return []
  const code = String(company.code || '').trim().toLowerCase()
  const name = String(company.name || '').trim().toLowerCase()
  const id = String(company.id || '').trim().toLowerCase()

  return logs.filter((entry) => {
    const entryCompanyId = String(entry.companyId || entry.tenantId || '').trim().toLowerCase()
    if (id && entryCompanyId && entryCompanyId === id) return true
    const haystack = [
      entry.entityName,
      entry.entityId,
      entry.target,
      entry.targetName,
      entry.description,
      entry.details,
      entry.message,
      entry.companyName,
      entry.companyCode,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    if (code && haystack.includes(code)) return true
    if (name && name.length >= 3 && haystack.includes(name)) return true
    return false
  })
}

export function summarizeCompanyRoles(companyUsers, rolesCatalog = []) {
  const countsByRole = new Map()
  for (const user of Array.isArray(companyUsers) ? companyUsers : []) {
    const rawRoles = Array.isArray(user?.roles) && user.roles.length > 0
      ? user.roles
      : user?.roleName || user?.role
        ? [user.roleName || user.role]
        : ['Unassigned']
    for (const r of rawRoles) {
      const label = String(typeof r === 'string' ? r : r?.displayName || r?.name || 'Unassigned').trim()
      if (!label) continue
      const key = label.toLowerCase()
      const existing = countsByRole.get(key)
      if (existing) {
        existing.userCount += 1
        existing.users.push(user.name || user.fullName || user.email || 'User')
      } else {
        countsByRole.set(key, {
          roleKey: key,
          roleName: label,
          userCount: 1,
          users: [user.name || user.fullName || user.email || 'User'],
        })
      }
    }
  }

  const catalogMap = new Map()
  for (const role of Array.isArray(rolesCatalog) ? rolesCatalog : []) {
    const key = String(role?.roleName || role?.name || '').trim().toLowerCase()
    if (key) catalogMap.set(key, role)
  }

  return Array.from(countsByRole.values())
    .map((entry) => {
      const match = catalogMap.get(entry.roleKey)
      return {
        ...entry,
        displayName: match?.displayName || match?.name || entry.roleName,
        description: match?.description || '',
        isSystemRole: Boolean(match?.isSystemRole),
        permissionCount: Array.isArray(match?.permissions)
          ? match.permissions.filter((p) => p?.allowed || p?.isAllowed).length
          : typeof match?.permissionCount === 'number'
            ? match.permissionCount
            : null,
      }
    })
    .sort((a, b) => b.userCount - a.userCount || a.displayName.localeCompare(b.displayName))
}

export function computeCompanyKpis({
  isLive,
  loading,
  hasLoaded,
  loadError,
  summary = null,
  allCompaniesSnapshot = null,
}) {
  if (loading && !hasLoaded) {
    return {
      status: 'loading',
      totalRegisteredAccounts: '...',
      activeAccounts: '...',
      inactiveOrSuspendedAccounts: '...',
      totalFarmOwners: '...',
      pendingApprovalAccounts: 0,
    }
  }
  if (!isLive || (loadError && !hasLoaded)) {
    return {
      status: 'unavailable',
      totalRegisteredAccounts: '—',
      activeAccounts: '—',
      inactiveOrSuspendedAccounts: '—',
      totalFarmOwners: '—',
      pendingApprovalAccounts: 0,
    }
  }
  if (summary && typeof summary.totalRegisteredAccounts === 'number') {
    return {
      status: 'ready',
      totalRegisteredAccounts: summary.totalRegisteredAccounts,
      activeAccounts: summary.activeAccounts ?? 0,
      inactiveOrSuspendedAccounts: summary.inactiveOrSuspendedAccounts ?? 0,
      pendingApprovalAccounts: summary.pendingApprovalAccounts ?? 0,
      totalFarmOwners: summary.totalFarmOwners ?? summary.totalRegisteredAccounts,
    }
  }
  if (Array.isArray(allCompaniesSnapshot)) {
    const activeAccounts = allCompaniesSnapshot.filter(
      (c) => String(c.status || '').toLowerCase() === 'active'
    ).length
    const inactiveOrSuspendedAccounts = allCompaniesSnapshot.filter((c) => {
      const s = String(c.status || '').toLowerCase()
      return s === 'inactive' || s === 'suspended'
    }).length
    const pendingApprovalAccounts = allCompaniesSnapshot.filter(
      (c) => String(c.status || '').toLowerCase() === 'pending approval'
    ).length
    return {
      status: 'ready',
      totalRegisteredAccounts: allCompaniesSnapshot.length,
      activeAccounts,
      inactiveOrSuspendedAccounts,
      pendingApprovalAccounts,
      totalFarmOwners: allCompaniesSnapshot.filter((c) => Boolean(c.ownerName)).length,
    }
  }
  return {
    status: 'unavailable',
    totalRegisteredAccounts: '—',
    activeAccounts: '—',
    inactiveOrSuspendedAccounts: '—',
    totalFarmOwners: '—',
    pendingApprovalAccounts: 0,
  }
}

export const COMPANY_VALIDATION_MESSAGES = {
  companyName: 'Please enter a valid company name.',
  email: 'Please enter a valid email address.',
  mobile: 'Please enter a valid 10-digit Indian mobile number.',
  pinCode: 'Please enter a valid 6-digit PIN code.',
}

export function isValidCompanyName(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return false
  // Must contain at least one letter or digit; allows spaces, numbers, and legitimate punctuation
  return /[a-zA-Z0-9]/.test(trimmed) && /^[a-zA-Z0-9\s&.,'\-()/]+$/.test(trimmed)
}

export function isValidEmail(value) {
  const email = String(value ?? '').trim()
  if (!email || /\s/.test(email)) return false
  const parts = email.split('@')
  if (parts.length !== 2) return false
  const [local, domain] = parts
  if (!local || !domain) return false
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false
  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return false
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false
  const labels = domain.split('.')
  if (labels.length < 2) return false
  const tld = labels[labels.length - 1]
  if (!/^[a-zA-Z]{2,}$/.test(tld)) return false
  return labels.every(
    (label) =>
      label.length > 0 &&
      !label.startsWith('-') &&
      !label.endsWith('-') &&
      /^[a-zA-Z0-9-]+$/.test(label)
  )
}

export function normalizeIndianMobile(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  // Reject alphabetic characters and unsupported symbols immediately
  if (!/^\+?[\d\s-]+$/.test(raw)) return null
  // '+' is only permitted as a single leading character
  if (raw.includes('+') && !raw.startsWith('+')) return null
  let national = ''
  if (raw.startsWith('+')) {
    const withoutPlus = raw.slice(1).replace(/[\s-]/g, '')
    if (!/^91\d{10}$/.test(withoutPlus)) return null
    national = withoutPlus.slice(2)
  } else {
    const digits = raw.replace(/[\s-]/g, '')
    if (/^\d{10}$/.test(digits)) national = digits
    else if (/^91\d{10}$/.test(digits)) national = digits.slice(2)
    else return null
  }
  return /^[6-9][0-9]{9}$/.test(national) ? national : null
}

export function isValidMobile(value) {
  return normalizeIndianMobile(value) !== null
}

export function isValidPinCode(value) {
  const raw = String(value ?? '').trim()
  return /^[1-9][0-9]{5}$/.test(raw)
}

export function sanitizeCompanyNameInput(value) {
  return String(value ?? '').replace(/^\s+/, '')
}

export function sanitizeEmailInput(value) {
  return String(value ?? '').replace(/\s+/g, '')
}

/**
 * Real-time mobile input restriction helper.
 * - Single-char typing: blocks alphabets/unsupported symbols and blocks >10 national digits.
 * - Multi-char paste: does NOT silently strip letters/symbols into a valid mobile number;
 *   returns the raw pasted value with invalidPaste=true so inline validation rejects it clearly.
 */
export function sanitizeMobileInput(nextValue, prevValue = '') {
  const raw = String(nextValue ?? '')
  const prev = String(prevValue ?? '')

  // Always allow deletions / clearing
  if (raw.length <= prev.length) {
    return { value: raw, invalidPaste: false, blocked: false }
  }

  const isMultiCharInsert = raw.length - prev.length > 1

  // Reject alphabets or unsupported characters
  const hasInvalidChars = !/^\+?[\d\s-]*$/.test(raw) || raw.slice(1).includes('+')
  if (hasInvalidChars) {
    if (isMultiCharInsert) {
      return { value: raw, invalidPaste: true, blocked: false }
    }
    return { value: prev, invalidPaste: false, blocked: true }
  }

  // Count national digits (allowing optional leading +91 or 91 prefix)
  const startsWithPlus = raw.startsWith('+')
  const digitsOnly = raw.replace(/\D/g, '')
  let maxDigits = 10
  let nationalPart = digitsOnly
  if (startsWithPlus) {
    if (digitsOnly.length === 1 && digitsOnly !== '9') {
      return isMultiCharInsert
        ? { value: raw, invalidPaste: true, blocked: false }
        : { value: prev, invalidPaste: false, blocked: true }
    }
    if (digitsOnly.length >= 2 && !digitsOnly.startsWith('91')) {
      return isMultiCharInsert
        ? { value: raw, invalidPaste: true, blocked: false }
        : { value: prev, invalidPaste: false, blocked: true }
    }
    maxDigits = 12
    nationalPart = digitsOnly.length > 2 ? digitsOnly.slice(2) : ''
  } else if (digitsOnly.startsWith('91') && digitsOnly.length > 10) {
    maxDigits = 12
    nationalPart = digitsOnly.slice(2)
  }

  // Block invalid starting digit (Indian mobile must start with 6, 7, 8, or 9)
  if (nationalPart.length > 0 && !/^[6-9]/.test(nationalPart)) {
    return isMultiCharInsert
      ? { value: raw, invalidPaste: true, blocked: false }
      : { value: prev, invalidPaste: false, blocked: true }
  }

  if (digitsOnly.length > maxDigits) {
    if (isMultiCharInsert) {
      return { value: raw, invalidPaste: true, blocked: false }
    }
    return { value: prev, invalidPaste: false, blocked: true }
  }

  return { value: raw, invalidPaste: false, blocked: false }
}

/**
 * Real-time Indian PIN code restriction helper.
 * - Numeric digits only, max 6 digits, first digit must not be zero.
 */
export function sanitizePinCodeInput(value) {
  const digits = String(value ?? '').replace(/\D/g, '')
  return digits.replace(/^0+/, '').slice(0, 6)
}

const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_PHOTO_BYTES = 5 * 1024 * 1024

export function validatePhotoFile(file) {
  if (!file) return { valid: false, message: 'No file selected.' }
  if (!ALLOWED_PHOTO_TYPES.has(file.type)) {
    return { valid: false, message: 'Unsupported image format. Choose JPG, PNG, or WEBP.' }
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return { valid: false, message: 'Image size must be 5 MB or smaller.' }
  }
  return { valid: true, message: '' }
}

export function buildCompanyStatusConfirm(company, targetStatus) {
  const name = company?.name || 'this account'
  const code = company?.code ? ` (${company.code})` : ''
  const owner = company?.ownerName ? ` Primary Admin: ${company.ownerName}.` : ''
  const usersCount = typeof company?.userCount === 'number' ? company.userCount : null
  const userScopeText =
    usersCount !== null
      ? `${usersCount} assigned ${usersCount === 1 ? 'user' : 'users'} under this account`
      : 'all associated company users'

  if (targetStatus === 'Active') {
    return {
      targetStatus: 'Active',
      title: 'Activate Company?',
      confirmLabel: 'Activate',
      tone: 'success',
      toastTitle: 'Company activated successfully!',
      message: `Activate "${name}"${code}?${owner} This will restore authorized access for ${userScopeText} using existing module and role permissions.`,
    }
  }

  if (targetStatus === 'Inactive') {
    return {
      targetStatus: 'Inactive',
      title: 'Deactivate Company?',
      confirmLabel: 'Deactivate',
      tone: 'danger',
      toastTitle: 'Company deactivated successfully!',
      message: `Deactivate "${name}"${code}?${owner} This will revoke active sessions and prevent sign-in for ${userScopeText}. Existing business records and settings will remain preserved.`,
    }
  }

  return {
    targetStatus: 'Suspended',
    title: 'Suspend Company?',
    confirmLabel: 'Suspend',
    tone: 'danger',
    toastTitle: 'Company suspended successfully!',
    message: `Suspend "${name}"${code}?${owner} This will revoke active sessions and restrict access for ${userScopeText}. Existing business records and settings will remain preserved.`,
  }
}

export function buildCompanyDeleteConfirm(company) {
  const name = company?.name || 'this company'
  const code = company?.code ? ` (${company.code})` : ''
  return {
    mode: 'delete',
    title: 'Delete Company?',
    confirmLabel: 'Delete Company',
    tone: 'danger',
    toastTitle: 'Company deleted successfully!',
    message: `Archive and remove "${name}"${code} from active Company Management listings? Active user sessions for this company will be revoked while existing database history remains preserved.`,
  }
}

export const SA_COMPANY_DRAFT_KEY = 'agriman_sa_company_draft'

export function loadCompanyRegistrationDraft() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null
    const raw = window.sessionStorage.getItem(SA_COMPANY_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return parsed
  } catch {
    return null
  }
}

export function saveCompanyRegistrationDraft(draft) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage || !draft) return
    const safeDraft = {
      registrationType: draft.registrationType === 'company' ? 'company' : 'individual',
      step: Number(draft.step) || 1,
      individual: draft.individual
        ? { ...draft.individual, photoPreviewUrl: '' }
        : undefined,
      company: draft.company ? { ...draft.company } : undefined,
      owner: draft.owner ? { ...draft.owner, photoPreviewUrl: '' } : undefined,
      farms: Array.isArray(draft.farms) ? draft.farms : [],
    }
    window.sessionStorage.setItem(SA_COMPANY_DRAFT_KEY, JSON.stringify(safeDraft))
  } catch {
    // ignore storage quota errors
  }
}

export function clearCompanyRegistrationDraft() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return
    window.sessionStorage.removeItem(SA_COMPANY_DRAFT_KEY)
  } catch {
    // ignore storage errors
  }
}
