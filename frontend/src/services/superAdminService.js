import axios from 'axios'

const isDev = Boolean(import.meta.env?.DEV)
const rawBaseUrl = isDev ? '' : (import.meta.env?.VITE_API_BASE_URL || 'https://lubricate-movable-dawdler.ngrok-free.dev')
const BASE_URL = rawBaseUrl.replace(/\/+$/, '')

export const SA_ACCESS_TOKEN_KEY = 'agriman_sa_access_token'
export const SA_REFRESH_TOKEN_KEY = 'agriman_sa_refresh_token'
export const SA_USER_KEY = 'agriman_sa_user'
export const SA_SESSION_EXPIRED_EVENT = 'agriman:sa-session-expired'
export const SA_TOKEN_REFRESHED_EVENT = 'agriman:sa-token-refreshed'

const TOKEN_REFRESH_BUFFER_MS = 30 * 1000

const saApi = axios.create({
  baseURL: BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
})

function readSessionValue(key) {
  try {
    if (typeof window === 'undefined') return ''
    const raw = window.sessionStorage?.getItem(key)
    const trimmed = typeof raw === 'string' ? raw.trim() : ''
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return ''
    return trimmed
  } catch {
    return ''
  }
}

export function getSuperAdminToken() {
  return readSessionValue(SA_ACCESS_TOKEN_KEY)
}

export function getSuperAdminRefreshToken() {
  return readSessionValue(SA_REFRESH_TOKEN_KEY)
}

export function hasSuperAdminToken() {
  return Boolean(getSuperAdminToken() || getSuperAdminRefreshToken())
}

export function clearSuperAdminSession() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return
    window.sessionStorage.removeItem(SA_ACCESS_TOKEN_KEY)
    window.sessionStorage.removeItem(SA_REFRESH_TOKEN_KEY)
    window.sessionStorage.removeItem(SA_USER_KEY)
    window.sessionStorage.removeItem('agriman_sa_dev_bypass')
    window.sessionStorage.removeItem('agriman_sa_preview_mode')
  } catch {
    // ignore storage errors
  }
}

