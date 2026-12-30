import api from './api'
import { fetchInventoryList } from './inventoryList'

function mapPurchasePaymentStatusToUi(status) {
  const s = String(status || 'Pending').trim()
  if (s.toLowerCase() === 'completed' || s.toLowerCase() === 'paid') return 'Paid'
  if (s.toLowerCase() === 'partial' || s.toLowerCase() === 'part paid') return 'Part Paid'
  if (s.toLowerCase() === 'overdue') return 'Overdue'
  return 'Pending'
}

function mapUiPaymentStatusToApi(status) {
  const s = String(status || 'Pending').trim()
  if (s === 'Paid' || s === 'Completed') return 'Paid'
  if (s === 'Part Paid' || s === 'Partial') return 'Partial'
  if (s === 'Overdue') return 'Overdue'
  return 'Pending'
}

function normalizeProductsForDropdown(rawProducts = [], rawInventory = []) {
  const stockByProduct = new Map()
  rawInventory.forEach((inv) => {
    const pid = inv.productId ?? inv.ProductId
    if (!pid) return
    stockByProduct.set(pid, (stockByProduct.get(pid) || 0) + (Number(inv.currentStock) || 0))
  })

  if (rawProducts.length > 0) {
    return rawProducts.map((p) => ({
      inventoryId: p.id,
      productId: p.id,
      itemName: p.productName || p.name || '',
      productCode: p.productCode || p.code || '',
      unit: p.unitShortCode || p.unit || 'Unit',
      standardCost: Number(p.standardCost ?? p.unitPrice ?? 0) || 0,
      quantity: stockByProduct.get(p.id) ?? (Number(p.currentStock) || 0),
      supplier: p.supplierName || ''
    }))
  }

  return rawInventory.map((inv) => ({
    inventoryId: inv.productId || inv.inventoryId,
    productId: inv.productId || inv.inventoryId,
    itemName: inv.productName || inv.itemName || '',
    productCode: inv.productCode || '',
    unit: inv.unit || 'Unit',
    standardCost: Number(inv.standardCost) || 0,
    quantity: Number(inv.currentStock) || 0,
    supplier: ''
  }))
}

export function extractPurchaseNoSeq(purchaseNo = '') {
  const s = String(purchaseNo || '').trim()
  const idx = s.lastIndexOf('-')
  if (idx >= 0 && idx < s.length - 1) {
    const parsed = Number(s.slice(idx + 1))
    if (Number.isFinite(parsed) && parsed > 0) return parsed
  }
  return Number.MAX_SAFE_INTEGER
}

export function comparePurchaseRecordsAsc(a, b) {
  const noA = String(a?.['Purchase No'] ?? a?.purchaseNo ?? '')
  const noB = String(b?.['Purchase No'] ?? b?.purchaseNo ?? '')
  const seqA = extractPurchaseNoSeq(noA)
  const seqB = extractPurchaseNoSeq(noB)
  if (seqA !== seqB) return seqA - seqB
  const textCmp = noA.localeCompare(noB, undefined, { numeric: true, sensitivity: 'base' })
  if (textCmp !== 0) return textCmp
  return (Number(a?._raw?.id ?? a?.id ?? 0) || 0) - (Number(b?._raw?.id ?? b?.id ?? 0) || 0)
}

export function compareCodeOrRefAsc(valA = '', valB = '', idA = 0, idB = 0) {
  const aStr = String(valA || '').trim()
  const bStr = String(valB || '').trim()
  const textCmp = aStr.localeCompare(bStr, undefined, { numeric: true, sensitivity: 'base' })
  if (textCmp !== 0) return textCmp
  return (Number(idA) || 0) - (Number(idB) || 0)
}

export function compareLedgerAsc(a, b) {
  const dateA = String(a?.rawDate || a?.date || a?.transactionDate || '').slice(0, 10)
  const dateB = String(b?.rawDate || b?.date || b?.transactionDate || '').slice(0, 10)
  if (dateA !== dateB) return dateA.localeCompare(dateB)
  const idA = Number(a?.rawId ?? a?.id ?? 0) || 0
  const idB = Number(b?.rawId ?? b?.id ?? 0) || 0
  if (idA !== idB) return idA - idB
  return String(a?.transactionId || a?.referenceNumber || '').localeCompare(
    String(b?.transactionId || b?.referenceNumber || ''),
    undefined,
    { numeric: true, sensitivity: 'base' }
  )
}

