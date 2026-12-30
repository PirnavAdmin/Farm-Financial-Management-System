import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  BookOpen,
  BookText,
  CalendarDays,
  Download,
  FileText,
  PackageMinus,
  PackageOpen,
  PackagePlus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react'
import { mapLedgerTypeToUi, useInventoryContext } from '../InventoryContext'
import { compareLedgerAsc, fetchInventorySummaryApi, fetchStockLedgerPageApi } from '../../services/inventoryService'
import { useLocalization } from '../../LocalizationContext.jsx'
import '../inventory.css'
import './stockLedger.css'

function getCategoryClass(cat = '') {
  const c = cat.toLowerCase()
  if (c.includes('seed')) return 'inv-cat-seeds'
  if (c.includes('fertil')) return 'inv-cat-fertilizers'
  if (c.includes('pestic')) return 'inv-cat-pesticides'
  if (c.includes('spray') || c.includes('chem')) return 'inv-cat-chemicals'
  if (c.includes('part')) return 'inv-cat-parts'
  return 'inv-cat-consumables'
}

function getTypeBadge(type = '') {
  switch (type) {
    case 'Stock In':
      return { className: 'inv-cat-fertilizers', label: 'Stock In', Icon: PackagePlus }
    case 'Stock Out':
      return { className: 'inv-cat-pesticides', label: 'Stock Out', Icon: PackageMinus }
    case 'Stock Transfer':
      return { className: 'inv-cat-parts', label: 'Stock Transfer', Icon: ArrowLeftRight }
    case 'Stock Adjustment':
      return { className: 'inv-cat-chemicals', label: 'Stock Adjustment', Icon: SlidersHorizontal }
    case 'Opening Stock':
      return { className: 'inv-cat-consumables', label: 'Opening Stock', Icon: PackageOpen }
    default:
      return { className: 'inv-cat-consumables', label: type, Icon: FileText }
  }
}

function mapLedgerRowToUi(row, productById) {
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
}

