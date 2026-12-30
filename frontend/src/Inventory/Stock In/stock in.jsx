import { useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  TriangleAlert,
  ClipboardList,
  IndianRupee,
  PackageCheck,
  PackagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search
} from 'lucide-react'
import { useInventoryContext } from '../InventoryContext'
import useLocationStock from '../useLocationStock'
import AutoReferenceField from '../AutoReferenceField'
import {
  fetchNextStockInNoApi,
  getTodayIstDate,
  getUnitQuantityRules,
} from '../../services/inventoryService'
import { useLocalization } from '../../LocalizationContext.jsx'
import '../inventory.css'
import './stock in.css'

function getCategoryClass(cat = '') {
  const c = cat.toLowerCase()
  if (c.includes('seed')) return 'inv-cat-seeds'
  if (c.includes('fertil')) return 'inv-cat-fertilizers'
  if (c.includes('pestic')) return 'inv-cat-pesticides'
  if (c.includes('spray') || c.includes('chem')) return 'inv-cat-chemicals'
  if (c.includes('part')) return 'inv-cat-parts'
  return 'inv-cat-consumables'
}

const receivedQuantityFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 20 })
const stockInCurrencyFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

const STOCK_IN_COLUMNS = [
  { key: 'receiptNo', label: 'Receipt No', width: 14, align: 'center' },
  { key: 'purchaseDate', label: 'Purchase Date', width: 10, align: 'center' },
  { key: 'productDetails', label: 'Product Details', width: 17, align: 'left' },
  { key: 'category', label: 'Category', width: 10, align: 'center' },
  { key: 'receivedQty', label: 'Received Qty', width: 10, align: 'right' },
  { key: 'unitRate', label: 'Unit Rate', width: 8, align: 'right' },
  { key: 'totalAmount', label: 'Total Amount', width: 9, align: 'right' },
  { key: 'supplier', label: 'Supplier', width: 11, align: 'left' },
  { key: 'remarks', label: 'Remarks', width: 11, align: 'left' }
]

