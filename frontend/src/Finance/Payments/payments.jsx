import TableActionMenu from '../../TableActionMenu'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocalization } from '../../LocalizationContext.jsx'
import { downloadBlobFile } from '../financeCsvUtils'
import FinancePageHeader, { DownloadSvgIcon, PlusSvgIcon } from '../FinancePageHeader'
import {
  createPayment,
  deletePayment,
  cancelPayment,
  exportPaymentsCsv,
  formatCurrency,
  formatDate,
  getNextPaymentNo,
  getPaymentById,
  getPaymentReport,
  getPaymentSummary,
  getPaymentVoucher,
  isoToDisplayDate,
  listOutstandingExpenses,
  listOutstandingLoans,
  listOutstandingPurchases,
  listPaymentBankAccounts,
  listPaymentCrops,
  listPaymentFarms,
  listPaymentLabours,
  listPaymentModes,
  listPaymentsPaged,
  listPaymentSuppliers,
  localDate,
  parseDecimal,
  PAYEE_TYPES,
  PAYMENT_MODES,
  PAYMENT_PURPOSES,
  PAYMENT_STATUSES,
  SEASONS,
  updatePayment,
  updatePaymentStatus,
} from './paymentService.js'
import './payments.css'

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_OPTIONS = [
  { value: 'All', label: 'All Statuses' },
  { value: 'Completed', label: 'Completed' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Processing', label: 'Processing' },
  { value: 'Failed', label: 'Failed' },
  { value: 'Cancelled', label: 'Cancelled' },
]
const PAGE_SIZE = 10

const REPORT_TYPES = [
  { key: 'summary', label: 'Payment Summary', icon: '📊' },
  { key: 'by-purpose', label: 'By Purpose / Category', icon: '🏷️' },
  { key: 'by-payee', label: 'By Payee Name', icon: '👥' },
  { key: 'by-payee-type', label: 'By Payee Type', icon: '🏢' },
  { key: 'by-mode', label: 'By Payment Mode', icon: '💳' },
  { key: 'by-farm', label: 'By Farm Allocation', icon: '🌾' },
  { key: 'by-crop', label: 'By Crop Cost', icon: '🌱' },
  { key: 'monthly-outflow', label: 'Monthly Outflow Trend', icon: '📈' },
  { key: 'seasonal-outflow', label: 'Seasonal Outflow', icon: '🌤️' },
  { key: 'pending-disbursements', label: 'Pending Disbursements', icon: '⏳' },
  { key: 'cheques-issued', label: 'Cheques Register', icon: '📑' },
  { key: 'top-disbursements', label: 'Top Disbursements', icon: '🔝' },
]

// ─── Helper: Number to Words (INR) for Voucher ────────────────────────────────

function numberToWordsINR(amount) {
  const absVal = Math.abs(Number(amount) || 0)
  const totalPaise = Math.round(absVal * 100)
  const num = Math.floor(totalPaise / 100)
  const paise = totalPaise % 100

  if (num === 0 && paise === 0) return 'Zero Rupees Only'

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

  function convertBelowThousand(n) {
    let str = ''
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred '
      n %= 100
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + ' '
      n %= 10
    }
    if (n > 0) {
      str += ones[n] + ' '
    }
    return str.trim()
  }

  let words = ''
  if (num > 0) {
    const crore = Math.floor(num / 10000000)
    let rem = num % 10000000

    const lakh = Math.floor(rem / 100000)
    rem = rem % 100000

    const thousand = Math.floor(rem / 1000)
    rem = rem % 1000

    if (crore > 0) words += convertBelowThousand(crore) + ' Crore '
    if (lakh > 0) words += convertBelowThousand(lakh) + ' Lakh '
    if (thousand > 0) words += convertBelowThousand(thousand) + ' Thousand '
    if (rem > 0) words += convertBelowThousand(rem) + ' '
  } else {
    words = 'Zero '
  }

  const rupeePart = `${words.trim()} Rupees`
  if (paise > 0) {
    const paiseWords = convertBelowThousand(paise)
    return `${rupeePart} and ${paiseWords} Paise Only`.replace(/\s+/g, ' ')
  }

  return `${rupeePart} Only`.replace(/\s+/g, ' ')
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }) {
  const { t } = useLocalization()
  const cls = {
    Completed: 'pay-status-completed',
    Pending: 'pay-status-pending',
    Processing: 'pay-status-processing',
    Failed: 'pay-status-failed',
    Cancelled: 'pay-status-cancelled',
  }[status] || 'pay-status-completed'
  return <span className={`pay-status ${cls}`}>{t(status || 'Completed')}</span>
}

// ─── Summary Cards ────────────────────────────────────────────────────────────

function SummaryCards({ summary, loading }) {
  const { t } = useLocalization()
  const cards = [
    { label: 'Total Payments', value: formatCurrency(summary.totalPayments), icon: '₹', hint: `${summary.totalRecords} ${t('registered outflows')}`, color: 'primary' },
    { label: 'Successfully Paid', value: formatCurrency(summary.successfulAmount), icon: '✓', hint: t('Completed settlements'), color: 'success' },
    { label: 'Pending Outflows', value: formatCurrency(summary.pendingAmount), icon: '⏳', hint: t('Pending & in-transit'), color: 'warning' },
    { label: 'This Month', value: formatCurrency(summary.thisMonthAmount), icon: '📅', hint: t('Current month total'), color: 'info' },
  ]
  return (
    <div className="pay-summary">
      {cards.map((card) => (
        <article key={card.label} className={`pay-summary-card pay-card-${card.color}`}>
          <span className="pay-card-icon">{card.icon}</span>
          <div className="pay-card-body">
            <small>{t(card.label).toUpperCase()}</small>
            <strong className={loading ? 'pay-skeleton' : ''}>{loading ? '—' : card.value}</strong>
            <span className="pay-card-hint">{card.hint}</span>
          </div>
        </article>
      ))}
    </div>
  )
}

// ─── Date Range Presets & Interactive Calendar Popup ─────────────────────────