export default function StockLedger() {
  const { t } = useLocalization()
  const {
    stockLedgerRecords,
    categories,
    categoryOptions,
    products,
    loading,
    error,
    endpointErrors,
    refreshInventoryData,
  } = useInventoryContext()

  // Filters state
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedType, setSelectedType] = useState('All')
  const [selectedProductCode, setSelectedProductCode] = useState('All')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [toast, setToast] = useState('')
  const pageSize = 10

  // Server-side pagination state
  const [pagedRows, setPagedRows] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [unfilteredTotalCount, setUnfilteredTotalCount] = useState(0)
  const [loadedRequestKey, setLoadedRequestKey] = useState('')
  const [pageError, setPageError] = useState('')
  const [summaryTotals, setSummaryTotals] = useState(null)

  const ledgerError = pageError || endpointErrors?.stockLedger || error

  const productById = useMemo(() => {
    const map = new Map()
    products.forEach((p) => map.set(p.id, p))
    return map
  }, [products])

  const serverFilterParams = useMemo(() => {
    const matchedProd = selectedProductCode !== 'All'
      ? products.find((p) => p.productCode === selectedProductCode)
      : null
    const matchedCat = selectedCategory !== 'All'
      ? (categoryOptions || []).find((c) => c.name === selectedCategory)
      : null
    return {
      productId: matchedProd?.id,
      categoryId: matchedCat?.id,
      transactionType: selectedType !== 'All' ? selectedType : undefined,
      search: query.trim() || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
    }
  }, [selectedProductCode, products, selectedCategory, categoryOptions, selectedType, query, fromDate, toDate])

  const currentRequestKey = useMemo(
    () => JSON.stringify({ ...serverFilterParams, page, pageSize, rev: stockLedgerRecords.length }),
    [serverFilterParams, page, pageSize, stockLedgerRecords.length]
  )
  const pageLoading = loadedRequestKey !== currentRequestKey

  const loadLedgerPage = useCallback(async () => {
    setPageError('')
    try {
      const res = await fetchStockLedgerPageApi({
        ...serverFilterParams,
        page,
        pageSize,
      })
      const mapped = (res.items || []).map((row) => mapLedgerRowToUi(row, productById)).sort(compareLedgerAsc)
      setPagedRows(mapped)
      setTotalCount(res.totalCount)
      const hasFilters = Boolean(
        serverFilterParams.productId ||
        serverFilterParams.categoryId ||
        serverFilterParams.transactionType ||
        serverFilterParams.search ||
        serverFilterParams.fromDate ||
        serverFilterParams.toDate
      )
      if (!hasFilters) {
        setUnfilteredTotalCount(res.totalCount)
      }
    } catch (err) {
      setPageError(err?.friendlyMessage || err?.message || 'Failed to load stock ledger page.')
      setPagedRows([])
    } finally {
      setLoadedRequestKey(currentRequestKey)
    }
  }, [serverFilterParams, page, pageSize, productById, currentRequestKey])

  useEffect(() => {
    let active = true
    fetchStockLedgerPageApi({
      ...serverFilterParams,
      page,
      pageSize,
    })
      .then((res) => {
        if (!active) return
        setPageError('')
        const mapped = (res.items || []).map((row) => mapLedgerRowToUi(row, productById)).sort(compareLedgerAsc)
        setPagedRows(mapped)
        setTotalCount(res.totalCount)
        const hasFilters = Boolean(
          serverFilterParams.productId ||
          serverFilterParams.categoryId ||
          serverFilterParams.transactionType ||
          serverFilterParams.search ||
          serverFilterParams.fromDate ||
          serverFilterParams.toDate
        )
        if (!hasFilters) {
          setUnfilteredTotalCount(res.totalCount)
        }
      })
      .catch((err) => {
        if (!active) return
        setPageError(err?.friendlyMessage || err?.message || 'Failed to load stock ledger page.')
        setPagedRows([])
      })
      .finally(() => {
        if (active) setLoadedRequestKey(currentRequestKey)
      })
    return () => {
      active = false
    }
  }, [serverFilterParams, page, pageSize, productById, currentRequestKey])

  useEffect(() => {
    let active = true
    fetchInventorySummaryApi()
      .then((data) => {
        if (active && data) setSummaryTotals(data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [stockLedgerRecords])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // Summary Metrics from backend summary (fallback to loaded context records)
  const metrics = useMemo(() => {
    if (summaryTotals) {
      const inward = Number(summaryTotals.totalStockInQuantity) || 0
      const outward = Number(summaryTotals.totalStockOutQuantity) || 0
      return {
        totalInward: inward,
        totalOutward: outward,
        netMovement: inward - outward,
        totalEntries: unfilteredTotalCount || totalCount || stockLedgerRecords.length,
      }
    }
    let inward = 0
    let outward = 0
    stockLedgerRecords.forEach((r) => {
      if (r.type === 'Stock Transfer') return
      inward += Number(r.inwardQty) || 0
      outward += Number(r.outwardQty) || 0
    })
    return {
      totalInward: inward,
      totalOutward: outward,
      netMovement: inward - outward,
      totalEntries: unfilteredTotalCount || totalCount || stockLedgerRecords.length,
    }
  }, [summaryTotals, unfilteredTotalCount, totalCount, stockLedgerRecords])

  // Server-side Pagination calculations
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pagedRecords = pagedRows

  const handleResetFilters = () => {
    setQuery('')
    setSelectedCategory('All')
    setSelectedType('All')
    setSelectedProductCode('All')
    setFromDate('')
    setToDate('')
    setPage(1)
    showToast(t('Filters have been reset.'))
  }

  // Export CSV functionality (fetches all filtered records from backend)
  const handleExportCSV = async () => {
    let exportRows = pagedRecords
    try {
      const firstPage = await fetchStockLedgerPageApi({
        ...serverFilterParams,
        page: 1,
        pageSize: 100,
      })
      const collected = [...(firstPage.items || [])]
      for (let p = 2; p <= firstPage.totalPages; p += 1) {
        const nextPage = await fetchStockLedgerPageApi({
          ...serverFilterParams,
          page: p,
          pageSize: 100,
        })
        collected.push(...(nextPage.items || []))
      }
      exportRows = collected.map((row) => mapLedgerRowToUi(row, productById)).sort(compareLedgerAsc)
    } catch {
      // Fallback to currently loaded rows if export fetch fails
    }

    if (exportRows.length === 0) {
      showToast(t('No ledger records to export.'))
      return
    }

    const headers = [
      'Date',
      'Transaction ID',
      'Product Code',
      'Product Name',
      'Category',
      'Transaction Type',
      'Inward Qty',
      'Outward Qty',
      'Closing Balance',
      'Unit',
      'Party / Location / Reference',
      'Remarks',
    ]

    const csvRows = [
      headers.join(','),
      ...exportRows.map((r) =>
        [
          `"${r.date || ''}"`,
          `"${r.transactionId || ''}"`,
          `"${r.productCode || ''}"`,
          `"${(r.productName || '').replace(/"/g, '""')}"`,
          `"${r.category || ''}"`,
          `"${r.type || ''}"`,
          r.inwardQty || 0,
          r.outwardQty || 0,
          r.balance || 0,
          `"${r.unit || ''}"`,
          `"${(r.partyOrLocation || '').replace(/"/g, '""')}"`,
          `"${(r.remarks || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ]

    const csvContent = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvRows.join('\n'))
    const link = document.createElement('a')
    link.setAttribute('href', csvContent)
    link.setAttribute('download', `Stock_Ledger_Report_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast(`Exported ${exportRows.length} ledger records to CSV.`)
  }

  return (
    <div className="inv-page sl-page">
      {/* 1. Header */}
      <div className="inv-header sl-header">
        <div className="sl-header-top">
          <div className="inv-breadcrumb">
            <span>{t('INVENTORY')}</span>
            <span>/</span>
            <strong>{t('STOCK LEDGER')}</strong>
            <span className="inv-badge-live">
              <i /> {t('Real-time Audit Trail')}
            </span>
          </div>
          <div className="inv-header-actions sl-header-actions">
            <button
              className="inv-secondary-btn sl-export-btn"
              type="button"
              onClick={handleExportCSV}
              title={t('Download CSV')}
            >
              <Download size={15} strokeWidth={2} aria-hidden="true" />
              {t('Export CSV')}
            </button>
          </div>
        </div>
        <div className="sl-header-center">
          <h1>
            <BookText size={22} color="#245a36" strokeWidth={2.2} aria-hidden="true" />
            {t('Stock Ledger & Audit Trail')}
          </h1>
          <p>
            {t('Complete chronologic ledger of all stock transactions. Track opening stocks, incoming receipts, farm consumption, inter-warehouse transfers, and periodic reconciliations.')}
          </p>
        </div>
      </div>

      {/* 2. KPI Summary Cards */}
      <div className="inv-stats-grid sl-stats-grid">
        <div className="inv-stat-card sl-stat-card">
          <div className="inv-stat-icon inv-icon-green" aria-hidden="true">
            <PackagePlus size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Total Inward Stock')}</small>
            <strong>+{metrics.totalInward.toLocaleString()}</strong>
            <span>{t('Total units received into inventory')}</span>
          </div>
        </div>

        <div className="inv-stat-card sl-stat-card">
          <div className="inv-stat-icon inv-icon-orange" aria-hidden="true">
            <PackageMinus size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Total Outward Stock')}</small>
            <strong>-{metrics.totalOutward.toLocaleString()}</strong>
            <span>{t('Total units consumed / issued')}</span>
          </div>
        </div>

        <div className="inv-stat-card sl-stat-card">
          <div className="inv-stat-icon inv-icon-blue" aria-hidden="true">
            <ArrowLeftRight size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Net Movement')}</small>
            <strong style={{ color: metrics.netMovement >= 0 ? '#15803d' : '#dc2626' }}>
              {metrics.netMovement >= 0 ? '+' : ''}
              {metrics.netMovement.toLocaleString()}
            </strong>
            <span>{t('Overall net balance variance')}</span>
          </div>
        </div>

        <div className="inv-stat-card sl-stat-card">
          <div className="inv-stat-icon inv-icon-purple" aria-hidden="true">
            <BookOpen size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Total Ledger Entries')}</small>
            <strong>{metrics.totalEntries}</strong>
            <span>{t('Recorded audit transactions')}</span>
          </div>
        </div>
      </div>

      {/* 3. Filter Toolbar & Ledger Table Panel */}
      <section className="inv-panel">
        <div className="sl-toolbar">
          <div className="sl-toolbar-row">
            {/* Search */}
            <div className="sl-search">
              <span className="sl-search-icon" aria-hidden="true">
                <Search size={16} strokeWidth={2} />
              </span>
              <input
                aria-label={t('Search Stock Ledger')}
                type="text"
                placeholder={t('Search by product, code, trans ID, party or remarks...')}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
              />
            </div>

            {/* Product Filter */}
            <select
              className="sl-select sl-select-product"
              value={selectedProductCode}
              onChange={(e) => {
                setSelectedProductCode(e.target.value)
                setPage(1)
              }}
              title={t('Filter by Product')}
            >
              <option value="All">{t('All Products')} ({products.length})</option>
              {products.map((p) => (
                <option key={p.id} value={p.productCode}>
                  {p.productCode} - {p.productName}
                </option>
              ))}
            </select>

            {/* Category Filter */}
            <select
              className="sl-select sl-select-category"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value)
                setPage(1)
              }}
              title={t('Filter by Category')}
            >
              <option value="All">{t('All Categories')} ({categories.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {/* Transaction Type Filter */}
            <select
              className="sl-select sl-select-type"
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value)
                setPage(1)
              }}
              title={t('Filter by Transaction Type')}
            >
              <option value="All">{t('All Transaction Types')}</option>
              <option value="Stock In">{t('Stock In (Receipts)')}</option>
              <option value="Stock Out">{t('Stock Out (Issues)')}</option>
              <option value="Stock Transfer">{t('Stock Transfer')}</option>
              <option value="Stock Adjustment">{t('Stock Adjustment')}</option>
              <option value="Opening Stock">{t('Opening Stock')}</option>
            </select>
          </div>

          <div className="sl-toolbar-row">
            {/* Date Range */}
            <div className="sl-date-group">
              <label className="sl-date-label" htmlFor="sl-from-date">
                {t('From Date')}
              </label>
              <div className="sl-date-wrap">
                <span className="sl-date-icon" aria-hidden="true">
                  <CalendarDays size={15} strokeWidth={2} />
                </span>
                <input
                  id="sl-from-date"
                  className="sl-date-input"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value)
                    setPage(1)
                  }}
                  title={t('From Date')}
                />
              </div>
            </div>

            <div className="sl-date-group">
              <label className="sl-date-label" htmlFor="sl-to-date">
                {t('To Date')}
              </label>
              <div className="sl-date-wrap">
                <span className="sl-date-icon" aria-hidden="true">
                  <CalendarDays size={15} strokeWidth={2} />
                </span>
                <input
                  id="sl-to-date"
                  className="sl-date-input"
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value)
                    setPage(1)
                  }}
                  title={t('To Date')}
                />
              </div>
            </div>

            {/* Reset Filters */}
            <button className="inv-reset-btn sl-reset-btn" type="button" onClick={handleResetFilters}>
              <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
              {t('Reset Filters')}
            </button>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="inv-table-wrap sl-table-wrap" tabIndex={0} role="region" aria-label={t('Stock Ledger table')}>
          <table className="inv-table sl-table">
            <colgroup>
              <col style={{ width: '118px' }} />
              <col style={{ width: '142px' }} />
              <col style={{ width: '270px' }} />
              <col style={{ width: '158px' }} />
              <col style={{ width: '168px' }} />
              <col style={{ width: '122px' }} />
              <col style={{ width: '130px' }} />
              <col style={{ width: '126px' }} />
              <col style={{ width: '88px' }} />
              <col style={{ width: '240px' }} />
              <col style={{ width: '230px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="sl-col-center">{t('Date')}</th>
                <th scope="col" className="sl-col-center">{t('Trans. ID')}</th>
                <th scope="col" className="sl-col-left">{t('Product Details')}</th>
                <th scope="col" className="sl-col-center">{t('Category')}</th>
                <th scope="col" className="sl-col-center">{t('Trans. Type')}</th>
                <th scope="col" className="sl-col-right">{t('Inward Qty')}</th>
                <th scope="col" className="sl-col-right">{t('Outward Qty')}</th>
                <th scope="col" className="sl-col-right">{t('Closing Bal.')}</th>
                <th scope="col" className="sl-col-center">{t('Unit')}</th>
                <th scope="col" className="sl-col-left">{t('Party / Location / Reference')}</th>
                <th scope="col" className="sl-col-left">{t('Remarks')}</th>
              </tr>
            </thead>
            <tbody>
              {pagedRecords.map((record) => {
                const badge = getTypeBadge(record.type)
                const TypeIcon = badge.Icon
                return (
                  <tr key={record.id}>
                    <td className="sl-col-center">
                      <span className="sl-date-text">{record.date}</span>
                    </td>
                    <td className="sl-col-center">
                      <span className="inv-code-chip">{record.transactionId}</span>
                    </td>
                    <td className="sl-col-left">
                      <div className="sl-product-cell">
                        <strong className="sl-product-name" title={record.productName}>
                          {record.productName}
                        </strong>
                        <span className="sl-product-code">{record.productCode}</span>
                      </div>
                    </td>
                    <td className="sl-col-center">
                      <span className={`inv-cat-pill ${getCategoryClass(record.category)}`}>
                        {record.category}
                      </span>
                    </td>
                    <td className="sl-col-center">
                      <span className={`inv-cat-pill sl-type-pill ${badge.className}`}>
                        <TypeIcon size={16} strokeWidth={2} aria-hidden="true" />
                        {t(badge.label)}
                      </span>
                    </td>
                    <td className="sl-col-right">
                      {Number(record.inwardQty) > 0 ? (
                        <span className="inv-inward-num sl-qty-val">
                          +{Number(record.inwardQty).toLocaleString()}
                        </span>
                      ) : (
                        <span className="sl-qty-muted">—</span>
                      )}
                    </td>
                    <td className="sl-col-right">
                      {Number(record.outwardQty) > 0 ? (
                        <span className="inv-outward-num sl-qty-val">
                          -{Number(record.outwardQty).toLocaleString()}
                        </span>
                      ) : (
                        <span className="sl-qty-muted">—</span>
                      )}
                    </td>
                    <td className="sl-col-right">
                      <strong className="sl-balance-val">
                        {Number(record.balance).toLocaleString()}
                      </strong>
                    </td>
                    <td className="sl-col-center">
                      <span className="sl-unit-text">{record.unit}</span>
                    </td>
                    <td className="sl-col-left">
                      <span className="sl-text-clamp-2" title={record.partyOrLocation || ''}>
                        {record.partyOrLocation || '—'}
                      </span>
                    </td>
                    <td className="sl-col-left">
                      <span className="sl-remarks-text" title={record.remarks || ''}>
                        {record.remarks || '—'}
                      </span>
                    </td>
                  </tr>
                )
              })}

              {pagedRecords.length === 0 && (
                <tr>
                  <td colSpan={11}>
                    <div className="inv-empty">
                      <div className="inv-empty-icon">
                        {ledgerError ? (
                          <TriangleAlert size={22} strokeWidth={2} aria-hidden="true" />
                        ) : (
                          <Search size={22} strokeWidth={2} aria-hidden="true" />
                        )}
                      </div>
                      <strong>
                        {loading || pageLoading
                          ? t('Loading stock ledger...')
                          : ledgerError
                          ? t('Unable to load stock ledger')
                          : t('No stock ledger transactions match your criteria')}
                      </strong>
                      <p>
                        {ledgerError ||
                          (totalCount === 0
                            ? t('No inventory ledger transactions have been recorded yet.')
                            : t('Try clearing filters or searching with a different product or date range.'))}
                      </p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {ledgerError && (
                          <button
                            className="inv-secondary-btn"
                            type="button"
                            onClick={() => {
                              refreshInventoryData()
                              loadLedgerPage()
                            }}
                          >
                            Retry
                          </button>
                        )}
                        <button className="inv-secondary-btn" type="button" onClick={handleResetFilters}>
                          {t('Clear All Filters')}
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer & Pagination */}
        <div className="sl-pagination-footer">
          <span className="sl-pagination-summary">
            {t('Showing')}{' '}
            <strong>
              {totalCount ? (currentPage - 1) * pageSize + 1 : 0}–
              {Math.min(currentPage * pageSize, totalCount)}
            </strong>{' '}
            {t('of')} <strong>{totalCount}</strong> {t('transactions')} (
            {unfilteredTotalCount || totalCount} {t('total')})
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              className="inv-secondary-btn"
              style={{ height: '30px', padding: '0 10px', fontSize: '11px' }}
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ‹ {t('Previous')}
            </button>
            {Array.from({ length: pageCount }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === pageCount || Math.abs(p - currentPage) <= 1)
              .map((p, idx, arr) => {
                const prev = arr[idx - 1]
                return (
                  <span key={p} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    {prev && p - prev > 1 && <span style={{ padding: '0 4px', color: '#94a3b8' }}>...</span>}
                    <button
                      type="button"
                      style={{
                        height: '30px',
                        minWidth: '30px',
                        padding: '0 8px',
                        borderRadius: '5px',
                        border: p === currentPage ? '1px solid var(--inv-primary)' : '1px solid #e2e8f0',
                        background: p === currentPage ? 'var(--inv-primary)' : '#ffffff',
                        color: p === currentPage ? '#ffffff' : '#475569',
                        fontWeight: p === currentPage ? '700' : '500',
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                      onClick={() => setPage(p)}
                    >
                      {p}
                    </button>
                  </span>
                )
              })}
            <button
              className="inv-secondary-btn"
              style={{ height: '30px', padding: '0 10px', fontSize: '11px' }}
              type="button"
              disabled={currentPage === pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            >
              {t('Next')} ›
            </button>
          </div>
        </div>
      </section>

      {/* Floating Toast Notification */}
      {toast && (
        <div className="user-toast" role="status">
          <span>✓</span>
          {toast}
          <button type="button" aria-label={t('Dismiss notification')} onClick={() => setToast('')}>
            ×
          </button>
        </div>
      )}
    </div>
  )
}
