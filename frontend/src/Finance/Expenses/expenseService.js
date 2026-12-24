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

  const cleanDash = (v) => {
    if (v == null) return ''
    const s = String(v).trim()
    return s === '—' ? '' : s
  }

  const amount = Number(raw.amount ?? raw.totalAmount ?? 0)

  // Parse remarks metadata BEFORE deriving status so [Meta: Due=...] is available for Overdue detection
  const expenseDateRaw = raw.expenseDate ?? raw.date ?? ''
  const expenseDateIso = expenseDateRaw ? expenseDateRaw.slice(0, 10) : ''

  let expenseSubcategory = cleanDash(raw.expenseSubcategory)
  let cleanRemarks = cleanDash(raw.remarks)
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
  cleanRemarks = cleanDash(cleanRemarks)

  // Compute amountPaid from explicit API field or payments[]; never fabricate a 50% estimate
  let amountPaid = null
  const rawStatus = (raw.status ?? '').toLowerCase()
  if (raw.amountPaid != null && Number.isFinite(Number(raw.amountPaid))) {
    amountPaid = Number(raw.amountPaid)
  } else if (Array.isArray(raw.payments) && raw.payments.length > 0) {
    amountPaid = raw.payments.reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
  } else if (rawStatus === 'paid') {
    amountPaid = amount
  } else if (rawStatus === 'partially paid' || rawStatus === 'partial') {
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

  const resolvedDueDate = raw.dueDate ? String(raw.dueDate).slice(0, 10) : cleanDash(meta.Due)

  // Derive status
  let status = raw.status ?? ''
  if (rawStatus === 'cancelled') {
    status = 'Cancelled'
  } else if (pendingAmount != null && pendingAmount <= 0) {
    status = 'Paid'
  } else if ((amountPaid != null && amountPaid > 0) || rawStatus === 'partially paid' || rawStatus === 'partial') {
    status = 'Partially Paid'
  } else if ((resolvedDueDate && resolvedDueDate < localDate()) || rawStatus === 'overdue') {
    status = 'Overdue'
  } else {
    status = 'Pending'
  }

  const items = Array.isArray(raw.items) ? raw.items : []
  const firstItem = items[0] || null
  const calcMode = meta.Mode || (firstItem && Number(firstItem.quantity) > 0 && Number(firstItem.unitPrice) > 0 && !(Number(firstItem.quantity) === 1 && Number(firstItem.unitPrice) === amount) ? 'rate' : 'direct')

  return {
    ...raw,
    id: raw.id,
    expenseNo: cleanDash(raw.expenseNo ?? raw.voucherNo),
    expenseDateRaw,
    expenseDate: expenseDateIso,
    expenseDateDisplay: formatDate(expenseDateIso),
    expenseCategory: cleanDash(raw.expenseCategory ?? raw.expenseCategoryName ?? raw.categoryName),
    expenseSubcategory,
    categoryId: raw.categoryId ?? null,
    supplier: cleanDash(typeof raw.supplier === 'object' ? (raw.supplier?.supplierName ?? raw.supplier?.name) : raw.supplier),
    farmer: cleanDash(typeof raw.farmer === 'object' ? raw.farmer?.name : raw.farmer),
    farm: cleanDash(typeof raw.farm === 'object' ? (raw.farm?.farmName ?? raw.farm?.name) : raw.farm),
    crop: cleanDash(typeof raw.crop === 'object' ? (raw.crop?.cropName ?? raw.crop?.name) : raw.crop),
    fieldParcel: cleanDash(raw.fieldParcel ?? meta.Parcel),
    season: cleanDash(raw.season ?? meta.Season),
    invoiceNo: cleanDash(raw.invoiceNo ?? meta.Inv),
    invoiceDate: raw.invoiceDate ? String(raw.invoiceDate).slice(0, 10) : cleanDash(meta.InvDate),
    supplierRef: cleanDash(raw.supplierRef ?? meta.SupRef),
    dueDate: resolvedDueDate,
    receiptAttachmentUrl: cleanDash(raw.receiptAttachmentUrl ?? raw.attachmentUrl),
    bankCash: cleanDash(raw.bankCash ?? raw.bankOrCash ?? raw.bankAccount ?? meta.Bank),
    paymentRef: cleanDash(raw.paymentRef ?? meta.PayRef),
    calcMode,
    discount: (raw.discount != null && Number(raw.discount) !== 0) ? String(raw.discount) : (cleanDash(meta.Disc) || '0'),
    taxPercent: (raw.taxPercent != null && Number(raw.taxPercent) !== 0) ? String(raw.taxPercent) : (cleanDash(meta.Tax) || '0'),
    otherCharges: (raw.otherCharges != null && Number(raw.otherCharges) !== 0) ? String(raw.otherCharges) : (cleanDash(meta.Other) || '0'),
    description: cleanDash(raw.description ?? raw.particulars),
    amount,
    amountDisplay: raw.formattedAmount ?? formatCurrency(amount),
    amountPaid,
    amountPaidDisplay: amountPaid == null ? '—' : formatCurrency(amountPaid),
    pendingAmount,
    pendingAmountDisplay: pendingAmount == null ? '—' : formatCurrency(pendingAmount),
    status,
    paymentMode: cleanDash(raw.paymentMode ?? raw.paymentMethod),
    referenceNo: cleanDash(raw.referenceNo ?? raw.referenceNumber),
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

function toExpenseFallbackParams(params = {}) {
  const out = { ...params }
  if (out.fromDate && !out.startDate) {
    out.startDate = out.fromDate
  }
  if (out.toDate && !out.endDate) {
    out.endDate = out.toDate
  }
  delete out.fromDate
  delete out.toDate
  return out
}

export async function getExpenseReport(reportType, params = {}) {
  const spec = EXPENSE_REPORT_ENDPOINTS[reportType]
  if (!spec) {
    const listRes = await listExpenses({ ...toExpenseFallbackParams(params), pageSize: 500 })
    const rows = Array.isArray(listRes?.data) ? listRes.data : (Array.isArray(listRes) ? listRes : [])
    return { data: rows, items: rows, clientGenerated: true, reportType, exportKey: null }
  }
  const response = await api.get(spec.path, { ...cfg(), params })
  return { ...unwrap(response.data), exportKey: spec.exportKey }
}

export async function exportExpenseReportCsv(reportType, params = {}) {
  const spec = EXPENSE_REPORT_ENDPOINTS[reportType]
  const url = spec ? `/api/Reports/export/${spec.exportKey}` : `${ROOT}/export/csv`
  const queryParams = spec ? params : toExpenseFallbackParams(params)
  const response = await api.get(url, { ...cfg(), params: queryParams, responseType: 'blob' })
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

export async function recordExpensePayment(id, payload) {
  const response = await api.post(`${ROOT}/${encodeURIComponent(id)}/payments`, payload, cfg())
  return unwrap(response.data)
}

export async function uploadExpenseAttachment(id, file) {
  const formData = new FormData()
  formData.append('file', file)
  const response = await api.post(`${ROOT}/${encodeURIComponent(id)}/attachment`, formData, {
    ...cfg(),
    headers: { 'Content-Type': undefined },
  })
  return unwrap(response.data)
}

export async function downloadExpenseAttachment(id) {
  return api.get(`${ROOT}/${encodeURIComponent(id)}/attachment`, {
    ...cfg(),
    responseType: 'blob',
  })
}

export async function listExpenseCategories(options = {}) {
  const includeInactive = Boolean(options?.includeInactive)
  try {
    const requestCfg = includeInactive ? { ...cfg(), params: { activeOnly: false } } : cfg()
    const response = await api.get(CAT_ROOT, requestCfg)
    const rows = list(response.data, 'Expense categories')
    const filtered = includeInactive
      ? rows
      : rows.filter((r) => r?.isActive !== false && String(r?.status || '').toLowerCase() !== 'inactive')
    return filtered
      .map((r) => ({
        id: r.id ?? null,
        name: r.name ?? r.categoryName ?? '',
        code: r.code ?? '',
        description: r.description ?? '',
        isActive: r.isActive !== false,
        status: r.isActive === false ? 'Inactive' : 'Active',
        expenseCount: r.expenseCount ?? 0,
      }))
      .filter((r) => r.name)
  } catch (err) {
    if (options?.throwOnError) throw err
    return []
  }
}

export async function createExpenseCategory(values) {
  const name = String(values?.name ?? '').trim()
  if (!name) throw new Error('Category name is required.')
  const code = String(values?.code ?? '').trim()
  const description = String(values?.description ?? '').trim()
  const payload = {
    name,
    isActive: values?.isActive !== false,
  }
  if (code) payload.code = code
  if (description) payload.description = description
  const response = await api.post(CAT_ROOT, payload, cfg())
  return unwrap(response.data)
}

export async function updateExpenseCategory(id, values) {
  if (id == null) throw new Error('Category ID is required.')
  const payload = {}
  if (values?.name !== undefined) {
    const name = String(values.name).trim()
    if (!name) throw new Error('Category name is required.')
    payload.name = name
  }
  if (values?.code !== undefined) {
    const code = String(values.code).trim()
    if (code) payload.code = code
  }
  if (values?.description !== undefined) {
    payload.description = String(values.description).trim()
  }
  if (values?.isActive !== undefined) {
    payload.isActive = Boolean(values.isActive)
  }
  const response = await api.put(`${CAT_ROOT}/${encodeURIComponent(id)}`, payload, cfg())
  return unwrap(response.data)
}

export async function deleteExpenseCategory(id) {
  if (id == null) throw new Error('Category ID is required.')
  const response = await api.delete(`${CAT_ROOT}/${encodeURIComponent(id)}`, cfg())
  return unwrap(response.data)
}

export async function listExpenseBankAccounts() {
  try {
    const response = await api.get('/api/BankAccounts', cfg())
    return list(response.data, 'BankAccounts')
      .filter((r) => r?.isActive !== false && String(r?.status || '').toLowerCase() !== 'inactive')
      .map((r) => ({
        id: r.bankAccountId ?? r.id,
        name: r.accountName ?? r.bankName ?? r.name ?? `Bank #${r.bankAccountId ?? r.id}`,
        accountNumber: r.accountNumber ?? '',
      }))
      .filter((r) => r.id != null)
  } catch {
    return []
  }
}

export async function listExpenseCashAccounts() {
  try {
    const response = await api.get('/api/CashAccounts', cfg())
    return list(response.data, 'CashAccounts')
      .filter((r) => r?.isActive !== false && String(r?.status || '').toLowerCase() !== 'inactive')
      .map((r) => ({
        id: r.cashAccountId ?? r.id,
        name: r.accountName ?? r.cashAccountName ?? r.name ?? `Cash #${r.cashAccountId ?? r.id}`,
      }))
      .filter((r) => r.id != null)
  } catch {
    return []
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

export function buildExpensePayload(formValues, categories = [], farmers = []) {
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

  const rawDate = (formValues.expenseDate || localDate()).trim()
  const expenseDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? `${rawDate}T00:00:00.000Z` : isoDateTime(rawDate)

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
    ['Qty', formValues.calcMode === 'rate' && formValues.quantity ? formValues.quantity : ''],
    ['Rate', formValues.calcMode === 'rate' && formValues.rate ? formValues.rate : ''],
    ['Disc', formValues.discount && Number(formValues.discount) !== 0 ? formValues.discount : ''],
    ['Tax', formValues.taxPercent && Number(formValues.taxPercent) !== 0 ? formValues.taxPercent : ''],
    ['Other', formValues.otherCharges && Number(formValues.otherCharges) !== 0 ? formValues.otherCharges : ''],
  ]
    .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
    .map(([k, val]) => `${k}=${String(val).replace(/[[\]|]/g, ' ').trim()}`)

  const subcatTag = formValues.expenseSubcategory?.trim()
    ? `[Subcategory: ${formValues.expenseSubcategory.trim()}]`
    : ''
  const metaTag = metaParts.length > 0 ? `[Meta: ${metaParts.join(' | ')}]` : ''
  const prefix = subcatTag ? `${subcatTag} ` : ''
  const suffix = metaTag ? ` ${metaTag}` : ''
  const maxBodyLen = Math.max(0, 500 - prefix.length - suffix.length)
  const body = (formValues.remarks ?? '').trim().slice(0, maxBodyLen)
  let remarks = [subcatTag, body, metaTag].filter(Boolean).join(' ').trim()
  if (remarks.length > 500) {
    remarks = metaTag ? metaTag.slice(0, 500) : remarks.slice(0, 500)
  }

  const discount = Math.max(0, Math.round(parseDecimal(formValues.discount) * 100) / 100)
  const taxPercent = Math.max(0, Math.round(parseDecimal(formValues.taxPercent) * 100) / 100)
  const explicitTaxAmount = formValues.taxAmount != null && formValues.taxAmount !== ''
    ? Math.max(0, Math.round(parseDecimal(formValues.taxAmount) * 100) / 100)
    : 0
  const otherCharges = Math.max(0, Math.round(parseDecimal(formValues.otherCharges) * 100) / 100)

  const computeEffectiveTax = (itemsSum) => (
    explicitTaxAmount > 0
      ? explicitTaxAmount
      : (taxPercent > 0 ? Math.round(Math.max(0, itemsSum - discount) * (taxPercent / 100) * 100) / 100 : 0)
  )

  let items
  let grossAmount
  if (Array.isArray(formValues.items) && formValues.items.length > 0) {
    const validRows = formValues.items
      .filter((it) => (it.itemName ?? '').trim() && parseDecimal(it.quantity) > 0 && parseDecimal(it.unitPrice) >= 0)
      .map((it) => {
        const q = parseDecimal(it.quantity)
        const p = parseDecimal(it.unitPrice)
        return {
          itemName: String(it.itemName).trim(),
          quantity: q,
          unit: String(it.unit || 'kg').trim(),
          unitPrice: p,
          totalAmount: Math.round(q * p * 100) / 100,
        }
      })
    const sumRows = Math.round(validRows.reduce((s, r) => s + r.totalAmount, 0) * 100) / 100
    const expectedNet = Math.round((sumRows - discount + computeEffectiveTax(sumRows) + otherCharges) * 100) / 100
    if (validRows.length > 0 && Math.abs(expectedNet - amount) <= 0.05) {
      items = validRows
      grossAmount = sumRows
    }
  } else if (formValues.calcMode === 'rate' && parseDecimal(formValues.quantity) > 0 && parseDecimal(formValues.rate) > 0) {
    const qty = parseDecimal(formValues.quantity)
    const unitPrice = parseDecimal(formValues.rate)
    const lineTotal = Math.round(qty * unitPrice * 100) / 100
    const expectedNet = Math.round((lineTotal - discount + computeEffectiveTax(lineTotal) + otherCharges) * 100) / 100
    if (Math.abs(expectedNet - amount) <= 0.05) {
      items = [{
        itemName: description,
        quantity: qty,
        unit: String(formValues.unit || 'kg').trim(),
        unitPrice,
        totalAmount: lineTotal,
      }]
      grossAmount = lineTotal
    }
  } else {
    const directAmt = Math.round((parseDecimal(formValues.directAmount) || amount) * 100) / 100
    const expectedNet = Math.round((directAmt - discount + computeEffectiveTax(directAmt) + otherCharges) * 100) / 100
    if (Math.abs(expectedNet - amount) <= 0.05) {
      items = [{
        itemName: description,
        quantity: 1,
        unit: String(formValues.unit || 'unit').trim(),
        unitPrice: directAmt,
        totalAmount: directAmt,
      }]
      grossAmount = directAmt
    }
  }

  const taxAmount = computeEffectiveTax(grossAmount ?? amount)

  const status = formValues.status || 'Pending'
  const statusLower = status.toLowerCase()
  const isUnpaidStatus = statusLower === 'pending' || statusLower === 'overdue' || statusLower === 'cancelled'
  const resolvedAmountPaid = isUnpaidStatus
    ? 0
    : statusLower === 'paid'
      ? amount
      : (formValues.amountPaid !== undefined && formValues.amountPaid !== '' ? parseDecimal(formValues.amountPaid) : undefined)

  const matchedFarmer = farmers.find((f) => f.name === farmer || String(f.id) === farmer)
  const farmerId = formValues.farmerId ?? matchedFarmer?.id ?? undefined
  const bankAccountId = formValues.bankAccountId != null && formValues.bankAccountId !== '' ? Number(formValues.bankAccountId) : undefined
  const cashAccountId = bankAccountId == null && formValues.cashAccountId != null && formValues.cashAccountId !== '' ? Number(formValues.cashAccountId) : undefined

  const payload = {
    expenseNo: (formValues.expenseNo ?? '').trim() || undefined,
    expenseDate,
    expenseCategory,
    categoryId: categoryId || undefined,
    farmerId,
    farmer,
    farm,
    crop,
    supplier,
    description,
    amount,
    grossAmount: grossAmount ?? undefined,
    discount,
    taxPercent,
    taxAmount,
    otherCharges,
    amountPaid: resolvedAmountPaid,
    paymentMode: (formValues.paymentMode ?? '').trim() || undefined,
    bankAccountId,
    cashAccountId,
    bankOrCash: (formValues.bankCash ?? '').trim() || undefined,
    referenceNo: (formValues.referenceNo ?? '').trim() || (formValues.paymentRef ?? '').trim() || undefined,
    subcategory: (formValues.expenseSubcategory ?? '').trim() || undefined,
    fieldParcel: (formValues.fieldParcel ?? '').trim() || undefined,
    season: (formValues.season ?? '').trim() || undefined,
    invoiceNo: (formValues.invoiceNo ?? '').trim() || undefined,
    invoiceDate: formValues.invoiceDate ? isoDateTime(formValues.invoiceDate) : undefined,
    supplierRef: (formValues.supplierRef ?? '').trim() || undefined,
    dueDate: formValues.dueDate ? isoDateTime(formValues.dueDate) : undefined,
    remarks: remarks || undefined,
    status,
    items,
  }

  // Remove undefined keys
  Object.keys(payload).forEach((k) => { if (payload[k] === undefined) delete payload[k] })

  return payload
}

// ─── Summary computation helpers ─────────────────────────────────────────────

export function computeSummaryCards(allMetrics, paidMetrics, thisMonthMetrics, pendingMetrics, partialMetrics, overdueMetrics) {
  const totalExpenses = Number(allMetrics?.totalAmount ?? allMetrics?.metrics?.totalAmount ?? 0)
  const summaryNode = allMetrics?.metrics ?? allMetrics

  // Prefer authoritative single-request fields from GET /api/expenses/summary when present
  const hasDirectSummary =
    summaryNode != null &&
    (summaryNode.paidAmount != null || summaryNode.pendingPayables != null || summaryNode.thisMonthAmount != null)

  if (hasDirectSummary) {
    const paidExpenses = Math.round(Number(summaryNode.paidAmount ?? 0) * 100) / 100
    const pendingPayables = Math.round(Number(summaryNode.pendingPayables ?? 0) * 100) / 100
    const thisMonth = Math.round(Number(summaryNode.thisMonthAmount ?? 0) * 100) / 100
    return { totalExpenses, paidExpenses, pendingPayables, thisMonth }
  }

  const basePaid = Number(paidMetrics?.totalAmount ?? paidMetrics?.metrics?.totalAmount ?? 0)
  const thisMonth = Number(thisMonthMetrics?.totalAmount ?? thisMonthMetrics?.metrics?.totalAmount ?? 0)
  const pendingAmt = Number(pendingMetrics?.totalAmount ?? pendingMetrics?.metrics?.totalAmount ?? 0)
  const overdueAmt = Number(overdueMetrics?.totalAmount ?? overdueMetrics?.metrics?.totalAmount ?? 0)

  const partialRows = Array.isArray(partialMetrics?.data)
    ? partialMetrics.data
    : (Array.isArray(partialMetrics?.items) ? partialMetrics.items : null)
  let partialPaidSum = 0
  let partialPendingSum = Number(partialMetrics?.totalAmount ?? partialMetrics?.metrics?.totalAmount ?? 0)
  if (partialRows && partialRows.length > 0) {
    partialPaidSum = partialRows.reduce((s, r) => s + Number(r.amountPaid ?? 0), 0)
    partialPendingSum = partialRows.reduce(
      (s, r) => s + Math.max(0, Number(r.amount ?? r.totalAmount ?? 0) - Number(r.amountPaid ?? 0)),
      0
    )
  }

  const paidExpenses = Math.round((basePaid + partialPaidSum) * 100) / 100
  const pendingPayables = Math.round((pendingAmt + partialPendingSum + overdueAmt) * 100) / 100
  return { totalExpenses, paidExpenses, pendingPayables, thisMonth }
}