const DISCRETE_UNIT_TOKENS = new Set([
  'bag', 'bags', 'bottle', 'bottles', 'box', 'boxes',
  'can', 'cans', 'carton', 'cartons', 'drum', 'drums',
  'kit', 'kits', 'no', 'nos', 'packet', 'packets', 'pack', 'packs',
  'pc', 'pcs', 'piece', 'pieces', 'roll', 'rolls', 'set', 'sets',
  'unit', 'units'
])

export function getUnitQuantityRules(unit = '') {
  const normalized = String(unit || '').trim().toLowerCase()
  const isDiscrete = Boolean(normalized) && DISCRETE_UNIT_TOKENS.has(normalized)
  return {
    isDiscrete,
    step: isDiscrete ? '1' : '0.01',
    min: isDiscrete ? '1' : '0.01',
    maxDecimals: isDiscrete ? 0 : 2,
  }
}

export function getTodayIstDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export async function fetchLocationsApi() {
  const res = await api.get('/api/Inventory/locations')
  const data = res.data || {}
  if (Array.isArray(data.locations)) {
    return data.locations.map((loc) => String(loc || '').trim()).filter(Boolean)
  }
  const items = Array.isArray(data.items) ? data.items : (Array.isArray(data) ? data : [])
  return items
    .map((item) => String(item?.storageLocation || item?.name || item?.location || item || '').trim())
    .filter(Boolean)
}

export async function loadInventory(screen) {
  if (screen !== 'Purchases') throw new Error(`Unsupported inventory screen: ${screen}`)

  const [purchasesList, rawProducts, rawInventory, rawSuppliers, rawFarmers, rawFarms, rawCrops, rawCropSeasons] = await Promise.all([
    fetchInventoryList('/api/Purchases'),
    fetchInventoryList('/api/Products', { paginated: true }).catch(() => []),
    fetchInventoryList('/api/Inventory', { paginated: true }).catch(() => []),
    fetchInventoryList('/api/Suppliers').catch(() => []),
    fetchInventoryList('/api/Farmers').catch(() => []),
    fetchInventoryList('/api/Farms').catch(() => []),
    fetchInventoryList('/api/Crop').catch(() => []),
    fetchInventoryList('/api/CropSeason').catch(() => [])
  ])

  const suppliers = rawSuppliers.map((s) => ({
    supplierId: s.id ?? s.supplierId,
    supplierName: s.name ?? s.supplierName ?? s.companyName ?? '',
    farmerId: s.farmerId ?? null
  }))
  const farmers = rawFarmers.map((f) => ({
    farmerId: f.id ?? f.farmerId,
    farmerName: f.farmerName ?? f.name ?? ''
  }))
  const farms = rawFarms.map((f) => ({
    farmId: f.id ?? f.farmId,
    farmName: f.farmName ?? f.name ?? `Farm #${f.id ?? f.farmId}`,
    farmerId: f.farmerId ?? null
  }))
  const crops = rawCrops.map((c) => ({
    cropId: c.id ?? c.cropId,
    cropName: c.cropName ?? c.name ?? '',
    cropType: c.cropType ?? ''
  }))
  const cropSeasons = rawCropSeasons
    .filter((cs) => cs && (cs.farmId || cs.cropId))
    .map((cs) => ({
      farmId: cs.farmId ?? cs.farm?.id ?? null,
      farmName: cs.farmName ?? cs.farm?.farmName ?? '',
      cropId: cs.cropId ?? cs.crop?.id ?? null,
      cropName: cs.cropName ?? cs.crop?.cropName ?? cs.crop?.name ?? '',
      seasonName: cs.seasonName ?? cs.season ?? ''
    }))

  const inventory = normalizeProductsForDropdown(rawProducts, rawInventory)
  const supplierById = new Map(suppliers.map((s) => [Number(s.supplierId), s.supplierName]))
  const farmById = new Map(farms.map((f) => [Number(f.farmId), f.farmName]))
  const cropById = new Map(crops.map((c) => [Number(c.cropId), c.cropName]))

  const records = purchasesList.map((row) => {
    const firstItem = Array.isArray(row.items) && row.items.length > 0 ? row.items[0] : null
    const supplierName = row.supplier?.supplierName || row.supplier?.name || supplierById.get(Number(row.supplierId)) || ''
    const farmName = row.farmId ? (farmById.get(Number(row.farmId)) || `Farm #${row.farmId}`) : ''
    const cropName = row.cropId ? (cropById.get(Number(row.cropId)) || `Crop #${row.cropId}`) : ''

    return {
      'Purchase No': row.purchaseNo || String(row.id),
      'Purchase Date': row.purchaseDate?.slice(0, 10) ?? '',
      Supplier: supplierName || '\u2014',
      Farm: farmName || '\u2014',
      Crop: cropName || '\u2014',
      Product: firstItem?.productName || '\u2014',
      Quantity: firstItem?.quantity ?? 0,
      Rate: firstItem?.rate ?? 0,
      Discount: row.discountAmount ?? firstItem?.discount ?? 0,
      Tax: row.taxAmount ?? firstItem?.taxRate ?? 0,
      Total: row.totalAmount ?? 0,
      'Payment Status': mapPurchasePaymentStatusToUi(row.paymentStatus),
      Status: row.paymentStatus || 'Pending',
      _raw: row
    }
  }).sort(comparePurchaseRecordsAsc)

  return { records, inventory, suppliers, farmers, farms, crops, cropSeasons }
}