export function parseJwtPayload(token) {
  try {
    const parts = String(token || '').split('.')
    if (parts.length < 2) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

export function isSuperAdminTokenExpiredOrExpiring(token, bufferMs = TOKEN_REFRESH_BUFFER_MS) {
  if (!token) return true
  const payload = parseJwtPayload(token)
  if (!payload || typeof payload.exp !== 'number') return false
  return Date.now() >= payload.exp * 1000 - bufferMs
}

function notifySessionExpired(message = 'Your Super Admin session has expired. Please sign in again.') {
  clearSuperAdminSession()
  try {
    if (typeof window !== 'undefined' && typeof window.CustomEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent(SA_SESSION_EXPIRED_EVENT, {
          detail: { message },
        })
      )
    }
  } catch {
    // ignore event dispatch errors in non-browser runtimes
  }
}

let refreshInFlight = null

export async function refreshSuperAdminSession() {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    const refreshToken = getSuperAdminRefreshToken()
    if (!refreshToken) {
      const err = new Error('Your Super Admin session has expired. Please sign in again.')
      err.status = 401
      notifySessionExpired(err.message)
      throw err
    }

    try {
      const res = await axios.post(
        `${BASE_URL}/api/v1/auth/refresh-token`,
        { refreshToken },
        {
          timeout: 20000,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'ngrok-skip-browser-warning': 'true',
          },
        }
      )

      const payload = res?.data?.data ?? res?.data ?? {}
      const rawAccess = payload.accessToken || payload.token || payload.jwtToken
      const nextAccess = typeof rawAccess === 'string' ? rawAccess.trim() : ''
      const rawNextRefresh = payload.refreshToken
      const nextRefresh = typeof rawNextRefresh === 'string' ? rawNextRefresh.trim() : ''
      const nextUser = payload.user || null

      if (!nextAccess) {
        const missingErr = new Error('Session refresh did not return a valid access token. Please sign in again.')
        missingErr.status = 401
        notifySessionExpired(missingErr.message)
        throw missingErr
      }

      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem('agriman_sa_dev_bypass')
        window.sessionStorage.removeItem('agriman_sa_preview_mode')
        window.sessionStorage.setItem(SA_ACCESS_TOKEN_KEY, nextAccess)
        if (nextRefresh) {
          window.sessionStorage.setItem(SA_REFRESH_TOKEN_KEY, nextRefresh)
        }
        if (nextUser) {
          window.sessionStorage.setItem(SA_USER_KEY, JSON.stringify(nextUser))
        }
      }

      try {
        if (typeof window !== 'undefined' && typeof window.CustomEvent === 'function') {
          window.dispatchEvent(
            new CustomEvent(SA_TOKEN_REFRESHED_EVENT, {
              detail: { user: nextUser },
            })
          )
        }
      } catch {
        // ignore event dispatch errors
      }

      return nextAccess
    } catch (err) {
      const status = err?.response?.status
      if (status === 400 || status === 401 || status === 403) {
        const msg =
          err?.response?.data?.message ||
          'Your Super Admin session has expired. Please sign in again.'
        err.friendlyMessage = msg
        notifySessionExpired(msg)
      }
      throw err
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

export async function ensureValidSuperAdminToken() {
  const token = getSuperAdminToken()
  const refreshToken = getSuperAdminRefreshToken()
  if (!token && !refreshToken) return ''
  if (token && !isSuperAdminTokenExpiredOrExpiring(token)) return token
  if (!refreshToken) return token
  return refreshSuperAdminSession()
}

saApi.interceptors.request.use(async (config) => {
  if (config?._skipAutoRefresh) {
    const token = getSuperAdminToken()
    if (token) {
      config.headers = config.headers || {}
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  }

  let token = getSuperAdminToken()
  const refreshToken = getSuperAdminRefreshToken()

  if ((!token || isSuperAdminTokenExpiredOrExpiring(token)) && refreshToken) {
    token = await refreshSuperAdminSession()
  }

  if (token) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

function buildFriendlyApiError(error) {
  const data = error?.response?.data
  const headers = error?.response?.headers
  let friendly = 'Unable to complete the request.'
  if (
    headers?.['ngrok-error-code'] === 'ERR_NGROK_3200' ||
    (typeof data === 'string' && data.includes('ERR_NGROK_3200'))
  ) {
    friendly =
      'Backend API tunnel (lubricate-movable-dawdler.ngrok-free.dev) is currently offline (ERR_NGROK_3200). Please start or restart the backend server and ngrok tunnel.'
  } else if (typeof data === 'string' && /^\s*(<!doctype|<html)/i.test(data)) {
    friendly = `Backend API returned an unexpected HTTP ${error?.response?.status || ''} error page. Verify that the ASP.NET Core backend is running.`
  } else if (data?.errors && typeof data.errors === 'object') {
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
  } else if (error?.friendlyMessage) {
    friendly = error.friendlyMessage
  } else if (error?.message) {
    friendly = error.message
  }
  error.friendlyMessage = friendly
  return error
}

saApi.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config
    const status = error?.response?.status

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retriedAfterRefresh &&
      !originalRequest._skipAutoRefresh
    ) {
      const refreshToken = getSuperAdminRefreshToken()
      if (refreshToken) {
        originalRequest._retriedAfterRefresh = true
        try {
          const freshToken = await refreshSuperAdminSession()
          originalRequest.headers = {
            ...(originalRequest.headers || {}),
            Authorization: `Bearer ${freshToken}`,
          }
          return saApi(originalRequest)
        } catch (refreshError) {
          return Promise.reject(buildFriendlyApiError(refreshError))
        }
      } else if (getSuperAdminToken()) {
        notifySessionExpired('Your Super Admin session has expired. Please sign in again.')
      }
    }

    return Promise.reject(buildFriendlyApiError(error))
  }
)

export { saApi }

export const superAdminService = {
  // Auth session management
  ensureValidSession: () => ensureValidSuperAdminToken(),
  refreshSession: () => refreshSuperAdminSession(),
  logout: async () => {
    const refreshToken = getSuperAdminRefreshToken()
    const accessToken = getSuperAdminToken()
    if (!accessToken && !refreshToken) return
    try {
      await saApi.post(
        '/api/v1/auth/logout',
        refreshToken ? { refreshToken } : {},
        { _skipAutoRefresh: true }
      )
    } catch {
      // Best-effort revocation; local session still clears
    }
  },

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
  getUserPermissions: async (id) => (await saApi.get(`/api/v1/users/${id}/permissions`)).data,
  updateUserPermissions: async (id, permissions) =>
    (await saApi.put(`/api/v1/users/${id}/permissions`, { permissions })).data,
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
  getModules: async (companyId = null) =>
    (await saApi.get('/api/v1/super-admin/modules', {
      params: companyId ? { companyId } : {},
    })).data,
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
