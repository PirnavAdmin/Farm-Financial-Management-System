import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Download,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  Layers,
  Percent,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Sprout,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react'
import '../reports.css'
import './crop profit.css'
import { getReportById } from '../reportsCatalog.js'
import { useLocalization } from '../../LocalizationContext.jsx'
import DatePickerInput from '../../components/DatePickerInput.jsx'
import { formatDateDDMMYYYY } from '../reportDateUtils.js'
import {
  applyMetricOverrides,
  EXPENSE_BUCKET_COLORS,
  formatINR,
  formatMetricINR,
  formatPercent,
  round2,
} from './cropProfitData.js'
import {
  calculateWhatIfScenario,
  DEFAULT_COST_SOURCE_FLAGS,
  exportCropProfitability,
  fetchCropProfitabilityFarmers,
  fetchCropTransactions,
  fetchCropWisePnl,
  getBenchmarkCropPnl,
  getCropProfitabilityErrorInfo,
} from './cropProfitService.js'

const PAGE_SIZE = 8

const COST_SOURCE_OPTIONS = [
  { key: 'includePurchases', label: 'Purchases' },
  { key: 'includeLabourAttendance', label: 'Labour Attendance' },
  { key: 'includeMachineryExpenses', label: 'Machinery Expenses' },
  { key: 'includeInventoryStockOut', label: 'Inventory Stock-Out' },
  { key: 'includeCropActivities', label: 'Crop Activities' },
]

const EMPTY_WHAT_IF = {
  crop: 'Cotton',
  areaAcres: '',
  quantityKg: '',
  cropSales: '',
  seeds: '',
  fertilizer: '',
  labour: '',
  diesel: '',
  machinery: '',
  transport: '',
}

