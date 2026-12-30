export const MODULE_CATALOG_META = {
  dashboard: {
    name: 'Dashboard',
    isProtected: true,
    submodules: ['Executive Dashboard'],
    dependencies: [],
    dependents: [],
  },
  masters: {
    name: 'Masters',
    isProtected: false,
    submodules: ['Farmers', 'Farms', 'Crops', 'Products', 'Suppliers'],
    dependencies: [],
    dependents: ['agriculture', 'finance', 'inventory', 'sales', 'reports'],
  },
  agriculture: {
    name: 'Agriculture Operations',
    isProtected: false,
    submodules: ['Crop Season', 'Crop Activities', 'Labour Management', 'Machinery Usage'],
    dependencies: ['masters'],
    dependents: ['reports'],
  },
  finance: {
    name: 'Finance & Accounting',
    isProtected: false,
    submodules: ['Income', 'Expenses', 'Payments', 'Receipts', 'Loans & Finance', 'Bank Accounts'],
    dependencies: ['masters'],
    dependents: ['reports'],
  },
  inventory: {
    name: 'Inventory & Purchases',
    isProtected: false,
    submodules: [
      'Purchases',
      'Stock In',
      'Stock Out',
      'Stock Transfer',
      'Stock Adjustment',
      'Stock Ledger',
      'Low Stock',
    ],
    dependencies: ['masters'],
    dependents: ['sales', 'reports'],
  },
  sales: {
    name: 'Sales & Receivables',
    isProtected: false,
    submodules: ['Customers', 'Sales', 'Receivables'],
    dependencies: ['masters', 'inventory'],
    dependents: ['reports'],
  },
  reports: {
    name: 'Reports',
    isProtected: false,
    submodules: ['Financial Reports', 'Agriculture Reports', 'Inventory Reports'],
    dependencies: ['masters', 'agriculture', 'finance', 'inventory', 'sales'],
    dependents: [],
  },
  notifications: {
    name: 'Notifications',
    isProtected: false,
    submodules: ['Notification Center', 'Operational Alerts'],
    dependencies: [],
    dependents: [],
  },
  docImport: {
    name: 'Document Import',
    isProtected: false,
    submodules: ['PDF Import', 'Word Import', 'OCR Scan Import'],
    dependencies: [],
    dependents: [],
  },
}

const SCREEN_TO_MODULE_MAP = {
  dashboard: 'dashboard',
  masters: 'masters',
  farmers: 'masters',
  farms: 'masters',
  crops: 'masters',
  'crop management': 'masters',
  'crop master': 'masters',
  'crop varieties': 'masters',
  products: 'masters',
  suppliers: 'masters',
  agriculture: 'agriculture',
  'crop season': 'agriculture',
  'crop seasons': 'agriculture',
  'crop activities': 'agriculture',
  'labour management': 'agriculture',
  'labour attendance': 'agriculture',
  labour: 'agriculture',
  'labour master': 'agriculture',
  'labour payments': 'agriculture',
  'machinery usage': 'agriculture',
  machinery: 'agriculture',
  'machinery & equipment': 'agriculture',
  'machinery & equipments': 'agriculture',
  'machinery and equipments': 'agriculture',
  'agriculture machinery': 'agriculture',
  finance: 'finance',
  income: 'finance',
  expenses: 'finance',
  payments: 'finance',
  receipts: 'finance',
  loans: 'finance',
  'loans & finance': 'finance',
  'bank accounts': 'finance',
  inventory: 'inventory',
  purchases: 'inventory',
  'stock in': 'inventory',
  'stock out': 'inventory',
  'stock transfer': 'inventory',
  'stock adjustment': 'inventory',
  'stock ledger': 'inventory',
  'low stock': 'inventory',
  sales: 'sales',
  'sales transactions': 'sales',
  customers: 'sales',
  receivables: 'sales',
  'payments & receivables': 'sales',
  reports: 'reports',
  notifications: 'notifications',
}

export function getModuleKeyForScreen(screenName) {
  if (!screenName) return null
  const raw = String(screenName).trim()
  if (raw.startsWith('Reports/') || raw.startsWith('Reports:')) return 'reports'
  return SCREEN_TO_MODULE_MAP[raw.toLowerCase()] || null
}

