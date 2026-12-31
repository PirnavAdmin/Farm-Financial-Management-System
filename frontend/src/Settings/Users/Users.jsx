import TableActionMenu from '../../TableActionMenu';
import { useCallback, useEffect, useRef, useState } from 'react'
import './Users.css'
import api, { BUSINESS_API_BASE_URL } from '../../services/api'
import { useLocalization } from '../../LocalizationContext.jsx'

const defaultRoles = ['Administrator', 'Manager', 'Accountant', 'Viewer', 'Field Staff']
const modules = ['Dashboard', 'Farmers', 'Crops', 'Income', 'Expenditure', 'Purchase', 'Sales', 'Inventory', 'Reports', 'Settings', 'Audit Log']
async function requestUsersApi(path, { method = 'GET', body } = {}) {
  const suffix = path.startsWith('?') ? path : path ? `/${path.replace(/^users\/?/, '')}` : ''
  const response = await api.request({ baseURL: BUSINESS_API_BASE_URL, url: `/api/v1/users${suffix}`, method, data: body })
  const result = response.data
  if (result?.success === false) throw new Error(result.message || 'The users request failed.')
  if (result?.data !== undefined) {
    if (Array.isArray(result.data)) return { ...result, items: result.data }
    if (result.data && typeof result.data === 'object') return { ...result, ...result.data }
    return result.data
  }
  return result
}

function usersError(error, fallback) {
  const data = error.response?.data
  const errors = data?.errors || data?.data?.errors || data?.validationErrors
  if (errors && typeof errors === 'object') {
    const details = Object.entries(errors).flatMap(([field, messages]) => (Array.isArray(messages) ? messages : [messages]).map((message) => `${field}: ${message}`)).join(' ')
    if (details) return details
  }
  return data?.detail || data?.message || data?.title || error.friendlyMessage || error.message || fallback
}

const lookupRows = (value) => Array.isArray(value) ? value : value?.items || value?.data || value?.roles || value?.permissions || []

