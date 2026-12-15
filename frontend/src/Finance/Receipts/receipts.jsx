import TableActionMenu from '../../TableActionMenu'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocalization } from '../../LocalizationContext.jsx'
import { downloadBlobFile } from '../financeCsvUtils'
import FinancePageHeader, { DownloadSvgIcon, PlusSvgIcon } from '../FinancePageHeader'
import {
  createReceipt,
  deleteReceipt,
  cancelReceipt,
  exportReceiptsCsv,
  formatCurrency,
  formatDate,
  getNextReceiptNo,
  getReceiptById,
  getReceiptReport,
  getReceiptSummary,
  getReceiptVoucher,
  getSalesReceivablesTotal,
  isoToDisplayDate,
  listCollectionModes,
  listOutstandingIncomes,
  listOutstandingSales,
  listReceiptBankAccounts,
  listReceiptBuyers,
  listReceiptCrops,
  listReceiptFarms,
  listReceiptsPaged,
  localDate,
  parseDecimal,
  PAYER_TYPES,
  COLLECTION_MODES,
  RECEIPT_PURPOSES,
  RECEIPT_STATUSES,
  SEASONS,
  updateReceipt,
  updateReceiptStatus,
} from './receiptService.js'
import './receipts.css'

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
  { key: 'summary', label: 'Receipt Summary', icon: '📊' },
  { key: 'by-purpose', label: 'By Purpose / Category', icon: '🏷️' },
  { key: 'by-payer', label: 'Customer-wise Collections', icon: '👥' },
  { key: 'by-payer-type', label: 'By Payer Type', icon: '🏢' },
  { key: 'by-mode', label: 'Collection Mode-wise', icon: '💳' },
  { key: 'by-farm', label: 'Farm-wise Collections', icon: '🌾' },
  { key: 'by-crop', label: 'Crop-wise Collections', icon: '🌱' },
  { key: 'monthly-receipts', label: 'Monthly Receipts Trend', icon: '📈' },
  { key: 'seasonal-receipts', label: 'Seasonal Collections', icon: '🌤️' },
  { key: 'pending-receivables', label: 'Pending Receivables', icon: '⏳' },
  { key: 'cheques-register', label: 'Cheques Register', icon: '📑' },
  { key: 'top-collections', label: 'Top Collections', icon: '🔝' },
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
    Completed: 'rec-status-completed',
    Pending: 'rec-status-pending',
    Processing: 'rec-status-processing',
    Failed: 'rec-status-failed',
    Cancelled: 'rec-status-cancelled',
  }[status] || 'rec-status-completed'
  return <span className={`rec-status ${cls}`}>{t(status || 'Completed')}</span>
}

// ─── Summary Cards ────────────────────────────────────────────────────────────

function SummaryCards({ summary, loading }) {
  const { t } = useLocalization()
  const cards = [
    { label: 'Receipt Count', value: String(summary.totalReceipts ?? 0), icon: '#', hint: 'Valid recorded receipts', color: 'primary' },
    { label: 'Total Amount Received', value: formatCurrency(summary.totalReceived), icon: '✓', hint: 'Completed collections', color: 'success' },
    { label: 'Outstanding Receivables', value: formatCurrency(summary.pendingReceivables), icon: '⏳', hint: 'Pending & uncollected', color: 'warning' },
    { label: 'Received This Month', value: formatCurrency(summary.thisMonthAmount), icon: '📅', hint: 'Current month collections', color: 'info' },
  ]
  return (
    <div className="rec-summary">
      {cards.map((card) => (
        <article key={card.label} className={`rec-summary-card rec-card-${card.color}`}>
          <span className="rec-card-icon">{card.icon}</span>
          <div className="rec-card-body">
            <small>{t(card.label).toUpperCase()}</small>
            <strong className={loading ? 'rec-skeleton' : ''}>{loading ? '—' : card.value}</strong>
            <span className="rec-card-hint">{t(card.hint)}</span>
          </div>
        </article>
      ))}
    </div>
  )
}

// ─── Date Range Presets & Interactive Calendar Popup ─────────────────────────