export function filterSidebarMenuByEnabledModules(menuGroups = [], enabledModules = null) {
  if (!Array.isArray(enabledModules)) return menuGroups
  const allowed = new Set(enabledModules.map((k) => String(k || '').trim().toLowerCase()))
  return menuGroups.filter((group) => {
    const key = getModuleKeyForScreen(group.label)
    if (!key) return true // e.g. Settings, Help & Support remain accessible
    return allowed.has(key)
  })
}

export function getModuleMeta(key) {
  if (!key) return null
  const foundKey = Object.keys(MODULE_CATALOG_META).find(
    (k) => k.toLowerCase() === String(key).trim().toLowerCase()
  )
  return foundKey ? MODULE_CATALOG_META[foundKey] : null
}

export function normalizeModuleItem(raw = {}) {
  const meta = getModuleMeta(raw.key)
  const globalEnabled = Boolean(raw.enabled ?? raw.isEnabled)
  return {
    key: raw.key || '',
    name: raw.name || meta?.name || raw.key || 'Module',
    description: raw.description || '',
    enabled: globalEnabled,
    companyAssigned: typeof raw.companyAssigned === 'boolean' ? raw.companyAssigned : null,
    companyEnabled: typeof raw.companyEnabled === 'boolean' ? raw.companyEnabled : null,
    tenants: typeof raw.tenants === 'number' ? raw.tenants : null,
    totalCompanies: typeof raw.totalCompanies === 'number' ? raw.totalCompanies : null,
    isProtected: typeof raw.isProtected === 'boolean' ? raw.isProtected : Boolean(meta?.isProtected),
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 99,
    updatedAt: raw.updatedAt || null,
    submodules:
      Array.isArray(raw.submodules) && raw.submodules.length > 0
        ? raw.submodules
        : meta?.submodules || [],
    dependencies:
      Array.isArray(raw.dependencies) ? raw.dependencies : meta?.dependencies || [],
    dependents:
      Array.isArray(raw.dependents) ? raw.dependents : meta?.dependents || [],
    assignedCompanies: Array.isArray(raw.assignedCompanies) ? raw.assignedCompanies : [],
  }
}

export function isModuleEffectiveEnabled(mod, scopeCompanyId) {
  if (!mod) return false
  if (!scopeCompanyId) return Boolean(mod.enabled)
  if (!mod.enabled) return false
  if (typeof mod.companyEnabled === 'boolean') return mod.companyEnabled
  if (typeof mod.companyAssigned === 'boolean') return mod.companyAssigned
  return Boolean(mod.enabled)
}

export function mergeCompanyModuleState(modules = [], companyDetail = null) {
  if (!Array.isArray(modules) || modules.length === 0 || !companyDetail) return modules
  if (modules.some((m) => typeof m.companyEnabled === 'boolean')) return modules
  if (!Array.isArray(companyDetail.enabledModuleKeys)) return modules

  const enabledKeys = companyDetail.enabledModuleKeys.map((k) => String(k || '').trim().toLowerCase())
  // Legacy companies created before company_modules seeding have zero rows; keep global state until seeded.
  if (enabledKeys.length === 0) return modules

  const enabledSet = new Set(enabledKeys)
  return modules.map((mod) => {
    const keyLower = String(mod.key || '').trim().toLowerCase()
    const inCompany = mod.isProtected ? Boolean(mod.enabled) : enabledSet.has(keyLower)
    return {
      ...mod,
      companyAssigned: true,
      companyEnabled: Boolean(mod.enabled) && inCompany,
    }
  })
}

export function computeModuleKpis({
  isLive,
  loading,
  hasLoaded,
  loadError,
  modules = [],
  totalCompanies = null,
  scopeCompanyId = null,
}) {
  if (loading && !hasLoaded) {
    return {
      status: 'loading',
      totalModules: '...',
      enabledModules: '...',
      disabledModules: '...',
      totalCompanies: '...',
    }
  }
  if (!isLive || (loadError && !hasLoaded)) {
    return {
      status: 'unavailable',
      totalModules: '—',
      enabledModules: '—',
      disabledModules: '—',
      totalCompanies: '—',
    }
  }
  const totalModules = modules.length
  const enabledModules = modules.filter((m) => isModuleEffectiveEnabled(m, scopeCompanyId)).length
  const disabledModules = totalModules - enabledModules
  const companiesMetric =
    typeof totalCompanies === 'number'
      ? totalCompanies
      : typeof modules[0]?.totalCompanies === 'number'
        ? modules[0].totalCompanies
        : '—'

  return {
    status: 'ready',
    totalModules,
    enabledModules,
    disabledModules,
    totalCompanies: companiesMetric,
  }
}

