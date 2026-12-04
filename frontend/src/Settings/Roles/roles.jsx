import TableActionMenu from '../../TableActionMenu';
import { useEffect, useMemo, useRef, useState } from 'react'
import './roles.css'
import api, { BUSINESS_API_BASE_URL } from '../../services/api'

const storageKey = 'agriman-settings-roles'
const defaults = [
  { id: 1, name: 'Administrator', description: 'Full access to system settings and records.', users: '1', permissions: 'All modules', status: 'Active' },
  { id: 2, name: 'Farm Manager', description: 'Manage farm operations and financial records.', users: '3', permissions: 'Dashboard, Masters, Agriculture, Finance, Inventory, Sales, Reports', status: 'Active' },
  { id: 3, name: 'Accountant', description: 'Manage transactions and financial reports.', users: '2', permissions: 'Dashboard, Finance, Sales, Reports', status: 'Active' },
  { id: 4, name: 'Field Supervisor', description: 'Manage assigned farms and crop activities.', users: '3', permissions: 'Dashboard, Agriculture, Inventory', status: 'Active' },
]

function loadRoles() {
  try { const saved = JSON.parse(localStorage.getItem(storageKey)); return Array.isArray(saved) ? saved : defaults } catch { return defaults }
}

function displayPermissions(role) {
  const permissions = typeof role.permissions === 'string' ? role.permissions.trim() : ''
  if (String(role.name || '').trim().toLowerCase() === 'administrator' || /^(all modules|all permissions|\*)$/i.test(permissions)) return 'All permissions'
  return permissions || 'No permissions set'
}

function RoleModal({ values, editing, saving = false, onClose, onSave }) {
  return <div className="dialog-backdrop user-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}><form className="user-modal" onSubmit={(event) => { event.preventDefault(); if (!saving) onSave(Object.fromEntries(new FormData(event.currentTarget).entries())) }}>
    <header className="modal-header"><div><span>SETTINGS / ROLES</span><h2>{editing ? 'Edit role' : 'Add role'}</h2><p>Set the role details and module permissions.</p></div><button type="button" className="modal-close" aria-label="Close dialog" onClick={onClose} disabled={saving}>×</button></header>
    <div className="modal-body"><div className="form-section"><div className="form-grid">
      <label>Role Name<input name="name" defaultValue={values.name || ''} required /></label>
      <label>Status<select name="status" defaultValue={values.status || 'Active'}><option>Active</option><option>Inactive</option></select></label>
      <label className="field-wide">Description<input name="description" defaultValue={values.description || ''} /></label>
      <label className="field-wide">Permissions<input name="permissions" defaultValue={values.permissions || ''} placeholder="Example: Dashboard, Finance, Reports" /></label>
    </div></div></div>
    <footer className="modal-footer"><span>Role permissions can be updated at any time.</span><div><button type="button" onClick={onClose} disabled={saving}>Cancel</button><button className="save-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save role'}</button></div></footer>
  </form></div>
}