function mapUser(user) {
  return {
    ...user,
    id: user.id,
    code: user.userCode || String(user.id),
    name: user.name || user.fullName || '',
    mobile: user.mobileNumber || user.phoneNumber || '',
    role: user.primaryRole || user.roles?.[0] || user.role || 'User',
    status: user.status || (user.isActive ? 'Active' : 'Inactive'),
    lastLogin: user.lastLoginFormatted || (user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Never'),
    permissions: Array.isArray(user.directPermissions)
      ? user.directPermissions
      : (Array.isArray(user.permissions) ? user.permissions : []),
    rolePermissions: Array.isArray(user.rolePermissions) ? user.rolePermissions : [],
  }
}

export default function Users() {
  const { t } = useLocalization()
  const [users, setUsers] = useState([])
  const [stats, setStats] = useState({ totalUsers: 0, activeUsers: 0, inactiveUsers: 0 })
  const [availableRoles, setAvailableRoles] = useState(defaultRoles)
  const [rolePermissionsMap, setRolePermissionsMap] = useState({})
  const [availablePermissions, setAvailablePermissions] = useState(modules)
  const [query, setQuery] = useState(''), [debouncedQuery, setDebouncedQuery] = useState(''), [roleFilter, setRoleFilter] = useState('All roles'), [statusFilter, setStatusFilter] = useState('All statuses')
  const [page, setPage] = useState(1), [totalPages, setTotalPages] = useState(1), [totalCount, setTotalCount] = useState(0)
  const [modal, setModal] = useState(null), [confirm, setConfirm] = useState(null), [toast, setToast] = useState({ msg: '', type: 'success' }), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false)
  const loadSeqRef = useRef(0)
  const savingRef = useRef(false)
  const pageSize = 5

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300)
    return () => clearTimeout(t)
  }, [query])

  const loadUsers = useCallback(async () => {
    const reqId = ++loadSeqRef.current
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
      if (debouncedQuery.trim()) params.set('search', debouncedQuery.trim())
      if (roleFilter !== 'All roles') params.set('role', roleFilter)
      if (statusFilter !== 'All statuses') params.set('status', statusFilter)
      const [list, counts] = await Promise.all([
        requestUsersApi(`?${params}`),
        api.get('/api/v1/users/stats', { baseURL: BUSINESS_API_BASE_URL }).then((response) => response.data?.data ?? response.data),
      ])
      if (reqId !== loadSeqRef.current) return
      const rows = Array.isArray(list) ? list : list?.items || list?.users || list?.results || list?.records || []
      setUsers(rows.map(mapUser))
      setTotalCount(list?.totalCount ?? list?.total ?? rows.length)
      setTotalPages(Math.max(1, list?.totalPages || Math.ceil((list?.totalCount ?? list?.total ?? rows.length) / pageSize) || 1))
      setStats(counts || { totalUsers: 0, activeUsers: 0, inactiveUsers: 0 })
    } catch (error) {
      if (reqId !== loadSeqRef.current) return
      setToast({ msg: usersError(error, 'Unable to load users.'), type: 'error' })
    } finally {
      if (reqId === loadSeqRef.current) setLoading(false)
    }
  }, [page, debouncedQuery, roleFilter, statusFilter])

  useEffect(() => {
    let active = true
    const reqId = ++loadSeqRef.current
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    if (debouncedQuery.trim()) params.set('search', debouncedQuery.trim())
    if (roleFilter !== 'All roles') params.set('role', roleFilter)
    if (statusFilter !== 'All statuses') params.set('status', statusFilter)
    Promise.all([
      requestUsersApi(`?${params}`),
      api.get('/api/v1/users/stats', { baseURL: BUSINESS_API_BASE_URL }).then((response) => response.data?.data ?? response.data),
    ])
      .then(([list, counts]) => {
        if (!active || reqId !== loadSeqRef.current) return
        const rows = Array.isArray(list) ? list : list?.items || list?.users || list?.results || list?.records || []
        setUsers(rows.map(mapUser))
        setTotalCount(list?.totalCount ?? list?.total ?? rows.length)
        setTotalPages(Math.max(1, list?.totalPages || Math.ceil((list?.totalCount ?? list?.total ?? rows.length) / pageSize) || 1))
        setStats(counts || { totalUsers: 0, activeUsers: 0, inactiveUsers: 0 })
      })
      .catch((error) => {
        if (!active || reqId !== loadSeqRef.current) return
        setToast({ msg: usersError(error, 'Unable to load users.'), type: 'error' })
      })
      .finally(() => {
        if (active && reqId === loadSeqRef.current) setLoading(false)
      })
    return () => { active = false }
  }, [page, debouncedQuery, roleFilter, statusFilter])
  useEffect(() => {
    Promise.allSettled([api.get('/api/v1/roles', { baseURL: BUSINESS_API_BASE_URL }), api.get('/api/v1/permissions', { baseURL: BUSINESS_API_BASE_URL })]).then(([rolesResponse, permissionsResponse]) => {
      const roles = rolesResponse.status === 'fulfilled' ? lookupRows(rolesResponse.value.data?.data ?? rolesResponse.value.data) : []
      const permissions = permissionsResponse.status === 'fulfilled' ? lookupRows(permissionsResponse.value.data?.data ?? permissionsResponse.value.data) : []
      if (roles.length) {
        const nextMap = {}
        const liveRoleNames = []
        roles.forEach((role) => {
          const name = typeof role === 'string' ? role : role.name || role.roleName
          if (!name) return
          liveRoleNames.push(name)
          if (typeof role === 'object' && Array.isArray(role.permissions)) {
            nextMap[name] = role.permissions
          }
        })
        if (liveRoleNames.length) setAvailableRoles([...new Set(liveRoleNames)])
        setRolePermissionsMap(nextMap)
      }
      if (permissions.length) setAvailablePermissions(permissions.map((permission) => typeof permission === 'string' ? permission : permission.name || permission.permissionName).filter(Boolean))
    })
  }, [])
  useEffect(() => { if (toast.msg) { const timer = setTimeout(() => setToast({ msg: '', type: 'success' }), 3200); return () => clearTimeout(timer) } }, [toast])

  const filtered = users
  async function editUser(user) {
    try {
      const result = await requestUsersApi(String(user.id))
      const detail = result?.user || result?.item || result
      setModal({ user: mapUser(detail) })
    } catch (error) { setToast({ msg: usersError(error, 'Unable to load user details.'), type: 'error' }) }
  }
  async function saveUser(form) {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        mobileNumber: form.mobile.trim(),
        roles: [form.role],
        isActive: form.status === 'Active',
        permissions: form.permissions || [],
      }
      if (!modal.user) payload.password = form.password
      await requestUsersApi(modal.user ? String(modal.user.id) : '', { method: modal.user ? 'PUT' : 'POST', body: payload })
      const isEditing = Boolean(modal.user)
      setModal(null)
      setToast({ msg: isEditing ? 'User updated successfully.' : 'User added successfully.', type: 'success' })
      await loadUsers()
    } catch (error) {
      setToast({ msg: usersError(error, 'Unable to save user.'), type: 'error' })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function deleteUser() {
    try {
      await requestUsersApi(String(confirm.id), { method: 'DELETE' })
      setToast({ msg: `${confirm.name} was deleted.`, type: 'success' })
      setConfirm(null)
      await loadUsers()
    } catch (error) { setToast({ msg: error.message || 'Unable to delete user.', type: 'error' }); setConfirm(null) }
  }

  async function toggleStatus(user) {
    const isActive = user.status !== 'Active'
    try {
      await requestUsersApi(`${user.id}/status`, { method: 'PATCH', body: { isActive } })
      setToast({ msg: `${user.name}'s status updated.`, type: 'success' })
      await loadUsers()
    } catch (error) { setToast({ msg: usersError(error, 'Unable to update user status.'), type: 'error' }) }
  }

  return <div className="users-page">
    <div className="users-title-row"><div><div className="users-eyebrow">{t('SETTINGS')} <span>/</span> {t('USERS')}</div><h1>{t('Users')}</h1><p>{t('Manage system users and their access permissions.')}</p></div><button className="users-add" onClick={() => setModal({ user: null })}><span>＋</span> {t('Add User')}</button></div>
    <div className="users-stats"><article><span className="stat-symbol">♙</span><div><small>{t('TOTAL USERS')}</small><strong>{stats.totalUsers}</strong><span className="stat-hint">{t('Across your organization')}</span></div><b className="stat-arrow">↗</b></article><article><span className="stat-symbol active-symbol">✓</span><div><small>{t('ACTIVE USERS')}</small><strong>{stats.activeUsers}</strong><span className="stat-hint">{t('Currently have access')}</span></div><b className="stat-arrow green-arrow">●</b></article><article><span className="stat-symbol inactive-symbol">◷</span><div><small>{t('INACTIVE USERS')}</small><strong>{stats.inactiveUsers}</strong><span className="stat-hint">{t('Access currently paused')}</span></div><b className="stat-arrow gray-arrow">●</b></article></div>
    <section className="users-panel">
      <div className="users-toolbar">
        <div className="user-search">
          <span>⌕</span>
          <input aria-label={t('Search users')} placeholder={t('Search by name, email, mobile or role...')} value={query} onChange={(e) => { setPage(1); setQuery(e.target.value) }} />
        </div>
        <details className="user-filter-group">
          <summary>{t('Filters')}</summary>
          <div className="user-filter-panel">
            <label>{t('Role')}
              <select aria-label={t('Filter by role')} value={roleFilter} onChange={(e) => { setPage(1); setRoleFilter(e.target.value) }}>
                <option value="All roles">{t('All roles')}</option>
                {availableRoles.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
            </label>
            <label>{t('Status')}
              <select aria-label={t('Filter by status')} value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value) }}>
                <option value="All statuses">{t('All statuses')}</option>
                <option value="Active">{t('Active')}</option>
                <option value="Inactive">{t('Inactive')}</option>
              </select>
            </label>
            <button type="button" className="reset-button" onClick={() => { setQuery(''); setRoleFilter('All roles'); setStatusFilter('All statuses'); setPage(1) }}>
              ↻ <span>{t('Reset Filters')}</span>
            </button>
          </div>
        </details>
      </div>
      <div className="users-table-wrap">
        <table className="users-table">
          <thead><tr><th>{t('ID')}</th><th>{t('NAME')}</th><th>{t('EMAIL')}</th><th>{t('MOBILE')}</th><th>{t('ROLE')}</th><th>{t('STATUS')}</th><th>{t('LAST LOGIN')}</th><th>{t('ACTIONS')}</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan="8"><div className="users-empty"><strong>{t('Loading users…')}</strong></div></td></tr> : filtered.map((user) => <tr key={user.id}><td className="user-id">{user.code}</td><td><div className="user-person"><strong>{user.name}</strong></div></td><td className="user-email">{user.email}</td><td className="user-mobile">{user.mobile}</td><td><span className={`role-badge role-${user.role.toLowerCase().replace(' ', '-')}`}>{user.role}</span></td><td><button className={`status-badge ${user.status.toLowerCase()}`} onClick={() => toggleStatus(user)} title={t('Click to change status')}><i />{t(user.status)}</button></td><td className="login-date">{user.lastLogin === 'Never' ? t('Never') : user.lastLogin}</td><td><div className="user-actions"><TableActionMenu items={[{ label: t('Edit User'), icon: 'edit', onClick: () => editUser(user) }, { label: t('Delete User'), icon: 'delete', danger: true, onClick: () => setConfirm(user) }]} /></div></td></tr>)}
            {!loading && filtered.length === 0 && <tr><td colSpan="8"><div className="users-empty"><span>⌕</span><strong>{t('No users found')}</strong><p>{t('Try changing your search or filters.')}</p><button onClick={() => { setQuery(''); setRoleFilter('All roles'); setStatusFilter('All statuses'); setPage(1) }}>{t('Clear filters')}</button></div></td></tr>}
          </tbody>
        </table>
      </div>
      <div className="users-table-footer"><span>{t('Showing')} <strong>{totalCount ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, totalCount)}</strong> {t('of')} <strong>{totalCount}</strong> {t('users')}</span><div className="pagination"><button aria-label={t('Previous page')} disabled={page === 1} onClick={() => setPage(page - 1)}>‹</button>{Array.from({ length: totalPages }, (_, i) => <button className={page === i + 1 ? 'current' : ''} key={i} onClick={() => setPage(i + 1)}>{i + 1}</button>)}<button aria-label={t('Next page')} disabled={page === totalPages} onClick={() => setPage(page + 1)}>›</button></div></div>
    </section>
    <div className="users-disclaimer">{t('User management')} <span>•</span> {t('Synchronized with user administration API.')}</div>
    {modal && <UserModal key={modal.user?.id || 'new'} user={modal.user} roles={availableRoles} rolePermissionsMap={rolePermissionsMap} permissions={availablePermissions} saving={saving} onClose={() => !saving && setModal(null)} onSave={saveUser} />}
    {confirm && <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setConfirm(null)}><section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-title"><span className="delete-symbol">!</span><h2 id="delete-title">{t('Delete user?')}</h2><p>{t('Are you sure you want to delete')} <strong>{confirm.name}</strong>? {t('This action cannot be undone.')}</p><div className="dialog-actions"><button onClick={() => setConfirm(null)}>{t('Cancel')}</button><button className="delete-button" onClick={deleteUser}>{t('Delete User')}</button></div></section></div>}
    {toast.msg && <div className={`user-toast ${toast.type === 'error' ? 'user-toast-error' : ''}`} role="status"><span>{toast.type === 'error' ? '!' : '✓'}</span>{toast.msg}<button aria-label={t('Dismiss notification')} onClick={() => setToast({ msg: '', type: 'success' })}>×</button></div>}
  </div>
}