export function filterModulesList(modules = [], { search = '', statusFilter = 'all', scopeCompanyId = null } = {}) {
  const q = String(search || '').trim().toLowerCase()
  return modules.filter((mod) => {
    const active = isModuleEffectiveEnabled(mod, scopeCompanyId)
    if (statusFilter === 'enabled' && !active) return false
    if (statusFilter === 'disabled' && active) return false
    if (!q) return true
    const inName = mod.name.toLowerCase().includes(q)
    const inKey = mod.key.toLowerCase().includes(q)
    const inDesc = (mod.description || '').toLowerCase().includes(q)
    const inSubs = (mod.submodules || []).some((s) => s.toLowerCase().includes(q))
    return inName || inKey || inDesc || inSubs
  })
}

export function buildModuleToggleConfirmation({
  mod,
  nextEnabled,
  scopeCompany = null,
  allModules = [],
}) {
  const isGlobal = !scopeCompany
  const actionLabel = nextEnabled ? 'Enable' : 'Disable'

  const activeDependents = (mod.dependents || [])
    .map((depKey) => allModules.find((m) => m.key.toLowerCase() === depKey.toLowerCase()))
    .filter((dep) => dep && isModuleEffectiveEnabled(dep, scopeCompany?.id || null))
    .map((dep) => dep.name)

  const missingPrereqs = (mod.dependencies || [])
    .map((reqKey) => allModules.find((m) => m.key.toLowerCase() === reqKey.toLowerCase()))
    .filter((req) => req && !isModuleEffectiveEnabled(req, scopeCompany?.id || null))
    .map((req) => req.name)

  const parts = []
  if (isGlobal) {
    const countText =
      typeof mod.tenants === 'number'
        ? ` This platform-wide change will affect ${mod.tenants} currently active ${mod.tenants === 1 ? 'company' : 'companies'}.`
        : ' This change applies across the entire AGRIMAN platform.'
    parts.push(`${actionLabel} "${mod.name}" globally across all companies.${countText}`)
  } else {
    parts.push(
      `${actionLabel} "${mod.name}" specifically for company "${scopeCompany.name}" (${scopeCompany.code}). Other companies will not be affected.`
    )
  }

  if (!nextEnabled && activeDependents.length > 0) {
    parts.push(
      `Dependency impact: ${activeDependents.join(', ')} rely on ${mod.name} data and workflows.`
    )
  }
  if (nextEnabled && missingPrereqs.length > 0) {
    parts.push(
      `Prerequisite notice: ${missingPrereqs.join(', ')} ${missingPrereqs.length === 1 ? 'is' : 'are'} currently disabled in this scope.`
    )
  }
  if (!nextEnabled) {
    parts.push('Existing company records and historical transactions will remain preserved and untouched.')
  }

  return {
    title: `${actionLabel} ${mod.name}${isGlobal ? ' (Platform-wide)' : ` (${scopeCompany.code})`}`,
    message: parts.join(' '),
    confirmLabel: `${actionLabel} Module`,
    tone: nextEnabled ? 'success' : 'danger',
  }
}

