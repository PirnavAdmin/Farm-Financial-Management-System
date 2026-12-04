import api from '../../services/api.js'
import { supplierService } from '../../services/supplierService.js'

const ROOT = '/api/expenses'
const CAT_ROOT = '/api/expense-categories'

// ─── Helpers ────────────────────────────────────────────────────────────────

function cfg() {
  return { baseURL: import.meta.env.DEV ? '' : (import.meta.env.VITE_API_BASE_URL || api.defaults.baseURL || '').replace(/\/+$/, '') }
}

function unwrap(value) {
  if (value?.success === false) throw new Error(value.message || 'The Expense API rejected the request.')
  return value?.data ?? value
}

function list(value, label) {
  const data = unwrap(value)
  const rows = Array.isArray(data) ? data : (data?.data ?? data?.items ?? data?.records ?? data?.results ?? [])
  if (!Array.isArray(rows)) throw new Error(`The ${label} API returned an unsupported response.`)
  return rows
}

export function localDate() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function isoDateTime(dateStr) {
  if (!dateStr) return null
  const m = String(dateStr).match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? `${m[1]}T00:00:00` : null
}

export function isoToDisplayDate(isoStr) {
  if (!isoStr) return ''
  const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return ''
  return `${m[3]}/${m[2]}/${m[1]}`
}

export function displayDateToIso(displayStr) {
  if (!displayStr) return ''
  const m = String(displayStr).trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (!m) return null
  const day = m[1].padStart(2, '0')
  const month = m[2].padStart(2, '0')
  const year = m[3]
  const dNum = parseInt(day, 10)
  const mNum = parseInt(month, 10)
  const yNum = parseInt(year, 10)
  if (mNum < 1 || mNum > 12 || dNum < 1 || dNum > 31 || yNum < 1900 || yNum > 2100) return null
  return `${year}-${month}-${day}`
}

export function formatCurrency(val) {
  const n = Number(String(val ?? '').replace(/[^\d.-]/g, ''))
  if (!Number.isFinite(n)) return String(val ?? '')
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n)
}

export function formatDate(val) {
  if (!val) return ''
  const m = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    if (!Number.isNaN(d.getTime())) return `${String(d.getDate()).padStart(2, '0')} ${d.toLocaleString('en-IN', { month: 'short' })} ${d.getFullYear()}`
  }
  return String(val)
}