function buildPurchaseDto(values, inventory = [], suppliers = [], farmers = [], farms = [], crops = [], rawRecord = null) {
  const cleanProduct = values.Product && values.Product !== '\u2014' ? String(values.Product).trim() : ''
  if (!cleanProduct) {
    throw new Error('Please select a product before saving the purchase.')
  }

  const quantity = Number(values.Quantity)
  const rate = Number(values.Rate)
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Quantity must be greater than zero.')
  }
  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error('Please enter a valid non-negative rate.')
  }
  if (!values['Purchase Date'] || Number.isNaN(Date.parse(values['Purchase Date']))) {
    throw new Error('Enter a valid purchase date.')
  }

  const matchedProduct = inventory.find((entry) => String(entry.inventoryId) === cleanProduct || entry.itemName === cleanProduct)
  if (inventory.length > 0 && !matchedProduct) {
    throw new Error('Please select a valid product from the catalog.')
  }
  const productName = matchedProduct?.itemName || cleanProduct
  const unit = matchedProduct?.unit || values.Unit || 'Unit'

  const cleanSupplier = values.Supplier && values.Supplier !== '\u2014' ? String(values.Supplier).trim() : ''
  if (!cleanSupplier && !rawRecord?.supplierId) {
    throw new Error('Please select a supplier before saving the purchase.')
  }
  const matchedSupplier = suppliers.find((s) =>
    String(s.supplierId) === cleanSupplier ||
    s.supplierName?.trim().toLowerCase() === cleanSupplier.toLowerCase()
  )
  const supplierId = matchedSupplier?.supplierId || (cleanSupplier ? null : rawRecord?.supplierId)
  if (!supplierId) {
    throw new Error(
      suppliers.length === 0
        ? 'No suppliers available. Please ensure Masters -> Suppliers loaded or add a supplier first.'
        : 'Please select a valid supplier from the list.'
    )
  }

  let farmId = null
  let matchedFarm = null
  if (values.Farm && values.Farm !== '\u2014' && values.Farm !== '-') {
    matchedFarm = farms.find((f) => String(f.farmId) === values.Farm || f.farmName === values.Farm)
    farmId = matchedFarm ? matchedFarm.farmId : (Number(values.Farm) || null)
  }

  let cropId = null
  if (values.Crop && values.Crop !== '\u2014' && values.Crop !== '-') {
    const matchedCrop = crops.find((c) => String(c.cropId) === values.Crop || c.cropName === values.Crop)
    cropId = matchedCrop ? matchedCrop.cropId : (Number(values.Crop) || null)
  }

  const farmerId = rawRecord?.farmerId || matchedFarm?.farmerId || matchedSupplier?.farmerId || farmers[0]?.farmerId
  if (!farmerId) {
    throw new Error('No farmer profile is linked to this account or supplier. Please create a farmer in Masters -> Farmers first.')
  }

  const rawDiscount = values.Discount === '' || values.Discount === '\u2014' || values.Discount == null ? 0 : Number(values.Discount)
  const rawTax = values.Tax === '' || values.Tax === '\u2014' || values.Tax == null ? 0 : Number(values.Tax)
  if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
    throw new Error('Discount must be a valid non-negative number.')
  }
  if (!Number.isFinite(rawTax) || rawTax < 0) {
    throw new Error('Tax must be a valid non-negative number.')
  }

  const paymentStatus = mapUiPaymentStatusToApi(values['Payment Status'])
  const purchaseDate = values['Purchase Date'].includes('T') ? values['Purchase Date'] : `${values['Purchase Date']}T00:00:00`

  return {
    farmerId: Number(farmerId),
    supplierId: Number(supplierId),
    purchaseDate,
    farmId: farmId ? Number(farmId) : null,
    cropId: cropId ? Number(cropId) : null,
    notes: values.Remarks || values.Description || rawRecord?.notes || null,
    paymentStatus,
    items: [
      {
        productId: matchedProduct?.productId ? Number(matchedProduct.productId) : null,
        productName,
        unit,
        storageLocation: values.StorageLocation || rawRecord?.storageLocation || 'Main Warehouse',
        quantity,
        rate,
        discount: rawDiscount,
        taxRate: rawTax
      }
    ]
  }
}

