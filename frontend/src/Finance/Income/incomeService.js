import api from '../../services/api.js'

export const STANDARD_AGRICULTURAL_CATEGORIES = [
  'Crop Sales',
  'Milk Sales',
  'Animal Sales',
  'Government Subsidy',
  'Loan Received',
  'Rental Income',
  'Other Income',
]

function config() {
  return { baseURL: import.meta.env.DEV ? '' : (import.meta.env.VITE_API_BASE_URL || api.defaults.baseURL).replace(/\/+$/, '') }
}

function unwrap(value) {
  if (value?.success === false) throw new Error(value.message || 'The Income API rejected the request.')
  return value?.data ?? value
}

function list(value, label) {
  const data = unwrap(value)
  const rows = Array.isArray(data) ? data : data?.items
  if (!Array.isArray(rows) || rows.some((row) => !row || typeof row !== 'object')) throw new Error(`The ${label} API returned an unsupported list response.`)
  return rows
}

function todayLocalDate() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function parseRemarksMetadata(remarks = '') {
  if (!remarks || typeof remarks !== 'string') {
    return { cleanRemarks: '', meta: {} }
  }
  const match = remarks.match(/\[Meta:\s*(.*?)\]/)
  if (!match) {
    return { cleanRemarks: remarks, meta: {} }
  }
  const metaStr = match[1]
  const cleanRemarks = remarks.replace(/\[Meta:\s*.*?\]/, '').replace(/\|\s*$/, '').trim()
  const meta = {}
  metaStr.split(';').forEach(part => {
    const [k, ...v] = part.split('=')
    if (k && v.length) {
      meta[k.trim()] = v.join('=').trim()
    }
  })
  return { cleanRemarks, meta }
}

