import { useMemo, useState } from 'react'
import {
  ChevronDown,
  TriangleAlert,
  ClipboardList,
  ListChecks,
  PackageMinus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search
} from 'lucide-react'
import { useInventoryContext } from '../InventoryContext'
import useLocationStock from '../useLocationStock.js'
import AutoReferenceField from '../AutoReferenceField'
import { fetchNextStockOutNoApi } from '../../services/inventoryService'
import { useLocalization } from '../../LocalizationContext.jsx'
import '../inventory.css'
import './stock out.css'

function getCategoryClass(cat = '') {
  const c = cat.toLowerCase()
  if (c.includes('seed')) return 'inv-cat-seeds'
  if (c.includes('fertil')) return 'inv-cat-fertilizers'
  if (c.includes('pestic')) return 'inv-cat-pesticides'
  if (c.includes('spray') || c.includes('chem')) return 'inv-cat-chemicals'
  if (c.includes('part')) return 'inv-cat-parts'
  return 'inv-cat-consumables'
}

const stockOutQuantityFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 20 })

const STOCK_OUT_COLUMNS = [
  { key: 'voucherNo', label: 'Voucher No', width: 13, align: 'center' },
  { key: 'issueDate', label: 'Issue Date', width: 10, align: 'center' },
  { key: 'productDetails', label: 'Product Details', width: 15, align: 'left' },
  { key: 'category', label: 'Category', width: 8, align: 'center' },
  { key: 'purpose', label: 'Purpose', width: 13, align: 'right' },
  { key: 'issuedQty', label: 'Qty Out', width: 8, align: 'right' },
  { key: 'issuedTo', label: 'Issued To', width: 12, align: 'left' },
  { key: 'reference', label: 'Reference', width: 12, align: 'left' },
  { key: 'remarks', label: 'Remarks', width: 9, align: 'left' }
]

