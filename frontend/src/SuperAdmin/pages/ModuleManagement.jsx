import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Ban,
  BarChart3,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Database,
  Eye,
  FileUp,
  Layers,
  LayoutDashboard,
  Lock,
  Package,
  Puzzle,
  RefreshCw,
  Search,
  ShoppingCart,
  Sprout,
  Wallet,
  X,
} from 'lucide-react'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import ModuleDetailModal from '../components/ModuleDetailModal.jsx'
import SubmodulesDrawer from '../components/SubmodulesDrawer.jsx'
import SaveToast from '../../components/SaveToast.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import {
  buildModuleToggleConfirmation,
  computeModuleKpis,
  filterModulesList,
  isModuleEffectiveEnabled,
  mergeCompanyModuleState,
  normalizeModuleItem,
  validateModuleToggle,
} from '../superAdminModuleUtils.js'

const MODULE_ICONS = {
  dashboard: LayoutDashboard,
  masters: Database,
  agriculture: Sprout,
  finance: Wallet,
  inventory: Package,
  sales: ShoppingCart,
  reports: BarChart3,
  notifications: Bell,
  docimport: FileUp,
}

function resolveModuleIcon(key) {
  return MODULE_ICONS[String(key || '').trim().toLowerCase()] || Puzzle
}

function getCompanyStatusClass(status) {
  const s = String(status || 'Active').trim().toLowerCase()
  if (s === 'active') return 'sa-status-success'
  if (s === 'suspended' || s === 'inactive') return 'sa-status-danger'
  return 'sa-status-warning'
}