export default function StockIn() {
  const { t } = useLocalization()
  const {
    products,
    categories,
    locations,
    suppliers,
    stockInRecords,
    recordStockIn,
    loading,
    error,
    endpointErrors,
    refreshInventoryData,
    prefilledStockInProduct,
    setPrefilledStockInProduct,
  } = useInventoryContext()
  const stockInError = endpointErrors?.stockIn || error
  const categoryOptions = useMemo(
    () => [...new Set([...(categories || []), ...stockInRecords.map((record) => record.category)].filter(Boolean))],
    [categories, stockInRecords]
  )

  // Modal open state
  const [isModalOpen, setIsModalOpen] = useState(() => Boolean(prefilledStockInProduct))

  const todayIst = getTodayIstDate()

  // Active master lists from backend
  const activeProducts = useMemo(
    () => (products || []).filter((p) => String(p?.status || 'Active').trim().toLowerCase() !== 'inactive'),
    [products]
  )
  const activeSuppliers = useMemo(
    () =>
      (suppliers || [])
        .filter((s) => String(s?.status || 'Active').trim().toLowerCase() !== 'inactive')
        .map((s) => ({
          id: String(s.id ?? s.supplierId ?? ''),
          name: String(s.supplierName || s.name || '').trim(),
          code: String(s.supplierCode || '').trim(),
        }))
        .filter((s) => s.id && s.name),
    [suppliers]
  )

  // Form states
  const [selectedProductId, setSelectedProductId] = useState(() =>
    prefilledStockInProduct ? String(prefilledStockInProduct.id) : ''
  )
  const [selectedSupplierId, setSelectedSupplierId] = useState(() =>
    prefilledStockInProduct?.supplierId ? String(prefilledStockInProduct.supplierId) : ''
  )
  const [receivedQty, setReceivedQty] = useState(() => {
    const qty = prefilledStockInProduct?.suggestedQty ?? prefilledStockInProduct?.deficit
    return qty ? String(qty) : ''
  })
  const [unitPrice, setUnitPrice] = useState(() =>
    prefilledStockInProduct?.costPrice != null && prefilledStockInProduct.costPrice !== ''
      ? String(prefilledStockInProduct.costPrice)
      : ''
  )
  const [purchaseDate, setPurchaseDate] = useState(() => getTodayIstDate())
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [storageLocation, setStorageLocation] = useState(() =>
    prefilledStockInProduct?.storageLocation || ''
  )
  const [remarks, setRemarks] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState('')

  // Search & filter for table
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [page, setPage] = useState(1)
  const pageSize = 8

  // Clear consumed Low Stock prefill once mounted
  useEffect(() => {
    if (prefilledStockInProduct) {
      setPrefilledStockInProduct(null)
    }
  }, [prefilledStockInProduct, setPrefilledStockInProduct])

  // Selected product & supplier objects
  const selectedProduct = useMemo(() => {
    return activeProducts.find((p) => String(p.id) === String(selectedProductId)) || null
  }, [activeProducts, selectedProductId])

  const selectedSupplier = useMemo(() => {
    return activeSuppliers.find((s) => s.id === String(selectedSupplierId)) || null
  }, [activeSuppliers, selectedSupplierId])

  const effectiveStorageLocation = useMemo(() => {
    if (storageLocation && locations.includes(storageLocation)) return storageLocation
    return locations[0] || ''
  }, [storageLocation, locations])

  const { getAvailableAt, loadingStock } = useLocationStock(selectedProduct?.id)

  const availableAtLocation = selectedProduct
    ? getAvailableAt(effectiveStorageLocation, selectedProduct.currentStock)
    : 0

  const qtyRules = useMemo(() => getUnitQuantityRules(selectedProduct?.unit), [selectedProduct?.unit])

  // Auto calculate total (NaN / invalid guarded)
  const totalAmount = useMemo(() => {
    const q = Number(receivedQty)
    const p = Number(unitPrice)
    if (!Number.isFinite(q) || q <= 0 || unitPrice === '' || !Number.isFinite(p) || p < 0) {
      return 0
    }
    return q * p
  }, [receivedQty, unitPrice])

  const updatedStockAfterReceipt = useMemo(() => {
    if (!selectedProduct) return 0
    const q = Number(receivedQty)
    return availableAtLocation + (Number.isFinite(q) && q > 0 ? q : 0)
  }, [selectedProduct, availableAtLocation, receivedQty])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // Handle product selection change (always clears/replaces stale product fields)
  const handleProductChange = (e) => {
    const prodId = e.target.value
    setSelectedProductId(prodId)
    setFormError('')

    if (!prodId) {
      setUnitPrice('')
      setReceivedQty('')
      return
    }

    const found = activeProducts.find((p) => String(p.id) === String(prodId))
    if (found) {
      setUnitPrice(found.costPrice != null ? String(found.costPrice) : '')
      if (found.storageLocation && locations.includes(found.storageLocation)) {
        setStorageLocation(found.storageLocation)
      } else if (locations.length > 0 && !locations.includes(storageLocation)) {
        setStorageLocation(locations[0])
      }
    }
  }

  const handleResetForm = () => {
    setSelectedProductId('')
    setSelectedSupplierId('')
    setReceivedQty('')
    setUnitPrice('')
    setPurchaseDate(getTodayIstDate())
    setInvoiceNumber('')
    setStorageLocation(locations[0] || '')
    setRemarks('')
    setFormError('')
  }

  // Handle save stock in
  const handleSubmitStockIn = async (e) => {
    e.preventDefault()
    if (submitting || loadingStock) return
    setFormError('')

    if (!selectedProduct) {
      setFormError(t('Please select a valid active product from Products Master.'))
      return
    }

    if (endpointErrors?.suppliers) {
      setFormError(`${t('Unable to load suppliers')}: ${endpointErrors.suppliers}`)
      return
    }
    if (!activeSuppliers.length) {
      setFormError(t('No active suppliers available. Please create a supplier in Masters -> Suppliers first.'))
      return
    }
    if (!selectedSupplier) {
      setFormError(t('Please select an active supplier from Suppliers Master.'))
      return
    }

    if (endpointErrors?.locations && !effectiveStorageLocation) {
      setFormError(`${t('Unable to load storage locations')}: ${endpointErrors.locations}`)
      return
    }
    if (!effectiveStorageLocation) {
      setFormError(t('Please select a valid backend storage location.'))
      return
    }

    const qty = Number(receivedQty)
    if (receivedQty === '' || !Number.isFinite(qty) || qty <= 0) {
      setFormError(t('Received quantity must be greater than zero.'))
      return
    }
    if (qtyRules.isDiscrete && !Number.isInteger(qty)) {
      setFormError(
        `${t('Received quantity for')} ${selectedProduct.unit} ${t('must be a whole number.')}`
      )
      return
    }
    const [, decPart = ''] = String(receivedQty).trim().split('.')
    if (decPart.length > qtyRules.maxDecimals) {
      setFormError(
        `${t('Received quantity for')} ${selectedProduct.unit || t('this unit')} ${t('supports at most')} ${qtyRules.maxDecimals} ${t('decimal places.')}`
      )
      return
    }

    const price = Number(unitPrice)
    if (unitPrice === '' || !Number.isFinite(price) || price < 0) {
      setFormError(t('Please enter a valid non-negative unit purchase price.'))
      return
    }

    const currentTodayIst = getTodayIstDate()
    if (!purchaseDate || Number.isNaN(Date.parse(purchaseDate))) {
      setFormError(t('Please enter a valid Purchase / Delivery date.'))
      return
    }
    if (purchaseDate > currentTodayIst) {
      setFormError(t('Purchase / Delivery date cannot be in the future.'))
      return
    }

    const normalizedRef = invoiceNumber.trim().toLowerCase()
    if (normalizedRef) {
      const duplicate = stockInRecords.find((rec) => {
        const recId = String(rec.id || '').trim().toLowerCase()
        const recInv = String(rec.invoiceNumber || '').trim().toLowerCase()
        if (recId === normalizedRef && recId.startsWith('pur-')) return true
        return String(rec.productId) === String(selectedProduct.id) && (recId === normalizedRef || recInv === normalizedRef)
      })
      if (duplicate) {
        setFormError(
          `Duplicate Stock In prevented: "${invoiceNumber.trim()}" is already recorded (${duplicate.id}). Purchases already credit stock automatically.`
        )
        return
      }
    }

    setSubmitting(true)
    try {
      const saved = await recordStockIn({
        productId: selectedProduct.id,
        productCode: selectedProduct.productCode,
        productName: selectedProduct.productName,
        category: selectedProduct.category,
        quantity: qty,
        unit: selectedProduct.unit,
        unitPrice: price,
        supplierId: Number(selectedSupplier.id),
        supplierName: selectedSupplier.name,
        purchaseDate,
        invoiceNumber: invoiceNumber.trim() || undefined,
        storageLocation: effectiveStorageLocation,
        remarks: remarks.trim(),
      })

      const txLabel = saved?.transactionNo ? ` (${saved.transactionNo})` : ''
      showToast(
        `${t('Stock In recorded')}${txLabel}: +${receivedQuantityFormat.format(qty)} ${selectedProduct.unit} — ${selectedProduct.productName}`
      )
      handleResetForm()
      setIsModalOpen(false)
    } catch (err) {
      setFormError(err.friendlyMessage || err.message || t('Failed to save stock in entry.'))
    } finally {
      setSubmitting(false)
    }
  }

  // Filtered transactions for the table
  const filteredRecords = useMemo(() => {
    return stockInRecords.filter((rec) => {
      const q = query.trim().toLowerCase()
      const matchesQuery =
        !q ||
        rec.productName.toLowerCase().includes(q) ||
        rec.productCode.toLowerCase().includes(q) ||
        (rec.supplierName && rec.supplierName.toLowerCase().includes(q)) ||
        (rec.invoiceNumber && rec.invoiceNumber.toLowerCase().includes(q)) ||
        rec.id.toLowerCase().includes(q)

      const matchesCat = selectedCategory === 'All' || rec.category === selectedCategory
      return matchesQuery && matchesCat
    })
  }, [stockInRecords, query, selectedCategory])

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedRecords = filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // Metrics
  const totalEntries = stockInRecords.length
  const totalsByUnit = new Map()
  for (const { quantity, unit } of stockInRecords) {
    totalsByUnit.set(unit, (totalsByUnit.get(unit) ?? 0) + (Number(quantity) || 0))
  }
  const receivedTotals = Array.from(totalsByUnit, ([unit, quantity]) =>
    receivedQuantityFormat.format(quantity) + (unit ? ' ' + unit : '')
  )
  const totalValueReceived = stockInRecords.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0)

  return (
    <div className="inv-page stock-in-page">
      {/* 1. Header */}
      <div className="inv-header">
        <div className="inv-breadcrumb">
          <span>{t('INVENTORY')}</span>
          <span>/</span>
          <strong>{t('STOCK IN')}</strong>
          <span className="inv-badge-live">
            <i /> {t('Inward Receipts')}
          </span>
        </div>
        <div className="inv-header-center">
          <h1>
            <PackagePlus size={24} strokeWidth={2.1} aria-hidden="true" />
            <span>{t('Stock In Management')}</span>
          </h1>
          <p>
            {t('Record incoming inventory consignments from suppliers, manage unit purchase rates, and automatically update available stock.')}
          </p>
        </div>
        <div className="inv-header-actions">
          <button
            className="inv-primary-btn"
            type="button"
            onClick={() => {
              handleResetForm()
              setIsModalOpen(true)
            }}
          >
            <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
            <span>{t('Record Stock In')}</span>
          </button>
        </div>
      </div>

      {/* 2. KPI Metrics */}
      <div className="inv-stats-grid-3 inv-stats-grid">
        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-green" aria-hidden="true">
            <PackageCheck size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Total Quantity Received')}</small>
            <strong>{receivedTotals.join(' \u00b7 ') || '0'}</strong>
            <span>{t('Totals by unit of measure')}</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-blue" aria-hidden="true">
            <IndianRupee size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Inward Stock Value')}</small>
            <strong>{stockInCurrencyFormat.format(totalValueReceived)}</strong>
            <span>{t('Cumulative inward valuation')}</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-purple" aria-hidden="true">
            <ClipboardList size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Receipt Vouchers')}</small>
            <strong>{totalEntries}</strong>
            <span>{t('Supplier invoices verified')}</span>
          </div>
        </article>
      </div>

      {/* 3. Pop-up Modal Box for Adding Stock In */}
      {isModalOpen && (
        <div
          className="dialog-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setIsModalOpen(false)
              handleResetForm()
            }
          }}
        >
          <form className="user-modal" onSubmit={handleSubmitStockIn} style={{ maxWidth: '680px' }}>
            <header className="modal-header">
              <div>
                <span>{t('INVENTORY / STOCK IN')}</span>
                <h2>{t('Record Incoming Consignment')}</h2>
                <p>{t('Enter consignment details, supplier rates, and verified received quantities.')}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label={t('Close dialog')}
                onClick={() => {
                  setIsModalOpen(false)
                  handleResetForm()
                }}
              >
                &times;
              </button>
            </header>

            <div className="modal-body">
              {formError && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '7px',
                    background: '#fef2f2',
                    color: '#b91c1c',
                    fontSize: '12px',
                    margin: '14px 0 6px',
                    border: '1px solid #fecaca',
                  }}
                >
                  <TriangleAlert size={16} aria-hidden="true" /> {formError}
                </div>
              )}

              <div className="form-section">
                <div className="form-grid">
                  {/* Auto-generated Stock In Reference */}
                  <AutoReferenceField
                    className="field-wide"
                    label="Stock In Ref"
                    placeholder="SIN-YYYY-NNN"
                    fetchNextNo={fetchNextStockInNoApi}
                  />

                  {/* Select Product */}
                  <label className="field-wide">
                    {t('Select Product')} <em>*</em>
                    <select value={selectedProductId} onChange={handleProductChange} required>
                      <option value="">
                        {loading && activeProducts.length === 0
                          ? t('Loading products...')
                          : activeProducts.length === 0
                            ? t('No active products available')
                            : t('-- Choose product from catalog --')}
                      </option>
                      {activeProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.productName} ({p.productCode}) &bull; {t('Current Stock')}: {receivedQuantityFormat.format(p.currentStock)} {p.unit}
                        </option>
                      ))}
                    </select>
                    {endpointErrors?.products && (
                      <span className="field-error" style={{ color: '#b91c1c', fontSize: '12px', marginTop: '4px' }}>
                        {endpointErrors.products}
                      </span>
                    )}
                  </label>

                  {/* Product Code Display */}
                  <label>
                    {t('Product Code')}
                    <input
                      readOnly
                      value={selectedProduct ? selectedProduct.productCode : '—'}
                      style={{ background: '#f8fafc', color: '#475569', fontWeight: 600 }}
                    />
                  </label>

                  {/* Category Display */}
                  <label>
                    {t('Category')}
                    <input
                      readOnly
                      value={selectedProduct ? selectedProduct.category : '—'}
                      style={{ background: '#f8fafc', color: '#475569', fontWeight: 600 }}
                    />
                  </label>

                  {/* Unit of Measurement */}
                  <label>
                    {t('Unit of Measurement')}
                    <input
                      readOnly
                      value={selectedProduct ? selectedProduct.unit : '—'}
                      style={{ background: '#f8fafc', color: '#475569', fontWeight: 600 }}
                    />
                  </label>

                  {/* Current Available Stock at Location */}
                  <label>
                    {t('Current Available Stock')}
                    <input
                      readOnly
                      value={
                        selectedProduct
                          ? (loadingStock
                              ? t('Checking stock...')
                              : `${receivedQuantityFormat.format(availableAtLocation)} ${selectedProduct.unit}`)
                          : '—'
                      }
                      style={{ background: '#f8fafc', color: '#0f172a', fontWeight: 600 }}
                    />
                  </label>

                  {/* Received Quantity */}
                  <label>
                    {t('Received Quantity')} <em>*</em>
                    <input
                      type="number"
                      min={qtyRules.min}
                      step={qtyRules.step}
                      placeholder={qtyRules.isDiscrete ? t('e.g. 50') : t('e.g. 50.50')}
                      value={receivedQty}
                      onChange={(e) => {
                        setReceivedQty(e.target.value)
                        setFormError('')
                      }}
                      required
                    />
                  </label>

                  {/* Unit Price */}
                  <label>
                    {t('Unit Purchase Price (₹)')} <em>*</em>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={t('e.g. 270')}
                      value={unitPrice}
                      onChange={(e) => {
                        setUnitPrice(e.target.value)
                        setFormError('')
                      }}
                      required
                    />
                  </label>

                  {/* Total Value */}
                  <label>
                    {t('Total Value (₹)')}
                    <input
                      readOnly
                      value={stockInCurrencyFormat.format(Number.isFinite(totalAmount) ? totalAmount : 0)}
                      style={{ background: '#f8fafc', color: '#15803d', fontWeight: 700 }}
                    />
                  </label>

                  {/* Updated Stock Preview */}
                  <label>
                    {t('Updated Stock (After Receipt)')}
                    <input
                      readOnly
                      value={
                        selectedProduct
                          ? (loadingStock
                              ? t('Checking stock...')
                              : `${receivedQuantityFormat.format(updatedStockAfterReceipt)} ${selectedProduct.unit}`)
                          : '—'
                      }
                      style={{ background: '#f0fdf4', color: '#15803d', fontWeight: 700 }}
                    />
                  </label>

                  {/* Supplier Name */}
                  <label>
                    {t('Supplier')} <em>*</em>
                    <select
                      value={selectedSupplierId}
                      onChange={(e) => {
                        setSelectedSupplierId(e.target.value)
                        setFormError('')
                      }}
                      required
                    >
                      <option value="">
                        {loading && activeSuppliers.length === 0
                          ? t('Loading suppliers...')
                          : activeSuppliers.length === 0
                            ? t('No active suppliers available')
                            : t('-- Select supplier --')}
                      </option>
                      {activeSuppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code ? `${s.name} (${s.code})` : s.name}
                        </option>
                      ))}
                    </select>
                    {endpointErrors?.suppliers && (
                      <span className="field-error" style={{ color: '#b91c1c', fontSize: '12px', marginTop: '4px' }}>
                        {endpointErrors.suppliers}
                      </span>
                    )}
                  </label>

                  {/* Purchase Date */}
                  <label>
                    {t('Purchase / Delivery Date')} <em>*</em>
                    <input
                      type="date"
                      max={todayIst}
                      value={purchaseDate}
                      onChange={(e) => {
                        setPurchaseDate(e.target.value)
                        setFormError('')
                      }}
                      required
                    />
                  </label>

                  {/* Storage Location */}
                  <label>
                    {t('Storage Location')} <em>*</em>
                    <select
                      value={effectiveStorageLocation}
                      onChange={(e) => {
                        setStorageLocation(e.target.value)
                        setFormError('')
                      }}
                      required
                    >
                      {locations.length === 0 ? (
                        <option value="">
                          {loading ? t('Loading storage locations...') : t('No backend storage locations available')}
                        </option>
                      ) : (
                        locations.map((loc) => (
                          <option key={loc} value={loc}>
                            {loc}
                          </option>
                        ))
                      )}
                    </select>
                    {endpointErrors?.locations && (
                      <span className="field-error" style={{ color: '#b91c1c', fontSize: '12px', marginTop: '4px' }}>
                        {endpointErrors.locations}
                      </span>
                    )}
                  </label>

                  {/* Invoice Number */}
                  <label>
                    {t('Invoice / Bill No')}
                    <input
                      type="text"
                      placeholder={t('e.g. INV-2026-101')}
                      value={invoiceNumber}
                      onChange={(e) => {
                        setInvoiceNumber(e.target.value)
                        setFormError('')
                      }}
                    />
                  </label>

                  {/* Remarks */}
                  <label className="field-wide">
                    {t('Consignment Remarks')}
                    <textarea
                      placeholder={t('Add batch numbers, lot details, quality check notes...')}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('Stock In increases available system balance immediately.')}</span>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false)
                    handleResetForm()
                  }}
                >
                  {t('Cancel')}
                </button>
                <button className="save-button" type="submit" disabled={submitting || loadingStock}>
                  {submitting ? t('Saving...') : loadingStock ? t('Checking stock...') : t('Save Inward Consignment')}
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {/* 4. Transactions Table Section */}
      <section className="inv-panel">
        <div className="inv-toolbar">
          <div className="inv-search">
            <Search size={18} strokeWidth={2} aria-hidden="true" />
            <input
              type="text"
              aria-label={t('Search stock in records')}
              placeholder={t('Search by product, code or supplier...')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <button className="inv-reset-btn stock-in-filter-toggle" type="button" popoverTarget="stock-in-filters">
            {t('Filters')}
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          <div className="stock-in-filters" id="stock-in-filters" popover="auto">
            <fieldset>
              <legend>{t('Category')}</legend>
              {['All', ...categoryOptions].map((category) => (
                <label key={category}>
                  <input
                    type="radio"
                    name="stock-in-category"
                    checked={selectedCategory === category}
                    onChange={() => {
                      setSelectedCategory(category)
                      setPage(1)
                    }}
                  />
                  <span>{category === 'All' ? t('All Categories') : category}</span>
                  <span className="stock-in-filter-count">
                    {category === 'All' ? stockInRecords.length : stockInRecords.filter((record) => record.category === category).length}
                  </span>
                </label>
              ))}
            </fieldset>
            <button
              className="stock-in-filter-action"
              type="button"
              onClick={() => {
                setQuery('')
                setSelectedCategory('All')
                setPage(1)
              }}
            >
              <RotateCcw size={18} strokeWidth={2} aria-hidden="true" />
              <span>{t('Reset Filters')}</span>
            </button>
            <button className="stock-in-filter-action" type="button" onClick={refreshInventoryData} disabled={loading}>
              <RefreshCw size={16} aria-hidden="true" />
              {t('Refresh')}
            </button>
          </div>
        </div>

        <div className="inv-table-wrap stock-in-table-wrap" tabIndex={0} role="region" aria-label={t('stock in table')}>
          <table className="inv-table stock-in-table">
            <colgroup>
              {STOCK_IN_COLUMNS.map((col) => (
                <col key={col.key} style={{ width: `${col.width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {STOCK_IN_COLUMNS.map((col) => (
                  <th scope="col" key={col.key} className={`col-align-${col.align}`}>
                    {t(col.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pagedRecords.map((record) => (
                <tr key={record.id}>
                  <td className="col-align-center cell-nowrap">
                    <span className="inv-code-chip">{record.id}</span>
                  </td>
                  <td className="col-align-center cell-nowrap">
                    {record.purchaseDate}
                  </td>
                  <td className="col-align-left">
                    <div className="inv-product-cell">
                      <strong className="inv-product-name" title={record.productName}>
                        {record.productName}
                      </strong>
                      <span className="inv-product-detail">{record.productCode}</span>
                    </div>
                  </td>
                  <td className="col-align-center cell-nowrap">
                    <span className={`inv-cat-pill ${getCategoryClass(record.category)}`}>
                      {record.category}
                    </span>
                  </td>
                  <td className="col-align-right cell-nowrap">
                    <span className="inv-inward-num stock-in-quantity">
                      <span>+{receivedQuantityFormat.format(record.quantity)}</span>{' '}
                      <span className="stock-in-quantity-unit">{record.unit}</span>
                    </span>
                  </td>
                  <td className="col-align-right cell-nowrap stock-in-rate">
                    {stockInCurrencyFormat.format(record.unitPrice)}
                  </td>
                  <td className="col-align-right cell-nowrap stock-in-total">
                    {stockInCurrencyFormat.format(record.totalAmount)}
                  </td>
                  <td className="col-align-left">
                    <span className="stock-in-supplier">
                      {record.supplierName || '—'}
                    </span>
                  </td>
                  <td className="col-align-left">
                    <span
                      className="inv-remarks"
                      title={record.remarks || undefined}
                      aria-label={record.remarks || undefined}
                      tabIndex={record.remarks ? 0 : undefined}
                    >
                      {record.remarks || '—'}
                    </span>
                  </td>
                </tr>
              ))}

              {pagedRecords.length === 0 && (
                <tr>
                  <td colSpan={STOCK_IN_COLUMNS.length}>
                    <div className="inv-empty">
                      <span className="inv-empty-icon" aria-hidden="true">
                        {stockInError ? <TriangleAlert size={22} strokeWidth={2} /> : <Search size={22} strokeWidth={2} />}
                      </span>
                      <strong>
                        {loading
                          ? t('Loading stock in records...')
                          : stockInError
                          ? t('Unable to load stock in records')
                          : t('No stock in records found')}
                      </strong>
                      <p>{stockInError || t('Record a new consignment above or clear search filters.')}</p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {stockInError && (
                          <button className="inv-secondary-btn" type="button" onClick={refreshInventoryData}>
                            {t('Retry')}
                          </button>
                        )}
                        <button
                          className="inv-secondary-btn"
                          type="button"
                          onClick={() => {
                            setQuery('')
                            setSelectedCategory('All')
                            setPage(1)
                          }}
                        >
                          {t('Clear Filters')}
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="inv-table-footer">
          <span>
            {t('Showing')} <strong>{filteredRecords.length ? (currentPage - 1) * pageSize + 1 : 0}&ndash;{Math.min(currentPage * pageSize, filteredRecords.length)}</strong> {t('of')} <strong>{filteredRecords.length}</strong> {t('records')}
          </span>

          <div className="inv-pagination">
            <button
              type="button"
              aria-label={t('Previous page')}
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ‹
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                className={p === currentPage ? 'active' : ''}
                onClick={() => setPage(p)}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              aria-label={t('Next page')}
              disabled={currentPage === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              ›
            </button>
          </div>
        </div>
      </section>

      {/* Toast Notification */}
      {toast && (
        <div className="user-toast" role="status">
          <span>✓</span>
          {toast}
          <button type="button" aria-label={t('Dismiss notification')} onClick={() => setToast('')}>
            &times;
          </button>
        </div>
      )}
    </div>
  )
}