export async function fetchNextPurchaseNoApi() {
  const res = await api.get('/api/Purchases/next-number')
  const data = res.data || {}
  const nextNo = data.nextPurchaseNo || data.purchaseNo || data.nextNumber || (typeof data === 'string' ? data : '')
  const trimmed = String(nextNo).trim()
  if (!trimmed) {
    throw new Error('The backend /api/Purchases/next-number endpoint returned an empty Purchase Number.')
  }
  return trimmed
}

export async function createPurchase(values, inventory, farms, crops, suppliers = [], farmers = []) {
  const payload = buildPurchaseDto(values, inventory, suppliers, farmers, farms, crops, null)
  const res = await api.post('/api/Purchases', payload)
  return res.data
}

export async function updatePurchase(purchaseId, values, inventory, farms, crops, rawRecord, suppliers = [], farmers = []) {
  const numericId = rawRecord?.id ?? rawRecord?.purchaseId ?? Number(purchaseId)
  const payload = buildPurchaseDto(values, inventory, suppliers, farmers, farms, crops, rawRecord)
  const res = await api.put(`/api/Purchases/${numericId}`, payload)
  return res.data
}

export async function deletePurchase(purchaseId) {
  await api.delete(`/api/Purchases/${purchaseId}`)
}

// =========================================================================
// Live Inventory & Stock Operations APIs (Stock In / Out / Transfer / Adj / Ledger / Low Stock)
// =========================================================================

export async function fetchInventoryWorkspaceApi() {
  const requests = [
    ['products', fetchInventoryList('/api/Products', { paginated: true })],
    ['directory', fetchInventoryList('/api/Inventory', { paginated: true })],
    ['locations', fetchLocationsApi()],
    ['categories', fetchInventoryList('/api/ProductCategories')],
    ['units', fetchInventoryList('/api/Units')],
    ['suppliers', fetchInventoryList('/api/Suppliers')],
    ['stockIn', fetchInventoryList('/api/Inventory/stock-in', { paginated: true })],
    ['stockOut', fetchInventoryList('/api/Inventory/stock-out', { paginated: true })],
    ['stockTransfer', fetchInventoryList('/api/Inventory/stock-transfer', { paginated: true })],
    ['stockAdjustment', fetchInventoryList('/api/Inventory/stock-adjustment', { paginated: true })],
    ['stockLedger', fetchInventoryList('/api/Inventory/ledger', { paginated: true })],
    ['lowStock', fetchInventoryList('/api/Inventory/low-stock')]
  ]

  const settled = await Promise.allSettled(requests.map(([, promise]) => promise))
  const results = {}
  const endpointErrors = {}

  requests.forEach(([key], idx) => {
    const outcome = settled[idx]
    if (outcome.status === 'fulfilled') {
      results[key] = outcome.value
    } else {
      const err = outcome.reason
      results[key] = []
      endpointErrors[key] =
        err?.friendlyMessage ||
        err?.response?.data?.message ||
        err?.message ||
        `Failed to load ${key}.`
    }
  })

  return {
    products: results.products,
    directory: results.directory,
    locations: results.locations,
    categories: results.categories,
    units: results.units,
    suppliers: results.suppliers,
    stockIn: results.stockIn,
    stockOut: results.stockOut,
    stockTransfer: results.stockTransfer,
    stockAdjustment: results.stockAdjustment,
    stockLedger: results.stockLedger,
    lowStock: results.lowStock,
    endpointErrors
  }
}

