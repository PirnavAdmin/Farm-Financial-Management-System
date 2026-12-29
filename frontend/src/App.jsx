import { useEffect, useState, Component, useCallback, useRef } from 'react'
import './App.css'
import Login from './login.jsx'
import LandingPage from './LandingPage/LandingPage.jsx'
import Farmers from './Masters/Farmers/index.jsx'
import Users from './Settings/Users/Users.jsx'
import Dashboard from './Dashboard/Dashboard.jsx'

import Farms from './Masters/Farms/farms.jsx'
import Suppliers from './Masters/Suppliers/index.jsx'
import Machinery from './Masters/Machinery/index.jsx'
import Products from './Masters/Products/index.jsx'
import { authRequest } from './auth.js'
import { useLocalization } from './LocalizationContext.jsx'

import Crops from './Masters/Crops/index.jsx'
import Income from './Finance/Income/income.jsx'
import Expenses from './Finance/Expenses/expenses.jsx'
import Payments from './Finance/Payments/payments.jsx'
import Receipts from './Finance/Receipts/receipts.jsx'
import Loans from './Finance/Loans/loans.jsx'
import BankAccounts from './Finance/Bank Accounts/bank accounts.jsx'
import { InventoryProvider } from './Inventory/InventoryContext.jsx'
import Purchases from './Inventory/Purchases/purchases.jsx'
import StockTransfer from './Inventory/Stock Transfer/StockTransfer.jsx'
import LowStock from './Inventory/Low Stock/LowStock.jsx'
import StockIn from './Inventory/Stock In/stock in.jsx'
import StockOut from './Inventory/Stock Out/stock out.jsx'
import StockAdjustment from './Inventory/Stock Adjustment/stock adjustment.jsx'
import StockLedger from './Inventory/Stock Ledger/stock ledger.jsx'
import Sales from './Sales/Sales/sales.jsx'
import Customers from './Sales/Customers/customers.jsx'
import Receivables from './Sales/Receivables/receivables.jsx'
import Reports from './Reports/index.jsx'
import { REPORTS_CATALOG } from './Reports/reportsCatalog.js'
import AuditLog from './Settings/Audit Log/audit log.jsx'
import Company from './Settings/Company/company.jsx'
import Roles from './Settings/Roles/roles.jsx'
import HelpSupport from './Settings/Help Support/help support.jsx'
import Labour from './Agriculture/Labour Attendance/Labour.jsx'
import CropActivitiesPage from './Agriculture/Crop Activities/index.jsx'
import CropSeasonsPage from './Agriculture/Crop Seasons/index.jsx'
import MachineryUsagePage from './Agriculture/Machinery Usage/index.jsx'
import Notifications from './Notifications/index.jsx'
import { fetchUnreadNotificationCount, NOTIF_UPDATED_EVENT } from './Notifications/notificationFeed.js'
import Sidebar, { defaultSidebarMenuGroups } from './Sidebar/Sidebar.jsx'
import Navbar from './Navbar/Navbar.jsx'
import {
  PUBLIC_ROUTES,
  SUPER_ADMIN_PUBLIC_ROUTE,
  findSidebarGroupForScreen,
  getPathForScreen,
  getPathForSuperAdminScreen,
  resolveLocationState,
  resolveReportFromParam,
} from './routes.js'
import SuperAdminLogin from './SuperAdmin/SuperAdminLogin.jsx'
import SuperAdminPortal from './SuperAdmin/SuperAdminPortal.jsx'
import {
  SA_SESSION_EXPIRED_EVENT,
  clearSuperAdminSession,
  hasSuperAdminToken,
  superAdminService,
} from './services/superAdminService.js'
import { clearCompanyRegistrationDraft } from './SuperAdmin/superAdminCompanyUtils.js'
import {
  extractUserPermissions,
  extractUserRoles,
  filterSidebarMenuByAccess,
  getModuleAccessStatus,
} from './utils/rbacUtils.js'
import FloatingAiAssistant from './AIPro/FloatingAiAssistant.jsx'
import AiProWorkspace from './AIPro/AiProWorkspace.jsx'

const formatScreenTitle = (name) => {
  if (String(name || '').startsWith('Reports/') || String(name || '').startsWith('Reports:')) {
    const report = resolveReportFromParam(name)
    return report ? `Reports › ${report.name}` : 'Reports'
  }
  return name
}


const isReportScreen = (name) => {
  if (!name) return false
  if (name === 'Reports' || name === 'reports') return true
  if (String(name).startsWith('Reports:') || String(name).startsWith('Reports/')) return true
  return REPORTS_CATALOG.some(
    (r) => r.id === name || r.route === name || r.name.toLowerCase() === String(name).toLowerCase()
  )
}

function formatDisplayName(email, customName) {
  if (customName) return customName
  if (!email) return 'Meghana Reddy'
  const prefix = email.split('@')[0]
  if (prefix.toLowerCase().includes('meghana')) return 'Meghana Reddy'
  const parts = prefix.split(/[._-]/).filter(Boolean)
  if (parts.length >= 2) {
    return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ')
  }
  return prefix.charAt(0).toUpperCase() + prefix.slice(1)
}