function formatAxisTick(value) {
  const abs = Math.abs(Number(value) || 0)
  const sign = Number(value) < 0 ? '-' : ''
  if (abs === 0) return '0'
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`
  if (abs >= 1000) return `${sign}₹${Math.round(abs / 1000)}K`
  return `${sign}₹${abs}`
}

export default function CropProfit({ onBackToReports, onNavigateHome } = {}) {
  const { t } = useLocalization()
  const catalogMeta = getReportById('crop-wise-profit')
  const [rawRows, setRawRows] = useState([])
  const [dataSource, setDataSource] = useState({ source: 'loading', label: 'Loading live data...' })
  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState(null)
  const [benchmarkMode, setBenchmarkMode] = useState(false)

  // Filters
  const [query, setQuery] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [farmFilter, setFarmFilter] = useState('All')
  const [seasonFilter, setSeasonFilter] = useState('All')
  const [farmerFilter, setFarmerFilter] = useState('All')
  const [farmersList, setFarmersList] = useState([])
  const [costSources, setCostSources] = useState({ ...DEFAULT_COST_SOURCE_FLAGS })
  const [sortBy, setSortBy] = useState('netProfit')
  const [page, setPage] = useState(1)

  // Export state
  const [exportingFormat, setExportingFormat] = useState('')
  const [exportError, setExportError] = useState('')

  // Transaction Drill-Down Modal state
  const [drillDown, setDrillDown] = useState(null) // { cropName, type, category }
  const [drillLoading, setDrillLoading] = useState(false)
  const [drillError, setDrillError] = useState('')
  const [drillRows, setDrillRows] = useState([])

  // What-If Scenario Calculator Modal state
  const [showWhatIf, setShowWhatIf] = useState(false)
  const [whatIfForm, setWhatIfForm] = useState({ ...EMPTY_WHAT_IF })
  const [whatIfLoading, setWhatIfLoading] = useState(false)
  const [whatIfError, setWhatIfError] = useState('')
  const [whatIfResult, setWhatIfResult] = useState(null)

  // Selected crop & optional per-crop Area/Kg overrides for unit-economics simulation
  const [selectedCropId, setSelectedCropId] = useState('')
  const [overrides, setOverrides] = useState({})
  const [showAdjustBar, setShowAdjustBar] = useState(false)

  useEffect(() => {
    fetchCropProfitabilityFarmers()
      .then((list) => setFarmersList(list))
      .catch(() => {
        // Keep farmer dropdown graceful if /api/Farmers fails independently
      })
  }, [])

  const activeFilterParams = useMemo(
    () => ({
      fromDate: dateFrom,
      toDate: dateTo,
      farm: farmFilter,
      season: seasonFilter,
      farmerId: farmerFilter,
      ...costSources,
    }),
    [dateFrom, dateTo, farmFilter, seasonFilter, farmerFilter, costSources]
  )

  const loadData = useCallback(async () => {
    if (benchmarkMode) {
      const bm = getBenchmarkCropPnl()
      setRawRows(bm.rows)
      setApiError(null)
      setDataSource({ source: bm.source, label: bm.sourceLabel })
      setLoading(false)
      return
    }
    setLoading(true)
    setApiError(null)
    try {
      const result = await fetchCropWisePnl(activeFilterParams)
      setRawRows(result.rows)
      setDataSource({ source: result.source, label: result.sourceLabel })
    } catch (err) {
      const info = getCropProfitabilityErrorInfo(err)
      setApiError(info)
      setRawRows([])
      setDataSource({ source: 'error', label: 'API Error' })
    } finally {
      setLoading(false)
    }
  }, [benchmarkMode, activeFilterParams])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Apply overrides to rows
  const rows = useMemo(
    () => rawRows.map((row) => applyMetricOverrides(row, overrides[row.id])),
    [rawRows, overrides]
  )

  const farmOptions = useMemo(() => {
    const set = new Set()
    rows.forEach((r) => (r.farms || []).forEach((f) => set.add(f)))
    return ['All', ...[...set].sort()]
  }, [rows])

  const seasonOptions = useMemo(() => {
    const set = new Set()
    rows.forEach((r) => (r.seasons || []).forEach((s) => set.add(s)))
    return ['All', ...[...set].sort()]
  }, [rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = rows.filter((r) => {
      if (farmFilter !== 'All' && !(r.farms || []).some((f) => f.toLowerCase().includes(farmFilter.toLowerCase()))) {
        return false
      }
      if (seasonFilter !== 'All' && !(r.seasons || []).some((s) => s.toLowerCase().includes(seasonFilter.toLowerCase()))) {
        return false
      }
      if (!q) return true
      const hay = [r.crop, r.cropCode, r.cropType, ...(r.farms || []), ...(r.seasons || [])].join(' ').toLowerCase()
      return hay.includes(q)
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'roiPercent') return (b.roiPercent ?? -999999) - (a.roiPercent ?? -999999)
      if (sortBy === 'totalIncome') return b.totalIncome - a.totalIncome
      if (sortBy === 'totalExpenses') return b.totalExpenses - a.totalExpenses
      if (sortBy === 'areaAcres') return b.areaAcres - a.areaAcres
      return b.netProfit - a.netProfit
    })
  }, [rows, query, farmFilter, seasonFilter, sortBy])

  // Keep selectedCrop synced with filtered list
  const selectedCrop = useMemo(() => {
    if (filtered.length === 0) return null
    return filtered.find((r) => r.id === selectedCropId) || filtered[0]
  }, [filtered, selectedCropId])

  // Portfolio totals
  const portfolio = useMemo(() => {
    const totalIncome = round2(filtered.reduce((s, r) => s + r.totalIncome, 0))
    const totalExpenses = round2(filtered.reduce((s, r) => s + r.totalExpenses, 0))
    const netProfit = round2(totalIncome - totalExpenses)
    const totalArea = round2(filtered.reduce((s, r) => s + (r.areaAcres || 0), 0))
    const roiPercent = totalExpenses > 0 ? round2((netProfit / totalExpenses) * 100) : null
    const marginPercent = totalIncome > 0 ? round2((netProfit / totalIncome) * 100) : 0
    return { totalIncome, totalExpenses, netProfit, totalArea, roiPercent, marginPercent }
  }, [filtered])

  // Charts data
  const expenseChartData = useMemo(() => {
    if (!selectedCrop) return []
    return (selectedCrop.expenseBreakdown?.items || []).map((item) => ({
      name: item.category,
      amount: item.amount,
      fill: EXPENSE_BUCKET_COLORS[item.category] || EXPENSE_BUCKET_COLORS.Other,
    }))
  }, [selectedCrop])

  const cropComparisonData = useMemo(
    () =>
      filtered.slice(0, 8).map((r) => ({
        crop: r.crop,
        Income: r.totalIncome,
        Expenses: r.totalExpenses,
        'Net Profit': r.netProfit,
      })),
    [filtered]
  )

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const currentOverride = selectedCrop ? overrides[selectedCrop.id] || {} : {}

  const handleOverrideChange = (field, value) => {
    if (!selectedCrop) return
    setOverrides((prev) => ({
      ...prev,
      [selectedCrop.id]: {
        ...(prev[selectedCrop.id] || {}),
        [field]: value,
      },
    }))
  }

  const handleResetFilters = () => {
    setQuery('')
    setDateFrom('')
    setDateTo('')
    setFarmFilter('All')
    setSeasonFilter('All')
    setFarmerFilter('All')
    setCostSources({ ...DEFAULT_COST_SOURCE_FLAGS })
    setSortBy('netProfit')
    setPage(1)
  }

  const handleToggleCostSource = (key) => {
    setCostSources((prev) => ({ ...prev, [key]: !prev[key] }))
    setPage(1)
  }

  const handleExport = async (format) => {
    setExportingFormat(format)
    setExportError('')
    try {
      await exportCropProfitability(format, activeFilterParams)
    } catch (err) {
      const info = getCropProfitabilityErrorInfo(err)
      setExportError(info.message)
    } finally {
      setExportingFormat('')
    }
  }

  const loadTransactions = useCallback(
    async (target) => {
      if (!target) return
      setDrillLoading(true)
      setDrillError('')
      try {
        const list = await fetchCropTransactions(target.cropName, {
          type: target.type,
          category: target.category,
          ...activeFilterParams,
        })
        setDrillRows(list)
      } catch (err) {
        const info = getCropProfitabilityErrorInfo(err)
        setDrillError(info.message)
        setDrillRows([])
      } finally {
        setDrillLoading(false)
      }
    },
    [activeFilterParams]
  )

  const handleOpenDrillDown = (type, category) => {
    if (!selectedCrop?.crop) return
    const target = { cropName: selectedCrop.crop, type, category }
    setDrillDown(target)
    loadTransactions(target)
  }

  const handleOpenWhatIf = () => {
    setWhatIfForm({
      crop: selectedCrop?.crop || 'Cotton',
      areaAcres: selectedCrop?.areaAcres ? String(selectedCrop.areaAcres) : '',
      quantityKg: selectedCrop?.totalQuantityKg ? String(selectedCrop.totalQuantityKg) : '',
      cropSales: selectedCrop?.incomeBreakdown?.cropSales ? String(selectedCrop.incomeBreakdown.cropSales) : '',
      seeds: selectedCrop?.expenseBreakdown?.seeds ? String(selectedCrop.expenseBreakdown.seeds) : '',
      fertilizer: selectedCrop?.expenseBreakdown?.fertilizer ? String(selectedCrop.expenseBreakdown.fertilizer) : '',
      labour: selectedCrop?.expenseBreakdown?.labour ? String(selectedCrop.expenseBreakdown.labour) : '',
      diesel: selectedCrop?.expenseBreakdown?.diesel ? String(selectedCrop.expenseBreakdown.diesel) : '',
      machinery: selectedCrop?.expenseBreakdown?.machinery ? String(selectedCrop.expenseBreakdown.machinery) : '',
      transport: selectedCrop?.expenseBreakdown?.transport ? String(selectedCrop.expenseBreakdown.transport) : '',
    })
    setWhatIfError('')
    setWhatIfResult(null)
    setShowWhatIf(true)
  }

  const handleCalculateWhatIf = async (e) => {
    e.preventDefault()
    if (!String(whatIfForm.crop || '').trim()) {
      setWhatIfError(t('Crop name is required.'))
      return
    }
    const numericFields = ['areaAcres', 'quantityKg', 'cropSales', 'seeds', 'fertilizer', 'labour', 'diesel', 'machinery', 'transport']
    if (numericFields.some((k) => whatIfForm[k] !== '' && Number(whatIfForm[k]) < 0)) {
      setWhatIfError(t('All numeric inputs must be zero or positive.'))
      return
    }
    setWhatIfLoading(true)
    setWhatIfError('')
    try {
      const res = await calculateWhatIfScenario(whatIfForm)
      setWhatIfResult(res)
    } catch (err) {
      const info = getCropProfitabilityErrorInfo(err)
      setWhatIfError(info.message)
      setWhatIfResult(null)
    } finally {
      setWhatIfLoading(false)
    }
  }

  return (
    <div className="rpt-container cp-page">
      {/* 1. Breadcrumb */}
      <nav className="rpt-breadcrumb" aria-label={t('Breadcrumb')}>
        <button
          type="button"
          className="rpt-breadcrumb-link"
          onClick={onNavigateHome || onBackToReports}
        >
          {t('Home')}
        </button>
        <span className="rpt-breadcrumb-sep">/</span>
        <button
          type="button"
          className="rpt-breadcrumb-link"
          onClick={onBackToReports}
        >
          {t('Reports')}
        </button>
        <span className="rpt-breadcrumb-sep">/</span>
        <span className="rpt-breadcrumb-current" aria-current="page">
          {t(catalogMeta?.name || 'Crop-wise Profit')}
        </span>
      </nav>

      {/* 2. Header */}
      <div className="rpt-view-head">
        <div className="rpt-view-head-main">
          {onBackToReports && (
            <button type="button" className="rpt-btn-back" onClick={onBackToReports}>
              <ArrowLeft size={16} strokeWidth={2} />
              <span>{t('Back to Reports')}</span>
            </button>
          )}
          <div className="rpt-title-wrap">
            <div className="rpt-title-icon-badge agriculture">
              <Sprout size={22} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <div className="cp-title-meta-row">
                <h1 className="rpt-view-title">{t(catalogMeta?.name || 'Crop-wise Profit')}</h1>
                <span className={`cp-source-pill ${dataSource.source === 'benchmark' ? 'benchmark' : ''}`}>
                  {t(dataSource.label)}
                </span>
              </div>
              <p className="rpt-view-subtitle">
                {t(
                  catalogMeta?.description ||
                    'Compare revenue, input expenditures, and net return on investment (ROI) across every cultivated crop.'
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="rpt-head-actions cp-header-actions">
          <button
            type="button"
            className="rpt-btn-secondary"
            onClick={handleOpenWhatIf}
            title={t('Run What-If Profitability Scenario via Backend Calculator')}
          >
            <Calculator size={15} />
            <span>{t('What-If Calculator')}</span>
          </button>

          <button
            type="button"
            className={`rpt-btn-secondary ${benchmarkMode ? 'cp-btn-active-bench' : ''}`}
            onClick={() => setBenchmarkMode((v) => !v)}
            title={t('Toggle between live database records and the Cotton 10-acre benchmark dataset')}
          >
            <Layers size={15} />
            <span>{benchmarkMode ? t('Using Sample Benchmark') : t('Preview Cotton Benchmark')}</span>
          </button>

          <button
            type="button"
            className="rpt-btn-export"
            onClick={() => handleExport('excel')}
            disabled={loading || Boolean(apiError) || Boolean(exportingFormat)}
          >
            <FileSpreadsheet size={15} />
            <span>{exportingFormat === 'excel' ? t('Exporting…') : t('Export Excel')}</span>
          </button>

          <button
            type="button"
            className="rpt-btn-export"
            onClick={() => handleExport('pdf')}
            disabled={loading || Boolean(apiError) || Boolean(exportingFormat)}
          >
            <FileText size={15} />
            <span>{exportingFormat === 'pdf' ? t('Exporting…') : t('Export PDF')}</span>
          </button>

          <button
            type="button"
            className="rpt-btn-export"
            onClick={() => handleExport('csv')}
            disabled={loading || Boolean(apiError) || Boolean(exportingFormat)}
          >
            <Download size={15} />
            <span>{exportingFormat === 'csv' ? t('Exporting…') : t('Export CSV')}</span>
          </button>

          <button
            type="button"
            className="rpt-btn-print"
            onClick={() => window.print()}
            disabled={loading || Boolean(apiError) || filtered.length === 0}
          >
            <Printer size={15} />
            <span>{t('Print')}</span>
          </button>
        </div>
      </div>

      {(apiError || exportError) && !loading && (
        <div className="rpt-feedback-banner error" role="alert">
          <div className="cp-error-msg">
            <AlertTriangle size={16} />
            <span>{exportError || apiError?.message}</span>
          </div>
          <div className="cp-error-actions">
            {apiError && (
              <button type="button" className="rpt-btn-primary" onClick={loadData}>
                <RefreshCw size={14} />
                <span>{t('Retry')}</span>
              </button>
            )}
            {exportError && (
              <button type="button" className="rpt-btn-reset" onClick={() => setExportError('')}>
                {t('Dismiss')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. Executive Portfolio KPI Strip */}
      <div className="cp-kpi-grid">
        <article className="cp-kpi-card">
          <div className="cp-kpi-icon income">
            <IndianRupee size={20} />
          </div>
          <div className="cp-kpi-body">
            <small>{t('Total Crop Income')}</small>
            <strong style={{ color: '#059669' }}>{formatINR(portfolio.totalIncome)}</strong>
            <span>{t('Across')} {filtered.length} {filtered.length === 1 ? t('crop') : t('crops')}</span>
          </div>
        </article>

        <article className="cp-kpi-card">
          <div className="cp-kpi-icon expense">
            <TrendingDown size={20} />
          </div>
          <div className="cp-kpi-body">
            <small>{t('Total Crop Expenses')}</small>
            <strong style={{ color: '#b45309' }}>{formatINR(portfolio.totalExpenses)}</strong>
            <span>{t('Seeds, Inputs, Labour, Fuel & Transport')}</span>
          </div>
        </article>

        <article className="cp-kpi-card">
          <div className={`cp-kpi-icon ${portfolio.netProfit >= 0 ? 'profit' : 'loss'}`}>
            <TrendingUp size={20} />
          </div>
          <div className="cp-kpi-body">
            <small>{t('Net Profit')}</small>
            <strong style={{ color: portfolio.netProfit >= 0 ? '#15803d' : '#dc2626' }}>
              {formatINR(portfolio.netProfit)}
            </strong>
            <span>{t('Income − Expenses')} ({formatPercent(portfolio.marginPercent)} {t('margin')})</span>
          </div>
        </article>

        <article className="cp-kpi-card">
          <div className="cp-kpi-icon roi">
            <Percent size={20} />
          </div>
          <div className="cp-kpi-body">
            <small>{t('Portfolio ROI %')}</small>
            <strong style={{ color: '#4338ca' }}>{formatPercent(portfolio.roiPercent)}</strong>
            <span>{portfolio.totalArea > 0 ? `${portfolio.totalArea} ${t('Acres cultivated')}` : t('Net Profit ÷ Total Expense')}</span>
          </div>
        </article>
      </div>

      {/* 3. Filter Toolbar & Quick Crop Selector */}
      <section className="cp-filter-panel">
        <div className="cp-toolbar">
          <div className="cp-search">
            <Search size={15} />
            <input
              aria-label={t('Search crop P&L')}
              placeholder={t('Search crop, farm, or season...')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <div className="cp-filter-group">
            <span>{t('From')}</span>
            <DatePickerInput
              className="cp-date-picker"
              ariaLabel={t('From date')}
              placeholder="DD/MM/YYYY"
              value={dateFrom}
              onChange={(iso) => {
                setDateFrom(iso)
                setPage(1)
              }}
            />
            <span>{t('To')}</span>
            <DatePickerInput
              className="cp-date-picker"
              ariaLabel={t('To date')}
              placeholder="DD/MM/YYYY"
              value={dateTo}
              onChange={(iso) => {
                setDateTo(iso)
                setPage(1)
              }}
            />
          </div>

          <div className="cp-filter-group">
            <span>{t('Farm')}</span>
            <select
              aria-label={t('Filter by farm')}
              value={farmFilter}
              onChange={(e) => {
                setFarmFilter(e.target.value)
                setPage(1)
              }}
            >
              {farmOptions.map((f) => (
                <option key={f} value={f}>
                  {f === 'All' ? t('All Farms') : f}
                </option>
              ))}
            </select>
          </div>

          <div className="cp-filter-group">
            <span>{t('Season')}</span>
            <select
              aria-label={t('Filter by season')}
              value={seasonFilter}
              onChange={(e) => {
                setSeasonFilter(e.target.value)
                setPage(1)
              }}
            >
              {seasonOptions.map((s) => (
                <option key={s} value={s}>
                  {s === 'All' ? t('All Seasons') : s}
                </option>
              ))}
            </select>
          </div>

          <div className="cp-filter-group">
            <span>{t('Farmer')}</span>
            <select
              aria-label={t('Filter by farmer')}
              value={farmerFilter}
              onChange={(e) => {
                setFarmerFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="All">{t('All Farmers')}</option>
              {farmersList.map((f) => (
                <option key={f.id} value={String(f.id)}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="cp-filter-group">
            <span>{t('Sort')}</span>
            <select aria-label={t('Sort crops')} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="netProfit">{t('Highest Net Profit')}</option>
              <option value="roiPercent">{t('Highest ROI %')}</option>
              <option value="totalIncome">{t('Highest Income')}</option>
              <option value="totalExpenses">{t('Highest Expense')}</option>
              <option value="areaAcres">{t('Largest Area')}</option>
            </select>
          </div>

          <button type="button" className="rpt-btn-reset" onClick={handleResetFilters}>
            <RotateCcw size={15} strokeWidth={2} />
            <span>{t('Reset')}</span>
          </button>
        </div>

        {(dateFrom || dateTo || farmFilter !== 'All' || seasonFilter !== 'All' || farmerFilter !== 'All') && (
          <div className="rpt-applied-filters cp-applied-filters" aria-label={t('Applied Filters')}>
            <span className="rpt-applied-filter-title">{t('Applied Filters')}:</span>
            {dateFrom && (
              <span className="rpt-applied-filter-pill">
                <strong>{t('From')}:</strong> {formatDateDDMMYYYY(dateFrom)}
              </span>
            )}
            {dateTo && (
              <span className="rpt-applied-filter-pill">
                <strong>{t('To')}:</strong> {formatDateDDMMYYYY(dateTo)}
              </span>
            )}
            {farmFilter !== 'All' && (
              <span className="rpt-applied-filter-pill">
                <strong>{t('Farm')}:</strong> {farmFilter}
              </span>
            )}
            {seasonFilter !== 'All' && (
              <span className="rpt-applied-filter-pill">
                <strong>{t('Season')}:</strong> {seasonFilter}
              </span>
            )}
            {farmerFilter !== 'All' && (
              <span className="rpt-applied-filter-pill">
                <strong>{t('Farmer')}:</strong> {farmersList.find((f) => String(f.id) === String(farmerFilter))?.name || farmerFilter}
              </span>
            )}
          </div>
        )}

        <div className="cp-cost-sources-bar">
          <span className="cp-crop-pills-label">{t('Cost Sources:')}</span>
          {COST_SOURCE_OPTIONS.map((opt) => (
            <label key={opt.key} className={`cp-source-toggle ${costSources[opt.key] ? 'active' : ''}`}>
              <input
                type="checkbox"
                checked={Boolean(costSources[opt.key])}
                onChange={() => handleToggleCostSource(opt.key)}
              />
              <span>{t(opt.label)}</span>
            </label>
          ))}
        </div>

        {filtered.length > 0 && (
          <div className="cp-crop-pills">
            <span className="cp-crop-pills-label">{t('Select Crop:')}</span>
            {filtered.map((item) => {
              const isSelected = selectedCrop?.id === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`cp-crop-pill ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedCropId(item.id)}
                >
                  <span>{item.crop}</span>
                  <span className={`cp-crop-pill-profit ${item.netProfit < 0 ? 'loss' : ''}`}>
                    {formatINR(item.netProfit)}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* 4. Core Crop P&L Statement + Important Metrics + Breakdown Chart */}
      {loading ? (
        <div className="rpt-table-container">
          <div className="rpt-loading-state">
            <div className="rpt-spinner" aria-hidden="true" />
            <p>{t('Loading Crop-wise Profit records...')}</p>
          </div>
        </div>
      ) : apiError ? (
        <div className="rpt-table-container">
          <div className="rpt-error-state" role="alert">
            <AlertCircle size={32} className="rpt-error-icon" />
            <h3>{t('Unable to load Crop-wise Profit')}</h3>
            <p>{apiError.message}</p>
            <button type="button" className="rpt-btn-primary" onClick={loadData}>
              <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
              <span>{t('Retry')}</span>
            </button>
          </div>
        </div>
      ) : !selectedCrop ? (
        <div className="rpt-table-container">
          <div className="rpt-empty-state">
            <h3>{t('No Crop-wise Profit Records Found')}</h3>
            <p>{t('No crop profitability records matched your selected date, farm, season, or farmer filters.')}</p>
            <button type="button" className="rpt-btn-reset" onClick={handleResetFilters}>
              <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
              <span>{t('Reset Filters')}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="cp-main-grid">
          {/* Left: Official Crop-wise P&L Statement */}
          <article className="cp-card">
            <div className="cp-card-header">
              <div className="cp-statement-title">
                <h2>
                  <Sprout size={19} color="#245a36" />
                  {t('Crop:')} {selectedCrop.crop}
                </h2>
                <div className="cp-meta-chips">
                  <span className="cp-meta-chip area">
                    {t('Area:')} {selectedCrop.areaAcres > 0 ? `${selectedCrop.areaAcres} ${t('Acres')}` : t('Not set')}
                  </span>
                  <span className="cp-meta-chip">
                    {t('Yield / Sold:')}{' '}
                    {selectedCrop.totalQuantityKg > 0
                      ? `${selectedCrop.totalQuantityKg.toLocaleString('en-IN')} Kg`
                      : t('Not recorded')}
                  </span>
                  {selectedCrop.seasons?.length > 0 && (
                    <span className="cp-meta-chip">{selectedCrop.seasons.join(', ')}</span>
                  )}
                  {selectedCrop.farms?.length > 0 && (
                    <span className="cp-meta-chip">{selectedCrop.farms.join(', ')}</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                className="cp-btn-secondary"
                onClick={() => setShowAdjustBar((v) => !v)}
                title={t('Adjust Area (Acres) or Harvest Weight (Kg) to recalculate per-acre & per-kg metrics')}
              >
                <Calculator size={14} />
                <span>{showAdjustBar ? t('Hide Calculator') : t('Adjust Area / Kg')}</span>
              </button>
            </div>

            {showAdjustBar && (
              <div className="cp-override-bar">
                <label>
                  {t('Area (Acres)')}
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder={String(selectedCrop.areaAcres || 10)}
                    value={currentOverride.areaAcres ?? ''}
                    onChange={(e) => handleOverrideChange('areaAcres', e.target.value)}
                  />
                </label>
                <label>
                  {t('Quantity (Kg)')}
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder={String(selectedCrop.totalQuantityKg || 11800)}
                    value={currentOverride.totalQuantityKg ?? ''}
                    onChange={(e) => handleOverrideChange('totalQuantityKg', e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="cp-btn-secondary"
                  onClick={() =>
                    setOverrides((prev) => {
                      const next = { ...prev }
                      delete next[selectedCrop.id]
                      return next
                    })
                  }
                >
                  {t('Reset to Recorded')}
                </button>
              </div>
            )}

            <div className="cp-statement-body">
              {/* Income Section */}
              <div className="cp-ledger-section">
                <div className="cp-ledger-heading income">
                  <span>{t('Income')}</span>
                  <span>{t('Amount')}</span>
                </div>
                {(selectedCrop.incomeBreakdown?.items || []).length === 0 ? (
                  <button
                    type="button"
                    className="cp-ledger-row cp-ledger-row-clickable"
                    onClick={() => handleOpenDrillDown('Income', 'Crop Sales')}
                  >
                    <span className="cp-ledger-row-name">{t('Crop Sales')}</span>
                    <div className="cp-share-bar-wrap">
                      <div className="cp-share-track" />
                      <span className="cp-share-pct">0%</span>
                    </div>
                    <span className="cp-ledger-amount">₹0</span>
                  </button>
                ) : (
                  selectedCrop.incomeBreakdown.items.map((item) => {
                    const pct =
                      selectedCrop.totalIncome > 0
                        ? Math.round((item.amount / selectedCrop.totalIncome) * 100)
                        : 0
                    return (
                      <button
                        key={item.category}
                        type="button"
                        className="cp-ledger-row cp-ledger-row-clickable"
                        onClick={() => handleOpenDrillDown('Income', item.category)}
                        title={`${t('View')} ${t(item.category)} ${t('transactions')}`}
                      >
                        <span className="cp-ledger-row-name">
                          <span className="cp-dot" style={{ background: '#059669' }} />
                          {t(item.category)}
                        </span>
                        <div className="cp-share-bar-wrap">
                          <div className="cp-share-track">
                            <div
                              className="cp-share-fill"
                              style={{ width: `${pct}%`, background: '#10b981' }}
                            />
                          </div>
                          <span className="cp-share-pct">{pct}%</span>
                        </div>
                        <span className="cp-ledger-amount">{formatINR(item.amount)}</span>
                      </button>
                    )
                  })
                )}
                <div className="cp-ledger-total income">
                  <span>{t('Total Income')}</span>
                  <span>{formatINR(selectedCrop.totalIncome)}</span>
                </div>
              </div>

              {/* Expenses Section */}
              <div className="cp-ledger-section">
                <div className="cp-ledger-heading expense">
                  <span>{t('Expenses')}</span>
                  <span>{t('Amount')}</span>
                </div>
                {(selectedCrop.expenseBreakdown?.items || []).map((item) => {
                  const pct =
                    selectedCrop.totalExpenses > 0
                      ? ((item.amount / selectedCrop.totalExpenses) * 100).toFixed(1)
                      : '0.0'
                  const color = EXPENSE_BUCKET_COLORS[item.category] || EXPENSE_BUCKET_COLORS.Other
                  return (
                    <button
                      key={item.category}
                      type="button"
                      className="cp-ledger-row cp-ledger-row-clickable"
                      onClick={() => handleOpenDrillDown('Expense', item.category)}
                      title={`${t('View')} ${t(item.category)} ${t('transactions')}`}
                    >
                      <span className="cp-ledger-row-name">
                        <span className="cp-dot" style={{ background: color }} />
                        {t(item.category)}
                      </span>
                      <div className="cp-share-bar-wrap">
                        <div className="cp-share-track">
                          <div
                            className="cp-share-fill"
                            style={{ width: `${Math.min(Number(pct), 100)}%`, background: color }}
                          />
                        </div>
                        <span className="cp-share-pct">{pct}%</span>
                      </div>
                      <span className="cp-ledger-amount">{formatINR(item.amount)}</span>
                    </button>
                  )
                })}
                <div className="cp-ledger-total expense">
                  <span>{t('Total Expense')}</span>
                  <span>{formatINR(selectedCrop.totalExpenses)}</span>
                </div>
              </div>

              {/* Net Profit Formula Banner */}
              <div className={`cp-net-profit-banner ${selectedCrop.netProfit < 0 ? 'loss' : ''}`}>
                <div className="cp-formula-text">
                  <span className="cp-formula-label">
                    {t('Formula: Net Profit = Total Income − Total Expenses')}
                  </span>
                  <span className="cp-formula-eq">
                    {formatINR(selectedCrop.totalIncome)} − {formatINR(selectedCrop.totalExpenses)}
                  </span>
                </div>
                <div className="cp-net-profit-val">{formatINR(selectedCrop.netProfit)}</div>
              </div>
            </div>
          </article>

          {/* Right: 6 Important Metrics + Expense Breakdown Chart */}
          <div className="cp-right-stack">
            <article className="cp-card">
              <div className="cp-card-header">
                <div className="cp-statement-title">
                  <h2>{t('Important Metrics')} — {selectedCrop.crop}</h2>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    {t('Unit economics per Acre, per Kg, and Return on Investment')}
                  </span>
                </div>
              </div>

              <div className="cp-metrics-grid">
                <div className="cp-metric-tile">
                  <small>{t('Cost / Acre')}</small>
                  <strong>{formatMetricINR(selectedCrop.costPerAcre)}</strong>
                  <span>
                    {selectedCrop.areaAcres > 0
                      ? `${t('Expense')} ÷ ${selectedCrop.areaAcres} Ac`
                      : t('Set area to compute')}
                  </span>
                </div>

                <div className="cp-metric-tile">
                  <small>{t('Income / Acre')}</small>
                  <strong>{formatMetricINR(selectedCrop.incomePerAcre)}</strong>
                  <span>
                    {selectedCrop.areaAcres > 0
                      ? `${t('Income')} ÷ ${selectedCrop.areaAcres} Ac`
                      : t('Set area to compute')}
                  </span>
                </div>

                <div className="cp-metric-tile highlight">
                  <small>{t('Profit / Acre')}</small>
                  <strong>{formatMetricINR(selectedCrop.profitPerAcre)}</strong>
                  <span>
                    {selectedCrop.areaAcres > 0
                      ? `${t('Net Profit')} ÷ ${selectedCrop.areaAcres} Ac`
                      : t('Set area to compute')}
                  </span>
                </div>

                <div className="cp-metric-tile">
                  <small>{t('Cost / Kg')}</small>
                  <strong>{formatMetricINR(selectedCrop.costPerKg)}</strong>
                  <span>
                    {selectedCrop.totalQuantityKg > 0
                      ? `${t('Expense')} ÷ ${selectedCrop.totalQuantityKg.toLocaleString('en-IN')} Kg`
                      : t('Record yield/sales Kg')}
                  </span>
                </div>

                <div className="cp-metric-tile">
                  <small>{t('Selling Price / Kg')}</small>
                  <strong>{formatMetricINR(selectedCrop.sellingPricePerKg)}</strong>
                  <span>
                    {selectedCrop.totalQuantityKg > 0
                      ? `${t('Sales')} ÷ ${selectedCrop.totalQuantityKg.toLocaleString('en-IN')} Kg`
                      : t('Record sales Kg')}
                  </span>
                </div>

                <div className="cp-metric-tile roi">
                  <small>{t('ROI %')}</small>
                  <strong>{formatPercent(selectedCrop.roiPercent, 1)}</strong>
                  <span>{t('Net Profit ÷ Total Expense')}</span>
                </div>
              </div>
            </article>

            <article className="cp-card">
              <div className="cp-card-header">
                <div className="cp-statement-title">
                  <h2>{t('Expense Breakdown')} — {selectedCrop.crop}</h2>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    {t('Cost distribution across Seeds, Fertilizer, Pesticides, Labour, Diesel, Machinery & Transport')}
                  </span>
                </div>
              </div>
              <div className="cp-chart-box">
                <ResponsiveContainer width="100%" height={235}>
                  <BarChart
                    data={expenseChartData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                    <YAxis tickFormatter={formatAxisTick} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val) => [formatINR(val), 'Expense']}
                      contentStyle={{
                        borderRadius: '8px',
                        borderColor: '#e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={40}>
                      {expenseChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>
          </div>
        </div>
      )}

      {/* 5. Multi-Crop Comparison Chart */}
      {filtered.length > 1 && (
        <article className="cp-card">
          <div className="cp-card-header">
            <div className="cp-statement-title">
              <h2>{t('Crop-wise Income vs Expenses vs Net Profit')}</h2>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                {t('Side-by-side profitability comparison across cultivated crops')}
              </span>
            </div>
          </div>
          <div className="cp-chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={cropComparisonData} margin={{ top: 10, right: 20, left: 4, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="crop" tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                <YAxis tickFormatter={formatAxisTick} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val, name) => [formatINR(val), name]}
                  contentStyle={{ borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Income" fill="#16a34a" radius={[5, 5, 0, 0]} maxBarSize={32} />
                <Bar dataKey="Expenses" fill="#d97706" radius={[5, 5, 0, 0]} maxBarSize={32} />
                <Bar dataKey="Net Profit" fill="#2563eb" radius={[5, 5, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      )}

      {/* 6. Full Crop-wise P&L Comparison Table */}
      <article className="cp-card">
        <div className="cp-card-header">
          <div className="cp-statement-title">
            <h2>{t('All Crops Profit & Loss Matrix')}</h2>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              {t('Click any crop row to open its full itemized P&L statement above')}
            </span>
          </div>
        </div>

        <div className="cp-table-wrap">
          <table className="cp-table">
            <thead>
              <tr>
                <th>{t('Crop')}</th>
                <th className="num">{t('Area')}</th>
                <th className="num">{t('Total Income')}</th>
                <th className="num">{t('Total Expense')}</th>
                <th className="num">{t('Net Profit')}</th>
                <th className="num">{t('Cost / Acre')}</th>
                <th className="num">{t('Income / Acre')}</th>
                <th className="num">{t('Profit / Acre')}</th>
                <th className="num">{t('Cost / Kg')}</th>
                <th className="num">{t('Selling / Kg')}</th>
                <th className="num">{t('ROI %')}</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: '28px' }}>
                    {t('No crop P&L records match the active filters.')}
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const isSelected = selectedCrop?.id === row.id
                  return (
                    <tr
                      key={row.id}
                      className={isSelected ? 'selected' : ''}
                      onClick={() => setSelectedCropId(row.id)}
                    >
                      <td>
                        <div className="cp-crop-cell">
                          <strong>{row.crop}</strong>
                          <small>
                            {row.seasons?.length
                              ? row.seasons[0]
                              : row.farms?.length
                                ? row.farms[0]
                                : row.cropType || 'Crop Ledger'}
                          </small>
                        </div>
                      </td>
                      <td className="num">{row.areaAcres > 0 ? `${row.areaAcres} Ac` : '—'}</td>
                      <td className="num" style={{ color: '#059669', fontWeight: 650 }}>
                        {formatINR(row.totalIncome)}
                      </td>
                      <td className="num" style={{ color: '#b45309', fontWeight: 650 }}>
                        {formatINR(row.totalExpenses)}
                      </td>
                      <td className="num">
                        <span className={`cp-profit-badge ${row.netProfit >= 0 ? 'pos' : 'neg'}`}>
                          {formatINR(row.netProfit)}
                        </span>
                      </td>
                      <td className="num">{formatMetricINR(row.costPerAcre)}</td>
                      <td className="num">{formatMetricINR(row.incomePerAcre)}</td>
                      <td className="num" style={{ fontWeight: 650 }}>
                        {formatMetricINR(row.profitPerAcre)}
                      </td>
                      <td className="num">{formatMetricINR(row.costPerKg)}</td>
                      <td className="num">{formatMetricINR(row.sellingPricePerKg)}</td>
                      <td className="num" style={{ color: '#4338ca', fontWeight: 700 }}>
                        {formatPercent(row.roiPercent, 1)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="cp-table-footer">
          <span>
            {t('Showing')}{' '}
            <strong>
              {filtered.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–
              {Math.min(currentPage * PAGE_SIZE, filtered.length)}
            </strong>{' '}
            {t('of')} <strong>{filtered.length}</strong> {t('crops')}
          </span>
          <div className="cp-pagination">
            <button
              type="button"
              aria-label={t('Previous page')}
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ‹
            </button>
            {Array.from({ length: pageCount }, (_, i) => (
              <button
                key={i}
                type="button"
                className={currentPage === i + 1 ? 'current' : ''}
                onClick={() => setPage(i + 1)}
              >
                {i + 1}
              </button>
            ))}
            <button
              type="button"
              aria-label={t('Next page')}
              disabled={currentPage === pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            >
              ›
            </button>
          </div>
        </div>
      </article>

      <div className="cp-disclaimer">
        {t('Formula:')} <strong>{t('Net Profit = Total Income − Total Expenses')}</strong> •{' '}
        <strong>{t('ROI % = (Net Profit ÷ Total Expenses) × 100')}</strong> • {t('Data source:')} {t(dataSource.label)}.
      </div>

      {/* Transaction Drill-Down Modal */}
      {drillDown && (
        <div className="cp-modal-overlay" role="dialog" aria-modal="true" aria-label={t('Crop Transactions')}>
          <div className="cp-modal-card cp-modal-wide">
            <div className="cp-modal-header">
              <div>
                <h3>{drillDown.cropName} — {t(drillDown.category)}</h3>
                <p>{t(drillDown.type)} {t('transactions returned by backend API')}</p>
              </div>
              <button type="button" className="cp-modal-close" onClick={() => setDrillDown(null)} aria-label={t('Close')}>
                <X size={18} />
              </button>
            </div>
            <div className="cp-modal-body">
              {drillLoading ? (
                <div className="cp-empty-box">{t('Loading transactions…')}</div>
              ) : drillError ? (
                <div className="cp-error-banner" role="alert">
                  <div className="cp-error-msg">
                    <AlertTriangle size={16} />
                    <span>{drillError}</span>
                  </div>
                  <button type="button" className="cp-btn-secondary" onClick={() => loadTransactions(drillDown)}>
                    <RefreshCw size={13} />
                    <span>{t('Retry')}</span>
                  </button>
                </div>
              ) : drillRows.length === 0 ? (
                <div className="cp-empty-box">
                  <h3>{t('No transactions found')}</h3>
                  <p>{t('No matching records found for')} {t(drillDown.category)} — {drillDown.cropName}.</p>
                </div>
              ) : (
                <div className="cp-table-wrap">
                  <table className="cp-table cp-modal-table">
                    <thead>
                      <tr>
                        <th>{t('Date')}</th>
                        <th>{t('Reference Number')}</th>
                        <th>{t('Source')}</th>
                        <th>{t('Party')}</th>
                        <th>{t('Farm')}</th>
                        <th className="num">{t('Amount')}</th>
                        <th>{t('Status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {drillRows.map((tx) => (
                        <tr key={tx.id}>
                          <td>{formatDateDDMMYYYY(tx.date)}</td>
                          <td><strong>{tx.referenceNumber}</strong></td>
                          <td>{tx.source}</td>
                          <td>{tx.party}</td>
                          <td>{tx.farm}</td>
                          <td className="num"><strong>{formatINR(tx.amount)}</strong></td>
                          <td><span className="cp-status-pill">{t(tx.status)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* What-If Scenario Calculator Modal */}
      {showWhatIf && (
        <div className="cp-modal-overlay" role="dialog" aria-modal="true" aria-label={t('What-If Scenario Calculator')}>
          <div className="cp-modal-card">
            <div className="cp-modal-header">
              <div>
                <h3>{t('What-If Scenario Calculator')}</h3>
                <p>{t('Server-calculated crop P&L and unit economics via /api/crop-profitability/calculate')}</p>
              </div>
              <button type="button" className="cp-modal-close" onClick={() => setShowWhatIf(false)} aria-label={t('Close')}>
                <X size={18} />
              </button>
            </div>
            <form className="cp-modal-body" onSubmit={handleCalculateWhatIf}>
              {whatIfError && (
                <div className="cp-error-banner" role="alert">
                  <div className="cp-error-msg">
                    <AlertTriangle size={16} />
                    <span>{whatIfError}</span>
                  </div>
                </div>
              )}
              <div className="cp-whatif-grid">
                <label>
                  {t('Crop Name')} *
                  <input
                    type="text"
                    value={whatIfForm.crop}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, crop: e.target.value }))}
                    required
                  />
                </label>
                <label>
                  {t('Area (Acres)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.areaAcres}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, areaAcres: e.target.value }))}
                  />
                </label>
                <label>
                  {t('Quantity (Kg)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.quantityKg}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, quantityKg: e.target.value }))}
                  />
                </label>
                <label>
                  {t('Crop Sales (₹)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.cropSales}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, cropSales: e.target.value }))}
                  />
                </label>
                <label>
                  {t('Seeds (₹)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.seeds}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, seeds: e.target.value }))}
                  />
                </label>
                <label>
                  {t('Fertilizer (₹)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.fertilizer}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, fertilizer: e.target.value }))}
                  />
                </label>
                <label>
                  {t('Labour (₹)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.labour}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, labour: e.target.value }))}
                  />
                </label>
                <label>
                  {t('Diesel (₹)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.diesel}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, diesel: e.target.value }))}
                  />
                </label>
                <label>
                  {t('Machinery (₹)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.machinery}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, machinery: e.target.value }))}
                  />
                </label>
                <label>
                  {t('Transport (₹)')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={whatIfForm.transport}
                    onChange={(e) => setWhatIfForm((p) => ({ ...p, transport: e.target.value }))}
                  />
                </label>
              </div>

              {whatIfResult && (
                <div className="cp-whatif-results">
                  <div className="cp-metric-tile highlight">
                    <small>{t('Net Profit')}</small>
                    <strong>{formatINR(whatIfResult.netProfit ?? 0)}</strong>
                  </div>
                  <div className="cp-metric-tile">
                    <small>{t('Cost per Acre')}</small>
                    <strong>{formatMetricINR(whatIfResult.metrics?.costPerAcre ?? 0)}</strong>
                  </div>
                  <div className="cp-metric-tile">
                    <small>{t('Cost per Kg')}</small>
                    <strong>{formatMetricINR(whatIfResult.metrics?.costPerKg ?? 0)}</strong>
                  </div>
                  <div className="cp-metric-tile roi">
                    <small>{t('ROI %')}</small>
                    <strong>{formatPercent(whatIfResult.metrics?.roiPercent ?? 0)}</strong>
                  </div>
                </div>
              )}

              <div className="cp-modal-footer">
                <button
                  type="button"
                  className="cp-btn-secondary"
                  onClick={() => {
                    setWhatIfForm({ ...EMPTY_WHAT_IF })
                    setWhatIfResult(null)
                    setWhatIfError('')
                  }}
                >
                  {t('Reset')}
                </button>
                <button type="submit" className="cp-btn-primary" disabled={whatIfLoading}>
                  <Calculator size={14} />
                  <span>{whatIfLoading ? t('Calculating…') : t('Calculate')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
