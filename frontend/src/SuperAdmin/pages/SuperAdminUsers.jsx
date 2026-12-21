import React, { useMemo, useState } from 'react'
import { Plus, Power, Search, X } from 'lucide-react'
import TableActionMenu from '../../components/TableActionMenu.jsx'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import AddUserModal from '../components/AddUserModal.jsx'
import UserDetailModal from '../components/UserDetailModal.jsx'
import ConfirmActionModal from '../components/ConfirmActionModal.jsx'
import { USER_ROLES } from '../data/superAdminDemoData.js'
import { useSuperAdminPreview } from '../SuperAdminPreviewContext.jsx'

export default function SuperAdminUsers() {
  const { companies, users, addUser, updateUser, toggleUserStatus } = useSuperAdminPreview()
  const [search, setSearch] = useState('')
  const [companyFilter, setCompanyFilter] = useState('All')
  const [roleFilter, setRoleFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [showAddModal, setShowAddModal] = useState(false)
  const [modal, setModal] = useState(null) // { mode: 'view' | 'edit', user }
  const [confirmTarget, setConfirmTarget] = useState(null) // user
  const [message, setMessage] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      const matchesCompany = companyFilter === 'All' || String(u.companyId) === companyFilter
      const matchesRole = roleFilter === 'All' || u.role === roleFilter
      const matchesStatus = statusFilter === 'All' || u.status === statusFilter
      const matchesQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.companyName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q)
      return matchesCompany && matchesRole && matchesStatus && matchesQuery
    })
  }, [users, search, companyFilter, roleFilter, statusFilter])

  const handleAddUser = (payload) => {
    const created = addUser(payload)
    setShowAddModal(false)
    setMessage(
      `Preview: Added "${created.name}" as ${created.role} (${created.companyName}). No live account was created.`
    )
  }

  const handleSave = (id, updates) => {
    updateUser(id, updates)
    setModal(null)
    setMessage(`Updated user "${updates.name}" (preview only).`)
  }

  const handleConfirmToggle = () => {
    if (!confirmTarget) return
    const nextStatus = confirmTarget.status === 'Active' ? 'Inactive' : 'Active'
    toggleUserStatus(confirmTarget.id)
    setMessage(`"${confirmTarget.name}" is now ${nextStatus} (preview only).`)
    setConfirmTarget(null)
  }

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Users
            <DemoDataBadge />
          </h1>
          <p className="sa-page-desc">
            People who access company AGRIMAN accounts. A Farm Owner is the primary company administrator (separate from Landowner and Farmer).
          </p>
        </div>
        <div className="sa-page-actions">
          <button type="button" className="sa-btn-accent" onClick={() => setShowAddModal(true)}>
            <Plus size={15} aria-hidden="true" />
            <span>Add User</span>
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
              placeholder="Search name, company, email, or mobile..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select className="sa-select" value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)} aria-label="Filter by company">
              <option value="All">All Companies</option>
              {companies.map((c) => (
                <option key={c.id} value={String(c.id)}>{c.name}</option>
              ))}
            </select>
            <select className="sa-select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
              <option value="All">All Roles</option>
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <select className="sa-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>User Name</th>
                <th>Company</th>
                <th>Email</th>
                <th>Mobile Number</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => {
                const isActive = u.status === 'Active'
                return (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.name}</strong>
                      {u.role === 'Farm Owner' && <span className="sa-primary-tag">Primary Admin</span>}
                    </td>
                    <td>{u.companyName}</td>
                    <td>{u.email}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{u.mobile}</td>
                    <td><span className="sa-status sa-status-info">{u.role}</span></td>
                    <td>
                      <span className={`sa-status ${isActive ? 'sa-status-success' : 'sa-status-warning'}`}>
                        {u.status}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{u.lastLogin}</td>
                    <td>
                      <TableActionMenu
                        ariaLabel={`Actions for ${u.name}`}
                        items={[
                          { label: 'View', icon: 'view', onClick: () => setModal({ mode: 'view', user: u }) },
                          { label: 'Edit', icon: 'edit', onClick: () => setModal({ mode: 'edit', user: u }) },
                          isActive
                            ? { label: 'Suspend', icon: <Power size={14} aria-hidden="true" />, danger: true, onClick: () => setConfirmTarget(u) }
                            : { label: 'Activate', icon: <Power size={14} aria-hidden="true" />, type: 'activate', success: true, onClick: () => setConfirmTarget(u) },
                        ]}
                      />
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="sa-empty-state">
                      <strong>No users found</strong>
                      Try a different search word, company, role, or status filter.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAddModal && (
        <AddUserModal
          companies={companies}
          onClose={() => setShowAddModal(false)}
          onConfirm={handleAddUser}
        />
      )}

      {modal && (
        <UserDetailModal
          user={modal.user}
          companies={companies}
          mode={modal.mode}
          onClose={() => setModal(null)}
          onSave={handleSave}
        />
      )}

      {confirmTarget && (
        <ConfirmActionModal
          title={confirmTarget.status === 'Active' ? 'Suspend User?' : 'Activate User?'}
          message={
            confirmTarget.status === 'Active'
              ? `Are you sure you want to suspend "${confirmTarget.name}"? (Preview state only.)`
              : `Are you sure you want to activate "${confirmTarget.name}"? (Preview state only.)`
          }
          confirmLabel={confirmTarget.status === 'Active' ? 'Suspend' : 'Activate'}
          tone={confirmTarget.status === 'Active' ? 'danger' : 'success'}
          onConfirm={handleConfirmToggle}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
    </div>
  )
}
