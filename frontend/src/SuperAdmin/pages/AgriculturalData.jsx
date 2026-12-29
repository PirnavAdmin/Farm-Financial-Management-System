import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Droplets,
  Eye,
  Layers,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Ruler,
  Search,
  Sprout,
  X,
} from 'lucide-react'
import TableActionMenu from '../../components/TableActionMenu.jsx'
import SaveToast from '../../components/SaveToast.jsx'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import AgriDataFormModal from '../components/AgriDataFormModal.jsx'
import AgriDataDetailModal from '../components/AgriDataDetailModal.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { DEMO_AGRI_CATALOGS } from '../data/superAdminDemoData.js'
import {
  AGRI_TABS,
  buildAgriFriendlyError,
  filterAgriItems,
  getAgriTabMeta,
  getTabKpiDisplay,
} from '../agriDataUtils.js'

const PAGE_SIZE_OPTIONS = [10, 20, 50]

const TAB_ICONS = {
  crops: Sprout,
  units: Ruler,
  soilTypes: Layers,
  irrigation: Droplets,
}

function getDemoRows(key) {
  const raw = DEMO_AGRI_CATALOGS[key] || []
  return raw.map((r) => ({
    ...r,
    details:
      r.details ||
      [r.season, r.unit, r.category, r.region, r.efficiency].filter(Boolean).join(' • ') ||
      '',
  }))
}

function buildInitialTabStates(isLive) {
  const states = {}
  AGRI_TABS.forEach((t) => {
    states[t.key] = isLive
      ? { status: 'loading', items: [], error: '' }
      : { status: 'ready', items: getDemoRows(t.key), error: '' }
  })
  return states
}