export default function Roles() {
  const [roles, setRoles] = useState(loadRoles)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState(null)
  const [toast, setToast] = useState('')

  const formatRoleRows = (data) => data.map(r => ({
    id: r.id,
    name: r.name,
    description: r.description || '',
    users: String(r.userCount ?? r.users ?? 0),
    permissions: Array.isArray(r.permissions) && r.permissions.length > 0 ? r.permissions.join(', ') : (typeof r.permissions === 'string' ? r.permissions : ''),
    status: r.isActive === false || r.status === 'Inactive' ? 'Inactive' : 'Active'
  }))

  const fetchRoles = async () => {
    try {
      const res = await api.request({ baseURL: BUSINESS_API_BASE_URL, url: '/api/v1/roles', method: 'GET' })
      const data = res.data?.data || res.data
      if (Array.isArray(data)) {
        const formatted = formatRoleRows(data)
        setRoles(formatted)
        localStorage.setItem(storageKey, JSON.stringify(formatted))
      }
    } catch {
      // Keep cached state if offline
    }
  }

  useEffect(() => {
    let active = true
    api.request({ baseURL: BUSINESS_API_BASE_URL, url: '/api/v1/roles', method: 'GET' })
      .then((res) => {
        if (!active) return
        const data = res.data?.data || res.data
        if (Array.isArray(data)) {
          const formatted = formatRoleRows(data)
          setRoles(formatted)
          localStorage.setItem(storageKey, JSON.stringify(formatted))
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => { if (!toast) return undefined; const timer = setTimeout(() => setToast(''), 2800); return () => clearTimeout(timer) }, [toast])
  const filtered = useMemo(() => roles.filter((role) => `${role.name} ${role.description} ${role.permissions} ${displayPermissions(role)}`.toLowerCase().includes(query.toLowerCase()) && (status === 'All statuses' || role.status === status)), [roles, query, status])
  const pageSize = 5
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const activeCount = roles.filter((role) => role.status === 'Active').length

  async function saveRole(values) {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    const permissions = String(values.permissions || '')
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
    const payload = {
      name: values.name?.trim(),
      description: values.description?.trim() || '',
      isActive: values.status === 'Active',
      permissions
    }

    try {
      if (modal.index !== null) {
        const existing = roles[modal.index]
        if (!existing?.id) {
          setToast('Unable to update role: missing role ID.')
          return
        }
        await api.request({ baseURL: BUSINESS_API_BASE_URL, url: `/api/v1/roles/${existing.id}`, method: 'PUT', data: payload })
      } else {
        await api.request({ baseURL: BUSINESS_API_BASE_URL, url: '/api/v1/roles', method: 'POST', data: payload })
      }
      setToast(`Role ${modal.index === null ? 'added' : 'updated'}.`)
      await fetchRoles()
      setModal(null)
    } catch (err) {
      if (err?.response) {
        setToast(err.friendlyMessage || err.response?.data?.message || 'Unable to save role.')
        return
      }
      setRoles((current) => modal.index === null ? [values, ...current] : current.map((role, index) => index === modal.index ? values : role))
      setToast(`Role ${modal.index === null ? 'added' : 'updated'} (locally).`)
      setModal(null)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function confirmDeleteRole() {
    if (confirmDeleteIndex === null) return
    const index = confirmDeleteIndex
    setConfirmDeleteIndex(null)
    const role = roles[index]
    try {
      if (role?.id) {
        await api.request({ baseURL: BUSINESS_API_BASE_URL, url: `/api/v1/roles/${role.id}`, method: 'DELETE' })
      }
      await fetchRoles()
      setToast('Role deleted.')
    } catch (err) {
      if (err?.response) {
        setToast(err.friendlyMessage || err.response?.data?.message || 'Unable to delete role.')
        return
      }
      setRoles((current) => current.filter((_, rowIndex) => rowIndex !== index))
      setToast('Role deleted.')
    }
  }

  return <div className="users-page roles-page">
    <div className="users-title-row"><div><div className="users-eyebrow">SETTINGS <span>/</span> ROLES</div><h1>Roles</h1><p>Manage role definitions and access permissions.</p></div><button className="users-add" type="button" onClick={() => setModal({ index: null, values: {} })}><span>＋</span> Add Role</button></div>
    <div className="users-stats"><article><span className="stat-symbol">♙</span><div><small>TOTAL ROLES</small><strong>{roles.length}</strong><span className="stat-hint">Across this organization</span></div></article><article><span className="stat-symbol active-symbol">✓</span><div><small>ACTIVE ROLES</small><strong>{activeCount}</strong><span className="stat-hint">Available for assignment</span></div></article><article><span className="stat-symbol inactive-symbol">♧</span><div><small>INACTIVE ROLES</small><strong>{roles.length - activeCount}</strong><span className="stat-hint">Currently unavailable</span></div></article></div>
    <section className="users-panel"><div className="users-toolbar"><div className="user-search"><span>⌕</span><input aria-label="Search roles" placeholder="Search role, description or permission..." value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></div><select aria-label="Filter roles by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option>All statuses</option><option>Active</option><option>Inactive</option></select><button className="reset-button" type="button" onClick={() => { setQuery(''); setStatus('All statuses'); setPage(1) }}>↻ <span>Reset Filters</span></button></div>
      <div className="users-table-wrap"><table className="users-table roles-table"><thead><tr><th>ROLE</th><th>DESCRIPTION</th><th>USERS</th><th>PERMISSIONS</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{pageRows.map((role) => { const index = roles.indexOf(role); return <tr key={`${role.name}-${index}`}><td><strong className="role-name">{role.name}</strong></td><td>{role.description}</td><td>{role.users || '0'}</td><td><span className="permission-summary" title={role.permissions || 'No permissions set'}>{displayPermissions(role)}</span></td><td><span className={`status-badge ${role.status === 'Active' ? 'active' : 'inactive'}`}>{role.status}</span></td><td><div className="user-actions"><TableActionMenu items={[{ label: 'Edit Role', icon: 'edit', onClick: () => setModal({ index, values: { ...role } }) }, { label: 'Delete Role', icon: 'delete', danger: true, onClick: () => setConfirmDeleteIndex(index) }]} /></div></td></tr> })}{pageRows.length === 0 && <tr><td colSpan="6"><div className="users-empty"><span>⌕</span><strong>No roles found</strong><p>Add a role or change your search.</p><button type="button" onClick={() => { setQuery(''); setStatus('All statuses') }}>Clear filters</button></div></td></tr>}</tbody></table></div>
      <div className="users-table-footer"><span>Showing <strong>{filtered.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filtered.length)}</strong> of <strong>{filtered.length}</strong> roles</span><div className="pagination"><button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>‹</button>{Array.from({ length: pageCount }, (_, index) => <button type="button" className={currentPage === index + 1 ? 'current' : ''} key={index} onClick={() => setPage(index + 1)}>{index + 1}</button>)}<button type="button" aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>›</button></div></div>
    </section>
    <div className="users-disclaimer">Role management <span>•</span> Synchronized with user administration API.</div>
    {modal && <RoleModal values={modal.values} editing={modal.index !== null} saving={saving} onClose={() => !saving && setModal(null)} onSave={saveRole} />}
    {confirmDeleteIndex !== null && <div className="dialog-backdrop user-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setConfirmDeleteIndex(null)}><section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-role-title"><span className="delete-symbol">!</span><h2 id="delete-role-title">Delete role?</h2><p>Are you sure you want to delete <strong>{roles[confirmDeleteIndex]?.name}</strong>? This action cannot be undone.</p><div className="dialog-actions"><button type="button" onClick={() => setConfirmDeleteIndex(null)}>Cancel</button><button type="button" className="delete-button" onClick={confirmDeleteRole}>Delete Role</button></div></section></div>}
    {toast && <div className="user-toast" role="status"><span>✓</span>{toast}<button type="button" aria-label="Dismiss notification" onClick={() => setToast('')}>×</button></div>}
  </div>
}
