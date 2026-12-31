import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  ADJUSTMENT_REASONS,
  USAGE_PURPOSES,
} from './inventoryMockData.js'
import {
  compareCodeOrRefAsc,
  compareLedgerAsc,
  fetchInventoryWorkspaceApi,
  postStockAdjustmentApi,
  postStockInApi,
  postStockOutApi,
  postStockTransferApi,
} from '../services/inventoryService.js'
import { emitNotificationsUpdated } from '../Notifications/notificationFeed.js'

const InventoryContext = createContext(null)

export function mapLedgerTypeToUi(rawType = '') {
  const t = String(rawType).trim()
  if (t === 'StockIn' || t === 'Stock In') return 'Stock In'
  if (t === 'StockOut' || t === 'Stock Out') return 'Stock Out'
  if (t === 'TransferIn' || t === 'TransferOut' || t === 'Stock Transfer') return 'Stock Transfer'
  if (t === 'Adjustment' || t === 'Stock Adjustment') return 'Stock Adjustment'
  if (t === 'Opening' || t === 'Opening Stock') return 'Opening Stock'
  return t || 'Stock Movement'
}

export function InventoryProvider({ children }) {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [categoryOptions, setCategoryOptions] = useState([])
  const [locations, setLocations] = useState([])
  const [units, setUnits] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [stockInRecords, setStockInRecords] = useState([])
  const [stockOutRecords, setStockOutRecords] = useState([])
  const [stockTransferRecords, setStockTransferRecords] = useState([])
  const [stockAdjustmentRecords, setStockAdjustmentRecords] = useState([])
  const [stockLedgerRecords, setStockLedgerRecords] = useState([])
  const [apiLowStock, setApiLowStock] = useState([])
  const [prefilledStockInProduct, setPrefilledStockInProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [endpointErrors, setEndpointErrors] = useState({})

  const applyWorkspaceData = useCallback((data) => {
    setError('')
    setEndpointErrors(data.endpointErrors || {})

      // Build per-product primary storage location map from backend locations + Inventory directory
      const locByProduct = new Map()
      const allLocations = new Set()
      ;(Array.isArray(data.locations) ? data.locations : []).forEach((loc) => {
        const trimmed = String(loc || '').trim()
        if (trimmed) allLocations.add(trimmed)
      })
      ;(data.directory || []).forEach((d) => {
        if (d.storageLocation) {
          allLocations.add(d.storageLocation)
          if (!locByProduct.has(d.productId) || Number(d.currentStock) > 0) {
            locByProduct.set(d.productId, d.storageLocation)
          }
        }
      })
      setLocations([...allLocations].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })))

      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategoryOptions(data.categories.filter((c) => c && c.name))
        const names = [...new Set(data.categories.map((c) => c.name).filter(Boolean))]
        if (names.length > 0) setCategories(names)
      }

      if (Array.isArray(data.units) && data.units.length > 0) {
        const codes = [...new Set(data.units.map((u) => u.shortCode || u.name).filter(Boolean))]
        if (codes.length > 0) setUnits(codes)
      }

      if (Array.isArray(data.suppliers)) {
        setSuppliers(data.suppliers)
      }

      const productById = new Map()
      const mappedProducts = (data.products || [])
        .map((p) => {
          const obj = {
            id: p.id,
            productCode: p.productCode || p.code || '',
            productName: p.productName || p.name || '',
            category: p.categoryName || p.category || 'General',
            unit: p.unitShortCode || p.unit || 'Unit',
            minimumStockLevel: Number(p.reorderLevel ?? p.minimumStockLevel ?? 0) || 0,
            openingStock: Number(p.currentStock ?? 0) || 0,
            currentStock: Number(p.currentStock ?? 0) || 0,
            reservedStock: Number(p.reservedStock ?? 0) || 0,
            costPrice: Number(p.standardCost ?? p.unitPrice ?? 0) || 0,
            description: p.description || '',
            storageLocation: locByProduct.get(p.id) || 'Main Warehouse',
            supplier: '',
            status: p.isActive === false ? 'Inactive' : (p.status || 'Active'),
          }
          productById.set(p.id, obj)
          return obj
        })
        .sort((a, b) => compareCodeOrRefAsc(a.productCode, b.productCode, a.id, b.id))
      setProducts(mappedProducts)

      setStockInRecords(
        (data.stockIn || [])
          .map((row) => {
            const prod = productById.get(row.productId)
            return {
              rawId: row.id,
              id: row.transactionNo || row.referenceNumber || `SIN-${row.id}`,
              productId: row.productId,
              productCode: row.productCode || prod?.productCode || '',
              productName: row.productName || prod?.productName || '',
              category: row.categoryName || prod?.category || 'General',
              quantity: Number(row.quantity) || 0,
              unit: row.unit || prod?.unit || '',
              unitPrice: Number(row.unitPrice) || 0,
              totalAmount: Number(row.totalValue ?? (Number(row.quantity) * Number(row.unitPrice))) || 0,
              supplierName: row.supplierName || '',
              purchaseDate: row.transactionDate?.slice(0, 10) || '',
              invoiceNumber: row.invoiceNumber || row.referenceNumber || '',
              storageLocation: row.storageLocation || 'Main Warehouse',
              remarks: row.remarks || '',
              createdAt: row.transactionDate || '',
            }
          })
          .sort((a, b) => compareCodeOrRefAsc(a.id, b.id, a.rawId, b.rawId))
      )

      setStockOutRecords(
        (data.stockOut || [])
          .map((row) => {
            const prod = productById.get(row.productId)
            return {
              rawId: row.id,
              id: row.transactionNo || row.referenceNumber || `SOUT-${row.id}`,
              productId: row.productId,
              productCode: row.productCode || prod?.productCode || '',
              productName: row.productName || prod?.productName || '',
              category: row.categoryName || prod?.category || 'General',
              quantity: Math.abs(Number(row.quantity) || 0),
              unit: row.unit || prod?.unit || '',
              usagePurpose: row.purpose || row.referenceType || 'Field Application',
              issueDate: row.transactionDate?.slice(0, 10) || '',
              issuedTo: row.issuedTo || 'Field Operation',
              referenceNumber: row.reference || row.referenceNumber || '',
              storageLocation: row.storageLocation || 'Main Warehouse',
              remarks: row.remarks || '',
              createdAt: row.transactionDate || '',
            }
          })
          .sort((a, b) => compareCodeOrRefAsc(a.id, b.id, a.rawId, b.rawId))
      )

      // Show one clean row per transfer pair (TransferOut has source + destination)
      const transferOutRows = (data.stockTransfer || []).filter(
        (row) => row.transactionType === 'TransferOut'
      )
      setStockTransferRecords(
        transferOutRows
          .map((row) => {
            const prod = productById.get(row.productId)
            return {
              rawId: row.id,
              id: (row.referenceNumber || `STR-${row.id}`).replace(/-OUT$/i, ''),
              productId: row.productId,
              productCode: row.productCode || prod?.productCode || '',
              productName: row.productName || prod?.productName || '',
              category: row.categoryName || prod?.category || 'General',
              quantity: Math.abs(Number(row.quantity) || 0),
              unit: row.unit || prod?.unit || '',
              sourceLocation: row.fromLocation || row.storageLocation || 'Main Warehouse',
              destinationLocation: row.toLocation || '',
              transferDate: row.transactionDate?.slice(0, 10) || '',
              referenceNumber: row.reference || row.referenceNumber || '',
              remarks: row.remarks || '',
              createdAt: row.transactionDate || '',
            }
          })
          .sort((a, b) => compareCodeOrRefAsc(a.id, b.id, a.rawId, b.rawId))
      )

      setStockAdjustmentRecords(
        (data.stockAdjustment || [])
          .map((row) => {
            const prod = productById.get(row.productId)
            return {
              rawId: row.id,
              id: row.adjustmentNumber || `ADJ-${row.id}`,
              productId: row.productId,
              productCode: row.productCode || prod?.productCode || '',
              productName: row.productName || prod?.productName || '',
              category: row.categoryName || row.category || prod?.category || 'General',
              unit: row.unit || prod?.unit || '',
              storageLocation: row.storageLocation || row.location || 'Main Warehouse',
              systemStock: Number(row.bookStock) || 0,
              physicalStock: Number(row.physicalStock) || 0,
              difference: Number(row.differenceQty ?? row.difference) || 0,
              adjustmentType: row.adjustmentType || 'Reconciliation',
              reason: row.reason || 'Physical Count Discrepancy',
              approvedBy: row.approvedBy || '',
              adjustmentDate: row.adjustmentDate?.slice(0, 10) || '',
              remarks: row.remarks || '',
              createdAt: row.adjustmentDate || '',
            }
          })
          .sort((a, b) => compareCodeOrRefAsc(a.id, b.id, a.rawId, b.rawId))
      )

      setStockLedgerRecords(
        (data.stockLedger || [])
          .map((row) => {
            const prod = productById.get(row.productId)
            const qty = Number(row.quantity) || 0
            const uiType = row.referenceType === 'InitialStock'
              ? 'Opening Stock'
              : mapLedgerTypeToUi(row.transactionType)
            return {
              rawId: Number(row.id) || 0,
              rawDate: row.transactionDate || '',
              id: `LED-${row.id}`,
              date: row.transactionDate?.slice(0, 10) || '',
              transactionId: row.referenceNumber || `TX-${row.id}`,
              productCode: row.productCode || prod?.productCode || '',
              productName: row.productName || prod?.productName || '',
              category: row.categoryName || row.category || prod?.category || 'General',
              type: uiType,
              inwardQty: qty > 0 ? qty : 0,
              outwardQty: qty < 0 ? Math.abs(qty) : 0,
              balance: Number(row.balanceAfterTransaction ?? row.balanceAfter ?? 0) || 0,
              unit: row.unit || prod?.unit || '',
              partyOrLocation: row.partyOrReference || row.storageLocation || row.referenceType || 'Main Warehouse',
              remarks: row.cleanRemarks ?? row.notes ?? '',
            }
          })
          .sort(compareLedgerAsc)
      )

      if (!data.endpointErrors?.lowStock && Array.isArray(data.lowStock)) {
        setApiLowStock(
          data.lowStock.map((item) => ({
            id: `${item.productId}-${item.storageLocation || item.location || 'Main Warehouse'}`,
            productId: item.productId,
            productCode: item.productCode || '',
            productName: item.productName || '',
            description: item.description || productById.get(item.productId)?.description || '',
            category: item.categoryName || 'General',
            storageLocation: item.storageLocation || item.location || 'Main Warehouse',
            currentStock: Number(item.currentStock) || 0,
            minimumStockLevel: Number(item.reorderLevel) || 0,
            costPrice: Number(item.standardCost) || 0,
            deficit: Number(item.deficit) || 0,
            estimatedReorderCost: Number(item.estimatedReorderCost) || 0,
            unit: item.unit || 'Unit',
            severity: item.severity || (Number(item.currentStock) <= 0 ? 'Out of Stock' : 'Low Stock'),
            healthPercent: Number(item.healthPercent) || 0,
          }))
        )
      } else {
        setApiLowStock([])
      }
  }, [])

  const refreshInventoryData = useCallback(async () => {
    setLoading(true)
    setError('')
    setEndpointErrors({})
    try {
      const data = await fetchInventoryWorkspaceApi()
      applyWorkspaceData(data)
    } catch (err) {
      setError(err?.friendlyMessage || err?.message || 'Unable to load inventory data from backend.')
    } finally {
      setLoading(false)
    }
  }, [applyWorkspaceData])

  useEffect(() => {
    let active = true
    fetchInventoryWorkspaceApi()
      .then((data) => {
        if (active) {
          applyWorkspaceData(data)
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.friendlyMessage || err?.message || 'Unable to load inventory data from backend.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyWorkspaceData])

  const lowStockProducts = useMemo(() => {
    return [...apiLowStock].sort((a, b) => {
      const codeCmp = compareCodeOrRefAsc(a.productCode, b.productCode, a.productId, b.productId)
      if (codeCmp !== 0) return codeCmp
      return String(a.storageLocation || '').localeCompare(String(b.storageLocation || ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
    })
  }, [apiLowStock])

  const recordStockIn = useCallback(async (entry) => {
    const qty = Number(entry.quantity)
    const unitPrice = Number(entry.unitPrice) || 0
    const product = products.find((p) => p.id === Number(entry.productId) || p.productCode === entry.productCode)
    const storageLocation = entry.storageLocation || product?.storageLocation || 'Main Warehouse'
    const dateVal = entry.purchaseDate ? `${entry.purchaseDate}T00:00:00` : undefined

    const res = await postStockInApi({
      productId: Number(entry.productId || product?.id),
      storageLocation,
      quantity: qty,
      unitPrice,
      supplierId: entry.supplierId ? Number(entry.supplierId) : undefined,
      supplierName: entry.supplierName || undefined,
      referenceType: 'Purchase',
      referenceNumber: entry.invoiceNumber || undefined,
      transactionDate: dateVal,
      notes: entry.remarks || undefined,
    })

    await refreshInventoryData()
    emitNotificationsUpdated()
    return res
  }, [products, refreshInventoryData])

  const recordStockOut = useCallback(async (entry) => {
    const qty = Number(entry.quantity)
    const targetProduct = products.find((p) => p.id === Number(entry.productId) || p.productCode === entry.productCode)
    if (!targetProduct) throw new Error('Please select a valid inventory product.')
    if (qty <= 0) throw new Error('Issued quantity must be greater than zero.')

    const storageLocation = entry.storageLocation || targetProduct.storageLocation || 'Main Warehouse'
    const dateVal = entry.issueDate ? `${entry.issueDate}T00:00:00` : undefined

    const res = await postStockOutApi({
      productId: Number(targetProduct.id),
      storageLocation,
      quantity: qty,
      issuedTo: entry.issuedTo || 'Field Operation',
      purpose: entry.usagePurpose || 'Field Application',
      referenceType: 'FieldUsage',
      referenceNumber: entry.referenceNumber || undefined,
      transactionDate: dateVal,
      notes: entry.remarks || undefined,
    })

    await refreshInventoryData()
    emitNotificationsUpdated()
    return res
  }, [products, refreshInventoryData])

  const recordStockTransfer = useCallback(async (entry) => {
    const qty = Number(entry.quantity)
    const targetProduct = products.find((p) => p.id === Number(entry.productId) || p.productCode === entry.productCode)
    if (!targetProduct) throw new Error('Please select a valid product to transfer.')
    if (qty <= 0) throw new Error('Transfer quantity must be greater than zero.')
    if (!entry.sourceLocation || !entry.destinationLocation) {
      throw new Error('Source location and destination location are both required.')
    }
    if (entry.sourceLocation === entry.destinationLocation) {
      throw new Error('Source location and destination location cannot be the same.')
    }

    const dateVal = entry.transferDate ? `${entry.transferDate}T00:00:00` : undefined
    const res = await postStockTransferApi({
      productId: Number(targetProduct.id),
      fromLocation: entry.sourceLocation,
      toLocation: entry.destinationLocation,
      quantity: qty,
      referenceNumber: entry.referenceNumber || undefined,
      transactionDate: dateVal,
      notes: entry.remarks || undefined,
    })

    await refreshInventoryData()
    emitNotificationsUpdated()
    return res
  }, [products, refreshInventoryData])

  const recordStockAdjustment = useCallback(async (entry) => {
    const physical = Number(entry.physicalStock)
    const targetProduct = products.find((p) => p.id === Number(entry.productId) || p.productCode === entry.productCode)
    if (!targetProduct) throw new Error('Please select a valid inventory product.')
    if (physical < 0 || Number.isNaN(physical)) {
      throw new Error('Actual physical stock count cannot be negative.')
    }

    const storageLocation = entry.storageLocation || targetProduct.storageLocation || 'Main Warehouse'
    const dateVal = entry.adjustmentDate ? `${entry.adjustmentDate}T00:00:00` : undefined

    const res = await postStockAdjustmentApi({
      productId: Number(targetProduct.id),
      storageLocation,
      physicalStock: physical,
      reason: entry.reason || 'Physical Count Discrepancy',
      approvedBy: entry.approvedBy || undefined,
      adjustmentDate: dateVal,
      remarks: entry.remarks || undefined,
    })

    await refreshInventoryData()
    emitNotificationsUpdated()
    return res
  }, [products, refreshInventoryData])

  const addProduct = useCallback(() => {
    refreshInventoryData()
  }, [refreshInventoryData])

  const updateProduct = useCallback(() => {
    refreshInventoryData()
  }, [refreshInventoryData])

  const deleteProduct = useCallback(() => {
    refreshInventoryData()
  }, [refreshInventoryData])

  const resetToDefaults = useCallback(() => {
    refreshInventoryData()
  }, [refreshInventoryData])

  const value = {
    products,
    categories,
    categoryOptions,
    locations,
    units,
    suppliers,
    usagePurposes: USAGE_PURPOSES,
    adjustmentReasons: ADJUSTMENT_REASONS,
    stockInRecords,
    stockOutRecords,
    stockTransferRecords,
    stockAdjustmentRecords,
    stockLedgerRecords,
    lowStockProducts,
    loading,
    error,
    endpointErrors,
    prefilledStockInProduct,
    setPrefilledStockInProduct,
    refreshInventoryData,
    addProduct,
    updateProduct,
    deleteProduct,
    recordStockIn,
    recordStockOut,
    recordStockTransfer,
    recordStockAdjustment,
    resetToDefaults,
  }

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>
}

export function useInventoryContext() {
  const context = useContext(InventoryContext)
  if (!context) {
    throw new Error('useInventoryContext must be used within an InventoryProvider')
  }
  return context
}
