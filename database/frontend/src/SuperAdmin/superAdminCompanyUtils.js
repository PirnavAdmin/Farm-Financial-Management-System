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

export function isValidEmail(value) {
  const email = String(value || '').trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
}

export function isValidMobile(value) {
  const digits = String(value || '').replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15
}

export function isValidPinCode(value) {
  return /^\d{6}$/.test(String(value || '').trim())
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
      message: `Activate "${name}"${code}? This will restore authorized access for ${userScopeText} using existing module and role permissions.`,
    }
  }

  if (targetStatus === 'Inactive') {
    return {
      targetStatus: 'Inactive',
      title: 'Deactivate Company?',
      confirmLabel: 'Deactivate',
      tone: 'danger',
      toastTitle: 'Company deactivated successfully!',
      message: `Deactivate "${name}"${code}? This will revoke active sessions and prevent sign-in for ${userScopeText}. Existing business records and settings will remain preserved.`,
    }
  }

  return {
    targetStatus: 'Suspended',
    title: 'Suspend Company?',
    confirmLabel: 'Suspend',
    tone: 'danger',
    toastTitle: 'Company suspended successfully!',
    message: `Suspend "${name}"${code}? This will revoke active sessions and restrict access for ${userScopeText}. Existing business records and settings will remain preserved.`,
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
