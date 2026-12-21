import React, { useMemo, useState } from 'react'
import { Plus, Power, Search, X } from 'lucide-react'
import TableActionMenu from '../../components/TableActionMenu.jsx'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import AddCompanyWizard from '../components/AddCompanyWizard.jsx'
import CompanyDetailModal from '../components/CompanyDetailModal.jsx'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import { useSuperAdminPreview } from '../SuperAdminPreviewContext.jsx'

export default function Companies() {
  const { companies, users, addCompanyWithOwner, updateCompany, setCompanyStatus } = useSuperAdminPreview()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [typeFilter, setTypeFilter] = useState('All')
  const [showWizard, setShowWizard] = useState(false)
  const [modal, setModal] = useState(null) // { mode: 'view' | 'edit', company }
  const [confirmTarget, setConfirmTarget] = useState(null) // company
  const [message, setMessage] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return companies.filter((c) => {
      const matchesStatus = statusFilter === 'All' || c.status === statusFilter
      const matchesType = typeFilter === 'All' || c.type === typeFilter
      const matchesQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.ownerName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      return matchesStatus && matchesType && matchesQuery
    })
  }, [companies, search, statusFilter, typeFilter])

  const handleConfirmAdd = (payload) => {
    const created = addCompanyWithOwner(payload)
    setShowWizard(false)
    if (payload.registrationType === 'individual') {
      setMessage(`Preview: Added Individual Farm Owner "${created.ownerName}" (${created.code}) to the sample list. No live account was created.`)
    } else {
      setMessage(`Preview: Added Company "${created.name}" (${created.code}) with primary Farm Owner "${created.ownerName}" to the sample list. No live account was created.`)
    }
  }

  const handleSaveEdit = (id, updates) => {
    updateCompany(id, updates)
    setModal(null)
    setMessage(`Updated "${updates.name}" (preview only).`)
  }

  const handleConfirmStatusChange = () => {
    if (!confirmTarget) return
    const nextStatus = confirmTarget.status === 'Active' ? 'Suspended' : 'Active'
    setCompanyStatus(confirmTarget.id, nextStatus)
    setMessage(`"${confirmTarget.name}" is now ${nextStatus} (preview only).`)
    setConfirmTarget(null)
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Companies
            <DemoDataBadge />
          </h1>
          <p className="sa-page-desc">
            Organizations registered on AGRIMAN and their primary Farm Owner administrators.
          </p>
        </div>
        <div className="sa-page-actions">
          <button type="button" className="sa-btn-accent" onClick={() => setShowWizard(true)}>
            <Plus size={15} aria-hidden="true" />
            <span>Add Company</span>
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

      <div className="sa-card">
        <div className="sa-toolbar">
          <div className="sa-search-wrap">
            <Search size={15} className="sa-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="sa-search"
              placeholder="Search company, ID, Farm Owner, email, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select className="sa-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by company type">
              <option value="All">All Types</option>
              <option value="Organization">Organization</option>
              <option value="Individual">Individual</option>
            </select>
            <select className="sa-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Pending Approval">Pending Approval</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Company ID</th>
                <th>Company Name</th>
                <th>Farm Owner</th>
                <th>Email</th>
                <th>Contact Number</th>
                <th>Address</th>
                <th>Registration Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const isActive = c.status === 'Active'
                const statusClass =
                  isActive
                    ? 'sa-status-success'
                    : c.status === 'Pending Approval'
                    ? 'sa-status-warning'
                    : 'sa-status-danger'
                return (
                  <tr key={c.id}>
                    <td><strong>{c.code}</strong></td>
                    <td>
                      <strong>{c.name}</strong>
                      <div className="sa-activity-meta">{c.type}</div>
                    </td>
                    <td>{c.ownerName}</td>
                    <td>{c.email}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{c.phone}</td>
                    <td style={{ minWidth: 190 }}>{c.address}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{c.registrationDate}</td>
                    <td><span className={`sa-status ${statusClass}`}>{c.status}</span></td>
                    <td>
                      <TableActionMenu
                        ariaLabel={`Actions for ${c.name}`}
                        items={[
                          { label: 'View', icon: 'view', onClick: () => setModal({ mode: 'view', company: c }) },
                          { label: 'Edit', icon: 'edit', onClick: () => setModal({ mode: 'edit', company: c }) },
                          isActive
                            ? { label: 'Suspend', icon: <Power size={14} aria-hidden="true" />, danger: true, onClick: () => setConfirmTarget(c) }
                            : { label: 'Activate', icon: <Power size={14} aria-hidden="true" />, type: 'activate', success: true, onClick: () => setConfirmTarget(c) },
                        ]}
                      />
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9}>
                    <div className="sa-empty-state">
                      <strong>No companies found</strong>
                      Try a different search word or filter, or click &ldquo;Add Company&rdquo;.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showWizard && (
        <AddCompanyWizard onClose={() => setShowWizard(false)} onConfirm={handleConfirmAdd} />
      )}

      {modal && (
        <CompanyDetailModal
          company={modal.company}
          mode={modal.mode}
          userCount={users.filter((u) => u.companyId === modal.company.id).length}
          onClose={() => setModal(null)}
          onSave={handleSaveEdit}
        />
      )}

      {confirmTarget && (
        <ConfirmActionModal
          title={confirmTarget.status === 'Active' ? 'Suspend Company?' : 'Activate Company?'}
          message={
            confirmTarget.status === 'Active'
              ? `Are you sure you want to suspend "${confirmTarget.name}"? (Preview state only.)`
              : `Are you sure you want to activate "${confirmTarget.name}"? (Preview state only.)`
          }
          confirmLabel={confirmTarget.status === 'Active' ? 'Suspend' : 'Activate'}
          tone={confirmTarget.status === 'Active' ? 'danger' : 'success'}
          onConfirm={handleConfirmStatusChange}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
    </div>
  )
}