export default function ModuleManagement({ initialCompanyId = '' }) {
  const isLive = hasSuperAdminToken()

  const [modules, setModules] = useState([])
  const [companies, setCompanies] = useState([])
  const [totalCompanies, setTotalCompanies] = useState(null)
  const [selectedCompanyId, setSelectedCompanyId] = useState('')

  const [companyMenuOpen, setCompanyMenuOpen] = useState(false)
  const [companyQuery, setCompanyQuery] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [loading, setLoading] = useState(isLive)
  const [switchingCompany, setSwitchingCompany] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')

  const [togglingKey, setTogglingKey] = useState('')
  const [confirmState, setConfirmState] = useState(null)
  const [detailModuleKey, setDetailModuleKey] = useState('')
  const [submoduleDrawerKey, setSubmoduleDrawerKey] = useState('')
  const [toast, setToast] = useState(null)

  const togglingRef = useRef(false)
  const toastSeqRef = useRef(0)
  const companyRequestSeqRef = useRef(0)
  const companyPickerRef = useRef(null)
  const companySearchInputRef = useRef(null)

  const showToast = (nextToast) => {
    toastSeqRef.current += 1
    setToast({ id: toastSeqRef.current, ...nextToast })
  }

  const normalizeCompaniesPayload = (companiesRes) => {
    const items = Array.isArray(companiesRes?.items)
      ? companiesRes.items
      : Array.isArray(companiesRes)
        ? companiesRes
        : []
    const count =
      typeof companiesRes?.totalCount === 'number'
        ? companiesRes.totalCount
        : items.length
    return { items, count }
  }

  const normalizeModulesPayload = (modulesRes) => {
    const rawList = Array.isArray(modulesRes) ? modulesRes : []
    return rawList
      .map(normalizeModuleItem)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))
  }

  const loadCompanyModules = async (companyId) => {
    if (!companyId) {
      const modulesRes = await superAdminService.getModules()
      return normalizeModulesPayload(modulesRes)
    }
    const modulesRes = await superAdminService.getModules(Number(companyId))
    let normalized = normalizeModulesPayload(modulesRes)
    if (!normalized.some((m) => typeof m.companyEnabled === 'boolean')) {
      try {
        const companyDetail = await superAdminService.getCompany(Number(companyId))
        normalized = mergeCompanyModuleState(normalized, companyDetail)
      } catch {
        // Ignore fallback error if company detail fails; global availability still applies
      }
    }
    return normalized
  }

  const fetchAllForCompany = async (preferredCompanyId = selectedCompanyId) => {
    const companiesRes = await superAdminService.getCompanies({ pageSize: 200 })
    const { items: companyItems, count: companyCount } = normalizeCompaniesPayload(companiesRes)

    const matchedCompany =
      companyItems.find((c) => String(c.id) === String(preferredCompanyId)) ||
      companyItems[0] ||
      null
    const effectiveCompanyId = matchedCompany ? String(matchedCompany.id) : ''

    const nextModules = await loadCompanyModules(effectiveCompanyId)

    setCompanies(companyItems)
    setTotalCompanies(companyCount)
    setSelectedCompanyId(effectiveCompanyId)
    setModules(nextModules)
    setHasLoaded(true)
    setLoadError('')
  }

  useEffect(() => {
    if (!isLive) return undefined
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const companiesRes = await superAdminService.getCompanies({ pageSize: 200 })
        if (!active) return

        const items = Array.isArray(companiesRes?.items)
          ? companiesRes.items
          : Array.isArray(companiesRes)
            ? companiesRes
            : []
        const count =
          typeof companiesRes?.totalCount === 'number'
            ? companiesRes.totalCount
            : items.length

        const firstCompanyId =
          initialCompanyId && items.some((c) => String(c.id) === String(initialCompanyId))
            ? String(initialCompanyId)
            : items[0]?.id
              ? String(items[0].id)
              : ''
        const modulesRes = firstCompanyId
          ? await superAdminService.getModules(Number(firstCompanyId))
          : await superAdminService.getModules()
        if (!active) return

        let normalized = (Array.isArray(modulesRes) ? modulesRes : [])
          .map(normalizeModuleItem)
          .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))

        if (firstCompanyId && !normalized.some((m) => typeof m.companyEnabled === 'boolean')) {
          try {
            const companyDetail = await superAdminService.getCompany(Number(firstCompanyId))
            if (!active) return
            normalized = mergeCompanyModuleState(normalized, companyDetail)
          } catch {
            // Keep normalized modules when fallback detail request fails
          }
        }

        setCompanies(items)
        setTotalCompanies(count)
        setSelectedCompanyId(firstCompanyId)
        setModules(normalized)
        setHasLoaded(true)
        setLoadError('')
      } catch (err) {
        if (!active) return
        const msg = err?.friendlyMessage || err?.message || 'Unable to load company module configuration.'
        setLoadError(msg)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [isLive, initialCompanyId])

  useEffect(() => {
    if (!companyMenuOpen) return undefined
    const handlePointerDown = (e) => {
      if (companyPickerRef.current && !companyPickerRef.current.contains(e.target)) {
        setCompanyMenuOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setCompanyMenuOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    const timer = window.setTimeout(() => {
      companySearchInputRef.current?.focus()
    }, 10)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
      window.clearTimeout(timer)
    }
  }, [companyMenuOpen])

  const selectedCompany = useMemo(
    () => companies.find((c) => String(c.id) === String(selectedCompanyId)) || null,
    [companies, selectedCompanyId]
  )

  const filteredCompanies = useMemo(() => {
    const q = String(companyQuery || '').trim().toLowerCase()
    if (!q) return companies
    return companies.filter((c) => {
      const name = String(c.name || '').toLowerCase()
      const code = String(c.code || '').toLowerCase()
      return name.includes(q) || code.includes(q)
    })
  }, [companies, companyQuery])

  const kpis = useMemo(
    () =>
      computeModuleKpis({
        isLive,
        loading,
        hasLoaded,
        loadError,
        modules,
        totalCompanies,
        scopeCompanyId: selectedCompanyId ? Number(selectedCompanyId) : null,
      }),
    [isLive, loading, hasLoaded, loadError, modules, totalCompanies, selectedCompanyId]
  )

  const filteredModules = useMemo(
    () =>
      filterModulesList(modules, {
        search,
        statusFilter,
        scopeCompanyId: selectedCompanyId ? Number(selectedCompanyId) : null,
      }),
    [modules, search, statusFilter, selectedCompanyId]
  )

  const activeDetailModule = useMemo(
    () => modules.find((m) => m.key === detailModuleKey) || null,
    [modules, detailModuleKey]
  )

  const activeSubmoduleDrawer = useMemo(
    () => modules.find((m) => m.key === submoduleDrawerKey) || null,
    [modules, submoduleDrawerKey]
  )

  const handleSelectCompany = async (companyId) => {
    const nextId = String(companyId)
    setCompanyMenuOpen(false)
    setCompanyQuery('')
    if (nextId === String(selectedCompanyId)) return

    companyRequestSeqRef.current += 1
    const reqSeq = companyRequestSeqRef.current
    setSwitchingCompany(true)
    try {
      const nextModules = await loadCompanyModules(nextId)
      if (reqSeq !== companyRequestSeqRef.current) return
      setSelectedCompanyId(nextId)
      setModules(nextModules)
      setLoadError('')
    } catch (err) {
      if (reqSeq !== companyRequestSeqRef.current) return
      const msg = err?.friendlyMessage || err?.message || 'Unable to load modules for selected company.'
      showToast({ variant: 'error', title: 'Failed to load company modules', message: msg })
    } finally {
      if (reqSeq === companyRequestSeqRef.current) {
        setSwitchingCompany(false)
      }
    }
  }

  const handleRefresh = async () => {
    if (!isLive || refreshing) return
    setRefreshing(true)
    try {
      await fetchAllForCompany(selectedCompanyId)
      showToast({ variant: 'success', title: 'Modules refreshed successfully!' })
    } catch (err) {
      const msg = err?.friendlyMessage || err?.message || 'Unable to refresh modules.'
      setLoadError(msg)
      showToast({ variant: 'error', title: 'Refresh failed', message: msg })
    } finally {
      setRefreshing(false)
    }
  }

  const requestModuleToggle = (mod, overrideCompany = null) => {
    if (!isLive || !mod || togglingRef.current) return
    if (!selectedCompany) {
      showToast({
        variant: 'warning',
        title: 'No company selected',
        message: 'Select a company first before configuring module access.',
      })
      return
    }

    if (overrideCompany) {
      const overrideId = Number(overrideCompany.companyId ?? overrideCompany.id)
      if (overrideId !== Number(selectedCompany.id)) {
        showToast({
          variant: 'warning',
          title: 'Company mismatch prevented',
          message: `Switch the selected company to ${overrideCompany.name || 'that company'} before changing its configuration.`,
        })
        return
      }
    }

    const currentEffective = isModuleEffectiveEnabled(mod, Number(selectedCompany.id))
    const nextEnabled = !currentEffective

    const validation = validateModuleToggle({
      mod,
      nextEnabled,
      scopeCompany: selectedCompany,
      allModules: modules,
    })

    if (!validation.allowed) {
      showToast({
        variant: 'warning',
        title: validation.title || 'Action not allowed',
        message: validation.message,
      })
      return
    }

    const dialog = buildModuleToggleConfirmation({
      mod,
      nextEnabled,
      scopeCompany: {
        id: selectedCompany.id,
        name: selectedCompany.name,
        code: selectedCompany.code,
      },
      allModules: modules,
    })

    setConfirmState({
      mod,
      nextEnabled,
      scopeCompany: {
        id: selectedCompany.id,
        name: selectedCompany.name,
        code: selectedCompany.code,
      },
      dialog,
    })
  }

  const requestGlobalEnable = (mod) => {
    if (!isLive || !mod || togglingRef.current || mod.enabled) return
    setConfirmState({
      scope: 'global',
      mod,
      nextEnabled: true,
      scopeCompany: null,
      dialog: buildModuleToggleConfirmation({
        mod,
        nextEnabled: true,
        scopeCompany: null,
        allModules: modules,
      }),
    })
  }

  const handleConfirmToggle = async () => {
    if (!confirmState || togglingRef.current) return
    const { scope = 'company', mod, nextEnabled, scopeCompany } = confirmState

    if (scope === 'global') {
      const operationKey = `global:${mod.key}`
      togglingRef.current = true
      setTogglingKey(operationKey)
      setConfirmState(null)

      try {
        await superAdminService.toggleModule(mod.key, nextEnabled)
        await fetchAllForCompany(selectedCompanyId)
        showToast({
          variant: 'success',
          title: 'Module enabled globally!',
          message: `${mod.name} is now available platform-wide. You can configure access per company.`,
        })
      } catch (err) {
        const msg = err?.friendlyMessage || err?.message || 'Could not update global module status.'
        showToast({
          variant: 'error',
          title: 'Failed to enable module globally',
          message: msg,
        })
      } finally {
        togglingRef.current = false
        setTogglingKey('')
      }
      return
    }

    if (!scopeCompany?.id) return

    const operationKey = `${scopeCompany.id}:${mod.key}`
    togglingRef.current = true
    setTogglingKey(operationKey)
    setConfirmState(null)

    try {
      await superAdminService.toggleCompanyModule(scopeCompany.id, mod.key, nextEnabled)
      await fetchAllForCompany(scopeCompany.id)
      showToast({
        variant: 'success',
        title: 'Company module access updated successfully!',
        message: `${mod.name} is now ${nextEnabled ? 'enabled' : 'disabled'} for ${scopeCompany.name}.`,
      })
    } catch (err) {
      const msg = err?.friendlyMessage || err?.message || 'Could not update company module access.'
      showToast({
        variant: 'error',
        title: 'Failed to update module access',
        message: msg,
      })
    } finally {
      togglingRef.current = false
      setTogglingKey('')
    }
  }

  const resolveDependencyNames = (keys = []) =>
    keys.map((k) => modules.find((m) => m.key.toLowerCase() === String(k).toLowerCase())?.name || k)

  return (
    <div className="sa-modules-page">
      <div className="sa-page-header sa-mod-page-header">
        <div>
          <h1 className="sa-page-title">Company Module Management</h1>
          <p className="sa-page-desc">
            Configure module access for each company.
          </p>
        </div>
        <div className="sa-page-actions">
          <button
            type="button"
            className="sa-btn-secondary"
            onClick={handleRefresh}
            disabled={!isLive || loading || refreshing || switchingCompany}
          >
            <RefreshCw size={14} className={refreshing ? 'sa-spin' : ''} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards in exact order: Total Companies, Total Modules, Enabled Modules, Disabled Modules */}
      <div className="sa-kpi-grid sa-roles-kpi-grid sa-modules-kpi-grid" aria-label="Company module summary">
        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Companies</span>
            <span className="sa-kpi-icon">
              <Building2 size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-total-companies">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton" aria-label="Loading total companies" />
            ) : (
              kpis.totalCompanies
            )}
          </div>
          <div className="sa-kpi-meta">Registered tenant companies</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Modules</span>
            <span className="sa-kpi-icon">
              <Layers size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-total-modules">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton" aria-label="Loading total modules" />
            ) : (
              kpis.totalModules
            )}
          </div>
          <div className="sa-kpi-meta">Registered platform modules</div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Enabled Modules</span>
            <span className="sa-kpi-icon">
              <CheckCircle2 size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-enabled-modules">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton" aria-label="Loading enabled modules" />
            ) : (
              kpis.enabledModules
            )}
          </div>
          <div className="sa-kpi-meta">
            {selectedCompany ? `Active for ${selectedCompany.code}` : 'Select a company'}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Disabled Modules</span>
            <span className="sa-kpi-icon sa-mod-kpi-icon-muted">
              <Ban size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-disabled-modules">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton" aria-label="Loading disabled modules" />
            ) : (
              kpis.disabledModules
            )}
          </div>
          <div className="sa-kpi-meta">
            {selectedCompany ? `Restricted for ${selectedCompany.code}` : 'Select a company'}
          </div>
        </div>
      </div>

      {isLive && loadError && hasLoaded && (
        <div className="sa-feedback-banner error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={handleRefresh}>
            <RefreshCw size={13} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Searchable Select Company Bar (shown once live companies load or while switching) */}
      {isLive && (hasLoaded || loading) && (
      <section className="sa-card sa-mod-company-bar" aria-label="Select Company">
        <div className="sa-mod-company-selector-row">
          <div className="sa-mod-company-picker-block" ref={companyPickerRef}>
            <label className="sa-mod-control-label" htmlFor="sa-company-select-trigger">
              Select Company
            </label>
            <div className="sa-mod-combobox">
              <button
                id="sa-company-select-trigger"
                type="button"
                className={`sa-mod-combobox-trigger${companyMenuOpen ? ' open' : ''}`}
                aria-haspopup="listbox"
                aria-expanded={companyMenuOpen}
                disabled={!isLive || loading || companies.length === 0}
                onClick={() => setCompanyMenuOpen((prev) => !prev)}
              >
                <span className="sa-mod-combobox-value">
                  <Building2 size={15} aria-hidden="true" />
                  <span>
                    {selectedCompany
                      ? `${selectedCompany.name} (${selectedCompany.code})`
                      : loading
                        ? 'Loading companies...'
                        : !isLive
                          ? 'Sign in required'
                          : 'No companies available'}
                  </span>
                </span>
                <ChevronDown size={15} className="sa-mod-combobox-chevron" aria-hidden="true" />
              </button>

              {companyMenuOpen && (
                <div className="sa-mod-combobox-popover" role="presentation">
                  <div className="sa-mod-combobox-search">
                    <Search size={14} aria-hidden="true" />
                    <input
                      ref={companySearchInputRef}
                      type="text"
                      className="sa-mod-combobox-search-input"
                      placeholder="Search company by name or code..."
                      value={companyQuery}
                      onChange={(e) => setCompanyQuery(e.target.value)}
                      aria-label="Search companies"
                    />
                    {companyQuery && (
                      <button
                        type="button"
                        className="sa-mod-combobox-clear"
                        onClick={() => setCompanyQuery('')}
                        aria-label="Clear company search"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="sa-mod-combobox-list" role="listbox" aria-label="Registered companies">
                    {filteredCompanies.length === 0 ? (
                      <div className="sa-mod-combobox-empty">No matching companies found.</div>
                    ) : (
                      filteredCompanies.map((comp) => {
                        const isSelected = String(comp.id) === String(selectedCompanyId)
                        return (
                          <button
                            key={comp.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={`sa-mod-combobox-option${isSelected ? ' selected' : ''}`}
                            onClick={() => handleSelectCompany(comp.id)}
                          >
                            <div className="sa-mod-combobox-option-main">
                              <span className="sa-mod-combobox-option-name">{comp.name}</span>
                              <span className="sa-mod-code-pill">{comp.code}</span>
                            </div>
                            <div className="sa-mod-combobox-option-right">
                              <span className={`sa-status ${getCompanyStatusClass(comp.status)}`}>
                                {comp.status || 'Active'}
                              </span>
                              {isSelected && <Check size={14} className="sa-mod-combobox-check" aria-hidden="true" />}
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Selected Company Name, Code, Status beside dropdown */}
          {selectedCompany && (
            <div className="sa-mod-selected-company-info" data-testid="selected-company-summary">
              <div className="sa-mod-selected-company-top">
                <strong className="sa-mod-selected-company-name">{selectedCompany.name}</strong>
                <span className="sa-mod-code-pill">{selectedCompany.code}</span>
                <span className={`sa-status ${getCompanyStatusClass(selectedCompany.status)}`}>
                  {selectedCompany.status || 'Active'}
                </span>
              </div>
              <span className="sa-mod-selected-company-note">
                Module switches below update only {selectedCompany.name} ({selectedCompany.code}).
              </span>
            </div>
          )}
        </div>
      </section>
      )}

      {/* Aligned Module Access Heading, Search Modules Input, and All/Enabled/Disabled Filters */}
      {isLive && (hasLoaded || loading) && (
      <section className="sa-mod-access-toolbar" aria-label="Module access filters">
        <div className="sa-mod-access-title-wrap">
          <h2 className="sa-mod-access-heading">Module Access</h2>
          {kpis.status === 'ready' && (
            <span className="sa-count-tag">
              {filteredModules.length} of {modules.length}
            </span>
          )}
        </div>

        <div className="sa-mod-access-controls">
          <div className="sa-search-wrap sa-mod-access-search">
            <Search size={15} className="sa-search-icon" aria-hidden="true" />
            <input
              type="text"
              className="sa-input sa-search-input"
              placeholder="Search Modules..."
              aria-label="Search Modules"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              disabled={!isLive}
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

          <div className="sa-mod-filter-tabs" role="group" aria-label="Filter modules by status">
            {[
              { id: 'all', label: 'All' },
              { id: 'enabled', label: 'Enabled' },
              { id: 'disabled', label: 'Disabled' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`sa-mod-filter-tab${statusFilter === opt.id ? ' active' : ''}`}
                aria-pressed={statusFilter === opt.id}
                onClick={() => setStatusFilter(opt.id)}
                disabled={!isLive}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* Main Content States */}
      {!isLive ? (
        <div className="sa-card sa-empty-state">
          <strong>Live Authentication Required</strong>
          <span>
            Sign in with an authorized Super Admin account to view and configure company module access.
          </span>
        </div>
      ) : loading && !hasLoaded ? (
        <div className="sa-card sa-empty-state">
          <strong>Loading company modules...</strong>
          <span>Fetching registered companies and module configurations from the server.</span>
        </div>
      ) : loadError && !hasLoaded ? (
        <div className="sa-card sa-empty-state">
          <strong>Unable to load company modules</strong>
          <span style={{ display: 'block', marginBottom: 12 }}>{loadError}</span>
          <button type="button" className="sa-btn-accent" onClick={handleRefresh}>
            <RefreshCw size={14} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : companies.length === 0 ? (
        <div className="sa-card sa-empty-state">
          <strong>No registered companies found</strong>
          <span>Create a company first before configuring company-level module access.</span>
        </div>
      ) : switchingCompany ? (
        <div className="sa-card sa-empty-state">
          <strong>Loading {selectedCompany?.name || 'company'} modules...</strong>
          <span>Fetching module access configuration for the selected company.</span>
        </div>
      ) : filteredModules.length === 0 ? (
        <div className="sa-card sa-empty-state">
          <strong>No matching modules found</strong>
          <span>
            {search || statusFilter !== 'all'
              ? 'Try clearing your search or switching the status filter.'
              : 'No modules were returned by the backend catalog.'}
          </span>
          {(search || statusFilter !== 'all') && (
            <button
              type="button"
              className="sa-btn-secondary"
              style={{ marginTop: 12 }}
              onClick={() => {
                setSearch('')
                setStatusFilter('all')
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="sa-modules-grid" role="list" aria-label="Company modules">
          {filteredModules.map((mod) => {
            const Icon = resolveModuleIcon(mod.key)
            const effectiveEnabled = isModuleEffectiveEnabled(
              mod,
              selectedCompany ? Number(selectedCompany.id) : null
            )
            const blockedByGlobal = !mod.enabled
            const isTogglingThis =
              selectedCompany && togglingKey === `${selectedCompany.id}:${mod.key}`
            const switchDisabled =
              !selectedCompany || mod.isProtected || blockedByGlobal || Boolean(isTogglingThis)
            const depNames = resolveDependencyNames(mod.dependencies)

            return (
              <article
                key={mod.key}
                role="listitem"
                className={`sa-module-card sa-mod-card${effectiveEnabled ? '' : ' is-disabled'}`}
              >
                <div className="sa-mod-card-head">
                  <div className="sa-mod-card-identity">
                    <span className="sa-mod-icon-badge" aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    <div className="sa-mod-title-group">
                      <h3 className="sa-mod-card-title">{mod.name}</h3>
                      <div className="sa-mod-sub-meta">
                        <span className="sa-mod-key-text">{mod.key}</span>
                        {mod.isProtected && (
                          <span className="sa-lock-tag" title="Core module cannot be disabled">
                            <Lock size={10} aria-hidden="true" />
                            Core
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`sa-toggle${effectiveEnabled ? ' on' : ''}`}
                    role="switch"
                    aria-checked={effectiveEnabled}
                    aria-label={`${effectiveEnabled ? 'Disable' : 'Enable'} ${mod.name} for ${selectedCompany?.name || 'selected company'}`}
                    disabled={switchDisabled}
                    title={
                      mod.isProtected
                        ? 'Dashboard is a protected core module and cannot be disabled'
                        : blockedByGlobal
                          ? `${mod.name} is disabled globally platform-wide. Open Details to enable it globally first.`
                          : effectiveEnabled
                            ? `Disable ${mod.name} for ${selectedCompany?.name}`
                            : `Enable ${mod.name} for ${selectedCompany?.name}`
                    }
                    onClick={() => requestModuleToggle(mod)}
                  >
                    <span className="sa-toggle-knob" />
                  </button>
                </div>

                <p className="sa-mod-card-desc">
                  {mod.description || 'Core AGRIMAN capability module.'}
                </p>

                <div className="sa-mod-card-badges">
                  {depNames.length > 0 && (
                    <span className="sa-mod-dep-chip" title={`Depends on: ${depNames.join(', ')}`}>
                      Depends on: {depNames.slice(0, 2).join(', ')}
                      {depNames.length > 2 ? ` +${depNames.length - 2}` : ''}
                    </span>
                  )}
                  {(mod.submodules || []).length > 0 && (
                    <span className="sa-mod-subcount-chip">
                      {mod.submodules.length} {mod.submodules.length === 1 ? 'Submodule' : 'Submodules'}
                    </span>
                  )}
                </div>

                <div className="sa-mod-card-foot">
                  <span
                    className={`sa-status ${
                      blockedByGlobal
                        ? 'sa-status-warning'
                        : effectiveEnabled
                          ? 'sa-status-success'
                          : 'sa-status-danger'
                    }`}
                  >
                    {blockedByGlobal
                      ? 'Disabled Globally'
                      : effectiveEnabled
                        ? 'Enabled'
                        : 'Disabled'}
                  </span>

                  <div className="sa-mod-card-actions">
                    {(mod.submodules || []).length > 0 && (
                      <button
                        type="button"
                        className="sa-btn-secondary sa-btn-sm sa-mod-sub-btn"
                        onClick={() => setSubmoduleDrawerKey(mod.key)}
                      >
                        <Layers size={13} aria-hidden="true" />
                        <span>View Submodules</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="sa-btn-secondary sa-btn-sm sa-mod-details-btn"
                      onClick={() => setDetailModuleKey(mod.key)}
                    >
                      <Eye size={13} aria-hidden="true" />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {activeDetailModule && (
        <ModuleDetailModal
          moduleItem={activeDetailModule}
          selectedCompany={selectedCompany}
          allModules={modules}
          icon={resolveModuleIcon(activeDetailModule.key)}
          canToggle={Boolean(isLive && selectedCompany && !activeDetailModule.isProtected)}
          canEnableGlobally={Boolean(isLive && !activeDetailModule.enabled)}
          togglingCompanyKey={togglingKey}
          onEnableGlobally={(modArg) => requestGlobalEnable(modArg)}
          onToggleCompanyAccess={(modArg, companyRow) =>
            requestModuleToggle(modArg, companyRow)
          }
          onClose={() => setDetailModuleKey('')}
        />
      )}

      {activeSubmoduleDrawer && (
        <SubmodulesDrawer
          moduleItem={activeSubmoduleDrawer}
          selectedCompany={selectedCompany}
          icon={resolveModuleIcon(activeSubmoduleDrawer.key)}
          onClose={() => setSubmoduleDrawerKey('')}
        />
      )}

      {confirmState && (
        <ConfirmActionModal
          title={confirmState.dialog.title}
          message={confirmState.dialog.message}
          confirmLabel={confirmState.dialog.confirmLabel}
          tone={confirmState.dialog.tone}
          onConfirm={handleConfirmToggle}
          onCancel={() => setConfirmState(null)}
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
