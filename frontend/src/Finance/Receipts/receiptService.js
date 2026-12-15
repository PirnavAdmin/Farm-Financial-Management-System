import api from '../../services/api.js'
import { salesService } from '../../services/salesService.js'

// ─── Constants ────────────────────────────────────────────────────────────────

export const RECEIPT_PURPOSES = [
  'Paddy Sales Collection',
  'Maize Sales Collection',
  'Cotton Sales Collection',
  'Fruits & Vegetables Sales',
  'Dairy & Livestock Sales',
  'Agricultural By-product Sales',
  'Equipment Rental Income',
  'Agricultural Service Income',
  'Advance Customer Collection',
  'Outstanding Invoice Settlement',
  'Other Farm Income',
]

export const PAYER_TYPES = [
  'Wholesale Buyer / Trader',
  'Retail Customer',
  'Agricultural Cooperative / Mandi',
  'Food Processing Company',
  'Tenant Farmer',
  'Other Payer',
]

export const COLLECTION_MODES = [
  'Bank Transfer',
  'Cash',
  'UPI',
  'NEFT',
  'RTGS',
  'IMPS',
  'Cheque',
  'Demand Draft',
  'Other',
]

export const RECEIPT_STATUSES = [
  'Completed',
  'Pending',
  'Processing',
  'Failed',
  'Cancelled',
]

export const SEASONS = [
  'Kharif (Monsoon)',
  'Rabi (Winter)',
  'Zaid (Summer)',
  'Annual / Perennial',
  'Off-Season Greenhouse',
]

// ─── Format & Date Helpers ───────────────────────────────────────────────────

export function localDate() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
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
    if (!Number.isNaN(d.getTime())) {
      return `${String(d.getDate()).padStart(2, '0')} ${d.toLocaleString('en-IN', { month: 'short' })} ${d.getFullYear()}`
    }
  }
  return String(val)
}

