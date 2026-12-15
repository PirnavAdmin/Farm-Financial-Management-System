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

export async function loadInventory(screen) {
  if (screen !== 'Purchases') throw new Error(`Unsupported inventory screen: ${screen}`)

  const [purchasesList, rawProducts, rawInventory, rawSuppliers, rawFarmers, rawFarms, rawCrops] = await Promise.all([
    fetchInventoryList('/api/Purchases'),
    fetchInventoryList('/api/Products', { paginated: true }).catch(() => []),
    fetchInventoryList('/api/Inventory', { paginated: true }).catch(() => []),
    fetchInventoryList('/api/Suppliers').catch(() => []),
    fetchInventoryList('/api/Farmers').catch(() => []),
    fetchInventoryList('/api/Farms').catch(() => []),
    fetchInventoryList('/api/Crop').catch(() => [])
  ])

  const suppliers = rawSuppliers.map((s) => ({
    supplierId: s.id ?? s.supplierId,
    supplierName: s.name ?? s.supplierName ?? s.companyName ?? ''
  }))
  const farmers = rawFarmers.map((f) => ({
    farmerId: f.id ?? f.farmerId,
    farmerName: f.farmerName ?? f.name ?? ''
  }))
  const farms = rawFarms.map((f) => ({
    farmId: f.id ?? f.farmId,
    farmName: f.farmName ?? f.name ?? `Farm #${f.id ?? f.farmId}`
  }))
  const crops = rawCrops.map((c) => ({
    cropId: c.id ?? c.cropId,
    cropName: c.cropName ?? c.name ?? '',
    cropType: c.cropType ?? ''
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
  })

  return { records, inventory, suppliers, farmers, farms, crops }
}

function buildPurchaseDto(values, inventory = [], suppliers = [], farmers = [], farms = [], crops = [], rawRecord = null) {
  const quantity = Number(values.Quantity)
  const rate = Number(values.Rate)
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(rate) || rate < 0) {
    throw new Error('Enter a positive quantity and a valid non-negative rate.')
  }
  if (!values['Purchase Date'] || Number.isNaN(Date.parse(values['Purchase Date']))) {
    throw new Error('Enter a valid purchase date.')
  }

  const matchedProduct = inventory.find((entry) => String(entry.inventoryId) === values.Product || entry.itemName === values.Product)
  const productName = matchedProduct?.itemName || values.Product || 'Agricultural Input'
  const unit = matchedProduct?.unit || values.Unit || 'Unit'

  const cleanSupplier = values.Supplier && values.Supplier !== '\u2014' ? values.Supplier.trim() : ''
  const matchedSupplier = suppliers.find((s) =>
    String(s.supplierId) === cleanSupplier ||
    s.supplierName?.toLowerCase() === cleanSupplier.toLowerCase()
  )
  const supplierId = matchedSupplier?.supplierId || rawRecord?.supplierId || suppliers[0]?.supplierId
  if (!supplierId) {
    throw new Error('No supplier available. Please create a supplier in Masters -> Suppliers first.')
  }

  const farmerId = rawRecord?.farmerId || farmers[0]?.farmerId || 1

  let farmId = null
  if (values.Farm && values.Farm !== '\u2014' && values.Farm !== '-') {
    const matchedFarm = farms.find((f) => String(f.farmId) === values.Farm || f.farmName === values.Farm)
    farmId = matchedFarm ? matchedFarm.farmId : (Number(values.Farm) || null)
  }

  let cropId = null
  if (values.Crop && values.Crop !== '\u2014' && values.Crop !== '-') {
    const matchedCrop = crops.find((c) => String(c.cropId) === values.Crop || c.cropName === values.Crop)
    cropId = matchedCrop ? matchedCrop.cropId : (Number(values.Crop) || null)
  }

  const discount = Number(values.Discount && values.Discount !== '\u2014' ? values.Discount : 0) || 0
  const taxRate = Number(values.Tax && values.Tax !== '\u2014' ? values.Tax : 0) || 0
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
        discount,
        taxRate
      }
    ]
  }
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
