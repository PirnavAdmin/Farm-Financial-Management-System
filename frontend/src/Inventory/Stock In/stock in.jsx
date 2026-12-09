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
  const {
    products,
    categories,
    locations,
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
  const [isModalOpen, setIsModalOpen] = useState(false)

  // Form states
  const [selectedProductId, setSelectedProductId] = useState('')
  const [receivedQty, setReceivedQty] = useState('')
  const [unitPrice, setUnitPrice] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [storageLocation, setStorageLocation] = useState('Main Warehouse')
  const [remarks, setRemarks] = useState('')
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState('')

  // Search & filter for table
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [page, setPage] = useState(1)
  const pageSize = 8

  // Handle prefill if navigated from Low Stock
  useEffect(() => {
    if (prefilledStockInProduct) {
      setSelectedProductId(String(prefilledStockInProduct.id))
      setUnitPrice(prefilledStockInProduct.costPrice ? String(prefilledStockInProduct.costPrice) : '')
      if (prefilledStockInProduct.supplier) setSupplierName(prefilledStockInProduct.supplier)
      if (prefilledStockInProduct.storageLocation) setStorageLocation(prefilledStockInProduct.storageLocation)
      const prefillQty = prefilledStockInProduct.suggestedQty ?? prefilledStockInProduct.deficit
      if (prefillQty) setReceivedQty(String(prefillQty))
      setPrefilledStockInProduct(null)
      setIsModalOpen(true)
    }
  }, [prefilledStockInProduct, setPrefilledStockInProduct])

  // Selected product object
  const selectedProduct = useMemo(() => {
    return products.find((p) => String(p.id) === String(selectedProductId)) || null
  }, [products, selectedProductId])

  // Auto calculate total
  const totalAmount = useMemo(() => {
    const q = Number(receivedQty) || 0
    const p = Number(unitPrice) || 0
    return q * p
  }, [receivedQty, unitPrice])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // Handle product selection change
  const handleProductChange = (e) => {
    const prodId = e.target.value
    setSelectedProductId(prodId)
    setFormError('')
    const found = products.find((p) => String(p.id) === String(prodId))
    if (found) {
      if (found.costPrice && !unitPrice) setUnitPrice(String(found.costPrice))
      if (found.supplier && !supplierName) setSupplierName(found.supplier)
      if (found.storageLocation) setStorageLocation(found.storageLocation)
    }
  }

  const handleResetForm = () => {
    setSelectedProductId('')
    setReceivedQty('')
    setUnitPrice('')
    setSupplierName('')
    setPurchaseDate(new Date().toISOString().slice(0, 10))
    setInvoiceNumber('')
    setStorageLocation('Main Warehouse')
    setRemarks('')
    setFormError('')
  }

  // Handle save stock in
  const handleSubmitStockIn = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!selectedProduct) {
      setFormError('Please select a valid inventory product.')
      return
    }

    const qty = Number(receivedQty)
    if (!qty || qty <= 0) {
      setFormError('Received quantity must be greater than zero.')
      return
    }

    const price = Number(unitPrice)
    if (unitPrice === '' || price < 0 || Number.isNaN(price)) {
      setFormError('Please enter a valid non-negative unit price.')
      return
    }

    try {
      await recordStockIn({
        productId: selectedProduct.id,
        productCode: selectedProduct.productCode,
        productName: selectedProduct.productName,
        category: selectedProduct.category,
        quantity: qty,
        unit: selectedProduct.unit,
        unitPrice: price,
        supplierName: supplierName.trim() || selectedProduct.supplier || 'Direct Agro Supplier',
        purchaseDate,
        invoiceNumber: invoiceNumber.trim() || `INV-${Date.now().toString().slice(-4)}`,
        storageLocation: storageLocation || selectedProduct.storageLocation || 'Main Warehouse',
        remarks: remarks.trim(),
      })

      showToast(`Stock In recorded: +${qty} ${selectedProduct.unit} for ${selectedProduct.productName}`)
      handleResetForm()
      setIsModalOpen(false)
    } catch (err) {
      setFormError(err.friendlyMessage || err.message || 'Failed to save stock in entry.')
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
          <span>INVENTORY</span>
          <span>/</span>
          <strong>STOCK IN</strong>
          <span className="inv-badge-live">
            <i /> Inward Receipts
          </span>
        </div>
        <div className="inv-header-center">
          <h1>
            <PackagePlus size={24} strokeWidth={2.1} aria-hidden="true" />
            <span>Stock In Management</span>
          </h1>
          <p>
            Record incoming inventory consignments from suppliers, manage unit purchase rates, and automatically update available stock.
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
            <span>Record Stock In</span>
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
            <small>Total Quantity Received</small>
            <strong>{receivedTotals.join(' \u00b7 ') || '0'}</strong>
            <span>Totals by unit of measure</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-blue" aria-hidden="true">
            <IndianRupee size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>Inward Stock Value</small>
            <strong>{stockInCurrencyFormat.format(totalValueReceived)}</strong>
            <span>Cumulative inward valuation</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-purple" aria-hidden="true">
            <ClipboardList size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>Receipt Vouchers</small>
            <strong>{totalEntries}</strong>
            <span>Supplier invoices verified</span>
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
                <span>INVENTORY / STOCK IN</span>
                <h2>Record Incoming Consignment</h2>
                <p>Enter consignment details, supplier rates, and verified received quantities.</p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Close dialog"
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
                  {/* Select Product */}
                  <label className="field-wide">
                    Select Product <em>*</em>
                    <select value={selectedProductId} onChange={handleProductChange} required>
                      <option value="">-- Choose product from catalog --</option>
                      {products
                        .filter((p) => p.status === 'Active')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.productName} ({p.productCode}) &bull; Current Stock: {p.currentStock} {p.unit}
                          </option>
                        ))}
                    </select>
                  </label>

                  {/* Category Display */}
                  <label>
                    Category
                    <input
                      readOnly
                      value={selectedProduct ? selectedProduct.category : '—'}
                      style={{ background: '#f8fafc', color: '#475569', fontWeight: 600 }}
                    />
                  </label>

                  {/* Unit of Measurement */}
                  <label>
                    Unit of Measurement
                    <input
                      readOnly
                      value={selectedProduct ? selectedProduct.unit : '—'}
                      style={{ background: '#f8fafc', color: '#475569', fontWeight: 600 }}
                    />
                  </label>

                  {/* Received Quantity */}
                  <label>
                    Received Quantity <em>*</em>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder="e.g. 50"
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
                    Unit Purchase Price (₹) <em>*</em>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="e.g. 270"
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
                    Total Value (₹)
                    <input
                      readOnly
                      value={totalAmount > 0 ? `₹${totalAmount.toLocaleString('en-IN')}` : '₹0'}
                      style={{ background: '#f8fafc', color: '#15803d', fontWeight: 700 }}
                    />
                  </label>

                  {/* Supplier Name */}
                  <label>
                    Supplier Name
                    <input
                      type="text"
                      placeholder="e.g. IFFCO Agro Center"
                      value={supplierName}
                      onChange={(e) => setSupplierName(e.target.value)}
                    />
                  </label>

                  {/* Purchase Date */}
                  <label>
                    Purchase / Delivery Date <em>*</em>
                    <input
                      type="date"
                      value={purchaseDate}
                      onChange={(e) => setPurchaseDate(e.target.value)}
                      required
                    />
                  </label>

                  {/* Storage Location */}
                  <label>
                    Storage Location <em>*</em>
                    <select
                      value={storageLocation}
                      onChange={(e) => setStorageLocation(e.target.value)}
                      required
                    >
                      {(locations?.length ? locations : ['Main Warehouse']).map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Invoice Number */}
                  <label>
                    Invoice / Bill No
                    <input
                      type="text"
                      placeholder="e.g. INV-2026-101"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                    />
                  </label>

                  {/* Remarks */}
                  <label className="field-wide">
                    Consignment Remarks
                    <textarea
                      placeholder="Add batch numbers, lot details, quality check notes..."
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>Stock In increases available system balance immediately.</span>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false)
                    handleResetForm()
                  }}
                >
                  Cancel
                </button>
                <button className="save-button" type="submit">
                  Save Inward Consignment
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
              aria-label="Search stock in records"
              placeholder="Search by product, code or supplier..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <button className="inv-reset-btn stock-in-filter-toggle" type="button" popoverTarget="stock-in-filters">
            Filters
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          <div className="stock-in-filters" id="stock-in-filters" popover="auto">
            <fieldset>
              <legend>Category</legend>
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
                  <span>{category === 'All' ? 'All Categories' : category}</span>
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
              <span>Reset Filters</span>
            </button>
            <button className="stock-in-filter-action" type="button" onClick={refreshInventoryData} disabled={loading}>
              <RefreshCw size={16} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        <div className="inv-table-wrap stock-in-table-wrap" tabIndex={0} role="region" aria-label="stock in table">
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
                    {col.label}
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
                          ? 'Loading stock in records...'
                          : stockInError
                          ? 'Unable to load stock in records'
                          : 'No stock in records found'}
                      </strong>
                      <p>{stockInError || 'Record a new consignment above or clear search filters.'}</p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {stockInError && (
                          <button className="inv-secondary-btn" type="button" onClick={refreshInventoryData}>
                            Retry
                          </button>
                        )}
                        <button
                          className="inv-secondary-btn"
                          type="button"
                          onClick={() => {
                            setQuery('')
                            setSelectedCategory('All')
                          }}
                        >
                          Clear Filters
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
            Showing <strong>{filteredRecords.length ? (currentPage - 1) * pageSize + 1 : 0}&ndash;{Math.min(currentPage * pageSize, filteredRecords.length)}</strong> of <strong>{filteredRecords.length}</strong> records
          </span>

          <div className="inv-pagination">
            <button
              type="button"
              aria-label="Previous page"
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
              aria-label="Next page"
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
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast('')}>
            &times;
          </button>
        </div>
      )}
    </div>
  )
}
