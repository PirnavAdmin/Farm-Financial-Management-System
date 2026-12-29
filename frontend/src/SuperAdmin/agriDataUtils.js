/**
 * Pure config, validation, filtering, and error-formatting utilities for
 * Super Admin → Crop & Farm Data (/super-admin/agricultural-data).
 * Aligned strictly with SuperAdminAgriDataController (AgriDataItemDto).
 */

export const AGRI_TABS = [
  {
    key: 'crops',
    label: 'Crops',
    singular: 'Crop',
    addLabel: 'Add Crop',
    entityLower: 'crop',
    detailLabel: 'Season / Unit',
    detailPlaceholder: 'e.g., Kharif • Quintal',
    codePlaceholder: 'e.g., CRP-01',
    namePlaceholder: 'Enter crop name',
    colCode: 'Crop Code',
    colName: 'Crop Name',
    colDetails: 'Available Details',
  },
  {
    key: 'units',
    label: 'Units',
    singular: 'Unit',
    addLabel: 'Add Unit',
    entityLower: 'unit',
    detailLabel: 'Measurement Type / Notes',
    detailPlaceholder: 'e.g., Weight, Area, Volume',
    codePlaceholder: 'e.g., KG or UNT-01',
    namePlaceholder: 'Enter unit name',
    colCode: 'Unit Code',
    colName: 'Unit Name',
    colDetails: 'Available Details',
  },
  {
    key: 'soilTypes',
    label: 'Soil Types',
    singular: 'Soil Type',
    addLabel: 'Add Soil Type',
    entityLower: 'soil type',
    detailLabel: 'Description / Notes',
    detailPlaceholder: 'e.g., Rich clay loam suitable for cotton',
    codePlaceholder: 'e.g., SOIL-01',
    namePlaceholder: 'Enter soil type name',
    colCode: 'Soil Code',
    colName: 'Soil Name',
    colDetails: 'Description',
  },
  {
    key: 'irrigation',
    label: 'Irrigation Sources',
    singular: 'Irrigation Source',
    addLabel: 'Add Irrigation Source',
    entityLower: 'irrigation source',
    detailLabel: 'Description / Notes',
    detailPlaceholder: 'e.g., High-efficiency groundwater source',
    codePlaceholder: 'e.g., IRR-01',
    namePlaceholder: 'Enter irrigation source name',
    colCode: 'Source Code',
    colName: 'Source Name',
    colDetails: 'Description',
  },
]

export function getAgriTabMeta(key) {
  return AGRI_TABS.find((t) => t.key === key) || AGRI_TABS[0]
}

export function buildAgriFriendlyError(err, entityLower = 'item', action = 'load') {
  const status = err?.response?.status
  const code = err?.code
  const serverMsg = err?.response?.data?.message

  if (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    code === 'ERR_NETWORK' ||
    code === 'ECONNABORTED' ||
    String(err?.friendlyMessage || '').includes('ERR_NGROK_3200')
  ) {
    if (action === 'load') {
      return `Unable to load ${entityLower} data. The server is temporarily unavailable. Please try again later.`
    }
    return `Unable to ${action} ${entityLower}. The server is temporarily unavailable. Please try again later.`
  }

  if (serverMsg && typeof serverMsg === 'string' && !/^\s*(<!doctype|<html)/i.test(serverMsg)) {
    return serverMsg
  }

  if (status === 400) return `Please review the entered ${entityLower} details and try again.`
  if (status === 401) return 'Your session has expired. Please sign in again.'
  if (status === 403) return `You do not have permission to ${action} ${entityLower} records.`
  if (status === 404) return `The requested ${entityLower} record could not be found.`
  if (status === 409) return `A ${entityLower} with this code or name already exists.`
  if (status >= 500) return `Unable to ${action} ${entityLower} due to a server error. Please try again later.`

  if (err?.friendlyMessage && !/request failed with status code/i.test(err.friendlyMessage)) {
    return err.friendlyMessage
  }
  return `Unable to ${action} ${entityLower} data. Please try again.`
}

const CODE_REGEX = /^[A-Za-z0-9._-]+$/

export function validateAgriForm(form = {}, { existingItems = [], editingId = null, singular = 'Item' } = {}) {
  const errors = {}
  const code = String(form.code || '').trim()
  const name = String(form.name || '').trim()
  const details = String(form.details || '').trim()

  if (!code) {
    errors.code = `${singular} code is required.`
  } else if (code.length > 50) {
    errors.code = 'Code must be 50 characters or fewer.'
  } else if (!CODE_REGEX.test(code)) {
    errors.code = 'Use only letters, numbers, hyphens, underscores, or dots.'
  } else {
    const dupCode = existingItems.some(
      (item) =>
        item.id !== editingId &&
        String(item.code || '').trim().toLowerCase() === code.toLowerCase()
    )
    if (dupCode) {
      errors.code = `Code "${code}" already exists.`
    }
  }

  if (!name) {
    errors.name = `${singular} name is required.`
  } else if (name.length > 120) {
    errors.name = 'Name must be 120 characters or fewer.'
  } else {
    const dupName = existingItems.some(
      (item) =>
        item.id !== editingId &&
        String(item.name || '').trim().toLowerCase() === name.toLowerCase()
    )
    if (dupName) {
      errors.name = `${singular} "${name}" already exists.`
    }
  }

  if (details.length > 300) {
    errors.details = 'Details must be 300 characters or fewer.'
  }

  return errors
}

export function filterAgriItems(items = [], { search = '', statusFilter = 'all' } = {}) {
  const q = String(search || '').trim().toLowerCase()
  return items.filter((r) => {
    const statusLower = String(r.status || '').trim().toLowerCase()
    if (statusFilter === 'active' && statusLower !== 'active') return false
    if (statusFilter === 'inactive' && statusLower !== 'inactive') return false
    if (!q) return true
    return (
      String(r.code || '').toLowerCase().includes(q) ||
      String(r.name || '').toLowerCase().includes(q) ||
      String(r.details || '').toLowerCase().includes(q)
    )
  })
}

export function getTabKpiDisplay(tabState) {
  if (!tabState || tabState.status === 'loading') return '...'
  if (tabState.status === 'error' || tabState.status === 'idle') return '—'
  return Array.isArray(tabState.items) ? tabState.items.length : '—'
}