function getInitials(name, email) {
  if (name) {
    const parts = name.trim().split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase()
    }
    return parts[0].slice(0, 2).toUpperCase()
  }
  if (email) {
    const prefix = email.split('@')[0]
    const parts = prefix.split(/[._-]/).filter(Boolean)
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase()
    }
    return prefix.slice(0, 2).toUpperCase()
  }
  return 'MR'
}

class ModuleErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('[ModuleErrorBoundary caught error]:', error, errorInfo);
  }
  componentDidUpdate(prevProps) {
    if (prevProps.active !== this.props.active && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <section className="page-content">
          <div style={{ padding: '40px 24px', textAlign: 'center', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', margin: '24px auto', maxWidth: '600px', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
            <div style={{ fontSize: '36px', marginBottom: '12px' }}>⚠️</div>
            <h2 style={{ color: '#1e3325', margin: '0 0 8px', fontSize: '20px' }}>Unable to display {formatScreenTitle(this.props.active)}</h2>
            <p style={{ color: '#64748b', fontSize: '13px', margin: '0 0 20px', lineHeight: 1.5 }}>
              {this.state.error?.message || 'An unexpected error occurred while loading this view.'}
            </p>
            <button
              type="button"
              className="primary-button"
              onClick={() => this.setState({ hasError: false, error: null })}
              style={{ padding: '10px 20px', background: '#15803d', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}
            >
              Reload View
            </button>
          </div>
          <footer className="page-footer">© 2026 Agriman <span>{this.props.footerText}</span></footer>
        </section>
      );
    }
    return this.props.children;
  }
}

function readStoredEnabledModules() {
  try {
    const raw =
      localStorage.getItem('agriman_enabled_modules') ||
      sessionStorage.getItem('agriman_enabled_modules')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function readStoredUserPermissions() {
  try {
    const raw =
      localStorage.getItem('agriman_user_permissions') ||
      sessionStorage.getItem('agriman_user_permissions')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function readStoredUserRoles() {
  try {
    const raw =
      localStorage.getItem('agriman_user_roles') ||
      sessionStorage.getItem('agriman_user_roles')
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function App() {
  const { t } = useLocalization()
  const [loggedIn, setLoggedIn] = useState(() => {
    return Boolean(localStorage.getItem('agriman_access_token') || sessionStorage.getItem('agriman_access_token'))
  })
  const [enabledModules, setEnabledModules] = useState(readStoredEnabledModules)
  const [userPermissions, setUserPermissions] = useState(readStoredUserPermissions)
  const [userRoles, setUserRoles] = useState(readStoredUserRoles)
  const [permissionsLoading, setPermissionsLoading] = useState(() => {
    return Boolean(localStorage.getItem('agriman_access_token') || sessionStorage.getItem('agriman_access_token'))
  })
  const [userEmail, setUserEmail] = useState(() => {
    return localStorage.getItem('agriman_user_email') || sessionStorage.getItem('agriman_user_email') || 'User'
  })
  const [accountEmail, setAccountEmail] = useState(() => {
    return localStorage.getItem('agriman_account_email') || sessionStorage.getItem('agriman_account_email') || ''
  })
  const [userRole, setUserRole] = useState(() => {
    return localStorage.getItem('agriman_user_role') || sessionStorage.getItem('agriman_user_role') || 'User'
  })
  const [userName, setUserName] = useState(() => {
    return localStorage.getItem('agriman_user_name')
      || sessionStorage.getItem('agriman_user_name')
      || localStorage.getItem('agriman_user_email')
      || sessionStorage.getItem('agriman_user_email')
      || 'User'
  })
  const [initialRoute] = useState(() =>
    resolveLocationState(window.location.pathname, window.location.hash)
  )
  const [saLoggedIn, setSaLoggedIn] = useState(() => {
    try {
      return Boolean(
        hasSuperAdminToken() ||
        (import.meta.env?.DEV && sessionStorage.getItem('agriman_sa_dev_bypass') === '1')
      )
    } catch {
      return false
    }
  })
  const [saSessionNotice, setSaSessionNotice] = useState('')
  const saReturnScreenRef = useRef('')
  const [saRouteMode, setSaRouteMode] = useState(() => {
    return (
      initialRoute.kind === 'super-admin-public' ||
      initialRoute.kind === 'super-admin' ||
      initialRoute.kind === 'super-admin-root' ||
      initialRoute.kind === 'super-admin-unknown'
    )
  })
  const [saActive, setSaActive] = useState(() =>
    initialRoute.kind === 'super-admin' ? initialRoute.active : 'SA_Dashboard'
  )
  const [active, setActive] = useState(() =>
    initialRoute.kind === 'app' ? initialRoute.active : 'Dashboard'
  )
  const [labourInitialTab, setLabourInitialTab] = useState(() =>
    initialRoute.labourTab || 'labourers'
  )
  const [expanded, setExpanded] = useState(() => {
    if (initialRoute.kind === 'app') {
      const groupLabel = findSidebarGroupForScreen(initialRoute.active, defaultSidebarMenuGroups)
      if (groupLabel) return { [groupLabel]: true }
    }
    return {}
  })
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [showNotifMenu, setShowNotifMenu] = useState(false)
  const [publicRoute, setPublicRoute] = useState(() => {
    if (initialRoute.kind === 'public') return initialRoute.publicRoute
    return 'login'
  })
  const [transitionStage, setTransitionStage] = useState('active') // 'active' | 'exiting' | 'entering'
  const isTransitioningRef = useRef(false)
  const publicScrollRef = useRef(null)
  const mainContentRef = useRef(null)
  const [headerHidden, setHeaderHidden] = useState(() => false)
  const headerHiddenRef = useRef(false)
  const headerCooldownRef = useRef(0)
  const [unreadNotifCount, setUnreadNotifCount] = useState(0)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const sidebarCollapsed = false

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileNavOpen(false)
      } else if (headerHiddenRef.current) {
        headerHiddenRef.current = false
        setHeaderHidden(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false)
      }
    }
    window.addEventListener('resize', handleResize)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  useEffect(() => {
    if (!loggedIn) return undefined
    let mounted = true
    const refreshBadge = () => {
      fetchUnreadNotificationCount()
        .then((res) => {
          if (mounted) setUnreadNotifCount(res.unreadCount ?? 0)
        })
        .catch(() => {})
    }
    refreshBadge()
    const handleNotifUpdate = (event) => {
      if (typeof event?.detail?.unreadCount === 'number') {
        setUnreadNotifCount(event.detail.unreadCount)
      } else {
        refreshBadge()
      }
    }
    window.addEventListener(NOTIF_UPDATED_EVENT, handleNotifUpdate)
    return () => {
      mounted = false
      window.removeEventListener(NOTIF_UPDATED_EVENT, handleNotifUpdate)
    }
  }, [loggedIn])

  const syncUrl = useCallback((path, { replace = false } = {}) => {
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
    if (current === path) return
    if (replace) {
      window.history.replaceState(null, '', path)
    } else {
      window.history.pushState(null, '', path)
    }
  }, [])

  const handleNavigateToLogin = useCallback(() => {
    if (isTransitioningRef.current || (publicRoute === 'login' && window.location.pathname === PUBLIC_ROUTES.login)) return
    isTransitioningRef.current = true
    setTransitionStage('exiting')

    setTimeout(() => {
      syncUrl(PUBLIC_ROUTES.login)
      setPublicRoute('login')
      setTransitionStage('entering')

      if (publicScrollRef.current) {
        publicScrollRef.current.scrollTop = 0
      }
      window.scrollTo(0, 0)

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTransitionStage('active')
          isTransitioningRef.current = false
        })
      })
    }, 220)
  }, [publicRoute, syncUrl])

  const handleBackToHome = useCallback(() => {
    if (isTransitioningRef.current || (publicRoute === 'landing' && window.location.pathname === PUBLIC_ROUTES.landing)) return
    isTransitioningRef.current = true
    setTransitionStage('exiting')

    setTimeout(() => {
      syncUrl(PUBLIC_ROUTES.landing)
      setPublicRoute('landing')
      setTransitionStage('entering')

      if (publicScrollRef.current) {
        publicScrollRef.current.scrollTop = 0
      }
      window.scrollTo(0, 0)

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTransitionStage('active')
          isTransitioningRef.current = false
        })
      })
    }, 220)
  }, [publicRoute, syncUrl])

  const handleNavigateToSuperAdmin = useCallback(() => {
    const targetPath = saLoggedIn ? getPathForSuperAdminScreen(saActive) : SUPER_ADMIN_PUBLIC_ROUTE
    setSaRouteMode(true)
    syncUrl(targetPath)
    window.scrollTo(0, 0)
  }, [saActive, saLoggedIn, syncUrl])

  const handleSaLogin = useCallback(({ user, token, refreshToken }) => {
    const cleanToken = typeof token === 'string' ? token.trim() : ''
    if (!cleanToken) return
    try {
      sessionStorage.removeItem('agriman_sa_dev_bypass')
      sessionStorage.removeItem('agriman_sa_preview_mode')
      sessionStorage.setItem('agriman_sa_access_token', cleanToken)
      if (refreshToken) {
        sessionStorage.setItem('agriman_sa_refresh_token', refreshToken)
      } else {
        sessionStorage.removeItem('agriman_sa_refresh_token')
      }
      if (user) {
        sessionStorage.setItem('agriman_sa_user', JSON.stringify(user))
      } else {
        sessionStorage.removeItem('agriman_sa_user')
      }
    } catch {
      // ignore storage errors
    }
    const resumeScreen = saReturnScreenRef.current
    saReturnScreenRef.current = ''
    const nextSaActive = resumeScreen || 'SA_Dashboard'
    setSaSessionNotice('')
    setSaLoggedIn(true)
    setSaRouteMode(true)
    setSaActive(nextSaActive)
    syncUrl(getPathForSuperAdminScreen(nextSaActive), { replace: true })
    window.scrollTo(0, 0)
  }, [syncUrl])

  const handleSaDirectAccess = useCallback(() => {
    if (!import.meta.env?.DEV) return
    try {
      sessionStorage.removeItem('agriman_sa_access_token')
      sessionStorage.removeItem('agriman_sa_refresh_token')
      sessionStorage.removeItem('agriman_sa_user')
      sessionStorage.setItem('agriman_sa_dev_bypass', '1')
    } catch {
      // ignore storage errors
    }
    saReturnScreenRef.current = ''
    setSaSessionNotice('')
    setSaLoggedIn(true)
    setSaRouteMode(true)
    setSaActive('SA_Dashboard')
    syncUrl('/super-admin/dashboard', { replace: true })
    window.scrollTo(0, 0)
  }, [syncUrl])

  const handleSaLogout = useCallback(() => {
    saReturnScreenRef.current = ''
    superAdminService.logout()
    clearSuperAdminSession()
    clearCompanyRegistrationDraft()
    setSaSessionNotice('')
    setSaLoggedIn(false)
    setSaRouteMode(true)
    setSaActive('SA_Dashboard')
    syncUrl(SUPER_ADMIN_PUBLIC_ROUTE, { replace: true })
    window.scrollTo(0, 0)
  }, [syncUrl])

  useEffect(() => {
    const handleSaExpired = (event) => {
      const msg =
        event?.detail?.message || 'Your Super Admin session has expired. Please sign in again.'
      const resolvedCurrent = resolveLocationState(window.location.pathname, window.location.hash)
      if (resolvedCurrent.kind === 'super-admin') {
        saReturnScreenRef.current = resolvedCurrent.active
      }
      clearSuperAdminSession()
      setSaSessionNotice(msg)
      setSaLoggedIn(false)
      setSaRouteMode(true)
      syncUrl(SUPER_ADMIN_PUBLIC_ROUTE, { replace: true })
      window.scrollTo(0, 0)
    }
    window.addEventListener(SA_SESSION_EXPIRED_EVENT, handleSaExpired)
    return () => window.removeEventListener(SA_SESSION_EXPIRED_EVENT, handleSaExpired)
  }, [syncUrl])

  useEffect(() => {
    if (!saRouteMode || !saLoggedIn || !hasSuperAdminToken()) return undefined
    let active = true
    ;(async () => {
      try {
        await superAdminService.ensureValidSession()
      } catch {
        // Handled cleanly by SA_SESSION_EXPIRED_EVENT on auth failure; transient network errors stay in-place
      }
      if (!active) return
    })()
    return () => {
      active = false
    }
  }, [saRouteMode, saLoggedIn])

  const handleSelectSaScreen = useCallback((activeKey) => {
    const targetPath = getPathForSuperAdminScreen(activeKey)
    setSaActive(activeKey)
    setSaRouteMode(true)
    syncUrl(targetPath)
    window.scrollTo(0, 0)
  }, [syncUrl])

  const handleBackFromSuperAdmin = useCallback(() => {
    setSaRouteMode(false)
    setPublicRoute('landing')
    syncUrl(PUBLIC_ROUTES.landing)
    window.scrollTo(0, 0)
  }, [syncUrl])

  const applyRouteFromBrowser = useCallback(() => {
    const resolved = resolveLocationState(window.location.pathname, window.location.hash)

    // Handle Super Admin routes before any Farm Owner/public redirects
    if (
      resolved.kind === 'super-admin-public' ||
      resolved.kind === 'super-admin' ||
      resolved.kind === 'super-admin-root' ||
      resolved.kind === 'super-admin-unknown'
    ) {
      setSaRouteMode(true)
      if (resolved.kind === 'super-admin-public') {
        syncUrl(SUPER_ADMIN_PUBLIC_ROUTE, { replace: true })
        return
      }
      if (!saLoggedIn) {
        syncUrl(SUPER_ADMIN_PUBLIC_ROUTE, { replace: true })
        return
      }
      if (resolved.kind === 'super-admin') {
        setSaActive(resolved.active)
        syncUrl(resolved.canonicalPath, { replace: true })
      } else {
        setSaActive('SA_Dashboard')
        syncUrl('/super-admin/dashboard', { replace: true })
      }
      return
    }

    setSaRouteMode(false)
    if (!loggedIn) {
      if (resolved.kind === 'public') {
        syncUrl(resolved.canonicalPath, { replace: true })
        setPublicRoute(resolved.publicRoute)
      } else {
        syncUrl(PUBLIC_ROUTES.login, { replace: true })
        setPublicRoute('login')
      }
      return
    }

    if (resolved.kind === 'app') {
      syncUrl(resolved.canonicalPath, { replace: true })
      setActive(resolved.active)
      if (resolved.labourTab) {
        setLabourInitialTab(resolved.labourTab)
      }
      const groupLabel = findSidebarGroupForScreen(resolved.active, defaultSidebarMenuGroups)
      setExpanded(groupLabel ? { [groupLabel]: true } : {})
    } else {
      syncUrl('/dashboard', { replace: true })
      setActive('Dashboard')
    }
  }, [loggedIn, saLoggedIn, syncUrl])

  useEffect(() => {
    applyRouteFromBrowser()
    window.addEventListener('popstate', applyRouteFromBrowser)
    window.addEventListener('hashchange', applyRouteFromBrowser)
    return () => {
      window.removeEventListener('popstate', applyRouteFromBrowser)
      window.removeEventListener('hashchange', applyRouteFromBrowser)
    }
  }, [applyRouteFromBrowser])

  useEffect(() => {
    const handleDocumentClick = () => {
      setShowUserMenu(false)
      setShowNotifMenu(false)
    }
    document.addEventListener('click', handleDocumentClick)
    return () => document.removeEventListener('click', handleDocumentClick)
  }, [])

  useEffect(() => {
    const storage = localStorage.getItem('agriman_access_token') ? localStorage : sessionStorage
    const initialAccessToken = storage.getItem('agriman_access_token')
    if (!initialAccessToken) return undefined

    let mounted = true
    async function restoreSession() {
      try {
        const response = await authRequest('me', { method: 'GET', accessToken: initialAccessToken })
        const user = response.user || response

        if (!mounted) return
        const displayName = user.fullName || user.name || user.email || user.phoneNumber || storage.getItem('agriman_user_email') || 'User'
        const email = user.email || user.Email || storage.getItem('agriman_account_email') || ''
        const role = user.role || storage.getItem('agriman_user_role') || 'User'
        const nextEnabledModules = Array.isArray(user.enabledModules) ? user.enabledModules : null
        const nextPermissions = extractUserPermissions(user)
        const nextRoles = extractUserRoles(user, role)
        storage.setItem('agriman_user_email', displayName)
        storage.setItem('agriman_user_name', displayName)
        if (email) storage.setItem('agriman_account_email', email)
        storage.setItem('agriman_user_role', role)
        if (nextEnabledModules) {
          storage.setItem('agriman_enabled_modules', JSON.stringify(nextEnabledModules))
        } else {
          storage.removeItem('agriman_enabled_modules')
        }
        if (nextPermissions) {
          storage.setItem('agriman_user_permissions', JSON.stringify(nextPermissions))
        } else {
          storage.removeItem('agriman_user_permissions')
        }
        storage.setItem('agriman_user_roles', JSON.stringify(nextRoles))
        setUserEmail(displayName)
        setAccountEmail(email)
        setUserName(displayName)
        setUserRole(role)
        setUserRoles(nextRoles)
        setEnabledModules(nextEnabledModules)
        setUserPermissions(nextPermissions)
        setPermissionsLoading(false)
        setLoggedIn(true)
      } catch (requestError) {
        if (!mounted) return
        setPermissionsLoading(false)
        if (requestError.status === 401 || requestError.status === 400) {
          for (const currentStorage of [localStorage, sessionStorage]) {
            currentStorage.removeItem('agriman_access_token')
            currentStorage.removeItem('agriman_refresh_token')
            currentStorage.removeItem('agriman_user_email')
            currentStorage.removeItem('agriman_user_name')
            currentStorage.removeItem('agriman_account_email')
            currentStorage.removeItem('agriman_user_role')
            currentStorage.removeItem('agriman_user_roles')
            currentStorage.removeItem('agriman_user_permissions')
            currentStorage.removeItem('agriman_enabled_modules')
          }
          setLoggedIn(false)
          setUserEmail('User')
          setAccountEmail('')
          setUserName('User')
          setUserRole('User')
          setUserRoles([])
          setUserPermissions(null)
          setEnabledModules(null)
        }
      }
    }

    restoreSession()
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    if (!loggedIn) return undefined

    let rafId = null
    let activeTarget = null
    const lastPositions = new WeakMap()
    const anchorPositions = new WeakMap()
    const lastDirections = new WeakMap()

    const applyHeaderHidden = (next) => {
      const normalized = window.innerWidth < 1024 ? false : next
      if (headerHiddenRef.current === normalized) return
      headerHiddenRef.current = normalized
      headerCooldownRef.current = performance.now() + 320
      setHeaderHidden(normalized)
    }

    const handleScroll = (e) => {
      const rawTarget = e.target
      const target = rawTarget === document ? document.scrollingElement : rawTarget
      if (!target || typeof target.scrollTop !== 'number') return
      // Ignore horizontal-only scrollbars (tables with horizontal overflow only)
      if (target.scrollHeight <= target.clientHeight + 8) return
      // Ignore navbar's own dropdowns, sidebar, and tooltip/menu popovers
      if (target.closest?.('.navbar-dropdown, .sidebar, .pay-date-menu, .rec-date-menu, .exp-date-menu')) return

      if (performance.now() < headerCooldownRef.current) {
        lastPositions.set(target, target.scrollTop || 0)
        return
      }

      activeTarget = target
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        const el = activeTarget
        if (!el) return
        if (performance.now() < headerCooldownRef.current) {
          lastPositions.set(el, el.scrollTop || 0)
          return
        }

        const currentTop = el.scrollTop || 0
        const prevTop = lastPositions.get(el) ?? currentTop
        lastPositions.set(el, currentTop)

        const stepDelta = currentTop - prevTop
        if (Math.abs(stepDelta) < 1) return

        const dir = stepDelta > 0 ? 'down' : 'up'
        if (lastDirections.get(el) !== dir) {
          lastDirections.set(el, dir)
          anchorPositions.set(el, prevTop)
        }

        const anchorTop = anchorPositions.get(el) ?? prevTop
        const accumulated = currentTop - anchorTop

        // Returning to top from a scrolled position reveals the header
        if (dir === 'up' && prevTop > 16 && currentTop <= 16) {
          anchorPositions.set(el, currentTop)
          applyHeaderHidden(false)
          return
        }

        if (!headerHiddenRef.current && dir === 'down' && accumulated >= 16 && currentTop > 40) {
          applyHeaderHidden(true)
        } else if (headerHiddenRef.current && dir === 'up' && accumulated <= -14) {
          applyHeaderHidden(false)
        }
      })
    }

    document.addEventListener('scroll', handleScroll, { passive: true, capture: true })
    return () => {
      document.removeEventListener('scroll', handleScroll, { capture: true })
      if (rafId !== null) window.cancelAnimationFrame(rafId)
    }
  }, [loggedIn])

  useEffect(() => {
    const shouldHideOnNavigate = window.innerWidth >= 1024 && active !== 'Dashboard'
    headerHiddenRef.current = shouldHideOnNavigate
    headerCooldownRef.current = performance.now() + 320
    setHeaderHidden(shouldHideOnNavigate)
    const scroller = mainContentRef.current?.querySelector('.page-content, .users-page')
    if (scroller) scroller.scrollTop = 0
  }, [active])

  function handleLogin(user, token, rememberMe, identifier, refreshToken) {
    const storage = rememberMe ? localStorage : sessionStorage
    const displayName = user.fullName || user.name || user.email || user.phoneNumber || identifier || 'User'
    const email = user.email || user.Email || identifier || ''
    const role = user.role || 'User'
    const nextEnabledModules = Array.isArray(user?.enabledModules) ? user.enabledModules : null
    const nextPermissions = extractUserPermissions(user)
    const nextRoles = extractUserRoles(user, role)
    for (const currentStorage of [localStorage, sessionStorage]) {
      currentStorage.removeItem('agriman_access_token')
      currentStorage.removeItem('agriman_refresh_token')
      currentStorage.removeItem('agriman_user_email')
      currentStorage.removeItem('agriman_user_name')
      currentStorage.removeItem('agriman_account_email')
      currentStorage.removeItem('agriman_user_role')
      currentStorage.removeItem('agriman_user_roles')
      currentStorage.removeItem('agriman_user_permissions')
      currentStorage.removeItem('agriman_enabled_modules')
    }
    storage.setItem('agriman_access_token', token)
    if (refreshToken) storage.setItem('agriman_refresh_token', refreshToken)
    storage.setItem('agriman_user_email', displayName)
    storage.setItem('agriman_user_name', user.fullName || user.name || displayName)
    if (email) storage.setItem('agriman_account_email', email)
    storage.setItem('agriman_user_role', role)
    storage.setItem('agriman_user_roles', JSON.stringify(nextRoles))
    if (nextEnabledModules) {
      storage.setItem('agriman_enabled_modules', JSON.stringify(nextEnabledModules))
    }
    if (nextPermissions) {
      storage.setItem('agriman_user_permissions', JSON.stringify(nextPermissions))
    }
    setUserEmail(displayName)
    setAccountEmail(email)
    setUserName(user.fullName || user.name || displayName)
    setUserRole(role)
    setUserRoles(nextRoles)
    setEnabledModules(nextEnabledModules)
    setUserPermissions(nextPermissions)
    setPermissionsLoading(false)
    setActive('Dashboard')
    setExpanded({})
    syncUrl('/dashboard', { replace: true })
    setLoggedIn(true)
  }

  function handleLogout() {
    setLoggedIn(false)
    setMobileNavOpen(false)
    setPublicRoute('login')
    setShowUserMenu(false)
    for (const storage of [localStorage, sessionStorage]) {
      storage.removeItem('agriman_access_token')
      storage.removeItem('agriman_refresh_token')
      storage.removeItem('agriman_user_email')
      storage.removeItem('agriman_user_name')
      storage.removeItem('agriman_account_email')
      storage.removeItem('agriman_user_role')
      storage.removeItem('agriman_user_roles')
      storage.removeItem('agriman_user_permissions')
      storage.removeItem('agriman_enabled_modules')
    }
    setUserEmail('User')
    setAccountEmail('')
    setUserName('User')
    setUserRole('User')
    setUserRoles([])
    setUserPermissions(null)
    setEnabledModules(null)
    setPermissionsLoading(false)
    syncUrl(PUBLIC_ROUTES.login, { replace: true })
  }

  function selectItem(label) {
    const isLabourRoute =
      label === 'Labour Management' ||
      label === 'Labour Attendance' ||
      label === 'Labour' ||
      label === 'Labour Master' ||
      label === 'Labour Payments'
    const normalizedLabel = isLabourRoute
      ? 'Labour Management'
      : label === 'Settings'
      ? 'Users'
      : label

    if (isLabourRoute) {
      setLabourInitialTab(
        label === 'Labour Attendance'
          ? 'attendance'
          : label === 'Labour Payments'
          ? 'payments'
          : 'labourers'
      )
    }

    const targetPath = getPathForScreen(normalizedLabel)
    const resolvedTarget = resolveLocationState(targetPath, '')
    const canonicalActive = resolvedTarget.kind === 'app' ? resolvedTarget.active : normalizedLabel

    setActive(canonicalActive)
    syncUrl(resolvedTarget.kind === 'app' ? resolvedTarget.canonicalPath : targetPath)

    const groupLabel = findSidebarGroupForScreen(canonicalActive, defaultSidebarMenuGroups)
    setExpanded(groupLabel ? { [groupLabel]: true } : {})
    setShowUserMenu(false)
    setMobileNavOpen(false)
  }

  function handleReportChange(reportIdOrReports) {
    if (!reportIdOrReports || reportIdOrReports === 'Reports') {
      selectItem('Reports')
    } else {
      selectItem(`Reports/${reportIdOrReports}`)
    }
  }

  const userInitials = getInitials(userName, userEmail)

  // Isolated Super Admin Portal render branch (strictly outside InventoryProvider)
  if (saRouteMode) {
    if (!saLoggedIn) {
      return (
        <SuperAdminLogin
          onLogin={handleSaLogin}
          onDirectAccess={import.meta.env?.DEV ? handleSaDirectAccess : undefined}
          onBackToHome={handleBackFromSuperAdmin}
          sessionNotice={saSessionNotice}
        />
      )
    }
    return (
      <SuperAdminPortal
        key={hasSuperAdminToken() ? 'sa-live' : 'sa-preview'}
        active={saActive}
        onSelectScreen={handleSelectSaScreen}
        onExitPreview={handleSaLogout}
      />
    )
  }

  if (!loggedIn) {
    return (
      <div className="public-route-wrapper">
        <div
          ref={publicScrollRef}
          className={`public-route-scroll-container public-route-stage-${transitionStage}`}
        >
          {publicRoute === 'login' ? (
            <Login
              onLogin={handleLogin}
              onBackToHome={handleBackToHome}
            />
          ) : (
            <LandingPage
              onNavigateToLogin={handleNavigateToLogin}
              onNavigateToSuperAdmin={handleNavigateToSuperAdmin}
            />
          )}
        </div>
      </div>
    )
  }

  const visibleMenuGroups = filterSidebarMenuByAccess(defaultSidebarMenuGroups, {
    enabledModules,
    userPermissions,
    role: userRole,
    roles: userRoles,
    permissionsLoading,
  })
  const activeAccess = getModuleAccessStatus({
    screenName: active,
    enabledModules,
    userPermissions,
    role: userRole,
    roles: userRoles,
    permissionsLoading,
  })
  const isActiveModuleBlocked = !activeAccess.allowed

  return (
    <InventoryProvider>
      <div className={`app-shell${active === 'Dashboard' ? ' dashboard-shell' : ''}`}>
      <Sidebar
        active={active}
        selectItem={selectItem}
        expanded={expanded}
        setExpanded={setExpanded}
        sidebarCollapsed={sidebarCollapsed}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        notificationCount={unreadNotifCount}
        menuGroups={visibleMenuGroups}
      />

      <main ref={mainContentRef} className={`main-content${headerHidden ? ' header-is-hidden' : ''}`}>
        <Navbar
          active={active}
          selectItem={selectItem}
          userName={formatDisplayName(userEmail, userName)}
          userEmail={userEmail}
          userRole={userRole}
          userInitials={userInitials}
          handleLogout={handleLogout}
          hidden={headerHidden}
          mobileNavOpen={mobileNavOpen}
          onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
        />

        <ModuleErrorBoundary active={active} footerText={t('Built for the people who grow our future.')}>
        {isActiveModuleBlocked ? (
          <section className="page-content">
            <div className="module-view-container">
              <div className="welcome-card">
                <div className="welcome-copy">
                  <span className="welcome-tag">
                    {activeAccess.reason === 'loading'
                      ? 'CHECKING ACCESS'
                      : activeAccess.reason === 'permission_denied'
                        ? 'ACCESS DENIED'
                        : 'MODULE ACCESS RESTRICTED'}
                  </span>
                  <h2>
                    {activeAccess.reason === 'loading'
                      ? 'Verifying your permissions...'
                      : activeAccess.reason === 'permission_denied'
                        ? `You do not have permission to view ${active}`
                        : `${active} is currently unavailable`}
                  </h2>
                  <p>
                    {activeAccess.reason === 'loading'
                      ? 'Please wait while we load your latest role and user permissions.'
                      : activeAccess.reason === 'permission_denied'
                        ? 'Your account does not have View access for this section. Contact your administrator if you need access.'
                        : 'This module has been disabled for your company or platform-wide by a Super Admin. Existing historical records remain preserved.'}
                  </p>
                  {activeAccess.reason !== 'loading' && (
                    <button type="button" className="primary-button" onClick={() => selectItem('Dashboard')}>
                      Return to Dashboard <span>→</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
            <footer className="page-footer">© 2026 Agriman <span>{t('Built for the people who grow our future.')}</span></footer>
          </section>
        ) : active === 'Farmers' ? (
          <section className="page-content">
            <Farmers profileEmail={accountEmail} profileName={userName} />
            <footer className="page-footer">© 2026 Agriman <span>{t('Built for the people who grow our future.')}</span></footer>
          </section>
        ) : active === 'Users' ? (
          <section className="page-content">
            <Users />
          </section>
        ) : active === 'Crop Management' || active === 'Crop Master' || active === 'Crops' || active === 'Crop Varieties' ? (
          <section className="page-content">
            <Crops initialTab="crop-management" onNavigate={selectItem} />
            <footer className="page-footer">© 2026 Agriman <span>{t('Built for the people who grow our future.')}</span></footer>
          </section>
        ) : active === 'Crop Season' || active === 'Crop Seasons' ? (
          <section className="page-content">
            <CropSeasonsPage onNavigate={selectItem} />
            <footer className="page-footer">© 2026 Agriman <span>{t('Built for the people who grow our future.')}</span></footer>
          </section>
        ) : active === 'Labour Management' || active === 'Labour Attendance' || active === 'Labour' || active === 'Labour Master' || active === 'Labour Payments' ? (
          <section className="page-content">
            <Labour initialTab={labourInitialTab} onNavigate={selectItem} />
            <footer className="page-footer">© 2026 Agriman <span>{t('Built for the people who grow our future.')}</span></footer>
          </section>
        ) : active === 'Crop Activities' ? (
          <section className="page-content">
            <CropActivitiesPage onNavigate={selectItem} />
            <footer className="page-footer">© 2026 Agriman <span>{t('Built for the people who grow our future.')}</span></footer>
          </section>
        ) : (
          <section className="page-content">
            {active === 'Income' ? (
              <Income />
            ) : active === 'Expenses' ? (
              <Expenses />
            ) : active === 'Payments' ? (
              <Payments />
            ) : active === 'Receipts' ? (
              <Receipts />
            ) : (active === 'Loans' || active === 'Loans & Finance') ? (
              <Loans />
            ) : active === 'Bank Accounts' ? (
              <BankAccounts />
            ) : active === 'Products' ? (
              <Products onNavigate={selectItem} />
            ) : active === 'Purchases' ? (
              <Purchases />
            ) : active === 'Stock In' ? (
              <StockIn />
            ) : active === 'Stock Out' ? (
              <StockOut />
            ) : active === 'Stock Transfer' ? (
              <StockTransfer />
            ) : active === 'Stock Adjustment' ? (
              <StockAdjustment />
            ) : active === 'Stock Ledger' ? (
              <StockLedger />
            ) : active === 'Low Stock' ? (
              <LowStock onNavigate={selectItem} />
            ) : active === 'Sales Transactions' || active === 'Sales' ? (
              <Sales onNavigate={selectItem} />
            ) : active === 'Customers' ? (
              <Customers onNavigate={selectItem} />
            ) : active === 'Payments & Receivables' || active === 'Receivables' ? (
              <Receivables onNavigate={selectItem} />
            ) : isReportScreen(active) ? (
              <Reports activeReport={active} onNavigate={selectItem} onReportChange={handleReportChange} />
            ) : active === 'Roles' ? (
              <Roles />
            ) : active === 'Company' ? (
              <Company />
            ) : active === 'Audit Log' ? (
              <AuditLog />
            ) : active === 'Help & Support' ? (
              <HelpSupport />
            ) : active === 'Users' ? (
            <Users />
          ) : active === 'Farms' ? (
            <Farms />
          ) : active === 'Suppliers' ? (
            <Suppliers onNavigate={selectItem} />
          ) : active === 'Machinery and Equipments' || active === 'Machinery & Equipments' || active === 'Agriculture Machinery' || active === 'Machinery' || active === 'Machinery & Equipment' || active === 'Machinery Usage' ? (
            active === 'Machinery Usage'
              ? <MachineryUsagePage onNavigate={selectItem} />
              : <Machinery onNavigate={selectItem} />
          ) : active === 'Notifications' ? (
              <Notifications onNavigate={selectItem} />
          ) : active === 'AI Pro' ? (
              <AiProWorkspace />
          ) : active === 'Dashboard' ? (
              <Dashboard onNavigate={selectItem} userName={userName} profileEmail={accountEmail} />
            ) : (
              <div className="module-view-container">
                <div className="page-heading">
                  <div>
                    <div className="eyebrow">FARM FINANCIAL MANAGEMENT • {active.toUpperCase()}</div>
                    <h1>{active}</h1>
                    <p>Manage, audit, and analyze {active} data across all farm operations.</p>
                  </div>
                  <button className="date-filter" type="button" onClick={() => selectItem('Dashboard')}>
                    <span>▦</span> Return to Dashboard
                  </button>
                </div>
                <div className="welcome-card">
                  <div className="welcome-copy">
                    <span className="welcome-tag">YOUR FARM, IN GOOD HANDS</span>
                    <h2>{active} workspace</h2>
                    <p>This section is ready for your farm management records.</p>
                    <button type="button" className="primary-button" onClick={() => selectItem('Dashboard')}>
                      View dashboard <span>→</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
            <footer className="page-footer">© 2026 Agriman <span>{t('Built for the people who grow our future.')}</span></footer>
          </section>
        )}
        </ModuleErrorBoundary>
      </main>
      {active !== 'AI Pro' && (
        <FloatingAiAssistant onOpenWorkspace={() => selectItem('AI Pro')} />
      )}
    </div>
    </InventoryProvider>
  )
}

export default App
