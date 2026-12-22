import React, { useEffect, useMemo, useState } from 'react'
import { Plus, Power, Search, X } from 'lucide-react'
import TableActionMenu from '../../components/TableActionMenu.jsx'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import superAdminService, { hasSuperAdminToken } from '../../services/superAdminService.js'
import { DEMO_AGRI_CATALOGS } from '../data/superAdminDemoData.js'

const TABS = [
  { key: 'crops', label: 'Crops', singular: 'Crop', detailLabel: 'Season / Unit', detailPlaceholder: 'e.g., Kharif • Quintal' },
  { key: 'units', label: 'Units', singular: 'Unit', detailLabel: 'Measurement Type', detailPlaceholder: 'e.g., Weight, Volume, Count' },
  { key: 'soilTypes', label: 'Soil Types', singular: 'Soil Type', detailLabel: 'Common Region / Notes', detailPlaceholder: 'e.g., Deccan Plateau' },
  { key: 'irrigation', label: 'Irrigation Sources', singular: 'Irrigation Source', detailLabel: 'Efficiency / Notes', detailPlaceholder: 'e.g., High efficiency' },
]

function getRowDetails(row) {
  if (row.details) return row.details
  const parts = [row.season, row.unit, row.category, row.region, row.efficiency].filter(Boolean)
  return parts.join(' • ') || '—'
}

