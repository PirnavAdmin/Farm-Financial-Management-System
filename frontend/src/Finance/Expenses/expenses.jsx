import TableActionMenu from '../../TableActionMenu'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useLocalization } from '../../LocalizationContext.jsx'
import FinancePageHeader, { DownloadSvgIcon, PlusSvgIcon } from '../FinancePageHeader'
import {
  buildExpensePayload,
  computeSummaryCards,
  createExpense,
  createExpenseCategory,
  deleteExpense,
  deleteExpenseCategory,
  downloadExpenseAttachment,
  exportExpenseReportCsv,
  formatCurrency,
  formatDate,
  getExpenseById,
  getExpenseReport,
  getExpenseSummary,
  getNextExpenseNo,
  isoToDisplayDate,
  listExpenseBankAccounts,
  listExpenseCashAccounts,
  listExpenseCategories,
  listExpenseCrops,
  listExpenseFarmers,
  listExpenseFarms,
  listExpenseSuppliers,
  listExpenses,
  localDate,
  normalizeExpense,
  parseDecimal,
  PAYMENT_MODES,
  recordExpensePayment,
  SEASONS,
  updateExpense,
  updateExpenseCategory,
  uploadExpenseAttachment,
} from './expenseService.js'
import './expenses.css'

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_OPTIONS = [
  { value: 'All', label: 'All Statuses' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Partially Paid', label: 'Partially Paid' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Overdue', label: 'Overdue' },
  { value: 'Cancelled', label: 'Cancelled' },
]
const PAGE_SIZE = 10

const REPORT_TYPES = [
  { key: 'expense-summary', label: 'Expense Summary', icon: '📊' },
  { key: 'by-category', label: 'By Category', icon: '🏷️' },
  { key: 'by-supplier', label: 'By Supplier', icon: '🏪' },
  { key: 'by-farm', label: 'By Farm', icon: '🌾' },
  { key: 'by-crop', label: 'By Crop', icon: '🌱' },
  { key: 'by-payment-mode', label: 'By Payment Mode', icon: '💳' },
  { key: 'monthly-trend', label: 'Monthly Trend', icon: '📈' },
  { key: 'seasonal-analysis', label: 'Seasonal Analysis', icon: '🌤️' },
  { key: 'pending-payables', label: 'Pending Payables', icon: '⏳' },
  { key: 'overdue-report', label: 'Overdue Report', icon: '🔴' },
  { key: 'payment-history', label: 'Payment History', icon: '📋' },
  { key: 'top-expenses', label: 'Top Expenses', icon: '🔝' },
  { key: 'budget-vs-actual', label: 'Budget vs Actual', icon: '📉' },
  { key: 'annual-summary', label: 'Annual Summary', icon: '📅' },
]

// ─── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }) {
  const { t } = useLocalization()
  const cls = {
    Paid: 'exp-status-paid',
    'Partially Paid': 'exp-status-partial',
    Pending: 'exp-status-pending',
    Overdue: 'exp-status-overdue',
    Cancelled: 'exp-status-cancelled',
  }[status] || 'exp-status-pending'
  return <span className={`exp-status ${cls}`}>{t(status || 'Pending')}</span>
}

// ─── Summary Cards ────────────────────────────────────────────────────────────

function SummaryCards({ summary, loading }) {
  const { t } = useLocalization()
  const cards = [
    { label: 'Total Expenses', value: formatCurrency(summary.totalExpenses), icon: '₹', hint: 'All recorded expenses', color: 'primary' },
    { label: 'Paid Expenses', value: formatCurrency(summary.paidExpenses), icon: '✓', hint: 'Fully settled', color: 'success' },
    { label: 'Pending Payables', value: formatCurrency(summary.pendingPayables), icon: '⏳', hint: 'Outstanding balance', color: 'warning' },
    { label: 'This Month', value: formatCurrency(summary.thisMonth), icon: '📅', hint: 'Current month expenses', color: 'info' },
  ]
  return (
    <div className="exp-summary">
      {cards.map((card) => (
        <article key={card.label} className={`exp-summary-card exp-card-${card.color}`}>
          <span className="exp-card-icon">{card.icon}</span>
          <div className="exp-card-body">
            <small>{t(card.label).toUpperCase()}</small>
            <strong className={loading ? 'exp-skeleton' : ''}>{loading ? '—' : card.value}</strong>
            <span className="exp-card-hint">{t(card.hint)}</span>
          </div>
        </article>
      ))}
    </div>
  )
}

// ─── Date Range Presets & Interactive Calendar Popup ─────────────────────────