async function fetchNextNumberApi(endpoint, label) {
  const res = await api.get(endpoint)
  const data = res.data || {}
  const nextNo =
    data.nextNumber ||
    data.transactionNo ||
    data.referenceNumber ||
    data.adjustmentNumber ||
    data.transferNo ||
    data.nextPurchaseNo ||
    data.purchaseNo ||
    data.nextCode ||
    data.code ||
    (typeof data === 'string' ? data : '')
  const trimmed = String(nextNo).trim()
  if (!trimmed) {
    throw new Error(`The backend ${endpoint} endpoint returned an empty ${label}.`)
  }
  return trimmed
}

export function fetchNextStockInNoApi() {
  return fetchNextNumberApi('/api/Inventory/stock-in/next-number', 'Stock In reference')
}

export function fetchNextStockOutNoApi() {
  return fetchNextNumberApi('/api/Inventory/stock-out/next-number', 'Stock Out reference')
}

export function fetchNextStockTransferNoApi() {
  return fetchNextNumberApi('/api/Inventory/stock-transfer/next-number', 'Stock Transfer reference')
}

export function fetchNextStockAdjustmentNoApi() {
  return fetchNextNumberApi('/api/Inventory/stock-adjustment/next-number', 'Adjustment reference')
}

export async function postStockInApi(payload) {
  const res = await api.post('/api/Inventory/stock-in', payload)
  return res.data
}

export async function postStockOutApi(payload) {
  const res = await api.post('/api/Inventory/stock-out', payload)
  return res.data
}

export async function postStockTransferApi(payload) {
  const res = await api.post('/api/Inventory/stock-transfer', payload)
  return res.data
}

export async function getProductStockBreakdownApi(productId) {
  const res = await api.get(`/api/Inventory/${productId}/stock`)
  return res.data
}

export async function postStockAdjustmentApi(payload) {
  const res = await api.post('/api/Inventory/stock-adjustment', payload)
  return res.data
}

export async function fetchStockLedgerPageApi({
  page = 1,
  pageSize = 10,
  productId,
  categoryId,
  location,
  transactionType,
  search,
  fromDate,
  toDate
} = {}) {
  const params = { page, pageSize }
  if (productId) params.productId = productId
  if (categoryId) params.categoryId = categoryId
  if (location) params.location = location
  if (transactionType && transactionType !== 'All') params.transactionType = transactionType
  if (search && search.trim()) params.search = search.trim()
  if (fromDate) params.fromDate = fromDate
  if (toDate) params.toDate = toDate

  const res = await api.get('/api/Inventory/ledger', { params })
  const data = res.data || {}
  const items = Array.isArray(data) ? data : (Array.isArray(data.items) ? data.items : [])
  const totalCount = Number(data.totalCount ?? items.length) || 0
  const resolvedPageSize = Number(data.pageSize ?? pageSize) || pageSize
  const totalPages = Math.max(1, Number(data.totalPages ?? Math.ceil(totalCount / resolvedPageSize)) || 1)
  return {
    items,
    totalCount,
    page: Number(data.page ?? page) || page,
    pageSize: resolvedPageSize,
    totalPages
  }
}

export async function fetchInventorySummaryApi() {
  const res = await api.get('/api/Inventory/summary')
  return res.data || null
}