export default function AgriculturalData() {
  const isLive = hasSuperAdminToken()
  const [tab, setTab] = useState('crops')
  const [search, setSearch] = useState('')
  const [catalogs, setCatalogs] = useState(() => ({
    crops: isLive ? [] : DEMO_AGRI_CATALOGS.crops.map((r) => ({ ...r, details: getRowDetails(r) })),
    units: isLive ? [] : DEMO_AGRI_CATALOGS.units.map((r) => ({ ...r, details: getRowDetails(r) })),
    soilTypes: isLive ? [] : DEMO_AGRI_CATALOGS.soilTypes.map((r) => ({ ...r, details: getRowDetails(r) })),
    irrigation: isLive ? [] : DEMO_AGRI_CATALOGS.irrigation.map((r) => ({ ...r, details: getRowDetails(r) })),
  }))
  const [loading, setLoading] = useState(isLive)
  const [modal, setModal] = useState(null)
  const [confirmTarget, setConfirmTarget] = useState(null)
  const [form, setForm] = useState({ code: '', name: '', details: '' })
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!isLive) return
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const res = await superAdminService.getAgriData(tab)
        if (active) {
          setCatalogs((prev) => ({ ...prev, [tab]: Array.isArray(res) ? res : [] }))
        }
      } catch (err) {
        if (active) setMessage(err?.friendlyMessage || err?.message || `Could not load ${tab}.`)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [isLive, tab])

  const activeTabMeta = TABS.find((t) => t.key === tab) || TABS[0]

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = catalogs[tab] || []
    if (!q) return list
    return list.filter(
      (r) =>
        (r.code || '').toLowerCase().includes(q) ||
        (r.name || '').toLowerCase().includes(q) ||
        (r.details || '').toLowerCase().includes(q)
    )
  }, [catalogs, tab, search])

  const openAdd = () => {
    setForm({ code: '', name: '', details: '' })
    setModal({ mode: 'add' })
  }

  const openEdit = (row) => {
    setForm({ code: row.code, name: row.name, details: row.details || '' })
    setModal({ mode: 'edit', item: row })
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const code = form.code.trim()
    const name = form.name.trim()
    const details = form.details.trim()
    if (!code || !name) return

    if (!isLive) {
      if (modal?.mode === 'add') {
        const newRow = { id: Date.now(), code, name, details: details || '—', status: 'Active' }
        setCatalogs((prev) => ({ ...prev, [tab]: [newRow, ...prev[tab]] }))
        setMessage(`Added "${name}" to ${activeTabMeta.label} (sample preview only).`)
      } else if (modal?.mode === 'edit' && modal.item) {
        setCatalogs((prev) => ({
          ...prev,
          [tab]: prev[tab].map((r) => (r.id === modal.item.id ? { ...r, code, name, details: details || '—' } : r)),
        }))
        setMessage(`Updated "${name}" in ${activeTabMeta.label} (sample preview only).`)
      }
      setModal(null)
      return
    }

    try {
      if (modal?.mode === 'add') {
        const created = await superAdminService.createAgriData(tab, { code, name, details })
        setCatalogs((prev) => ({ ...prev, [tab]: [created, ...prev[tab]] }))
        setMessage(`Added "${created.name}" to ${activeTabMeta.label}.`)
      } else if (modal?.mode === 'edit' && modal.item) {
        const updated = await superAdminService.updateAgriData(tab, modal.item.id, { code, name, details })
        setCatalogs((prev) => ({
          ...prev,
          [tab]: prev[tab].map((r) => (r.id === modal.item.id ? updated : r)),
        }))
        setMessage(`Updated "${updated.name}" in ${activeTabMeta.label}.`)
      }
      setModal(null)
    } catch (err) {
      setMessage(err?.friendlyMessage || err?.message || 'Could not save item.')
    }
  }

  const handleConfirmToggleStatus = async () => {
    if (!confirmTarget) return
    const nextIsActive = confirmTarget.status !== 'Active'
    const nextStatus = nextIsActive ? 'Active' : 'Inactive'

    if (isLive) {
      try {
        await superAdminService.toggleAgriDataStatus(tab, confirmTarget.id, nextIsActive)
        setCatalogs((prev) => ({
          ...prev,
          [tab]: prev[tab].map((r) => (r.id === confirmTarget.id ? { ...r, status: nextStatus } : r)),
        }))
        setMessage(`"${confirmTarget.name}" is now ${nextStatus}.`)
      } catch (err) {
        setMessage(err?.friendlyMessage || err?.message || 'Could not update status.')
      } finally {
        setConfirmTarget(null)
      }
      return
    }

    setCatalogs((prev) => ({
      ...prev,
      [tab]: prev[tab].map((r) => (r.id === confirmTarget.id ? { ...r, status: nextStatus } : r)),
    }))
    setMessage(`"${confirmTarget.name}" is now ${nextStatus} (sample preview only).`)
    setConfirmTarget(null)
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Crop &amp; Farm Data
            {!isLive && <DemoDataBadge />}
          </h1>
          <p className="sa-page-desc">
            Manage the common lists of crops, units, soil types, and irrigation sources shared across companies.
          </p>
        </div>
        <div className="sa-page-actions">
          <button type="button" className="sa-btn-accent" onClick={openAdd}>
            <Plus size={15} aria-hidden="true" />
            <span>Add New</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="sa-feedback-banner" role="status">
          <span>{message}</span>
          <button type="button" className="sa-feedback-close" onClick={() => setMessage('')} aria-label="Dismiss message">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
      {loading && <div className="sa-notice-inline">Loading {activeTabMeta.label.toLowerCase()} from server...</div>}

      <div className="sa-card">
        <div className="sa-tabs" role="tablist" aria-label="Crop and Farm Data categories">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`sa-tab${tab === t.key ? ' active' : ''}`}
              onClick={() => { setTab(t.key); setSearch('') }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="sa-toolbar">
          <div className="sa-search-wrap">
            <Search size={15} className="sa-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="sa-search"
              placeholder={`Search ${activeTabMeta.label.toLowerCase()} by code, name, or details...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="sa-activity-meta">
            {filteredRows.length} {filteredRows.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Details</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => {
                const isActive = row.status === 'Active'
                return (
                  <tr key={row.id}>
                    <td><strong>{row.code}</strong></td>
                    <td><strong>{row.name}</strong></td>
                    <td>{row.details || '—'}</td>
                    <td>
                      <span className={`sa-status ${isActive ? 'sa-status-success' : 'sa-status-warning'}`}>
                        {row.status}
                      </span>
                    </td>
                    <td>
                      <TableActionMenu
                        ariaLabel={`Actions for ${row.name}`}
                        items={[
                          { label: 'Edit', icon: 'edit', onClick: () => openEdit(row) },
                          isActive
                            ? { label: 'Deactivate', icon: <Power size={14} aria-hidden="true" />, danger: true, onClick: () => setConfirmTarget(row) }
                            : { label: 'Activate', icon: <Power size={14} aria-hidden="true" />, type: 'activate', success: true, onClick: () => setConfirmTarget(row) },
                        ]}
                      />
                    </td>
                  </tr>
                )
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="sa-empty-state">
                      <strong>No {activeTabMeta.label.toLowerCase()} found</strong>
                      {search.trim()
                        ? 'Try a different search term or clear your search.'
                        : `Click "Add New" to add your first ${activeTabMeta.singular.toLowerCase()}.`}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <div className="sa-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setModal(null)}>
          <form className="sa-modal" role="dialog" aria-modal="true" onSubmit={handleSave}>
            <div className="sa-modal-header">
              <h3>{modal.mode === 'add' ? `Add New ${activeTabMeta.singular}` : `Edit ${activeTabMeta.singular}`}</h3>
              <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={() => setModal(null)} aria-label="Close">
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="sa-modal-body">
              {!isLive && (
                <div className="sa-notice-inline">
                  Changes are kept for preview on this screen only and will not update live data.
                </div>
              )}
              <div className="sa-form-grid">
                <div className="sa-field">
                  <label htmlFor="cfd-code">Code</label>
                  <input
                    id="cfd-code"
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                    placeholder="e.g., CRP-05"
                    required
                  />
                </div>
                <div className="sa-field">
                  <label htmlFor="cfd-name">Name</label>
                  <input
                    id="cfd-name"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder={`Enter ${activeTabMeta.singular.toLowerCase()} name`}
                    required
                  />
                </div>
                <div className="sa-field sa-field-full">
                  <label htmlFor="cfd-details">{activeTabMeta.detailLabel}</label>
                  <input
                    id="cfd-details"
                    type="text"
                    value={form.details}
                    onChange={(e) => setForm((p) => ({ ...p, details: e.target.value }))}
                    placeholder={activeTabMeta.detailPlaceholder}
                  />
                </div>
              </div>
            </div>
            <div className="sa-modal-footer">
              <button type="button" className="sa-btn-secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button type="submit" className="sa-btn-accent">
                {modal.mode === 'add' ? 'Add Item' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmTarget && (
        <ConfirmActionModal
          title={confirmTarget.status === 'Active' ? `Deactivate ${activeTabMeta.singular}?` : `Activate ${activeTabMeta.singular}?`}
          message={`Are you sure you want to ${confirmTarget.status === 'Active' ? 'deactivate' : 'activate'} "${confirmTarget.name}"?${isLive ? '' : ' (Sample preview only.)'}`}
          confirmLabel={confirmTarget.status === 'Active' ? 'Deactivate' : 'Activate'}
          tone={confirmTarget.status === 'Active' ? 'danger' : 'success'}
          onConfirm={handleConfirmToggleStatus}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
    </div>
  )
}