export default function StockOut() {
  const { t } = useLocalization()
  const {
    products,
    categories,
    locations,
    stockOutRecords,
    recordStockOut,
    usagePurposes,
    loading,
    error,
    endpointErrors,
    refreshInventoryData,
  } = useInventoryContext()
  const stockOutError = endpointErrors?.stockOut || error
  const categoryOptions = useMemo(
    () => [...new Set([...(categories || []), ...stockOutRecords.map((record) => record.category)].filter(Boolean))],
    [categories, stockOutRecords]
  )

  // Modal open state
  const [isModalOpen, setIsModalOpen] = useState(false)

  // Form state
  const [selectedProductId, setSelectedProductId] = useState('')
  const [storageLocation, setStorageLocation] = useState('Main Warehouse')
  const [issueQty, setIssueQty] = useState('')
  const [usagePurpose, setUsagePurpose] = useState(usagePurposes[0] || 'Field Application')
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [issuedTo, setIssuedTo] = useState('')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [remarks, setRemarks] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState('')

  // Search & filter state
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [page, setPage] = useState(1)
  const pageSize = 8

  const selectedProduct = useMemo(() => {
    return products.find((p) => String(p.id) === String(selectedProductId)) || null
  }, [products, selectedProductId])

  const { getAvailableAt, loadingStock } = useLocationStock(selectedProduct?.id, (locs) => {
    const withStock = locs.find((l) => (Number(l.currentStock) || 0) - (Number(l.reservedStock) || 0) > 0)
    if (withStock?.storageLocation) {
      setStorageLocation(withStock.storageLocation)
    } else if (locs[0]?.storageLocation) {
      setStorageLocation(locs[0].storageLocation)
    }
  })

  const availableAtLocation = selectedProduct
    ? getAvailableAt(storageLocation, selectedProduct.currentStock)
    : 0

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const handleResetForm = () => {
    setSelectedProductId('')
    setStorageLocation('Main Warehouse')
    setIssueQty('')
    setUsagePurpose(usagePurposes[0] || 'Field Application')
    setIssueDate(new Date().toISOString().slice(0, 10))
    setIssuedTo('')
    setReferenceNumber('')
    setRemarks('')
    setFormError('')
  }

  // Submit Stock Out
  const handleSubmitStockOut = async (e) => {
    e.preventDefault()
    if (submitting || loadingStock) return
    setFormError('')

    if (!selectedProduct) {
      setFormError(t('Please select a product to issue.'))
      return
    }

    const qty = Number(issueQty)
    if (!qty || qty <= 0) {
      setFormError(t('Issue quantity must be greater than 0.'))
      return
    }

    // Validation: prevent issuing more than available stock at selected warehouse
    if (qty > availableAtLocation) {
      setFormError(
        `${t('Cannot issue')} ${qty} ${selectedProduct.unit}. ${t('Only')} ${availableAtLocation} ${selectedProduct.unit} ${t('available in')} ${storageLocation}!`
      )
      return
    }

    setSubmitting(true)
    try {
      await recordStockOut({
        productId: selectedProduct.id,
        productCode: selectedProduct.productCode,
        quantity: qty,
        usagePurpose,
        issueDate,
        issuedTo: issuedTo.trim() || 'Field Farm Operation',
        referenceNumber: referenceNumber.trim() || undefined,
        storageLocation: storageLocation || selectedProduct.storageLocation || 'Main Warehouse',
        remarks: remarks.trim(),
      })

      showToast(`${t('Stock Out recorded')}: -${qty} ${selectedProduct.unit} — ${selectedProduct.productName}`)
      handleResetForm()
      setIsModalOpen(false)
    } catch (err) {
      setFormError(err.friendlyMessage || err.message || t('Failed to record stock out.'))
    } finally {
      setSubmitting(false)
    }
  }

  // Filtered transactions for table
  const filteredRecords = useMemo(() => {
    return stockOutRecords.filter((rec) => {
      const q = query.trim().toLowerCase()
      const matchesQuery =
        !q ||
        rec.productName.toLowerCase().includes(q) ||
        rec.productCode.toLowerCase().includes(q) ||
        (rec.issuedTo && rec.issuedTo.toLowerCase().includes(q)) ||
        (rec.referenceNumber && rec.referenceNumber.toLowerCase().includes(q)) ||
        rec.id.toLowerCase().includes(q)

      const matchesCat = selectedCategory === 'All' || rec.category === selectedCategory
      return matchesQuery && matchesCat
    })
  }, [stockOutRecords, query, selectedCategory])

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedRecords = filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // Metrics
  const totalOutwardEntries = stockOutRecords.length
  const totalsByUnit = new Map()
  for (const { quantity, unit } of stockOutRecords) {
    totalsByUnit.set(unit, (totalsByUnit.get(unit) ?? 0) + quantity)
  }
  const issuedTotals = Array.from(totalsByUnit, ([unit, quantity]) =>
    `${stockOutQuantityFormat.format(quantity)}${unit ? ` ${unit}` : ''}`
  )

  return (
    <div className="inv-page stock-out-page">
      {/* 1. Header */}
      <div className="inv-header">
        <div className="inv-breadcrumb">
          <span>{t('INVENTORY')}</span>
          <span>/</span>
          <strong>{t('STOCK OUT')}</strong>
          <span className="inv-badge-live">
            <i /> {t('Field Consumption')}
          </span>
        </div>
        <div className="inv-header-center">
          <h1>
            <PackageMinus size={24} strokeWidth={2.1} aria-hidden="true" />
            <span>{t('Stock Out Management')}</span>
          </h1>
          <p>
            {t('Record inventory issues, field consumption, crop maintenance usage, and enforce real-time available stock validation.')}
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
            <span>{t('Record Stock Out')}</span>
          </button>
        </div>
      </div>

      {/* 2. KPI Metrics */}
      <div className="inv-stats-grid-3 inv-stats-grid">
        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-orange" aria-hidden="true">
            <PackageMinus size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Total Quantity Issued')}</small>
            <strong className="stock-out-totals">{issuedTotals.join(' · ') || '0'}</strong>
            <span>{t('Totals by unit of measure')}</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-blue" aria-hidden="true">
            <ListChecks size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Active Purpose Categories')}</small>
            <strong>{usagePurposes.length}</strong>
            <span>{t('Operational usage tracks')}</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-purple" aria-hidden="true">
            <ClipboardList size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Stock Out Transactions')}</small>
            <strong>{totalOutwardEntries}</strong>
            <span>{t('Verified issue vouchers')}</span>
          </div>
        </article>
      </div>

      {/* 3. Pop-up Modal Box for Adding Stock Out */}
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
          <form className="user-modal" onSubmit={handleSubmitStockOut} style={{ maxWidth: '680px' }}>
            <header className="modal-header">
              <div>
                <span>{t('INVENTORY / STOCK OUT')}</span>
                <h2>{t('Record Stock Out / Material Issue')}</h2>
                <p>{t('Select product, enter issue quantity and operational purpose.')}</p>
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
                  {/* Auto-generated Stock Out Reference */}
                  <AutoReferenceField
                    className="field-wide"
                    label="Stock Out Ref"
                    placeholder="SOUT-YYYY-NNN"
                    fetchNextNo={fetchNextStockOutNoApi}
                  />

                  {/* Product Select */}
                  <label className="field-wide">
                    {t('Select Product to Issue')} <em>*</em>
                    <select
                      value={selectedProductId}
                      onChange={(e) => {
                        setSelectedProductId(e.target.value)
                        setFormError('')
                      }}
                      required
                    >
                      <option value="">{t('-- Choose inventory item --')}</option>
                      {products
                        .filter((p) => p.status === 'Active')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.productName} ({p.productCode}) &bull; {t('Available')}: {p.currentStock} {p.unit}
                          </option>
                        ))}
                    </select>
                  </label>

                  {/* Storage Location */}
                  <label>
                    {t('Storage Location')} <em>*</em>
                    <select
                      value={storageLocation}
                      onChange={(e) => {
                        setStorageLocation(e.target.value)
                        setFormError('')
                      }}
                      required
                    >
                      {(locations?.length ? locations : ['Main Warehouse']).map((loc) => (
                        <option key={loc} value={loc}>
                          {loc} {selectedProduct ? `(${getAvailableAt(loc)} ${selectedProduct.unit})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Available Stock Display */}
                  <label>
                    {t('Available at')} {storageLocation}
                    <input
                      readOnly
                      value={
                        selectedProduct
                          ? `${availableAtLocation} ${selectedProduct.unit}`
                          : t('Select a product first')
                      }
                      style={{
                        fontWeight: 700,
                        color: selectedProduct
                          ? availableAtLocation <= 0
                            ? '#dc2626'
                            : availableAtLocation <= selectedProduct.minimumStockLevel
                            ? '#d97706'
                            : '#15803d'
                          : '#94a3b8',
                      }}
                    />
                  </label>

                  {/* Quantity to Issue */}
                  <label>
                    {t('Quantity to Issue')} <em>*</em>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder={t('Enter quantity')}
                      value={issueQty}
                      onChange={(e) => {
                        setIssueQty(e.target.value)
                        setFormError('')
                      }}
                      required
                    />
                  </label>

                  {/* Usage Purpose */}
                  <label>
                    {t('Usage Purpose')} <em>*</em>
                    <select
                      value={usagePurpose}
                      onChange={(e) => setUsagePurpose(e.target.value)}
                      required
                    >
                      {usagePurposes.map((purpose) => (
                        <option key={purpose} value={purpose}>
                          {t(purpose)}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Issue Date */}
                  <label>
                    {t('Issue Date')} <em>*</em>
                    <input
                      type="date"
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      required
                    />
                  </label>

                  {/* Issued To */}
                  <label>
                    {t('Issued To / Plot Location')}
                    <input
                      type="text"
                      placeholder={t('e.g. North Field (Plot 3) / Ramesh')}
                      value={issuedTo}
                      onChange={(e) => setIssuedTo(e.target.value)}
                    />
                  </label>

                  {/* Reference Number */}
                  <label>
                    {t('Issue Slip / Work Order Ref')}
                    <input
                      type="text"
                      placeholder={t('e.g. WO-2026-401')}
                      value={referenceNumber}
                      onChange={(e) => setReferenceNumber(e.target.value)}
                    />
                  </label>

                  {/* Remarks */}
                  <label className="field-wide">
                    {t('Operational Remarks & Application Notes')}
                    <textarea
                      placeholder={t('e.g. Applied for second dose fertigation before evening irrigation')}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('System prevents over-issuing beyond available balance.')}</span>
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
                  {submitting ? t('Saving...') : loadingStock ? t('Checking stock...') : t('Confirm Stock Out')}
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
              aria-label={t('Search stock out records')}
              placeholder={t('Search product, voucher or recipient')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <button className="inv-reset-btn stock-out-filter-toggle" type="button" popoverTarget="stock-out-filters">
            {t('Filters')}
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          <div className="stock-out-filters" id="stock-out-filters" popover="auto">
            <fieldset>
              <legend>{t('Category')}</legend>
              {['All', ...categoryOptions].map((category) => (
                <label key={category}>
                  <input
                    type="radio"
                    name="stock-out-category"
                    checked={selectedCategory === category}
                    onChange={() => {
                      setSelectedCategory(category)
                      setPage(1)
                    }}
                  />
                  <span>{category === 'All' ? t('All Categories') : category}</span>
                  <span className="stock-out-filter-count">
                    {category === 'All' ? stockOutRecords.length : stockOutRecords.filter((record) => record.category === category).length}
                  </span>
                </label>
              ))}
            </fieldset>
            <button
              className="stock-out-filter-action"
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
            <button className="stock-out-filter-action" type="button" onClick={refreshInventoryData} disabled={loading}>
              <RefreshCw size={16} aria-hidden="true" />
              {t('Refresh')}
            </button>
          </div>
        </div>

        <div>
          <table className="inv-table stock-out-table" role="table" aria-label={t('Stock Out records')}>
            <colgroup>
              {STOCK_OUT_COLUMNS.map((col) => (
                <col key={col.key} style={{ width: `${col.width}%` }} />
              ))}
            </colgroup>
            <thead role="rowgroup">
              <tr role="row">
                {STOCK_OUT_COLUMNS.map((col) => (
                  <th role="columnheader" scope="col" key={col.key} className={`col-align-${col.align}`}>
                    {t(col.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {pagedRecords.map((record) => (
                <tr role="row" key={record.id}>
                  <td role="cell" className="col-align-center cell-nowrap">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Voucher No')}</span>
                    <span className="inv-code-chip">{record.id}</span>
                  </td>
                  <td role="cell" className="col-align-center cell-nowrap">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Issue Date')}</span>
                    {record.issueDate}
                  </td>
                  <td role="cell" className="col-align-left">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Product Details')}</span>
                    <div className="inv-product-cell">
                      <strong className="inv-product-name" title={record.productName}>
                        {record.productName}
                      </strong>
                      <span className="inv-product-detail">{record.productCode}</span>
                    </div>
                  </td>
                  <td role="cell" className="col-align-center cell-nowrap">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Category')}</span>
                    <span className={`inv-cat-pill ${getCategoryClass(record.category)}`}>
                      {record.category}
                    </span>
                  </td>
                  <td role="cell" className="col-align-right">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Purpose')}</span>
                    <span className="stock-out-purpose-badge" title={record.usagePurpose}>
                      {t(record.usagePurpose)}
                    </span>
                  </td>
                  <td role="cell" className="col-align-right cell-nowrap">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Issued Quantity')}</span>
                    <span className="inv-outward-num stock-out-quantity">
                      <span>{stockOutQuantityFormat.format(-record.quantity)}</span>{' '}
                      <span className="stock-out-quantity-unit">{record.unit}</span>
                    </span>
                  </td>
                  <td role="cell" className="col-align-left">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Issued To')}</span>
                    <span className="stock-out-issued-to">
                      {record.issuedTo || '—'}
                    </span>
                  </td>
                  <td role="cell" className="col-align-left">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Reference')}</span>
                    <span className="stock-out-reference">
                      {record.referenceNumber || '—'}
                    </span>
                  </td>
                  <td role="cell" className="col-align-left">
                    <span className="stock-out-cell-label" aria-hidden="true">{t('Remarks')}</span>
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
                <tr role="row">
                  <td role="cell" colSpan={STOCK_OUT_COLUMNS.length}>
                    <div className="inv-empty">
                      <span className="inv-empty-icon" aria-hidden="true">
                        {stockOutError ? <TriangleAlert size={22} strokeWidth={2} /> : <Search size={22} strokeWidth={2} />}
                      </span>
                      <strong>
                        {loading
                          ? t('Loading stock out records...')
                          : stockOutError
                          ? t('Unable to load stock out records')
                          : t('No stock out records found')}
                      </strong>
                      <p>{stockOutError || t('Record a new issue above or clear search filters.')}</p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {stockOutError && (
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