export function serializeRemarksWithMetadata(remarks = '', meta = {}) {
  const clean = (remarks || '').replace(/\[Meta:\s*.*?\]/, '').replace(/\|\s*$/, '').trim()
  const metaParts = Object.entries(meta)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${String(v).replace(/[[\]|;]/g, ' ').trim()}`)
  const metaTag = metaParts.length > 0 ? `[Meta: ${metaParts.join('; ')}]` : ''
  if (!metaTag) return clean.slice(0, 500)
  const sep = clean ? ' | ' : ''
  const maxCleanLen = Math.max(0, 500 - sep.length - metaTag.length)
  const truncatedClean = clean.slice(0, maxCleanLen)
  const combined = truncatedClean ? `${truncatedClean}${sep}${metaTag}` : metaTag
  return combined.length > 500 ? metaTag.slice(0, 500) : combined
}

export function normalizeIncome(row) {
  if (!row || typeof row !== 'object' || row.id == null) throw new Error('The Income API returned an invalid record.')
  const apiStatus = row.status ?? ''
  const rawStatusLower = apiStatus.toLowerCase()
  let status = ({ paid: 'Received', received: 'Received', pending: 'Pending', cancelled: 'Cancelled', canceled: 'Cancelled', 'partially paid': 'Partially Paid', overdue: 'Overdue' })[rawStatusLower] || apiStatus || 'Pending'

  const netAmount = Number(row.netAmount ?? row.amount ?? 0)
  const grossAmount = Number(row.grossAmount ?? netAmount)
  const discount = Number(row.discount ?? 0)
  const otherCharges = Number(row.otherCharges ?? 0)

  // Parse custom metadata from remarks
  const rawRemarks = row.remarks || ''
  const { cleanRemarks, meta } = parseRemarksMetadata(rawRemarks)

  const season = row.season || meta.Season || ''
  const incomeSource = row.incomeSource || meta.Src || row.source || 'Harvest Produce'
  const paymentTerms = row.paymentTerms || meta.Terms || 'Immediate'
  const expectedCollectionDate = meta.Due || (row.dueDate ? row.dueDate.slice(0, 10) : (row.expectedCollectionDate ? row.expectedCollectionDate.slice(0, 10) : ''))
  const invoiceNo = row.invoiceNo || meta.Inv || ''
  const fieldParcel = row.fieldParcel || meta.Parcel || ''
  const description = row.description || meta.Desc || ''

  // Collection calculations (prefer backend amountReceived, fall back to metadata; never fabricate 50%)
  let amountReceived = null
  if (row.amountReceived != null && !isNaN(Number(row.amountReceived))) {
    amountReceived = Number(row.amountReceived)
  } else if (meta.Rcvd != null && !isNaN(Number(meta.Rcvd))) {
    amountReceived = Number(meta.Rcvd)
  } else if (status === 'Received' || rawStatusLower === 'paid') {
    amountReceived = netAmount
  } else if (status === 'Pending' || status === 'Cancelled') {
    amountReceived = 0
  } else if (status === 'Partially Paid') {
    amountReceived = null
  } else {
    amountReceived = 0
  }

  if (amountReceived != null) {
    amountReceived = Math.min(netAmount, Math.max(0, amountReceived))
  }
  const pendingAmount = amountReceived == null
    ? null
    : Math.max(0, Math.round((netAmount - amountReceived + Number.EPSILON) * 100) / 100)

  // Determine intelligent collection status
  let collectionStatus = status
  if (status !== 'Cancelled') {
    if (pendingAmount != null && pendingAmount <= 0) {
      collectionStatus = 'Received'
    } else if ((amountReceived != null && amountReceived > 0 && pendingAmount > 0) || status === 'Partially Paid') {
      collectionStatus = 'Partially Paid'
    } else if (expectedCollectionDate && expectedCollectionDate < todayLocalDate()) {
      collectionStatus = 'Overdue'
    } else {
      collectionStatus = 'Pending'
    }
  }

  return {
    ...row,
    originalIncomeDate: row.incomeDate ?? row.date ?? '',
    incomeDate: (row.incomeDate ?? row.date ?? '').slice(0, 10),
    bankCash: row.bankOrCash ?? '',
    grossAmount,
    discount,
    otherCharges,
    netAmount,
    amount: netAmount,
    amountReceived,
    pendingAmount,
    status: collectionStatus,
    collectionStatus,
    apiStatus,
    remarks: cleanRemarks,
    rawRemarks,
    season,
    incomeSource,
    paymentTerms,
    expectedCollectionDate,
    invoiceNo,
    fieldParcel,
    description,
    bankAccountId: row.bankAccountId ?? null,
    cashAccountId: row.cashAccountId ?? null,
  }
}

export async function listIncome(params) {
  const response = await api.get('/api/Income', { ...config(), params })
  return list(response.data, 'Income').map(normalizeIncome).sort((a, b) => b.incomeDate.localeCompare(a.incomeDate))
}

export async function getIncomeById(id) {
  const response = await api.get(`/api/Income/${encodeURIComponent(id)}`, config())
  return normalizeIncome(unwrap(response.data))
}

export async function listIncomeCategories(options = {}) {
  const { includeInactive = false } = options
  const reqConfig = includeInactive
    ? { ...config(), params: { activeOnly: false } }
    : config()
  const response = await api.get('/api/Income/categories', reqConfig)
  const normalized = list(response.data, 'Income categories')
    .map((row) => {
      if (row.id == null || typeof row.name !== 'string') throw new Error('The category API must supply an ID and name for each category.')
      const isActive = row.isActive !== false && String(row.status || '').toLowerCase() !== 'inactive'
      const status = row.status || (isActive ? 'Active' : 'Inactive')
      return {
        ...row,
        code: row.code ?? '',
        source: row.source ?? '',
        description: row.description ?? '',
        isActive,
        status,
      }
    })
  return includeInactive ? normalized : normalized.filter((row) => row.isActive)
}

export async function listIncomeFarmers() {
  const response = await api.get('/api/Farmers')
  return list(response.data, 'Farmers').map((row) => ({ id: row.farmerId ?? row.id, name: row.farmerName ?? row.name ?? '' })).filter((row) => row.id != null && row.name)
}

export async function listIncomeTenants() {
  try {
    const response = await api.get('/api/RentalLands')
    const rows = list(response.data, 'RentalLands')
    return rows
      .map((row) => ({
        id: row.id ?? row.rentalLandId,
        farmerId: row.farmerId ?? row.FarmerId ?? null,
        name: String(row.tenantName ?? row.TenantName ?? '').trim(),
        surveyNumber: row.surveyNumber ?? row.SurveyNumber ?? '',
        status: row.status ?? row.Status ?? '',
      }))
      .filter((row) => row.name && row.farmerId != null)
  } catch {
    return []
  }
}

export async function listIncomeFarms() {
  try {
    const response = await api.get('/api/Farms')
    return list(response.data, 'Farms').map((row) => ({ id: row.farmId ?? row.id, name: row.farmName ?? row.name ?? '' })).filter((row) => row.name)
  } catch {
    return []
  }
}

export async function listIncomeCrops() {
  try {
    const response = await api.get('/api/Crop')
    return list(response.data, 'Crops').map((row) => ({ id: row.cropId ?? row.id, name: row.cropName ?? row.name ?? '' })).filter((row) => row.name)
  } catch {
    return []
  }
}

export async function listIncomeBuyers() {
  try {
    const response = await api.get('/api/Buyers')
    return list(response.data, 'Buyers')
      .map((row) => ({ id: row.buyerId ?? row.id, name: row.buyerName ?? row.name ?? '' }))
      .filter((row) => row.name)
  } catch {
    return []
  }
}

export async function listIncomeBankAccounts() {
  try {
    const response = await api.get('/api/BankAccounts')
    return list(response.data, 'BankAccounts')
      .filter((row) => row.isActive !== false && String(row.status || '').toLowerCase() !== 'inactive')
      .map((row) => ({
        id: row.bankAccountId ?? row.id,
        name: row.accountName ?? row.bankName ?? row.name ?? `Bank #${row.bankAccountId ?? row.id}`,
        accountNumber: row.accountNumber ?? '',
      }))
      .filter((row) => row.id != null)
  } catch {
    return []
  }
}