export const SUBMODULE_DESCRIPTIONS = {
  'Executive Dashboard': 'Key farm KPIs, income/expense summaries, and operational snapshots.',
  Farmers: 'Farmer profiles, contact details, addresses, and bank accounts.',
  Farms: 'Farm locations, land ownership, rental lands, and farm documents.',
  Crops: 'Crop master list, categories, varieties, and default units.',
  Products: 'Agricultural input and stock product catalog with crop links.',
  Suppliers: 'Supplier directory, transactions, payments, and ledger.',
  'Crop Season': 'Seasonal crop planning, sowing schedules, and timelines.',
  'Crop Activities': 'Daily field tasks, activity expenses, and input consumption.',
  'Labour Management': 'Worker directory, daily attendance, work types, and wage payments.',
  'Machinery Usage': 'Equipment inventory, usage logs, rentals, and maintenance expenses.',
  Income: 'Farm revenue and income transaction records.',
  Expenses: 'Operating and field expense tracking by category.',
  Payments: 'Outgoing supplier, labour, and operational payment vouchers.',
  Receipts: 'Incoming customer and farm receipt records.',
  'Loans & Finance': 'Loan accounts, EMI tracking, and repayment schedules.',
  'Bank Accounts': 'Company bank and cash account balances.',
  Purchases: 'Purchase orders, supplier billing, and automatic stock receipt.',
  'Stock In': 'Inbound inventory receipts and opening stock entries.',
  'Stock Out': 'Material consumption and outbound stock records.',
  'Stock Transfer': 'Stock movement between farm storage locations.',
  'Stock Adjustment': 'Manual positive or negative stock corrections with reasons.',
  'Stock Ledger': 'Chronological audit trail of all stock movements and balances.',
  'Low Stock': 'Alerts for products below configured minimum stock thresholds.',
  Customers: 'Buyer and customer directory for farm produce sales.',
  Sales: 'Sales transactions, invoicing, and produce dispatch records.',
  Receivables: 'Pending buyer payments and collection follow-ups.',
  'Financial Reports': 'Daily, monthly, annual income/expense, and cash flow reports.',
  'Agriculture Reports': 'Crop-wise profit, activity, labour, and machinery reports.',
  'Inventory Reports': 'Stock valuation, movement, purchase, and low stock reports.',
  'Notification Center': 'Central feed for unread and historical system notifications.',
  'Operational Alerts': 'Low stock, overdue payment, and activity reminder alerts.',
  'PDF Import': 'Extract structured farm records from PDF documents.',
  'Word Import': 'Import tables and text from Word (.docx) files.',
  'OCR Scan Import': 'Read text from scanned images using OCR processing.',
}

export function getSubmoduleDescription(name) {
  if (!name) return ''
  return SUBMODULE_DESCRIPTIONS[String(name).trim()] || ''
}

export function getDirectDependentsForModule(moduleKey, allModules = []) {
  if (!moduleKey || !Array.isArray(allModules)) return []
  const target = String(moduleKey).trim().toLowerCase()
  return allModules.filter(
    (m) =>
      Array.isArray(m.dependencies) &&
      m.dependencies.some((dep) => String(dep || '').trim().toLowerCase() === target)
  )
}

export function validateModuleToggle({ mod, nextEnabled, scopeCompany = null, allModules = [] }) {
  if (!mod) {
    return { allowed: false, title: 'Invalid module', message: 'Module metadata is missing.' }
  }

  if (mod.isProtected && !nextEnabled) {
    return {
      allowed: false,
      title: 'Protected core module',
      message: `${mod.name} is a core module required for AGRIMAN workspace access and cannot be disabled.`,
    }
  }

  if (!mod.enabled && nextEnabled) {
    return {
      allowed: false,
      title: 'Globally disabled module',
      message: `${mod.name} is disabled platform-wide and cannot be enabled at the company level.`,
    }
  }

  const companyId = scopeCompany ? Number(scopeCompany.id) : null
  if (!nextEnabled) {
    const activeDependents = getDirectDependentsForModule(mod.key, allModules)
      .filter((dep) => isModuleEffectiveEnabled(dep, companyId))
      .map((dep) => dep.name)

    if (activeDependents.length > 0) {
      const verb = activeDependents.length === 1 ? 'depends' : 'depend'
      const noun = activeDependents.length === 1 ? 'module' : 'modules'
      return {
        allowed: false,
        title: 'Dependency constraint',
        message: `${mod.name} cannot be disabled because ${activeDependents.join(', ')} ${verb} on it. Disable the dependent ${noun} first.`,
      }
    }
  } else {
    const missingDeps = (mod.dependencies || [])
      .map((reqKey) => allModules.find((m) => m.key.toLowerCase() === String(reqKey).toLowerCase()))
      .filter((req) => req && !isModuleEffectiveEnabled(req, companyId))
      .map((req) => req.name)

    if (missingDeps.length > 0) {
      const noun = missingDeps.length === 1 ? 'module' : 'modules'
      return {
        allowed: false,
        title: 'Missing required dependency',
        message: `${mod.name} cannot be enabled because it depends on ${missingDeps.join(', ')}. Enable the required ${noun} first.`,
      }
    }
  }

  return { allowed: true }
}

export function formatModuleDate(value) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not recorded'
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
