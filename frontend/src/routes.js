import { REPORTS_CATALOG, getReportById } from './Reports/reportsCatalog.js'

// Canonical URL paths for every AGRIMAN screen and submodule.
export const PUBLIC_ROUTES = {
  landing: '/',
  login: '/login',
}

export const SUPER_ADMIN_PUBLIC_ROUTE = '/super-admin/login'

export const SUPER_ADMIN_ROUTES = [
  { path: '/super-admin/dashboard', active: 'SA_Dashboard' },
  { path: '/super-admin/companies', active: 'SA_Companies' },
  { path: '/super-admin/users', active: 'SA_Users' },
  { path: '/super-admin/roles', active: 'SA_Roles' },
  { path: '/super-admin/modules', active: 'SA_Modules' },
  { path: '/super-admin/agricultural-data', active: 'SA_AgriData' },
  { path: '/super-admin/integrations', active: 'SA_Integrations' },
  { path: '/super-admin/monitoring', active: 'SA_Monitoring' },
  { path: '/super-admin/audit-logs', active: 'SA_AuditLogs' },
  { path: '/super-admin/settings', active: 'SA_Settings' },
]

export function getPathForSuperAdminScreen(activeKey) {
  const matched = SUPER_ADMIN_ROUTES.find((entry) => entry.active === activeKey)
  return matched ? matched.path : '/super-admin/dashboard'
}

export const SCREEN_ROUTES = [
  { path: '/dashboard', active: 'Dashboard', aliases: ['dashboard'] },

  // Masters
  { path: '/masters/farmers', active: 'Farmers', aliases: ['farmers'] },
  { path: '/masters/farms', active: 'Farms', aliases: ['farms'] },
  {
    path: '/masters/crops',
    active: 'Crops',
    aliases: ['crops', 'crop management', 'crop master', 'crop varieties'],
  },
  { path: '/masters/products', active: 'Products', aliases: ['products'] },
  { path: '/masters/suppliers', active: 'Suppliers', aliases: ['suppliers'] },

  // Agriculture
  {
    path: '/agriculture/crop-season',
    active: 'Crop Season',
    aliases: ['crop season', 'crop seasons'],
  },
  { path: '/agriculture/crop-activities', active: 'Crop Activities', aliases: ['crop activities'] },
  {
    path: '/agriculture/labour-management',
    active: 'Labour Management',
    labourTab: 'labourers',
    aliases: ['labour management', 'labour', 'labour master'],
  },
  {
    path: '/agriculture/labour-attendance',
    active: 'Labour Attendance',
    labourTab: 'attendance',
    aliases: ['labour attendance'],
  },
  {
    path: '/agriculture/labour-payments',
    active: 'Labour Payments',
    labourTab: 'payments',
    aliases: ['labour payments'],
  },
  {
    path: '/agriculture/machinery-usage',
    active: 'Machinery Usage',
    aliases: [
      'machinery usage',
      'machinery',
      'machinery & equipment',
      'machinery & equipments',
      'machinery and equipments',
      'agriculture machinery',
    ],
  },

  // Finance
  { path: '/finance/income', active: 'Income', aliases: ['income'] },
  { path: '/finance/expenses', active: 'Expenses', aliases: ['expenses'] },
  { path: '/finance/payments', active: 'Payments', aliases: ['payments'] },
  { path: '/finance/receipts', active: 'Receipts', aliases: ['receipts'] },
  {
    path: '/finance/loans-finance',
    active: 'Loans & Finance',
    aliases: ['loans & finance', 'loans'],
  },
  { path: '/finance/bank-accounts', active: 'Bank Accounts', aliases: ['bank accounts'] },

  // Inventory
  { path: '/inventory/purchases', active: 'Purchases', aliases: ['purchases'] },
  { path: '/inventory/stock-in', active: 'Stock In', aliases: ['stock in'] },
  { path: '/inventory/stock-out', active: 'Stock Out', aliases: ['stock out'] },
  { path: '/inventory/stock-transfer', active: 'Stock Transfer', aliases: ['stock transfer'] },
  { path: '/inventory/stock-adjustment', active: 'Stock Adjustment', aliases: ['stock adjustment'] },
  { path: '/inventory/stock-ledger', active: 'Stock Ledger', aliases: ['stock ledger', 'inventory'] },
  { path: '/inventory/low-stock', active: 'Low Stock', aliases: ['low stock'] },

  // Sales
  { path: '/sales', active: 'Sales', aliases: ['sales', 'sales transactions'] },
  { path: '/sales/customers', active: 'Customers', aliases: ['customers'] },
  {
    path: '/sales/receivables',
    active: 'Receivables',
    aliases: ['receivables', 'payments & receivables'],
  },

  // Reports landing
  { path: '/reports', active: 'Reports', aliases: ['reports'] },

  // Notifications
  { path: '/notifications', active: 'Notifications', aliases: ['notifications'] },

  // AI Pro (Frontend Preview)
  { path: '/ai-pro', active: 'AI Pro', aliases: ['ai pro', 'ai assistant'] },

  // Settings
  { path: '/settings/users', active: 'Users', aliases: ['users'] },
  { path: '/settings/roles', active: 'Roles', aliases: ['roles'] },
  { path: '/settings/company', active: 'Company', aliases: ['company'] },
  { path: '/settings/audit-log', active: 'Audit Log', aliases: ['audit log'] },
  {
    path: '/settings/help-support',
    active: 'Help & Support',
    aliases: ['help & support', 'help support', 'support'],
  },
]