const EXPENSE_DATE_PRESETS = [
  { value: 'all_time', label: 'All Time' },
  { value: 'last_1_month', label: 'Last 1 Month' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'this_month', label: 'This Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'last_year', label: 'Last Year' },
  { value: 'custom', label: 'Custom Range' },
]

const CAL_WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const CAL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function formatYMD(year, monthIndex, day) {
  const mm = String(monthIndex + 1).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

function computePresetRange(presetKey) {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  const todayStr = formatYMD(y, m, d)

  const shiftMonths = (monthsAgo) => {
    const dt = new Date(y, m - monthsAgo, d)
    return formatYMD(dt.getFullYear(), dt.getMonth(), dt.getDate())
  }

  switch (presetKey) {
    case 'last_1_month':
      return { from: shiftMonths(1), to: todayStr }
    case 'last_3_months':
      return { from: shiftMonths(3), to: todayStr }
    case 'last_6_months':
      return { from: shiftMonths(6), to: todayStr }
    case 'this_month':
      return { from: formatYMD(y, m, 1), to: todayStr }
    case 'this_year':
      return { from: formatYMD(y, 0, 1), to: todayStr }
    case 'last_year':
      return { from: formatYMD(y - 1, 0, 1), to: formatYMD(y - 1, 11, 31) }
    case 'all_time':
    default:
      return { from: '', to: '' }
  }
}

function ExpenseDateRangeFilter({
  preset,
  dateFrom,
  dateTo,
  onPresetChange,
  onApplyCustomRange,
}) {
  const { t } = useLocalization()
  const [menuOpen, setMenuOpen] = useState(false)
  const [calOpen, setCalOpen] = useState(false)
  const [draftFrom, setDraftFrom] = useState(dateFrom || '')
  const [draftTo, setDraftTo] = useState(dateTo || '')
  const [hoverDate, setHoverDate] = useState('')
  const [calError, setCalError] = useState('')
  const containerRef = useRef(null)

  const [todayIso] = useState(() => localDate())
  const [viewYear, setViewYear] = useState(() => {
    const base = dateFrom ? new Date(`${dateFrom}T00:00:00`) : new Date(`${todayIso}T00:00:00`)
    return base.getFullYear()
  })
  const [viewMonth, setViewMonth] = useState(() => {
    const base = dateFrom ? new Date(`${dateFrom}T00:00:00`) : new Date(`${todayIso}T00:00:00`)
    return base.getMonth()
  })

  useEffect(() => {
    if (!menuOpen && !calOpen) return undefined
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setMenuOpen(false)
        setCalOpen(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        setCalOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [menuOpen, calOpen])

  const openCustomCalendar = () => {
    setDraftFrom(dateFrom || '')
    setDraftTo(dateTo || '')
    setHoverDate('')
    setCalError('')
    const base = dateFrom ? new Date(`${dateFrom}T00:00:00`) : new Date(`${todayIso}T00:00:00`)
    setViewYear(base.getFullYear())
    setViewMonth(base.getMonth())
    setMenuOpen(false)
    setCalOpen(true)
  }

  const handleSelectPreset = (opt) => {
    if (opt.value === 'custom') {
      openCustomCalendar()
      return
    }
    setMenuOpen(false)
    setCalOpen(false)
    onPresetChange(opt.value)
  }

  const handleDayClick = (iso) => {
    setCalError('')
    if (!draftFrom || (draftFrom && draftTo)) {
      setDraftFrom(iso)
      setDraftTo('')
      return
    }
    if (iso < draftFrom) {
      setCalError('End date cannot be earlier than start date.')
      return
    }
    setDraftTo(iso)
  }

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const handleApply = () => {
    if (!draftFrom) {
      setCalError('Select a start date.')
      return
    }
    const finalTo = draftTo || draftFrom
    if (finalTo < draftFrom) {
      setCalError('End date cannot be earlier than start date.')
      return
    }
    setCalOpen(false)
    onApplyCustomRange(draftFrom, finalTo)
  }

  const handleCancel = () => {
    setCalOpen(false)
    setCalError('')
  }

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
  const calendarCells = []
  for (let i = 0; i < firstWeekday; i += 1) calendarCells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) {
    calendarCells.push({ day, iso: formatYMD(viewYear, viewMonth, day) })
  }

  const rangePreviewEnd = draftFrom && !draftTo && hoverDate && hoverDate >= draftFrom ? hoverDate : draftTo
  const selectedPresetObj = EXPENSE_DATE_PRESETS.find((p) => p.value === preset) || EXPENSE_DATE_PRESETS[0]
  const displayLabel = preset === 'custom' && dateFrom
    ? `${isoToDisplayDate(dateFrom)} – ${isoToDisplayDate(dateTo || dateFrom)}`
    : t(selectedPresetObj.label)

  const currentYear = Number(todayIso.slice(0, 4))
  const yearOptions = Array.from({ length: 16 }, (_, idx) => currentYear - 10 + idx)

  return (
    <div className="exp-date-dropdown-wrap" ref={containerRef}>
      <button
        type="button"
        className={`exp-date-trigger ${preset !== 'all_time' ? 'exp-date-trigger-active' : ''}`}
        onClick={() => {
          setCalOpen(false)
          setMenuOpen((o) => !o)
        }}
        aria-haspopup="listbox"
        aria-expanded={menuOpen || calOpen}
        aria-label="Filter by date range"
        title={dateFrom && dateTo ? `${isoToDisplayDate(dateFrom)} – ${isoToDisplayDate(dateTo)}` : displayLabel}
      >
        <svg className="exp-date-trigger-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        <span className="exp-date-trigger-text">{displayLabel}</span>
        <svg className="exp-date-trigger-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {menuOpen && (
        <div className="exp-date-menu" role="listbox" aria-label={t('Date range presets')}>
          {EXPENSE_DATE_PRESETS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={preset === opt.value}
              className={`exp-date-menu-item ${preset === opt.value ? 'active' : ''}`}
              onClick={() => handleSelectPreset(opt)}
            >
              <span>{t(opt.label)}</span>
              {opt.value === 'custom' && <span className="exp-date-menu-hint">{t('Calendar')}</span>}
            </button>
          ))}
        </div>
      )}

      {calOpen && (
        <div className="exp-date-popover" role="dialog" aria-label={t('Select custom date range')}>
          <div className="exp-cal-header">
            <button type="button" className="exp-cal-nav-btn" onClick={handlePrevMonth} aria-label={t('Previous month')}>
              ‹
            </button>
            <div className="exp-cal-month-year">
              <select
                className="exp-cal-select"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                aria-label={t('Month')}
              >
                {CAL_MONTHS.map((mName, idx) => (
                  <option key={mName} value={idx}>{t(mName)}</option>
                ))}
              </select>
              <select
                className="exp-cal-select"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                aria-label={t('Year')}
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
            </div>
            <button type="button" className="exp-cal-nav-btn" onClick={handleNextMonth} aria-label={t('Next month')}>
              ›
            </button>
          </div>

          <div className="exp-cal-selected-bar">
            <div className={`exp-cal-pill ${draftFrom ? 'filled' : ''}`}>
              <small>{t('Start Date')}</small>
              <strong>{draftFrom ? isoToDisplayDate(draftFrom) : 'DD/MM/YYYY'}</strong>
            </div>
            <span className="exp-cal-arrow" aria-hidden="true">→</span>
            <div className={`exp-cal-pill ${draftTo ? 'filled' : ''}`}>
              <small>{t('End Date')}</small>
              <strong>{draftTo ? isoToDisplayDate(draftTo) : 'DD/MM/YYYY'}</strong>
            </div>
          </div>

          <div className="exp-cal-weekdays">
            {CAL_WEEKDAYS.map((wd) => (
              <span key={wd} className="exp-cal-weekday">{t(wd)}</span>
            ))}
          </div>

          <div className="exp-cal-grid" onMouseLeave={() => setHoverDate('')}>
            {calendarCells.map((cell, idx) => {
              if (!cell) return <span key={`empty-${idx}`} className="exp-cal-empty" />
              const isStart = draftFrom === cell.iso
              const isEnd = draftTo === cell.iso
              const inRange = Boolean(draftFrom && rangePreviewEnd && cell.iso > draftFrom && cell.iso < rangePreviewEnd)
              const isBeforeStart = Boolean(draftFrom && !draftTo && cell.iso < draftFrom)
              const isToday = cell.iso === todayIso
              const cls = [
                'exp-cal-day',
                isToday ? 'today' : '',
                inRange ? 'in-range' : '',
                isStart ? 'range-start' : '',
                isEnd ? 'range-end' : '',
                isBeforeStart ? 'disabled-hint' : '',
              ].filter(Boolean).join(' ')
              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={cls}
                  onClick={() => handleDayClick(cell.iso)}
                  onMouseEnter={() => setHoverDate(cell.iso)}
                  aria-label={isoToDisplayDate(cell.iso)}
                  aria-pressed={isStart || isEnd}
                >
                  {cell.day}
                </button>
              )
            })}
          </div>

          {calError && <p className="exp-cal-error">{calError}</p>}

          <div className="exp-cal-footer">
            <button type="button" className="exp-btn exp-btn-outline exp-cal-btn" onClick={handleCancel}>
              {t('Cancel')}
            </button>
            <button type="button" className="exp-btn exp-btn-primary exp-cal-btn" onClick={handleApply}>
              {t('Apply')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Date field with native picker ───────────────────────────────────────────

function DateField({ name, value, onChange, placeholder = 'YYYY-MM-DD', required }) {
  return (
    <div className="exp-date-wrap">
      <input
        type="date"
        name={name}
        value={value || ''}
        onChange={(e) => onChange && onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="exp-input"
      />
    </div>
  )
}

// ─── Calc Banner ──────────────────────────────────────────────────────────────

function CalcBanner({ qty, rate, gross, discount, taxPct, taxAmt, otherCharges, finalAmount, calcMode }) {
  const { t } = useLocalization()
  if (calcMode === 'direct') {
    return (
      <div className="exp-calc-banner">
        <span>{t('Direct Entry Mode')}</span>
        <span className="exp-calc-final">{t('Final Amount')}: <strong>{formatCurrency(finalAmount)}</strong></span>
      </div>
    )
  }
  return (
    <div className="exp-calc-banner">
      <span>{qty || 0} × ₹{rate || 0} = ₹{gross.toFixed(2)}</span>
      <span>− {t('Discount')} ₹{discount.toFixed(2)}</span>
      <span>+ {t('Tax')}({taxPct}%) ₹{taxAmt.toFixed(2)}</span>
      <span>+ {t('Charges')} ₹{otherCharges.toFixed(2)}</span>
      <span className="exp-calc-final">= <strong>{formatCurrency(finalAmount)}</strong></span>
    </div>
  )
}

// ─── Add / Edit Form ──────────────────────────────────────────────────────────

function ExpenseForm({ initialValues, categories, suppliers, farmers, farms, crops, accounts = [], onClose, onSave, onManageCategories, busy }) {
  const { t } = useLocalization()
  const isEdit = Boolean(initialValues?.id)
  const [values, setValues] = useState({
    expenseDate: localDate(),
    expenseNo: '',
    expenseCategory: '',
    expenseSubcategory: '',
    categoryId: null,
    description: '',
    referenceNo: '',
    // Agricultural
    farm: '',
    fieldParcel: '',
    crop: '',
    season: '',
    farmer: '',
    // Supplier
    supplier: '',
    invoiceNo: '',
    invoiceDate: '',
    supplierRef: '',
    // Amount
    calcMode: 'rate',
    quantity: '',
    unit: 'kg',
    rate: '',
    directAmount: '',
    discount: '0',
    taxPercent: '0',
    otherCharges: '0',
    // Payment
    status: 'Pending',
    dueDate: '',
    amountPaid: '0',
    paymentMode: 'Cash',
    bankCash: '',
    bankAccountId: null,
    cashAccountId: null,
    paymentRef: '',
    remarks: '',
    ...initialValues,
  })
  const [errors, setErrors] = useState({})
  const [attachmentFile, setAttachmentFile] = useState(null)

  const set = (field) => (val) => {
    const nextVal = typeof val === 'string' ? val : val?.target?.value ?? val
    setValues((v) => {
      const next = { ...v, [field]: nextVal }
      if (field === 'status') {
        if (nextVal === 'Pending' || nextVal === 'Overdue' || nextVal === 'Cancelled') {
          next.amountPaid = '0'
        } else if (nextVal === 'Paid') {
          const q = parseDecimal(next.quantity)
          const r = parseDecimal(next.rate)
          const g = next.calcMode === 'rate' ? Math.round(q * r * 100) / 100 : parseDecimal(next.directAmount)
          const d = parseDecimal(next.discount)
          const tp = parseDecimal(next.taxPercent)
          const ta = Math.round((g - d) * tp * 100) / 10000
          const oc = parseDecimal(next.otherCharges)
          const fa = Math.max(0, Math.round((g - d + ta + oc) * 100) / 100)
          next.amountPaid = String(fa)
        }
      }
      return next
    })
  }

  // Amount calculation
  const qty = parseDecimal(values.quantity)
  const rate = parseDecimal(values.rate)
  const gross = values.calcMode === 'rate' ? Math.round(qty * rate * 100) / 100 : parseDecimal(values.directAmount)
  const discount = parseDecimal(values.discount)
  const taxPct = parseDecimal(values.taxPercent)
  const taxAmt = Math.round((gross - discount) * taxPct * 100) / 10000
  const otherCharges = parseDecimal(values.otherCharges)
  const finalAmount = Math.max(0, Math.round((gross - discount + taxAmt + otherCharges) * 100) / 100)

  const amountPaid = parseDecimal(values.amountPaid)
  const pendingBalance = Math.max(0, Math.round((finalAmount - amountPaid) * 100) / 100)

  const submittingRef = useRef(false)

  function validate() {
    const e = {}
    if (!values.expenseDate) e.expenseDate = 'Date required'
    if (!values.expenseCategory) e.expenseCategory = 'Category required'
    if (!values.farmer?.trim()) e.farmer = 'Farmer required'
    if (!values.farm?.trim()) e.farm = 'Farm required'
    if (!values.crop?.trim()) e.crop = 'Crop required'
    if (!values.description.trim()) e.description = 'Description required'
    if (values.calcMode === 'rate') {
      if (qty <= 0) e.amount = 'Quantity must be greater than 0'
      if (rate < 0) e.amount = 'Rate cannot be negative'
    } else {
      if (parseDecimal(values.directAmount) <= 0) e.directAmount = 'Direct amount must be greater than 0'
    }
    if (discount < 0) e.discount = 'Discount cannot be negative'
    if (taxPct < 0 || taxPct > 100) e.taxPercent = 'Tax must be between 0% and 100%'
    if (otherCharges < 0) e.otherCharges = 'Other charges cannot be negative'
    if (finalAmount <= 0) e.amount = 'Final amount must be greater than 0'
    if (!values.status) e.status = 'Status required'
    if (amountPaid < 0) {
      e.amountPaid = 'Amount paid cannot be negative'
    } else if (amountPaid > finalAmount) {
      e.amountPaid = 'Amount paid cannot exceed final amount'
    } else if (values.status === 'Partially Paid' && (amountPaid <= 0 || amountPaid >= finalAmount)) {
      e.amountPaid = 'Partially Paid requires amount paid > 0 and < final amount'
    } else if ((values.status === 'Pending' || values.status === 'Overdue' || values.status === 'Cancelled') && amountPaid > 0) {
      e.amountPaid = `${values.status} expenses cannot have amount paid greater than 0`
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submittingRef.current || busy) return
    if (!validate()) return
    submittingRef.current = true
    try {
      const payload = buildExpensePayload(
        { ...values, amount: finalAmount },
        categories,
        farmers
      )
      await onSave(payload, initialValues?.id, attachmentFile)
    } catch (err) {
      setErrors({ _form: err.friendlyMessage || err.message })
    } finally {
      submittingRef.current = false
    }
  }

  const catNames = categories.map((c) => c.name)
  const supplierNames = ['Direct Purchase', ...suppliers.map((s) => s.name)]
  const farmerNames = farmers.map((f) => f.name)
  const farmNames = farms.map((f) => f.name)
  const cropNames = crops.map((c) => c.name)

  return (
    <div className="exp-form-overlay" role="dialog" aria-modal="true" aria-label={isEdit ? t('Edit Expense') : t('Add Expense')}>
      <div className="exp-form-card">
        <header className="exp-form-header">
          <div>
            <span className="exp-form-eyebrow">{t('FINANCE / EXPENSES')}</span>
            <h2>{isEdit ? t('Edit Expense Record') : t('Add Expense Record')}</h2>
            <p>{t('Record agricultural or operational expense details.')}</p>
          </div>
          <button type="button" className="exp-form-close" onClick={onClose} aria-label={t('Close')}>×</button>
        </header>

        <form className="exp-form-body" onSubmit={handleSubmit} noValidate>
          {errors._form && <div className="exp-form-error">{errors._form}</div>}

          {/* Section A: Basic Info */}
          <div className="exp-form-section">
            <h3 className="exp-form-section-title">A. {t('Basic Information')}</h3>
            <div className="exp-form-grid">
              <label className="exp-form-label">
                {t('Expense Date')} <span className="exp-required">*</span>
                <DateField name="expenseDate" value={values.expenseDate} onChange={set('expenseDate')} required />
                {errors.expenseDate && <span className="exp-field-error">{errors.expenseDate}</span>}
              </label>
              <label className="exp-form-label">
                {t('Expense No')}
                <input className="exp-input" type="text" value={values.expenseNo} onChange={set('expenseNo')} placeholder={t('Auto-generated')} readOnly={isEdit} />
              </label>
              <div className="exp-form-label">
                <div className="exp-label-row">
                  <label htmlFor="exp-form-category">
                    {t('Category')} <span className="exp-required">*</span>
                  </label>
                  {onManageCategories && (
                    <button
                      type="button"
                      className="exp-manage-cat-link"
                      onClick={onManageCategories}
                      disabled={busy}
                    >
                      {t('Manage Categories')}
                    </button>
                  )}
                </div>
                <select id="exp-form-category" className="exp-input" value={values.expenseCategory} onChange={set('expenseCategory')} required>
                  <option value="">— {t('Select Category')} —</option>
                  {catNames.map((n) => <option key={n} value={n}>{n}</option>)}
                  {values.expenseCategory && !catNames.includes(values.expenseCategory) && (
                    <option value={values.expenseCategory}>{values.expenseCategory}</option>
                  )}
                </select>
                {errors.expenseCategory && <span className="exp-field-error">{errors.expenseCategory}</span>}
              </div>
              <label className="exp-form-label">
                {t('Subcategory')}
                <input className="exp-input" type="text" value={values.expenseSubcategory || ''} onChange={set('expenseSubcategory')} placeholder="e.g. Hybrid, DAP, Weeding" />
              </label>
              <label className="exp-form-label exp-wide">
                {t('Description')} <span className="exp-required">*</span>
                <textarea className="exp-input exp-textarea" value={values.description} onChange={set('description')} placeholder={t('Enter expense description')} rows={2} required />
                {errors.description && <span className="exp-field-error">{errors.description}</span>}
              </label>
              <label className="exp-form-label">
                {t('Reference No')}
                <input className="exp-input" type="text" value={values.referenceNo} onChange={set('referenceNo')} placeholder="e.g. PO-2024-001" />
              </label>
            </div>
          </div>

          {/* Section B: Agricultural Info */}
          <div className="exp-form-section">
            <h3 className="exp-form-section-title">B. {t('Agricultural Information')}</h3>
            <div className="exp-form-grid">
              <label className="exp-form-label">
                {t('Farmer')} <span className="exp-required">*</span>
                <select className="exp-input" value={values.farmer} onChange={set('farmer')} required>
                  <option value="">— {t('Select Farmer')} —</option>
                  {farmerNames.map((n) => <option key={n} value={n}>{n}</option>)}
                  {values.farmer && !farmerNames.includes(values.farmer) && (
                    <option value={values.farmer}>{values.farmer}</option>
                  )}
                </select>
                {errors.farmer && <span className="exp-field-error">{errors.farmer}</span>}
              </label>
              <label className="exp-form-label">
                {t('Farm')} <span className="exp-required">*</span>
                <select className="exp-input" value={values.farm} onChange={set('farm')} required>
                  <option value="">— {t('Select Farm')} —</option>
                  {farmNames.map((n) => <option key={n} value={n}>{n}</option>)}
                  {values.farm && !farmNames.includes(values.farm) && (
                    <option value={values.farm}>{values.farm}</option>
                  )}
                </select>
                {errors.farm && <span className="exp-field-error">{errors.farm}</span>}
              </label>
              <label className="exp-form-label">
                {t('Field / Parcel')}
                <input className="exp-input" type="text" value={values.fieldParcel} onChange={set('fieldParcel')} placeholder="e.g. North Block, Plot A" />
              </label>
              <label className="exp-form-label">
                {t('Crop')} <span className="exp-required">*</span>
                <select className="exp-input" value={values.crop} onChange={set('crop')} required>
                  <option value="">— {t('Select Crop')} —</option>
                  {cropNames.map((n) => <option key={n} value={n}>{n}</option>)}
                  {values.crop && !cropNames.includes(values.crop) && (
                    <option value={values.crop}>{values.crop}</option>
                  )}
                </select>
                {errors.crop && <span className="exp-field-error">{errors.crop}</span>}
              </label>
              <label className="exp-form-label">
                {t('Season')}
                <select className="exp-input" value={values.season} onChange={set('season')}>
                  <option value="">— {t('Select Season')} —</option>
                  {SEASONS.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                </select>
              </label>
            </div>
          </div>

          {/* Section C: Supplier */}
          <div className="exp-form-section">
            <h3 className="exp-form-section-title">C. {t('Supplier Details')}</h3>
            <div className="exp-form-grid">
              <label className="exp-form-label">
                {t('Supplier')}
                <select className="exp-input" value={values.supplier} onChange={set('supplier')}>
                  <option value="">— {t('Select Supplier')} —</option>
                  {supplierNames.map((n) => <option key={n} value={n}>{n === 'Direct Purchase' ? t(n) : n}</option>)}
                  {values.supplier && !supplierNames.includes(values.supplier) && (
                    <option value={values.supplier}>{values.supplier}</option>
                  )}
                </select>
              </label>
              <label className="exp-form-label">
                {t('Invoice No')}
                <input className="exp-input" type="text" value={values.invoiceNo} onChange={set('invoiceNo')} placeholder="e.g. INV-2024-001" />
              </label>
              <label className="exp-form-label">
                {t('Invoice Date')}
                <DateField name="invoiceDate" value={values.invoiceDate} onChange={set('invoiceDate')} />
              </label>
              <label className="exp-form-label">
                {t('Supplier Reference')}
                <input className="exp-input" type="text" value={values.supplierRef} onChange={set('supplierRef')} placeholder={t('Supplier PO or ref')} />
              </label>
            </div>
          </div>

          {/* Section D: Amount */}
          <div className="exp-form-section">
            <h3 className="exp-form-section-title">D. {t('Amount')}</h3>
            <div className="exp-calc-mode-toggle">
              <button type="button" className={`exp-toggle-btn ${values.calcMode === 'rate' ? 'active' : ''}`} onClick={() => setValues((v) => ({ ...v, calcMode: 'rate' }))}>
                {t('Quantity × Rate')}
              </button>
              <button type="button" className={`exp-toggle-btn ${values.calcMode === 'direct' ? 'active' : ''}`} onClick={() => setValues((v) => ({ ...v, calcMode: 'direct' }))}>
                {t('Direct Entry')}
              </button>
            </div>
            <div className="exp-form-grid">
              {values.calcMode === 'rate' ? (
                <>
                  <label className="exp-form-label">
                    {t('Quantity')}
                    <input className="exp-input" type="number" min="0" step="0.001" value={values.quantity} onChange={set('quantity')} placeholder="0.00" />
                  </label>
                  <label className="exp-form-label">
                    {t('Unit')}
                    <select className="exp-input" value={values.unit} onChange={set('unit')}>
                      {['kg', 'quintal', 'tonne', 'litre', 'bag', 'piece', 'acre', 'hectare', 'hour', 'day'].map((u) => <option key={u} value={u}>{t(u)}</option>)}
                    </select>
                  </label>
                  <label className="exp-form-label">
                    {t('Rate')} (₹ / {t('unit')})
                    <input className="exp-input" type="number" min="0" step="0.01" value={values.rate} onChange={set('rate')} placeholder="0.00" />
                  </label>
                </>
              ) : (
                <label className="exp-form-label">
                  {t('Direct Amount')} (₹) <span className="exp-required">*</span>
                  <input className="exp-input" type="number" min="0.01" step="0.01" value={values.directAmount} onChange={set('directAmount')} placeholder="0.00" required />
                  {errors.directAmount && <span className="exp-field-error">{errors.directAmount}</span>}
                </label>
              )}
              <label className="exp-form-label">
                {t('Discount')} (₹)
                <input className="exp-input" type="number" min="0" step="0.01" value={values.discount} onChange={set('discount')} placeholder="0.00" />
                {errors.discount && <span className="exp-field-error">{errors.discount}</span>}
              </label>
              <label className="exp-form-label">
                {t('Tax (%)')}
                <input className="exp-input" type="number" min="0" max="100" step="0.01" value={values.taxPercent} onChange={set('taxPercent')} placeholder="0" />
                {errors.taxPercent && <span className="exp-field-error">{errors.taxPercent}</span>}
              </label>
              <label className="exp-form-label">
                {t('Other Charges')} (₹)
                <input className="exp-input" type="number" min="0" step="0.01" value={values.otherCharges} onChange={set('otherCharges')} placeholder="0.00" />
                {errors.otherCharges && <span className="exp-field-error">{errors.otherCharges}</span>}
              </label>
            </div>
            <CalcBanner qty={qty} rate={rate} gross={gross} discount={discount} taxPct={taxPct} taxAmt={taxAmt} otherCharges={otherCharges} finalAmount={finalAmount} calcMode={values.calcMode} />
            {errors.amount && <span className="exp-field-error">{errors.amount}</span>}
          </div>

          {/* Section E: Payment */}
          <div className="exp-form-section">
            <h3 className="exp-form-section-title">E. {t('Payment Details')}</h3>
            <div className="exp-form-grid">
              <label className="exp-form-label">
                {t('Payment Status')} <span className="exp-required">*</span>
                <select className="exp-input" value={values.status} onChange={set('status')} required>
                  {['Paid', 'Partially Paid', 'Pending', 'Overdue', 'Cancelled'].map((s) => <option key={s} value={s}>{t(s)}</option>)}
                </select>
                {errors.status && <span className="exp-field-error">{errors.status}</span>}
              </label>
              <label className="exp-form-label">
                {t('Due Date')}
                <DateField name="dueDate" value={values.dueDate} onChange={set('dueDate')} />
              </label>
              <label className="exp-form-label">
                {t('Amount Paid')} (₹)
                <input className="exp-input" type="number" min="0" step="0.01" value={values.amountPaid} onChange={set('amountPaid')} placeholder="0.00" />
                {errors.amountPaid && <span className="exp-field-error">{errors.amountPaid}</span>}
              </label>
              <label className="exp-form-label">
                {t('Pending Balance')}
                <input className="exp-input" type="text" value={formatCurrency(pendingBalance)} readOnly tabIndex={-1} style={{ background: 'var(--exp-bg-muted)', color: pendingBalance > 0 ? 'var(--exp-warning)' : 'var(--exp-success)' }} />
              </label>
              <label className="exp-form-label">
                {t('Payment Mode')}
                <select className="exp-input" value={values.paymentMode} onChange={set('paymentMode')}>
                  {PAYMENT_MODES.map((m) => <option key={m} value={m}>{t(m)}</option>)}
                </select>
              </label>
              <label className="exp-form-label">
                {t('Bank / Cash Account')}
                <select
                  className="exp-input"
                  value={
                    values.bankAccountId != null
                      ? `bank:${values.bankAccountId}`
                      : values.cashAccountId != null
                        ? `cash:${values.cashAccountId}`
                        : values.bankCash
                  }
                  onChange={(e) => {
                    const val = e.target.value
                    const matched = accounts.find((a) => a.key === val)
                    if (matched) {
                      setValues((prev) => ({
                        ...prev,
                        bankCash: matched.name,
                        bankAccountId: matched.type === 'bank' ? matched.id : null,
                        cashAccountId: matched.type === 'cash' ? matched.id : null,
                      }))
                    } else {
                      setValues((prev) => ({ ...prev, bankCash: val, bankAccountId: null, cashAccountId: null }))
                    }
                  }}
                >
                  <option value="">— {t('Select Account')} —</option>
                  {accounts.map((a) => (
                    <option key={a.key} value={a.key}>{a.label}</option>
                  ))}
                  {values.bankCash && !accounts.some((a) => a.name === values.bankCash || a.key === `bank:${values.bankAccountId}` || a.key === `cash:${values.cashAccountId}`) && (
                    <option value={values.bankCash}>{values.bankCash}</option>
                  )}
                </select>
              </label>
              <label className="exp-form-label">
                {t('Payment Reference')}
                <input className="exp-input" type="text" value={values.paymentRef} onChange={set('paymentRef')} placeholder="e.g. TXN12345" />
              </label>
              <label className="exp-form-label exp-wide">
                {t('Remarks')}
                <textarea className="exp-input exp-textarea" value={values.remarks} onChange={set('remarks')} placeholder={t('Any additional notes')} rows={2} />
              </label>
              <label className="exp-form-label exp-wide">
                {t('Receipt Attachment (PDF, JPG, PNG, WEBP, max 10 MB)')}
                <input
                  className="exp-input"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                />
                {(attachmentFile?.name || initialValues?.receiptAttachmentUrl) && (
                  <span style={{ fontSize: '0.8rem', color: '#475569', marginTop: '4px', display: 'block' }}>
                    {attachmentFile ? `${t('Selected')}: ${attachmentFile.name}` : t('Existing receipt attached (uploading a new file will replace it)')}
                  </span>
                )}
              </label>
            </div>
          </div>

          <footer className="exp-form-footer">
            <span className="exp-form-note">{t('Fields marked')} <span className="exp-required">*</span> {t('are required.')}</span>
            <div className="exp-form-actions">
              <button type="button" className="exp-btn exp-btn-secondary" onClick={onClose} disabled={busy}>{t('Cancel')}</button>
              <button type="submit" className="exp-btn exp-btn-primary" disabled={busy}>
                {busy ? t('Saving…') : isEdit ? t('Update Expense') : t('Add Expense')}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  )
}

// ─── View Detail Modal ────────────────────────────────────────────────────────

function ViewModal({ record, onClose, onEdit, onRecordPayment }) {
  const { t } = useLocalization()
  if (!record) return null
  const rows = [
    ['Expense No', record.expenseNo],
    ['Date', record.expenseDateDisplay || record.expenseDate],
    ['Category', record.expenseCategory],
    ['Subcategory', record.expenseSubcategory],
    ['Description', record.description],
    ['Farmer', record.farmer],
    ['Farm', record.farm],
    ['Crop', record.crop],
    ['Supplier', record.supplier],
    ['Invoice No', record.invoiceNo],
    ['Invoice Date', record.invoiceDate ? formatDate(record.invoiceDate) : ''],
    ['Due Date', record.dueDate ? formatDate(record.dueDate) : ''],
    ['Discount', record.discount && Number(record.discount) !== 0 ? formatCurrency(record.discount) : ''],
    ['Tax (%)', record.taxPercent && Number(record.taxPercent) !== 0 ? `${record.taxPercent}%` : ''],
    ['Other Charges', record.otherCharges && Number(record.otherCharges) !== 0 ? formatCurrency(record.otherCharges) : ''],
    ['Total Amount', record.amountDisplay],
    ['Amount Paid', record.amountPaidDisplay],
    ['Pending', record.pendingAmountDisplay],
    ['Status', record.status],
    ['Payment Mode', record.paymentMode],
    ['Bank / Cash Account', record.bankCash],
    ['Reference No', record.referenceNo || record.paymentRef],
    ['Attachment', record.receiptAttachmentUrl || record.attachmentUrl || record.attachmentName],
    ['Remarks', record.remarks],
  ].filter(([, v]) => v)

  async function handleDownloadAttachment() {
    try {
      const response = await downloadExpenseAttachment(record.id)
      const contentDisposition = response.headers?.['content-disposition'] || ''
      const match = contentDisposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)
      const fileName = match?.[1] ? decodeURIComponent(match[1]) : `receipt_${record.expenseNo || record.id}`
      const blob = response.data instanceof Blob ? response.data : new Blob([response.data])
      const href = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = href
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(href)
    } catch {
      // Fallback: ignore silent failure or let user retry
    }
  }

  return (
    <div className="exp-modal-backdrop" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="exp-modal-box">
        <div className="exp-modal-header">
          <div>
            <span className="exp-form-eyebrow">{t('EXPENSE DETAIL')}</span>
            <h3>{record.expenseNo || t('Expense Record')}</h3>
          </div>
          <button type="button" className="exp-form-close" onClick={onClose}>×</button>
        </div>
        <div className="exp-modal-body">
          <dl className="exp-detail-grid">
            {rows.map(([label, val]) => (
              <React.Fragment key={label}>
                <dt>{t(label)}</dt>
                <dd>
                  {label === 'Status' ? (
                    <StatusBadge status={val} />
                  ) : label === 'Attachment' && record.receiptAttachmentUrl ? (
                    <button
                      type="button"
                      className="exp-btn exp-btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                      onClick={handleDownloadAttachment}
                    >
                      {t('Download Receipt')}
                    </button>
                  ) : val}
                </dd>
              </React.Fragment>
            ))}
          </dl>
          {record.items?.length > 0 && (
            <>
              <h4 className="exp-section-subheader">{t('Line Items')}</h4>
              <table className="exp-mini-table">
                <thead><tr><th>{t('Item')}</th><th>{t('Qty')}</th><th>{t('Unit')}</th><th>{t('Unit Price')}</th><th>{t('Total')}</th></tr></thead>
                <tbody>
                  {record.items.map((it, i) => (
                    <tr key={it.id ?? i}>
                      <td>{it.itemName}</td>
                      <td>{it.quantity}</td>
                      <td>{it.unit}</td>
                      <td>{formatCurrency(it.unitPrice)}</td>
                      <td>{formatCurrency(it.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {record.payments?.length > 0 && (
            <>
              <h4 className="exp-section-subheader">{t('Payment History')}</h4>
              <table className="exp-mini-table">
                <thead><tr><th>{t('Date')}</th><th>{t('Mode')}</th><th>{t('Amount')}</th><th>{t('Status')}</th></tr></thead>
                <tbody>
                  {record.payments.map((p, i) => (
                    <tr key={p.id ?? i}>
                      <td>{formatDate(p.paymentDate)}</td>
                      <td>{t(p.paymentMode)}</td>
                      <td>{formatCurrency(p.amount)}</td>
                      <td><StatusBadge status={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
        <div className="exp-modal-footer">
          <button type="button" className="exp-btn exp-btn-secondary" onClick={onClose}>{t('Close')}</button>
          <button type="button" className="exp-btn exp-btn-secondary" onClick={() => window.print()}>{t('Print Voucher')}</button>
          {record.pendingAmount > 0 && record.status !== 'Cancelled' && onRecordPayment && (
            <button type="button" className="exp-btn exp-btn-primary" onClick={() => { onClose(); onRecordPayment(record) }}>{t('Record Payment')}</button>
          )}
          <button type="button" className="exp-btn exp-btn-primary" onClick={() => { onClose(); onEdit(record) }}>{t('Edit')}</button>
        </div>
      </div>
    </div>
  )
}

// ─── Delete Confirm Dialog ────────────────────────────────────────────────────

function DeleteDialog({ record, onClose, onConfirm, busy }) {
  const { t } = useLocalization()
  if (!record) return null
  return (
    <div className="exp-modal-backdrop" role="dialog" aria-modal="true">
      <div className="exp-modal-box exp-confirm-box">
        <div className="exp-modal-header">
          <h3>{t('Delete Expense')}</h3>
          <button type="button" className="exp-form-close" onClick={onClose} disabled={busy}>×</button>
        </div>
        <div className="exp-modal-body">
          <p>{t('Are you sure you want to delete expense')} <strong>{record.expenseNo || record.id}</strong>?</p>
          <p className="exp-warn-text">{t('This action cannot be undone.')}</p>
        </div>
        <div className="exp-modal-footer">
          <button type="button" className="exp-btn exp-btn-secondary" onClick={onClose} disabled={busy}>{t('Cancel')}</button>
          <button type="button" className="exp-btn exp-btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? t('Deleting…') : t('Delete')}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Reports Section ──────────────────────────────────────────────────────────

function ReportsSection({ summary }) {
  const { t } = useLocalization()
  const [activeReport, setActiveReport] = useState('expense-summary')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [reportData, setReportData] = useState(null)
  const [loadingReport, setLoadingReport] = useState(true)
  const [reportError, setReportError] = useState('')

  useEffect(() => {
    let active = true
    const params = {}
    if (dateFrom) params.fromDate = dateFrom
    if (dateTo) params.toDate = dateTo
    Promise.resolve()
      .then(() => {
        if (!active) return null
        setLoadingReport(true)
        setReportError('')
        return getExpenseReport(activeReport, params)
      })
      .then((res) => {
        if (!active) return
        setReportData(res || null)
      })
      .catch((err) => {
        if (!active) return
        setReportData(null)
        setReportError(err?.message || 'Unable to load expense report from backend.')
      })
      .finally(() => {
        if (active) setLoadingReport(false)
      })
    return () => { active = false }
  }, [activeReport, dateFrom, dateTo])

  async function handleCSV() {
    try {
      const params = {}
      if (dateFrom) params.fromDate = dateFrom
      if (dateTo) params.toDate = dateTo
      await exportExpenseReportCsv(activeReport, params)
    } catch (err) {
      setReportError(err?.message || 'Unable to export CSV from backend.')
    }
  }

  const rows = Array.isArray(reportData?.rows)
    ? reportData.rows
    : (Array.isArray(reportData?.items) ? reportData.items : (Array.isArray(reportData?.data) ? reportData.data : []))

  // Compute report KPIs from filtered reportData/rows when available
  const reportSummary = (() => {
    if (!reportData) return summary
    const s = reportData.summary || reportData.metrics
    if (s && (s.totalAmount != null || s.totalExpenses != null)) {
      const total = Number(s.totalAmount ?? s.totalExpenses ?? 0)
      const paid = Number(s.paidAmount ?? s.paidExpenses ?? 0)
      const pending = Number(s.pendingAmount ?? s.pendingPayables ?? Math.max(0, total - paid))
      const month = Number(s.thisMonth ?? summary.thisMonth ?? 0)
      return { totalExpenses: total, paidExpenses: paid, pendingPayables: pending, thisMonth: month }
    }
    if (rows.length === 0) {
      return { totalExpenses: 0, paidExpenses: 0, pendingPayables: 0, thisMonth: 0 }
    }
    let total = 0
    let paid = 0
    let pending = 0
    let thisMonthTotal = 0
    const curMonth = localDate().slice(0, 7)
    rows.forEach((r) => {
      const amt = Number(r.totalAmount ?? r.amount ?? r.totalExpense ?? r.total ?? 0)
      const amtPaid = r.amountPaid != null
        ? Number(r.amountPaid)
        : (r.paidAmount != null ? Number(r.paidAmount) : (String(r.status || '').toLowerCase() === 'paid' ? amt : 0))
      const amtPending = r.pendingAmount != null
        ? Number(r.pendingAmount)
        : Math.max(0, amt - (Number.isFinite(amtPaid) ? amtPaid : 0))
      if (Number.isFinite(amt)) total += amt
      if (Number.isFinite(amtPaid)) paid += amtPaid
      if (Number.isFinite(amtPending)) pending += amtPending
      const d = String(r.expenseDate ?? r.date ?? r.month ?? '').slice(0, 7)
      if (d === curMonth && Number.isFinite(amt)) thisMonthTotal += amt
    })
    return {
      totalExpenses: Math.round(total * 100) / 100,
      paidExpenses: Math.round(paid * 100) / 100,
      pendingPayables: Math.round(pending * 100) / 100,
      thisMonth: Math.round(thisMonthTotal * 100) / 100,
    }
  })()

  const columns = rows.length > 0
    ? Object.keys(rows[0]).filter((k) => {
        const val = rows[0][k]
        return val == null || typeof val !== 'object'
      }).slice(0, 8)
    : []

  const formatColHeader = (key) => key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase())

  const formatCellValue = (key, val) => {
    if (val == null || val === '') return '—'
    const lower = key.toLowerCase()
    if (typeof val === 'number' && /(amount|total|paid|pending|cost|price|budget|actual|variance)/i.test(lower)) {
      return formatCurrency(val)
    }
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val) && /date/i.test(lower)) {
      return formatDate(val)
    }
    return String(val)
  }

  return (
    <div className="exp-reports-wrapper">
      <div className="exp-reports-sidebar">
        <h3 className="exp-reports-heading">{t('Report Types')}</h3>
        {REPORT_TYPES.map((r) => (
          <button
            key={r.key}
            type="button"
            className={`exp-report-nav-btn ${activeReport === r.key ? 'active' : ''}`}
            onClick={() => setActiveReport(r.key)}
          >
            <span>{r.icon}</span> {t(r.label)}
          </button>
        ))}
      </div>
      <div className="exp-reports-panel">
        <div className="exp-reports-toolbar">
          <h3>{t(REPORT_TYPES.find((r) => r.key === activeReport)?.label || '')}</h3>
          <div className="exp-reports-filters">
            <label>{t('From')} <input type="date" className="exp-input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></label>
            <label>{t('To')} <input type="date" className="exp-input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></label>
            <button type="button" className="exp-btn exp-btn-secondary" onClick={handleCSV} disabled={loadingReport}>⬇ {t('Export CSV')}</button>
          </div>
        </div>
        <div className="exp-report-sheet">
          <div className="exp-report-kpi-grid">
            <div className="exp-report-kpi-card">
              <small>{t('Total Expenses').toUpperCase()}</small>
              <strong>{formatCurrency(reportSummary.totalExpenses)}</strong>
            </div>
            <div className="exp-report-kpi-card">
              <small>{t('Paid').toUpperCase()}</small>
              <strong>{formatCurrency(reportSummary.paidExpenses)}</strong>
            </div>
            <div className="exp-report-kpi-card">
              <small>{t('Pending Payables').toUpperCase()}</small>
              <strong>{formatCurrency(reportSummary.pendingPayables)}</strong>
            </div>
            <div className="exp-report-kpi-card">
              <small>{t('This Month').toUpperCase()}</small>
              <strong>{formatCurrency(reportSummary.thisMonth)}</strong>
            </div>
          </div>
          {reportError && <p className="exp-report-note">{reportError}</p>}
          {loadingReport ? (
            <p className="exp-report-note">{t('Loading report from backend…')}</p>
          ) : rows.length > 0 && columns.length > 0 ? (
            <div className="exp-table-wrap" style={{ marginTop: '12px' }}>
              <table className="exp-table" aria-label={t('Expense report data')}>
                <thead>
                  <tr>
                    {columns.map((col) => (
                      <th key={col}>{t(formatColHeader(col))}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={row.id ?? row.expenseNo ?? idx}>
                      {columns.map((col) => (
                        <td key={col}>{formatCellValue(col, row[col])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !reportError && (
            <p className="exp-report-note">{t('No backend report rows returned for the selected filters.')}</p>
          )}
        </div>
      </div>
    </div>
  )
}

function RecordPaymentModal({ record, accounts = [], busy, onClose, onSubmit }) {
  const { t } = useLocalization()
  const [amount, setAmount] = useState(String(record?.pendingAmount ?? ''))
  const [mode, setMode] = useState(record?.paymentMode || 'Bank Transfer')
  const [bankCash, setBankCash] = useState(record?.bankCash || '')
  const [bankAccountId, setBankAccountId] = useState(record?.bankAccountId ?? null)
  const [cashAccountId, setCashAccountId] = useState(record?.cashAccountId ?? null)
  const [ref, setRef] = useState('')

  return (
    <div className="exp-modal-backdrop" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="exp-modal-box" style={{ maxWidth: '460px' }}>
        <div className="exp-modal-header">
          <div>
            <span className="exp-form-eyebrow">{t('RECORD PAYMENT')}</span>
            <h3>{record?.expenseNo || t('Expense Payment')}</h3>
          </div>
          <button type="button" className="exp-form-close" onClick={onClose} disabled={busy}>×</button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onSubmit({ amount, mode, bankCash, bankAccountId, cashAccountId, ref })
          }}
        >
          <div className="exp-modal-body" style={{ display: 'grid', gap: '12px' }}>
            <label className="exp-form-label">
              {t('Payment Amount')} (₹) — {t('Pending')}: {formatCurrency(record?.pendingAmount)}
              <input
                className="exp-input"
                type="number"
                min="0.01"
                max={record?.pendingAmount}
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label className="exp-form-label">
              {t('Payment Mode')}
              <select className="exp-input" value={mode} onChange={(e) => setMode(e.target.value)}>
                {PAYMENT_MODES.map((m) => <option key={m} value={m}>{t(m)}</option>)}
              </select>
            </label>
            <label className="exp-form-label">
              {t('Bank / Cash Account')}
              <select
                className="exp-input"
                value={bankAccountId != null ? `bank:${bankAccountId}` : cashAccountId != null ? `cash:${cashAccountId}` : bankCash}
                onChange={(e) => {
                  const val = e.target.value
                  const matched = accounts.find((a) => a.key === val)
                  if (matched) {
                    setBankCash(matched.name)
                    setBankAccountId(matched.type === 'bank' ? matched.id : null)
                    setCashAccountId(matched.type === 'cash' ? matched.id : null)
                  } else {
                    setBankCash(val)
                    setBankAccountId(null)
                    setCashAccountId(null)
                  }
                }}
              >
                <option value="">— {t('Select Account')} —</option>
                {accounts.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
              </select>
            </label>
            <label className="exp-form-label">
              {t('Reference / UTR No')}
              <input className="exp-input" type="text" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. UTR12345" />
            </label>
          </div>
          <div className="exp-modal-footer">
            <button type="button" className="exp-btn exp-btn-secondary" onClick={onClose} disabled={busy}>{t('Cancel')}</button>
            <button type="submit" className="exp-btn exp-btn-primary" disabled={busy}>{busy ? t('Saving…') : t('Save Payment')}</button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Expense Category Manager Modal ───────────────────────────────────────────

function ExpenseCategoryManagerModal({ onClose, onCategoriesChanged }) {
  const { t } = useLocalization()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [banner, setBanner] = useState({ msg: '', type: 'success' })
  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [formValues, setFormValues] = useState({ code: '', name: '', description: '', isActive: true })
  const [formError, setFormError] = useState('')
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null)

  const loadCategories = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await listExpenseCategories({ includeInactive: true, throwOnError: true })
      setItems(rows)
    } catch (err) {
      setBanner({ msg: err?.friendlyMessage || err?.message || 'Failed to load expense categories.', type: 'error' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    listExpenseCategories({ includeInactive: true, throwOnError: true })
      .then((rows) => {
        if (active) setItems(rows)
      })
      .catch((err) => {
        if (active) setBanner({ msg: err?.friendlyMessage || err?.message || 'Failed to load expense categories.', type: 'error' })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const filteredItems = items.filter((cat) => {
    if (statusFilter === 'Active' && !cat.isActive) return false
    if (statusFilter === 'Inactive' && cat.isActive) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      String(cat.name || '').toLowerCase().includes(q)
      || String(cat.code || '').toLowerCase().includes(q)
      || String(cat.description || '').toLowerCase().includes(q)
    )
  })

  function openAddForm() {
    setEditingItem(null)
    setFormValues({ code: '', name: '', description: '', isActive: true })
    setFormError('')
    setConfirmDeleteItem(null)
    setFormOpen(true)
  }

  function openEditForm(cat) {
    setEditingItem(cat)
    setFormValues({
      code: cat.code || '',
      name: cat.name || '',
      description: cat.description || '',
      isActive: cat.isActive !== false,
    })
    setFormError('')
    setConfirmDeleteItem(null)
    setFormOpen(true)
  }

  function closeForm() {
    setFormOpen(false)
    setEditingItem(null)
    setFormError('')
  }

  async function handleFormSubmit(e) {
    e.preventDefault()
    if (busy) return
    const trimmedName = formValues.name.trim()
    if (!trimmedName) {
      setFormError('Category name is required.')
      return
    }
    setBusy(true)
    setFormError('')
    setBanner({ msg: '', type: 'success' })
    try {
      if (editingItem) {
        await updateExpenseCategory(editingItem.id, {
          code: formValues.code,
          name: trimmedName,
          description: formValues.description,
          isActive: formValues.isActive,
        })
        setBanner({ msg: `Updated category "${trimmedName}".`, type: 'success' })
      } else {
        await createExpenseCategory({
          code: formValues.code,
          name: trimmedName,
          description: formValues.description,
          isActive: formValues.isActive,
        })
        setBanner({ msg: `Created category "${trimmedName}".`, type: 'success' })
      }
      setFormOpen(false)
      setEditingItem(null)
      await loadCategories()
      await onCategoriesChanged?.()
    } catch (err) {
      setFormError(err?.friendlyMessage || err?.message || 'Failed to save category.')
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleActive(cat) {
    if (busy) return
    setBusy(true)
    setBanner({ msg: '', type: 'success' })
    setConfirmDeleteItem(null)
    try {
      const nextActive = !cat.isActive
      await updateExpenseCategory(cat.id, {
        code: cat.code || undefined,
        name: cat.name,
        description: cat.description ?? '',
        isActive: nextActive,
      })
      setBanner({
        msg: `Category "${cat.name}" ${nextActive ? 'activated' : 'deactivated'}.`,
        type: 'success',
      })
      await loadCategories()
      await onCategoriesChanged?.()
    } catch (err) {
      setBanner({ msg: err?.friendlyMessage || err?.message || 'Failed to update category status.', type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  function handleDeleteRequest(cat) {
    if (busy) return
    const count = Number(cat.expenseCount ?? 0)
    if (count > 0) {
      setConfirmDeleteItem(null)
      setBanner({
        msg: `Cannot delete "${cat.name}" because it is used by ${count} expense${count === 1 ? '' : 's'}. Deactivate it instead.`,
        type: 'error',
      })
      return
    }
    setBanner({ msg: '', type: 'success' })
    setConfirmDeleteItem(cat)
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteItem || busy) return
    setBusy(true)
    setBanner({ msg: '', type: 'success' })
    try {
      const target = confirmDeleteItem
      await deleteExpenseCategory(target.id)
      setConfirmDeleteItem(null)
      if (editingItem?.id === target.id) closeForm()
      setBanner({ msg: `Deleted category "${target.name}".`, type: 'success' })
      await loadCategories()
      await onCategoriesChanged?.()
    } catch (err) {
      setBanner({ msg: err?.friendlyMessage || err?.message || 'Failed to delete category.', type: 'error' })
      setConfirmDeleteItem(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="exp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('Manage Expense Categories')}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div className="exp-modal-box exp-cat-modal-box">
        <div className="exp-modal-header">
          <div>
            <h3>{t('Manage Expense Categories')}</h3>
            <p className="exp-cat-subtitle">{t('Add, edit, activate/deactivate, or delete unused expense categories.')}</p>
          </div>
          <button type="button" className="exp-form-close" onClick={onClose} disabled={busy} aria-label={t('Close')}>×</button>
        </div>

        <div className="exp-modal-body exp-cat-modal-body">
          {banner.msg && (
            <div className={`exp-cat-banner ${banner.type === 'error' ? 'exp-cat-banner-error' : 'exp-cat-banner-success'}`} role="status">
              <span>{banner.msg}</span>
              <button
                type="button"
                className="exp-cat-banner-close"
                onClick={() => setBanner({ msg: '', type: 'success' })}
                aria-label={t('Dismiss message')}
              >
                ×
              </button>
            </div>
          )}

          {confirmDeleteItem && (
            <div className="exp-cat-confirm-bar" role="alert">
              <span>
                {t('Delete unused category')} <strong>{confirmDeleteItem.name}</strong>? {t('This cannot be undone.')}
              </span>
              <div className="exp-cat-confirm-actions">
                <button type="button" className="exp-btn exp-btn-secondary" onClick={() => setConfirmDeleteItem(null)} disabled={busy}>
                  {t('Cancel')}
                </button>
                <button type="button" className="exp-btn exp-btn-danger" onClick={handleConfirmDelete} disabled={busy}>
                  {busy ? t('Deleting…') : t('Confirm Delete')}
                </button>
              </div>
            </div>
          )}

          <div className="exp-cat-toolbar">
            <div className="exp-search-wrap exp-cat-search-wrap">
              <span className="exp-search-icon" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                className="exp-input exp-search-input"
                placeholder={t('Search categories…')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                disabled={busy}
                aria-label={t('Search categories')}
              />
            </div>

            <div className="exp-select-wrap">
              <select
                className="exp-input exp-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                disabled={busy}
                aria-label={t('Filter categories by status')}
              >
                <option value="All">{t('All Statuses')}</option>
                <option value="Active">{t('Active')}</option>
                <option value="Inactive">{t('Inactive')}</option>
              </select>
            </div>

            <button
              type="button"
              className="exp-btn exp-btn-primary"
              onClick={openAddForm}
              disabled={busy}
            >
              + {t('Add Category')}
            </button>
          </div>

          {formOpen && (
            <form className="exp-cat-form-card" onSubmit={handleFormSubmit} noValidate>
              <div className="exp-cat-form-header">
                <strong>{editingItem ? `${t('Edit Category')}: ${editingItem.name}` : t('New Expense Category')}</strong>
                <button type="button" className="exp-manage-cat-link" onClick={closeForm} disabled={busy}>
                  {t('Cancel')}
                </button>
              </div>

              {formError && <div className="exp-form-error">{formError}</div>}

              <div className="exp-cat-form-grid">
                <label className="exp-form-label">
                  {t('Name')} <span className="exp-required">*</span>
                  <input
                    className="exp-input"
                    type="text"
                    value={formValues.name}
                    onChange={(e) => setFormValues((v) => ({ ...v, name: e.target.value }))}
                    placeholder="e.g. Seeds, Irrigation"
                    disabled={busy}
                    required
                  />
                </label>

                <label className="exp-form-label">
                  {t('Code')}
                  <input
                    className="exp-input"
                    type="text"
                    value={formValues.code}
                    onChange={(e) => setFormValues((v) => ({ ...v, code: e.target.value }))}
                    placeholder={editingItem ? t('Category code') : t('Optional (auto-derived)')}
                    disabled={busy}
                  />
                </label>

                <label className="exp-form-label exp-wide">
                  {t('Description')}
                  <input
                    className="exp-input"
                    type="text"
                    value={formValues.description}
                    onChange={(e) => setFormValues((v) => ({ ...v, description: e.target.value }))}
                    placeholder={t('Optional short description')}
                    disabled={busy}
                  />
                </label>
              </div>

              <div className="exp-cat-form-footer">
                <label className="exp-cat-checkbox-label">
                  <input
                    type="checkbox"
                    checked={formValues.isActive}
                    onChange={(e) => setFormValues((v) => ({ ...v, isActive: e.target.checked }))}
                    disabled={busy}
                  />
                  <span>{t('Active (available in expense form)')}</span>
                </label>

                <div className="exp-cat-form-actions">
                  <button type="button" className="exp-btn exp-btn-secondary" onClick={closeForm} disabled={busy}>
                    {t('Cancel')}
                  </button>
                  <button type="submit" className="exp-btn exp-btn-primary" disabled={busy}>
                    {busy ? t('Saving…') : (editingItem ? t('Save Changes') : t('Create Category'))}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="exp-cat-table-wrap">
            {loading ? (
              <div className="exp-cat-empty">{t('Loading categories…')}</div>
            ) : filteredItems.length === 0 ? (
              <div className="exp-cat-empty">
                {items.length === 0 ? t('No expense categories found.') : t('No categories match your search or status filter.')}
              </div>
            ) : (
              <table className="exp-mini-table exp-cat-table">
                <thead>
                  <tr>
                    <th>{t('Code')}</th>
                    <th>{t('Name')}</th>
                    <th>{t('Description')}</th>
                    <th className="exp-col-num">{t('Usage')}</th>
                    <th>{t('Status')}</th>
                    <th className="exp-col-actions">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((cat) => {
                    const count = Number(cat.expenseCount ?? 0)
                    return (
                      <tr key={cat.id ?? cat.name}>
                        <td className="exp-cat-code-cell">{cat.code || '—'}</td>
                        <td className="exp-cat-name-cell">{cat.name}</td>
                        <td className="exp-cat-desc-cell">{cat.description || '—'}</td>
                        <td className="exp-col-num">{count}</td>
                        <td>
                          <span className={`exp-status ${cat.isActive ? 'exp-status-paid' : 'exp-status-cancelled'}`}>
                            {t(cat.status)}
                          </span>
                        </td>
                        <td className="exp-cat-actions-cell">
                          <div className="exp-cat-row-actions">
                            <button
                              type="button"
                              className="exp-cat-action-btn"
                              onClick={() => openEditForm(cat)}
                              disabled={busy}
                            >
                              {t('Edit')}
                            </button>
                            <button
                              type="button"
                              className="exp-cat-action-btn"
                              onClick={() => handleToggleActive(cat)}
                              disabled={busy}
                            >
                              {cat.isActive ? t('Deactivate') : t('Activate')}
                            </button>
                            <button
                              type="button"
                              className={`exp-cat-action-btn exp-cat-action-delete${count > 0 ? ' exp-cat-action-disabled' : ''}`}
                              onClick={() => handleDeleteRequest(cat)}
                              disabled={busy}
                              title={count > 0 ? t('Cannot delete: category is in use. Deactivate instead.') : t('Delete unused category')}
                            >
                              {t('Delete')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="exp-modal-footer">
          <button type="button" className="exp-btn exp-btn-secondary" onClick={onClose} disabled={busy}>
            {t('Close')}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function Expenses() {
  const { t } = useLocalization()
  // Data state
  const [records, setRecords] = useState([])
  const [categories, setCategories] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [farmers, setFarmers] = useState([])
  const [farms, setFarms] = useState([])
  const [crops, setCrops] = useState([])
  const [accounts, setAccounts] = useState([])
  const [summary, setSummary] = useState({ totalExpenses: 0, paidExpenses: 0, pendingPayables: 0, thisMonth: 0 })
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)

  // UI state
  const [activeTab, setActiveTab] = useState('registry')
  const [statusFilter, setStatusFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [datePreset, setDatePreset] = useState('all_time')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [farmFilter, setFarmFilter] = useState('')
  const [cropFilter, setCropFilter] = useState('')
  const [showMoreFilters, setShowMoreFilters] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZE)
  const [paymentModal, setPaymentModal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)

  // Form / modal state
  const [screen, setScreen] = useState('list') // 'list' | 'add' | 'edit'
  const [editRecord, setEditRecord] = useState(null)
  const [viewRecord, setViewRecord] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false)

  // Notifications
  const [toast, setToast] = useState({ msg: '', type: 'success' })
  const toastTimer = useRef(null)
  const loadSeqRef = useRef(0)

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  function showToast(msg, type = 'success') {
    clearTimeout(toastTimer.current)
    setToast({ msg, type })
    toastTimer.current = setTimeout(() => setToast({ msg: '', type: 'success' }), 3200)
  }

  const refreshCategories = useCallback(async () => {
    const cats = await listExpenseCategories()
    setCategories(cats)
  }, [])

  // ── Load reference data once ─────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      listExpenseCategories(),
      listExpenseSuppliers(),
      listExpenseFarmers(),
      listExpenseFarms(),
      listExpenseCrops(),
      listExpenseBankAccounts(),
      listExpenseCashAccounts(),
    ]).then(([cats, sups, frs, fms, crps, banks, cashes]) => {
      setCategories(cats)
      setSuppliers(sups)
      setFarmers(frs)
      setFarms(fms)
      setCrops(crps)
      setAccounts([
        ...banks.map((b) => ({ key: `bank:${b.id}`, type: 'bank', id: b.id, name: b.name, label: b.accountNumber ? `${b.name} (${b.accountNumber})` : b.name })),
        ...cashes.map((c) => ({ key: `cash:${c.id}`, type: 'cash', id: c.id, name: c.name, label: c.name })),
      ])
    }).catch(() => {})
  }, [])

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  // ── Load expenses ────────────────────────────────────────────────────────
  const loadExpenses = useCallback(async () => {
    const reqId = ++loadSeqRef.current
    setLoading(true)
    setLoadError('')
    try {
      const params = { page, pageSize }
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim()
      if (dateFrom) params.startDate = dateFrom
      if (dateTo) params.endDate = dateTo
      if (categoryFilter) params.expenseCategory = categoryFilter
      if (supplierFilter) params.supplier = supplierFilter
      if (farmFilter) params.farm = farmFilter
      if (cropFilter) params.crop = cropFilter
      if (statusFilter !== 'All') params.status = statusFilter

      const today = new Date()
      const firstOfMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`

      const [listData, allMetrics] = await Promise.all([
        listExpenses(params),
        getExpenseSummary({}).catch(() => null),
      ])

      if (reqId !== loadSeqRef.current) return
      const rawRows = Array.isArray(listData?.data) ? listData.data : (Array.isArray(listData) ? listData : [])
      const normalized = rawRows.map((r) => { try { return normalizeExpense(r) } catch { return null } }).filter(Boolean)

      setRecords(normalized)
      setTotalCount(Number(listData?.totalRecords ?? listData?.totalCount ?? normalized.length) || 0)
      setTotalPages(Number(listData?.totalPages ?? listData?.pageCount) || Math.max(1, Math.ceil(normalized.length / pageSize)))

      const hasDirectSummary =
        allMetrics != null &&
        (allMetrics.paidAmount != null || allMetrics.pendingPayables != null || allMetrics.thisMonthAmount != null)

      if (hasDirectSummary) {
        setSummary(computeSummaryCards(allMetrics))
      } else {
        const [paidList, monthList, pendingList, partialList, overdueList] = await Promise.all([
          listExpenses({ status: 'Paid', pageSize: 1 }).catch(() => null),
          listExpenses({ startDate: firstOfMonth, pageSize: 1 }).catch(() => null),
          listExpenses({ status: 'Pending', pageSize: 1 }).catch(() => null),
          listExpenses({ status: 'Partially Paid', pageSize: 500 }).catch(() => null),
          listExpenses({ status: 'Overdue', pageSize: 1 }).catch(() => null),
        ])
        if (reqId !== loadSeqRef.current) return
        setSummary(computeSummaryCards(allMetrics || listData, paidList, monthList, pendingList, partialList, overdueList))
      }
    } catch (err) {
      if (reqId !== loadSeqRef.current) return
      setLoadError(err.friendlyMessage || err.message || 'Unable to load expenses from the API.')
      setRecords([])
    } finally {
      if (reqId === loadSeqRef.current) {
        setLoading(false)
      }
    }
  }, [page, pageSize, debouncedSearch, dateFrom, dateTo, categoryFilter, supplierFilter, farmFilter, cropFilter, statusFilter])

  useEffect(() => {
    void Promise.resolve().then(() => loadExpenses())
  }, [loadExpenses])

  // ── Add / open form ──────────────────────────────────────────────────────
  async function handleAddClick() {
    const nextNo = await getNextExpenseNo().catch(() => '')
    setEditRecord({ expenseNo: nextNo })
    setScreen('add')
  }

  async function handleEditClick(record) {
    if (busy) return
    try {
      setBusy(true)
      const full = await getExpenseById(record.id)
      const firstItem = Array.isArray(full.items) && full.items.length > 0 ? full.items[0] : null
      const restoredMode = full.calcMode || (firstItem && Number(firstItem.quantity) > 0 && Number(firstItem.unitPrice) > 0 ? 'rate' : 'direct')
      const disc = parseDecimal(full.discount)
      const tax = parseDecimal(full.taxPercent)
      const other = parseDecimal(full.otherCharges)
      const denom = 1 + tax / 100
      const computedGross = denom > 0
        ? Math.round((((full.amount - other) / denom) + disc) * 100) / 100
        : full.amount
      const directGross = (firstItem && Number(firstItem.unitPrice) > 0 && Number(firstItem.quantity) === 1)
        ? Number(firstItem.unitPrice)
        : (computedGross > 0 ? computedGross : full.amount)

      setEditRecord({
        ...full,
        expenseDate: full.expenseDate || localDate(),
        calcMode: restoredMode,
        directAmount: String(directGross || ''),
        quantity: firstItem && restoredMode === 'rate' ? String(firstItem.quantity || '') : '',
        unit: firstItem?.unit || 'kg',
        rate: firstItem && restoredMode === 'rate' ? String(firstItem.unitPrice || '') : '',
        discount: String(full.discount ?? '0'),
        taxPercent: String(full.taxPercent ?? '0'),
        otherCharges: String(full.otherCharges ?? '0'),
        amountPaid: full.amountPaid != null ? String(full.amountPaid) : '0',
      })
      setScreen('edit')
    } catch (err) {
      showToast(err.friendlyMessage || err.message || 'Unable to load expense details.', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleViewClick(record) {
    if (busy) return
    try {
      setBusy(true)
      const full = await getExpenseById(record.id)
      setViewRecord(full)
    } catch {
      setViewRecord(record)
    } finally {
      setBusy(false)
    }
  }

  // ── Save (create or update) ──────────────────────────────────────────────
  async function handleSave(payload, id, attachmentFile = null) {
    setBusy(true)
    try {
      let savedId = id
      if (id) {
        await updateExpense(id, payload)
        showToast('Expense record updated successfully.')
      } else {
        const created = await createExpense(payload)
        savedId = created?.id ?? created?.data?.id ?? null
        showToast('Expense record added successfully.')
      }
      if (attachmentFile && savedId != null) {
        try {
          await uploadExpenseAttachment(savedId, attachmentFile)
        } catch (uploadErr) {
          showToast(uploadErr.friendlyMessage || uploadErr.message || 'Expense saved, but receipt attachment upload failed.', 'error')
        }
      }
      setScreen('list')
      setEditRecord(null)
      await loadExpenses().catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  // ── Delete ───────────────────────────────────────────────────────────────
  async function handleDeleteConfirm() {
    if (!deleteTarget) return
    setDeleteBusy(true)
    try {
      await deleteExpense(deleteTarget.id)
      showToast('Expense record deleted.')
      setDeleteTarget(null)
      if (records.length <= 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1))
      } else {
        await loadExpenses()
      }
    } catch (err) {
      showToast(err.friendlyMessage || err.message || 'Unable to delete expense.', 'error')
      setDeleteTarget(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  async function handleRecordPayment(record, paymentValues) {
    setBusy(true)
    try {
      const payAmt = parseDecimal(paymentValues.amount)
      const bankAccountId = paymentValues.bankAccountId ?? record.bankAccountId ?? null
      const cashAccountId = bankAccountId == null ? (paymentValues.cashAccountId ?? record.cashAccountId ?? null) : null
      const payload = {
        amount: payAmt,
        paymentDate: isoDateTime(localDate()),
        paymentMode: paymentValues.mode || record.paymentMode || 'Cash',
        bankAccountId,
        cashAccountId,
        bankOrCash: paymentValues.bankCash || record.bankCash || undefined,
        referenceNo: (paymentValues.ref || '').trim() || undefined,
      }
      await recordExpensePayment(record.id, payload)
      showToast(`Recorded payment of ${formatCurrency(payAmt)} for ${record.expenseNo}.`)
      setPaymentModal(null)
      await loadExpenses()
    } catch (err) {
      showToast(err.friendlyMessage || err.message || 'Failed to record payment.', 'error')
    } finally {
      setBusy(false)
    }
  }

  // ── Reset filters ────────────────────────────────────────────────────────
  function handleDatePresetChange(nextPreset) {
    setDatePreset(nextPreset)
    const { from, to } = computePresetRange(nextPreset)
    setDateFrom(from)
    setDateTo(to)
    setPage(1)
  }

  function handleApplyCustomRange(from, to) {
    setDatePreset('custom')
    setDateFrom(from)
    setDateTo(to)
    setPage(1)
  }

  function resetFilters() {
    setSearch('')
    setDatePreset('all_time')
    setDateFrom('')
    setDateTo('')
    setCategoryFilter('')
    setSupplierFilter('')
    setFarmFilter('')
    setCropFilter('')
    setStatusFilter('All')
    setPage(1)
  }

  const pageCount = Math.max(totalPages, 1)
  const catNames = categories.map((c) => c.name)
  const advancedFilterCount = [supplierFilter, farmFilter, cropFilter].filter(Boolean).length
  const hasAnyFilter = Boolean(
    search.trim() ||
    dateFrom ||
    dateTo ||
    categoryFilter ||
    supplierFilter ||
    farmFilter ||
    cropFilter ||
    statusFilter !== 'All'
  )
  const handleExportRegistryCSV = async () => {
    if (busy) return
    try {
      const params = {}
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim()
      if (dateFrom) params.startDate = dateFrom
      if (dateTo) params.endDate = dateTo
      if (categoryFilter) params.expenseCategory = categoryFilter
      if (supplierFilter) params.supplier = supplierFilter
      if (farmFilter) params.farm = farmFilter
      if (cropFilter) params.crop = cropFilter
      if (statusFilter !== 'All') params.status = statusFilter
      await exportExpenseReportCsv(null, params)
    } catch (err) {
      showToast(err?.message || 'Unable to export expenses CSV from backend.', 'error')
    }
  }
  const safeLoadError = loadError && /ERR_NGROK|ngrok|Failed to fetch|NetworkError|ECONNREFUSED|502|503/i.test(loadError)
    ? 'Unable to reach the Expenses service right now. Please check your connection and try again.'
    : loadError

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="expense-page">
      {/* Toast */}
      {toast.msg && (
        <div className={`exp-toast ${toast.type === 'error' ? 'exp-toast-error' : ''}`} role="status">
          <span>{toast.type === 'error' ? '✗' : '✓'}</span>
          {toast.msg}
          <button type="button" onClick={() => setToast({ msg: '', type: 'success' })} aria-label="Dismiss">×</button>
        </div>
      )}

      {/* Page Header */}
      <FinancePageHeader
        moduleKey="expenses"
        breadcrumb={t('Expense Management')}
        title={t('Expense Management')}
        description={t('Track seed, fertilizer, labour, machinery, and all farm operational costs.')}
        actions={
          <>
            <button type="button" className="fin-btn-secondary" onClick={handleExportRegistryCSV} disabled={busy}>
              <DownloadSvgIcon />
              {t('Export CSV')}
            </button>
            <button type="button" className="fin-btn-primary" onClick={handleAddClick} disabled={busy}>
              <PlusSvgIcon />
              {t('Add Expense')}
            </button>
          </>
        }
      />

      {/* Module Tab Switcher */}
      <div className="exp-module-tabs">
        <button type="button" className={`exp-module-tab-btn ${activeTab === 'registry' ? 'active' : ''}`} onClick={() => setActiveTab('registry')}>
          📋 {t('Expense Registry & Ledger')}
        </button>
        <button type="button" className={`exp-module-tab-btn ${activeTab === 'reports' ? 'active' : ''}`} onClick={() => setActiveTab('reports')}>
          📊 {t('Reports & Analytics')}
        </button>
      </div>

      {activeTab === 'registry' && (
        <>
          {/* Summary Cards */}
          <SummaryCards summary={summary} loading={loading} />

          {/* Connection / Load Error Banner */}
          {loadError && (
            <div className="exp-error-banner" role="alert">
              <div className="exp-error-content">
                <span className="exp-error-icon" aria-hidden="true">⚠</span>
                <span className="exp-error-text">{safeLoadError}</span>
              </div>
              <button type="button" className="exp-error-retry-btn" onClick={loadExpenses}>
                ↻ {t('Retry')}
              </button>
            </div>
          )}

          {/* Unified Compact Toolbar */}
          <div className="exp-toolbar" role="search" aria-label={t('Expense search and filters')}>
            {/* 1. Search Expenses */}
            <div className="exp-search-wrap">
              <span className="exp-search-icon" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                className="exp-input exp-search-input"
                placeholder={t('Search expenses…')}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                aria-label={t('Search expenses')}
              />
            </div>

            {/* 2. Date Range Dropdown + Calendar Popup */}
            <ExpenseDateRangeFilter
              preset={datePreset}
              dateFrom={dateFrom}
              dateTo={dateTo}
              onPresetChange={handleDatePresetChange}
              onApplyCustomRange={handleApplyCustomRange}
            />

            {/* 3. Category */}
            <div className="exp-select-wrap">
              <select
                className="exp-input exp-select"
                value={categoryFilter}
                onChange={(e) => { setCategoryFilter(e.target.value); setPage(1) }}
                aria-label={t('Filter by category')}
              >
                <option value="">{t('All Categories')}</option>
                {catNames.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <button
              type="button"
              className="exp-btn exp-btn-secondary exp-manage-cat-btn"
              onClick={() => setCategoryManagerOpen(true)}
              title={t('Manage expense categories')}
            >
              {t('Manage Categories')}
            </button>

            {/* 4. Status */}
            <div className="exp-select-wrap">
              <select
                className="exp-input exp-select"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
                aria-label={t('Filter by status')}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{t(opt.label)}</option>
                ))}
              </select>
            </div>

            {/* 5. More Filters */}
            <button
              type="button"
              className={`exp-more-filters-btn ${showMoreFilters || advancedFilterCount > 0 ? 'active' : ''}`}
              onClick={() => setShowMoreFilters((v) => !v)}
              aria-expanded={showMoreFilters}
            >
              <span>{t('More Filters')}</span>
              {advancedFilterCount > 0 && <span className="exp-filter-count">{advancedFilterCount}</span>}
            </button>

            {/* 6. Reset */}
            <button
              type="button"
              className="exp-reset-btn"
              onClick={resetFilters}
              disabled={!hasAnyFilter}
              title={t('Reset all filters')}
              aria-label={t('Reset all filters')}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              <span>{t('Reset')}</span>
            </button>
          </div>

          {/* Expandable Secondary Filters */}
          {showMoreFilters && (
            <div className="exp-advanced-filters">
              <div className="exp-advanced-field">
                <label htmlFor="exp-supplier-filter">{t('Supplier')}</label>
                <select
                  id="exp-supplier-filter"
                  className="exp-input exp-select"
                  value={supplierFilter}
                  onChange={(e) => { setSupplierFilter(e.target.value); setPage(1) }}
                  aria-label={t('Filter by supplier')}
                >
                  <option value="">{t('All Suppliers')}</option>
                  {suppliers.map((s) => <option key={s.id ?? s.name} value={s.name}>{s.name}</option>)}
                </select>
              </div>
              <div className="exp-advanced-field">
                <label htmlFor="exp-farm-filter">{t('Farm')}</label>
                <select
                  id="exp-farm-filter"
                  className="exp-input exp-select"
                  value={farmFilter}
                  onChange={(e) => { setFarmFilter(e.target.value); setPage(1) }}
                  aria-label={t('Filter by farm')}
                >
                  <option value="">{t('All Farms')}</option>
                  {farms.map((f) => <option key={f.id ?? f.name} value={f.name}>{f.name}</option>)}
                </select>
              </div>
              <div className="exp-advanced-field">
                <label htmlFor="exp-crop-filter">{t('Crop')}</label>
                <select
                  id="exp-crop-filter"
                  className="exp-input exp-select"
                  value={cropFilter}
                  onChange={(e) => { setCropFilter(e.target.value); setPage(1) }}
                  aria-label={t('Filter by crop')}
                >
                  <option value="">{t('All Crops')}</option>
                  {crops.map((c) => <option key={c.id ?? c.name} value={c.name}>{c.name}</option>)}
                </select>
              </div>
            </div>
          )}

          {/* Active Advanced Filter Chips */}
          {advancedFilterCount > 0 && (
            <div className="exp-active-chips">
              {supplierFilter && (
                <span className="exp-filter-chip">
                  {t('Supplier')}: {supplierFilter}
                  <button
                    type="button"
                    onClick={() => { setSupplierFilter(''); setPage(1) }}
                    aria-label={t('Remove supplier filter')}
                  >
                    ×
                  </button>
                </span>
              )}
              {farmFilter && (
                <span className="exp-filter-chip">
                  {t('Farm')}: {farmFilter}
                  <button
                    type="button"
                    onClick={() => { setFarmFilter(''); setPage(1) }}
                    aria-label={t('Remove farm filter')}
                  >
                    ×
                  </button>
                </span>
              )}
              {cropFilter && (
                <span className="exp-filter-chip">
                  {t('Crop')}: {cropFilter}
                  <button
                    type="button"
                    onClick={() => { setCropFilter(''); setPage(1) }}
                    aria-label={t('Remove crop filter')}
                  >
                    ×
                  </button>
                </span>
              )}
            </div>
          )}

          {/* Registry Table */}
          <div className="exp-table-card">
            <div className="exp-table-wrap">
              <table className="exp-table" aria-label={t('Expense records')}>
                <thead>
                  <tr>
                    <th>{t('Expense No')}</th>
                    <th>{t('Date')}</th>
                    <th>{t('Category')}</th>
                    <th>{t('Description')}</th>
                    <th>{t('Supplier')}</th>
                    <th>{t('Farm & Crop')}</th>
                    <th className="exp-col-amount">{t('Total Expense')}</th>
                    <th className="exp-col-amount">{t('Paid')}</th>
                    <th className="exp-col-amount">{t('Pending')}</th>
                    <th>{t('Status')}</th>
                    <th>{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={11}>
                        <div className="exp-table-empty">
                          <div className="exp-spinner" />
                          <strong>{t('Loading expenses…')}</strong>
                        </div>
                      </td>
                    </tr>
                  ) : loadError && records.length === 0 ? (
                    <tr>
                      <td colSpan={11}>
                        <div className="exp-table-empty">
                          <span className="exp-empty-icon">⚠</span>
                          <strong>{t('Unable to load expense records')}</strong>
                          <p>{safeLoadError}</p>
                          <div className="exp-empty-actions">
                            <button type="button" className="exp-btn exp-btn-primary" onClick={loadExpenses}>{t('Retry Connection')}</button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : records.length === 0 ? (
                    <tr>
                      <td colSpan={11}>
                        <div className="exp-table-empty">
                          <span className="exp-empty-icon">📋</span>
                          <strong>{t('No expense records found')}</strong>
                          <p>
                            {hasAnyFilter
                              ? t('No expense records match your current search or filters.')
                              : t('Add your first expense voucher to start tracking farm and vendor costs.')}
                          </p>
                          <div className="exp-empty-actions">
                            {hasAnyFilter && (
                              <button type="button" className="exp-btn exp-btn-secondary" onClick={resetFilters}>{t('Clear Filters')}</button>
                            )}
                            <button type="button" className="exp-btn exp-btn-primary" onClick={handleAddClick} disabled={busy}>+ {t('Add Expense')}</button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    records.map((rec) => (
                      <tr key={rec.id}>
                        <td className="exp-col-id">{rec.expenseNo || `EXP-${rec.id}`}</td>
                        <td>{rec.expenseDateDisplay || rec.expenseDate}</td>
                        <td>{rec.expenseCategory || '—'}</td>
                        <td className="exp-col-desc" title={rec.description}>{rec.description || '—'}</td>
                        <td>{rec.supplier || '—'}</td>
                        <td>
                          {rec.farm && <div className="exp-cell-farm">{rec.farm}</div>}
                          {rec.crop && <div className="exp-cell-crop">{rec.crop}</div>}
                          {!rec.farm && !rec.crop && '—'}
                        </td>
                        <td className="exp-col-amount">{rec.amountDisplay}</td>
                        <td className="exp-col-amount exp-paid">{rec.amountPaidDisplay}</td>
                        <td className="exp-col-amount exp-pending">{rec.pendingAmountDisplay}</td>
                        <td><StatusBadge status={rec.status} /></td>
                        <td>
                          <div className="exp-actions">
                            <TableActionMenu items={[
                              { label: t('View Detail'), icon: 'view', onClick: () => handleViewClick(rec) },
                              ...(rec.pendingAmount > 0 && rec.status !== 'Cancelled' ? [{ label: t('Record Payment'), icon: 'edit', onClick: () => setPaymentModal(rec) }] : []),
                              { label: t('Edit Expense'), icon: 'edit', onClick: () => handleEditClick(rec) },
                              { label: t('Delete Expense'), icon: 'delete', danger: true, onClick: () => { if (!busy) setDeleteTarget(rec) } },
                            ]} />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="exp-table-footer">
              <span>
                {t('Showing')} <strong>{totalCount > 0 ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, totalCount)}</strong> {t('of')} <strong>{totalCount}</strong> {t('records')}
              </span>
              <div className="exp-pagination">
                <select
                  className="exp-input exp-select"
                  style={{ width: 'auto', marginRight: '8px' }}
                  aria-label={t('Rows per page')}
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}
                >
                  {[5, 10, 20, 50].map((sz) => (
                    <option key={sz} value={sz}>{sz} / {t('page')}</option>
                  ))}
                </select>
                <button type="button" aria-label={t('Previous page')} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>
                {Array.from({ length: Math.min(pageCount, 7) }, (_, i) => {
                  const p = pageCount <= 7 ? i + 1 : Math.max(1, Math.min(pageCount - 6, page - 3)) + i
                  return (
                    <button
                      key={p}
                      type="button"
                      className={page === p ? 'exp-page-active' : ''}
                      onClick={() => setPage(p)}
                    >{p}</button>
                  )
                })}
                <button type="button" aria-label={t('Next page')} disabled={page >= pageCount} onClick={() => setPage(page + 1)}>›</button>
              </div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'reports' && <ReportsSection summary={summary} />}

      {/* Add / Edit Form */}
      {(screen === 'add' || screen === 'edit') && (
        <ExpenseForm
          initialValues={editRecord}
          categories={categories}
          suppliers={suppliers}
          farmers={farmers}
          farms={farms}
          crops={crops}
          accounts={accounts}
          onClose={() => { setScreen('list'); setEditRecord(null) }}
          onSave={handleSave}
          onManageCategories={() => setCategoryManagerOpen(true)}
          busy={busy}
        />
      )}

      {/* View Detail */}
      {viewRecord && (
        <ViewModal
          record={viewRecord}
          onClose={() => setViewRecord(null)}
          onEdit={(rec) => handleEditClick(rec)}
          onRecordPayment={(rec) => setPaymentModal(rec)}
        />
      )}

      {/* Quick Record Payment Modal */}
      {paymentModal && (
        <RecordPaymentModal
          record={paymentModal}
          accounts={accounts}
          busy={busy}
          onClose={() => setPaymentModal(null)}
          onSubmit={(vals) => handleRecordPayment(paymentModal, vals)}
        />
      )}

      {/* Delete Confirm */}
      {deleteTarget && (
        <DeleteDialog
          record={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
          busy={deleteBusy}
        />
      )}

      {/* Category Manager Modal */}
      {categoryManagerOpen && (
        <ExpenseCategoryManagerModal
          onClose={() => setCategoryManagerOpen(false)}
          onCategoriesChanged={refreshCategories}
        />
      )}

      <div className="exp-disclaimer">Expense records • Managed by AGRIMAN API</div>
    </div>
  )
}
