import api from '../../services/api.js'
import { getTodayIST } from '../reportDateUtils.js'
import {
  BENCHMARK_CROP_PNL_RECORDS,
  normalizeApiCropPnlRow,
} from './cropProfitData.js'

export const DEFAULT_COST_SOURCE_FLAGS = {
  includePurchases: true,
  includeLabourAttendance: true,
  includeMachineryExpenses: true,
  includeInventoryStockOut: true,
  includeCropActivities: false,
}

const EXPORT_META = {
  excel: {
    endpoint: '/api/crop-profitability/export/excel',
    ext: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  pdf: {
    endpoint: '/api/crop-profitability/export/pdf',
    ext: 'pdf',
    mime: 'application/pdf',
  },
  csv: {
    endpoint: '/api/crop-profitability/export/csv',
    ext: 'csv',
    mime: 'text/csv;charset=utf-8;',
  },
}

function unwrapArray(payload) {
  if (Array.isArray(payload)) return payload
  const inner = payload?.data ?? payload
  if (Array.isArray(inner)) return inner
  if (Array.isArray(inner?.crops)) return inner.crops
  if (Array.isArray(inner?.transactions)) return inner.transactions
  if (Array.isArray(inner?.items)) return inner.items
  if (Array.isArray(inner?.records)) return inner.records
  if (Array.isArray(inner?.results)) return inner.results
  if (Array.isArray(inner?.data)) return inner.data
  return []
}

export function buildCropProfitabilityParams(filters = {}) {
  const params = {
    includeInactiveOrEmptyCrops: false,
    includePurchases: filters.includePurchases ?? DEFAULT_COST_SOURCE_FLAGS.includePurchases,
    includeLabourAttendance: filters.includeLabourAttendance ?? DEFAULT_COST_SOURCE_FLAGS.includeLabourAttendance,
    includeMachineryExpenses: filters.includeMachineryExpenses ?? DEFAULT_COST_SOURCE_FLAGS.includeMachineryExpenses,
    includeInventoryStockOut: filters.includeInventoryStockOut ?? DEFAULT_COST_SOURCE_FLAGS.includeInventoryStockOut,
    includeCropActivities: filters.includeCropActivities ?? DEFAULT_COST_SOURCE_FLAGS.includeCropActivities,
  }

  if (filters.fromDate) params.fromDate = filters.fromDate
  if (filters.toDate) params.toDate = filters.toDate
  if (filters.farm && filters.farm !== 'All') params.farm = filters.farm
  if (filters.season && filters.season !== 'All') params.season = filters.season
  if (filters.crop && filters.crop !== 'All') params.crop = filters.crop
  if (filters.farmerId && filters.farmerId !== 'All') params.farmerId = filters.farmerId

  return params
}

export function getCropProfitabilityErrorInfo(err) {
  const status = err?.statusCode ?? err?.response?.status ?? 0
  if (status === 401) {
    return {
      statusCode: 401,
      isAuthError: true,
      message: err?.friendlyMessage || 'Your session has expired or you are not authenticated (401). Please sign in again.',
    }
  }
  if (status === 403) {
    return {
      statusCode: 403,
      isAuthError: true,
      message: err?.friendlyMessage || 'You do not have permission to access Crop Profitability data (403).',
    }
  }
  return {
    statusCode: status,
    isAuthError: false,
    message: err?.friendlyMessage || err?.message || 'Unable to connect to the Crop Profitability API.',
  }
}

export async function fetchCropProfitabilityFarmers() {
  const response = await api.get('/api/Farmers')
  const list = unwrapArray(response.data)
  return list
    .map((f) => ({
      id: f.farmerId ?? f.id,
      name: f.farmerName ?? f.name ?? `Farmer #${f.farmerId ?? f.id}`,
    }))
    .filter((f) => f.id != null && f.name)
}

/**
 * Fetches Crop-wise Profit & Loss report data from /api/crop-profitability.
 * Throws structured errors on failure instead of substituting dummy data.
 */
export async function fetchCropWisePnl(filters = {}) {
  const params = buildCropProfitabilityParams(filters)
  const res = await api.get('/api/crop-profitability', { params })
  const rawRows = unwrapArray(res.data)
  const rows = rawRows.map((row, idx) => normalizeApiCropPnlRow(row, idx))
  return {
    rows,
    summary: res.data?.summary ?? null,
    source: 'api',
    sourceLabel: 'Live Crop Profitability API',
  }
}

/**
 * Exports Crop-wise Profit & Loss report from backend (/api/crop-profitability/export/{excel|pdf|csv}).
 */
export async function exportCropProfitability(format, filters = {}) {
  const spec = EXPORT_META[format]
  if (!spec) {
    throw new Error(`Unsupported export format: ${format}`)
  }

  const params = buildCropProfitabilityParams(filters)
  const res = await api.get(spec.endpoint, {
    params,
    responseType: 'blob',
  })

  const contentType = res.headers?.['content-type'] || spec.mime
  const disposition = res.headers?.['content-disposition'] || ''
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i)
  const filename = match?.[1]
    ? decodeURIComponent(match[1].replace(/"/g, '').trim())
    : `crop-wise-profit-loss-${getTodayIST()}.${spec.ext}`

  const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: contentType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  return filename
}

/**
 * Fetches underlying transactions for a clickable P&L row.
 */
export async function fetchCropTransactions(cropName, { type = '', category = '', ...filters } = {}) {
  const params = buildCropProfitabilityParams(filters)
  if (type) params.type = type
  if (category) params.category = category

  const res = await api.get(`/api/crop-profitability/${encodeURIComponent(cropName)}/transactions`, {
    params,
  })
  const rows = unwrapArray(res.data)
  return rows.map((t, idx) => ({
    id: t.id ?? t.referenceNumber ?? `${idx}`,
    date: t.date ?? t.transactionDate ?? t.createdAt ?? '',
    referenceNumber: t.referenceNumber ?? t.refNo ?? t.voucherNo ?? '—',
    source: t.source ?? t.module ?? t.type ?? '—',
    party: t.party ?? t.partyName ?? t.supplier ?? t.buyer ?? t.farmer ?? '—',
    farm: t.farm ?? t.farmName ?? '—',
    amount: Number(t.amount ?? t.totalAmount ?? t.netAmount ?? 0),
    status: t.status ?? 'Completed',
  }))
}

/**
 * Stateless What-If Scenario Calculator via POST /api/crop-profitability/calculate.
 */
export async function calculateWhatIfScenario(scenario) {
  const payload = {
    crop: String(scenario.crop || '').trim() || 'Cotton',
    areaAcres: Number(scenario.areaAcres) || 0,
    quantityKg: Number(scenario.quantityKg) || 0,
    cropSales: Number(scenario.cropSales) || 0,
    otherIncome: Number(scenario.otherIncome) || 0,
    seeds: Number(scenario.seeds) || 0,
    fertilizer: Number(scenario.fertilizer) || 0,
    pesticides: Number(scenario.pesticides) || 0,
    labour: Number(scenario.labour) || 0,
    diesel: Number(scenario.diesel) || 0,
    machinery: Number(scenario.machinery) || 0,
    transport: Number(scenario.transport) || 0,
    otherExpenses: Number(scenario.otherExpenses) || 0,
  }
  const res = await api.post('/api/crop-profitability/calculate', payload)
  return res.data?.data ?? res.data
}

export function getBenchmarkCropPnl() {
  return {
    rows: BENCHMARK_CROP_PNL_RECORDS,
    source: 'benchmark',
    sourceLabel: 'AgriMan Benchmark Sample (Cotton 10 Acres + Kharif Crops)',
  }
}
