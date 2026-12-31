import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  PackagePlus,
  PackageX,
  Plus,
  RotateCcw,
  Search,
  TriangleAlert,
} from 'lucide-react'
import { useInventoryContext } from '../InventoryContext'
import { useLocalization } from '../../LocalizationContext.jsx'
import '../inventory.css'
import './lowStock.css'

function getCategoryClass(cat = '') {
  const c = cat.toLowerCase()
  if (c.includes('seed')) return 'inv-cat-seeds'
  if (c.includes('fertil')) return 'inv-cat-fertilizers'
  if (c.includes('pestic')) return 'inv-cat-pesticides'
  if (c.includes('spray') || c.includes('chem')) return 'inv-cat-chemicals'
  if (c.includes('part')) return 'inv-cat-parts'
  return 'inv-cat-consumables'
}

export default function LowStock({ onNavigate }) {
  const { t } = useLocalization()
  const {
    lowStockProducts,
    categories,
    setPrefilledStockInProduct,
    loading,
    error,
    endpointErrors,
    refreshInventoryData,
  } = useInventoryContext()
  const lowStockError = endpointErrors?.lowStock || error

  // Filter state
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedSeverity, setSelectedSeverity] = useState('All')
  const [page, setPage] = useState(1)
  const [toast, setToast] = useState('')
  const pageSize = 8

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  // Summary Metrics
  const metrics = useMemo(() => {
    let outOfStock = 0
    let criticalLow = 0
    let lowStock = 0
    let totalDeficit = 0

    lowStockProducts.forEach((p) => {
      if (p.severity === 'Out of Stock') outOfStock += 1
      else if (p.severity === 'Critical Low') criticalLow += 1
      else lowStock += 1
      totalDeficit += Number(p.deficit) || 0
    })

    return {
      totalAlerts: lowStockProducts.length,
      outOfStock,
      criticalLow,
      lowStock,
      totalDeficit,
    }
  }, [lowStockProducts])

  // Filtered Low Stock List
  const filteredProducts = useMemo(() => {
    return lowStockProducts.filter((product) => {
      const q = query.trim().toLowerCase()
      const matchesQuery =
        !q ||
        product.productName?.toLowerCase().includes(q) ||
        product.productCode?.toLowerCase().includes(q) ||
        product.category?.toLowerCase().includes(q)

      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory

      const matchesSeverity =
        selectedSeverity === 'All' || product.severity === selectedSeverity

      return matchesQuery && matchesCategory && matchesSeverity
    })
  }, [lowStockProducts, query, selectedCategory, selectedSeverity])

  // Pagination
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pagedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredProducts.slice(start, start + pageSize)
  }, [filteredProducts, currentPage, pageSize])

  const handleResetFilters = () => {
    setQuery('')
    setSelectedCategory('All')
    setSelectedSeverity('All')
    setPage(1)
    showToast(t('Filters reset.'))
  }

  // Handle Quick Reorder / Stock In action
  const handleQuickStockIn = (product) => {
    if (setPrefilledStockInProduct) {
      setPrefilledStockInProduct({
        id: product.productId || product.id,
        productCode: product.productCode,
        productName: product.productName,
        category: product.category,
        unit: product.unit,
        costPrice: product.costPrice || 0,
        storageLocation: product.storageLocation || 'Main Warehouse',
        deficit: product.deficit > 0 ? product.deficit : product.minimumStockLevel,
        suggestedQty: product.deficit > 0 ? product.deficit : product.minimumStockLevel,
      })
    }
    showToast(`${t('Selected')} ${product.productName} ${t('for incoming stock.')}`)
    if (onNavigate) {
      onNavigate('Stock In')
    }
  }

  return (
    <div className="inv-page ls-page">
      {/* 1. Header */}
      <div className="inv-header ls-header">
        <div className="ls-header-top">
          <div className="inv-breadcrumb">
            <span>{t('INVENTORY')}</span>
            <span>/</span>
            <strong>{t('LOW STOCK ALERTS')}</strong>
            <span
              className="inv-badge-live"
              style={{
                background: '#fef2f2',
                color: '#dc2626',
              }}
            >
              <i style={{ background: '#dc2626' }} /> {t('Automated Threshold Detection')}
            </span>
          </div>
        </div>
        <div className="ls-header-center">
          <h1>
            <AlertTriangle size={22} color="#dc2626" strokeWidth={2.2} aria-hidden="true" />
            {t('Low Stock & Reorder Monitor')}
          </h1>
          <p>
            {t('Real-time replenishment alerts for inventory products whose current stock is at or below defined minimum safety thresholds.')}
          </p>
        </div>
      </div>

      {/* 2. KPI Severity Warning Cards */}
      <div className="inv-stats-grid ls-stats-grid">
        <div className="inv-stat-card ls-stat-card">
          <div className="inv-stat-icon inv-icon-red" aria-hidden="true">
            <PackageX size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Out of Stock')}</small>
            <strong style={{ color: '#dc2626' }}>{metrics.outOfStock}</strong>
            <span>{t('Zero units remaining in store')}</span>
          </div>
        </div>

        <div className="inv-stat-card ls-stat-card">
          <div className="inv-stat-icon inv-icon-orange" aria-hidden="true">
            <TriangleAlert size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Critical Low (≤ 50% min)')}</small>
            <strong style={{ color: '#ea580c' }}>{metrics.criticalLow}</strong>
            <span>{t('Severely depleted inventory')}</span>
          </div>
        </div>

        <div className="inv-stat-card ls-stat-card">
          <div className="inv-stat-icon ls-icon-amber" aria-hidden="true">
            <Bell size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Below Minimum Level')}</small>
            <strong style={{ color: '#ca8a04' }}>{metrics.lowStock}</strong>
            <span>{t('Approaching minimum threshold')}</span>
          </div>
        </div>

        <div className="inv-stat-card ls-stat-card">
          <div className="inv-stat-icon inv-icon-blue" aria-hidden="true">
            <PackagePlus size={20} strokeWidth={2} />
          </div>
          <div className="inv-stat-info">
            <small>{t('Total Replenishment Deficit')}</small>
            <strong>{metrics.totalDeficit.toLocaleString()}</strong>
            <span>{t('Units required to reach safety buffer')}</span>
          </div>
        </div>
      </div>

      {/* 3. Panel with Toolbar and Alert Table */}
      <section className="inv-panel">
        <div className="inv-toolbar ls-toolbar">
          {/* Search */}
          <div className="ls-search">
            <span className="ls-search-icon" aria-hidden="true">
              <Search size={16} strokeWidth={2} />
            </span>
            <input
              aria-label={t('Search Low Stock')}
              type="text"
              placeholder={t('Search low-stock products by name, code or category...')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>

          {/* Severity Filter */}
          <select
            className="ls-select"
            value={selectedSeverity}
            onChange={(e) => {
              setSelectedSeverity(e.target.value)
              setPage(1)
            }}
            title={t('Filter by Severity')}
          >
            <option value="All">{t('All Severity Levels')} ({lowStockProducts.length})</option>
            <option value="Out of Stock">{t('Out of Stock')} ({metrics.outOfStock})</option>
            <option value="Critical Low">{t('Critical Low')} ({metrics.criticalLow})</option>
            <option value="Low Stock">{t('Low Stock')} ({metrics.lowStock})</option>
          </select>

          {/* Category Filter */}
          <select
            className="ls-select"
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

          {/* Reset Filters */}
          <button className="inv-reset-btn ls-reset-btn" type="button" onClick={handleResetFilters}>
            <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
            {t('Reset Filters')}
          </button>
        </div>

        {/* Low Stock Table */}
        <div className="inv-table-wrap ls-table-wrap" tabIndex={0} role="region" aria-label={t('Low Stock table')}>
          <table className="inv-table ls-table">
            <colgroup>
              <col style={{ width: '144px' }} />
              <col style={{ width: '128px' }} />
              <col style={{ width: '270px' }} />
              <col style={{ width: '156px' }} />
              <col style={{ width: '134px' }} />
              <col style={{ width: '150px' }} />
              <col style={{ width: '184px' }} />
              <col style={{ width: '154px' }} />
              <col style={{ width: '88px' }} />
              <col style={{ width: '136px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="ls-col-center">{t('Severity Status')}</th>
                <th scope="col" className="ls-col-center">{t('Product Code')}</th>
                <th scope="col" className="ls-col-left">{t('Product Name')}</th>
                <th scope="col" className="ls-col-center">{t('Category')}</th>
                <th scope="col" className="ls-col-center">{t('Current Stock')}</th>
                <th scope="col" className="ls-col-center">{t('Min. Safety Level')}</th>
                <th scope="col" className="ls-col-center">{t('Replenishment Deficit')}</th>
                <th scope="col" className="ls-col-center">{t('Stock Health')}</th>
                <th scope="col" className="ls-col-center">{t('Unit')}</th>
                <th scope="col" className="ls-col-center">{t('Quick Action')}</th>
              </tr>
            </thead>
            <tbody>
              {pagedRecords.map((product) => {
                const isOutOfStock = product.severity === 'Out of Stock'
                const isCritical = product.severity === 'Critical Low'

                const statusClass = isOutOfStock
                  ? 'inv-status-out-of-stock'
                  : isCritical
                  ? 'inv-status-critical'
                  : 'inv-status-low-stock'

                const healthFillClass = isOutOfStock
                  ? 'inv-health-red'
                  : isCritical
                  ? 'inv-health-yellow'
                  : 'inv-health-green'

                return (
                  <tr key={product.id}>
                    <td className="ls-col-center">
                      <span className={`inv-status-pill ${statusClass}`}>
                        <i /> {t(product.severity)}
                      </span>
                    </td>
                    <td className="ls-col-center">
                      <span className="inv-code-chip">{product.productCode}</span>
                    </td>
                    <td className="ls-col-left">
                      <div className="ls-product-cell">
                        <strong className="ls-product-name" title={product.productName}>
                          {product.productName}
                        </strong>
                        <span className="ls-product-desc" title={product.description || product.storageLocation}>
                          {product.storageLocation ? `${t('Location')}: ${product.storageLocation}` : ''}
                          {product.storageLocation && product.description ? ' • ' : ''}
                          {product.description || ''}
                        </span>
                      </div>
                    </td>
                    <td className="ls-col-center">
                      <span className={`inv-cat-pill ${getCategoryClass(product.category)}`}>
                        {product.category}
                      </span>
                    </td>
                    <td className="ls-col-center">
                      <strong
                        className="ls-stock-num"
                        style={{
                          color: isOutOfStock ? '#dc2626' : isCritical ? '#ea580c' : '#d97706',
                        }}
                      >
                        {Number(product.currentStock).toLocaleString()}
                      </strong>
                    </td>
                    <td className="ls-col-center">
                      <span className="ls-min-level">
                        {Number(product.minimumStockLevel).toLocaleString()}
                      </span>
                    </td>
                    <td className="ls-col-center">
                      <span className="ls-deficit-badge">
                        +{Number(product.deficit).toLocaleString()}
                      </span>
                    </td>
                    <td className="ls-col-center">
                      <div className="ls-health-group">
                        <div className="inv-health-bar">
                          <div
                            className={`inv-health-fill ${healthFillClass}`}
                            style={{ width: `${Math.max(4, product.healthPercent)}%` }}
                          />
                        </div>
                        <span className="ls-health-pct">
                          {product.healthPercent}%
                        </span>
                      </div>
                    </td>
                    <td className="ls-col-center">
                      <span className="ls-unit-text">{product.unit}</span>
                    </td>
                    <td className="ls-col-center">
                      <button
                        className="inv-reorder-btn"
                        type="button"
                        onClick={() => handleQuickStockIn(product)}
                        title={`${t('Record Stock In for')} ${product.productName}`}
                      >
                        <Plus size={13} strokeWidth={2.5} aria-hidden="true" />
                        {t('Stock In')}
                      </button>
                    </td>
                  </tr>
                )
              })}

              {pagedRecords.length === 0 && (
                <tr>
                  <td colSpan={10}>
                    <div className="inv-empty">
                      <div
                        className="inv-empty-icon"
                        style={lowStockError ? undefined : { background: '#ecfdf5', color: '#059669' }}
                      >
                        {lowStockError ? <TriangleAlert size={22} strokeWidth={2} aria-hidden="true" /> : loading ? '...' : '✓'}
                      </div>
                      <strong>
                        {loading
                          ? t('Checking low stock thresholds...')
                          : lowStockError
                          ? t('Unable to load low stock alerts')
                          : t('No low stock alerts match your filters!')}
                      </strong>
                      <p>
                        {lowStockError
                          ? lowStockError
                          : lowStockProducts.length === 0
                          ? t('All inventory items are currently well stocked above minimum thresholds.')
                          : t('Try adjusting your search query, severity, or category filter.')}
                      </p>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {lowStockError && (
                          <button className="inv-secondary-btn" type="button" onClick={refreshInventoryData}>
                            {t('Retry')}
                          </button>
                        )}
                        {lowStockProducts.length > 0 && (
                          <button className="inv-secondary-btn" type="button" onClick={handleResetFilters}>
                            {t('Reset Filters')}
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer & Pagination */}
        <div className="ls-pagination-footer">
          <span className="ls-pagination-summary">
            {t('Showing')}{' '}
            <strong>
              {filteredProducts.length ? (currentPage - 1) * pageSize + 1 : 0}–
              {Math.min(currentPage * pageSize, filteredProducts.length)}
            </strong>{' '}
            {t('of')} <strong>{filteredProducts.length}</strong> {t('items needing reorder')} (
            {lowStockProducts.length} {t('total alerts')})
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