const RECEIPT_DATE_PRESETS = [
  { value: 'all_time', label: 'All Time' },
  { value: 'last_1_month', label: 'Last 1 Month' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'this_month', label: 'This Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'last_year', label: 'Last Year' },
  { value: 'custom', label: 'Custom Range' },
]

const REC_CAL_WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const REC_CAL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function formatRecYMD(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function computeRecPresetRange(presetKey) {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  const todayStr = formatRecYMD(y, m, d)
  const shiftMonths = (monthsAgo) => {
    const targetMonthStart = new Date(y, m - monthsAgo, 1)
    const lastDayOfTargetMonth = new Date(targetMonthStart.getFullYear(), targetMonthStart.getMonth() + 1, 0).getDate()
    return formatRecYMD(targetMonthStart.getFullYear(), targetMonthStart.getMonth(), Math.min(d, lastDayOfTargetMonth))
  }
  switch (presetKey) {
    case 'last_1_month': return { from: shiftMonths(1), to: todayStr }
    case 'last_3_months': return { from: shiftMonths(3), to: todayStr }
    case 'last_6_months': return { from: shiftMonths(6), to: todayStr }
    case 'this_month': return { from: formatRecYMD(y, m, 1), to: todayStr }
    case 'this_year': return { from: formatRecYMD(y, 0, 1), to: todayStr }
    case 'last_year': return { from: formatRecYMD(y - 1, 0, 1), to: formatRecYMD(y - 1, 11, 31) }
    case 'all_time':
    default:
      return { from: '', to: '' }
  }
}

function ReceiptDateRangeFilter({ preset, dateFrom, dateTo, onPresetChange, onApplyCustomRange }) {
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
    return formatRecYMD(now.getFullYear(), now.getMonth(), now.getDate())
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
    calendarCells.push({ day, iso: formatRecYMD(viewYear, viewMonth, day) })
  }

  const rangePreviewEnd = draftFrom && !draftTo && hoverDate && hoverDate >= draftFrom ? hoverDate : draftTo
  const selectedPresetObj = RECEIPT_DATE_PRESETS.find((p) => p.value === preset) || RECEIPT_DATE_PRESETS[0]
  const displayLabel = preset === 'custom' && dateFrom
    ? `${isoToDisplayDate(dateFrom)} – ${isoToDisplayDate(dateTo || dateFrom)}`
    : t(selectedPresetObj.label)
  const currentYear = Number(todayIso.slice(0, 4))
  const yearOptions = Array.from({ length: 26 }, (_, idx) => currentYear - 20 + idx)

  return (
    <div className="rec-date-dropdown-wrap" ref={containerRef}>
      <button
        type="button"
        className={`rec-date-trigger ${preset !== 'all_time' ? 'rec-date-trigger-active' : ''}`}
        onClick={() => {
          setCalOpen(false)
          setMenuOpen((o) => !o)
        }}
        aria-haspopup="listbox"
        aria-expanded={menuOpen || calOpen}
        aria-label="Filter by date range"
        title={dateFrom && dateTo ? `${isoToDisplayDate(dateFrom)} – ${isoToDisplayDate(dateTo)}` : displayLabel}
      >
        <svg className="rec-date-trigger-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        <span className="rec-date-trigger-text">{displayLabel}</span>
        <svg className="rec-date-trigger-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {menuOpen && (
        <div className="rec-date-menu" role="listbox" aria-label={t('Date range presets')}>
          {RECEIPT_DATE_PRESETS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={preset === opt.value}
              className={`rec-date-menu-item ${preset === opt.value ? 'active' : ''}`}
              onClick={() => handleSelectPreset(opt)}
            >
              <span>{t(opt.label)}</span>
              {opt.value === 'custom' && <span className="rec-date-menu-hint">{t('Calendar')}</span>}
            </button>
          ))}
        </div>
      )}

      {calOpen && (
        <div className="rec-date-popover" role="dialog" aria-label={t('Select custom date range')}>
          <div className="rec-cal-header">
            <button
              type="button"
              className="rec-cal-nav-btn"
              onClick={() => {
                if (viewMonth === 0) { setViewYear((y) => y - 1); setViewMonth(11) }
                else { setViewMonth((m) => m - 1) }
              }}
              aria-label={t('Previous month')}
            >
              ‹
            </button>
            <div className="rec-cal-month-year">
              <select className="rec-cal-select" value={viewMonth} onChange={(e) => setViewMonth(Number(e.target.value))} aria-label={t('Month')}>
                {REC_CAL_MONTHS.map((mName, idx) => <option key={mName} value={idx}>{t(mName)}</option>)}
              </select>
              <select className="rec-cal-select" value={viewYear} onChange={(e) => setViewYear(Number(e.target.value))} aria-label={t('Year')}>
                {yearOptions.map((yr) => <option key={yr} value={yr}>{yr}</option>)}
              </select>
            </div>
            <button
              type="button"
              className="rec-cal-nav-btn"
              onClick={() => {
                if (viewMonth === 11) { setViewYear((y) => y + 1); setViewMonth(0) }
                else { setViewMonth((m) => m + 1) }
              }}
              aria-label={t('Next month')}
            >
              ›
            </button>
          </div>

          <div className="rec-cal-selected-bar">
            <div className={`rec-cal-pill ${draftFrom ? 'filled' : ''}`}>
              <small>{t('Start Date')}</small>
              <strong>{draftFrom ? isoToDisplayDate(draftFrom) : 'DD/MM/YYYY'}</strong>
            </div>
            <span className="rec-cal-arrow" aria-hidden="true">→</span>
            <div className={`rec-cal-pill ${draftTo ? 'filled' : ''}`}>
              <small>{t('End Date')}</small>
              <strong>{draftTo ? isoToDisplayDate(draftTo) : 'DD/MM/YYYY'}</strong>
            </div>
          </div>

          <div className="rec-cal-weekdays">
            {REC_CAL_WEEKDAYS.map((wd) => <span key={wd} className="rec-cal-weekday">{t(wd)}</span>)}
          </div>

          <div className="rec-cal-grid" onMouseLeave={() => setHoverDate('')}>
            {calendarCells.map((cell, idx) => {
              if (!cell) return <span key={`empty-${idx}`} className="rec-cal-empty" />
              const isStart = draftFrom === cell.iso
              const isEnd = draftTo === cell.iso
              const inRange = Boolean(draftFrom && rangePreviewEnd && cell.iso > draftFrom && cell.iso < rangePreviewEnd)
              const isBeforeStart = Boolean(draftFrom && !draftTo && cell.iso < draftFrom)
              const isToday = cell.iso === todayIso
              const cls = [
                'rec-cal-day',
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

          {calError && <p className="rec-cal-error">{calError}</p>}

          <div className="rec-cal-footer">
            <button type="button" className="rec-btn rec-btn-secondary rec-cal-btn" onClick={() => { setCalOpen(false); setCalError('') }}>
              {t('Cancel')}
            </button>
            <button type="button" className="rec-btn rec-btn-primary rec-cal-btn" onClick={handleApply}>
              {t('Apply')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Receipt Form (Add / Edit) ────────────────────────────────────────────────

function ReceiptForm({
  initialData,
  onSave,
  onCancel,
  saving,
  buyers = [],
  bankAccounts = [],
  farms = [],
  crops = [],
  sales = [],
  incomes = [],
  collectionModes = COLLECTION_MODES,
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
    receiptNo: data?.receiptNo || '',
    receiptDate: data?.receiptDate || localDate(),
    purpose: data?.purpose || RECEIPT_PURPOSES[0],
    category: data?.category || '',
    payerType: data?.payerType || PAYER_TYPES[0],
    payerName: data?.payerName || '',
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
    discount: data?.discount != null ? String(data.discount) : '0',
    otherCharges: data?.otherCharges != null ? String(data.otherCharges) : '0',
    collectionMode: data?.collectionMode || 'Bank Transfer',
    bankAccount: resolveBankAccountKey(data, accounts),
    transactionRef: data?.transactionRef || '',
    chequeNo: data?.chequeNo || '',
    chequeDate: data?.chequeDate || '',
    remarks: data?.remarks || '',
    status: data?.status || 'Completed',
  })

  const [form, setForm] = useState(() => buildInitialForm(initialData, bankAccounts))

  const [errors, setErrors] = useState({})
  const [customPayerMode, setCustomPayerMode] = useState(false)
  const [customRefMode, setCustomRefMode] = useState(false)
  const autoNoRef = useRef('')

  useEffect(() => {
    setForm((prev) => {
      const next = buildInitialForm(initialData, bankAccountsRef.current)
      if (!initialData?.id && prev.receiptNo && !next.receiptNo) {
        next.receiptNo = prev.receiptNo
      }
      return next
    })
    setErrors({})
    setCustomPayerMode(false)
    setCustomRefMode(false)
  }, [initialData])

  // Auto-generate preview code if adding new
  useEffect(() => {
    if (isEdit) return undefined
    let active = true
    getNextReceiptNo().then((code) => {
      if (!active || !code) return
      autoNoRef.current = code
      setForm((prev) => (prev.receiptNo ? prev : { ...prev, receiptNo: code }))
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

  const calculatedFinal = useMemo(() => {
    const a = Math.max(0, parseDecimal(form.amount))
    const d = Math.max(0, parseDecimal(form.discount))
    const o = Math.max(0, parseDecimal(form.otherCharges))
    return Math.max(0, Math.round((a - d + o) * 100) / 100)
  }, [form.amount, form.discount, form.otherCharges])

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  // Handle buyer select helper
  const handleBuyerSelect = (e) => {
    const selectedName = e.target.value
    if (!selectedName) return
    handleChange('payerName', selectedName)
    const match = buyers.find((b) => b.name === selectedName)
    if (match?.mobile) handleChange('contactInfo', match.mobile)
    if (match?.outstanding > 0) handleChange('outstandingAmount', String(match.outstanding))
  }

  // Handle Sales Invoice link helper
  const handleSaleLink = (e) => {
    const sNo = e.target.value
    handleChange('refNo', sNo)
    if (!sNo) return

    const match = sales.find((s) => (s.salesNo || `SAL-${s.id}`) === sNo)
    if (match) {
      handleChange('refType', 'Sales Invoice')
      handleChange('originalAmount', String(match.netAmount ?? match.grossAmount ?? ''))
      const pending = Number(match.balanceAmount ?? Math.max(0, (match.netAmount ?? 0) - (match.paidAmount ?? 0)))
      handleChange('outstandingAmount', String(pending))
      if (!form.amount || parseDecimal(form.amount) === 0) {
        handleChange('amount', String(pending > 0 ? pending : (match.netAmount ?? match.grossAmount ?? '')))
      }
      if (match.buyer && !form.payerName) {
        handleChange('payerName', match.buyer)
        handleChange('payerType', 'Wholesale Buyer / Trader')
      }
      if (match.farm && !form.farm) handleChange('farm', match.farm)
      if (match.crop && !form.crop) handleChange('crop', match.crop)
      if (match.crop && !form.category) handleChange('category', `${match.crop} Sales`)
    }
  }

  // Handle Income link helper
  const handleIncomeLink = (e) => {
    const incNo = e.target.value
    handleChange('refNo', incNo)
    if (!incNo) return

    const match = incomes.find((inc) => (inc.incomeNo || `INC-${inc.id}`) === incNo)
    if (match) {
      handleChange('refType', 'Income Record')
      handleChange('originalAmount', String(match.amount ?? match.netAmount ?? ''))
      const pending = Number(match.pendingAmount ?? Math.max(0, (match.amount ?? match.netAmount ?? 0) - (match.amountReceived ?? 0)))
      handleChange('outstandingAmount', String(pending))
      if (!form.amount || parseDecimal(form.amount) === 0) {
        handleChange('amount', String(pending > 0 ? pending : (match.amount ?? match.netAmount ?? '')))
      }
      if (match.buyer && !form.payerName) {
        handleChange('payerName', match.buyer)
      }
      if (match.farm && !form.farm) handleChange('farm', match.farm)
      if (match.crop && !form.crop) handleChange('crop', match.crop)
      if ((match.incomeType || match.category?.name) && !form.category) {
        handleChange('category', match.incomeType || match.category.name)
      }
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const errs = {}

    if (!form.receiptNo.trim()) errs.receiptNo = 'Receipt number is required.'
    if (!form.receiptDate) errs.receiptDate = 'Receipt date is required.'
    if (!form.payerName.trim()) errs.payerName = 'Customer / Payer name is required.'
    if (!form.purpose.trim()) errs.purpose = 'Receipt purpose is required.'
    if (parseDecimal(form.amount) <= 0) errs.amount = 'Receipt amount must be greater than zero.'
    if (parseDecimal(form.discount) < 0) errs.discount = 'Discount cannot be negative.'
    if (parseDecimal(form.otherCharges) < 0) errs.otherCharges = 'Other charges cannot be negative.'
    if (parseDecimal(form.outstandingAmount) < 0) errs.outstandingAmount = 'Outstanding receivable cannot be negative.'
    if (!errs.amount && calculatedFinal <= 0) {
      errs.amount = 'Total net collection must be greater than zero.'
    }
    if (!form.collectionMode.trim()) errs.collectionMode = 'Collection method is required.'
    if (!form.bankAccount.trim()) errs.bankAccount = 'Bank / Cash account is required.'

    if (form.collectionMode === 'Cheque' && !form.chequeNo.trim()) {
      errs.chequeNo = 'Cheque number is required for Cheque payment mode.'
    }

    const outstanding = parseDecimal(form.outstandingAmount)
    if (form.refType && form.refType !== 'None' && outstanding > 0 && calculatedFinal > outstanding) {
      errs.amount = `Final receipt amount (${formatCurrency(calculatedFinal)}) cannot exceed outstanding receivable (${formatCurrency(outstanding)}).`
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
    const matchedBuyerId = buyers.find((b) => b.name === form.payerName)?.id
    const matchedSaleId = sales.find((s) => (s.salesNo || `SAL-${s.id}`) === form.refNo)?.id

    onSave({
      ...form,
      receiptNo: !isEdit && form.receiptNo === autoNoRef.current ? '' : form.receiptNo,
      bankAccount: bankAccountName,
      bankAccountId,
      cashAccountId,
      buyerId: matchedBuyerId ?? (form.payerName === initialData?.payerName ? initialData?.buyerId ?? null : null),
      saleId: form.refType === 'Sales Invoice'
        ? (matchedSaleId ?? (form.refNo === initialData?.refNo ? initialData?.saleId ?? null : null))
        : null,
      finalAmount: calculatedFinal,
    })
  }

  return (
    <div
      className="rec-form-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-form-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onCancel()
      }}
    >
      <div className="rec-form-card">
        <div className="rec-form-header">
          <div>
            <div className="rec-eyebrow">{t('FINANCE')} <span>/</span> {t('RECEIPTS')}</div>
            <h2 id="rec-form-title" className="rec-form-title">
              {isEdit ? t('Edit Receipt Record') : t('Record Incoming Money / Collection')}
            </h2>
            <p className="rec-form-subtitle">
              {t('Record customer collections, produce sales receipts, equipment rentals, and outstanding receivable settlements.')}
            </p>
          </div>
          <button type="button" className="rec-modal-close" onClick={onCancel} disabled={saving} aria-label={t('Close form')}>×</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="rec-form-body">

            {/* SECTION A: Basic Receipt Information */}
            <fieldset className="rec-form-section">
              <legend>A. {t('Basic Receipt Information')}</legend>
              <div className="rec-form-grid rec-grid-3">
                <div className="rec-field">
                  <label htmlFor="f-receiptNo">{t('Receipt Voucher No')} *</label>
                  <input
                    id="f-receiptNo"
                    type="text"
                    className={`rec-input ${errors.receiptNo ? 'rec-input-err' : ''}`}
                    value={form.receiptNo}
                    onChange={(e) => handleChange('receiptNo', e.target.value)}
                    placeholder="REC-2026-0001"
                    required
                  />
                  {errors.receiptNo && <span className="rec-err-msg">{errors.receiptNo}</span>}
                </div>

                <div className="rec-field">
                  <label htmlFor="f-receiptDate">{t('Receipt Date')} *</label>
                  <input
                    id="f-receiptDate"
                    type="date"
                    className={`rec-input ${errors.receiptDate ? 'rec-input-err' : ''}`}
                    value={form.receiptDate}
                    onChange={(e) => handleChange('receiptDate', e.target.value)}
                    required
                  />
                  {errors.receiptDate && <span className="rec-err-msg">{errors.receiptDate}</span>}
                </div>

                <div className="rec-field">
                  <label htmlFor="f-purpose">{t('Receipt Purpose / Type')} *</label>
                  <select
                    id="f-purpose"
                    className={`rec-input rec-select ${errors.purpose ? 'rec-input-err' : ''}`}
                    value={form.purpose}
                    onChange={(e) => {
                      handleChange('purpose', e.target.value)
                      if (!form.category) handleChange('category', e.target.value)
                    }}
                    required
                  >
                    {RECEIPT_PURPOSES.map((p) => (
                      <option key={p} value={p}>{t(p)}</option>
                    ))}
                  </select>
                  {errors.purpose && <span className="rec-err-msg">{errors.purpose}</span>}
                </div>
              </div>
            </fieldset>

            {/* SECTION B: Customer / Payer Information */}
            <fieldset className="rec-form-section">
              <legend>B. {t('Customer / Payer Details')}</legend>
              <div className="rec-form-grid rec-grid-3">
                <div className="rec-field">
                  <label htmlFor="f-payerType">{t('Payer Type')} *</label>
                  <select
                    id="f-payerType"
                    className="rec-input rec-select"
                    value={form.payerType}
                    onChange={(e) => {
                      handleChange('payerType', e.target.value)
                      handleChange('payerName', '')
                      setCustomPayerMode(false)
                    }}
                  >
                    {PAYER_TYPES.map((pt) => (
                      <option key={pt} value={pt}>{t(pt)}</option>
                    ))}
                  </select>
                </div>

                <div className="rec-field">
                  <label htmlFor="f-payerName">{t('Customer / Payer Name')} *</label>
                  {(() => {
                    const PAYER_TYPE_USES_BUYERS =
                      form.payerType === 'Wholesale Buyer / Trader' || form.payerType === 'Retail Customer'
                    if (
                      PAYER_TYPE_USES_BUYERS &&
                      buyers.length > 0 &&
                      !customPayerMode &&
                      (!form.payerName || buyers.some((b) => b.name === form.payerName))
                    ) {
                      return (
                        <select
                          id="f-payerName"
                          className={`rec-input ${errors.payerName ? 'rec-input-err' : ''}`}
                          value={form.payerName || ''}
                          onChange={(e) => {
                            if (e.target.value === '__custom__') {
                              setCustomPayerMode(true)
                              handleChange('payerName', '')
                              return
                            }
                            handleBuyerSelect(e)
                          }}
                          required
                        >
                          <option value="">{t('Select Registered Buyer...')}</option>
                          {buyers.map((b) => (
                            <option key={b.id ?? b.name} value={b.name}>
                              {b.name} {b.outstanding > 0 ? `(Bal: ${formatCurrency(b.outstanding)})` : ''}
                            </option>
                          ))}
                          <option value="__custom__">+ {t('Enter custom customer name')}</option>
                        </select>
                      )
                    }
                    return (
                      <>
                        <input
                          id="f-payerName"
                          type="text"
                          className={`rec-input ${errors.payerName ? 'rec-input-err' : ''}`}
                          value={form.payerName}
                          onChange={(e) => handleChange('payerName', e.target.value)}
                          placeholder={t('Enter customer / payer name')}
                          required
                        />
                        {PAYER_TYPE_USES_BUYERS && buyers.length > 0 && (
                          <button
                            type="button"
                            className="rec-field-hint"
                            style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, color: 'var(--rec-primary)', cursor: 'pointer', textDecoration: 'underline' }}
                            onClick={() => {
                              setCustomPayerMode(false)
                              handleChange('payerName', '')
                            }}
                          >
                            ← {t('Choose from list')}
                          </button>
                        )}
                      </>
                    )
                  })()}
                  {errors.payerName && <span className="rec-err-msg">{errors.payerName}</span>}
                </div>

                <div className="rec-field">
                  <label htmlFor="f-contactInfo">{t('Contact Number')}</label>
                  <input
                    id="f-contactInfo"
                    type="text"
                    className="rec-input"
                    value={form.contactInfo}
                    onChange={(e) => handleChange('contactInfo', e.target.value)}
                    placeholder="+91 98480 12345"
                  />
                </div>
              </div>
            </fieldset>

            {/* SECTION C: Agricultural Information */}
            <fieldset className="rec-form-section">
              <legend>C. {t('Agricultural Allocation & Origin')}</legend>
              <div className="rec-form-grid rec-grid-4">
                <div className="rec-field">
                  <label htmlFor="f-farm">{t('Farm / Location')}</label>
                  <select
                    id="f-farm"
                    className="rec-input rec-select"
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

                <div className="rec-field">
                  <label htmlFor="f-fieldParcel">{t('Field Parcel / Block')}</label>
                  <input
                    id="f-fieldParcel"
                    type="text"
                    className="rec-input"
                    value={form.fieldParcel}
                    onChange={(e) => handleChange('fieldParcel', e.target.value)}
                    placeholder="Plot A, Shed 1"
                  />
                </div>

                <div className="rec-field">
                  <label htmlFor="f-crop">{t('Crop / Produce')}</label>
                  <select
                    id="f-crop"
                    className="rec-input rec-select"
                    value={form.crop}
                    onChange={(e) => handleChange('crop', e.target.value)}
                  >
                    <option value="">{t('Select Crop / Produce...')}</option>
                    {crops.map((c) => (
                      <option key={c.id ?? c.name} value={c.name}>{c.name}</option>
                    ))}
                    {form.crop && !crops.some((c) => c.name === form.crop) && (
                      <option value={form.crop}>{form.crop}</option>
                    )}
                  </select>
                </div>

                <div className="rec-field">
                  <label htmlFor="f-season">{t('Agricultural Season')}</label>
                  <select
                    id="f-season"
                    className="rec-input rec-select"
                    value={form.season}
                    onChange={(e) => handleChange('season', e.target.value)}
                  >
                    <option value="">{t('General / Non-Seasonal')}</option>
                    {SEASONS.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                  </select>
                </div>
              </div>
            </fieldset>

            {/* SECTION D: Transaction Allocation */}
            <fieldset className="rec-form-section">
              <legend>D. {t('Transaction Allocation & Bill Settle')}</legend>
              <div className="rec-form-grid rec-grid-3">
                <div className="rec-field">
                  <label htmlFor="f-refType">{t('Reference Type')}</label>
                  <select
                    id="f-refType"
                    className="rec-input rec-select"
                    value={form.refType}
                    onChange={(e) => {
                      handleChange('refType', e.target.value)
                      handleChange('refNo', '')
                      handleChange('originalAmount', '')
                      handleChange('outstandingAmount', '')
                      setCustomRefMode(false)
                    }}
                  >
                    <option value="None">{t('Direct Collection (No Prior Bill)')}</option>
                    <option value="Sales Invoice">{t('Sales Invoice Settle')}</option>
                    <option value="Income Record">{t('Income Transaction')}</option>
                    <option value="Advance">{t('Advance Collection')}</option>
                  </select>
                </div>

                <div className="rec-field">
                  <label htmlFor="f-refNo">{t('Reference / Invoice / Bill No')}</label>
                  {((form.refType === 'Sales Invoice' && sales.length > 0) ||
                    (form.refType === 'Income Record' && incomes.length > 0)) &&
                  !customRefMode &&
                  (!form.refNo ||
                    (form.refType === 'Sales Invoice'
                      ? sales.some((s) => (s.salesNo || `SAL-${s.id}`) === form.refNo)
                      : incomes.some((inc) => (inc.incomeNo || `INC-${inc.id}`) === form.refNo))) ? (
                    <select
                      id="f-refNo"
                      className="rec-input rec-select"
                      value={form.refNo || ''}
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          setCustomRefMode(true)
                          handleChange('refNo', '')
                          return
                        }
                        if (form.refType === 'Sales Invoice') handleSaleLink(e)
                        else handleIncomeLink(e)
                      }}
                    >
                      <option value="">
                        {form.refType === 'Sales Invoice' ? t('Link Sales Invoice...') : t('Link Income Record...')}
                      </option>
                      {form.refType === 'Sales Invoice'
                        ? sales.map((s) => (
                            <option key={s.id} value={s.salesNo || `SAL-${s.id}`}>
                              {s.salesNo || `SAL-${s.id}`} - {s.buyer} ({formatCurrency(s.netAmount ?? s.grossAmount ?? 0)})
                            </option>
                          ))
                        : incomes.map((inc) => (
                            <option key={inc.id} value={inc.incomeNo || `INC-${inc.id}`}>
                              {inc.incomeNo || `INC-${inc.id}`} - {inc.buyer || inc.farm} ({formatCurrency(inc.amount ?? inc.netAmount ?? 0)})
                            </option>
                          ))}
                      <option value="__custom__">+ {t('Enter reference manually')}</option>
                    </select>
                  ) : (
                    <>
                      <input
                        id="f-refNo"
                        type="text"
                        className="rec-input"
                        value={form.refNo}
                        onChange={(e) => handleChange('refNo', e.target.value)}
                        placeholder="e.g. SAL-2026-0042"
                      />
                      {((form.refType === 'Sales Invoice' && sales.length > 0) ||
                        (form.refType === 'Income Record' && incomes.length > 0)) && (
                        <button
                          type="button"
                          className="rec-field-hint"
                          style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, color: 'var(--rec-primary)', cursor: 'pointer', textDecoration: 'underline' }}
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

                <div className="rec-field">
                  <label htmlFor="f-outstandingAmount">{t('Outstanding Receivable')} (₹)</label>
                  <input
                    id="f-outstandingAmount"
                    type="number"
                    step="0.01"
                    min="0"
                    className={`rec-input ${errors.outstandingAmount ? 'rec-input-err' : ''}`}
                    value={form.outstandingAmount}
                    onChange={(e) => handleChange('outstandingAmount', e.target.value)}
                    placeholder="0.00"
                  />
                  {errors.outstandingAmount && <span className="rec-err-msg">{errors.outstandingAmount}</span>}
                </div>
              </div>
            </fieldset>

            {/* SECTION E: Amount Details & Real-Time Calculation */}
            <fieldset className="rec-form-section">
              <legend>E. {t('Receipt Amount Details & Calculation')}</legend>
              <div className="rec-form-grid rec-grid-4">
                <div className="rec-field">
                  <label htmlFor="f-amount">{t('Base Received Amount')} (₹) *</label>
                  <input
                    id="f-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    className={`rec-input rec-amount-highlight ${errors.amount ? 'rec-input-err' : ''}`}
                    value={form.amount}
                    onChange={(e) => handleChange('amount', e.target.value)}
                    placeholder="0.00"
                    required
                  />
                  {errors.amount && <span className="rec-err-msg">{errors.amount}</span>}
                </div>

                <div className="rec-field">
                  <label htmlFor="f-discount">{t('Discount / Rebate Allowed')} (₹)</label>
                  <input
                    id="f-discount"
                    type="number"
                    step="0.01"
                    min="0"
                    className={`rec-input ${errors.discount ? 'rec-input-err' : ''}`}
                    value={form.discount}
                    onChange={(e) => handleChange('discount', e.target.value)}
                    placeholder="0.00"
                  />
                  {errors.discount && <span className="rec-err-msg">{errors.discount}</span>}
                  <small className="rec-field-hint">{t('Buyer settlement concession')}</small>
                </div>

                <div className="rec-field">
                  <label htmlFor="f-otherCharges">{t('Handling / Other Charges')} (₹)</label>
                  <input
                    id="f-otherCharges"
                    type="number"
                    step="0.01"
                    min="0"
                    className={`rec-input ${errors.otherCharges ? 'rec-input-err' : ''}`}
                    value={form.otherCharges}
                    onChange={(e) => handleChange('otherCharges', e.target.value)}
                    placeholder="0.00"
                  />
                  {errors.otherCharges && <span className="rec-err-msg">{errors.otherCharges}</span>}
                  <small className="rec-field-hint">{t('Weighing / packing fee')}</small>
                </div>

                <div className="rec-field">
                  <label>{t('Total Net Collection')} (₹)</label>
                  <div className="rec-total-computed-box">
                    <strong>{formatCurrency(calculatedFinal)}</strong>
                    <span className="rec-formula-caption">= {t('Base')} - {t('Discount')} + {t('Charges')}</span>
                  </div>
                </div>
              </div>
            </fieldset>

            {/* SECTION F: Collection Method & Banking */}
            <fieldset className="rec-form-section">
              <legend>F. {t('Collection Method & Banking')}</legend>
              <div className="rec-form-grid rec-grid-3">
                <div className="rec-field">
                  <label htmlFor="f-collectionMode">{t('Collection Mode')} *</label>
                  <select
                    id="f-collectionMode"
                    className="rec-input rec-select"
                    value={form.collectionMode}
                    onChange={(e) => handleChange('collectionMode', e.target.value)}
                    required
                  >
                    {collectionModes.map((m) => (
                      <option key={m} value={m}>{t(m)}</option>
                    ))}
                  </select>
                </div>

                <div className="rec-field">
                  <label htmlFor="f-bankAccount">{t('Deposited To (Bank / Cash Account)')} *</label>
                  <select
                    id="f-bankAccount"
                    className={`rec-input rec-select ${errors.bankAccount ? 'rec-input-err' : ''}`}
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
                  {errors.bankAccount && <span className="rec-err-msg">{errors.bankAccount}</span>}
                </div>

                <div className="rec-field">
                  <label htmlFor="f-transactionRef">{t('Transaction / UTR / Reference No')}</label>
                  <input
                    id="f-transactionRef"
                    type="text"
                    className="rec-input"
                    value={form.transactionRef}
                    onChange={(e) => handleChange('transactionRef', e.target.value)}
                    placeholder="UTR-091448123"
                  />
                </div>
              </div>

              {/* Conditional Cheque Fields */}
              {form.collectionMode === 'Cheque' && (
                <div className="rec-form-grid rec-grid-2 rec-cheque-highlight">
                  <div className="rec-field">
                    <label htmlFor="f-chequeNo">{t('Cheque Number')} *</label>
                    <input
                      id="f-chequeNo"
                      type="text"
                      className={`rec-input ${errors.chequeNo ? 'rec-input-err' : ''}`}
                      value={form.chequeNo}
                      onChange={(e) => handleChange('chequeNo', e.target.value)}
                      placeholder="e.g. CHQ-778120"
                      required
                    />
                    {errors.chequeNo && <span className="rec-err-msg">{errors.chequeNo}</span>}
                  </div>
                  <div className="rec-field">
                    <label htmlFor="f-chequeDate">{t('Cheque Issue / Due Date')}</label>
                    <input
                      id="f-chequeDate"
                      type="date"
                      className="rec-input"
                      value={form.chequeDate}
                      onChange={(e) => handleChange('chequeDate', e.target.value)}
                    />
                  </div>
                </div>
              )}
            </fieldset>

            {/* SECTION G: Supporting Details & Status */}
            <fieldset className="rec-form-section">
              <legend>G. {t('Status & Supporting Remarks')}</legend>
              <div className="rec-form-grid rec-grid-2">
                <div className="rec-field">
                  <label htmlFor="f-status">{t('Receipt Status')} *</label>
                  <select
                    id="f-status"
                    className="rec-input rec-select"
                    value={form.status}
                    onChange={(e) => handleChange('status', e.target.value)}
                  >
                    {RECEIPT_STATUSES.map((st) => (
                      <option key={st} value={st}>{t(st)}</option>
                    ))}
                  </select>
                </div>

                <div className="rec-field">
                  <label htmlFor="f-remarks">{t('Remarks & Audit Notes')}</label>
                  <input
                    id="f-remarks"
                    type="text"
                    className="rec-input"
                    value={form.remarks}
                    onChange={(e) => handleChange('remarks', e.target.value)}
                    placeholder={t('e.g. Full settlement for 50 quintals Grade-A produce')}
                  />
                </div>
              </div>
            </fieldset>

          </div>

          <div className="rec-form-footer">
            <span className="rec-form-footnote">
              * {t('Required fields. Completed collections directly credit agricultural cash ledgers and reduce receivables.')}
            </span>
            <div className="rec-form-actions">
              <button type="button" className="rec-btn rec-btn-secondary" onClick={onCancel} disabled={saving}>
                {t('Cancel')}
              </button>
              <button type="submit" className="rec-btn rec-btn-primary" disabled={saving}>
                {saving ? t('Saving...') : isEdit ? t('Update Receipt Record') : t('Save & Record Receipt')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── View Receipt Modal ───────────────────────────────────────────────────────

function ViewReceiptModal({ record, onClose, onPrintVoucher, onEdit }) {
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
      className="rec-form-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-view-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="rec-modal-box rec-view-card">
        <div className="rec-form-header">
          <div>
            <div className="rec-eyebrow">{t('FINANCE')} <span>/</span> {t('RECEIPT SPECIFICATION')}</div>
            <h2 id="rec-view-title" className="rec-form-title">{t('Receipt Voucher')}: {record.receiptNo}</h2>
            <p className="rec-form-subtitle">{t('Registered collection dated')} {record.receiptDateDisplay || record.receiptDate}</p>
          </div>
          <button type="button" className="rec-modal-close" onClick={onClose} aria-label={t('Close view')}>×</button>
        </div>

        <div className="rec-modal-body rec-view-body">
          <div className="rec-view-top-bar">
            <div>
              <span className="rec-view-label">{t('COLLECTION STATUS')}</span>
              <div style={{ marginTop: '4px' }}><StatusBadge status={record.status} /></div>
            </div>
            <div className="rec-view-amount-callout">
              <span className="rec-view-label">{t('TOTAL RECEIVED AMOUNT')}</span>
              <strong className="rec-amount-lg">{record.finalAmountDisplay || formatCurrency(record.finalAmount)}</strong>
            </div>
          </div>

          <div className="rec-view-specs-grid">
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Receipt Date')}</span>
              <span className="rec-spec-val">{record.receiptDateDisplay || record.receiptDate}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Receipt Purpose')}</span>
              <span className="rec-spec-val">{t(record.purpose)}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Category')}</span>
              <span className="rec-spec-val">{record.category || '—'}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Payer Type')}</span>
              <span className="rec-spec-val">{t(record.payerType)}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Customer / Payer Name')}</span>
              <span className="rec-spec-val"><strong>{record.payerName}</strong></span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Contact Number')}</span>
              <span className="rec-spec-val">{record.contactInfo || '—'}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Farm Location')}</span>
              <span className="rec-spec-val">{record.farm || '—'} {record.fieldParcel ? `(${record.fieldParcel})` : ''}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Crop / Produce')}</span>
              <span className="rec-spec-val">{record.crop || '—'} {record.season ? `(${record.season})` : ''}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Reference Linked')}</span>
              <span className="rec-spec-val">{record.refType !== 'None' ? `${t(record.refType)}: ${record.refNo || '—'}` : t('Direct Receipt')}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Collection Mode')}</span>
              <span className="rec-spec-val">{t(record.collectionMode)}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Deposited To Account')}</span>
              <span className="rec-spec-val">{record.bankAccount}</span>
            </div>
            <div className="rec-spec-item">
              <span className="rec-spec-title">{t('Transaction / UTR Ref')}</span>
              <span className="rec-spec-val">{record.transactionRef || '—'}</span>
            </div>
            {record.chequeNo && (
              <>
                <div className="rec-spec-item">
                  <span className="rec-spec-title">{t('Cheque Number')}</span>
                  <span className="rec-spec-val">{record.chequeNo}</span>
                </div>
                <div className="rec-spec-item">
                  <span className="rec-spec-title">{t('Cheque Date')}</span>
                  <span className="rec-spec-val">{formatDate(record.chequeDate) || '—'}</span>
                </div>
              </>
            )}
          </div>

          {/* Amount Breakdown Card */}
          <div className="rec-view-breakdown-card">
            <h4>{t('Receipt Financial Breakdown')}</h4>
            <div className="rec-breakdown-row">
              <span>{t('Base Received Amount')}:</span>
              <strong>{formatCurrency(record.amount)}</strong>
            </div>
            {record.discount > 0 && (
              <div className="rec-breakdown-row">
                <span>{t('Discount / Rebate Concession')}:</span>
                <span style={{ color: '#c0392b' }}>- {formatCurrency(record.discount)}</span>
              </div>
            )}
            {record.otherCharges > 0 && (
              <div className="rec-breakdown-row">
                <span>{t('Handling / Additional Charges')}:</span>
                <span>+ {formatCurrency(record.otherCharges)}</span>
              </div>
            )}
            <div className="rec-breakdown-row rec-breakdown-total">
              <span>{t('Net Collected Inflow')}:</span>
              <strong>{record.finalAmountDisplay || formatCurrency(record.finalAmount)}</strong>
            </div>
          </div>

          {record.remarks && (
            <div className="rec-view-remarks">
              <span className="rec-spec-title">{t('Remarks & Audit Notes')}:</span>
              <p>{record.remarks}</p>
            </div>
          )}
        </div>

        <div className="rec-form-footer">
          <div className="rec-view-voucher-btn-wrap">
            <button
              type="button"
              className="rec-btn rec-btn-secondary"
              onClick={() => {
                onClose()
                onPrintVoucher(record)
              }}
            >
              🖨️ {t('View & Print Voucher')}
            </button>
          </div>
          <div className="rec-form-actions">
            <button type="button" className="rec-btn rec-btn-secondary" onClick={onClose}>{t('Close')}</button>
            <button
              type="button"
              className="rec-btn rec-btn-primary"
              onClick={() => {
                onClose()
                onEdit(record)
              }}
            >
              {t('Edit Receipt')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Printable Voucher Modal ──────────────────────────────────────────────────

function PrintableReceiptVoucherModal({ record, onClose }) {
  const { t } = useLocalization()
  const [voucherState, setVoucherState] = useState({ id: null, data: null })

  useEffect(() => {
    if (!record) return undefined
    let active = true
    if (record.id != null) {
      getReceiptVoucher(record.id)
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
  const amountInWords = voucherData?.amountInWords || voucherData?.finalAmountInWords || numberToWordsINR(record.finalAmount)
  const statusLabel = record.status || 'Completed'
  const statusKey = statusLabel.toLowerCase()
  let rowNo = 1

  return (
    <div
      className="rec-form-overlay rec-print-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-voucher-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="rec-voucher-container">
        {/* Screen Controls Bar */}
        <div className="rec-voucher-actions-bar no-print">
          <div>
            <strong>{t('Receipt Voucher Preview')}</strong>
            <span style={{ marginLeft: '12px', fontSize: '13px', color: '#657269' }}>
              {t('Official AGRIMAN agricultural collection acknowledgment')}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="rec-btn rec-btn-primary" onClick={handlePrint}>
              🖨️ {t('Print Voucher')}
            </button>
            <button type="button" className="rec-btn rec-btn-secondary" onClick={onClose}>
              {t('Close')}
            </button>
          </div>
        </div>

        {/* Paper Document */}
        <div className="rec-voucher-paper">
          {/* Header */}
          <div className="rec-voucher-header">
            <div className="rec-voucher-logo-area">
              <span className="rec-voucher-logo">🌾 AGRIMAN</span>
              <small>{t('FARM FINANCIAL MANAGEMENT SYSTEM')}</small>
            </div>
            <div className="rec-voucher-title-area">
              <h1 id="rec-voucher-title">{t('OFFICIAL RECEIPT')}</h1>
              <div className={`rec-voucher-badge rec-voucher-badge-${statusKey}`}>{t(statusLabel).toUpperCase()}</div>
            </div>
          </div>

          <div className="rec-voucher-meta-grid">
            <div className="rec-voucher-meta-cell">
              <span className="rec-v-label">{t('Receipt No')}:</span>
              <strong className="rec-v-val">{record.receiptNo}</strong>
            </div>
            <div className="rec-voucher-meta-cell">
              <span className="rec-v-label">{t('Receipt Date')}:</span>
              <strong className="rec-v-val">{record.receiptDateDisplay || record.receiptDate}</strong>
            </div>
            <div className="rec-voucher-meta-cell">
              <span className="rec-v-label">{t('Payment Mode')}:</span>
              <strong className="rec-v-val">{t(record.collectionMode)}</strong>
            </div>
            <div className="rec-voucher-meta-cell">
              <span className="rec-v-label">{t('Bank Account')}:</span>
              <strong className="rec-v-val">{record.bankAccount}</strong>
            </div>
          </div>

          {/* Payer Box */}
          <div className="rec-voucher-section">
            <div className="rec-voucher-box">
              <div className="rec-v-row">
                <span className="rec-v-label">{t('Received From')}:</span>
                <strong className="rec-v-name">{record.payerName}</strong>
                <span className="rec-v-pill">{t(record.payerType)}</span>
              </div>
              {record.contactInfo && (
                <div className="rec-v-row">
                  <span className="rec-v-label">{t('Contact No')}:</span>
                  <span>{record.contactInfo}</span>
                </div>
              )}
              {record.farm && (
                <div className="rec-v-row">
                  <span className="rec-v-label">{t('Farm & Crop')}:</span>
                  <span>{record.farm} {record.fieldParcel ? `[${record.fieldParcel}]` : ''} {record.crop ? `• ${record.crop}` : ''} {record.season ? `(${record.season})` : ''}</span>
                </div>
              )}
            </div>
          </div>

          {/* Ledger Table */}
          <div className="rec-voucher-section">
            <table className="rec-voucher-table">
              <thead>
                <tr>
                  <th>{t('S.No')}</th>
                  <th>{t('Purpose / Description')}</th>
                  <th>{t('Reference / Invoice No')}</th>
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
                  <td>{record.refType !== 'None' ? `${t(record.refType)}: ${record.refNo || '—'}` : t('Direct Collection')}</td>
                  <td style={{ textAlign: 'right' }}>{formatCurrency(record.amount)}</td>
                </tr>
                {record.discount > 0 && (
                  <tr>
                    <td>{++rowNo}</td>
                    <td>{t('Discount / Early Settlement Rebate')}</td>
                    <td>—</td>
                    <td style={{ textAlign: 'right', color: '#c0392b' }}>- {formatCurrency(record.discount)}</td>
                  </tr>
                )}
                {record.otherCharges > 0 && (
                  <tr>
                    <td>{++rowNo}</td>
                    <td>{t('Weighing / Packaging Charges')}</td>
                    <td>—</td>
                    <td style={{ textAlign: 'right' }}>+ {formatCurrency(record.otherCharges)}</td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan="3" style={{ textAlign: 'right' }}>{t('TOTAL AMOUNT RECEIVED')}:</th>
                  <th style={{ textAlign: 'right', fontSize: '15px' }}>{record.finalAmountDisplay || formatCurrency(record.finalAmount)}</th>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Amount in words */}
          <div className="rec-voucher-words-box">
            <span className="rec-v-label">{t('Amount in Words')}:</span>
            <strong className="rec-words-text">{amountInWords}</strong>
          </div>

          {/* Payment & Banking Verification */}
          <div className="rec-voucher-bank-strip">
            <div>
              <span className="rec-v-label">{t('Transaction / UTR Ref')}:</span>
              <span>{record.transactionRef || 'N/A'}</span>
            </div>
            {record.chequeNo && (
              <div>
                <span className="rec-v-label">{t('Cheque Details')}:</span>
                <span>{record.chequeNo} ({t('Dated')}: {formatDate(record.chequeDate) || 'N/A'})</span>
              </div>
            )}
            <div>
              <span className="rec-v-label">{t('Receipt Classification')}:</span>
              <span>{t('Agricultural Inflow / Collection')}</span>
            </div>
          </div>

          {/* Signature Grid */}
          <div className="rec-voucher-signatures">
            <div className="rec-sig-block">
              <div className="rec-sig-line"></div>
              <span>{t('Received By (Accountant / Farmer)')}</span>
            </div>
            <div className="rec-sig-block">
              <div className="rec-sig-line"></div>
              <span>{t('Authorized Signature')}</span>
            </div>
            <div className="rec-sig-block">
              <div className="rec-sig-line"></div>
              <span>{t('Customer / Payer Acknowledgment')}</span>
            </div>
          </div>

          {/* Footer note */}
          <div className="rec-voucher-footer">
            <small>{t('This is an official computer-generated receipt from AGRIMAN Farm Financial Management System.')}</small>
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
      className="rec-form-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-del-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
    >
      <div className="rec-modal-box rec-del-card">
        <h3 id="rec-del-title" style={{ margin: '0 0 10px', color: '#c0392b' }}>{t('Delete Receipt Record?')}</h3>
        <p style={{ margin: '0 0 16px', color: 'var(--rec-text-muted)', fontSize: '13.5px', lineHeight: '1.5' }}>
          {t('Are you sure you want to permanently delete receipt')} <strong>{record.receiptNo}</strong> {t('from')}{' '}
          <strong>{record.payerName}</strong> ({formatCurrency(record.finalAmount)})? {t('This action cannot be undone.')}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="rec-btn rec-btn-secondary" onClick={onCancel} disabled={busy}>
            {t('Cancel')}
          </button>
          <button type="button" className="rec-btn rec-btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? t('Deleting...') : t('Delete Permanently')}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Cancel Receipt Modal ─────────────────────────────────────────────────────

function CancelDialog({ record, onConfirm, onCancel, busy }) {
  const { t } = useLocalization()
  const [reason, setReason] = useState('Customer cheque bounced or collection cancelled')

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
      className="rec-form-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rec-cancel-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
    >
      <div className="rec-modal-box rec-del-card">
        <h3 id="rec-cancel-title" style={{ margin: '0 0 10px', color: '#b45309' }}>{t('Cancel Receipt Transaction?')}</h3>
        <p style={{ margin: '0 0 12px', color: 'var(--rec-text-muted)', fontSize: '13.5px', lineHeight: '1.5' }}>
          {t('Mark receipt')} <strong>{record.receiptNo}</strong> ({formatCurrency(record.finalAmount)}) {t('as Cancelled.')}
          {' '}{t('This will exclude the amount from completed collections while retaining the complete audit trail.')}
        </p>
        <div className="rec-field" style={{ marginBottom: '16px' }}>
          <label htmlFor="rec-cancel-reason">{t('Cancellation Reason')}</label>
          <input
            id="rec-cancel-reason"
            type="text"
            className="rec-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('e.g. Cheque returned, entry reversal, wrong customer')}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" className="rec-btn rec-btn-secondary" onClick={onCancel} disabled={busy}>
            {t('Dismiss')}
          </button>
          <button type="button" className="rec-btn rec-btn-warning" onClick={() => onConfirm(reason)} disabled={busy}>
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
      getReceiptReport(selectedReport, filters)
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
          setReportError(err?.friendlyMessage || err?.message || 'Unable to load receipt report from the server.')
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
      const blob = await exportReceiptsCsv({ ...filters, reportType: selectedReport })
      downloadBlobFile(blob, `receipts_${selectedReport}_${localDate()}.csv`)
    } catch (err) {
      onError?.(err?.message || 'Unable to export receipt report CSV from the server.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="rec-reports-container">
      <aside className="rec-reports-sidebar">
        <h3>{t('Report Category')}</h3>
        <nav className="rec-reports-nav">
          {REPORT_TYPES.map((rt) => (
            <button
              key={rt.key}
              type="button"
              className={`rec-report-nav-item ${selectedReport === rt.key ? 'active' : ''}`}
              onClick={() => setSelectedReport(rt.key)}
            >
              <span>{rt.icon}</span>
              <span>{t(rt.label)}</span>
            </button>
          ))}
        </nav>
      </aside>

      <section className="rec-reports-content">
        <div className="rec-report-top">
          <div>
            <h2>{t(REPORT_TYPES.find((r) => r.key === selectedReport)?.label || '')}</h2>
            <p>{t('Authoritative server-aggregated analysis across recorded customer collections.')}</p>
          </div>
          <button type="button" className="rec-btn rec-btn-secondary" onClick={exportCSV} disabled={exporting}>
            {exporting ? t('Exporting…') : `⬇ ${t('Export Report CSV')}`}
          </button>
        </div>

        {reportError && (
          <div className="rec-error-banner">
            <span>⚠ {reportError}</span>
            <button type="button" className="rec-error-retry-btn" onClick={() => setReportRefreshKey((k) => k + 1)}>{t('Retry')}</button>
          </div>
        )}

        {!loadingReport && !reportError && (
          <div className="rec-report-summary-strip">
            <span>{t('Total Records')}: <strong>{report.totalCount}</strong></span>
            <span>{t('Grand Total')}: <strong>{formatCurrency(report.grandTotal)}</strong></span>
          </div>
        )}

        {!reportError && (
        <div className="rec-table-card">
          {loadingReport ? (
            <div className="rec-empty-state" style={{ padding: '48px 16px' }}>{t('Loading report from backend…')}</div>
          ) : (
          <table className="rec-table rec-reports-table">
            {report.isGrouped ? (
              <>
                <thead>
                  <tr>
                    <th>{t('Category / Entity')}</th>
                    <th>{t('Transactions')}</th>
                    <th className="rec-col-amount">{t('Total Collection Amount')}</th>
                    <th className="rec-col-amount">{t('% of Total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.groups.length === 0 ? (
                    <tr><td colSpan={4} className="rec-empty-cell"><div className="rec-empty-state">{t('No grouped report data found.')}</div></td></tr>
                  ) : report.groups.map((row, idx) => (
                    <tr key={idx}>
                      <td><strong>{row.label}</strong></td>
                      <td>{row.count} {t('collections')}</td>
                      <td className="rec-col-amount"><strong>{formatCurrency(row.totalAmount ?? row.total ?? 0)}</strong></td>
                      <td className="rec-col-amount">{Number(row.sharePercent ?? 0).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr>
                    <th>{t('Receipt No')}</th>
                    <th>{t('Date')}</th>
                    <th>{t('Customer / Payer')}</th>
                    <th>{t('Purpose')}</th>
                    <th>{t('Farm / Crop')}</th>
                    <th className="rec-col-amount">{t('Amount')}</th>
                    <th>{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.items.length === 0 ? (
                    <tr><td colSpan={7} className="rec-empty-cell"><div className="rec-empty-state">{t('No records found for this report.')}</div></td></tr>
                  ) : report.items.map((r) => (
                    <tr key={r.id}>
                      <td className="rec-col-id">{r.receiptNo}</td>
                      <td>{r.receiptDateDisplay || r.receiptDate}</td>
                      <td>{r.payerName}</td>
                      <td>{t(r.purpose)}</td>
                      <td>{r.farm ? `${r.farm} ${r.crop ? `(${r.crop})` : ''}` : '—'}</td>
                      <td className="rec-col-amount"><strong>{r.finalAmountDisplay || formatCurrency(r.finalAmount)}</strong></td>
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

// ─── Main Receipts Component ──────────────────────────────────────────────────

export default function Receipts() {
  const { t } = useLocalization()
  // Data State
  const [records, setRecords] = useState([])
  const [buyers, setBuyers] = useState([])
  const [bankAccounts, setBankAccounts] = useState([])
  const [farms, setFarms] = useState([])
  const [crops, setCrops] = useState([])
  const [sales, setSales] = useState([])
  const [incomes, setIncomes] = useState([])
  const [collectionModes, setCollectionModes] = useState(COLLECTION_MODES)
  const [salesReceivablesTotal, setSalesReceivablesTotal] = useState(0)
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
  const [payerTypeFilter, setPayerTypeFilter] = useState('All Payers')
  const [modeFilter, setModeFilter] = useState('All Modes')
  const [farmFilter, setFarmFilter] = useState('')
  const [cropFilter, setCropFilter] = useState('')
  const [seasonFilter, setSeasonFilter] = useState('')
  const [showMoreFilters, setShowMoreFilters] = useState(false)

  // Sorting & Pagination
  const [sortBy, setSortBy] = useState('receiptDate')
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
      listReceiptBuyers(),
      listReceiptBankAccounts(),
      listReceiptFarms(),
      listReceiptCrops(),
      listOutstandingSales(),
      listOutstandingIncomes(),
      listCollectionModes(),
      getSalesReceivablesTotal(),
    ]).then(([bList, bankList, fList, cList, sList, incList, modesList, recTotal]) => {
      if (!active) return
      setBuyers(bList)
      setBankAccounts(bankList)
      setFarms(fList)
      setCrops(cList)
      setSales(sList)
      setIncomes(incList)
      setCollectionModes(modesList)
      setSalesReceivablesTotal(Number(recTotal || 0))
    }).catch((err) => {
      if (active) console.warn('[Receipts Ref] Error loading references:', err)
    })
    return () => { active = false }
  }, [])

  const [summary, setSummary] = useState({ totalReceipts: 0, totalReceived: 0, pendingReceivables: 0, thisMonthAmount: 0 })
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
    payerType: payerTypeFilter,
    collectionMode: modeFilter,
    farm: farmFilter,
    crop: cropFilter,
    season: seasonFilter,
    page,
    pageSize: PAGE_SIZE,
    sortBy,
    sortDescending: sortDir === 'desc',
  }), [statusFilter, debouncedSearch, dateFrom, dateTo, purposeFilter, payerTypeFilter, modeFilter, farmFilter, cropFilter, seasonFilter, page, sortBy, sortDir])

  // ─── Fetch Receipts & Summary ────────────────────────────────────────────────
  const fetchReceipts = useCallback(async () => {
    const reqId = ++fetchSeqRef.current
    setLoading(true)
    setLoadError('')
    try {
      const [pagedData, summaryData] = await Promise.all([
        listReceiptsPaged(queryFilters),
        getReceiptSummary(queryFilters),
      ])
      if (reqId !== fetchSeqRef.current) return
      setRecords(pagedData.items)
      setServerTotalCount(pagedData.totalCount)
      setIsServerPaged(pagedData.isServerPaged)
      const externalRec = summaryData?.externalReceivables != null
        ? Number(summaryData.externalReceivables)
        : salesReceivablesTotal
      setSummary({
        totalReceipts: Number(summaryData?.totalReceipts ?? 0),
        totalReceived: Number(summaryData?.totalReceived ?? 0),
        pendingReceivables: Number(summaryData?.pendingReceivables ?? 0) + externalRec,
        thisMonthAmount: Number(summaryData?.thisMonthAmount ?? 0),
      })
    } catch (err) {
      if (reqId !== fetchSeqRef.current) return
      console.error('[Receipts Fetch] Error:', err)
      setLoadError(err?.message || 'Unable to load receipts from the server. Please check your connection and retry.')
      setRecords([])
      setSummary({ totalReceipts: 0, totalReceived: 0, pendingReceivables: 0, thisMonthAmount: 0 })
    } finally {
      if (reqId === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [queryFilters, salesReceivablesTotal])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) fetchReceipts()
    })
    return () => { active = false }
  }, [fetchReceipts])

  // Date Preset & Reset Filters
  const handleDatePresetChange = (nextPreset) => {
    setDatePreset(nextPreset)
    const { from, to } = computeRecPresetRange(nextPreset)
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
    setPayerTypeFilter('All Payers')
    setModeFilter('All Modes')
    setFarmFilter('')
    setCropFilter('')
    setSeasonFilter('')
    setPage(1)
  }

  const advancedFilterCount = [
    purposeFilter !== 'All Purposes' ? purposeFilter : '',
    payerTypeFilter !== 'All Payers' ? payerTypeFilter : '',
    modeFilter !== 'All Modes' ? modeFilter : '',
    farmFilter,
    cropFilter,
    seasonFilter,
  ].filter(Boolean).length

  const safeLoadError = loadError && /ERR_NGROK|ngrok|Failed to fetch|NetworkError|ECONNREFUSED|502|503/i.test(loadError)
    ? 'Unable to connect to the Receipts service right now. Please check your connection and try again.'
    : loadError

  // Filter Active Count Helper
  const hasActiveFilters = Boolean(
    statusFilter !== 'All' ||
    search ||
    dateFrom ||
    dateTo ||
    purposeFilter !== 'All Purposes' ||
    payerTypeFilter !== 'All Payers' ||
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
      if (sortBy === 'finalAmount') {
        cmp = Number(a.finalAmount || 0) - Number(b.finalAmount || 0)
      } else if (sortBy === 'receiptNo') {
        cmp = String(a.receiptNo || '').localeCompare(String(b.receiptNo || ''))
      } else {
        cmp = String(a.receiptDate || '').localeCompare(String(b.receiptDate || ''))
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
      setSortDir(col === 'receiptDate' ? 'desc' : 'asc')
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
        const fresh = await getReceiptById(rec.id)
        setViewRecord(fresh)
      } catch {
        // Fallback to row record
      }
    }
  }

  const refreshSalesReceivablesTotal = useCallback(async () => {
    try {
      const recTotal = await getSalesReceivablesTotal()
      setSalesReceivablesTotal(Number(recTotal || 0))
    } catch {
      // Ignore fallback refresh error
    }
  }, [])

  const handleEditClick = async (rec) => {
    let target = rec
    if (rec?.id != null) {
      try {
        target = await getReceiptById(rec.id)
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
      await updateReceiptStatus(rec.id, nextStatus)
      showToast(`Receipt ${rec.receiptNo} marked as ${nextStatus}.`)
      await Promise.all([fetchReceipts(), refreshSalesReceivablesTotal()])
      setDataVersion((v) => v + 1)
    } catch (err) {
      showToast(err?.message || 'Failed to update receipt status.', 'error')
    } finally {
      setBusy(false)
    }
  }, [fetchReceipts, refreshSalesReceivablesTotal, showToast])

  const handleSaveReceipt = async (formValues) => {
    setBusy(true)
    try {
      if (editRecord?.id) {
        const saved = await updateReceipt(editRecord.id, formValues)
        showToast(`Receipt ${saved.receiptNo || formValues.receiptNo} updated successfully!`)
      } else {
        const saved = await createReceipt(formValues, records)
        showToast(`Receipt ${saved.receiptNo || formValues.receiptNo} recorded successfully!`)
      }
      setScreen('list')
      setEditRecord(null)
      setDataVersion((v) => v + 1)
      fetchReceipts()
      refreshSalesReceivablesTotal()
    } catch (err) {
      showToast(err.message || 'Error saving receipt', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await deleteReceipt(deleteTarget.id)
      showToast(`Receipt ${deleteTarget.receiptNo} deleted.`)
      setDeleteTarget(null)
      setDataVersion((v) => v + 1)
      fetchReceipts()
      refreshSalesReceivablesTotal()
    } catch (err) {
      showToast(err.message || 'Error deleting receipt', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleCancelConfirm = async (reason) => {
    if (!cancelTarget) return
    setBusy(true)
    try {
      await cancelReceipt(cancelTarget.id, reason)
      showToast(`Receipt ${cancelTarget.receiptNo} marked as Cancelled.`)
      setCancelTarget(null)
      setDataVersion((v) => v + 1)
      fetchReceipts()
      refreshSalesReceivablesTotal()
    } catch (err) {
      showToast(err.message || 'Error cancelling receipt', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleExportCSV = async () => {
    setExportingCsv(true)
    try {
      const blob = await exportReceiptsCsv(queryFilters)
      downloadBlobFile(blob, `receipts_export_${localDate()}.csv`)
    } catch (err) {
      showToast(err?.message || 'Unable to export receipts CSV from the server.', 'error')
    } finally {
      setExportingCsv(false)
    }
  }

  return (
    <div className="receipts-page">
      {/* Toast Notification */}
      {toast.msg && (
        <div className={`rec-toast ${toast.type === 'error' ? 'rec-toast-error' : ''}`} role="status">
          <span>{toast.type === 'error' ? '✗' : '✓'}</span>
          {toast.msg}
          <button type="button" onClick={() => setToast({ msg: '', type: 'success' })} aria-label="Dismiss">×</button>
        </div>
      )}

      {/* Page Header */}
      <FinancePageHeader
        moduleKey="receipts"
        breadcrumb={t('Receipts Management')}
        title={t('Receipts Management')}
        description={t('Record customer collections, sales produce receipts, rental income, and official receipt vouchers.')}
        actions={
          <>
            <button type="button" className="fin-btn-secondary" onClick={handleExportCSV} disabled={exportingCsv}>
              <DownloadSvgIcon />
              {exportingCsv ? t('Exporting...') : t('Export CSV')}
            </button>
            <button type="button" className="fin-btn-primary" onClick={handleAddClick} disabled={busy}>
              <PlusSvgIcon />
              {t('Record Receipt')}
            </button>
          </>
        }
      />

      {/* Module Tabs Switcher */}
      <div className="rec-module-tabs">
        <button
          type="button"
          className={`rec-module-tab-btn ${activeTab === 'registry' ? 'active' : ''}`}
          onClick={() => setActiveTab('registry')}
        >
          📋 {t('Receipt Registry & Ledger')}
        </button>
        <button
          type="button"
          className={`rec-module-tab-btn ${activeTab === 'reports' ? 'active' : ''}`}
          onClick={() => setActiveTab('reports')}
        >
          📊 {t('Reports & Collection Analytics')}
        </button>
      </div>

      {activeTab === 'registry' && (
        <>
          {/* Summary Cards */}
          <SummaryCards summary={summary} loading={loading} />

          {/* Load Error Banner */}
          {loadError && (
            <div className="rec-error-banner" role="alert">
              <span>⚠ {safeLoadError}</span>
              <button type="button" className="rec-error-retry-btn" onClick={fetchReceipts}>{t('Retry')}</button>
            </div>
          )}

          {/* Compact Primary Filter Toolbar */}
          <div className="rec-toolbar">
            {/* 1. Search Receipts */}
            <div className="rec-search-wrap">
              <span className="rec-search-icon" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                className="rec-input rec-search-input"
                placeholder={t('Search Receipts...')}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                aria-label={t('Search receipt records')}
              />
            </div>

            {/* 2. Date Range Dropdown + Calendar */}
            <ReceiptDateRangeFilter
              preset={datePreset}
              dateFrom={dateFrom}
              dateTo={dateTo}
              onPresetChange={handleDatePresetChange}
              onApplyCustomRange={handleApplyCustomRange}
            />

            {/* 3. Status Dropdown */}
            <div className="rec-select-wrap">
              <select
                className="rec-input rec-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setPage(1)
                }}
                aria-label={t('Filter by receipt status')}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{t(opt.label)}</option>
                ))}
              </select>
            </div>

            {/* 4. More Filters */}
            <button
              type="button"
              className={`rec-more-filters-btn ${showMoreFilters || advancedFilterCount > 0 ? 'active' : ''}`}
              onClick={() => setShowMoreFilters((v) => !v)}
              aria-expanded={showMoreFilters}
            >
              <span>{t('More Filters')}</span>
              {advancedFilterCount > 0 && <span className="rec-filter-count">{advancedFilterCount}</span>}
            </button>

            {/* 5. Reset Filters Button */}
            <button
              type="button"
              className="rec-reset-btn"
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
            <div className="rec-advanced-filters">
              <div className="rec-advanced-field">
                <label htmlFor="rec-purpose-filter">{t('Receipt Purpose / Category')}</label>
                <select
                  id="rec-purpose-filter"
                  className="rec-input rec-select"
                  value={purposeFilter}
                  onChange={(e) => {
                    setPurposeFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="All Purposes">{t('All Purposes')}</option>
                  {RECEIPT_PURPOSES.map((p) => (
                    <option key={p} value={p}>{t(p)}</option>
                  ))}
                </select>
              </div>
              <div className="rec-advanced-field">
                <label htmlFor="rec-payer-filter">{t('Payer / Customer')}</label>
                <select
                  id="rec-payer-filter"
                  className="rec-input rec-select"
                  value={payerTypeFilter}
                  onChange={(e) => {
                    setPayerTypeFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="All Payers">{t('All Payers')}</option>
                  {PAYER_TYPES.map((pt) => (
                    <option key={pt} value={pt}>{t(pt)}</option>
                  ))}
                </select>
              </div>
              <div className="rec-advanced-field">
                <label htmlFor="rec-mode-filter">{t('Payment Mode')}</label>
                <select
                  id="rec-mode-filter"
                  className="rec-input rec-select"
                  value={modeFilter}
                  onChange={(e) => {
                    setModeFilter(e.target.value)
                    setPage(1)
                  }}
                >
                  <option value="All Modes">{t('All Modes')}</option>
                  {collectionModes.map((m) => (
                    <option key={m} value={m}>{t(m)}</option>
                  ))}
                </select>
              </div>
              <div className="rec-advanced-field">
                <label htmlFor="rec-farm-filter">{t('Farm')}</label>
                <select
                  id="rec-farm-filter"
                  className="rec-input rec-select"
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
              <div className="rec-advanced-field">
                <label htmlFor="rec-crop-filter">{t('Crop')}</label>
                <select
                  id="rec-crop-filter"
                  className="rec-input rec-select"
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
              <div className="rec-advanced-field">
                <label htmlFor="rec-season-filter">{t('Season')}</label>
                <select
                  id="rec-season-filter"
                  className="rec-input rec-select"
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
            <div className="rec-active-chips">
              {purposeFilter !== 'All Purposes' && (
                <span className="rec-filter-chip">
                  {t('Purpose')}: {t(purposeFilter)}
                  <button type="button" onClick={() => { setPurposeFilter('All Purposes'); setPage(1) }} aria-label={t('Clear purpose filter')}>×</button>
                </span>
              )}
              {payerTypeFilter !== 'All Payers' && (
                <span className="rec-filter-chip">
                  {t('Payer')}: {t(payerTypeFilter)}
                  <button type="button" onClick={() => { setPayerTypeFilter('All Payers'); setPage(1) }} aria-label={t('Clear payer filter')}>×</button>
                </span>
              )}
              {modeFilter !== 'All Modes' && (
                <span className="rec-filter-chip">
                  {t('Mode')}: {t(modeFilter)}
                  <button type="button" onClick={() => { setModeFilter('All Modes'); setPage(1) }} aria-label={t('Clear mode filter')}>×</button>
                </span>
              )}
              {farmFilter && (
                <span className="rec-filter-chip">
                  {t('Farm')}: {farmFilter}
                  <button type="button" onClick={() => { setFarmFilter(''); setPage(1) }} aria-label={t('Clear farm filter')}>×</button>
                </span>
              )}
              {cropFilter && (
                <span className="rec-filter-chip">
                  {t('Crop')}: {cropFilter}
                  <button type="button" onClick={() => { setCropFilter(''); setPage(1) }} aria-label={t('Clear crop filter')}>×</button>
                </span>
              )}
              {seasonFilter && (
                <span className="rec-filter-chip">
                  {t('Season')}: {t(seasonFilter)}
                  <button type="button" onClick={() => { setSeasonFilter(''); setPage(1) }} aria-label={t('Clear season filter')}>×</button>
                </span>
              )}
            </div>
          )}

          {/* Receipt Registry Table */}
          <div className="rec-table-card">
            <div className="rec-table-wrap">
              <table className="rec-table" aria-label={t('Receipts registry table')}>
                <thead>
                  <tr>
                    <th onClick={() => toggleSort('receiptNo')} style={{ cursor: 'pointer' }}>
                      {t('Receipt No')} {sortBy === 'receiptNo' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    <th onClick={() => toggleSort('receiptDate')} style={{ cursor: 'pointer' }}>
                      {t('Date')} {sortBy === 'receiptDate' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    <th>{t('Purpose / Category')}</th>
                    <th>{t('Customer / Payer')}</th>
                    <th>{t('Reference')}</th>
                    <th className="rec-col-amount" onClick={() => toggleSort('finalAmount')} style={{ cursor: 'pointer' }}>
                      {t('Received Amount')} {sortBy === 'finalAmount' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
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
                      <td colSpan="10" className="rec-empty-cell">
                        <div className="rec-loading-spinner">{t('Loading receipts...')}</div>
                      </td>
                    </tr>
                  ) : loadError && records.length === 0 ? (
                    <tr>
                      <td colSpan="10" className="rec-empty-cell">
                        <div className="rec-empty-state">
                          <strong>{t('Unable to load receipt records')}</strong>
                          <p>{safeLoadError}</p>
                          <div className="rec-empty-actions">
                            <button type="button" className="rec-btn rec-btn-primary" onClick={fetchReceipts}>
                              {t('Retry Connection')}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedRecords.length === 0 ? (
                    <tr>
                      <td colSpan="10" className="rec-empty-cell">
                        <div className="rec-empty-state">
                          <strong>{t('No receipt records found')}</strong>
                          <p>
                            {hasActiveFilters
                              ? t('No receipt records match your current search or filters.')
                              : t('Record your first receipt to track crop sales collections and customer settlements.')}
                          </p>
                          <div className="rec-empty-actions">
                            {hasActiveFilters && (
                              <button type="button" className="rec-btn rec-btn-secondary" onClick={resetFilters}>
                                {t('Clear All Filters')}
                              </button>
                            )}
                            <button type="button" className="rec-btn rec-btn-primary" onClick={handleAddClick} disabled={busy}>
                              + {t('Record Receipt')}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedRecords.map((rec) => (
                      <tr key={rec.id}>
                        <td className="rec-col-id">
                          <strong>{rec.receiptNo}</strong>
                        </td>
                        <td>{rec.receiptDateDisplay || rec.receiptDate}</td>
                        <td>
                          <div className="rec-purpose-cell">
                            <strong title={rec.purpose}>{t(rec.purpose)}</strong>
                            {rec.category && <small title={rec.category}>{rec.category}</small>}
                          </div>
                        </td>
                        <td>
                          <div className="rec-payer-cell">
                            <strong title={rec.payerName}>{rec.payerName}</strong>
                            <small>{t(rec.payerType)}</small>
                          </div>
                        </td>
                        <td>
                          {rec.refType !== 'None' && rec.refNo ? (
                            <span className="rec-ref-pill" title={`${rec.refType}: ${rec.refNo}`}>{t(rec.refType)}: {rec.refNo}</span>
                          ) : (
                            <span className="rec-muted">—</span>
                          )}
                        </td>
                        <td className="rec-col-amount">
                          <strong className="rec-amount-text">{rec.finalAmountDisplay || formatCurrency(rec.finalAmount)}</strong>
                        </td>
                        <td>
                          <div className="rec-mode-cell">
                            <span>{t(rec.collectionMode)}</span>
                            <small title={rec.bankAccount}>{rec.bankAccount}</small>
                          </div>
                        </td>
                        <td>
                          <div className="rec-ref-cell">
                            {rec.transactionRef && <span title={rec.transactionRef}>{rec.transactionRef}</span>}
                            {rec.chequeNo && <small title={`CHQ: ${rec.chequeNo}`}>CHQ: {rec.chequeNo}</small>}
                            {!rec.transactionRef && !rec.chequeNo && <span className="rec-muted">—</span>}
                          </div>
                        </td>
                        <td><StatusBadge status={rec.status} /></td>
                        <td>
                          <div className="rec-actions">
                            <TableActionMenu items={[
                              { label: t('View Details'), icon: 'view', onClick: () => handleViewClick(rec) },
                              { label: t('Print Voucher'), icon: 'pay', onClick: () => setVoucherRecord(rec) },
                              { label: t('Edit Receipt'), icon: 'edit', onClick: () => handleEditClick(rec) },
                              rec.status !== 'Completed' ? { label: t('Mark Completed'), icon: 'pay', onClick: () => handleQuickStatusChange(rec, 'Completed') } : null,
                              rec.status !== 'Pending' && rec.status !== 'Cancelled' ? { label: t('Mark Pending'), icon: 'edit', onClick: () => handleQuickStatusChange(rec, 'Pending') } : null,
                              rec.status !== 'Cancelled' ? {
                                label: t('Cancel Receipt'),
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
            <div className="rec-table-footer">
              <span>
                {t('Showing')} <strong>{totalRecords > 0 ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, totalRecords)}</strong> {t('of')} <strong>{totalRecords}</strong> {t('collections')}
              </span>
              <div className="rec-pagination">
                <button type="button" aria-label={t('Previous page')} disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>‹</button>
                {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                  const p = totalPages <= 7 ? i + 1 : Math.max(1, Math.min(totalPages - 6, currentPage - 3)) + i
                  return (
                    <button
                      key={p}
                      type="button"
                      className={currentPage === p ? 'rec-page-active' : ''}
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
        <ReceiptForm
          initialData={editRecord}
          onSave={handleSaveReceipt}
          onCancel={() => {
            setScreen('list')
            setEditRecord(null)
          }}
          saving={busy}
          buyers={buyers}
          bankAccounts={bankAccounts}
          farms={farms}
          crops={crops}
          sales={sales}
          incomes={incomes}
          collectionModes={collectionModes}
        />
      )}

      {/* View Modal */}
      {viewRecord && (
        <ViewReceiptModal
          record={viewRecord}
          onClose={() => setViewRecord(null)}
          onPrintVoucher={(rec) => setVoucherRecord(rec)}
          onEdit={(rec) => handleEditClick(rec)}
        />
      )}

      {/* Printable Voucher Modal */}
      {voucherRecord && (
        <PrintableReceiptVoucherModal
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

      {/* Cancel Receipt Dialog */}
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
