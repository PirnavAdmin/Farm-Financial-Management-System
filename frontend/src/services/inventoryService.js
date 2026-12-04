import api from './api'
import {
  addLocalPurchase,
  deleteLocalPurchase,
  getLocalCrops,
  getLocalFarms,
  getLocalInventory,
  getLocalRecords,
  setLocalRecords,
  updateLocalPurchase
} from '../Inventory/localInventoryStore.js'

const options = (timeout = 15000) => {
  const token = localStorage.getItem('agriman_access_token') || sessionStorage.getItem('agriman_access_token')
  const baseURL = import.meta.env.DEV ? '' : (import.meta.env.VITE_API_BASE_URL || api.defaults.baseURL)
  return {
    baseURL,
    timeout,
    headers: {
      'ngrok-skip-browser-warning': 'true',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }
  }
}

export function unwrapList(value) {
  if (!value) return []
  if (Array.isArray(value)) return value
  const candidate = value?.data?.items ?? value?.data ?? value?.items
  if (Array.isArray(candidate)) return candidate
  if (typeof value === 'object' && !Array.isArray(value)) {
    if (value.id !== undefined || value.purchaseId !== undefined || value.inventoryId !== undefined) {
      return [value]
    }
  }
  return []
}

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
  if (screen === 'Purchases') {
    try {
      const [purchasesRes, productsRes, inventoryRes, suppliersRes, farmersRes, farmsRes, cropsRes] = await Promise.all([
        api.get('/api/Purchases', options()),
        api.get('/api/Products?page=1&pageSize=100', options()).catch(() => ({ data: [] })),
        api.get('/api/Inventory?page=1&pageSize=100', options()).catch(() => ({ data: [] })),
        api.get('/api/Suppliers', options()).catch(() => ({ data: [] })),
        api.get('/api/Farmers', options()).catch(() => ({ data: [] })),
        api.get('/api/Farms', options()).catch(() => ({ data: [] })),
        api.get('/api/Crop', options()).catch(() => ({ data: [] }))
      ])

      const purchasesList = unwrapList(purchasesRes.data)
      const rawProducts = unwrapList(productsRes.data)
      const rawInventory = unwrapList(inventoryRes.data)
      const suppliers = unwrapList(suppliersRes.data).map((s) => ({
        supplierId: s.id ?? s.supplierId,
        supplierName: s.name ?? s.supplierName ?? s.companyName ?? ''
      }))
      const farmers = unwrapList(farmersRes.data).map((f) => ({
        farmerId: f.id ?? f.farmerId,
        farmerName: f.farmerName ?? f.name ?? ''
      }))
      const farms = unwrapList(farmsRes.data).map((f) => ({
        farmId: f.id ?? f.farmId,
        farmName: f.farmName ?? f.name ?? `Farm #${f.id ?? f.farmId}`
      }))
      const crops = unwrapList(cropsRes.data).map((c) => ({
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

      setLocalRecords(screen, records)
      return { records, inventory, suppliers, farmers, farms, crops, isLocalFallback: false }
    } catch (err) {
      if (err?.response) {
        throw err
      }
      const localRecords = getLocalRecords(screen)
      return {
        records: localRecords,
        inventory: getLocalInventory(),
        suppliers: [],
        farmers: [],
        farms: getLocalFarms(),
        crops: getLocalCrops(),
        isLocalFallback: true
      }
    }
  }

  return {
    records: getLocalRecords(screen),
    inventory: getLocalInventory(),
    suppliers: [],
    farmers: [],
    farms: getLocalFarms(),
    crops: getLocalCrops(),
    isLocalFallback: true
  }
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
        productName,
        unit,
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
  try {
    const res = await api.post('/api/Purchases', payload, options())
    return res.data
  } catch (err) {
    if (err?.response) {
      throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to save purchase.')
    }
    return addLocalPurchase(values, farms, crops, inventory)
  }
}

export async function updatePurchase(purchaseId, values, inventory, farms, crops, rawRecord, suppliers = [], farmers = []) {
  const numericId = rawRecord?.id ?? rawRecord?.purchaseId ?? Number(purchaseId)
  const payload = buildPurchaseDto(values, inventory, suppliers, farmers, farms, crops, rawRecord)
  try {
    const res = await api.put(`/api/Purchases/${numericId}`, payload, options())
    return res.data
  } catch (err) {
    if (err?.response) {
      throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to update purchase.')
    }
    updateLocalPurchase(purchaseId, values)
  }
}

export async function deletePurchase(purchaseId) {
  try {
    await api.delete(`/api/Purchases/${purchaseId}`, options())
  } catch (err) {
    if (err?.response) {
      throw new Error(err.friendlyMessage || err.response?.data?.message || 'Failed to delete purchase.')
    }
    deleteLocalPurchase(purchaseId)
  }
}

// =========================================================================
// Live Inventory & Stock Operations APIs (Stock In / Out / Transfer / Adj / Ledger / Low Stock)
// =========================================================================

export async function fetchInventoryWorkspaceApi() {
  const requests = [
    ['products', api.get('/api/Products?page=1&pageSize=100', options())],
    ['directory', api.get('/api/Inventory?page=1&pageSize=100', options())],
    ['categories', api.get('/api/ProductCategories', options())],
    ['units', api.get('/api/Units', options())],
    ['suppliers', api.get('/api/Suppliers', options())],
    ['stockIn', api.get('/api/Inventory/stock-in?page=1&pageSize=100', options())],
    ['stockOut', api.get('/api/Inventory/stock-out?page=1&pageSize=100', options())],
    ['stockTransfer', api.get('/api/Inventory/stock-transfer?page=1&pageSize=100', options())],
    ['stockAdjustment', api.get('/api/Inventory/stock-adjustment?page=1&pageSize=100', options())],
    ['stockLedger', api.get('/api/Inventory/ledger?page=1&pageSize=100', options())],
    ['lowStock', api.get('/api/Inventory/low-stock', options())]
  ]

  const settled = await Promise.allSettled(requests.map(([, promise]) => promise))
  const results = {}
  const endpointErrors = {}

  requests.forEach(([key], idx) => {
    const outcome = settled[idx]
    if (outcome.status === 'fulfilled') {
      results[key] = unwrapList(outcome.value?.data)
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

  const coreKeys = ['products', 'stockIn', 'stockOut', 'stockTransfer', 'stockAdjustment', 'stockLedger', 'lowStock']
  if (coreKeys.every((key) => Boolean(endpointErrors[key]))) {
    throw new Error(endpointErrors.products || 'Unable to reach inventory backend endpoints.')
  }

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
  const res = await api.post('/api/Inventory/stock-in', payload, options())
  return res.data
}

export async function postStockOutApi(payload) {
  const res = await api.post('/api/Inventory/stock-out', payload, options())
  return res.data
}

export async function postStockTransferApi(payload) {
  const res = await api.post('/api/Inventory/stock-transfer', payload, options())
  return res.data
}

export async function postStockAdjustmentApi(payload) {
  const res = await api.post('/api/Inventory/stock-adjustment', payload, options())
  return res.data
}