export function normalizePathname(pathname = '/') {
  const clean = String(pathname || '/').replace(/\/+$/, '')
  return clean === '' ? '/' : clean.toLowerCase()
}

export function resolveReportFromParam(value) {
  if (!value) return null
  const raw = String(value).replace(/^Reports[:/]/i, '').trim()
  if (!raw || raw.toLowerCase() === 'reports') return null
  const found = getReportById(raw)
  if (found) return found
  const slug = raw.toLowerCase()
  return (
    REPORTS_CATALOG.find(
      (r) =>
        r.id.toLowerCase() === slug ||
        r.route.toLowerCase() === slug ||
        r.name.toLowerCase() === slug
    ) || null
  )
}

export function getPathForScreen(label) {
  if (!label) return '/dashboard'
  const raw = String(label).trim()
  const lower = raw.toLowerCase()

  const direct = SCREEN_ROUTES.find(
    (entry) => entry.active.toLowerCase() === lower || entry.aliases.includes(lower)
  )
  if (direct) return direct.path

  if (lower.startsWith('reports/') || lower.startsWith('reports:')) {
    const report = resolveReportFromParam(raw)
    return report ? `/reports/${report.route || report.id}` : '/reports'
  }

  const reportMatch = resolveReportFromParam(raw)
  if (reportMatch) {
    return `/reports/${reportMatch.route || reportMatch.id}`
  }

  return '/dashboard'
}

export function resolveLocationState(pathname = window.location.pathname, hash = window.location.hash) {
  const normPath = normalizePathname(pathname)
  const normHash = String(hash || '').trim().toLowerCase()

  // Super Admin portal routes (handled before public/Farm Owner routes)
  if (normPath === '/super-admin/login') {
    return { kind: 'super-admin-public', canonicalPath: SUPER_ADMIN_PUBLIC_ROUTE }
  }
  if (normPath === '/super-admin') {
    return { kind: 'super-admin-root', canonicalPath: '/super-admin' }
  }
  if (normPath.startsWith('/super-admin/')) {
    const saMatched = SUPER_ADMIN_ROUTES.find((entry) => entry.path === normPath)
    if (saMatched) {
      return { kind: 'super-admin', active: saMatched.active, canonicalPath: saMatched.path }
    }
    return { kind: 'super-admin-unknown', canonicalPath: '/super-admin/dashboard' }
  }

  // Normalize legacy hash URLs (/ + #login or #home)
  if (normPath === '/' && normHash === '#login') {
    return { kind: 'public', publicRoute: 'login', canonicalPath: PUBLIC_ROUTES.login }
  }
  if (normPath === '/' && (normHash === '#home' || normHash === '#features' || normHash === '#about' || normHash === '#how-it-works')) {
    return { kind: 'public', publicRoute: 'landing', canonicalPath: PUBLIC_ROUTES.landing }
  }

  if (normPath === '/login') {
    return { kind: 'public', publicRoute: 'login', canonicalPath: PUBLIC_ROUTES.login }
  }
  if (normPath === '/' || normPath === '/home') {
    return { kind: 'public', publicRoute: 'landing', canonicalPath: PUBLIC_ROUTES.landing }
  }

  if (normPath === '/reports') {
    return {
      kind: 'app',
      active: 'Reports',
      canonicalPath: '/reports',
    }
  }

  if (normPath.startsWith('/reports/')) {
    const segment = normPath.slice('/reports/'.length)
    const report = resolveReportFromParam(segment)
    if (report) {
      return {
        kind: 'app',
        active: `Reports/${report.id}`,
        canonicalPath: `/reports/${report.route || report.id}`,
      }
    }
    return {
      kind: 'app',
      active: 'Reports',
      canonicalPath: '/reports',
    }
  }

  const matched = SCREEN_ROUTES.find((entry) => entry.path === normPath)
  if (matched) {
    return {
      kind: 'app',
      active: matched.active,
      labourTab: matched.labourTab,
      canonicalPath: matched.path,
    }
  }

  return {
    kind: 'unknown',
    canonicalPath: normPath,
  }
}

export function findSidebarGroupForScreen(active, menuGroups = []) {
  if (!active) return null
  const lower = String(active).toLowerCase()
  for (const group of menuGroups) {
    if (!group.children?.length) continue
    const match = group.children.some((child) => {
      const childLower = child.toLowerCase()
      if (childLower === lower) return true
      if (child === 'Loans & Finance' && lower === 'loans') return true
      if (
        child === 'Labour Management' &&
        (lower === 'labour attendance' || lower === 'labour' || lower === 'labour master' || lower === 'labour payments')
      ) {
        return true
      }
      return false
    })
    if (match) return group.label
  }
  return null
}
