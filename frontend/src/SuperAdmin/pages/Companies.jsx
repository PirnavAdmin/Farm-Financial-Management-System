import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Ban,
  Blocks,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PauseCircle,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react'
import TableActionMenu from '../../components/TableActionMenu.jsx'
import SaveToast from '../../components/SaveToast.jsx'
import AddCompanyWizard from '../components/AddCompanyWizard.jsx'
import CompanyDetailModal from '../components/CompanyDetailModal.jsx'
import CompanyOverviewDrawer from '../components/CompanyOverviewDrawer.jsx'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { useSuperAdminPreview } from '../SuperAdminPreviewContext.jsx'
import {
  buildCompanyDeleteConfirm,
  buildCompanyFriendlyError,
  buildCompanyStatusConfirm,
  clearCompanyRegistrationDraft,
  computeCompanyKpis,
  formatCompanyDate,
  formatCompanyPhone,
  formatRegistrationType,
  loadCompanyRegistrationDraft,
} from '../superAdminCompanyUtils.js'

const PAGE_SIZE_OPTIONS = [10, 20, 50]

function getCompanyStatusClass(status) {
  const s = String(status || '').trim().toLowerCase()
  if (s === 'active') return 'sa-status-success'
  if (s === 'suspended') return 'sa-status-danger'
  return 'sa-status-warning'
}