export function parseDecimal(val) {
  const n = Number(String(val ?? '').replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

// ─── Standard categories (fallback when API returns empty) ───────────────────

export const STANDARD_EXPENSE_CATEGORIES = [
  'Seeds',
  'Fertilizers',
  'Pesticides',
  'Labour',
  'Machinery',
  'Diesel',
  'Electricity',
  'Water',
  'Transportation',
  'Land Preparation',
  'Harvesting',
  'Rent',
  'Repairs',
  'Maintenance',
  'Loan Interest',
  'Other Expenses',
]

export const PAYMENT_MODES = [
  'Cash',
  'Bank Transfer',
  'Cheque',
  'UPI',
  'NEFT / RTGS',
  'Auto Debit / ECS',
  'Other',
]

export const SEASONS = [
  'Kharif (Monsoon)',
  'Rabi (Winter)',
  'Zaid (Summer)',
  'Annual / Perennial',
  'Off-Season Greenhouse',
]

// ─── Normalize raw API list/detail record ────────────────────────────────────

export function normalizeExpense(raw) {
  if (!raw || typeof raw !== 'object' || raw.id == null) throw new Error('The Expense API returned an invalid record.')

  const amount = Number(raw.amount ?? raw.totalAmount ?? 0)

  // Compute amountPaid from explicit API field or payments[]; never fabricate a 50% estimate
  let amountPaid = null
  const rawStatus = (raw.status ?? '').toLowerCase()
  if (raw.amountPaid != null && Number.isFinite(Number(raw.amountPaid))) {
    amountPaid = Number(raw.amountPaid)
  } else if (Array.isArray(raw.payments) && raw.payments.length > 0) {
    amountPaid = raw.payments.reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
  } else if (rawStatus === 'paid') {
    amountPaid = amount
  } else if (rawStatus === 'partially paid') {
    amountPaid = null
  } else {
    amountPaid = 0
  }

  if (amountPaid != null) {
    amountPaid = Math.min(amount, Math.max(0, Math.round(amountPaid * 100) / 100))
  }
  const pendingAmount = amountPaid == null
    ? null
    : Math.max(0, Math.round((amount - amountPaid) * 100) / 100)

  // Derive status
  let status = raw.status ?? ''
  if (rawStatus === 'cancelled') {
    status = 'Cancelled'
  } else if (pendingAmount != null && pendingAmount <= 0) {
    status = 'Paid'
  } else if ((amountPaid != null && amountPaid > 0) || rawStatus === 'partially paid') {
    status = 'Partially Paid'
  } else {
    const dueDate = raw.dueDate ? raw.dueDate.slice(0, 10) : null
    if (dueDate && dueDate < localDate()) status = 'Overdue'
    else status = 'Pending'
  }

  const expenseDateRaw = raw.expenseDate ?? raw.date ?? ''
  const expenseDateIso = expenseDateRaw ? expenseDateRaw.slice(0, 10) : ''

  let expenseSubcategory = raw.expenseSubcategory || ''
  let cleanRemarks = raw.remarks ?? ''
  if (cleanRemarks) {
    const subMatch = cleanRemarks.match(/\[Subcategory:\s*(.*?)\]/)
    if (subMatch) {
      expenseSubcategory = subMatch[1]
      cleanRemarks = cleanRemarks.replace(/\[Subcategory:\s*.*?\]/, '').trim()
    }
  }

  const meta = {}
  if (cleanRemarks) {
    const metaMatch = cleanRemarks.match(/\[Meta:\s*([^\]]+)\]/)
    if (metaMatch) {
      metaMatch[1].split('|').forEach((pair) => {
        const idx = pair.indexOf('=')
        if (idx > 0) {
          const k = pair.slice(0, idx).trim()
          const v = pair.slice(idx + 1).trim()
          if (k) meta[k] = v
        }
      })
      cleanRemarks = cleanRemarks.replace(/\[Meta:\s*[^\]]+\]/, '').trim()
    }
  }

  const items = Array.isArray(raw.items) ? raw.items : []
  const firstItem = items[0] || null
  const calcMode = meta.Mode || (firstItem && Number(firstItem.quantity) > 0 && Number(firstItem.unitPrice) > 0 && !(Number(firstItem.quantity) === 1 && Number(firstItem.unitPrice) === amount) ? 'rate' : 'direct')

  return {
    ...raw,
    id: raw.id,
    expenseNo: raw.expenseNo ?? raw.voucherNo ?? '',
    expenseDateRaw,
    expenseDate: expenseDateIso,
    expenseDateDisplay: formatDate(expenseDateIso),
    expenseCategory: raw.expenseCategory ?? raw.expenseCategoryName ?? raw.categoryName ?? '',
    expenseSubcategory,
    categoryId: raw.categoryId ?? null,
    supplier: typeof raw.supplier === 'object' ? (raw.supplier?.supplierName ?? raw.supplier?.name ?? '') : (raw.supplier ?? ''),
    farmer: typeof raw.farmer === 'object' ? (raw.farmer?.name ?? '') : (raw.farmer ?? ''),
    farm: typeof raw.farm === 'object' ? (raw.farm?.farmName ?? raw.farm?.name ?? '') : (raw.farm ?? ''),
    crop: typeof raw.crop === 'object' ? (raw.crop?.cropName ?? raw.crop?.name ?? '') : (raw.crop ?? ''),
    fieldParcel: raw.fieldParcel ?? meta.Parcel ?? '',
    season: raw.season ?? meta.Season ?? '',
    invoiceNo: raw.invoiceNo ?? meta.Inv ?? '',
    invoiceDate: raw.invoiceDate ? String(raw.invoiceDate).slice(0, 10) : (meta.InvDate ?? ''),
    supplierRef: raw.supplierRef ?? meta.SupRef ?? '',
    dueDate: raw.dueDate ? String(raw.dueDate).slice(0, 10) : (meta.Due ?? ''),
    bankCash: raw.bankCash ?? raw.bankAccount ?? meta.Bank ?? '',
    paymentRef: raw.paymentRef ?? meta.PayRef ?? '',
    calcMode,
    discount: raw.discount != null ? String(raw.discount) : (meta.Disc ?? '0'),
    taxPercent: raw.taxPercent != null ? String(raw.taxPercent) : (meta.Tax ?? '0'),
    otherCharges: raw.otherCharges != null ? String(raw.otherCharges) : (meta.Other ?? '0'),
    description: raw.description ?? raw.particulars ?? '',
    amount,
    amountDisplay: raw.formattedAmount ?? formatCurrency(amount),
    amountPaid,
    amountPaidDisplay: amountPaid == null ? '—' : formatCurrency(amountPaid),
    pendingAmount,
    pendingAmountDisplay: pendingAmount == null ? '—' : formatCurrency(pendingAmount),
    status,
    paymentMode: raw.paymentMode ?? raw.paymentMethod ?? '',
    referenceNo: raw.referenceNo ?? raw.referenceNumber ?? '',
    remarks: cleanRemarks,
    rawRemarks: raw.remarks ?? '',
    payments: Array.isArray(raw.payments) ? raw.payments : [],
    items,
  }
}