export async function listIncomeCashAccounts() {
  try {
    const response = await api.get('/api/CashAccounts')
    return list(response.data, 'CashAccounts')
      .filter((row) => row.isActive !== false && String(row.status || '').toLowerCase() !== 'inactive')
      .map((row) => ({
        id: row.cashAccountId ?? row.id,
        name: row.accountName ?? row.cashAccountName ?? row.name ?? `Cash #${row.cashAccountId ?? row.id}`,
      }))
      .filter((row) => row.id != null)
  } catch {
    return []
  }
}

export function buildIncomePayload(values, categories, farmers, existing = null) {
  // Resolve category (exact or case-insensitive match; never silently fall back to categories[0])
  const targetTypeLower = (values.incomeType || '').trim().toLowerCase()
  let category = categories.find((item) => item.name === values.incomeType && (existing?.incomeType !== values.incomeType || existing.categoryId == null || String(item.id) === String(existing.categoryId)))
  if (!category && targetTypeLower) {
    category = categories.find((item) => (item.name || '').trim().toLowerCase() === targetTypeLower)
  }
  if (!category) throw new Error('Select an income type provided by the category API.')

  // Resolve farmer (supports both direct Farmer records and Tenant/Receiver entries linked to a farmerId)
  let farmerId = null
  let selectedTenantName = ''
  const farmerText = values.farmer?.trim() || ''
  if (farmerText) {
    if (existing?.farmer === farmerText && existing.farmerId != null) farmerId = existing.farmerId
    else {
      const matches = farmers.filter((farmer) => `${farmer.name} (#${farmer.id})` === farmerText || String(farmer.id) === farmerText || farmer.name === farmerText)
      const uniqueIds = [...new Set(matches.map((m) => m.id))]
      if (uniqueIds.length > 1) throw new Error('Choose a farmer or tenant from the API list. Use the name with its ID if names repeat.')
      if (uniqueIds.length === 1) {
        farmerId = uniqueIds[0]
        const tenantMatch = matches.find((m) => m.isTenant)
        if (tenantMatch) selectedTenantName = tenantMatch.name
      }
    }
  }

  if (values.incomeNo && values.incomeNo !== existing?.incomeNo) throw new Error('Income numbers are generated by the backend and cannot be assigned here.')

  const quantity = Number(values.quantity)
  const rate = Number(values.rate)
  const discount = Number(values.discount || 0)
  const otherCharges = Number(values.otherCharges || 0)

  if (![quantity, rate, discount, otherCharges].every(Number.isFinite) || quantity <= 0 || rate < 0.01 || discount < 0 || otherCharges < 0 || discount > quantity * rate + otherCharges) {
    throw new Error('Enter valid quantity (> 0), rate (>= 0.01), discount, and charges.')
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.incomeDate) || Number.isNaN(Date.parse(values.incomeDate))) {
    throw new Error('Enter a valid income date.')
  }

  if (!values.paymentMode || !values.status || !values.unit?.trim()) {
    throw new Error('Payment mode, status, and unit are required.')
  }

  // Preserve backend status when untouched
  const status = existing?.status === values.status ? existing.apiStatus : values.status
  const incomeDate = existing?.incomeDate === values.incomeDate && existing.originalIncomeDate ? existing.originalIncomeDate : `${values.incomeDate}T00:00:00`

  const grossAmount = Math.round((quantity * rate + Number.EPSILON) * 100) / 100
  const netAmount = Math.round((grossAmount - discount + otherCharges + Number.EPSILON) * 100) / 100
  const statusLower = (status || '').trim().toLowerCase()
  const isUnpaidStatus = statusLower === 'pending' || statusLower === 'overdue' || statusLower === 'cancelled'
  const isSettledStatus = statusLower === 'received' || statusLower === 'paid' || statusLower === 'completed'
  const amountReceived = isUnpaidStatus
    ? 0
    : isSettledStatus
      ? netAmount
      : (values.amountReceived !== undefined && values.amountReceived !== '' ? Number(values.amountReceived) : 0)
  const pendingAmount = Math.max(0, Math.round((netAmount - amountReceived + Number.EPSILON) * 100) / 100)

  // Encode rich metadata into remarks
  const finalRemarks = serializeRemarksWithMetadata(values.remarks, {
    Season: values.season,
    Terms: values.paymentTerms,
    Due: values.expectedCollectionDate,
    Rcvd: amountReceived,
    Pend: pendingAmount,
    Src: values.incomeSource,
    Inv: values.invoiceNo,
    Parcel: values.fieldParcel,
    Desc: values.description,
    Tenant: selectedTenantName || undefined,
  })

  // Ensure categoryId passed to backend is valid (if category was virtual standard category, use existing or 1)
  const apiCategoryId = typeof category.id === 'number' && !category.isVirtual ? category.id : (existing?.categoryId || 1)

  const bankAccountId = values.bankAccountId != null && values.bankAccountId !== '' ? Number(values.bankAccountId) : null
  const cashAccountId = bankAccountId == null && values.cashAccountId != null && values.cashAccountId !== '' ? Number(values.cashAccountId) : null

  return {
    incomeDate,
    categoryId: apiCategoryId,
    farmerId,
    farm: values.farm || '',
    crop: values.crop || null,
    buyer: values.buyer || '',
    quantity,
    unit: values.unit,
    rate,
    discount,
    otherCharges,
    paymentMode: values.paymentMode,
    bankAccountId,
    cashAccountId,
    bankOrCash: values.bankCash || null,
    referenceNumber: values.referenceNumber || null,
    amountReceived,
    description: values.description?.trim() || null,
    remarks: finalRemarks || null,
    description: values.description?.trim() || null,
    incomeSource: values.incomeSource?.trim() || null,
    season: values.season?.trim() || null,
    fieldParcel: values.fieldParcel?.trim() || null,
    paymentTerms: values.paymentTerms?.trim() || null,
    dueDate: values.expectedCollectionDate ? `${String(values.expectedCollectionDate).slice(0, 10)}T00:00:00` : null,
    invoiceNo: values.invoiceNo?.trim() || null,
    status,
  }
}