export default function Companies({ onManageUsers, onManageModules }) {
  const isLive = hasSuperAdminToken()
  const previewCtx = useSuperAdminPreview()

  const [companies, setCompanies] = useState([])
  const [allCompaniesSnapshot, setAllCompaniesSnapshot] = useState(null)
  const [summary, setSummary] = useState(null)
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')

  const [loading, setLoading] = useState(isLive)
  const [refreshing, setRefreshing] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')

  const [showWizard, setShowWizard] = useState(
    () => isLive && Boolean(loadCompanyRegistrationDraft())
  )
  const [wizardSubmitting, setWizardSubmitting] = useState(false)
  const [wizardError, setWizardError] = useState('')

  const [overview, setOverview] = useState(null) // { company, tab }
  const [modal, setModal] = useState(null) // { mode: 'view' | 'edit', company }
  const [editSubmitting, setEditSubmitting] = useState(false)
  const [editError, setEditError] = useState('')

  const [confirmState, setConfirmState] = useState(null) // { company, transition }
  const [statusBusy, setStatusBusy] = useState(false)
  const [toast, setToast] = useState(null)

  const toastSeqRef = useRef(0)
  const actionBusyRef = useRef(false)

  const showToast = (nextToast) => {
    toastSeqRef.current += 1
    setToast({ id: toastSeqRef.current, ...nextToast })
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 220)
    return () => window.clearTimeout(timer)
  }, [search])

  const loadCompaniesPage = async ({
    targetPage = page,
    targetPageSize = pageSize,
    targetSearch = debouncedSearch,
    targetType = typeFilter,
    targetStatus = statusFilter,
  } = {}) => {
    const params = {
      page: targetPage,
      pageSize: targetPageSize,
    }
    if (targetSearch) params.search = targetSearch
    if (targetType && targetType !== 'All') {
      // Compatible with both new backend ("Company" | "Individual") and legacy backend ("Organization" | "Individual")
      params.type = targetType
    }
    if (targetStatus && targetStatus !== 'All') params.status = targetStatus

    const res = await superAdminService.getCompanies(params)
    let items = Array.isArray(res?.items) ? res.items : []
    let count = typeof res?.totalCount === 'number' ? res.totalCount : items.length
    const serverSummary = res?.summary || null

    // Legacy backend fallback: if server lacks `summary` and `typeFilter === 'Company'` matched 0 rows because DB uses 'Organization',
    // also query unfiltered to keep KPI counts and Organization/Company type mapping exact.
    if (!serverSummary && targetType === 'Company' && items.length === 0) {
      const legacyRes = await superAdminService.getCompanies({
        ...params,
        type: 'Organization',
      })
      items = Array.isArray(legacyRes?.items) ? legacyRes.items : items
      count = typeof legacyRes?.totalCount === 'number' ? legacyRes.totalCount : items.length
    }

    if (!serverSummary && (targetSearch || targetType !== 'All' || targetStatus !== 'All' || targetPage > 1)) {
      try {
        const snapRes = await superAdminService.getCompanies({ page: 1, pageSize: 200 })
        if (Array.isArray(snapRes?.items)) {
          setAllCompaniesSnapshot(snapRes.items)
        }
      } catch {
        // Ignore secondary snapshot error
      }
    } else if (!serverSummary && targetPage === 1 && !targetSearch && targetType === 'All' && targetStatus === 'All') {
      if (count === 0) {
        setAllCompaniesSnapshot([])
      } else {
        try {
          const snapRes = await superAdminService.getCompanies({ page: 1, pageSize: 200 })
          if (Array.isArray(snapRes?.items)) {
            setAllCompaniesSnapshot(snapRes.items)
          }
        } catch {
          setAllCompaniesSnapshot(items)
        }
      }
    }

    setCompanies(items)
    setTotalCount(count)
    setSummary(serverSummary)
    setHasLoaded(true)
    setLoadError('')
  }

  useEffect(() => {
    if (!isLive) return undefined
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const params = { page, pageSize }
        if (debouncedSearch) params.search = debouncedSearch
        if (typeFilter && typeFilter !== 'All') params.type = typeFilter
        if (statusFilter && statusFilter !== 'All') params.status = statusFilter

        const res = await superAdminService.getCompanies(params)
        if (!active) return

        let items = Array.isArray(res?.items) ? res.items : []
        let count = typeof res?.totalCount === 'number' ? res.totalCount : items.length
        const serverSummary = res?.summary || null

        if (!serverSummary && typeFilter === 'Company' && items.length === 0) {
          const legacyRes = await superAdminService.getCompanies({ ...params, type: 'Organization' })
          if (!active) return
          items = Array.isArray(legacyRes?.items) ? legacyRes.items : items
          count = typeof legacyRes?.totalCount === 'number' ? legacyRes.totalCount : items.length
        }

        if (!serverSummary) {
          if (count === 0 && !debouncedSearch && typeFilter === 'All' && statusFilter === 'All') {
            setAllCompaniesSnapshot([])
          } else {
            try {
              const snapRes = await superAdminService.getCompanies({ page: 1, pageSize: 200 })
              if (active && Array.isArray(snapRes?.items)) {
                setAllCompaniesSnapshot(snapRes.items)
              }
            } catch {
              if (active) setAllCompaniesSnapshot(null)
            }
          }
        }

        setCompanies(items)
        setTotalCount(count)
        setSummary(serverSummary)
        setHasLoaded(true)
        setLoadError('')
      } catch (err) {
        if (!active) return
        setLoadError(buildCompanyFriendlyError(err, 'load'))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [isLive, page, pageSize, debouncedSearch, typeFilter, statusFilter])

  const kpis = useMemo(
    () =>
      computeCompanyKpis({
        isLive,
        loading,
        hasLoaded,
        loadError,
        summary,
        allCompaniesSnapshot,
      }),
    [isLive, loading, hasLoaded, loadError, summary, allCompaniesSnapshot]
  )

  const hasActiveFilters = Boolean(search.trim() || typeFilter !== 'All' || statusFilter !== 'All')
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const startRow = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const endRow = Math.min(totalCount, page * pageSize)

  const handleRefresh = async () => {
    if (!isLive || refreshing) return
    setRefreshing(true)
    try {
      await loadCompaniesPage()
      await previewCtx?.refreshAll?.()
      showToast({ variant: 'success', title: 'Companies refreshed successfully!' })
    } catch (err) {
      const msg = buildCompanyFriendlyError(err, 'load')
      setLoadError(msg)
      showToast({ variant: 'error', title: 'Refresh failed', message: msg })
    } finally {
      setRefreshing(false)
    }
  }

  const handleClearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setTypeFilter('All')
    setStatusFilter('All')
    setPage(1)
  }

  const handleConfirmAdd = async (payload) => {
    if (!isLive || wizardSubmitting) return
    setWizardSubmitting(true)
    setWizardError('')
    const isIndividual = payload.registrationType === 'individual'
    const draftFarmsCount = Number(payload._draftFarmsCount || 0)
    const apiPayload = { ...payload }
    delete apiPayload._draftFarmsCount

    try {
      const res = await superAdminService.createCompany(apiPayload)
      const created = res?.company || res
      const ownerName = res?.ownerUser?.name || created?.ownerName || ''
      const accountStatus = created?.status || 'Pending Approval'
      const modCount =
        typeof created?.enabledModuleCount === 'number'
          ? created.enabledModuleCount
          : Array.isArray(created?.enabledModuleKeys)
            ? created.enabledModuleKeys.length
            : null
      clearCompanyRegistrationDraft()
      setShowWizard(false)
      setSearch('')
      setDebouncedSearch('')
      setTypeFilter('All')
      setStatusFilter('All')
      setPage(1)
      await loadCompaniesPage({
        targetPage: 1,
        targetSearch: '',
        targetType: 'All',
        targetStatus: 'All',
      })
      await previewCtx?.refreshAll?.()

      const successTitle = isIndividual
        ? 'Individual Account created successfully.'
        : 'Company registered successfully!'
      const summaryParts = [
        created?.name && created?.code ? `${created.name} (${created.code})` : created?.name || '',
        ownerName ? `Owner: ${ownerName}` : '',
        `Status: ${accountStatus}`,
        modCount !== null ? `${modCount} modules` : '',
        isIndividual && draftFarmsCount > 0
          ? 'Note: farm/parcel persistence requires backend onboarding API'
          : '',
      ].filter(Boolean)
      showToast({
        variant: 'success',
        title: successTitle,
        message: summaryParts.join(' • '),
      })
    } catch (err) {
      const msg = buildCompanyFriendlyError(
        err,
        isIndividual ? 'create_individual' : 'create'
      )
      setWizardError(msg)
      showToast({
        variant: 'error',
        title: isIndividual ? 'Individual registration failed' : 'Registration failed',
        message: msg,
      })
    } finally {
      setWizardSubmitting(false)
    }
  }

  const openCompanyOverview = (company, tab = 'details') => {
    setOverview({ company, tab })
  }

  const openCompanyModal = async (mode, company) => {
    setEditError('')
    setModal({ mode, company })
    if (mode === 'view' && isLive && typeof company.enabledModuleCount !== 'number') {
      try {
        const detail = await superAdminService.getCompany(company.id)
        if (detail) {
          setModal((prev) =>
            prev && prev.company?.id === company.id
              ? {
                  ...prev,
                  company: {
                    ...prev.company,
                    ...detail,
                    enabledModuleCount: Array.isArray(detail.enabledModuleKeys)
                      ? detail.enabledModuleKeys.length
                      : detail.enabledModuleCount,
                  },
                }
              : prev
          )
        }
      } catch {
        // Non-blocking detail enrichment
      }
    }
  }

  const handleSaveEdit = async (id, updates) => {
    if (!isLive || editSubmitting) return
    setEditSubmitting(true)
    setEditError('')
    try {
      await superAdminService.updateCompany(id, updates)
      setModal(null)
      setOverview((prev) =>
        prev && prev.company?.id === id
          ? { ...prev, company: { ...prev.company, ...updates } }
          : prev
      )
      await loadCompaniesPage()
      await previewCtx?.refreshAll?.()
      showToast({
        variant: 'success',
        title: 'Company updated successfully!',
        message: updates.name,
      })
    } catch (err) {
      const msg = buildCompanyFriendlyError(err, 'update')
      setEditError(msg)
      showToast({ variant: 'error', title: 'Update failed', message: msg })
    } finally {
      setEditSubmitting(false)
    }
  }

  const requestStatusChange = (company, targetStatus) => {
    if (!isLive || statusBusy) return
    setConfirmState({
      company,
      transition: buildCompanyStatusConfirm(company, targetStatus),
    })
  }

  const requestDeleteCompany = (company) => {
    if (!isLive || statusBusy) return
    setConfirmState({
      company,
      transition: buildCompanyDeleteConfirm(company),
    })
  }

  const handleConfirmStatusChange = async () => {
    if (!confirmState || actionBusyRef.current) return
    const { company, transition } = confirmState
    actionBusyRef.current = true
    setStatusBusy(true)
    try {
      if (transition.mode === 'delete') {
        await superAdminService.deleteCompany(company.id)
        const nextPage = companies.length <= 1 && page > 1 ? page - 1 : page
        setConfirmState(null)
        setOverview((prev) => (prev?.company?.id === company.id ? null : prev))
        setPage(nextPage)
        await loadCompaniesPage({ targetPage: nextPage })
      } else {
        await superAdminService.updateCompanyStatus(company.id, transition.targetStatus)
        setConfirmState(null)
        setOverview((prev) =>
          prev?.company?.id === company.id
            ? { ...prev, company: { ...prev.company, status: transition.targetStatus } }
            : prev
        )
        await loadCompaniesPage()
      }
      await previewCtx?.refreshAll?.()
      showToast({
        variant: 'success',
        title: transition.toastTitle,
        message: `${company.name} (${company.code})`,
      })
    } catch (err) {
      const msg = buildCompanyFriendlyError(
        err,
        transition.mode === 'delete' ? 'delete' : 'status'
      )
      setConfirmState(null)
      showToast({
        variant: 'error',
        title: transition.mode === 'delete' ? 'Delete failed' : 'Status change failed',
        message: msg,
      })
    } finally {
      actionBusyRef.current = false
      setStatusBusy(false)
    }
  }

  return (
    <div className="sa-companies-page">
      <div className="sa-page-header sa-mod-page-header sa-cmp-page-header">
        <div className="sa-cmp-header-left">
          <h1 className="sa-page-title">Companies &amp; Individuals</h1>
          <p className="sa-page-desc">
            Register farm owners and manage account onboarding.
          </p>
        </div>
        <div className="sa-page-actions sa-cmp-header-actions">
          <button
            type="button"
            className="sa-btn-secondary sa-cmp-header-btn"
            onClick={handleRefresh}
            disabled={!isLive || loading || refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'sa-spin' : ''} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="sa-btn-accent sa-cmp-header-btn"
            disabled={!isLive}
            onClick={() => {
              setWizardError('')
              setShowWizard(true)
            }}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Add Account</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="sa-kpi-grid sa-roles-kpi-grid sa-modules-kpi-grid" aria-label="Company account KPIs">
        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Registered Accounts</span>
            <span className="sa-kpi-icon">
              <Building2 size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-total-accounts">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton" aria-label="Loading total accounts" />
            ) : (
              kpis.totalRegisteredAccounts
            )}
          </div>
          <div className="sa-kpi-meta">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton sa-kpi-skeleton-sm" aria-hidden="true" />
            ) : (
              'Companies & Individual accounts'
            )}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Active Accounts</span>
            <span className="sa-kpi-icon">
              <CheckCircle2 size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-active-accounts">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton" aria-label="Loading active accounts" />
            ) : (
              kpis.activeAccounts
            )}
          </div>
          <div className="sa-kpi-meta">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton sa-kpi-skeleton-sm" aria-hidden="true" />
            ) : kpis.status === 'ready' && kpis.pendingApprovalAccounts > 0 ? (
              `${kpis.pendingApprovalAccounts} pending approval`
            ) : (
              'Currently enabled accounts'
            )}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Inactive/Suspended Accounts</span>
            <span className="sa-kpi-icon sa-mod-kpi-icon-muted">
              <Ban size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-inactive-accounts">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton" aria-label="Loading inactive or suspended accounts" />
            ) : (
              kpis.inactiveOrSuspendedAccounts
            )}
          </div>
          <div className="sa-kpi-meta">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton sa-kpi-skeleton-sm" aria-hidden="true" />
            ) : (
              'Deactivated or suspended'
            )}
          </div>
        </div>

        <div className="sa-kpi-card">
          <div className="sa-kpi-top">
            <span className="sa-kpi-label">Total Farm Owners</span>
            <span className="sa-kpi-icon">
              <Users size={17} aria-hidden="true" />
            </span>
          </div>
          <div className="sa-kpi-value" data-testid="kpi-total-farm-owners">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton" aria-label="Loading farm owners count" />
            ) : (
              kpis.totalFarmOwners
            )}
          </div>
          <div className="sa-kpi-meta">
            {kpis.status === 'loading' ? (
              <span className="sa-kpi-skeleton sa-kpi-skeleton-sm" aria-hidden="true" />
            ) : (
              'Primary Farm Owner admins'
            )}
          </div>
        </div>
      </div>

      {isLive && loadError && hasLoaded && (
        <div className="sa-feedback-banner error" role="alert">
          <span>Unable to fetch live company data: {loadError}</span>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={handleRefresh}>
            <RefreshCw size={13} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Main Card */}
      {!isLive ? (
        <div className="sa-card sa-empty-state">
          <strong>Live Authentication Required</strong>
          <span>
            Sign in with an authorized Super Admin account to view, register, and manage AGRIMAN companies and individual farm owners.
          </span>
        </div>
      ) : (
        <div className="sa-card">
          <div className="sa-toolbar sa-cmp-toolbar">
            <div className="sa-search-wrap sa-cmp-search-wrap">
              <Search size={15} className="sa-search-icon" aria-hidden="true" />
              <input
                type="search"
                className="sa-search"
                placeholder="Search ID, Company Name, Farm Owner, Email, or Contact..."
                aria-label="Search companies"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="sa-cmp-filter-actions">
              <select
                className="sa-select"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value)
                  setPage(1)
                }}
                aria-label="Filter by registration type"
              >
                <option value="All">All Types</option>
                <option value="Individual">Individual</option>
                <option value="Company">Company</option>
              </select>

              <select
                className="sa-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setPage(1)
                }}
                aria-label="Filter by status"
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Suspended">Suspended</option>
                <option value="Pending Approval">Pending Approval</option>
              </select>

              <button
                type="button"
                className="sa-btn-secondary"
                disabled={!hasActiveFilters}
                onClick={handleClearFilters}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Clear Filters</span>
              </button>
            </div>
          </div>

          {loading && !hasLoaded ? (
            <div className="sa-empty-state">
              <strong>Loading companies...</strong>
              <span>Fetching registered companies and individual farm owners from the server.</span>
            </div>
          ) : loadError && !hasLoaded ? (
            <div className="sa-empty-state">
              <strong>Unable to load companies</strong>
              <span style={{ display: 'block', marginBottom: 12 }}>{loadError}</span>
              <button type="button" className="sa-btn-accent" onClick={handleRefresh}>
                <RefreshCw size={14} aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <>
              <div className="sa-table-wrap">
                <table className="sa-table sa-cmp-table">
                  <thead>
                    <tr>
                      <th className="sa-th-left">Company Code</th>
                      <th className="sa-th-left">Company / Individual Name</th>
                      <th className="sa-th-center">Type</th>
                      <th className="sa-th-left">Primary Admin</th>
                      <th className="sa-th-left">Contact Number</th>
                      <th className="sa-th-center">Total Users</th>
                      <th className="sa-th-center">Enabled Modules</th>
                      <th className="sa-th-center">Created Date</th>
                      <th className="sa-th-center">Status</th>
                      <th className="sa-th-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {companies.map((c) => {
                      const regType = formatRegistrationType(c.type)
                      const isActive = c.status === 'Active'
                      const isInactive = c.status === 'Inactive'
                      const isSuspended = c.status === 'Suspended'

                      const actionItems = [
                        { label: 'View Details', icon: 'view', onClick: () => openCompanyOverview(c, 'details') },
                        { label: 'Edit Details', icon: 'edit', onClick: () => openCompanyModal('edit', c) },
                        {
                          label: 'View Users',
                          icon: <Users size={14} aria-hidden="true" />,
                          onClick: () => openCompanyOverview(c, 'users'),
                        },
                        {
                          label: 'View Modules',
                          icon: <Blocks size={14} aria-hidden="true" />,
                          onClick: () => openCompanyOverview(c, 'modules'),
                        },
                        {
                          label: 'Activity History',
                          icon: <Activity size={14} aria-hidden="true" />,
                          onClick: () => openCompanyOverview(c, 'activity'),
                        },
                        onManageUsers
                          ? {
                              label: 'Manage Users',
                              icon: <Users size={14} aria-hidden="true" />,
                              onClick: () => onManageUsers(c.id),
                            }
                          : null,
                        onManageModules
                          ? {
                              label: 'Manage Modules',
                              icon: <Blocks size={14} aria-hidden="true" />,
                              onClick: () => onManageModules(c.id),
                            }
                          : null,
                        !isActive
                          ? {
                              label: 'Activate',
                              icon: <Power size={14} aria-hidden="true" />,
                              type: 'activate',
                              success: true,
                              onClick: () => requestStatusChange(c, 'Active'),
                            }
                          : null,
                        !isInactive
                          ? {
                              label: 'Deactivate',
                              icon: <PauseCircle size={14} aria-hidden="true" />,
                              onClick: () => requestStatusChange(c, 'Inactive'),
                            }
                          : null,
                        !isSuspended
                          ? {
                              label: 'Suspend',
                              icon: <Ban size={14} aria-hidden="true" />,
                              danger: true,
                              onClick: () => requestStatusChange(c, 'Suspended'),
                            }
                          : null,
                        {
                          label: 'Delete',
                          icon: <Trash2 size={14} aria-hidden="true" />,
                          danger: true,
                          onClick: () => requestDeleteCompany(c),
                        },
                      ].filter(Boolean)

                      return (
                        <tr key={c.id}>
                          <td className="sa-td-left">
                            <span className="sa-mod-code-pill">{c.code}</span>
                          </td>
                          <td className="sa-td-left">
                            <button
                              type="button"
                              className="sa-cmp-name-btn"
                              title={`Open overview for ${c.name}`}
                              onClick={() => openCompanyOverview(c, 'details')}
                            >
                              {c.name}
                            </button>
                            {c.email && (
                              <span className="sa-cmp-subtext" title={c.email}>
                                {c.email}
                              </span>
                            )}
                          </td>
                          <td className="sa-td-center">
                            <span
                              className={`sa-cmp-type-badge ${
                                regType === 'Individual' ? 'individual' : 'company'
                              }`}
                            >
                              {regType}
                            </span>
                          </td>
                          <td className="sa-td-left">{c.ownerName || '—'}</td>
                          <td className="sa-td-left" style={{ whiteSpace: 'nowrap' }}>
                            {formatCompanyPhone(c.phone)}
                          </td>
                          <td className="sa-td-center">
                            {typeof c.userCount === 'number' ? c.userCount : '—'}
                          </td>
                          <td className="sa-td-center">
                            {typeof c.enabledModuleCount === 'number' ? c.enabledModuleCount : '—'}
                          </td>
                          <td className="sa-td-center" style={{ whiteSpace: 'nowrap' }}>
                            {formatCompanyDate(c.registrationDate)}
                          </td>
                          <td className="sa-td-center">
                            <span className={`sa-status ${getCompanyStatusClass(c.status)}`}>
                              {c.status}
                            </span>
                          </td>
                          <td className="sa-td-center">
                            <TableActionMenu
                              ariaLabel={`Actions for ${c.name}`}
                              items={actionItems}
                            />
                          </td>
                        </tr>
                      )
                    })}

                    {companies.length === 0 && (
                      <tr>
                        <td colSpan={10}>
                          <div className="sa-empty-state">
                            <strong>No companies found</strong>
                            <span>
                              {hasActiveFilters
                                ? 'No registered accounts match your current search or filter selection.'
                                : 'No companies or individual farm owners are registered yet.'}
                            </span>
                            {hasActiveFilters && (
                              <button
                                type="button"
                                className="sa-btn-secondary"
                                style={{ marginTop: 12 }}
                                onClick={handleClearFilters}
                              >
                                Clear Filters
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {totalCount > 0 && (
                <div className="sa-cmp-pagination" aria-label="Companies table pagination">
                  <div className="sa-cmp-pagination-left">
                    <span className="sa-activity-meta">
                      Showing {startRow}–{endRow} of {totalCount} accounts
                    </span>
                    <label className="sa-cmp-pagesize-label">
                      <span>Rows:</span>
                      <select
                        className="sa-select sa-cmp-pagesize-select"
                        aria-label="Rows per page"
                        value={pageSize}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value))
                          setPage(1)
                        }}
                      >
                        {PAGE_SIZE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="sa-cmp-pagination-btns">
                    <button
                      type="button"
                      className="sa-btn-secondary sa-btn-sm"
                      disabled={page <= 1 || loading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      <span>Previous</span>
                    </button>
                    <span className="sa-cmp-page-indicator">
                      Page {page} of {totalPages}
                    </span>
                    <button
                      type="button"
                      className="sa-btn-secondary sa-btn-sm"
                      disabled={page >= totalPages || loading}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      <span>Next</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {showWizard && (
        <AddCompanyWizard
          onClose={() => !wizardSubmitting && setShowWizard(false)}
          onConfirm={handleConfirmAdd}
          submitting={wizardSubmitting}
          submitError={wizardError}
          onClearSubmitError={() => setWizardError('')}
        />
      )}

      {overview && (
        <CompanyOverviewDrawer
          key={`${overview.company.id}-${overview.tab}`}
          company={overview.company}
          initialTab={overview.tab}
          onClose={() => setOverview(null)}
          onEdit={(c) => {
            setOverview(null)
            openCompanyModal('edit', c)
          }}
          onManageUsers={onManageUsers ? (id) => {
            setOverview(null)
            onManageUsers(id)
          } : undefined}
          onManageModules={onManageModules ? (id) => {
            setOverview(null)
            onManageModules(id)
          } : undefined}
        />
      )}

      {modal && (
        <CompanyDetailModal
          company={modal.company}
          mode={modal.mode}
          submitting={editSubmitting}
          submitError={editError}
          onClearSubmitError={() => setEditError('')}
          onManageUsers={onManageUsers ? (c) => onManageUsers(c.id) : undefined}
          onManageModules={onManageModules ? (c) => onManageModules(c.id) : undefined}
          onClose={() => !editSubmitting && setModal(null)}
          onSave={handleSaveEdit}
        />
      )}

      {confirmState && (
        <ConfirmActionModal
          title={confirmState.transition.title}
          message={confirmState.transition.message}
          confirmLabel={statusBusy ? 'Applying...' : confirmState.transition.confirmLabel}
          tone={confirmState.transition.tone}
          onConfirm={handleConfirmStatusChange}
          onCancel={() => !statusBusy && setConfirmState(null)}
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