// ─── API calls ───────────────────────────────────────────────────────────────

export async function listExpenses(params = {}) {
  const response = await api.get(ROOT, { ...cfg(), params })
  return unwrap(response.data)
}

export async function getExpenseSummary(params = {}) {
  const response = await api.get(`${ROOT}/summary`, { ...cfg(), params })
  return unwrap(response.data)
}

const EXPENSE_REPORT_ENDPOINTS = {
  'expense-summary': { path: '/api/Reports/financial/monthly-expense', exportKey: 'monthly-expense' },
  'monthly-trend': { path: '/api/Reports/financial/monthly-expense', exportKey: 'monthly-expense' },
  'annual-summary': { path: '/api/Reports/financial/annual-expense', exportKey: 'annual-expense' },
  'daily-expense': { path: '/api/Reports/financial/daily-expense', exportKey: 'daily-expense' },
  'pending-payables': { path: '/api/Reports/financial/payables', exportKey: 'payables' },
  'overdue-report': { path: '/api/Reports/financial/payables', exportKey: 'payables' },
  'by-crop': { path: '/api/Reports/agriculture/crop-expense', exportKey: 'crop-expense' },
}

export async function getExpenseReport(reportType, params = {}) {
  const spec = EXPENSE_REPORT_ENDPOINTS[reportType]
  if (!spec) {
    const listRes = await listExpenses({ ...params, pageSize: 500 })
    const rows = Array.isArray(listRes?.data) ? listRes.data : (Array.isArray(listRes) ? listRes : [])
    return { data: rows, items: rows, clientGenerated: true, reportType, exportKey: null }
  }
  const response = await api.get(spec.path, { ...cfg(), params })
  return { ...unwrap(response.data), exportKey: spec.exportKey }
}