export async function recordIncomePayment(id, payload) {
  const response = await api.post(`/api/Income/${encodeURIComponent(id)}/payments`, payload, config())
  return unwrap(response.data)
}

export async function createIncome(values, categories, farmers) {
  const response = await api.post('/api/Income', buildIncomePayload(values, categories, farmers), config())
  return unwrap(response.data)
}

export async function updateIncome(id, values, categories, farmers, existing) {
  const response = await api.put(`/api/Income/${encodeURIComponent(id)}`, buildIncomePayload(values, categories, farmers, existing), config())
  return unwrap(response.data)
}

export async function deleteIncome(id) {
  const response = await api.delete(`/api/Income/${encodeURIComponent(id)}`, config())
  return unwrap(response.data)
}

export async function createIncomeCategory(values) {
  const trimmedCode = typeof values.code === 'string' ? values.code.trim() : ''
  const status = values.status || 'Active'
  const payload = {
    ...(trimmedCode ? { code: trimmedCode } : {}),
    name: (values.name || '').trim(),
    source: (values.source || '').trim(),
    description: (values.description || '').trim(),
    status,
    isActive: status !== 'Inactive',
  }
  const response = await api.post('/api/Income/categories', payload, config())
  return unwrap(response.data)
}

export async function updateIncomeCategory(id, values) {
  const trimmedCode = typeof values.code === 'string' ? values.code.trim() : ''
  const status = values.status || (values.isActive === false ? 'Inactive' : 'Active')
  const payload = {
    id,
    ...(trimmedCode ? { code: trimmedCode } : {}),
    name: (values.name || '').trim(),
    source: (values.source || '').trim(),
    description: (values.description || '').trim(),
    status,
    isActive: status !== 'Inactive',
  }
  const response = await api.put(`/api/Income/categories/${encodeURIComponent(id)}`, payload, config())
  return unwrap(response.data)
}

export async function deleteIncomeCategory(id) {
  const response = await api.delete(`/api/Income/categories/${encodeURIComponent(id)}`, config())
  return unwrap(response.data)
}