const PAYMENT_DATE_PRESETS = [
  { value: 'all_time', label: 'All Time' },
  { value: 'last_1_month', label: 'Last 1 Month' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'this_month', label: 'This Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'last_year', label: 'Last Year' },
  { value: 'custom', label: 'Custom Range' },
]

const PAY_CAL_WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const PAY_CAL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function formatPayYMD(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function computePayPresetRange(presetKey) {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  const todayStr = formatPayYMD(y, m, d)
  const shiftMonths = (monthsAgo) => {
    const targetMonthStart = new Date(y, m - monthsAgo, 1)
    const lastDayOfTargetMonth = new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth() + 1, 0).getDate()
    return formatPayYMD(targetMonthStart.getFullYear(), targetMonthStart.getMonth(), Math.min(d, lastDayOfTargetMonth))
  }
  switch (presetKey) {
    case 'last_1_month': return { from: shiftMonths(1), to: todayStr }
    case 'last_3_months': return { from: shiftMonths(3), to: todayStr }
    case 'last_6_months': return { from: shiftMonths(6), to: todayStr }
    case 'this_month': return { from: formatPayYMD(y, m, 1), to: todayStr }
    case 'this_year': return { from: formatPayYMD(y, 0, 1), to: todayStr }
    case 'last_year': return { from: formatPayYMD(y - 1, 0, 1), to: formatPayYMD(y - 1, 11, 31) }
    case 'all_time':
    default:
      return { from: '', to: '' }
  }
}

function PaymentDateRangeFilter({ preset, dateFrom, dateTo, onPresetChange, onApplyCustomRange }) {
  const { t } = useLocalization()
  const [menuOpen, setMenuOpen] = useState(false)
  const [calOpen, setCalOpen] = useState(false)
  const [draftFrom, setDraftFrom] = useState(dateFrom || '')
  const [draftTo, setDraftTo] = useState(dateTo || '')
  const [hoverDate, setHoverDate] = useState('')
  const [calError, setCalError] = useState('')
  const containerRef = useRef(null)

  const [todayIso] = useState(() => {
    const now = new Date()
    return formatPayYMD(now.getFullYear(), now.getMonth(), now.getDate())
  })
  const [viewYear, setViewYear] = useState(() => Number((dateFrom || todayIso).slice(0, 4)))
  const [viewMonth, setViewMonth] = useState(() => Number((dateFrom || todayIso).slice(5, 7)) - 1)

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

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
  const calendarCells = []
  for (let i = 0; i < firstWeekday; i += 1) calendarCells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) {
    calendarCells.push({ day, iso: formatPayYMD(viewYear, viewMonth, day) })
  }

  const rangePreviewEnd = draftFrom && !draftTo && hoverDate && hoverDate >= draftFrom ? hoverDate : draftTo
  const selectedPresetObj = PAYMENT_DATE_PRESETS.find((p) => p.value === preset) || PAYMENT_DATE_PRESETS[0]
  const displayLabel = preset === 'custom' && dateFrom
    ? `${isoToDisplayDate(dateFrom)} – ${isoToDisplayDate(dateTo || dateFrom)}`
    : t(selectedPresetObj.label)
  const currentYear = Number(todayIso.slice(0, 4))
  const yearOptions = Array.from({ length: 26 }, (_, idx) => currentYear - 20 + idx)

  return (
    <div className="pay-date-dropdown-wrap" ref={containerRef}>
      <button
        type="button"
        className={`pay-date-trigger ${preset !== 'all_time' ? 'pay-date-trigger-active' : ''}`}
        onClick={() => {
          setCalOpen(false)
          setMenuOpen((o) => !o)
        }}
        aria-haspopup="listbox"
        aria-expanded={menuOpen || calOpen}
        aria-label="Filter by date range"
        title={dateFrom && dateTo ? `${isoToDisplayDate(dateFrom)} – ${isoToDisplayDate(dateTo)}` : displayLabel}
      >
        <svg className="pay-date-trigger-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        <span className="pay-date-trigger-text">{displayLabel}</span>
        <svg className="pay-date-trigger-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {menuOpen && (
        <div className="pay-date-menu" role="listbox" aria-label={t('Date range presets')}>
          {PAYMENT_DATE_PRESETS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={preset === opt.value}
              className={`pay-date-menu-item ${preset === opt.value ? 'active' : ''}`}
              onClick={() => handleSelectPreset(opt)}
            >
              <span>{t(opt.label)}</span>
              {opt.value === 'custom' && <span className="pay-date-menu-hint">{t('Calendar')}</span>}
            </button>
          ))}
        </div>
      )}

      {calOpen && (
        <div className="pay-date-popover" role="dialog" aria-label={t('Select custom date range')}>
          <div className="pay-cal-header">
            <button
              type="button"
              className="pay-cal-nav-btn"
              onClick={() => {
                if (viewMonth === 0) { setViewYear((y) => y - 1); setViewMonth(11) }
                else { setViewMonth((m) => m - 1) }
              }}
              aria-label={t('Previous month')}
            >
              ‹
            </button>
            <div className="pay-cal-month-year">
              <select className="pay-cal-select" value={viewMonth} onChange={(e) => setViewMonth(Number(e.target.value))} aria-label={t('Month')}>
                {PAY_CAL_MONTHS.map((mName, idx) => <option key={mName} value={idx}>{t(mName)}</option>)}
              </select>
              <select className="pay-cal-select" value={viewYear} onChange={(e) => setViewYear(Number(e.target.value))} aria-label={t('Year')}>
                {yearOptions.map((yr) => <option key={yr} value={yr}>{yr}</option>)}
              </select>
            </div>
            <button
              type="button"
              className="pay-cal-nav-btn"
              onClick={() => {
                if (viewMonth === 11) { setViewYear((y) => y + 1); setViewMonth(0) }
                else { setViewMonth((m) => m + 1) }
              }}
              aria-label={t('Next month')}
            >
              ›
            </button>
          </div>

          <div className="pay-cal-selected-bar">
            <div className={`pay-cal-pill ${draftFrom ? 'filled' : ''}`}>
              <small>{t('Start Date')}</small>
              <strong>{draftFrom ? isoToDisplayDate(draftFrom) : 'DD/MM/YYYY'}</strong>
            </div>
            <span className="pay-cal-arrow" aria-hidden="true">→</span>
            <div className={`pay-cal-pill ${draftTo ? 'filled' : ''}`}>
              <small>{t('End Date')}</small>
              <strong>{draftTo ? isoToDisplayDate(draftTo) : 'DD/MM/YYYY'}</strong>
            </div>
          </div>

          <div className="pay-cal-weekdays">
            {PAY_CAL_WEEKDAYS.map((wd) => <span key={wd} className="pay-cal-weekday">{t(wd)}</span>)}
          </div>

          <div className="pay-cal-grid" onMouseLeave={() => setHoverDate('')}>
            {calendarCells.map((cell, idx) => {
              if (!cell) return <span key={`empty-${idx}`} className="pay-cal-empty" />
              const isStart = draftFrom === cell.iso
              const isEnd = draftTo === cell.iso
              const inRange = Boolean(draftFrom && rangePreviewEnd && cell.iso > draftFrom && cell.iso < rangePreviewEnd)
              const isBeforeStart = Boolean(draftFrom && !draftTo && cell.iso < draftFrom)
              const isToday = cell.iso === todayIso
              const cls = [
                'pay-cal-day',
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

          {calError && <p className="pay-cal-error">{calError}</p>}

          <div className="pay-cal-footer">
            <button type="button" className="pay-btn pay-btn-secondary pay-cal-btn" onClick={() => { setCalOpen(false); setCalError('') }}>
              {t('Cancel')}
            </button>
            <button type="button" className="pay-btn pay-btn-primary pay-cal-btn" onClick={handleApply}>
              {t('Apply')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Payment Form (Add / Edit) ────────────────────────────────────────────────

function PaymentForm({
  initialData,
  onSave,
  onCancel,
  saving,
  suppliers = [],
  labours = [],
  bankAccounts = [],
  farms = [],
  crops = [],
  expenses = [],
  loans = [],
  purchases = [],
  paymentModes = PAYMENT_MODES,
}) {
  const { t } = useLocalization()
  const isEdit = Boolean(initialData?.id)
  const bankAccountsRef = useRef(bankAccounts)

  useEffect(() => {
    bankAccountsRef.current = bankAccounts
  }, [bankAccounts])

  const resolveBankAccountKey = (data, accounts = []) => {
    if (data?.bankAccountId) {
      const match = accounts.find((b) => b.accountType === 'bank' && b.id === data.bankAccountId)
      return match?.key || `bank:${data.bankAccountId}`
    }
    if (data?.cashAccountId) {
      const match = accounts.find((b) => b.accountType === 'cash' && b.id === data.cashAccountId)
      return match?.key || `cash:${data.cashAccountId}`
    }
    if (data?.bankAccount) {
      const match = accounts.find((b) => b.name === data.bankAccount)
      return match?.key || data.bankAccount
    }
    return data?.id ? '' : (accounts[0]?.key || accounts[0]?.name || '')
  }

  const buildInitialForm = (data, accounts = []) => ({
    paymentNo: data?.paymentNo || '',
    paymentDate: data?.paymentDate || localDate(),
    purpose: data?.purpose || PAYMENT_PURPOSES[0],
    category: data?.category || '',
    payeeType: data?.payeeType || PAYEE_TYPES[0],
    payeeName: data?.payeeName || '',
    contactInfo: data?.contactInfo || '',
    farm: data?.farm || '',
    fieldParcel: data?.fieldParcel || '',
    crop: data?.crop || '',
    season: data?.season || 'Kharif (Monsoon)',
    refType: data?.refType || 'None',
    refNo: data?.refNo || '',
    originalAmount: data?.originalAmount != null ? String(data.originalAmount) : '',
    outstandingAmount: data?.outstandingAmount != null ? String(data.outstandingAmount) : '',
    amount: data?.amount != null ? String(data.amount) : '',
    additionalCharges: data?.additionalCharges != null ? String(data.additionalCharges) : '0',
    discount: data?.discount != null ? String(data.discount) : '0',
    paymentMode: data?.paymentMode || 'Bank Transfer',
    bankAccount: resolveBankAccountKey(data, accounts),
    transactionRef: data?.transactionRef || '',
    chequeNo: data?.chequeNo || '',
    chequeDate: data?.chequeDate || '',
    remarks: data?.remarks || '',
    status: data?.status || 'Completed',
  })

  const [form, setForm] = useState(() => buildInitialForm(initialData, bankAccounts))

  const [errors, setErrors] = useState({})
  const [customPayeeMode, setCustomPayeeMode] = useState(false)
  const [customRefMode, setCustomRefMode] = useState(false)
  const autoNoRef = useRef('')

  useEffect(() => {
    setForm((prev) => {
      const next = buildInitialForm(initialData, bankAccountsRef.current)
      if (!initialData?.id && prev.paymentNo && !next.paymentNo) {
        next.paymentNo = prev.paymentNo
      }
      return next
    })
    setErrors({})
    setCustomPayeeMode(false)
    setCustomRefMode(false)
  }, [initialData])

  // Auto-fill preview code if adding new
  useEffect(() => {
    if (isEdit) return undefined
    let active = true
    getNextPaymentNo().then((code) => {
      if (!active || !code) return
      autoNoRef.current = code
      setForm((prev) => (prev.paymentNo ? prev : { ...prev, paymentNo: code }))
    })
    return () => { active = false }
  }, [isEdit])

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !saving) onCancel()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [saving, onCancel])

  const calculatedTotal = useMemo(() => {
    const a = Math.max(0, parseDecimal(form.amount))
    const c = Math.max(0, parseDecimal(form.additionalCharges))
    const d = Math.max(0, parseDecimal(form.discount))
    return Math.max(0, Math.round((a + c - d) * 100) / 100)
  }, [form.amount, form.additionalCharges, form.discount])

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  // Handle payee selection helper
  const handlePayeeSelect = (e) => {
    const selectedName = e.target.value
    if (!selectedName) return

    handleChange('payeeName', selectedName)

    if (form.payeeType === 'Supplier / Vendor') {
      const match = suppliers.find((s) => s.name === selectedName)
      if (match?.mobile) handleChange('contactInfo', match.mobile)
    } else if (form.payeeType === 'Employee / Labourer') {
      const match = labours.find((l) => l.name === selectedName)
      if (match?.mobile) handleChange('contactInfo', match.mobile)
    }
  }

  // Handle Expense link helper
  const handleExpenseLink = (e) => {
    const expNo = e.target.value
    handleChange('refNo', expNo)
    if (!expNo) return

    const match = expenses.find((x) => (x.expenseNo || `EXP-${x.id}`) === expNo)
    if (match) {
      handleChange('refType', 'Expense')
      handleChange('originalAmount', String(match.amount || ''))
      const pending = Math.max(0, (match.amount || 0) - (match.amountPaid || 0))
      handleChange('outstandingAmount', String(pending))
      if (!form.amount || parseDecimal(form.amount) === 0) {
        handleChange('amount', String(pending > 0 ? pending : match.amount))
      }
      if (match.supplier && !form.payeeName) {
        handleChange('payeeName', match.supplier)
        handleChange('payeeType', 'Supplier / Vendor')
      }
      if (match.farm && !form.farm) handleChange('farm', match.farm)
      if (match.crop && !form.crop) handleChange('crop', match.crop)
      if (match.expenseCategory && !form.category) handleChange('category', match.expenseCategory)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const errs = {}

    if (!form.paymentNo.trim()) errs.paymentNo = 'Payment number is required.'
    if (!form.paymentDate) errs.paymentDate = 'Payment date is required.'
    if (!form.payeeName.trim()) errs.payeeName = 'Payee name is required.'
    if (!form.purpose.trim()) errs.purpose = 'Purpose is required.'
    if (parseDecimal(form.amount) <= 0) errs.amount = 'Amount must be greater than zero.'
    if (parseDecimal(form.additionalCharges) < 0) errs.additionalCharges = 'Additional charges cannot be negative.'
    if (parseDecimal(form.discount) < 0) errs.discount = 'Discount cannot be negative.'
    if (parseDecimal(form.outstandingAmount) < 0) errs.outstandingAmount = 'Outstanding balance cannot be negative.'
    if (!errs.amount && calculatedTotal <= 0) {
      errs.amount = 'Total net outflow must be greater than zero.'
    }
    if (!form.paymentMode.trim()) errs.paymentMode = 'Payment method is required.'
    if (!form.bankAccount.trim()) errs.bankAccount = 'Bank / Cash account is required.'

    if (form.paymentMode === 'Cheque' && !form.chequeNo.trim()) {
      errs.chequeNo = 'Cheque number is required for Cheque payment mode.'
    }

    const outstanding = parseDecimal(form.outstandingAmount)
    if (form.refType && form.refType !== 'None' && outstanding > 0 && calculatedTotal > outstanding) {
      errs.amount = `Total payment (${formatCurrency(calculatedTotal)}) cannot exceed outstanding balance (${formatCurrency(outstanding)}).`
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }

    const matchedAccount = bankAccounts.find((b) => (b.key || b.name) === form.bankAccount)
    const bankAccountId = matchedAccount
      ? (matchedAccount.accountType === 'bank' ? matchedAccount.id : null)
      : (form.bankAccount.startsWith('bank:')
          ? (Number(form.bankAccount.slice(5)) || null)
          : (form.bankAccount === initialData?.bankAccount ? initialData?.bankAccountId ?? null : null))
    const cashAccountId = matchedAccount
      ? (matchedAccount.accountType === 'cash' ? matchedAccount.id : null)
      : (form.bankAccount.startsWith('cash:')
          ? (Number(form.bankAccount.slice(5)) || null)
          : (form.bankAccount === initialData?.bankAccount ? initialData?.cashAccountId ?? null : null))
    const bankAccountName = matchedAccount
      ? matchedAccount.name
      : (form.bankAccount.startsWith('bank:') || form.bankAccount.startsWith('cash:')
          ? (initialData?.bankAccount || form.bankAccount)
          : form.bankAccount)
    const matchedSupplierId = suppliers.find((s) => s.name === form.payeeName)?.id
    const matchedLabourId = labours.find((l) => l.name === form.payeeName)?.id

    onSave({
      ...form,
      paymentNo: !isEdit && form.paymentNo === autoNoRef.current ? '' : form.paymentNo,
      bankAccount: bankAccountName,
      bankAccountId,
      cashAccountId,
      supplierId: form.payeeType === 'Supplier / Vendor'
        ? (matchedSupplierId ?? (form.payeeName === initialData?.payeeName ? initialData?.supplierId ?? null : null))
        : null,
      labourId: form.payeeType === 'Employee / Labourer'
        ? (matchedLabourId ?? (form.payeeName === initialData?.payeeName ? initialData?.labourId ?? null : null))
        : null,
      totalAmount: calculatedTotal,
    })
  }

  return (
    <div
      className="pay-form-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-form-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onCancel()
      }}
    >
      <div className="pay-form-card">
        <div className="pay-form-header">
          <div>
            <div className="pay-eyebrow">{t('FINANCE')} <span>/</span> {t('PAYMENTS')}</div>
            <h2 id="pay-form-title" className="pay-form-title">
              {isEdit ? t('Edit Payment Record') : t('Record Outgoing Payment')}
            </h2>
            <p className="pay-form-subtitle">
              {t('Settle supplier invoices, disburse labour wages, pay loan EMIs, or record farm operational expenses.')}
            </p>
          </div>
          <button type="button" className="pay-modal-close" onClick={onCancel} disabled={saving} aria-label={t('Close form')}>×</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="pay-form-body">

            {/* SECTION A: Basic Payment Information */}
            <fieldset className="pay-form-section">
              <legend>A. {t('Basic Payment Information')}</legend>
              <div className="pay-form-grid pay-grid-3">
                <div className="pay-field">
                  <label htmlFor="f-paymentNo">{t('Payment Voucher No')} *</label>
                  <input
                    id="f-paymentNo"
                    type="text"
                    className={`pay-input ${errors.paymentNo ? 'pay-input-err' : ''}`}
                    value={form.paymentNo}
                    onChange={(e) => handleChange('paymentNo', e.target.value)}
                    placeholder="PAY-2026-0001"
                    required
                  />
                  {errors.paymentNo && <span className="pay-err-msg">{errors.paymentNo}</span>}
                </div>

                <div className="pay-field">
                  <label htmlFor="f-paymentDate">{t('Payment Date')} *</label>
                  <input
                    id="f-paymentDate"
                    type="date"
                    className={`pay-input ${errors.paymentDate ? 'pay-input-err' : ''}`}
                    value={form.paymentDate}
                    onChange={(e) => handleChange('paymentDate', e.target.value)}
                    required
                  />
                  {errors.paymentDate && <span className="pay-err-msg">{errors.paymentDate}</span>}
                </div>

                <div className="pay-field">
                  <label htmlFor="f-purpose">{t('Payment Purpose')} *</label>
                  <select
                    id="f-purpose"
                    className={`pay-input pay-select ${errors.purpose ? 'pay-input-err' : ''}`}
                    value={form.purpose}
                    onChange={(e) => {
                      handleChange('purpose', e.target.value)
                      if (!form.category) handleChange('category', e.target.value)
                    }}
                    required
                  >
                    {PAYMENT_PURPOSES.map((p) => (
                      <option key={p} value={p}>{t(p)}</option>
                    ))}
                  </select>
                  {errors.purpose && <span className="pay-err-msg">{errors.purpose}</span>}
                </div>
              </div>
            </fieldset>

            {/* SECTION B: Payee Information */}
            <fieldset className="pay-form-section">
              <legend>B. {t('Payee Details')}</legend>
              <div className="pay-form-grid pay-grid-3">
                <div className="pay-field">
                  <label htmlFor="f-payeeType">{t('Payee Type')} *</label>
                  <select
                    id="f-payeeType"
                    className="pay-input pay-select"
                    value={form.payeeType}
                    onChange={(e) => {
                      handleChange('payeeType', e.target.value)
                      handleChange('payeeName', '')
                      handleChange('contactInfo', '')
                      setCustomPayeeMode(false)
                    }}
                  >
                    {PAYEE_TYPES.map((pt) => (
                      <option key={pt} value={pt}>{t(pt)}</option>
                    ))}
                  </select>
                </div>

                <div className="pay-field">
                  <label htmlFor="f-payeeName">{t('Payee Name')} *</label>
                  {((form.payeeType === 'Supplier / Vendor' && suppliers.length > 0) ||
                    (form.payeeType === 'Employee / Labourer' && labours.length > 0)) &&
                  !customPayeeMode &&
                  (!form.payeeName ||
                    (form.payeeType === 'Supplier / Vendor'
                      ? suppliers.some((s) => s.name === form.payeeName)
                      : labours.some((l) => l.name === form.payeeName))) ? (
                    <select
                      id="f-payeeName"
                      className={`pay-input ${errors.payeeName ? 'pay-input-err' : ''}`}
                      value={form.payeeName || ''}
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setCustomPayeeMode(true)
                          handleChange('payeeName', '')
                          return
                        }
                        handlePayeeSelect(e)
                      }}
                      required
                    >
                      <option value="">
                        {form.payeeType === 'Supplier / Vendor' ? t('Select Supplier...') : t('Select Labourer...')}
                      </option>
                      {(form.payeeType === 'Supplier / Vendor' ? suppliers : labours).map((item) => (
                        <option key={item.id ?? item.name} value={item.name}>
                          {item.name}
                        </option>
                      ))}
                      <option value="__custom__">+ {t('Enter custom payee name')}</option>
                    </select>
                  ) : (
                    <>
                      <input
                        id="f-payeeName"
                        type="text"
                        className={`pay-input ${errors.payeeName ? 'pay-input-err' : ''}`}
                        value={form.payeeName}
                        onChange={(e) => handleChange('payeeName', e.target.value)}
                        placeholder={t('Enter payee name')}
                        required
                      />
                      {((form.payeeType === 'Supplier / Vendor' && suppliers.length > 0) ||
                        (form.payeeType === 'Employee / Labourer' && labours.length > 0)) && (
                        <button
                          type="button"
                          className="pay-field-hint"
                          style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, color: 'var(--pay-primary)', cursor: 'pointer', textDecoration: 'underline' }}
                          onClick={() => {
                            setCustomPayeeMode(false)
                            handleChange('payeeName', '')
                          }}
                        >
                          ← {t('Choose from list')}
                        </button>
                      )}
                    </>
                  )}
                  {errors.payeeName && <span className="pay-err-msg">{errors.payeeName}</span>}
                </div>

                <div className="pay-field">
                  <label htmlFor="f-contactInfo">{t('Contact / Phone Number')}</label>
                  <input
                    id="f-contactInfo"
                    type="text"
                    className="pay-input"
                    value={form.contactInfo}
                    onChange={(e) => handleChange('contactInfo', e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
              </div>
            </fieldset>

            {/* SECTION C: Agricultural Allocation */}
            <fieldset className="pay-form-section">
              <legend>C. {t('Agricultural Context & Allocation')}</legend>
              <div className="pay-form-grid pay-grid-4">
                <div className="pay-field">
                  <label htmlFor="f-farm">{t('Farm / Location')}</label>
                  <select
                    id="f-farm"
                    className="pay-input pay-select"
                    value={form.farm}
                    onChange={(e) => handleChange('farm', e.target.value)}
                  >
                    <option value="">{t('Select Farm...')}</option>
                    {farms.map((f) => (
                      <option key={f.id ?? f.name} value={f.name}>{f.name}</option>
                    ))}
                    {form.farm && !farms.some((f) => f.name === form.farm) && (
                      <option value={form.farm}>{form.farm}</option>
                    )}
                  </select>
                </div>

                <div className="pay-field">
                  <label htmlFor="f-fieldParcel">{t('Field Parcel / Block')}</label>
                  <input
                    id="f-fieldParcel"
                    type="text"
                    className="pay-input"
                    value={form.fieldParcel}
                    onChange={(e) => handleChange('fieldParcel', e.target.value)}
                    placeholder="Plot A, Greenhouse 1"
                  />
                </div>

                <div className="pay-field">
                  <label htmlFor="f-crop">{t('Crop')}</label>
                  <select
                    id="f-crop"
                    className="pay-input pay-select"
                    value={form.crop}
                    onChange={(e) => handleChange('crop', e.target.value)}
                  >
                    <option value="">{t('Select Crop...')}</option>
                    {crops.map((c) => (
                      <option key={c.id ?? c.name} value={c.name}>{c.name}</option>
                    ))}
                    {form.crop && !crops.some((c) => c.name === form.crop) && (
                      <option value={form.crop}>{form.crop}</option>
                    )}
                  </select>
                </div>

                <div className="pay-field">
                  <label htmlFor="f-season">{t('Season')}</label>
                  <select
                    id="f-season"
                    className="pay-input pay-select"
                    value={form.season}
                    onChange={(e) => handleChange('season', e.target.value)}
                  >
                    <option value="">{t('None / General')}</option>
                    {SEASONS.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                  </select>
                </div>
              </div>
            </fieldset>

            {/* SECTION D: Allocation & Reference Linking */}
            <fieldset className="pay-form-section">
              <legend>D. {t('Reference & Bill Allocation')}</legend>
              <div className="pay-form-grid pay-grid-3">
                <div className="pay-field">
                  <label htmlFor="f-refType">{t('Reference Type')}</label>
                  <select
                    id="f-refType"
                    className="pay-input pay-select"
                    value={form.refType}
                    onChange={(e) => {
                      handleChange('refType', e.target.value)
                      handleChange('refNo', '')
                      handleChange('originalAmount', '')
                      handleChange('outstandingAmount', '')
                      setCustomRefMode(false)
                    }}
                  >
                    <option value="None">{t('Direct Outflow (No Prior Bill)')}</option>
                    <option value="Expense">{t('Expense Bill Settle')}</option>
                    <option value="Loan">{t('Loan Installment / EMI')}</option>
                    <option value="Invoice">{t('Purchase Invoice')}</option>
                    <option value="Advance">{t('Advance Disbursement')}</option>
                  </select>
                </div>

                <div className="pay-field">
                  <label htmlFor="f-refNo">{t('Reference / Bill / Loan No')}</label>
                  {form.refType === 'Expense' &&
                  expenses.length > 0 &&
                  !customRefMode &&
                  (!form.refNo || expenses.some((x) => (x.expenseNo || `EXP-${x.id}`) === form.refNo)) ? (
                    <select
                      id="f-refNo"
                      className="pay-input pay-select"
                      value={form.refNo || ''}
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setCustomRefMode(true)
                          handleChange('refNo', '')
                          return
                        }
                        handleExpenseLink(e)
                      }}
                    >
                      <option value="">{t('Link Expense...')}</option>
                      {expenses.map((x) => (
                        <option key={x.id} value={x.expenseNo || `EXP-${x.id}`}>
                          {x.expenseNo || `EXP-${x.id}`} - {x.supplier || x.expenseCategory} ({formatCurrency(x.amount)})
                        </option>
                      ))}
                      <option value="__custom__">+ {t('Enter reference manually')}</option>
                    </select>
                  ) : form.refType === 'Loan' &&
                    loans.length > 0 &&
                    !customRefMode &&
                    (!form.refNo || loans.some((l) => (l.loanNo || l.loanCode || `LOAN-${l.id}`) === form.refNo)) ? (
                    <select
                      id="f-refNo"
                      className="pay-input pay-select"
                      value={form.refNo || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        if (val === '__custom__') {
                          setCustomRefMode(true)
                          handleChange('refNo', '')
                          return
                        }
                        const loan = loans.find((l) => (l.loanNo || l.loanCode || `LOAN-${l.id}`) === val)
                        if (loan) {
                          const bal = Number(loan.outstandingBalance ?? loan.remainingAmount ?? loan.emiAmount ?? loan.amount ?? 0)
                          setForm((prev) => ({
                            ...prev,
                            refNo: val,
                            originalAmount: String(loan.principalAmount ?? loan.amount ?? bal),
                            outstandingAmount: String(bal),
                            amount: String(loan.emiAmount ?? bal),
                            payeeName: loan.lenderName || loan.bankName || prev.payeeName,
                            purpose: 'Loan Repayment (Principal & Interest)',
                          }))
                        } else {
                          handleChange('refNo', val)
                        }
                      }}
                    >
                      <option value="">{t('Link Loan...')}</option>
                      {loans.map((l) => {
                        const code = l.loanNo || l.loanCode || `LOAN-${l.id}`
                        const bal = l.outstandingBalance ?? l.remainingAmount ?? l.emiAmount ?? l.amount ?? 0
                        return (
                          <option key={l.id} value={code}>
                            {code} - {l.lenderName || l.bankName || l.purpose || 'Loan'} ({formatCurrency(bal)})
                          </option>
                        )
                      })}
                      <option value="__custom__">+ {t('Enter reference manually')}</option>
                    </select>
                  ) : form.refType === 'Invoice' &&
                    purchases.length > 0 &&
                    !customRefMode &&
                    (!form.refNo || purchases.some((p) => (p.invoiceNo || p.purchaseNo || `PUR-${p.id}`) === form.refNo)) ? (
                    <select
                      id="f-refNo"
                      className="pay-input pay-select"
                      value={form.refNo || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        if (val === '__custom__') {
                          setCustomRefMode(true)
                          handleChange('refNo', '')
                          return
                        }
                        const pur = purchases.find((p) => (p.invoiceNo || p.purchaseNo || `PUR-${p.id}`) === val)
                        if (pur) {
                          const bal = Number(pur.balanceAmount ?? pur.outstandingAmount ?? pur.totalAmount ?? pur.amount ?? 0)
                          setForm((prev) => ({
                            ...prev,
                            refNo: val,
                            originalAmount: String(pur.totalAmount ?? pur.amount ?? bal),
                            outstandingAmount: String(bal),
                            amount: String(bal),
                            payeeName: pur.supplierName || pur.supplier || prev.payeeName,
                          }))
                        } else {
                          handleChange('refNo', val)
                        }
                      }}
                    >
                      <option value="">{t('Link Purchase Invoice...')}</option>
                      {purchases.map((p) => {
                        const code = p.invoiceNo || p.purchaseNo || `PUR-${p.id}`
                        const bal = p.balanceAmount ?? p.outstandingAmount ?? p.totalAmount ?? p.amount ?? 0
                        return (
                          <option key={p.id} value={code}>
                            {code} - {p.supplierName || p.supplier || 'Supplier'} ({formatCurrency(bal)})
                          </option>
                        )
                      })}
                      <option value="__custom__">+ {t('Enter reference manually')}</option>
                    </select>
                  ) : (
                    <>
                      <input
                        id="f-refNo"
                        type="text"
                        className="pay-input"
                        value={form.refNo}
                        onChange={(e) => handleChange('refNo', e.target.value)}
                        placeholder="e.g. EXP-2026-0098"
                      />
                      {((form.refType === 'Expense' && expenses.length > 0) ||
                        (form.refType === 'Loan' && loans.length > 0) ||
                        (form.refType === 'Invoice' && purchases.length > 0)) && (
                        <button
                          type="button"
                          className="pay-field-hint"
                          style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, color: 'var(--pay-primary)', cursor: 'pointer', textDecoration: 'underline' }}
                          onClick={() => {
                            setCustomRefMode(false)
                            handleChange('refNo', '')
                          }}
                        >
                          ← {t('Choose from list')}
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="pay-field">
                  <label htmlFor="f-outstandingAmount">{t('Outstanding Balance')} (₹)</label>
                  <input
                    id="f-outstandingAmount"
                    type="number"
                    step="0.01"
                    min="0"
                    className={`pay-input ${errors.outstandingAmount ? 'pay-input-err' : ''}`}
                    value={form.outstandingAmount}
                    onChange={(e) => handleChange('outstandingAmount', e.target.value)}
                    placeholder="0.00"
                  />
                  {errors.outstandingAmount && <span className="pay-err-msg">{errors.outstandingAmount}</span>}
                </div>
              </div>
            </fieldset>

            {/* SECTION E: Amount Details & Real-Time Calculation */}
            <fieldset className="pay-form-section">
              <legend>E. {t('Amount Details & Calculations')}</legend>
              <div className="pay-form-grid pay-grid-4">
                <div className="pay-field">
                  <label htmlFor="f-amount">{t('Base Payment Amount')} (₹) *</label>
                  <input
                    id="f-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    className={`pay-input pay-amount-highlight ${errors.amount ? 'pay-input-err' : ''}`}
                    value={form.amount}
                    onChange={(e) => handleChange('amount', e.target.value)}
                    placeholder="0.00"
                    required
                  />
                  {errors.amount && <span className="pay-err-msg">{errors.amount}</span>}
                </div>

                <div className="pay-field">
                  <label htmlFor="f-additionalCharges">{t('Additional Charges')} (₹)</label>
                  <input
                    id="f-additionalCharges"
                    type="number"
                    step="0.01"
                    min="0"
                    className={`pay-input ${errors.additionalCharges ? 'pay-input-err' : ''}`}
                    value={form.additionalCharges}
                    onChange={(e) => handleChange('additionalCharges', e.target.value)}
                    placeholder="0.00"
                  />
                  {errors.additionalCharges && <span className="pay-err-msg">{errors.additionalCharges}</span>}
                  <small className="pay-field-hint">{t('e.g. Bank fees, delivery')}</small>
                </div>

                <div className="pay-field">
                  <label htmlFor="f-discount">{t('Discount / Rebate')} (₹)</label>
                  <input
                    id="f-discount"
                    type="number"
                    step="0.01"
                    min="0"
                    className={`pay-input ${errors.discount ? 'pay-input-err' : ''}`}
                    value={form.discount}
                    onChange={(e) => handleChange('discount', e.target.value)}
                    placeholder="0.00"
                  />
                  {errors.discount && <span className="pay-err-msg">{errors.discount}</span>}
                  <small className="pay-field-hint">{t('Supplier cash concession')}</small>
                </div>

                <div className="pay-field">
                  <label>{t('Total Net Outflow')} (₹)</label>
                  <div className="pay-total-computed-box">
                    <strong>{formatCurrency(calculatedTotal)}</strong>
                    <span className="pay-formula-caption">= {t('Base')} + {t('Charges')} - {t('Rebate')}</span>
                  </div>
                </div>
              </div>
            </fieldset>

            {/* SECTION F: Payment Method & Banking */}
            <fieldset className="pay-form-section">
              <legend>F. {t('Payment Method & Banking')}</legend>
              <div className="pay-form-grid pay-grid-3">
                <div className="pay-field">
                  <label htmlFor="f-paymentMode">{t('Payment Mode')} *</label>
                  <select
                    id="f-paymentMode"
                    className="pay-input pay-select"
                    value={form.paymentMode}
                    onChange={(e) => handleChange('paymentMode', e.target.value)}
                    required
                  >
                    {paymentModes.map((m) => (
                      <option key={m} value={m}>{t(m)}</option>
                    ))}
                  </select>
                </div>

                <div className="pay-field">
                  <label htmlFor="f-bankAccount">{t('Paid From (Bank / Cash Account)')} *</label>
                  <select
                    id="f-bankAccount"
                    className={`pay-input pay-select ${errors.bankAccount ? 'pay-input-err' : ''}`}
                    value={form.bankAccount}
                    onChange={(e) => handleChange('bankAccount', e.target.value)}
                    required
                  >
                    <option value="">{t('Select Bank / Cash Account...')}</option>
                    {bankAccounts.map((b) => (
                      <option key={b.key || b.id || b.name} value={b.key || b.name}>
                        {b.accountType === 'cash' ? `${b.name} (${t('Cash')})` : b.name}
                      </option>
                    ))}
                    {form.bankAccount && !bankAccounts.some((b) => (b.key || b.name) === form.bankAccount) && (
                      <option value={form.bankAccount}>
                        {initialData?.bankAccount && (form.bankAccount === `bank:${initialData?.bankAccountId}` || form.bankAccount === `cash:${initialData?.cashAccountId}`)
                          ? initialData.bankAccount
                          : form.bankAccount}
                      </option>
                    )}
                  </select>
                  {errors.bankAccount && <span className="pay-err-msg">{errors.bankAccount}</span>}
                </div>

                <div className="pay-field">
                  <label htmlFor="f-transactionRef">{t('Transaction / UTR / Reference No')}</label>
                  <input
                    id="f-transactionRef"
                    type="text"
                    className="pay-input"
                    value={form.transactionRef}
                    onChange={(e) => handleChange('transactionRef', e.target.value)}
                    placeholder="UTR-091334812"
                  />
                </div>
              </div>

              {/* Conditional Cheque Fields */}
              {form.paymentMode === 'Cheque' && (
                <div className="pay-form-grid pay-grid-2 pay-cheque-highlight">
                  <div className="pay-field">
                    <label htmlFor="f-chequeNo">{t('Cheque Number')} *</label>
                    <input
                      id="f-chequeNo"
                      type="text"
                      className={`pay-input ${errors.chequeNo ? 'pay-input-err' : ''}`}
                      value={form.chequeNo}
                      onChange={(e) => handleChange('chequeNo', e.target.value)}
                      placeholder="e.g. CHQ-882190"
                      required
                    />
                    {errors.chequeNo && <span className="pay-err-msg">{errors.chequeNo}</span>}
                  </div>
                  <div className="pay-field">
                    <label htmlFor="f-chequeDate">{t('Cheque Issue / Due Date')}</label>
                    <input
                      id="f-chequeDate"
                      type="date"
                      className="pay-input"
                      value={form.chequeDate}
                      onChange={(e) => handleChange('chequeDate', e.target.value)}
                    />
                  </div>
                </div>
              )}
            </fieldset>

            {/* SECTION G: Supporting Details & Status */}
            <fieldset className="pay-form-section">
              <legend>G. {t('Status & Supporting Remarks')}</legend>
              <div className="pay-form-grid pay-grid-2">
                <div className="pay-field">
                  <label htmlFor="f-status">{t('Payment Status')} *</label>
                  <select
                    id="f-status"
                    className="pay-input pay-select"
                    value={form.status}
                    onChange={(e) => handleChange('status', e.target.value)}
                  >
                    {PAYMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>{t(st)}</option>
                    ))}
                  </select>
                </div>

                <div className="pay-field">
                  <label htmlFor="f-remarks">{t('Remarks & Notes')}</label>
                  <input
                    id="f-remarks"
                    type="text"
                    className="pay-input"
                    value={form.remarks}
                    onChange={(e) => handleChange('remarks', e.target.value)}
                    placeholder={t('Specific remarks, delivery details, or terms')}
                  />
                </div>
              </div>
            </fieldset>

          </div>

          <div className="pay-form-footer">
            <span className="pay-form-footnote">
              * {t('Required fields. Completed disbursements directly update agricultural financial ledgers.')}
            </span>
            <div className="pay-form-actions">
              <button type="button" className="pay-btn pay-btn-secondary" onClick={onCancel} disabled={saving}>
                {t('Cancel')}
              </button>
              <button type="submit" className="pay-btn pay-btn-primary" disabled={saving}>
                {saving ? t('Saving...') : isEdit ? t('Update Payment Record') : t('Save & Record Payment')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── View Payment Modal ───────────────────────────────────────────────────────

function ViewPaymentModal({ record, onClose, onPrintVoucher, onEdit }) {
  const { t } = useLocalization()
  useEffect(() => {
    if (!record) return undefined
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [record, onClose])

  if (!record) return null

  return (
    <div
      className="pay-form-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-view-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="pay-modal-box pay-view-card">
        <div className="pay-form-header">
          <div>
            <div className="pay-eyebrow">{t('FINANCE')} <span>/</span> {t('PAYMENT SPECIFICATION')}</div>
            <h2 id="pay-view-title" className="pay-form-title">{t('Payment Voucher')}: {record.paymentNo}</h2>
            <p className="pay-form-subtitle">{t('Registered transaction dated')} {record.paymentDateDisplay || record.paymentDate}</p>
          </div>
          <button type="button" className="pay-modal-close" onClick={onClose} aria-label={t('Close view')}>×</button>
        </div>

        <div className="pay-modal-body pay-view-body">
          <div className="pay-view-top-bar">
            <div>
              <span className="pay-view-label">{t('TRANSACTION STATUS')}</span>
              <div style={{ marginTop: '4px' }}><StatusBadge status={record.status} /></div>
            </div>
            <div className="pay-view-amount-callout">
              <span className="pay-view-label">{t('TOTAL DISBURSED AMOUNT')}</span>
              <strong className="pay-amount-lg">{record.totalAmountDisplay || formatCurrency(record.totalAmount)}</strong>
            </div>
          </div>

          <div className="pay-view-specs-grid">
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Payment Date')}</span>
              <span className="pay-spec-val">{record.paymentDateDisplay || record.paymentDate}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Payment Purpose')}</span>
              <span className="pay-spec-val">{t(record.purpose)}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Category')}</span>
              <span className="pay-spec-val">{record.category || '—'}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Payee Type')}</span>
              <span className="pay-spec-val">{t(record.payeeType)}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Payee Name')}</span>
              <span className="pay-spec-val"><strong>{record.payeeName}</strong></span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Contact Number')}</span>
              <span className="pay-spec-val">{record.contactInfo || '—'}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Farm Location')}</span>
              <span className="pay-spec-val">{record.farm || '—'} {record.fieldParcel ? `(${record.fieldParcel})` : ''}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Crop & Season')}</span>
              <span className="pay-spec-val">{record.crop || '—'} {record.season ? `(${record.season})` : ''}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Reference Linked')}</span>
              <span className="pay-spec-val">{record.refType !== 'None' ? `${t(record.refType)}: ${record.refNo || '—'}` : t('Direct Payment')}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Payment Mode')}</span>
              <span className="pay-spec-val">{t(record.paymentMode)}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Paid From Account')}</span>
              <span className="pay-spec-val">{record.bankAccount}</span>
            </div>
            <div className="pay-spec-item">
              <span className="pay-spec-title">{t('Transaction / UTR Ref')}</span>
              <span className="pay-spec-val">{record.transactionRef || '—'}</span>
            </div>
            {record.chequeNo && (
              <>
                <div className="pay-spec-item">
                  <span className="pay-spec-title">{t('Cheque Number')}</span>
                  <span className="pay-spec-val">{record.chequeNo}</span>
                </div>
                <div className="pay-spec-item">
                  <span className="pay-spec-title">{t('Cheque Date')}</span>
                  <span className="pay-spec-val">{formatDate(record.chequeDate) || '—'}</span>
                </div>
              </>
            )}
          </div>

          {/* Amount Breakdown Table */}
          <div className="pay-view-breakdown-card">
            <h4>{t('Payment Breakdown')}</h4>
            <div className="pay-breakdown-row">
              <span>{t('Base Paid Amount')}:</span>
              <strong>{formatCurrency(record.amount)}</strong>
            </div>
            {record.additionalCharges > 0 && (
              <div className="pay-breakdown-row">
                <span>{t('Additional Bank / Delivery Charges')}:</span>
                <span>+ {formatCurrency(record.additionalCharges)}</span>
              </div>
            )}
            {record.discount > 0 && (
              <div className="pay-breakdown-row">
                <span>{t('Discount / Concession')}:</span>
                <span>- {formatCurrency(record.discount)}</span>
              </div>
            )}
            <div className="pay-breakdown-row pay-breakdown-total">
              <span>{t('Net Outflow')}:</span>
              <strong>{record.totalAmountDisplay || formatCurrency(record.totalAmount)}</strong>
            </div>
          </div>

          {record.remarks && (
            <div className="pay-view-remarks">
              <span className="pay-spec-title">{t('Remarks & Notes')}:</span>
              <p>{record.remarks}</p>
            </div>
          )}
        </div>

        <div className="pay-form-footer">
          <div className="pay-view-voucher-btn-wrap">
            <button
              type="button"
              className="pay-btn pay-btn-secondary"
              onClick={() => {
                onClose()
                onPrintVoucher(record)
              }}
            >
              🖨️ {t('View & Print Voucher')}
            </button>
          </div>
          <div className="pay-form-actions">
            <button type="button" className="pay-btn pay-btn-secondary" onClick={onClose}>{t('Close')}</button>
            <button
              type="button"
              className="pay-btn pay-btn-primary"
              onClick={() => {
                onClose()
                onEdit(record)
              }}
            >
              {t('Edit Payment')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Printable Voucher Modal ──────────────────────────────────────────────────

function PrintableVoucherModal({ record, onClose }) {
  const { t } = useLocalization()
  const [voucherState, setVoucherState] = useState({ id: null, data: null })

  useEffect(() => {
    if (!record) return undefined
    let active = true
    if (record.id != null) {
      getPaymentVoucher(record.id)
        .then((data) => {
          if (active && data) setVoucherState({ id: record.id, data })
        })
        .catch(() => {
          // Fallback to local record & numberToWordsINR
        })
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEsc)
    return () => {
      active = false
      document.removeEventListener('keydown', handleEsc)
    }
  }, [record, onClose])

  if (!record) return null

  const handlePrint = () => {
    window.print()
  }

  const voucherData = voucherState.id === record.id ? voucherState.data : null
  const amountInWords = voucherData?.amountInWords || voucherData?.totalAmountInWords || numberToWordsINR(record.totalAmount)
  const statusLabel = record.status || 'Completed'
  const statusKey = statusLabel.toLowerCase()
  const hasAdditional = record.additionalCharges > 0
  let rowNo = 1

  return (
    <div
      className="pay-form-overlay pay-print-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voucher-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="pay-voucher-container">
        {/* Screen Controls Header */}
        <div className="pay-voucher-actions-bar no-print">
          <div>
            <strong>{t('Payment Voucher Preview')}</strong>
            <span style={{ marginLeft: '12px', fontSize: '13px', color: '#657269' }}>
              {t('Official AGRIMAN agricultural disbursement receipt')}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="pay-btn pay-btn-primary" onClick={handlePrint}>
              🖨️ {t('Print Voucher')}
            </button>
            <button type="button" className="pay-btn pay-btn-secondary" onClick={onClose}>
              {t('Close')}
            </button>
          </div>
        </div>

        {/* Paper Document */}
        <div className="pay-voucher-paper">
          {/* Header */}
          <div className="pay-voucher-header">
            <div className="pay-voucher-logo-area">
              <span className="pay-voucher-logo">🌾 AGRIMAN</span>
              <small>{t('FARM FINANCIAL MANAGEMENT SYSTEM')}</small>
            </div>
            <div className="pay-voucher-title-area">
              <h1 id="voucher-title">{t('PAYMENT VOUCHER')}</h1>
              <div className={`pay-voucher-badge pay-voucher-badge-${statusKey}`}>{t(statusLabel).toUpperCase()}</div>
            </div>
          </div>

          <div className="pay-voucher-meta-grid">
            <div className="pay-voucher-meta-cell">
              <span className="pay-v-label">{t('Voucher No')}:</span>
              <strong className="pay-v-val">{record.paymentNo}</strong>
            </div>
            <div className="pay-voucher-meta-cell">
              <span className="pay-v-label">{t('Payment Date')}:</span>
              <strong className="pay-v-val">{record.paymentDateDisplay || record.paymentDate}</strong>
            </div>
            <div className="pay-voucher-meta-cell">
              <span className="pay-v-label">{t('Payment Mode')}:</span>
              <strong className="pay-v-val">{t(record.paymentMode)}</strong>
            </div>
            <div className="pay-voucher-meta-cell">
              <span className="pay-v-label">{t('Bank / Account')}:</span>
              <strong className="pay-v-val">{record.bankAccount}</strong>
            </div>
          </div>

          {/* Payee Box */}
          <div className="pay-voucher-section">
            <div className="pay-voucher-box">
              <div className="pay-v-row">
                <span className="pay-v-label">{t('Paid To')}:</span>
                <strong className="pay-v-name">{record.payeeName}</strong>
                <span className="pay-v-pill">{t(record.payeeType)}</span>
              </div>
              {record.contactInfo && (
                <div className="pay-v-row">
                  <span className="pay-v-label">{t('Contact No')}:</span>
                  <span>{record.contactInfo}</span>
                </div>
              )}
              {record.farm && (
                <div className="pay-v-row">
                  <span className="pay-v-label">{t('Farm & Crop')}:</span>
                  <span>{record.farm} {record.fieldParcel ? `[${record.fieldParcel}]` : ''} {record.crop ? `• ${record.crop}` : ''} {record.season ? `(${record.season})` : ''}</span>
                </div>
              )}
            </div>
          </div>

          {/* Transaction Ledger Table */}
          <div className="pay-voucher-section">
            <table className="pay-voucher-table">
              <thead>
                <tr>
                  <th>{t('S.No')}</th>
                  <th>{t('Purpose / Description')}</th>
                  <th>{t('Reference / Bill No')}</th>
                  <th style={{ textAlign: 'right' }}>{t('Amount')} (₹)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>1</td>
                  <td>
                    <strong>{t(record.purpose)}</strong>
                    {record.category && <div style={{ fontSize: '11px', color: '#555' }}>{t('Category')}: {record.category}</div>}
                    {record.remarks && <div style={{ fontSize: '11px', color: '#666', fontStyle: 'italic' }}>{t('Notes')}: {record.remarks}</div>}
                  </td>
                  <td>{record.refType !== 'None' ? `${t(record.refType)}: ${record.refNo || '—'}` : t('Direct Disbursement')}</td>
                  <td style={{ textAlign: 'right' }}>{formatCurrency(record.amount)}</td>
                </tr>
                {hasAdditional && (
                  <tr>
                    <td>{++rowNo}</td>
                    <td>{t('Additional Delivery / Bank Charges')}</td>
                    <td>—</td>
                    <td style={{ textAlign: 'right' }}>{formatCurrency(record.additionalCharges)}</td>
                  </tr>
                )}
                {record.discount > 0 && (
                  <tr>
                    <td>{++rowNo}</td>
                    <td>{t('Discount / Supplier Concession')}</td>
                    <td>—</td>
                    <td style={{ textAlign: 'right', color: '#c0392b' }}>- {formatCurrency(record.discount)}</td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan="3" style={{ textAlign: 'right' }}>{t('TOTAL AMOUNT PAID')}:</th>
                  <th style={{ textAlign: 'right', fontSize: '15px' }}>{record.totalAmountDisplay || formatCurrency(record.totalAmount)}</th>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Amount in words */}
          <div className="pay-voucher-words-box">
            <span className="pay-v-label">{t('Amount in Words')}:</span>
            <strong className="pay-words-text">{amountInWords}</strong>
          </div>

          {/* Payment & Banking Verification */}
          <div className="pay-voucher-bank-strip">
            <div>
              <span className="pay-v-label">{t('Transaction / UTR Ref')}:</span>
              <span>{record.transactionRef || 'N/A'}</span>
            </div>
            {record.chequeNo && (
              <div>
                <span className="pay-v-label">{t('Cheque Details')}:</span>
                <span>{record.chequeNo} ({t('Dated')}: {formatDate(record.chequeDate) || 'N/A'})</span>
              </div>
            )}
            <div>
              <span className="pay-v-label">{t('Disbursement Type')}:</span>
              <span>{t('Agricultural Expenditure')}</span>
            </div>
          </div>

          {/* Signature Grid */}
          <div className="pay-voucher-signatures">
            <div className="pay-sig-block">
              <div className="pay-sig-line"></div>
              <span>{t('Prepared By (Accountant / Farmer)')}</span>
            </div>
            <div className="pay-sig-block">
              <div className="pay-sig-line"></div>
              <span>{t('Verified / Approved By')}</span>
            </div>
            <div className="pay-sig-block">
              <div className="pay-sig-line"></div>
              <span>{t("Receiver's Signature / Stamp")}</span>
            </div>
          </div>

          {/* Footer note */}
          <div className="pay-voucher-footer">
            <small>{t('This is a computer-generated voucher from AGRIMAN Farm Financial Management System.')}</small>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Delete Confirmation Modal ────────────────────────────────────────────────

function DeleteDialog({ record, onConfirm, onCancel, busy }) {
  const { t } = useLocalization()
  useEffect(() => {
    if (!record) return undefined
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [record, busy, onCancel])

  if (!record) return null
  return (
    <div
      className="pay-form-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-del-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
    >
      <div className="pay-modal-box pay-del-card">
        <h3 id="pay-del-title" style={{ margin: '0 0 10px', color: '#c0392b' }}>{t('Delete Payment Record?')}</h3>
        <p style={{ margin: '0 0 16px', color: 'var(--pay-text-muted)', fontSize: '13.5px', lineHeight: '1.5' }}>
          {t('Are you sure you want to permanently delete payment')} <strong>{record.paymentNo}</strong> {t('for')}{' '}
          <strong>{record.payeeName}</strong> ({formatCurrency(record.totalAmount)})? {t('This action cannot be undone.')}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="pay-btn pay-btn-secondary" onClick={onCancel} disabled={busy}>
            {t('Cancel')}
          </button>
          <button type="button" className="pay-btn pay-btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? t('Deleting...') : t('Delete Permanently')}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Cancel Payment Modal ─────────────────────────────────────────────────────

function CancelDialog({ record, onConfirm, onCancel, busy }) {
  const { t } = useLocalization()
  const [reason, setReason] = useState('Payment cancelled or reversed')

  useEffect(() => {
    if (!record) return undefined
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [record, busy, onCancel])

  if (!record) return null

  return (
    <div
      className="pay-form-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-cancel-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
    >
      <div className="pay-modal-box pay-del-card">
        <h3 id="pay-cancel-title" style={{ margin: '0 0 10px', color: '#b45309' }}>{t('Cancel Payment Transaction?')}</h3>
        <p style={{ margin: '0 0 12px', color: 'var(--pay-text-muted)', fontSize: '13.5px', lineHeight: '1.5' }}>
          {t('Mark payment')} <strong>{record.paymentNo}</strong> ({formatCurrency(record.totalAmount)}) {t('as Cancelled.')}
          {' '}{t('This will exclude the amount from successful outflows while retaining the audit trail.')}
        </p>
        <div className="pay-field" style={{ marginBottom: '16px' }}>
          <label htmlFor="cancel-reason">{t('Cancellation Reason')}</label>
          <input
            id="cancel-reason"
            type="text"
            className="pay-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('e.g. Cheque bounced, duplicate entry, incorrect amount')}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="pay-btn pay-btn-secondary" onClick={onCancel} disabled={busy}>
            {t('Dismiss')}
          </button>
          <button type="button" className="pay-btn pay-btn-warning" onClick={() => onConfirm(reason)} disabled={busy}>
            {busy ? t('Cancelling...') : t('Confirm Cancellation')}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Reports & Analytics Section ──────────────────────────────────────────────

function ReportsSection({ filters = {}, refreshTrigger = 0, onError }) {
  const { t } = useLocalization()
  const [selectedReport, setSelectedReport] = useState('summary')
  const [report, setReport] = useState({ isGrouped: false, groups: [], items: [], totalCount: 0, grandTotal: 0 })
  const [loadingReport, setLoadingReport] = useState(false)
  const [reportError, setReportError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [reportRefreshKey, setReportRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setLoadingReport(true)
      setReportError('')
      getPaymentReport(selectedReport, filters)
        .then((res) => {
          if (!active) return
          setReport({
            isGrouped: Boolean(res?.isGrouped),
            groups: Array.isArray(res?.groups) ? res.groups : [],
            items: Array.isArray(res?.items) ? res.items : [],
            totalCount: Number(res?.totalCount ?? 0),
            grandTotal: Number(res?.grandTotal ?? 0),
          })
        })
        .catch((err) => {
          if (!active) return
          setReportError(err?.friendlyMessage || err?.message || 'Unable to load payment report from the server.')
          setReport({ isGrouped: false, groups: [], items: [], totalCount: 0, grandTotal: 0 })
        })
        .finally(() => {
          if (active) setLoadingReport(false)
        })
    })
    return () => { active = false }
  }, [selectedReport, filters, reportRefreshKey, refreshTrigger])

  const exportCSV = async () => {
    setExporting(true)
    try {
      const blob = await exportPaymentsCsv({ ...filters, reportType: selectedReport })
      downloadBlobFile(blob, `payments_${selectedReport}_${localDate()}.csv`)
    } catch (err) {
      onError?.(err?.message || 'Unable to export payment report CSV from the server.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="pay-reports-container">
      <aside className="pay-reports-sidebar">
        <h3>{t('Report Category')}</h3>
        <nav className="pay-reports-nav">
          {REPORT_TYPES.map((rt) => (
            <button
              key={rt.key}
              type="button"
              className={`pay-report-nav-item ${selectedReport === rt.key ? 'active' : ''}`}
              onClick={() => setSelectedReport(rt.key)}
            >
              <span>{rt.icon}</span>
              <span>{t(rt.label)}</span>
            </button>
          ))}
        </nav>
      </aside>

      <section className="pay-reports-content">
        <div className="pay-report-top">
          <div>
            <h2>{t(REPORT_TYPES.find((r) => r.key === selectedReport)?.label || '')}</h2>
            <p>{t('Authoritative server-aggregated analysis across recorded disbursements.')}</p>
          </div>
          <button type="button" className="pay-btn pay-btn-secondary" onClick={exportCSV} disabled={exporting}>
            {exporting ? t('Exporting…') : `⬇ ${t('Export Report CSV')}`}
          </button>
        </div>

        {reportError && (
          <div className="pay-error-banner">
            <span>⚠ {reportError}</span>
            <button type="button" className="pay-error-retry-btn" onClick={() => setReportRefreshKey((k) => k + 1)}>{t('Retry')}</button>
          </div>
        )}

        {!loadingReport && !reportError && (
          <div className="pay-report-summary-strip">
            <span>{t('Total Records')}: <strong>{report.totalCount}</strong></span>
            <span>{t('Grand Total')}: <strong>{formatCurrency(report.grandTotal)}</strong></span>
          </div>
        )}

        {!reportError && (
        <div className="pay-table-card">
          {loadingReport ? (
            <div className="pay-empty-state" style={{ padding: '48px 16px' }}>{t('Loading report from backend…')}</div>
          ) : (
          <table className="pay-table pay-reports-table">
            {report.isGrouped ? (
              <>
                <thead>
                  <tr>
                    <th>{t('Category / Entity')}</th>
                    <th>{t('Transactions')}</th>
                    <th className="pay-col-amount">{t('Total Outflow Amount')}</th>
                    <th className="pay-col-amount">{t('% of Total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.groups.length === 0 ? (
                    <tr><td colSpan={4} className="pay-empty-cell"><div className="pay-empty-state">{t('No grouped report data found.')}</div></td></tr>
                  ) : report.groups.map((row, idx) => (
                    <tr key={idx}>
                      <td><strong>{row.label}</strong></td>
                      <td>{row.count} {t('payments')}</td>
                      <td className="pay-col-amount"><strong>{formatCurrency(row.totalAmount ?? row.total ?? 0)}</strong></td>
                      <td className="pay-col-amount">{Number(row.sharePercent ?? 0).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr>
                    <th>{t('Payment No')}</th>
                    <th>{t('Date')}</th>
                    <th>{t('Payee')}</th>
                    <th>{t('Purpose')}</th>
                    <th>{t('Farm / Crop')}</th>
                    <th className="pay-col-amount">{t('Amount')}</th>
                    <th>{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.items.length === 0 ? (
                    <tr><td colSpan={7} className="pay-empty-cell"><div className="pay-empty-state">{t('No records found for this report.')}</div></td></tr>
                  ) : report.items.map((r) => (
                    <tr key={r.id}>
                      <td className="pay-col-id">{r.paymentNo}</td>
                      <td>{r.paymentDateDisplay || r.paymentDate}</td>
                      <td>{r.payeeName}</td>
                      <td>{t(r.purpose)}</td>
                      <td>{r.farm ? `${r.farm} ${r.crop ? `(${r.crop})` : ''}` : '—'}</td>
                      <td className="pay-col-amount"><strong>{r.totalAmountDisplay || formatCurrency(r.totalAmount)}</strong></td>
                      <td><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
          )}
        </div>
        )}
      </section>
    </div>
  )
}

// ─── Main Payments Component ──────────────────────────────────────────────────

export default function Payments() {
  const { t } = useLocalization()
  // Data State
  const [records, setRecords] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [labours, setLabours] = useState([])
  const [bankAccounts, setBankAccounts] = useState([])
  const [farms, setFarms] = useState([])
  const [crops, setCrops] = useState([])
  const [expenses, setExpenses] = useState([])
  const [loans, setLoans] = useState([])
  const [purchases, setPurchases] = useState([])
  const [paymentModes, setPaymentModes] = useState(PAYMENT_MODES)
  const [serverTotalCount, setServerTotalCount] = useState(0)
  const [isServerPaged, setIsServerPaged] = useState(false)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)

  // Filters State
  const [activeTab, setActiveTab] = useState('registry') // 'registry' | 'reports'
  const [statusFilter, setStatusFilter] = useState('All')
  const [search, setSearch] = useState('')
  const [datePreset, setDatePreset] = useState('all_time')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [purposeFilter, setPurposeFilter] = useState('All Purposes')
  const [payeeTypeFilter, setPayeeTypeFilter] = useState('All Payees')
  const [modeFilter, setModeFilter] = useState('All Modes')
  const [farmFilter, setFarmFilter] = useState('')
  const [cropFilter, setCropFilter] = useState('')
  const [seasonFilter, setSeasonFilter] = useState('')
  const [showMoreFilters, setShowMoreFilters] = useState(false)

  // Pagination & Sorting
  const [sortBy, setSortBy] = useState('paymentDate')
  const [sortDir, setSortDir] = useState('desc')
  const [page, setPage] = useState(1)

  // Modals & Screens
  const [screen, setScreen] = useState('list') // 'list' | 'add' | 'edit'
  const [editRecord, setEditRecord] = useState(null)
  const [viewRecord, setViewRecord] = useState(null)
  const [voucherRecord, setVoucherRecord] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [cancelTarget, setCancelTarget] = useState(null)

  // Toast
  const [toast, setToast] = useState({ msg: '', type: 'success' })
  const toastTimer = useRef(null)

  const showToast = useCallback((msg, type = 'success') => {
    clearTimeout(toastTimer.current)
    setToast({ msg, type })
    toastTimer.current = setTimeout(() => setToast({ msg: '', type: 'success' }), 3200)
  }, [])

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  // ─── Load Reference Data ─────────────────────────────────────────────────────
  useEffect(() => {
    let active = true
    Promise.all([
      listPaymentSuppliers(),
      listPaymentLabours(),
      listPaymentBankAccounts(),
      listPaymentFarms(),
      listPaymentCrops(),
      listOutstandingExpenses(),
      listOutstandingLoans(),
      listOutstandingPurchases(),
      listPaymentModes(),
    ]).then(([sList, lList, bList, fList, cList, eList, lnList, purList, mList]) => {
      if (!active) return
      setSuppliers(sList)
      setLabours(lList)
      setBankAccounts(bList)
      setFarms(fList)
      setCrops(cList)
      setExpenses(eList)
      setLoans(lnList)
      setPurchases(purList)
      setPaymentModes(mList)
    }).catch((err) => {
      if (active) console.warn('[Payments Ref] Error loading references:', err)
    })
    return () => { active = false }
  }, [])

  const [summary, setSummary] = useState({ totalRecords: 0, totalPayments: 0, successfulAmount: 0, pendingAmount: 0, thisMonthAmount: 0 })
  const [dataVersion, setDataVersion] = useState(0)

  const [debouncedSearch, setDebouncedSearch] = useState(search)
  const fetchSeqRef = useRef(0)
  const [exportingCsv, setExportingCsv] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  const queryFilters = useMemo(() => ({
    status: statusFilter,
    search: debouncedSearch,
    startDate: dateFrom,
    endDate: dateTo,
    purpose: purposeFilter,
    payeeType: payeeTypeFilter,
    paymentMode: modeFilter,
    farm: farmFilter,
    crop: cropFilter,
    season: seasonFilter,
    page,
    pageSize: PAGE_SIZE,
    sortBy,
    sortDescending: sortDir === 'desc',
  }), [statusFilter, debouncedSearch, dateFrom, dateTo, purposeFilter, payeeTypeFilter, modeFilter, farmFilter, cropFilter, seasonFilter, page, sortBy, sortDir])

  // ─── Fetch Payments & Summary ────────────────────────────────────────────────
  const fetchPayments = useCallback(async () => {
    const reqId = ++fetchSeqRef.current
    setLoading(true)
    setLoadError('')
    try {
      const [pagedData, summaryData] = await Promise.all([
        listPaymentsPaged(queryFilters),
        getPaymentSummary(queryFilters),
      ])
      if (reqId !== fetchSeqRef.current) return
      setRecords(pagedData.items)
      setServerTotalCount(pagedData.totalCount)
      setIsServerPaged(pagedData.isServerPaged)
      setSummary({
        totalRecords: Number(summaryData?.totalRecords ?? 0),
        totalPayments: Number(summaryData?.totalPayments ?? 0),
        successfulAmount: Number(summaryData?.successfulAmount ?? 0),
        pendingAmount: Number(summaryData?.pendingAmount ?? 0),
        thisMonthAmount: Number(summaryData?.thisMonthAmount ?? 0),
      })
    } catch (err) {
      if (reqId !== fetchSeqRef.current) return
      console.error('[Payments Fetch] Error:', err)
      setLoadError(err?.message || 'Unable to load payments from the server. Please check your connection and retry.')
      setRecords([])
      setSummary({ totalRecords: 0, totalPayments: 0, successfulAmount: 0, pendingAmount: 0, thisMonthAmount: 0 })
    } finally {
      if (reqId === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [queryFilters])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) fetchPayments()
    })
    return () => { active = false }
  }, [fetchPayments])

  // Date Preset & Reset Filters
  const handleDatePresetChange = (nextPreset) => {
    setDatePreset(nextPreset)
    const { from, to } = computePayPresetRange(nextPreset)
    setDateFrom(from)
    setDateTo(to)
    setPage(1)
  }

  const handleApplyCustomRange = (from, to) => {
    setDatePreset('custom')
    setDateFrom(from)
    setDateTo(to)
    setPage(1)
  }

  const resetFilters = () => {
    setStatusFilter('All')
    setSearch('')
    setDatePreset('all_time')
    setDateFrom('')
    setDateTo('')
    setPurposeFilter('All Purposes')
    setPayeeTypeFilter('All Payees')
    setModeFilter('All Modes')
    setFarmFilter('')
    setCropFilter('')
    setSeasonFilter('')
    setPage(1)
  }

  const advancedFilterCount = [
    purposeFilter !== 'All Purposes' ? purposeFilter : '',
    payeeTypeFilter !== 'All Payees' ? payeeTypeFilter : '',
    modeFilter !== 'All Modes' ? modeFilter : '',
    farmFilter,
    cropFilter,
    seasonFilter,
  ].filter(Boolean).length

  const safeLoadError = loadError && /ERR_NGROK|ngrok|Failed to fetch|NetworkError|ECONNREFUSED|502|503/i.test(loadError)
    ? 'Unable to connect to the Payments service right now. Please check your connection and try again.'
    : loadError

  // Filter Active Count Helper
  const hasActiveFilters = Boolean(
    statusFilter !== 'All' ||
    search ||
    dateFrom ||
    dateTo ||
    purposeFilter !== 'All Purposes' ||
    payeeTypeFilter !== 'All Payees' ||
    modeFilter !== 'All Modes' ||
    Boolean(farmFilter) ||
    Boolean(cropFilter) ||
    Boolean(seasonFilter)
  )

  // Sorting & Pagination Slice (client-side fallback when backend returns flat array)
  const sortedRecords = useMemo(() => {
    if (isServerPaged) return records
    const arr = [...records]
    arr.sort((a, b) => {
      let cmp = 0
      if (sortBy === 'totalAmount') {
        cmp = Number(a.totalAmount || 0) - Number(b.totalAmount || 0)
      } else if (sortBy === 'paymentNo') {
        cmp = String(a.paymentNo || '').localeCompare(String(b.paymentNo || ''))
      } else {
        cmp = String(a.paymentDate || '').localeCompare(String(b.paymentDate || ''))
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
    return arr
  }, [records, sortBy, sortDir, isServerPaged])

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(col)
      setSortDir(col === 'paymentDate' ? 'desc' : 'asc')
    }
    setPage(1)
  }

  const totalRecords = isServerPaged ? serverTotalCount : sortedRecords.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginatedRecords = useMemo(() => {
    if (isServerPaged) return sortedRecords
    const start = (currentPage - 1) * PAGE_SIZE
    return sortedRecords.slice(start, start + PAGE_SIZE)
  }, [sortedRecords, currentPage, isServerPaged])

  // ─── Handlers ────────────────────────────────────────────────────────────────

  const handleAddClick = () => {
    setEditRecord(null)
    setScreen('add')
  }

  const handleViewClick = async (rec) => {
    setViewRecord(rec)
    if (rec?.id != null) {
      try {
        const fresh = await getPaymentById(rec.id)
        setViewRecord(fresh)
      } catch {
        // Fallback to row record
      }
    }
  }

  const handleEditClick = async (rec) => {
    let target = rec
    if (rec?.id != null) {
      try {
        target = await getPaymentById(rec.id)
      } catch {
        // Fallback to row record
      }
    }
    setEditRecord(target)
    setScreen('edit')
  }

  const handleQuickStatusChange = useCallback(async (rec, nextStatus) => {
    setBusy(true)
    try {
      await updatePaymentStatus(rec.id, nextStatus)
      showToast(`Payment ${rec.paymentNo} marked as ${nextStatus}.`)
      await fetchPayments()
      setDataVersion((v) => v + 1)
    } catch (err) {
      showToast(err?.message || 'Failed to update payment status.', 'error')
    } finally {
      setBusy(false)
    }
  }, [fetchPayments, showToast])

  const handleSavePayment = async (formValues) => {
    setBusy(true)
    try {
      if (editRecord?.id) {
        const saved = await updatePayment(editRecord.id, { ...editRecord, ...formValues, paymentType: formValues.purpose })
        showToast(`Payment ${saved.paymentNo || formValues.paymentNo} updated successfully!`)
      } else {
        const saved = await createPayment(formValues, records)
        showToast(`Payment ${saved.paymentNo || formValues.paymentNo} recorded successfully!`)
      }
      setScreen('list')
      setEditRecord(null)
      setDataVersion((v) => v + 1)
      fetchPayments()
    } catch (err) {
      showToast(err.message || 'Error saving payment', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await deletePayment(deleteTarget.id)
      showToast(`Payment ${deleteTarget.paymentNo} deleted.`)
      setDeleteTarget(null)
      setDataVersion((v) => v + 1)
      fetchPayments()
    } catch (err) {
      showToast(err.message || 'Error deleting payment', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleCancelConfirm = async (reason) => {
    if (!cancelTarget) return
    setBusy(true)
    try {
      await cancelPayment(cancelTarget.id, reason)
      showToast(`Payment ${cancelTarget.paymentNo} marked as Cancelled.`)
      setCancelTarget(null)
      setDataVersion((v) => v + 1)
      fetchPayments()
    } catch (err) {
      showToast(err.message || 'Error cancelling payment', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportCSV = async () => {
    setExportingCsv(true)
    try {
      const blob = await exportPaymentsCsv(queryFilters)
      downloadBlobFile(blob, `payments_export_${localDate()}.csv`)
    } catch (err) {
      showToast(err?.message || 'Unable to export payments CSV from the server.', 'error')
    } finally {
      setExportingCsv(false)
    }
  }

  return (
    <div className="payments-page">
      {/* Toast Notification */}
      {toast.msg && (
        <div className={`pay-toast ${toast.type === 'error' ? 'pay-toast-error' : ''}`} role="status">
          <span>{toast.type === 'error' ? '✗' : '✓'}</span>
          {toast.msg}
          <button type="button" onClick={() => setToast({ msg: '', type: 'success' })} aria-label="Dismiss">×</button>
        </div>
      )}

      {/* Page Header */}
      <FinancePageHeader
        moduleKey="payments"
        breadcrumb={t('Payments Management')}
        title={t('Payments Management')}
        description={t('Manage outgoing payments, supplier settlements, labour wages, loan repayments, and printable payment vouchers.')}
        actions={
          <>
            <button type="button" className="fin-btn-secondary" onClick={handleExportCSV} disabled={exportingCsv}>
              <DownloadSvgIcon />
              {exportingCsv ? t('Exporting...') : t('Export CSV')}
            </button>
            <button type="button" className="fin-btn-primary" onClick={handleAddClick} disabled={busy}>
              <PlusSvgIcon />
              {t('Record Payment')}
            </button>
          </>
        }
      />

      {/* Module Tabs Switcher */}
      <div className="pay-module-tabs">
        <button
          type="button"
          className={`pay-module-tab-btn ${activeTab === 'registry' ? 'active' : ''}`}
          onClick={() => setActiveTab('registry')}
        >
          📋 {t('Payment Registry & Ledger')}
        </button>
        <button
          type="button"
          className={`pay-module-tab-btn ${activeTab === 'reports' ? 'active' : ''}`}
          onClick={() => setActiveTab('reports')}
        >
          📊 {t('Reports & Outflow Analytics')}
        </button>
      </div>

      {activeTab === 'registry' && (
        <>
          {/* Summary Cards */}
          <SummaryCards summary={summary} loading={loading} />

          {/* Load Error Banner */}
          {loadError && (
            <div className="pay-error-banner" role="alert">
              <span>⚠ {safeLoadError}</span>
              <button type="button" className="pay-error-retry-btn" onClick={fetchPayments}>{t('Retry')}</button>
            </div>
          )}

          {/* Compact Primary Filter Toolbar */}
          <div className="pay-toolbar">
            {/* 1. Search Payments */}
            <div className="pay-search-wrap">
              <span className="pay-search-icon" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                className="pay-input pay-search-input"
                placeholder={t('Search Payments...')}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                aria-label={t('Search payment records')}
              />
            </div>

            {/* 2. Date Range Dropdown + Calendar */}
            <PaymentDateRangeFilter
              preset={datePreset}
              dateFrom={dateFrom}
              dateTo={dateTo}
              onPresetChange={handleDatePresetChange}
              onApplyCustomRange={handleApplyCustomRange}
            />

            {/* 3. Status Dropdown */}
            <div className="pay-select-wrap">
              <select
                className="pay-input pay-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setPage(1)
                }}
                aria-label={t('Filter by payment status')}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{t(opt.label)}</option>
                ))}
              </select>
            </div>

            {/* 4. More Filters */}
            <button
              type="button"
              className={`pay-more-filters-btn ${showMoreFilters || advancedFilterCount > 0 ? 'active' : ''}`}
              onClick={() => setShowMoreFilters((v) => !v)}
              aria-expanded={showMoreFilters}
            >
              <span>{t('More Filters')}</span>
              {advancedFilterCount > 0 && <span className="pay-filter-count">{advancedFilterCount}</span>}
            </button>

            {/* 5. Reset Filters Button */}
            <button
              type="button"
              className="pay-reset-btn"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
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

          {/* Expandable More Filters Panel */}
          {showMoreFilters && (
            <div className="pay-advanced-filters">
              <div className="pay-advanced-field">
                <label htmlFor="pay-purpose-filter">{t('Payment Purpose')}</label>
                <select
                  id="pay-purpose-filter"
                  className="pay-input pay-select"
                  value={purposeFilter}
                  onChange={(e) => {
                    setPurposeFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="All Purposes">{t('All Purposes')}</option>
                  {PAYMENT_PURPOSES.map((p) => (
                    <option key={p} value={p}>{t(p)}</option>
                  ))}
                </select>
              </div>
              <div className="pay-advanced-field">
                <label htmlFor="pay-payee-filter">{t('Payee')}</label>
                <select
                  id="pay-payee-filter"
                  className="pay-input pay-select"
                  value={payeeTypeFilter}
                  onChange={(e) => {
                    setPayeeTypeFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="All Payees">{t('All Payees')}</option>
                  {PAYEE_TYPES.map((pt) => (
                    <option key={pt} value={pt}>{t(pt)}</option>
                  ))}
                </select>
              </div>
              <div className="pay-advanced-field">
                <label htmlFor="pay-mode-filter">{t('Payment Mode')}</label>
                <select
                  id="pay-mode-filter"
                  className="pay-input pay-select"
                  value={modeFilter}
                  onChange={(e) => {
                    setModeFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="All Modes">{t('All Modes')}</option>
                  {paymentModes.map((m) => (
                    <option key={m} value={m}>{t(m)}</option>
                  ))}
                </select>
              </div>
              <div className="pay-advanced-field">
                <label htmlFor="pay-farm-filter">{t('Farm')}</label>
                <select
                  id="pay-farm-filter"
                  className="pay-input pay-select"
                  value={farmFilter}
                  onChange={(e) => {
                    setFarmFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="">{t('All Farms')}</option>
                  {farms.map((f) => (
                    <option key={f.id ?? f.name} value={f.name}>{f.name}</option>
                  ))}
                </select>
              </div>
              <div className="pay-advanced-field">
                <label htmlFor="pay-crop-filter">{t('Crop')}</label>
                <select
                  id="pay-crop-filter"
                  className="pay-input pay-select"
                  value={cropFilter}
                  onChange={(e) => {
                    setCropFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="">{t('All Crops')}</option>
                  {crops.map((c) => (
                    <option key={c.id ?? c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="pay-advanced-field">
                <label htmlFor="pay-season-filter">{t('Season')}</label>
                <select
                  id="pay-season-filter"
                  className="pay-input pay-select"
                  value={seasonFilter}
                  onChange={(e) => {
                    setSeasonFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="">{t('All Seasons')}</option>
                  {SEASONS.map((s) => (
                    <option key={s} value={s}>{t(s)}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Active Advanced Filter Chips */}
          {advancedFilterCount > 0 && (
            <div className="pay-active-chips">
              {purposeFilter !== 'All Purposes' && (
                <span className="pay-filter-chip">
                  {t('Purpose')}: {t(purposeFilter)}
                  <button type="button" onClick={() => { setPurposeFilter('All Purposes'); setPage(1) }} aria-label={t('Clear purpose filter')}>×</button>
                </span>
              )}
              {payeeTypeFilter !== 'All Payees' && (
                <span className="pay-filter-chip">
                  {t('Payee')}: {t(payeeTypeFilter)}
                  <button type="button" onClick={() => { setPayeeTypeFilter('All Payees'); setPage(1) }} aria-label={t('Clear payee filter')}>×</button>
                </span>
              )}
              {modeFilter !== 'All Modes' && (
                <span className="pay-filter-chip">
                  {t('Mode')}: {t(modeFilter)}
                  <button type="button" onClick={() => { setModeFilter('All Modes'); setPage(1) }} aria-label={t('Clear mode filter')}>×</button>
                </span>
              )}
              {farmFilter && (
                <span className="pay-filter-chip">
                  {t('Farm')}: {farmFilter}
                  <button type="button" onClick={() => { setFarmFilter(''); setPage(1) }} aria-label={t('Clear farm filter')}>×</button>
                </span>
              )}
              {cropFilter && (
                <span className="pay-filter-chip">
                  {t('Crop')}: {cropFilter}
                  <button type="button" onClick={() => { setCropFilter(''); setPage(1) }} aria-label={t('Clear crop filter')}>×</button>
                </span>
              )}
              {seasonFilter && (
                <span className="pay-filter-chip">
                  {t('Season')}: {t(seasonFilter)}
                  <button type="button" onClick={() => { setSeasonFilter(''); setPage(1) }} aria-label={t('Clear season filter')}>×</button>
                </span>
              )}
            </div>
          )}

          {/* Payment Registry Table */}
          <div className="pay-table-card">
            <div className="pay-table-wrap">
              <table className="pay-table" aria-label={t('Payments registry table')}>
                <thead>
                  <tr>
                    <th onClick={() => toggleSort('paymentNo')} style={{ cursor: 'pointer' }}>
                      {t('Payment No')} {sortBy === 'paymentNo' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    <th onClick={() => toggleSort('paymentDate')} style={{ cursor: 'pointer' }}>
                      {t('Date')} {sortBy === 'paymentDate' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    <th>{t('Purpose / Category')}</th>
                    <th>{t('Payee')}</th>
                    <th>{t('Reference')}</th>
                    <th className="pay-col-amount" onClick={() => toggleSort('totalAmount')} style={{ cursor: 'pointer' }}>
                      {t('Amount')} {sortBy === 'totalAmount' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    <th>{t('Mode & Account')}</th>
                    <th>{t('Txn / Cheque Ref')}</th>
                    <th>{t('Status')}</th>
                    <th>{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="10" className="pay-empty-cell">
                        <div className="pay-loading-spinner">{t('Loading payments...')}</div>
                      </td>
                    </tr>
                  ) : loadError && records.length === 0 ? (
                    <tr>
                      <td colSpan="10" className="pay-empty-cell">
                        <div className="pay-empty-state">
                          <strong>{t('Unable to load payment records')}</strong>
                          <p>{safeLoadError}</p>
                          <div className="pay-empty-actions">
                            <button type="button" className="pay-btn pay-btn-primary" onClick={fetchPayments}>
                              {t('Retry Connection')}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedRecords.length === 0 ? (
                    <tr>
                      <td colSpan="10" className="pay-empty-cell">
                        <div className="pay-empty-state">
                          <strong>{t('No payment records found')}</strong>
                          <p>
                            {hasActiveFilters
                              ? t('No payment records match your current search or filters.')
                              : t('Record your first outgoing payment to track supplier, labour, and farm settlements.')}
                          </p>
                          <div className="pay-empty-actions">
                            {hasActiveFilters && (
                              <button type="button" className="pay-btn pay-btn-secondary" onClick={resetFilters}>
                                {t('Clear All Filters')}
                              </button>
                            )}
                            <button type="button" className="pay-btn pay-btn-primary" onClick={handleAddClick} disabled={busy}>
                              + {t('Record Payment')}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedRecords.map((rec) => (
                      <tr key={rec.id}>
                        <td className="pay-col-id">
                          <strong>{rec.paymentNo}</strong>
                        </td>
                        <td>{rec.paymentDateDisplay || rec.paymentDate}</td>
                        <td>
                          <div className="pay-purpose-cell">
                            <strong>{t(rec.purpose)}</strong>
                            {rec.category && <small>{rec.category}</small>}
                          </div>
                        </td>
                        <td>
                          <div className="payee-cell">
                            <strong>{rec.payeeName}</strong>
                            <small>{t(rec.payeeType)}</small>
                          </div>
                        </td>
                        <td>
                          {rec.refType !== 'None' && rec.refNo ? (
                            <span className="pay-ref-pill">{t(rec.refType)}: {rec.refNo}</span>
                          ) : (
                            <span className="pay-muted">—</span>
                          )}
                        </td>
                        <td className="pay-col-amount">
                          <strong className="pay-amount-text">{rec.totalAmountDisplay || formatCurrency(rec.totalAmount)}</strong>
                        </td>
                        <td>
                          <div className="pay-mode-cell">
                            <span>{t(rec.paymentMode)}</span>
                            <small>{rec.bankAccount}</small>
                          </div>
                        </td>
                        <td>
                          <div className="pay-ref-cell">
                            {rec.transactionRef && <span>{rec.transactionRef}</span>}
                            {rec.chequeNo && <small>CHQ: {rec.chequeNo}</small>}
                            {!rec.transactionRef && !rec.chequeNo && <span className="pay-muted">—</span>}
                          </div>
                        </td>
                        <td><StatusBadge status={rec.status} /></td>
                        <td>
                          <div className="pay-actions">
                            <TableActionMenu items={[
                              { label: t('View Details'), icon: 'view', onClick: () => handleViewClick(rec) },
                              { label: t('Print Voucher'), icon: 'pay', onClick: () => setVoucherRecord(rec) },
                              { label: t('Edit Payment'), icon: 'edit', onClick: () => handleEditClick(rec) },
                              rec.status !== 'Completed' ? { label: t('Mark Completed'), icon: 'pay', onClick: () => handleQuickStatusChange(rec, 'Completed') } : null,
                              rec.status !== 'Pending' && rec.status !== 'Cancelled' ? { label: t('Mark Pending'), icon: 'edit', onClick: () => handleQuickStatusChange(rec, 'Pending') } : null,
                              rec.status !== 'Cancelled' ? {
                                label: t('Cancel Payment'),
                                icon: 'delete',
                                danger: true,
                                onClick: () => setCancelTarget(rec),
                              } : null,
                              { label: t('Delete Record'), icon: 'delete', danger: true, onClick: () => setDeleteTarget(rec) },
                            ].filter(Boolean)} />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="pay-table-footer">
              <span>
                {t('Showing')} <strong>{totalRecords > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, totalRecords)}</strong> {t('of')} <strong>{totalRecords}</strong> {t('disbursements')}
              </span>
              <div className="pay-pagination">
                <button type="button" aria-label={t('Previous page')} disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>‹</button>
                {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                  const p = totalPages <= 7 ? i + 1 : Math.max(1, Math.min(totalPages - 6, currentPage - 3)) + i
                  return (
                    <button
                      key={p}
                      type="button"
                      className={currentPage === p ? 'pay-page-active' : ''}
                      onClick={() => setPage(p)}
                    >
                      {p}
                    </button>
                  )
                })}
                <button type="button" aria-label={t('Next page')} disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>›</button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Reports Section View */}
      {activeTab === 'reports' && <ReportsSection filters={queryFilters} refreshTrigger={dataVersion} onError={(msg) => showToast(msg, 'error')} />}

      {/* Add / Edit Form Modal */}
      {(screen === 'add' || screen === 'edit') && (
        <PaymentForm
          initialData={editRecord}
          onSave={handleSavePayment}
          onCancel={() => {
            setScreen('list')
            setEditRecord(null)
          }}
          saving={busy}
          suppliers={suppliers}
          labours={labours}
          bankAccounts={bankAccounts}
          farms={farms}
          crops={crops}
          expenses={expenses}
          loans={loans}
          purchases={purchases}
          paymentModes={paymentModes}
        />
      )}

      {/* View Modal */}
      {viewRecord && (
        <ViewPaymentModal
          record={viewRecord}
          onClose={() => setViewRecord(null)}
          onPrintVoucher={(rec) => setVoucherRecord(rec)}
          onEdit={(rec) => handleEditClick(rec)}
        />
      )}

      {/* Printable Voucher Modal */}
      {voucherRecord && (
        <PrintableVoucherModal
          record={voucherRecord}
          onClose={() => setVoucherRecord(null)}
        />
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <DeleteDialog
          record={deleteTarget}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteTarget(null)}
          busy={busy}
        />
      )}

      {/* Cancel Payment Dialog */}
      {cancelTarget && (
        <CancelDialog
          record={cancelTarget}
          onConfirm={handleCancelConfirm}
          onCancel={() => setCancelTarget(null)}
          busy={busy}
        />
      )}
    </div>
  )
}