export async function exportExpenseReportCsv(reportType, params = {}) {
  const spec = EXPENSE_REPORT_ENDPOINTS[reportType]
  const url = spec ? `/api/Reports/export/${spec.exportKey}` : `${ROOT}/export/csv`
  const response = await api.get(url, { ...cfg(), params, responseType: 'blob' })
  const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = `agriman_expense_${reportType || 'registry'}_${localDate()}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(href)
}

export async function getExpenseById(id) {
  const response = await api.get(`${ROOT}/${encodeURIComponent(id)}`, cfg())
  const raw = unwrap(response.data)
  return normalizeExpense(raw.expense ?? raw.item ?? raw)
}

export async function getNextExpenseNo() {
  const response = await api.get(`${ROOT}/next-number`, cfg())
  const data = unwrap(response.data)
  return data?.nextExpenseNo ?? data?.nextNumber ?? data?.number ?? ''
}

export async function createExpense(payload) {
  const response = await api.post(ROOT, payload, cfg())
  return unwrap(response.data)
}

export async function updateExpense(id, payload) {
  const response = await api.put(`${ROOT}/${encodeURIComponent(id)}`, payload, cfg())
  return unwrap(response.data)
}

export async function deleteExpense(id) {
  const response = await api.delete(`${ROOT}/${encodeURIComponent(id)}`, cfg())
  return unwrap(response.data)
}

export async function listExpenseCategories() {
  try {
    const response = await api.get(CAT_ROOT, cfg())
    const rows = list(response.data, 'Expense categories')
    const loaded = rows
      .filter((r) => r?.isActive !== false)
      .map((r) => ({ id: r.id ?? null, name: r.name ?? r.categoryName ?? '', code: r.code ?? '', description: r.description ?? '', expenseCount: r.expenseCount ?? 0 }))
      .filter((r) => r.name)

    // Merge with standard fallback for categories not in DB
    const existingNames = new Set(loaded.map((c) => c.name))
    const fallback = STANDARD_EXPENSE_CATEGORIES
      .filter((name) => !existingNames.has(name))
      .map((name, idx) => ({ id: null, name, code: '', description: `Standard agricultural expense: ${name}`, isStandard: true, expenseCount: 0 }))

    return [...loaded, ...fallback]
  } catch {
    return STANDARD_EXPENSE_CATEGORIES.map((name) => ({ id: null, name, code: '', description: '', isStandard: true, expenseCount: 0 }))
  }
}

export async function listExpenseFarmers() {
  try {
    const response = await api.get('/api/Farmers', cfg())
    return list(response.data, 'Farmers')
      .map((r) => ({ id: r.farmerId ?? r.id, name: r.farmerName ?? r.name ?? '' }))
      .filter((r) => r.name)
  } catch {
    return []
  }
}

export async function listExpenseFarms() {
  try {
    const response = await api.get('/api/Farms', cfg())
    return list(response.data, 'Farms')
      .map((r) => ({ id: r.farmId ?? r.id, name: r.farmName ?? r.name ?? '' }))
      .filter((r) => r.name)
  } catch {
    return []
  }
}

export async function listExpenseCrops() {
  try {
    const response = await api.get('/api/Crop', cfg())
    return list(response.data, 'Crops')
      .map((r) => ({ id: r.cropId ?? r.id, name: r.cropName ?? r.name ?? '' }))
      .filter((r) => r.name)
  } catch {
    return []
  }
}

export async function listExpenseSuppliers() {
  try {
    const suppliers = await supplierService.getSuppliers()
    return Array.isArray(suppliers)
      ? suppliers.map((s) => ({ id: s.id ?? s.supplierId, name: s.supplierName ?? s.name ?? '' })).filter((s) => s.name)
      : []
  } catch {
    return []
  }
}

// ─── Build API payload ───────────────────────────────────────────────────────

export function buildExpensePayload(formValues, categories = []) {
  const amount = parseDecimal(formValues.amount)
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a valid expense amount greater than zero.')

  const expenseCategory = (formValues.expenseCategory ?? '').trim()
  if (!expenseCategory) throw new Error('Expense category is required.')

  const description = (formValues.description ?? '').trim()
  if (!description) throw new Error('Description is required.')

  // Resolve category ID if available
  const catObj = categories.find((c) => c.name === expenseCategory)
  const categoryId = catObj?.id ?? formValues.categoryId ?? null

  // Required string fields — backend requires non-null strings
  const farmer = (formValues.farmer ?? '').trim() || ''
  const farm = (formValues.farm ?? '').trim() || ''
  const crop = (formValues.crop ?? '').trim() || ''
  const supplier = (formValues.supplier ?? '').trim() || 'Direct Purchase'

  const expenseDate = isoDateTime(formValues.expenseDate || localDate())

  const metaParts = [
    ['Parcel', formValues.fieldParcel],
    ['Season', formValues.season],
    ['Inv', formValues.invoiceNo],
    ['InvDate', formValues.invoiceDate],
    ['SupRef', formValues.supplierRef],
    ['Due', formValues.dueDate],
    ['Bank', formValues.bankCash],
    ['PayRef', formValues.paymentRef],
    ['Mode', formValues.calcMode],
    ['Disc', formValues.discount && Number(formValues.discount) !== 0 ? formValues.discount : ''],
    ['Tax', formValues.taxPercent && Number(formValues.taxPercent) !== 0 ? formValues.taxPercent : ''],
    ['Other', formValues.otherCharges && Number(formValues.otherCharges) !== 0 ? formValues.otherCharges : ''],
  ]
    .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
    .map(([k, val]) => `${k}=${String(val).replace(/[[\]|]/g, ' ').trim()}`)

  let remarks = (formValues.remarks ?? '').trim()
  if (formValues.expenseSubcategory?.trim()) {
    remarks = remarks
      ? `[Subcategory: ${formValues.expenseSubcategory.trim()}] ${remarks}`
      : `[Subcategory: ${formValues.expenseSubcategory.trim()}]`
  }
  if (metaParts.length > 0) {
    const metaTag = `[Meta: ${metaParts.join(' | ')}]`
    remarks = remarks ? `${remarks} ${metaTag}` : metaTag
  }
  if (remarks.length > 500) {
    remarks = remarks.slice(0, 500)
  }

  let items
  if (Array.isArray(formValues.items) && formValues.items.length > 0 && formValues.calcMode !== 'rate') {
    items = formValues.items.map((it) => ({
      itemName: String(it.itemName || description).trim(),
      quantity: parseDecimal(it.quantity) || 1,
      unit: String(it.unit || formValues.unit || 'unit').trim(),
      unitPrice: parseDecimal(it.unitPrice),
      totalAmount: parseDecimal(it.totalAmount),
    }))
  } else if (formValues.calcMode === 'rate' && parseDecimal(formValues.quantity) > 0 && parseDecimal(formValues.rate) > 0) {
    const qty = parseDecimal(formValues.quantity)
    const unitPrice = parseDecimal(formValues.rate)
    items = [{
      itemName: description,
      quantity: qty,
      unit: String(formValues.unit || 'kg').trim(),
      unitPrice,
      totalAmount: amount,
    }]
  } else {
    items = [{
      itemName: description,
      quantity: 1,
      unit: String(formValues.unit || 'unit').trim(),
      unitPrice: amount,
      totalAmount: amount,
    }]
  }

  const payload = {
    expenseNo: (formValues.expenseNo ?? '').trim() || undefined,
    expenseDate,
    expenseCategory,
    categoryId: categoryId || undefined,
    farmer,
    farm,
    crop,
    supplier,
    description,
    amount,
    amountPaid: formValues.amountPaid !== undefined && formValues.amountPaid !== '' ? parseDecimal(formValues.amountPaid) : undefined,
    paymentMode: (formValues.paymentMode ?? '').trim() || undefined,
    referenceNo: (formValues.referenceNo ?? '').trim() || (formValues.paymentRef ?? '').trim() || undefined,
    remarks: remarks || undefined,
    status: formValues.status || 'Pending',
    items,
  }

  // Remove undefined keys
  Object.keys(payload).forEach((k) => { if (payload[k] === undefined) delete payload[k] })

  return payload
}

// ─── Summary computation helpers ─────────────────────────────────────────────

export function computeSummaryCards(allMetrics, paidMetrics, thisMonthMetrics, pendingMetrics, partialMetrics, overdueMetrics) {
  const totalExpenses = Number(allMetrics?.totalAmount ?? allMetrics?.metrics?.totalAmount ?? 0)
  const paidExpenses = Number(paidMetrics?.totalAmount ?? paidMetrics?.metrics?.totalAmount ?? 0)
  const thisMonth = Number(thisMonthMetrics?.totalAmount ?? thisMonthMetrics?.metrics?.totalAmount ?? 0)
  const pendingAmt = Number(pendingMetrics?.totalAmount ?? pendingMetrics?.metrics?.totalAmount ?? 0)
  const partialAmt = Number(partialMetrics?.totalAmount ?? partialMetrics?.metrics?.totalAmount ?? 0)
  const overdueAmt = Number(overdueMetrics?.totalAmount ?? overdueMetrics?.metrics?.totalAmount ?? 0)
  const pendingPayables = pendingAmt + partialAmt + overdueAmt
  return { totalExpenses, paidExpenses, pendingPayables, thisMonth }
}
