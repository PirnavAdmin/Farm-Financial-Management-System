import { ChartNoAxesColumn, Check, ChevronLeft, ChevronRight, ClipboardList, PackageOpen, Plus, RotateCcw, Scale, Search, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useInventoryContext } from '../InventoryContext'
import useLocationStock from '../useLocationStock.js'
import AutoReferenceField from '../AutoReferenceField'
import { fetchNextStockAdjustmentNoApi } from '../../services/inventoryService'
import { useLocalization } from '../../LocalizationContext.jsx'
import '../inventory.css'

function getCategoryClass(cat = '') {
  const c = cat.toLowerCase()
  if (c.includes('seed')) return 'inv-cat-seeds'
  if (c.includes('fertil')) return 'inv-cat-fertilizers'
  if (c.includes('pestic')) return 'inv-cat-pesticides'
  if (c.includes('spray') || c.includes('chem')) return 'inv-cat-chemicals'
  if (c.includes('part')) return 'inv-cat-parts'
  return 'inv-cat-consumables'
}

export default function StockAdjustment() {
  const { t } = useLocalization()
  const {
    products,
    categories,
    locations,
    adjustmentReasons,
    stockAdjustmentRecords,
    recordStockAdjustment,
    loading,
    error,
    endpointErrors,
    refreshInventoryData,
  } = useInventoryContext()
  const adjustmentError = endpointErrors?.stockAdjustment || error
  const categoryOptions = useMemo(
    () => (categories?.length ? categories : [...new Set(stockAdjustmentRecords.map((r) => r.category).filter(Boolean))]),
    [categories, stockAdjustmentRecords]
  )

  // Modal open state
  const [isModalOpen, setIsModalOpen] = useState(false)

  // Form state
  const [selectedProductId, setSelectedProductId] = useState('')
  const [storageLocation, setStorageLocation] = useState('Main Warehouse')
  const [physicalStockInput, setPhysicalStockInput] = useState('')
  const [adjustmentReason, setAdjustmentReason] = useState(adjustmentReasons[0] || 'Physical Count Discrepancy')
  const [approvedBy, setApprovedBy] = useState('')
  const [adjustmentDate, setAdjustmentDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [remarks, setRemarks] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState('')

  // Search & filter
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [page, setPage] = useState(1)
  const pageSize = 8

  const selectedProduct = useMemo(() => {
    return products.find((p) => String(p.id) === String(selectedProductId)) || null
  }, [products, selectedProductId])

  const { getBookAt, loadingStock } = useLocationStock(selectedProduct?.id, (locs) => {
    if (locs[0]?.storageLocation) {
      setStorageLocation(locs[0].storageLocation)
    }
  })

  const bookStockAtLocation = selectedProduct
    ? getBookAt(storageLocation, selectedProduct.currentStock)
    : 0

  // Automatically calculate difference against selected location book stock
  const { difference, autoType } = useMemo(() => {
    if (!selectedProduct || physicalStockInput === '' || Number.isNaN(Number(physicalStockInput))) {
      return { difference: 0, autoType: 'Reconciliation (No Change)' }
    }
    const diff = Number(physicalStockInput) - bookStockAtLocation
    return {
      difference: diff,
      autoType: diff > 0 ? 'Increase' : (diff < 0 ? 'Decrease' : 'Reconciliation (No Change)'),
    }
  }, [selectedProduct, physicalStockInput, bookStockAtLocation])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const handleResetForm = () => {
    setSelectedProductId('')
    setStorageLocation('Main Warehouse')
    setPhysicalStockInput('')
    setAdjustmentReason(adjustmentReasons[0] || 'Physical Count Discrepancy')
    setApprovedBy('')
    setAdjustmentDate(new Date().toISOString().slice(0, 10))
    setRemarks('')
    setFormError('')
  }

  // Handle submit adjustment
  const handleSubmitAdjustment = async (e) => {
    e.preventDefault()
    if (submitting || loadingStock) return
    setFormError('')

    if (!selectedProduct) {
      setFormError(t('Please select a product for stock reconciliation.'))
      return
    }

    if (physicalStockInput === '' || Number.isNaN(Number(physicalStockInput))) {
      setFormError(t('Please enter the actual physical stock count.'))
      return
    }

    const physical = Number(physicalStockInput)
    if (physical < 0) {
      setFormError(t('Actual physical stock count cannot be negative.'))
      return
    }

    setSubmitting(true)
    try {
      await recordStockAdjustment({
        productId: selectedProduct.id,
        productCode: selectedProduct.productCode,
        physicalStock: physical,
        reason: adjustmentReason,
        approvedBy: approvedBy.trim() || undefined,
        adjustmentDate,
        storageLocation: storageLocation || selectedProduct.storageLocation || 'Main Warehouse',
        remarks: remarks.trim(),
      })

      showToast(
        `${t('Reconciliation saved')}: ${selectedProduct.productName} ${t('balance updated to')} ${physical} ${selectedProduct.unit} (${difference >= 0 ? '+' : ''}${difference})`
      )
      handleResetForm()
      setIsModalOpen(false)
    } catch (err) {
      setFormError(err.friendlyMessage || err.message || t('Stock adjustment failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  // Filtered adjustment records
  const filteredRecords = useMemo(() => {
    return stockAdjustmentRecords.filter((rec) => {
      const q = query.trim().toLowerCase()
      const matchesQuery =
        !q ||
        rec.productName.toLowerCase().includes(q) ||
        rec.productCode.toLowerCase().includes(q) ||
        rec.reason.toLowerCase().includes(q) ||
        rec.id.toLowerCase().includes(q)

      const matchesCat = selectedCategory === 'All' || rec.category === selectedCategory
      return matchesQuery && matchesCat
    })
  }, [stockAdjustmentRecords, query, selectedCategory])

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedRecords = filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // Metrics
  const totalAdjustments = stockAdjustmentRecords.length
  const netVariance = stockAdjustmentRecords.reduce((sum, r) => sum + (Number(r.difference) || 0), 0)

  return (
    <div className="inv-page">
      {/* 1. Header */}
      <div className="inv-header">
        <div className="inv-breadcrumb">
          <span>{t('INVENTORY')}</span>
          <span>/</span>
          <strong>{t('STOCK ADJUSTMENT')}</strong>
          <span className="inv-badge-live">
            <i /> {t('Physical Reconciliation')}
          </span>
        </div>
        <div className="inv-header-center">
          <h1>
            <SlidersHorizontal size={24} aria-hidden="true" />
            <span>{t('Stock Adjustment & Reconciliation')}</span>
          </h1>
          <p>
            {t('Reconcile physical stock counts with system recorded balances. Automatically calculate inventory gain or loss variances.')}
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
            <Plus size={18} aria-hidden="true" /> {t('Record Stock Adjustment')}
          </button>
        </div>
      </div>

      {/* 2. KPI Metrics */}
      <div className="inv-stats-grid-3 inv-stats-grid">
        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-orange"><Scale size={20} aria-hidden="true" /></div>
          <div className="inv-stat-info">
            <small>{t('Total Audit Reconciliations')}</small>
            <strong>{totalAdjustments}</strong>
            <span>{t('Recorded physical counts')}</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-blue"><ChartNoAxesColumn size={20} aria-hidden="true" /></div>
          <div className="inv-stat-info">
            <small>{t('Net Stock Variance')}</small>
            <strong style={{ color: netVariance >= 0 ? '#15803d' : '#dc2626' }}>
              {netVariance >= 0 ? `+${netVariance}` : netVariance}
            </strong>
            <span>{t('Cumulative unit discrepancy')}</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-purple"><ClipboardList size={20} aria-hidden="true" /></div>
          <div className="inv-stat-info">
            <small>{t('Reconciliation Reasons')}</small>
            <strong>{adjustmentReasons.length}</strong>
            <span>{t('Discrepancy classifications')}</span>
          </div>
        </article>
      </div>

      {/* 3. Pop-up Modal Box for Adding Stock Adjustment */}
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
          <form className="user-modal" onSubmit={handleSubmitAdjustment} style={{ maxWidth: '680px' }}>
            <header className="modal-header">
              <div>
                <span>{t('INVENTORY / STOCK ADJUSTMENT')}</span>
                <h2>{t('Record Physical Stock Reconciliation')}</h2>
                <p>{t('Enter physical verification count to automatically determine variances.')}</p>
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
                  {/* Auto-generated Adjustment Reference */}
                  <AutoReferenceField
                    className="field-wide"
                    label="Adjustment Ref"
                    placeholder="ADJ-YYYY-NNNN"
                    fetchNextNo={fetchNextStockAdjustmentNoApi}
                  />

                  {/* Select Product */}
                  <label className="field-wide">
                    {t('Select Product to Reconcile')} <em>*</em>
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
                            {p.productName} ({p.productCode}) &bull; {t('Total Stock')}: {p.currentStock} {p.unit}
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
                          {loc} {selectedProduct ? `(${getBookAt(loc)} ${selectedProduct.unit})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* System Stock */}
                  <label>
                    {t('System Recorded Stock')} ({storageLocation})
                    <input
                      readOnly
                      value={
                        selectedProduct
                          ? `${bookStockAtLocation} ${selectedProduct.unit}`
                          : t('Select a product first')
                      }
                      style={{ background: '#f8fafc', color: '#475569', fontWeight: 600 }}
                    />
                  </label>

                  {/* Actual Physical Stock Count */}
                  <label>
                    {t('Actual Physical Count')} <em>*</em>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder={t('Enter verified stock')}
                      value={physicalStockInput}
                      onChange={(e) => {
                        setPhysicalStockInput(e.target.value)
                        setFormError('')
                      }}
                      required
                    />
                  </label>

                  {/* Calculated Difference */}
                  <label>
                    {t('Calculated Variance / Difference')}
                    <div style={{ display: 'flex', alignItems: 'center', height: '38px' }}>
                      {selectedProduct && physicalStockInput !== '' ? (
                        <span
                          className={`inv-diff-pill ${
                            difference > 0
                              ? 'inv-diff-inc'
                              : difference < 0
                              ? 'inv-diff-dec'
                              : 'inv-diff-zero'
                          }`}
                        >
                          {difference > 0 ? `+${difference}` : difference} {selectedProduct.unit} (
                          {t(autoType)})
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '12px' }}>
                          {t('Auto-calculated on physical count')}
                        </span>
                      )}
                    </div>
                  </label>

                  {/* Adjustment Type Display */}
                  <label>
                    {t('Adjustment Type')}
                    <input
                      readOnly
                      value={t(autoType)}
                      style={{
                        background: '#f8fafc',
                        fontWeight: 700,
                        color: autoType === 'Increase' ? '#15803d' : (autoType === 'Decrease' ? '#dc2626' : '#475569'),
                      }}
                    />
                  </label>

                  {/* Approved By */}
                  <label>
                    {t('Approved By')}
                    <input
                      type="text"
                      placeholder={t('e.g. Warehouse Manager')}
                      value={approvedBy}
                      onChange={(e) => setApprovedBy(e.target.value)}
                    />
                  </label>

                  {/* Adjustment Reason */}
                  <label>
                    {t('Discrepancy Reason')} <em>*</em>
                    <select
                      value={adjustmentReason}
                      onChange={(e) => setAdjustmentReason(e.target.value)}
                      required
                    >
                      {adjustmentReasons.map((r) => (
                        <option key={r} value={r}>
                          {t(r)}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Adjustment Date */}
                  <label>
                    {t('Reconciliation Date')} <em>*</em>
                    <input
                      type="date"
                      value={adjustmentDate}
                      onChange={(e) => setAdjustmentDate(e.target.value)}
                      required
                    />
                  </label>

                  {/* Remarks */}
                  <label className="field-wide">
                    {t('Audit Verification Remarks')}
                    <textarea
                      placeholder={t('e.g. Physical godown audit performed by verification officer')}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('Adjustment directly reconciles system balance to physical count.')}</span>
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
                  {submitting ? t('Saving...') : loadingStock ? t('Checking stock...') : t('Save Stock Adjustment')}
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
            <Search size={18} aria-hidden="true" />
            <input
              aria-label={t('Search Stock Adjustment')}
              type="text"
              placeholder={t('Search by product, code, reason or voucher...')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <select
            aria-label={t('Filter by Category')}
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">{t('All Categories')}</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            className="inv-reset-btn"
            type="button"
            onClick={() => {
              setQuery('')
              setSelectedCategory('All')
              setPage(1)
            }}
          >
            <RotateCcw size={18} aria-hidden="true" /> {t('Reset Filters')}
          </button>
        </div>

        <div className="inv-table-wrap" tabIndex={0} role="region" aria-label={t('Stock Adjustment table')}>
          <table className="inv-table" style={{ minWidth: 1825 }}>
            <colgroup>
              <col style={{ width: 165 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 265 }} />
              <col style={{ width: 170 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 180 }} />
              <col style={{ width: 165 }} />
              <col style={{ width: 185 }} />
              <col style={{ width: 245 }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="col-align-center">{t('Voucher No')}</th>
                <th scope="col" className="col-align-center">{t('Reconciled Date')}</th>
                <th scope="col" className="col-align-left">{t('Product Details')}</th>
                <th scope="col" className="col-align-center">{t('Category')}</th>
                <th scope="col" className="col-align-right cell-nowrap">{t('Pre-Audit System')}</th>
                <th scope="col" className="col-align-right cell-nowrap">{t('Physical Verified')}</th>
                <th scope="col" className="col-align-right cell-nowrap">{t('Variance / Difference')}</th>
                <th scope="col" className="col-align-center">{t('Adjustment Type')}</th>
                <th scope="col" className="col-align-left">{t('Reason')}</th>
                <th scope="col" className="col-align-left">{t('Remarks')}</th>
              </tr>
            </thead>
            <tbody>
              {pagedRecords.map((record) => (
                <tr key={record.id}>
                  <td className="col-align-center cell-nowrap">
                    <span className="inv-code-chip">{record.id}</span>
                  </td>
                  <td className="col-align-center cell-nowrap">{record.adjustmentDate}</td>
                  <td className="col-align-left">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <strong className="inv-product-name">
                        {record.productName}
                      </strong>
                      <span className="inv-product-detail">
                        {record.productCode}
                      </span>
                    </div>
                  </td>
                  <td className="col-align-center">
                    <span className={`inv-cat-pill ${getCategoryClass(record.category)}`}>
                      {record.category}
                    </span>
                  </td>
                  <td className="col-align-right cell-nowrap">{record.systemStock}</td>
                  <td className="col-align-right cell-nowrap" style={{ fontWeight: 650 }}>{record.physicalStock}</td>
                  <td className="col-align-right cell-nowrap">
                    <span
                      className={`inv-diff-pill ${
                        record.difference > 0
                          ? 'inv-diff-inc'
                          : record.difference < 0
                          ? 'inv-diff-dec'
                          : 'inv-diff-zero'
                      }`}
                    >
                      {record.difference > 0 ? `+${record.difference}` : record.difference}
                    </span>
                  </td>
                  <td className="col-align-center">
                    <span
                      style={{
                        color: record.adjustmentType === 'Increase' ? '#15803d' : (record.adjustmentType === 'Decrease' ? '#dc2626' : '#475569'),
                        fontWeight: 650,
                      }}
                    >
                      {t(record.adjustmentType)}
                    </span>
                  </td>
                  <td className="col-align-left">
                    <span style={{ color: '#334155', fontWeight: 550, fontSize: '11.5px' }}>
                      {t(record.reason)}
                    </span>
                  </td>
                  <td className="col-align-left">
                    <span
                      style={{
                        color: '#64748b',
                        fontSize: '11.5px',
                        maxWidth: '200px',
                        display: 'inline-block',
                        whiteSpace: 'normal',
                      }}
                    >
                      {record.remarks || '—'}
                    </span>
                  </td>
                </tr>
              ))}

              {pagedRecords.length === 0 && (
                <tr>
                  <td colSpan={10}>
                    <div className="inv-empty">
                      <span className="inv-empty-icon">
                        {adjustmentError ? <TriangleAlert size={22} aria-hidden="true" /> : <PackageOpen size={22} aria-hidden="true" />}
                      </span>
                      <strong>
                        {loading
                          ? t('Loading adjustment records...')
                          : adjustmentError
                          ? t('Unable to load adjustment records')
                          : t('No adjustment records found')}
                      </strong>
                      <p>{adjustmentError || t('Record a new reconciliation above or clear search filters.')}</p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {adjustmentError && (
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
              <ChevronLeft size={16} aria-hidden="true" />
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
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Toast Notification */}
      {toast && (
        <div className="user-toast" role="status">
          <span><Check size={14} aria-hidden="true" /></span>
          {toast}
          <button type="button" aria-label={t('Dismiss notification')} onClick={() => setToast('')}>
            &times;
          </button>
        </div>
      )}
    </div>
  )
}