export default function AgriculturalData() {
  const isLive = hasSuperAdminToken()
  const [tab, setTab] = useState('crops')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [tabStates, setTabStates] = useState(() => buildInitialTabStates(isLive))
  const [refreshing, setRefreshing] = useState(false)

  const [formModal, setFormModal] = useState(null) // { mode: 'add' | 'edit', item? }
  const [detailItem, setDetailItem] = useState(null)
  const [confirmTarget, setConfirmTarget] = useState(null)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [toast, setToast] = useState(null)

  const toastSeqRef = useRef(0)
  const reqSeqRef = useRef({})
  const previewIdRef = useRef(1000)

  const showToast = ({ variant = 'success', title, message = '' }) => {
    toastSeqRef.current += 1
    setToast({ id: toastSeqRef.current, variant, title, message })
  }

  const loadTabData = async (targetKey, { showGlobalRefresh = false } = {}) => {
    if (!isLive) return
    const meta = getAgriTabMeta(targetKey)
    const nextSeq = (reqSeqRef.current[targetKey] || 0) + 1
    reqSeqRef.current[targetKey] = nextSeq

    if (showGlobalRefresh) setRefreshing(true)
    setTabStates((prev) => ({
      ...prev,
      [targetKey]: {
        ...prev[targetKey],
        status: 'loading',
        error: '',
      },
    }))

    try {
      const res = await superAdminService.getAgriData(targetKey)
      if (reqSeqRef.current[targetKey] !== nextSeq) return
      const items = Array.isArray(res) ? res : []
      setTabStates((prev) => ({
        ...prev,
        [targetKey]: { status: 'ready', items, error: '' },
      }))
      if (showGlobalRefresh) {
        showToast({ variant: 'success', title: `${meta.label} refreshed successfully!` })
      }
    } catch (err) {
      if (reqSeqRef.current[targetKey] !== nextSeq) return
      const friendly = buildAgriFriendlyError(err, meta.entityLower, 'load')
      setTabStates((prev) => ({
        ...prev,
        [targetKey]: { status: 'error', items: [], error: friendly },
      }))
    } finally {
      if (showGlobalRefresh && reqSeqRef.current[targetKey] === nextSeq) {
        setRefreshing(false)
      }
    }
  }

  // Initial load for all 4 tabs (single parallel batch, no retry loops)
  useEffect(() => {
    if (!isLive) return undefined
    let active = true
    ;(async () => {
      const results = await Promise.allSettled(
        AGRI_TABS.map((t) => superAdminService.getAgriData(t.key))
      )
      if (!active) return
      setTabStates((prev) => {
        const next = { ...prev }
        AGRI_TABS.forEach((t, idx) => {
          const res = results[idx]
          if (res.status === 'fulfilled') {
            next[t.key] = {
              status: 'ready',
              items: Array.isArray(res.value) ? res.value : [],
              error: '',
            }
          } else {
            next[t.key] = {
              status: 'error',
              items: [],
              error: buildAgriFriendlyError(res.reason, t.entityLower, 'load'),
            }
          }
        })
        return next
      })
    })()
    return () => {
      active = false
    }
  }, [isLive])

  const activeMeta = getAgriTabMeta(tab)
  const activeState = tabStates[tab] || { status: 'idle', items: [], error: '' }

  const filteredRows = useMemo(() => {
    if (activeState.status !== 'ready') return []
    return filterAgriItems(activeState.items, { search, statusFilter })
  }, [activeState.status, activeState.items, search, statusFilter])

  const totalRecords = filteredRows.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))
  const safePage = Math.min(page, totalPages)
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredRows.slice(start, start + pageSize)
  }, [filteredRows, safePage, pageSize])

  const hasFilters = Boolean(search.trim() || statusFilter !== 'all')

  const handleTabChange = (nextKey) => {
    if (nextKey === tab) return
    setTab(nextKey)
    setSearch('')
    setStatusFilter('all')
    setPage(1)
    setFormModal(null)
    setDetailItem(null)
    setConfirmTarget(null)
  }

  const handleClearFilters = () => {
    setSearch('')
    setStatusFilter('all')
    setPage(1)
  }

  const handleRefresh = () => {
    if (!isLive || refreshing || activeState.status === 'loading') return
    loadTabData(tab, { showGlobalRefresh: true })
  }

  const handleSaveItem = async (payload) => {
    const isAdd = formModal?.mode === 'add'
    const targetItem = formModal?.item

    if (!isLive) {
      if (isAdd) {
        previewIdRef.current += 1
        const created = { id: previewIdRef.current, ...payload, status: 'Active' }
        setTabStates((prev) => ({
          ...prev,
          [tab]: { status: 'ready', items: [created, ...prev[tab].items], error: '' },
        }))
        showToast({ variant: 'success', title: `${activeMeta.singular} added (Preview)` })
      } else if (targetItem) {
        setTabStates((prev) => ({
          ...prev,
          [tab]: {
            status: 'ready',
            items: prev[tab].items.map((r) => (r.id === targetItem.id ? { ...r, ...payload } : r)),
            error: '',
          },
        }))
        showToast({ variant: 'success', title: `${activeMeta.singular} updated (Preview)` })
      }
      setFormModal(null)
      return
    }

    if (isAdd) {
      await superAdminService.createAgriData(tab, payload)
      setFormModal(null)
      await loadTabData(tab)
      showToast({
        variant: 'success',
        title: `${activeMeta.singular} created successfully!`,
        message: `"${payload.name}" was added to ${activeMeta.label}.`,
      })
    } else if (targetItem) {
      await superAdminService.updateAgriData(tab, targetItem.id, payload)
      setFormModal(null)
      await loadTabData(tab)
      showToast({
        variant: 'success',
        title: `${activeMeta.singular} updated successfully!`,
        message: `Saved changes for "${payload.name}".`,
      })
    }
  }

  const handleConfirmToggleStatus = async () => {
    if (!confirmTarget || updatingStatus) return
    const nextIsActive = String(confirmTarget.status || '').toLowerCase() !== 'active'
    const nextStatus = nextIsActive ? 'Active' : 'Inactive'
    setUpdatingStatus(true)

    try {
      if (isLive) {
        await superAdminService.toggleAgriDataStatus(tab, confirmTarget.id, nextIsActive)
        await loadTabData(tab)
        showToast({
          variant: 'success',
          title: `${activeMeta.singular} ${nextIsActive ? 'activated' : 'deactivated'}!`,
          message: `"${confirmTarget.name}" is now ${nextStatus}.`,
        })
      } else {
        setTabStates((prev) => ({
          ...prev,
          [tab]: {
            status: 'ready',
            items: prev[tab].items.map((r) =>
              r.id === confirmTarget.id ? { ...r, status: nextStatus } : r
            ),
            error: '',
          },
        }))
        showToast({
          variant: 'success',
          title: `${activeMeta.singular} ${nextIsActive ? 'activated' : 'deactivated'} (Preview)`,
        })
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Status update failed',
        message: buildAgriFriendlyError(err, activeMeta.entityLower, 'update status for'),
      })
    } finally {
      setUpdatingStatus(false)
      setConfirmTarget(null)
    }
  }

  const showingFrom = totalRecords === 0 ? 0 : (safePage - 1) * pageSize + 1
  const showingTo = Math.min(totalRecords, safePage * pageSize)

  return (
    <div className="sa-agri-page">
      {/* Page Header */}
      <div className="sa-page-header sa-usr-page-header">
        <div className="sa-usr-header-left">
          <h1 className="sa-page-title">
            Crop &amp; Farm Data
            {!isLive && <DemoDataBadge />}
          </h1>
          <p className="sa-page-desc">
            Manage shared agricultural master data across companies.
          </p>
        </div>

        <div className="sa-page-actions sa-usr-header-actions">
          {isLive && (
            <button
              type="button"
              className="sa-btn-secondary"
              onClick={handleRefresh}
              disabled={refreshing || activeState.status === 'loading'}
            >
              <RefreshCw
                size={14}
                className={refreshing ? 'sa-spin' : undefined}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          )}
          <button
            type="button"
            className="sa-btn-accent"
            onClick={() => setFormModal({ mode: 'add', item: null })}
          >
            <Plus size={15} aria-hidden="true" />
            <span>{activeMeta.addLabel}</span>
          </button>
        </div>
      </div>

      {/* 4 Compact Summary Cards */}
      <div className="sa-kpi-grid sa-usr-kpi-grid" aria-label="Agricultural master data summary">
        {AGRI_TABS.map((t) => {
          const Icon = TAB_ICONS[t.key]
          const state = tabStates[t.key]
          const display = getTabKpiDisplay(state)
          return (
            <div key={t.key} className="sa-kpi-card">
              <div className="sa-kpi-top">
                <span className="sa-kpi-label">Total {t.label}</span>
                <span className="sa-kpi-icon">
                  <Icon size={17} aria-hidden="true" />
                </span>
              </div>
              <div className="sa-kpi-value" data-testid={`kpi-total-${t.key}`}>
                {display === '...' ? <span className="sa-kpi-skeleton" /> : display}
              </div>
              <div className="sa-kpi-meta">
                {state?.status === 'error'
                  ? 'Unavailable'
                  : state?.status === 'loading'
                    ? 'Loading...'
                    : `Shared ${t.label.toLowerCase()} catalog`}
              </div>
            </div>
          )
        })}
      </div>

      {/* Prominent Red Error Banner on API Failure (never green!) */}
      {activeState.status === 'error' && (
        <div className="sa-feedback-banner error" role="alert" style={{ marginBottom: 16 }}>
          <span>{activeState.error}</span>
          <button
            type="button"
            className="sa-btn-secondary sa-btn-sm"
            onClick={() => loadTabData(tab)}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Main Catalog Card */}
      <div className="sa-card">
        <div className="sa-tabs" role="tablist" aria-label="Crop and Farm Data categories">
          {AGRI_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`sa-tab${tab === t.key ? ' active' : ''}`}
              onClick={() => handleTabChange(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="sa-toolbar sa-usr-toolbar">
          <div className="sa-search-wrap sa-usr-search-wrap">
            <Search size={15} className="sa-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="sa-search"
              placeholder={`Search ${activeMeta.label.toLowerCase()} by code, name, or details...`}
              aria-label={`Search ${activeMeta.label}`}
              value={search}
              disabled={activeState.status === 'error'}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
            {search && (
              <button
                type="button"
                className="sa-mod-clear-search"
                onClick={() => {
                  setSearch('')
                  setPage(1)
                }}
                aria-label="Clear search"
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="sa-usr-filters">
            {activeState.status === 'ready' && (
              <span className="sa-count-tag">
                {filteredRows.length} {filteredRows.length === 1 ? 'record' : 'records'}
              </span>
            )}
            <select
              className="sa-select"
              value={statusFilter}
              disabled={activeState.status === 'error'}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              aria-label="Filter by status"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={handleClearFilters}
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>{activeMeta.colCode}</th>
                <th>{activeMeta.colName}</th>
                <th>{activeMeta.colDetails}</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {activeState.status === 'loading' ? (
                <tr>
                  <td colSpan={5}>
                    <div className="sa-empty-state">
                      <strong>Loading {activeMeta.label.toLowerCase()}...</strong>
                      <span>Fetching shared {activeMeta.entityLower} records from the server.</span>
                    </div>
                  </td>
                </tr>
              ) : activeState.status === 'error' ? (
                <tr>
                  <td colSpan={5}>
                    <div className="sa-empty-state" role="alert">
                      <strong>Unable to load {activeMeta.entityLower} data</strong>
                      <span style={{ display: 'block', marginBottom: 12 }}>
                        The server is temporarily unavailable. Please try again later.
                      </span>
                      <button
                        type="button"
                        className="sa-btn-accent sa-btn-sm"
                        onClick={() => loadTabData(tab)}
                      >
                        <RefreshCw size={13} aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="sa-empty-state">
                      <strong>
                        {hasFilters
                          ? `No matching ${activeMeta.label.toLowerCase()} found`
                          : `No ${activeMeta.label.toLowerCase()} added yet`}
                      </strong>
                      <span>
                        {hasFilters
                          ? 'Try a different search term or clear your active filters.'
                          : `Click "+ ${activeMeta.addLabel}" to add your first ${activeMeta.entityLower}.`}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => {
                  const isActive = String(row.status || '').toLowerCase() === 'active'
                  return (
                    <tr key={row.id}>
                      <td><strong>{row.code}</strong></td>
                      <td><strong>{row.name}</strong></td>
                      <td>{row.details || '—'}</td>
                      <td>
                        <span className={`sa-status ${isActive ? 'sa-status-success' : 'sa-status-danger'}`}>
                          {row.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <TableActionMenu
                          ariaLabel={`Actions for ${row.name}`}
                          items={[
                            {
                              label: 'View Details',
                              icon: <Eye size={14} aria-hidden="true" />,
                              onClick: () => setDetailItem(row),
                            },
                            {
                              label: 'Edit',
                              icon: <Pencil size={14} aria-hidden="true" />,
                              onClick: () => setFormModal({ mode: 'edit', item: row }),
                            },
                            isActive
                              ? {
                                  label: 'Deactivate',
                                  icon: <Power size={14} aria-hidden="true" />,
                                  danger: true,
                                  onClick: () => setConfirmTarget(row),
                                }
                              : {
                                  label: 'Activate',
                                  icon: <Power size={14} aria-hidden="true" />,
                                  type: 'activate',
                                  success: true,
                                  onClick: () => setConfirmTarget(row),
                                },
                          ]}
                        />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer (only on confirmed ready state) */}
        {activeState.status === 'ready' && totalRecords > 0 && (
          <div className="sa-usr-pagination">
            <div className="sa-usr-page-info">
              Showing <strong>{showingFrom}–{showingTo}</strong> of <strong>{totalRecords}</strong>{' '}
              {totalRecords === 1 ? 'record' : 'records'}
            </div>
            <div className="sa-usr-page-controls">
              <label className="sa-usr-pagesize-label" htmlFor="sa-agri-page-size">
                Rows
              </label>
              <select
                id="sa-agri-page-size"
                className="sa-select sa-usr-pagesize-select"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setPage(1)
                }}
              >
                {PAGE_SIZE_OPTIONS.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
              >
                <ChevronLeft size={14} aria-hidden="true" />
                <span>Previous</span>
              </button>
              <span className="sa-usr-page-indicator">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                className="sa-btn-secondary sa-btn-sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
              >
                <span>Next</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {formModal && (
        <AgriDataFormModal
          mode={formModal.mode}
          tabMeta={activeMeta}
          item={formModal.item}
          existingItems={activeState.items}
          isLive={isLive}
          onSave={handleSaveItem}
          onClose={() => setFormModal(null)}
        />
      )}

      {detailItem && (
        <AgriDataDetailModal
          item={detailItem}
          tabMeta={activeMeta}
          onEdit={(row) => setFormModal({ mode: 'edit', item: row })}
          onClose={() => setDetailItem(null)}
        />
      )}

      {confirmTarget && (
        <ConfirmActionModal
          title={
            String(confirmTarget.status || '').toLowerCase() === 'active'
              ? `Deactivate ${activeMeta.singular}?`
              : `Activate ${activeMeta.singular}?`
          }
          message={`Are you sure you want to ${
            String(confirmTarget.status || '').toLowerCase() === 'active' ? 'deactivate' : 'activate'
          } "${confirmTarget.name}"?${isLive ? '' : ' (Sample preview only.)'}`}
          confirmLabel={
            updatingStatus
              ? 'Updating...'
              : String(confirmTarget.status || '').toLowerCase() === 'active'
                ? 'Deactivate'
                : 'Activate'
          }
          tone={
            String(confirmTarget.status || '').toLowerCase() === 'active' ? 'danger' : 'success'
          }
          onConfirm={handleConfirmToggleStatus}
          onCancel={() => !updatingStatus && setConfirmTarget(null)}
        />
      )}

      <SaveToast toast={toast} onDismiss={() => setToast(null)} duration={3500} />
    </div>
  )
}