function UserModal({ user, roles, rolePermissionsMap = {}, permissions = modules, saving = false, onClose, onSave }) {
  const { t } = useLocalization()
  const [form, setForm] = useState(() => user ? { ...user, permissions: [...user.permissions] } : { name: '', email: '', mobile: '', role: roles[0] || 'Field Staff', status: 'Active', permissions: [] })
  const [errors, setErrors] = useState({})
  const inheritedPermissions = rolePermissionsMap[form.role] ?? (user && form.role === user.role ? (user.rolePermissions || []) : [])
  useEffect(() => {
    const pageScroller = document.querySelector('.page-content')
    const previousBodyOverflow = document.body.style.overflow
    const previousPageOverflow = pageScroller?.style.overflowY ?? ''
    document.body.style.overflow = 'hidden'
    if (pageScroller) pageScroller.style.overflowY = 'hidden'
    return () => {
      document.body.style.overflow = previousBodyOverflow
      if (pageScroller) pageScroller.style.overflowY = previousPageOverflow
    }
  }, [])
  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  function submit(e) {
    e.preventDefault()
    if (saving) return
    const next = {}
    if (!form.name.trim()) next.name = t('Full name is required.')
    if (!/^\S+@\S+\.\S+$/.test(form.email)) next.email = t('Enter a valid email address.')
    if (!/^\+?[\d\s()-]{7,18}$/.test(form.mobile.trim())) next.mobile = t('Enter a valid mobile number.')
    if (!user && (form.password || '').length < 8) next.password = t('Password must be at least 8 characters.')
    setErrors(next)
    if (!Object.keys(next).length) onSave(form)
  }
  return <div className="dialog-backdrop user-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}><form className="user-modal" onSubmit={submit} noValidate><header className="modal-header"><div><span>{t('USER MANAGEMENT')}</span><h2>{user ? t('Edit user') : t('Add new user')}</h2><p>{user ? t('Update user details and access.') : t('Create a user and configure their access.')}</p></div><button type="button" className="modal-close" aria-label={t('Close dialog')} onClick={onClose} disabled={saving}>×</button></header>
    <div className="modal-body"><div className="form-section"><h3>{t('Personal information')}</h3><div className="form-grid"><label className="field-wide"><span className="field-label">{t('Full name')} <em>*</em></span><input autoFocus value={form.name} onChange={(e) => change('name', e.target.value)} placeholder={t('Enter full name')} />{errors.name && <small className="field-error">{errors.name}</small>}</label><label><span className="field-label">{t('Email address')} <em>*</em></span><input type="email" value={form.email} onChange={(e) => change('email', e.target.value)} placeholder="name@company.com" />{errors.email && <small className="field-error">{errors.email}</small>}</label><label><span className="field-label">{t('Mobile number')} <em>*</em></span><input value={form.mobile} onChange={(e) => change('mobile', e.target.value)} placeholder="+91 00000 00000" />{errors.mobile && <small className="field-error">{errors.mobile}</small>}</label>{!user && <label className="field-wide"><span className="field-label">{t('Password')} <em>*</em></span><input type="password" autoComplete="new-password" value={form.password || ''} onChange={(e) => change('password', e.target.value)} placeholder={t('At least 8 characters')} />{errors.password && <small className="field-error">{errors.password}</small>}</label>}<label>{t('Role')}<select value={form.role} onChange={(e) => change('role', e.target.value)}>{roles.map((role) => <option key={role} value={role}>{role}</option>)}</select></label><label>{t('Status')}<select value={form.status} onChange={(e) => change('status', e.target.value)}><option value="Active">{t('Active')}</option><option value="Inactive">{t('Inactive')}</option></select></label></div></div>
    <div className="form-section permissions-section"><div className="permission-heading"><div><h3>{t('Direct access permissions')}</h3><p>{t('Extra direct overrides beyond what the')} {form.role} {t('role grants.')}</p></div><button type="button" onClick={() => change('permissions', form.permissions.length === permissions.length ? [] : [...permissions])}>{form.permissions.length === permissions.length ? t('Clear all') : t('Select all')}</button></div>{inheritedPermissions.length > 0 && <div className="inherited-perms-note"><strong>{t('Inherited from')} {form.role}:</strong> {inheritedPermissions.join(', ')}</div>}<div className="permission-grid">{permissions.map((module) => <label key={module}><input type="checkbox" checked={form.permissions.includes(module)} onChange={(e) => change('permissions', e.target.checked ? [...form.permissions, module] : form.permissions.filter((m) => m !== module))} />{module}</label>)}</div></div></div>
    <footer className="modal-footer"><span><em>*</em> {t('Required fields')}</span><div><button type="button" onClick={onClose} disabled={saving}>{t('Cancel')}</button><button className="save-button" type="submit" disabled={saving}>{saving ? t('Saving…') : (user ? t('Save Changes') : t('Save User'))}</button></div></footer></form></div>
}
