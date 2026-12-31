import { ArrowLeftRight, ArrowRight, Check, ChevronLeft, ChevronRight, MapPin, Package, PackageOpen, Plus, RotateCcw, Search, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useInventoryContext } from '../InventoryContext'
import useLocationStock from '../useLocationStock.js'
import AutoReferenceField from '../AutoReferenceField'
import { fetchNextStockTransferNoApi } from '../../services/inventoryService'
import { useLocalization } from '../../LocalizationContext.jsx'
import '../inventory.css'
import './stockTransfer.css'

const transferQuantityFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 20 })

function getCategoryClass(cat = '') {
  const c = cat.toLowerCase()
  if (c.includes('seed')) return 'inv-cat-seeds'
  if (c.includes('fertil')) return 'inv-cat-fertilizers'
  if (c.includes('pestic')) return 'inv-cat-pesticides'
  if (c.includes('spray') || c.includes('chem')) return 'inv-cat-chemicals'
  if (c.includes('part')) return 'inv-cat-parts'
  return 'inv-cat-consumables'
}

export default function StockTransfer() {
  const { t } = useLocalization()
  const {
    products,
    locations,
    stockTransferRecords,
    recordStockTransfer,
    loading,
    error,
    endpointErrors,
    refreshInventoryData,
  } = useInventoryContext()
  const transferError = endpointErrors?.stockTransfer || error

  // Modal open state
  const [isModalOpen, setIsModalOpen] = useState(false)

  // Form state
  const [selectedProductId, setSelectedProductId] = useState('')
  const [sourceLocation, setSourceLocation] = useState(locations[0] || 'Central Warehouse')
  const [destinationLocation, setDestinationLocation] = useState(locations[1] || 'North Field Storage Godown')
  const [transferQty, setTransferQty] = useState('')
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [referenceNumber, setReferenceNumber] = useState('')
  const [remarks, setRemarks] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState('')

  // Search & filter
  const [query, setQuery] = useState('')
  const [selectedLocationFilter, setSelectedLocationFilter] = useState('All')
  const [page, setPage] = useState(1)
  const pageSize = 8

  const selectedProduct = useMemo(() => {
    return products.find((p) => String(p.id) === String(selectedProductId)) || null
  }, [products, selectedProductId])

  const { getAvailableAt, loadingStock } = useLocationStock(selectedProduct?.id, (locs) => {
    const withStock = locs.find((l) => (Number(l.currentStock) || 0) - (Number(l.reservedStock) || 0) > 0)
    if (withStock?.storageLocation) {
      setSourceLocation(withStock.storageLocation)
      if (withStock.storageLocation === destinationLocation) {
        const alt = locations.find((loc) => loc !== withStock.storageLocation)
        if (alt) setDestinationLocation(alt)
      }
    }
  })

  const availableAtSource = selectedProduct
    ? getAvailableAt(sourceLocation, selectedProduct.currentStock)
    : 0

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const handleResetForm = () => {
    setSelectedProductId('')
    setSourceLocation(locations[0] || 'Central Warehouse')
    setDestinationLocation(locations[1] || 'North Field Storage Godown')
    setTransferQty('')
    setTransferDate(new Date().toISOString().slice(0, 10))
    setReferenceNumber('')
    setRemarks('')
    setFormError('')
  }

  // Submit transfer
  const handleSubmitTransfer = async (e) => {
    e.preventDefault()
    if (submitting || loadingStock) return
    setFormError('')

    if (!selectedProduct) {
      setFormError(t('Please select a product to transfer.'))
      return
    }

    const qty = Number(transferQty)
    if (!qty || qty <= 0) {
      setFormError(t('Transfer quantity must be greater than 0.'))
      return
    }

    if (qty > availableAtSource) {
      setFormError(
        `${t('Transfer exceeds available stock at')} ${sourceLocation}! ${t('Requested')} ${qty} ${selectedProduct.unit}, ${t('but only')} ${availableAtSource} ${selectedProduct.unit} ${t('available.')}`
      )
      return
    }

    if (sourceLocation === destinationLocation) {
      setFormError(t('Source and destination locations cannot be the same.'))
      return
    }

    const normalizedRef = referenceNumber.trim().toLowerCase()
    if (normalizedRef) {
      const duplicate = stockTransferRecords.find(
        (rec) =>
          String(rec.productId) === String(selectedProduct.id) &&
          String(rec.sourceLocation || '') === sourceLocation &&
          String(rec.destinationLocation || '') === destinationLocation &&
          String(rec.referenceNumber || '').trim().toLowerCase() === normalizedRef
      )
      if (duplicate) {
        setFormError(
          `Duplicate transfer prevented: Reference "${referenceNumber.trim()}" already exists for ${selectedProduct.productName}.`
        )
        return
      }
    }

    setSubmitting(true)
    try {
      await recordStockTransfer({
        productId: selectedProduct.id,
        productCode: selectedProduct.productCode,
        quantity: qty,
        sourceLocation,
        destinationLocation,
        transferDate,
        referenceNumber: referenceNumber.trim() || undefined,
        remarks: remarks.trim(),
      })

      showToast(`${t('Transferred')} ${qty} ${selectedProduct.unit} — ${selectedProduct.productName}`)
      handleResetForm()
      setIsModalOpen(false)
    } catch (err) {
      setFormError(err.friendlyMessage || err.message || t('Transfer failed.'))
    } finally {
      setSubmitting(false)
    }
  }

  // Filtered records
  const filteredRecords = useMemo(() => {
    return stockTransferRecords.filter((rec) => {
      const q = query.trim().toLowerCase()
      const matchesQuery =
        !q ||
        rec.productName.toLowerCase().includes(q) ||
        rec.productCode.toLowerCase().includes(q) ||
        rec.sourceLocation.toLowerCase().includes(q) ||
        rec.destinationLocation.toLowerCase().includes(q) ||
        (rec.referenceNumber && rec.referenceNumber.toLowerCase().includes(q)) ||
        rec.id.toLowerCase().includes(q)

      const matchesLocation =
        selectedLocationFilter === 'All' ||
        rec.sourceLocation === selectedLocationFilter ||
        rec.destinationLocation === selectedLocationFilter

      return matchesQuery && matchesLocation
    })
  }, [stockTransferRecords, query, selectedLocationFilter])

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedRecords = filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // Metrics
  const totalTransfers = stockTransferRecords.length
  const totalUnitsTransferred = stockTransferRecords.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0)

  return (
    <div className="inv-page">
      {/* 1. Header */}
      <div className="inv-header">
        <div className="inv-breadcrumb">
          <span>{t('INVENTORY')}</span>
          <span>/</span>
          <strong>{t('STOCK TRANSFER')}</strong>
          <span className="inv-badge-live">
            <i /> {t('Inter-Location Movements')}
          </span>
        </div>
        <div className="inv-header-center">
          <h1>
            <ArrowLeftRight size={24} aria-hidden="true" />
            <span>{t('Inter-Location Stock Transfer')}</span>
          </h1>
          <p>
            {t('Shift inventory between central godowns, greenhouses, and field storages with full traceability.')}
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
            <Plus size={18} aria-hidden="true" /> {t('Record Stock Transfer')}
          </button>
        </div>
      </div>

      {/* 2. KPI Metrics */}
      <div className="inv-stats-grid-3 inv-stats-grid">
        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-blue"><ArrowLeftRight size={20} aria-hidden="true" /></div>
          <div className="inv-stat-info">
            <small>{t('Total Transfer Entries')}</small>
            <strong>{totalTransfers}</strong>
            <span>{t('Recorded movements')}</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-green"><Package size={20} aria-hidden="true" /></div>
          <div className="inv-stat-info">
            <small>{t('Units Shifted')}</small>
            <strong>{totalUnitsTransferred.toLocaleString('en-IN')}</strong>
            <span>{t('Internal relocation volume')}</span>
          </div>
        </article>

        <article className="inv-stat-card">
          <div className="inv-stat-icon inv-icon-purple"><MapPin size={20} aria-hidden="true" /></div>
          <div className="inv-stat-info">
            <small>{t('Tracked Storage Hubs')}</small>
            <strong>{locations.length}</strong>
            <span>{t('Active warehouses & depots')}</span>
          </div>
        </article>
      </div>

      {/* 3. Pop-up Modal Box for Adding Stock Transfer */}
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
          <form className="user-modal" onSubmit={handleSubmitTransfer} style={{ maxWidth: '680px' }}>
            <header className="modal-header">
              <div>
                <span>{t('INVENTORY / STOCK TRANSFER')}</span>
                <h2>{t('Record Inter-Location Transfer')}</h2>
                <p>{t('Transfer inventory between central godowns, greenhouses, and field storages.')}</p>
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
                  {/* Auto-generated Stock Transfer Reference */}
                  <AutoReferenceField
                    className="field-wide"
                    label="Transfer Voucher No"
                    placeholder="STR-YYYY-NNN"
                    fetchNextNo={fetchNextStockTransferNoApi}
                  />

                  {/* Select Product */}
                  <label className="field-wide">
                    {t('Select Product to Transfer')} <em>*</em>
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

                  {/* Category Display */}
                  <label>
                    {t('Category')}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        height: '38px',
                        padding: '0 12px',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        boxSizing: 'border-box',
                      }}
                    >
                      {selectedProduct ? (
                        <span className={`inv-cat-pill ${getCategoryClass(selectedProduct.category)}`}>
                          {selectedProduct.category}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '12px' }}>
                          {t('Select a product first')}
                        </span>
                      )}
                    </div>
                  </label>

                  {/* Transfer Quantity */}
                  <label>
                    {t('Transfer Quantity')} <em>*</em>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder={t('e.g. 25')}
                      value={transferQty}
                      onChange={(e) => {
                        setTransferQty(e.target.value)
                        setFormError('')
                      }}
                      required
                    />
                  </label>

                  {/* Source Location */}
                  <label>
                    {t('Source Location')} <em>*</em>
                    <select
                      value={sourceLocation}
                      onChange={(e) => {
                        setSourceLocation(e.target.value)
                        setFormError('')
                      }}
                      required
                    >
                      {locations.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc} {selectedProduct ? `(${getAvailableAt(loc)} ${selectedProduct.unit})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Destination Location */}
                  <label>
                    {t('Destination Location')} <em>*</em>
                    <select
                      value={destinationLocation}
                      onChange={(e) => setDestinationLocation(e.target.value)}
                      required
                    >
                      {locations.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Transfer Date */}
                  <label>
                    {t('Transfer Date')} <em>*</em>
                    <input
                      type="date"
                      value={transferDate}
                      onChange={(e) => setTransferDate(e.target.value)}
                      required
                    />
                  </label>

                  {/* Reference Number */}
                  <label>
                    {t('Transfer Reference No')}
                    <input
                      type="text"
                      placeholder={t('e.g. TRF-2026-001')}
                      value={referenceNumber}
                      onChange={(e) => setReferenceNumber(e.target.value)}
                    />
                  </label>

                  {/* Remarks */}
                  <label className="field-wide">
                    {t('Movement Remarks')}
                    <textarea
                      placeholder={t('e.g. Dispatched via tractor trailer for block 4 spraying')}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('Transfers update warehouse location records without altering total stock.')}</span>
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
                  {submitting ? t('Saving...') : loadingStock ? t('Checking stock...') : t('Confirm Stock Transfer')}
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
              aria-label={t('Search Stock Transfer')}
              type="text"
              placeholder={t('Search by product, code, location or voucher...')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <select
            aria-label={t('Filter by location')}
            value={selectedLocationFilter}
            onChange={(e) => {
              setSelectedLocationFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">{t('All Locations')}</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <button
            className="inv-reset-btn"
            type="button"
            onClick={() => {
              setQuery('')
              setSelectedLocationFilter('All')
              setPage(1)
            }}
          >
            <RotateCcw size={18} aria-hidden="true" /> {t('Reset Filters')}
          </button>
        </div>

        <div className="inv-table-wrap stock-transfer-table-wrap" tabIndex={0} role="region" aria-label={t('Stock Transfer table')}>
          <table className="inv-table stock-transfer-table">
            <colgroup>
              <col style={{ width: '13%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '21%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '21%' }} />
              <col style={{ width: '13%' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="col-align-center">{t('Voucher No')}</th>
                <th scope="col" className="col-align-center">{t('Date')}</th>
                <th scope="col" className="col-align-left">{t('Product Details')}</th>
                <th scope="col" className="col-align-center">{t('Category')}</th>
                <th scope="col" className="col-align-right cell-nowrap">{t('Transfer Qty')}</th>
                <th scope="col" className="col-align-left" aria-label={t('Location route, source to destination')}>{t('Location Route')}</th>
                <th scope="col" className="col-align-left">{t('Remarks')}</th>
              </tr>
            </thead>
            <tbody>
              {pagedRecords.map((record) => (
                <tr key={record.id}>
                  <td className="col-align-center cell-nowrap">
                    <span className="inv-code-chip">{record.id}</span>
                  </td>
                  <td className="col-align-center cell-nowrap">{record.transferDate}</td>
                  <td className="col-align-left">
                    <div className="inv-product-cell">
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
                  <td className="col-align-right cell-nowrap">
                    <strong className="stock-transfer-quantity">
                      {transferQuantityFormat.format(record.quantity)} {record.unit}
                    </strong>
                  </td>
                  <td className="col-align-left">
                    <span className="inv-location-pill stock-transfer-route">
                      <span>{record.sourceLocation}</span>
                      <span className="inv-location-arrow"><ArrowRight size={14} aria-hidden="true" /></span>
                      <span>{record.destinationLocation}</span>
                    </span>
                  </td>
                  <td className="col-align-left">
                    <span className="inv-remarks" title={record.remarks || undefined}>
                      {record.remarks || '—'}
                    </span>
                  </td>
                </tr>
              ))}

              {pagedRecords.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="inv-empty">
                      <span className="inv-empty-icon">
                        {transferError ? <TriangleAlert size={22} aria-hidden="true" /> : <PackageOpen size={22} aria-hidden="true" />}
                      </span>
                      <strong>
                        {loading
                          ? t('Loading stock transfers...')
                          : transferError
                          ? t('Unable to load transfer records')
                          : t('No transfer records found')}
                      </strong>
                      <p>{transferError || t('Record a new location transfer above or clear search filters.')}</p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {transferError && (
                          <button className="inv-secondary-btn" type="button" onClick={refreshInventoryData}>
                            {t('Retry')}
                          </button>
                        )}
                        <button
                          className="inv-secondary-btn"
                          type="button"
                          onClick={() => {
                            setQuery('')
                            setSelectedLocationFilter('All')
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