export function parseDecimal(val) {
  const n = Number(String(val ?? '').replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

// ─── Normalizer ──────────────────────────────────────────────────────────────

export function normalizeReceipt(raw) {
  if (!raw || typeof raw !== 'object' || raw.id == null) {
    throw new Error('The Receipt record is invalid or has no ID.')
  }

  const amount = Number(raw.amount ?? raw.paymentAmount ?? raw.receivedAmount ?? 0)
  const discount = Number(raw.discount ?? 0)
  const otherCharges = Number(raw.otherCharges ?? 0)
  const finalAmount = Math.max(0, Math.round((amount - discount + otherCharges) * 100) / 100)

  const dateRaw = raw.receiptDate ?? raw.paymentDate ?? raw.date ?? raw.createdAt ?? ''
  const dateIso = dateRaw ? String(dateRaw).slice(0, 10) : localDate()

  const rawStatus = String(raw.status || 'Completed').trim()
  const status = ({
    completed: 'Completed',
    paid: 'Completed',
    received: 'Completed',
    success: 'Completed',
    pending: 'Pending',
    processing: 'Processing',
    failed: 'Failed',
    cancelled: 'Cancelled',
    canceled: 'Cancelled',
  })[rawStatus.toLowerCase()] || rawStatus || 'Completed'

  return {
    ...raw,
    id: raw.id,
    receiptNo: raw.receiptNo ?? raw.paymentNo ?? `REC-${String(raw.id).padStart(4, '0')}`,
    receiptDate: dateIso,
    receiptDateDisplay: formatDate(dateIso),
    purpose: raw.purpose ?? (raw.salesNo || raw.saleId ? 'Paddy Sales Collection' : 'Crop Sales'),
    category: raw.category ?? raw.incomeCategory ?? 'Crop Sales',
    payerType: raw.payerType ?? (raw.buyerId || raw.buyer ? 'Wholesale Buyer / Trader' : 'Retail Customer'),
    payerName: raw.payerName ?? raw.buyer ?? raw.from ?? raw.customer ?? 'Customer / Buyer',
    contactInfo: raw.contactInfo ?? raw.mobile ?? '',
    farm: raw.farm ?? raw.farmName ?? '',
    fieldParcel: raw.fieldParcel ?? '',
    crop: raw.crop ?? raw.cropName ?? '',
    season: raw.season ?? '',
    refType: raw.refType ?? (raw.salesNo || raw.saleId ? 'Sales Invoice' : raw.incomeNo ? 'Income Record' : 'None'),
    refNo: raw.refNo ?? raw.salesNo ?? raw.referenceNo ?? '',
    originalAmount: Number(raw.originalAmount ?? amount),
    outstandingAmount: Number(raw.outstandingAmount ?? 0),
    amount,
    amountDisplay: formatCurrency(amount),
    discount,
    otherCharges,
    finalAmount,
    finalAmountDisplay: formatCurrency(finalAmount),
    collectionMode: raw.collectionMode ?? raw.paymentMode ?? 'Bank Transfer',
    bankAccount: raw.bankAccount ?? raw.bankOrCash ?? '',
    transactionRef: raw.transactionRef ?? raw.referenceNo ?? '',
    chequeNo: raw.chequeNo ?? '',
    chequeDate: raw.chequeDate ? String(raw.chequeDate).slice(0, 10) : '',
    remarks: raw.remarks ?? raw.notes ?? '',
    status,
    createdAt: raw.createdAt || dateIso,
  }
}

// ─── API Payload & Query Helpers ──────────────────────────────────────────────

function buildReceiptQueryParams(filters = {}) {
  const params = {}
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.status && filters.status !== 'All') params.status = filters.status
  if (filters.startDate) params.startDate = filters.startDate
  if (filters.endDate) params.endDate = filters.endDate
  if (filters.purpose && filters.purpose !== 'All Purposes') params.purpose = filters.purpose
  if (filters.payerType && filters.payerType !== 'All Payers') params.payerType = filters.payerType
  if (filters.collectionMode && filters.collectionMode !== 'All Modes') params.collectionMode = filters.collectionMode
  if (filters.farm?.trim()) params.farm = filters.farm.trim()
  if (filters.crop?.trim()) params.crop = filters.crop.trim()
  if (filters.season?.trim()) params.season = filters.season.trim()
  if (filters.sortBy) params.sortBy = filters.sortBy
  if (typeof filters.sortDescending === 'boolean') params.sortDescending = filters.sortDescending
  if (filters.reportType) params.reportType = filters.reportType
  if (filters.page) params.page = filters.page
  if (filters.pageSize) params.pageSize = filters.pageSize
  return params
}

function buildReceiptPayload(formValues, amount, discount, otherCharges) {
  const purpose = formValues.purpose?.trim() || 'Crop Sales'
  const payerName = (formValues.payerName ?? formValues.from ?? '').trim()
  const refNo = (formValues.refNo ?? formValues.reference ?? '').trim()
  const mode = (formValues.collectionMode ?? formValues.paymentMode ?? 'Bank Transfer').trim()
  const orig = parseDecimal(formValues.originalAmount)

  return {
    receiptNo: formValues.receiptNo?.trim() || null,
    receiptDate: formValues.receiptDate || localDate(),
    date: formValues.receiptDate || localDate(),
    purpose,
    category: formValues.category?.trim() || purpose,
    payerType: formValues.payerType || 'Wholesale Buyer / Trader',
    payerName,
    from: payerName,
    contactInfo: formValues.contactInfo?.trim() || null,
    farm: formValues.farm?.trim() || null,
    fieldParcel: formValues.fieldParcel?.trim() || null,
    crop: formValues.crop?.trim() || null,
    season: formValues.season?.trim() || null,
    refType: formValues.refType || 'None',
    refNo: refNo || null,
    reference: refNo || null,
    originalAmount: orig > 0 ? orig : amount,
    outstandingAmount: Math.max(0, parseDecimal(formValues.outstandingAmount)),
    amount,
    discount,
    otherCharges,
    collectionMode: mode,
    paymentMode: mode,
    bankAccountId: formValues.bankAccountId ? Number(formValues.bankAccountId) : null,
    cashAccountId: formValues.cashAccountId ? Number(formValues.cashAccountId) : null,
    bankAccount: formValues.bankAccount?.trim() || null,
    transactionRef: formValues.transactionRef?.trim() || null,
    chequeNo: formValues.chequeNo?.trim() || null,
    chequeDate: formValues.chequeDate?.trim() || null,
    buyerId: formValues.buyerId ? Number(formValues.buyerId) : null,
    saleId: formValues.saleId ? Number(formValues.saleId) : null,
    remarks: formValues.remarks?.trim() || null,
    status: formValues.status || 'Completed',
  }
}

// ─── API & Data Services ─────────────────────────────────────────────────────

export async function listReceipts(filters = {}) {
  const params = buildReceiptQueryParams(filters)
  try {
    const res = await api.get('/api/receipts', { params })
    const rawList = Array.isArray(res.data) ? res.data : (res.data?.data ?? res.data?.items ?? [])
    return rawList.map(normalizeReceipt)
  } catch (err) {
    throw new Error(err?.friendlyMessage || err?.message || 'Unable to connect to Receipts service.')
  }
}

function readTotalCountHeader(headers) {
  if (!headers) return null
  const raw = typeof headers.get === 'function'
    ? headers.get('x-total-count')
    : (headers['x-total-count'] ?? headers['X-Total-Count'])
  if (raw == null || raw === '') return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

export async function listReceiptsPaged(filters = {}) {
  const params = buildReceiptQueryParams(filters)
  try {
    const res = await api.get('/api/receipts', { params })
    const isArray = Array.isArray(res.data)
    const rawList = isArray ? res.data : (res.data?.data ?? res.data?.items ?? [])
    const items = rawList.map(normalizeReceipt)
    const hasTotalHeader = res.headers?.['x-total-count'] != null && res.headers?.['x-total-count'] !== ''
    const headerTotal = hasTotalHeader ? Number(res.headers['x-total-count']) : NaN
    const totalCount = isArray
      ? (Number.isFinite(headerTotal) && (headerTotal > 0 || items.length === 0) ? headerTotal : items.length)
      : Number(res.data?.totalCount ?? res.data?.total ?? items.length)
    return {
      items,
      totalCount: Number.isFinite(totalCount) ? totalCount : items.length,
      isServerPaged: (isArray && Number.isFinite(headerTotal)) || (!isArray && (res.data?.totalCount != null || res.data?.total != null)),
    }
  } catch (err) {
    throw new Error(err?.friendlyMessage || err?.message || 'Unable to connect to Receipts service.')
  }
}

export async function getReceiptById(id) {
  const res = await api.get(`/api/receipts/${id}`)
  return normalizeReceipt(res.data)
}

export async function updateReceiptStatus(id, status) {
  try {
    const res = await api.patch(`/api/receipts/${id}/status`, { status })
    return normalizeReceipt(res.data)
  } catch (err) {
    throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to update receipt status.')
  }
}

export async function getReceiptVoucher(id) {
  const res = await api.get(`/api/receipts/${id}/voucher`)
  return res.data
}

export async function getReceiptSummary(filters = {}) {
  const params = buildReceiptQueryParams(filters)
  const res = await api.get('/api/receipts/summary', { params })
  return res.data
}

export async function getReceiptReport(reportType = 'summary', filters = {}) {
  const params = buildReceiptQueryParams(filters)
  const res = await api.get(`/api/receipts/reports/${encodeURIComponent(reportType)}`, { params })
  return res.data
}

export async function exportReceiptsCsv(filters = {}) {
  const params = buildReceiptQueryParams(filters)
  const res = await api.get('/api/receipts/export/csv', { params, responseType: 'blob' })
  return res.data
}

export async function getNextReceiptNo(existingRecords = []) {
  try {
    const res = await api.get('/api/receipts/next-number')
    if (res.data?.nextNumber) return res.data.nextNumber
  } catch {
    // Fallback to sequential calculation from existingRecords
  }
  const current = Array.isArray(existingRecords) ? existingRecords : []
  const year = new Date().getFullYear()
  const prefix = `REC-${year}-`
  let maxNum = 0
  current.forEach((r) => {
    if (r.receiptNo && r.receiptNo.startsWith(prefix)) {
      const numPart = parseInt(r.receiptNo.replace(prefix, ''), 10)
      if (!Number.isNaN(numPart) && numPart > maxNum) maxNum = numPart
    }
  })
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`
}

function validateReceiptForm(formValues) {
  const amount = parseDecimal(formValues.amount)
  if (amount <= 0) throw new Error('Receipt amount must be greater than zero.')
  if (!formValues.receiptDate) throw new Error('Receipt date is required.')
  if (!formValues.purpose?.trim()) throw new Error('Receipt purpose is required.')
  if (!formValues.payerName?.trim()) throw new Error('Customer / Payer name is required.')
  if (!formValues.collectionMode?.trim()) throw new Error('Collection method is required.')
  if (!formValues.bankAccount?.trim() && !(Number(formValues.bankAccountId) > 0) && !(Number(formValues.cashAccountId) > 0)) {
    throw new Error('Bank / Cash account is required.')
  }
  if (formValues.collectionMode === 'Cheque' && !formValues.chequeNo?.trim()) {
    throw new Error('Cheque number is required for Cheque payment mode.')
  }

  const rawDiscount = parseDecimal(formValues.discount)
  const rawOtherCharges = parseDecimal(formValues.otherCharges)
  const rawOutstanding = parseDecimal(formValues.outstandingAmount)
  if (rawDiscount < 0) throw new Error('Discount cannot be negative.')
  if (rawOtherCharges < 0) throw new Error('Other charges cannot be negative.')
  if (rawOutstanding < 0) throw new Error('Outstanding receivable cannot be negative.')

  const discount = Math.max(0, rawDiscount)
  const otherCharges = Math.max(0, rawOtherCharges)
  const finalAmount = Math.max(0, Math.round((amount + otherCharges - discount) * 100) / 100)
  if (finalAmount <= 0) {
    throw new Error('Total net collection must be greater than zero.')
  }
  if (formValues.refType && formValues.refType !== 'None' && rawOutstanding > 0 && finalAmount > rawOutstanding) {
    throw new Error('Receipt amount cannot exceed the outstanding receivable balance.')
  }

  return { amount, discount, otherCharges }
}

export async function createReceipt(formValues, existingRecords = []) {
  const { amount, discount, otherCharges } = validateReceiptForm(formValues)

  if (Array.isArray(existingRecords) && existingRecords.length > 0) {
    const rNo = formValues.receiptNo?.trim().toLowerCase()
    const txnRef = formValues.transactionRef?.trim().toLowerCase()
    if (rNo && existingRecords.some((r) => String(r.receiptNo || '').trim().toLowerCase() === rNo)) {
      throw new Error(`Duplicate receipt number "${formValues.receiptNo}" already exists.`)
    }
    if (txnRef && existingRecords.some((r) => r.status !== 'Cancelled' && String(r.transactionRef || '').trim().toLowerCase() === txnRef)) {
      throw new Error(`Duplicate transaction reference "${formValues.transactionRef}" already exists.`)
    }
  }

  const payload = buildReceiptPayload(formValues, amount, discount, otherCharges)

  try {
    const res = await api.post('/api/receipts', payload)
    return normalizeReceipt(res.data)
  } catch (err) {
    if (err.response) {
      throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to record receipt.')
    }
    throw new Error(err.friendlyMessage || err.message || 'Unable to connect to backend API to save receipt.')
  }
}

export async function updateReceipt(id, formValues) {
  const { amount, discount, otherCharges } = validateReceiptForm(formValues)
  const payload = {
    id: Number(id),
    ...buildReceiptPayload(formValues, amount, discount, otherCharges),
  }

  try {
    const res = await api.put(`/api/receipts/${id}`, payload)
    return normalizeReceipt(res.data)
  } catch (err) {
    if (err.response) {
      throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to update receipt.')
    }
    throw new Error(err.friendlyMessage || 'Unable to connect to backend API to update receipt.')
  }
}

export async function deleteReceipt(id) {
  try {
    await api.delete(`/api/receipts/${id}`)
    return { success: true }
  } catch (err) {
    throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to delete receipt.')
  }
}

export async function cancelReceipt(id, reason = 'Receipt cancelled or reversed') {
  try {
    const res = await api.post(`/api/receipts/${id}/cancel`, { reason })
    return normalizeReceipt(res.data)
  } catch (err) {
    throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to cancel receipt.')
  }
}

// ─── Reference Data Loaders ───────────────────────────────────────────────────

const INACTIVE_ACCOUNT_STATUSES = new Set(['inactive', 'closed'])

function isActiveAccount(acc) {
  return !INACTIVE_ACCOUNT_STATUSES.has(String(acc?.status || '').trim().toLowerCase())
}

export async function listReceiptBuyers() {
  try {
    const buyers = await salesService.getBuyers()
    return Array.isArray(buyers)
      ? buyers.map((b) => ({
          id: b.id ?? b.buyerId,
          name: b.buyerName ?? b.name ?? '',
          mobile: b.mobile ?? '',
          outstanding: Number(b.outstandingBalance ?? 0),
        })).filter((b) => b.name)
      : []
  } catch {
    return []
  }
}

export async function listReceiptBankAccounts() {
  const [bankRes, cashRes] = await Promise.allSettled([
    api.get('/api/BankAccounts'),
    api.get('/api/CashAccounts'),
  ])

  const accounts = []

  if (bankRes.status === 'fulfilled') {
    const bankData = Array.isArray(bankRes.value.data) ? bankRes.value.data : (bankRes.value.data?.data ?? [])
    if (Array.isArray(bankData)) {
      bankData.filter(isActiveAccount).forEach((a) => {
        const name = a.accountName || a.bankName
        if (!name) return
        accounts.push({
          id: a.id,
          accountType: 'bank',
          key: `bank:${a.id}`,
          name,
          bankName: a.bankName || '',
          currentBalance: Number(a.currentBalance ?? 0),
        })
      })
    }
  }

  if (cashRes.status === 'fulfilled') {
    const cashData = Array.isArray(cashRes.value.data) ? cashRes.value.data : (cashRes.value.data?.data ?? [])
    if (Array.isArray(cashData)) {
      cashData.filter(isActiveAccount).forEach((c) => {
        const name = c.accountName
        if (!name) return
        accounts.push({
          id: c.id,
          accountType: 'cash',
          key: `cash:${c.id}`,
          name,
          bankName: '',
          currentBalance: Number(c.currentBalance ?? 0),
        })
      })
    }
  }

  return accounts
}

export async function listReceiptFarms() {
  try {
    const res = await api.get('/api/Farms')
    const list = res.data?.data ?? res.data?.items ?? res.data ?? []
    return Array.isArray(list) ? list.map((f) => ({ id: f.id, name: f.name ?? f.farmName ?? '' })).filter((f) => f.name) : []
  } catch {
    return []
  }
}

export async function listReceiptCrops() {
  try {
    const res = await api.get('/api/Crop')
    const list = res.data?.data ?? res.data?.items ?? res.data ?? []
    return Array.isArray(list) ? list.map((c) => ({ id: c.id, name: c.name ?? c.cropName ?? '' })).filter((c) => c.name) : []
  } catch {
    return []
  }
}

const SETTLED_RECEIVABLE_STATUSES = new Set(['paid', 'received', 'completed', 'settled', 'cancelled', 'canceled'])

function isOutstandingReceivable(item) {
  const s = String(item?.paymentStatus ?? item?.status ?? '').trim().toLowerCase()
  return !SETTLED_RECEIVABLE_STATUSES.has(s)
}

export async function listCollectionModes() {
  try {
    const res = await api.get('/api/BankAccounts/payment-modes')
    const data = Array.isArray(res.data) ? res.data : (res.data?.data ?? [])
    const modes = data
      .map((m) => (typeof m === 'string' ? m : (m?.name ?? m?.mode ?? m?.label ?? '')))
      .filter(Boolean)
    return modes.length > 0 ? modes : COLLECTION_MODES
  } catch {
    return COLLECTION_MODES
  }
}

export async function listOutstandingSales() {
  try {
    const res = await api.get('/api/Sales?pageSize=100')
    const items = res.data?.data?.items ?? res.data?.items ?? res.data ?? []
    return Array.isArray(items) ? items.filter(isOutstandingReceivable) : []
  } catch {
    return []
  }
}

export async function listOutstandingIncomes() {
  try {
    const res = await api.get('/api/Income')
    const items = res.data?.data ?? res.data ?? []
    return Array.isArray(items) ? items.filter(isOutstandingReceivable) : []
  } catch {
    return []
  }
}

export async function getSalesReceivablesTotal() {
  try {
    const res = await api.get('/api/Sales/receivables')
    const data = res.data?.data ?? res.data
    if (typeof data === 'number') return data
    if (data && typeof data === 'object') {
      const val = data.totalReceivables ?? data.totalOutstanding ?? data.total ?? data.amount
      if (val != null && Number.isFinite(Number(val))) return Number(val)
      if (Array.isArray(data.items ?? data)) {
        const list = data.items ?? data
        return list.reduce((sum, x) => sum + Number(x.balanceAmount ?? x.outstandingAmount ?? x.amount ?? 0), 0)
      }
    }
  } catch {
    // Fallback to computing from outstanding Sales & Income
  }
  const [sales, incomes] = await Promise.all([listOutstandingSales(), listOutstandingIncomes()])
  const salesTotal = sales.reduce((sum, s) => sum + Number(s.balanceAmount ?? s.outstandingAmount ?? s.totalAmount ?? s.amount ?? 0), 0)
  const incomeTotal = incomes.reduce((sum, i) => sum + Number(i.balanceAmount ?? i.outstandingAmount ?? i.amount ?? 0), 0)
  return salesTotal + incomeTotal
}
