import axios from 'axios'

const isDev = Boolean(import.meta.env?.DEV)
const rawBaseUrl = isDev ? '' : (import.meta.env?.VITE_API_BASE_URL || 'https://lubricate-movable-dawdler.ngrok-free.dev')
const BASE_URL = rawBaseUrl.replace(/\/+$/, '')

const saApi = axios.create({
  baseURL: BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
})

saApi.interceptors.request.use((config) => {
  try {
    const token = typeof window !== 'undefined' ? window.sessionStorage?.getItem('agriman_sa_access_token') : null
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  } catch {
    // ignore storage errors
  }
  return config
})

saApi.interceptors.response.use(
  (response) => response,
  (error) => {
    const data = error?.response?.data
    let friendly = 'Unable to complete the request.'
    if (data?.errors && typeof data.errors === 'object') {
      friendly = Object.values(data.errors).flat().join(' ') || data.title || friendly
    } else if (typeof data === 'string' && data.trim()) {
      friendly = data
    } else if (data?.message) {
      friendly = data.message
    } else if (data?.title) {
      friendly = data.title
    } else if (error?.response?.status === 401) {
      friendly = 'Your Super Admin session has expired. Please sign in again.'
    } else if (error?.response?.status === 403) {
      friendly = 'Access denied. Super Admin privileges are required.'
    } else if (error?.message) {
      friendly = error.message
    }
    error.friendlyMessage = friendly
    return Promise.reject(error)
  }
)

export function hasSuperAdminToken() {
  try {
    return Boolean(typeof window !== 'undefined' && window.sessionStorage?.getItem('agriman_sa_access_token'))
  } catch {
    return false
  }
}

export const superAdminService = {
  // Dashboard
  getDashboard: async () => (await saApi.get('/api/v1/super-admin/dashboard')).data,

  // Companies
  getCompanies: async (params = {}) => (await saApi.get('/api/v1/super-admin/companies', { params })).data,
  getCompany: async (id) => (await saApi.get(`/api/v1/super-admin/companies/${id}`)).data,
  createCompany: async (payload) => (await saApi.post('/api/v1/super-admin/companies', payload)).data,
  updateCompany: async (id, payload) => (await saApi.put(`/api/v1/super-admin/companies/${id}`, payload)).data,
  updateCompanyStatus: async (id, status, reason = '') =>
    (await saApi.patch(`/api/v1/super-admin/companies/${id}/status`, { status, reason })).data,
  deleteCompany: async (id) => saApi.delete(`/api/v1/super-admin/companies/${id}`),
  getCompanyUsers: async (id) => (await saApi.get(`/api/v1/super-admin/companies/${id}/users`)).data,
  toggleCompanyModule: async (id, moduleKey, isEnabled) =>
    (await saApi.put(`/api/v1/super-admin/companies/${id}/modules/${encodeURIComponent(moduleKey)}`, { isEnabled })).data,

  // Users
  getUsers: async (params = {}) => (await saApi.get('/api/v1/super-admin/users', { params })).data,
  getUser: async (id) => (await saApi.get(`/api/v1/super-admin/users/${id}`)).data,
  createUser: async (payload) => (await saApi.post('/api/v1/super-admin/users', payload)).data,
  updateUser: async (id, payload) => (await saApi.put(`/api/v1/super-admin/users/${id}`, payload)).data,
  updateUserStatus: async (id, isActive) =>
    (await saApi.patch(`/api/v1/super-admin/users/${id}/status`, { isActive })).data,
  deleteUser: async (id) => saApi.delete(`/api/v1/super-admin/users/${id}`),

  // Roles & Permissions
  getRoles: async () => (await saApi.get('/api/v1/super-admin/roles')).data,
  createRole: async (payload) => (await saApi.post('/api/v1/roles', payload)).data,
  updateRole: async (id, payload) =>
    (await saApi.put(`/api/v1/roles/${encodeURIComponent(id)}`, payload)).data,
  deleteRole: async (id) =>
    (await saApi.delete(`/api/v1/roles/${encodeURIComponent(id)}`)).data,
  toggleRolePermission: async (roleName, moduleKey, action, allowed) =>
    (await saApi.patch(`/api/v1/super-admin/roles/${encodeURIComponent(roleName)}/permissions`, {
      moduleKey,
      action,
      allowed,
    })).data,
  replaceRolePermissions: async (roleName, permissions) =>
    (await saApi.put(`/api/v1/super-admin/roles/${encodeURIComponent(roleName)}/permissions`, {
      permissions,
    })).data,

  // Modules
  getModules: async () => (await saApi.get('/api/v1/super-admin/modules')).data,
  toggleModule: async (key, enabled) =>
    (await saApi.patch(`/api/v1/super-admin/modules/${encodeURIComponent(key)}`, { enabled })).data,

  // Agricultural Master Data
  getAgriData: async (category, search = '') =>
    (await saApi.get(`/api/v1/super-admin/agri-data/${encodeURIComponent(category)}`, {
      params: search ? { search } : {},
    })).data,
  createAgriData: async (category, payload) =>
    (await saApi.post(`/api/v1/super-admin/agri-data/${encodeURIComponent(category)}`, payload)).data,
  updateAgriData: async (category, id, payload) =>
    (await saApi.put(`/api/v1/super-admin/agri-data/${encodeURIComponent(category)}/${id}`, payload)).data,
  toggleAgriDataStatus: async (category, id, isActive) =>
    (await saApi.patch(`/api/v1/super-admin/agri-data/${encodeURIComponent(category)}/${id}/status`, { isActive })).data,

  // Integrations
  getIntegrations: async () => (await saApi.get('/api/v1/super-admin/integrations')).data,
  updateIntegration: async (key, payload) =>
    (await saApi.patch(`/api/v1/super-admin/integrations/${encodeURIComponent(key)}`, payload)).data,

  // System Monitoring
  getMonitoring: async () => (await saApi.get('/api/v1/super-admin/monitoring')).data,

  // Audit Logs & Login History
  getAuditLogs: async (params = {}) => (await saApi.get('/api/v1/super-admin/audit-logs', { params })).data,
  getLoginHistory: async (params = {}) =>
    (await saApi.get('/api/v1/super-admin/audit-logs/login-history', { params })).data,
  downloadAuditCsv: async (tab = 'audit', search = '') => {
    const res = await saApi.get('/api/v1/super-admin/audit-logs/export/csv', {
      params: { tab, ...(search ? { search } : {}) },
      responseType: 'blob',
    })
    const url = URL.createObjectURL(res.data)
    const link = document.createElement('a')
    link.href = url
    link.download = tab === 'logins' ? 'superadmin-login-history.csv' : 'superadmin-audit-logs.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  },

  // Platform Settings
  getSettings: async () => (await saApi.get('/api/v1/super-admin/settings')).data,
  updateSettings: async (payload) => (await saApi.put('/api/v1/super-admin/settings', payload)).data,
}

export default superAdminService
