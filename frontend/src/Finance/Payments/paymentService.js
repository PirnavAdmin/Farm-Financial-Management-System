import api from '../../services/api.js'
import { supplierService } from '../../services/supplierService.js'
import { labourService } from '../../services/labourService.js'

// ─── Constants ────────────────────────────────────────────────────────────────

export const PAYMENT_PURPOSES = [
  'Supplier Payment',
  'Labour Wages',
  'Harvesting & Field Labour',
  'Machinery & Equipment Rental',
  'Equipment Maintenance & Repairs',
  'Fuel & Electricity',
  'Irrigation & Water Charges',
  'Transportation & Logistics',
  'Loan Repayment (Principal & Interest)',
  'Operational Expense',
  'Advance Payment',
  'Other Payment',
]

export const PAYEE_TYPES = [
  'Supplier / Vendor',
  'Employee / Labourer',
  'Financial Institution / Bank',
  'Service Provider',
  'Contractor',
  'Other Payee',
]

export const PAYMENT_MODES = [
  'Bank Transfer',
  'Cash',
  'UPI',
  'NEFT',
  'RTGS',
  'IMPS',
  'Cheque',
  'Debit / Credit Card',
  'Other',
]

export const PAYMENT_STATUSES = [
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

export function normalizePayment(raw) {
  if (!raw || typeof raw !== 'object' || raw.id == null) {
    throw new Error('The Payment record is invalid or has no ID.')
  }

  const amount = Number(raw.amount ?? raw.amountPaid ?? 0)
  const additionalCharges = Number(raw.additionalCharges ?? 0)
  const discount = Number(raw.discount ?? 0)
  const totalAmount = Math.max(0, Math.round((amount + additionalCharges - discount) * 100) / 100)

  const dateRaw = raw.paymentDate ?? raw.date ?? raw.createdAt ?? ''
  const dateIso = dateRaw ? String(dateRaw).slice(0, 10) : localDate()

  const rawStatus = String(raw.status || 'Completed').trim()
  const status = ({
    completed: 'Completed',
    paid: 'Completed',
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
    paymentNo: raw.paymentNo ?? raw.paymentCode ?? `PAY-${String(raw.id).padStart(4, '0')}`,
    paymentDate: dateIso,
    paymentDateDisplay: formatDate(dateIso),
    purpose: raw.purpose ?? (raw.supplierId || raw.supplierName ? 'Supplier Payment' : raw.labourId || raw.labourName ? 'Labour Wages' : 'Operational Expense'),
    category: raw.category ?? raw.expenseCategory ?? 'General Outflow',
    payeeType: raw.payeeType ?? (raw.supplierId || raw.supplierName ? 'Supplier / Vendor' : raw.labourId || raw.labourName ? 'Employee / Labourer' : 'Other Payee'),
    payeeName: raw.payeeName ?? raw.supplierName ?? raw.labourName ?? raw.party ?? 'Payee',
    contactInfo: raw.contactInfo ?? raw.mobile ?? '',
    farm: raw.farm ?? raw.farmName ?? '',
    fieldParcel: raw.fieldParcel ?? '',
    crop: raw.crop ?? raw.cropName ?? '',
    season: raw.season ?? '',
    refType: raw.refType ?? (raw.loanId ? 'Loan' : raw.expenseId ? 'Expense' : 'None'),
    refNo: raw.refNo ?? raw.referenceNo ?? '',
    originalAmount: Number(raw.originalAmount ?? amount),
    outstandingAmount: Number(raw.outstandingAmount ?? 0),
    amount,
    amountDisplay: formatCurrency(amount),
    additionalCharges,
    discount,
    totalAmount,
    totalAmountDisplay: formatCurrency(totalAmount),
    paymentMode: raw.paymentMode ?? 'Bank Transfer',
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

function buildPaymentQueryParams(filters = {}) {
  const params = {}
  if (filters.search?.trim()) params.search = filters.search.trim()
  if (filters.status && filters.status !== 'All') params.status = filters.status
  if (filters.startDate) params.startDate = filters.startDate
  if (filters.endDate) params.endDate = filters.endDate
  if (filters.purpose && filters.purpose !== 'All Purposes') params.purpose = filters.purpose
  if (filters.payeeType && filters.payeeType !== 'All Payees') params.payeeType = filters.payeeType
  if (filters.paymentMode && filters.paymentMode !== 'All Modes') params.paymentMode = filters.paymentMode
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

function buildPaymentPayload(formValues, amount, additionalCharges, discount) {
  const purpose = formValues.purpose?.trim() || 'Supplier Payment'
  const payeeName = (formValues.payeeName ?? formValues.party ?? '').trim()
  const refNo = (formValues.refNo ?? formValues.referenceTransaction ?? '').trim()
  const txnRef = (formValues.transactionRef ?? formValues.referenceNo ?? '').trim()
  const orig = parseDecimal(formValues.originalAmount)

  return {
    paymentNo: formValues.paymentNo?.trim() || null,
    paymentDate: formValues.paymentDate || localDate(),
    date: formValues.paymentDate || localDate(),
    purpose,
    paymentType: formValues.paymentType?.trim() || purpose,
    category: formValues.category?.trim() || purpose,
    payeeType: formValues.payeeType || 'Supplier / Vendor',
    payeeName,
    party: payeeName,
    contactInfo: formValues.contactInfo?.trim() || null,
    farm: formValues.farm?.trim() || null,
    fieldParcel: formValues.fieldParcel?.trim() || null,
    crop: formValues.crop?.trim() || null,
    season: formValues.season?.trim() || null,
    refType: formValues.refType || 'None',
    refNo: refNo || null,
    referenceTransaction: refNo || null,
    originalAmount: orig > 0 ? orig : amount,
    outstandingAmount: Math.max(0, parseDecimal(formValues.outstandingAmount)),
    amount,
    additionalCharges,
    discount,
    paymentMode: formValues.paymentMode?.trim() || 'Bank Transfer',
    bankAccountId: formValues.bankAccountId ? Number(formValues.bankAccountId) : null,
    cashAccountId: formValues.cashAccountId ? Number(formValues.cashAccountId) : null,
    bankAccount: formValues.bankAccount?.trim() || null,
    transactionRef: txnRef || null,
    referenceNo: txnRef || null,
    chequeNo: formValues.chequeNo?.trim() || null,
    chequeDate: formValues.chequeDate?.trim() || null,
    supplierId: formValues.supplierId ? Number(formValues.supplierId) : null,
    labourId: formValues.labourId ? Number(formValues.labourId) : null,
    remarks: formValues.remarks?.trim() || null,
    status: formValues.status || 'Completed',
  }
}

// ─── API & Data Services ─────────────────────────────────────────────────────

export async function listPayments(filters = {}) {
  const params = buildPaymentQueryParams(filters)
  try {
    const res = await api.get('/api/payments', { params })
    const rawList = Array.isArray(res.data) ? res.data : (res.data?.data ?? res.data?.items ?? [])
    return rawList.map(normalizePayment)
  } catch (err) {
    throw new Error(err?.friendlyMessage || err?.message || 'Unable to connect to Payments service.')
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

export async function listPaymentsPaged(filters = {}) {
  const params = buildPaymentQueryParams(filters)
  try {
    const res = await api.get('/api/payments', { params })
    const isArray = Array.isArray(res.data)
    const rawList = isArray ? res.data : (res.data?.data ?? res.data?.items ?? [])
    const items = rawList.map(normalizePayment)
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
    throw new Error(err?.friendlyMessage || err?.message || 'Unable to connect to Payments service.')
  }
}

export async function getPaymentById(id) {
  const res = await api.get(`/api/payments/${id}`)
  return normalizePayment(res.data)
}

export async function updatePaymentStatus(id, status) {
  try {
    const res = await api.patch(`/api/payments/${id}/status`, { status })
    return normalizePayment(res.data)
  } catch (err) {
    throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to update payment status.')
  }
}

export async function getPaymentVoucher(id) {
  const res = await api.get(`/api/payments/${id}/voucher`)
  return res.data
}

export async function getPaymentSummary(filters = {}) {
  const params = buildPaymentQueryParams(filters)
  const res = await api.get('/api/payments/summary', { params })
  return res.data
}

export async function getPaymentReport(reportType = 'summary', filters = {}) {
  const params = buildPaymentQueryParams(filters)
  const res = await api.get(`/api/payments/reports/${encodeURIComponent(reportType)}`, { params })
  return res.data
}

export async function exportPaymentsCsv(filters = {}) {
  const params = buildPaymentQueryParams(filters)
  const res = await api.get('/api/payments/export/csv', { params, responseType: 'blob' })
  return res.data
}

export async function getNextPaymentNo(existingRecords = []) {
  try {
    const res = await api.get('/api/payments/next-number')
    if (res.data?.nextNumber) return res.data.nextNumber
  } catch {
    // Fallback to sequential calculation from existingRecords
  }
  const current = Array.isArray(existingRecords) ? existingRecords : []
  const year = new Date().getFullYear()
  const prefix = `PAY-${year}-`
  let maxNum = 0
  current.forEach((p) => {
    if (p.paymentNo && p.paymentNo.startsWith(prefix)) {
      const numPart = parseInt(p.paymentNo.replace(prefix, ''), 10)
      if (!Number.isNaN(numPart) && numPart > maxNum) maxNum = numPart
    }
  })
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`
}

function validatePaymentForm(formValues) {
  const amount = parseDecimal(formValues.amount)
  if (amount <= 0) throw new Error('Payment amount must be greater than zero.')
  if (!formValues.paymentDate) throw new Error('Payment date is required.')
  if (!formValues.purpose?.trim()) throw new Error('Payment purpose is required.')
  if (!formValues.payeeName?.trim()) throw new Error('Payee name is required.')
  if (!formValues.paymentMode?.trim()) throw new Error('Payment method is required.')
  if (!formValues.bankAccount?.trim() && !(Number(formValues.bankAccountId) > 0) && !(Number(formValues.cashAccountId) > 0)) {
    throw new Error('Bank / Cash account is required.')
  }
  if (formValues.paymentMode === 'Cheque' && !formValues.chequeNo?.trim()) {
    throw new Error('Cheque number is required for Cheque payment mode.')
  }

  const rawCharges = parseDecimal(formValues.additionalCharges)
  const rawDiscount = parseDecimal(formValues.discount)
  const rawOutstanding = parseDecimal(formValues.outstandingAmount)
  if (rawCharges < 0) throw new Error('Additional charges cannot be negative.')
  if (rawDiscount < 0) throw new Error('Discount cannot be negative.')
  if (rawOutstanding < 0) throw new Error('Outstanding balance cannot be negative.')

  const additionalCharges = Math.max(0, rawCharges)
  const discount = Math.max(0, rawDiscount)
  const totalAmount = Math.max(0, Math.round((amount + additionalCharges - discount) * 100) / 100)
  if (totalAmount <= 0) {
    throw new Error('Total net payment must be greater than zero.')
  }
  if (formValues.refType && formValues.refType !== 'None' && rawOutstanding > 0 && totalAmount > rawOutstanding) {
    throw new Error('Payment amount cannot exceed the outstanding balance.')
  }

  return { amount, additionalCharges, discount }
}

export async function createPayment(formValues, existingRecords = []) {
  const { amount, additionalCharges, discount } = validatePaymentForm(formValues)

  if (Array.isArray(existingRecords) && existingRecords.length > 0) {
    const pNo = formValues.paymentNo?.trim().toLowerCase()
    const txnRef = formValues.transactionRef?.trim().toLowerCase()
    if (pNo && existingRecords.some((r) => String(r.paymentNo || '').trim().toLowerCase() === pNo)) {
      throw new Error(`Duplicate payment number "${formValues.paymentNo}" already exists.`)
    }
    if (txnRef && existingRecords.some((r) => r.status !== 'Cancelled' && String(r.transactionRef || '').trim().toLowerCase() === txnRef)) {
      throw new Error(`Duplicate transaction reference "${formValues.transactionRef}" already exists.`)
    }
  }

  const payload = buildPaymentPayload(formValues, amount, additionalCharges, discount)

  try {
    const res = await api.post('/api/payments', payload)
    return normalizePayment(res.data)
  } catch (err) {
    if (err.response) {
      throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to record payment.')
    }
    throw new Error(err.friendlyMessage || err.message || 'Unable to connect to backend API to save payment.')
  }
}

export async function updatePayment(id, formValues) {
  const { amount, additionalCharges, discount } = validatePaymentForm(formValues)
  const payload = {
    id: Number(id),
    ...buildPaymentPayload(formValues, amount, additionalCharges, discount),
  }

  try {
    const res = await api.put(`/api/payments/${id}`, payload)
    return normalizePayment(res.data)
  } catch (err) {
    if (err.response) {
      throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to update payment.')
    }
    throw new Error(err.friendlyMessage || err.message || 'Unable to connect to backend API to update payment.')
  }
}

export async function deletePayment(id) {
  try {
    await api.delete(`/api/payments/${id}`)
    return { success: true }
  } catch (err) {
    throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to delete payment.')
  }
}

export async function cancelPayment(id, reason = 'Payment cancelled or reversed') {
  try {
    const res = await api.post(`/api/payments/${id}/cancel`, { reason })
    return normalizePayment(res.data)
  } catch (err) {
    throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to cancel payment.')
  }
}

// ─── Reference Data Loaders ───────────────────────────────────────────────────

export async function listPaymentSuppliers() {
  try {
    const list = await supplierService.getSuppliers()
    return Array.isArray(list)
      ? list.map((s) => ({ id: s.id ?? s.supplierId, name: s.supplierName ?? s.name ?? '', mobile: s.mobile ?? '' })).filter((s) => s.name)
      : []
  } catch {
    return []
  }
}

export async function listPaymentLabours() {
  try {
    const list = await labourService.getLabours()
    return Array.isArray(list)
      ? list.map((l) => ({ id: l.id, name: l.name ?? l.labourName ?? '', mobile: l.mobile ?? l.phone ?? '' })).filter((l) => l.name)
      : []
  } catch {
    return []
  }
}

const INACTIVE_ACCOUNT_STATUSES = new Set(['inactive', 'closed'])

function isActiveAccount(acc) {
  return !INACTIVE_ACCOUNT_STATUSES.has(String(acc?.status || '').trim().toLowerCase())
}

export async function listPaymentBankAccounts() {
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

export async function listPaymentFarms() {
  try {
    const res = await api.get('/api/Farms')
    const data = res.data?.data ?? res.data ?? []
    return Array.isArray(data) ? data.map((f) => ({ id: f.id ?? f.farmId, name: f.name ?? f.farmName ?? '' })).filter((f) => f.name) : []
  } catch {
    return []
  }
}

export async function listPaymentCrops() {
  try {
    const res = await api.get('/api/Crop')
    const data = res.data?.data ?? res.data ?? []
    return Array.isArray(data) ? data.map((c) => ({ id: c.id ?? c.cropId, name: c.name ?? c.cropName ?? '' })).filter((c) => c.name) : []
  } catch {
    return []
  }
}

export async function listPaymentModes() {
  try {
    const res = await api.get('/api/BankAccounts/payment-modes')
    const data = Array.isArray(res.data) ? res.data : (res.data?.data ?? [])
    const modes = data
      .map((m) => (typeof m === 'string' ? m : (m?.name ?? m?.mode ?? m?.label ?? '')))
      .filter(Boolean)
    return modes.length > 0 ? modes : PAYMENT_MODES
  } catch {
    return PAYMENT_MODES
  }
}

export async function listOutstandingExpenses() {
  try {
    const res = await api.get('/api/expenses?pageSize=100')
    const items = res.data?.data ?? res.data?.items ?? []
    if (!Array.isArray(items)) return []
    return items.filter((e) => {
      const s = String(e?.status ?? e?.paymentStatus ?? '').trim().toLowerCase()
      return s !== 'paid' && s !== 'cancelled' && s !== 'canceled'
    })
  } catch {
    return []
  }
}

export async function listOutstandingLoans() {
  try {
    const res = await api.get('/api/Loan')
    const items = Array.isArray(res.data) ? res.data : (res.data?.data ?? res.data?.items ?? [])
    if (!Array.isArray(items)) return []
    return items.filter((l) => {
      const s = String(l?.status ?? '').trim().toLowerCase()
      return s !== 'paid' && s !== 'closed' && s !== 'settled' && s !== 'cancelled' && s !== 'canceled'
    })
  } catch {
    return []
  }
}

export async function listOutstandingPurchases() {
  try {
    const res = await api.get('/api/Purchases')
    const items = Array.isArray(res.data) ? res.data : (res.data?.data ?? res.data?.items ?? [])
    if (Array.isArray(items)) {
      return items.filter((p) => {
        const s = String(p?.status ?? p?.paymentStatus ?? '').trim().toLowerCase()
        return s !== 'paid' && s !== 'cancelled' && s !== 'canceled'
      })
    }
  } catch {
    // fallback to empty list when Purchases endpoint is unavailable
  }
  return []
}
