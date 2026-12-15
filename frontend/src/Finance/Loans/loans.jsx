import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocalization } from '../../LocalizationContext.jsx'
import TableActionMenu from '../../TableActionMenu'
import './loans.css'
import { loanService } from './loanService'
import { downloadBlobFile, escapeCsvCell } from '../financeCsvUtils'
import FinancePageHeader, { DownloadSvgIcon, PlusSvgIcon } from '../FinancePageHeader'
import {
  LandmarkIcon,
  WalletIcon,
  ReceiptTextIcon,
  CalendarIcon,
  FileTextIcon,
  CheckCircleIcon,
  CoinsIcon,
  ShieldCheckIcon,
  DownloadIcon,
  PlusIcon,
  SearchIcon,
  PrinterIcon,
} from './LoanIcons'

// Loan Types for Indian Agricultural & Farm Operations
const LOAN_TYPES = [
  'Crop Loan (KCC)',
  'Agricultural Equipment Loan',
  'Tractor & Machinery Loan',
  'Tractor / Equipment Loan',
  'Drip Irrigation Loan',
  'Farm Development Loan',
  'Dairy & Livestock Loan',
  'Land Purchase / Development',
  'Gold Loan (Agri)',
  'Working Capital Loan',
  'Term Loan',
  'Other',
]

// Common Banks / Lenders
const COMMON_BANKS = [
  'District Cooperative Central Bank (DCCB)',
  'State Bank of India (Agri Branch)',
  'HDFC Bank (Rural Finance)',
  'Canara Bank (Kisan Credit)',
  'Nabard Primary Agri Co-op (PACS)',
  'Punjab National Bank (Rural)',
  'Bank of Baroda',
  'ICICI Bank Rural',
  'Local Microfinance / Other',
]

// Payment Modes
const PAYMENT_MODES = [
  'Bank Transfer / NEFT / RTGS',
  'Auto Debit / ECS',
  'Cash',
  'Cheque',
  'UPI',
  'Other',
]

// Repayment Frequencies
const FREQUENCIES = [
  'Monthly',
  'Quarterly',
  'Half-Yearly',
  'Yearly'
]

// 10 Standard Loan Reports
const REPORT_TYPES = [
  { id: 'summary', name: '1. Loan Summary Report' },
  { id: 'outstanding', name: '2. Loan-wise Outstanding Report' },
  { id: 'schedule', name: '3. EMI Repayment Schedule Report' },
  { id: 'upcoming', name: '4. Upcoming EMI Report (Next 30 Days)' },
  { id: 'overdue', name: '5. Overdue Installments & Penalties Report' },
  { id: 'principal-repayment', name: '6. Principal Repayment Ledger' },
  { id: 'interest-paid', name: '7. Interest & Charges Paid Report' },
  { id: 'disbursement-history', name: '8. Loan Disbursement History' },
  { id: 'payment-history', name: '9. Complete Payment Vouchers History' },
  { id: 'closure-statement', name: '10. Loan Closure & Payoff Statements' },
]

// Financial Calculation & Formatting Helpers
function formatCurrency(val) {
  const num = Number(val) || 0
  return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 })
}

function parseAmount(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val
  if (!val) return 0
  const clean = String(val).replace(/[^0-9.-]/g, '')
  const num = parseFloat(clean)
  return isNaN(num) ? 0 : num
}

function parseRate(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val
  if (!val) return 0
  const clean = String(val).replace(/[^0-9.]/g, '')
  const num = parseFloat(clean)
  return isNaN(num) ? 0 : num
}

function formatDate(val) {
  if (!val) return '—'
  const dateOnly = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (dateOnly) {
    const [, year, month, day] = dateOnly
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return `${day} ${months[parseInt(month, 10) - 1]} ${year}`
  }
  return val
}

function todayDate() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function uniqueSuffix() {
  return `${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`
}

function normalizeLoan(raw) {
  const id = raw.loanId ?? raw.id
  const sanction = Number(raw.sanctionAmount ?? 0)
  const disbursed = Number(raw.disbursedAmount ?? 0)
  const outAmount = Number(raw.outstandingAmount ?? raw.outstandingPrincipal ?? 0)
  const outPrincipal = Number(raw.outstandingPrincipal ?? raw.outstandingAmount ?? 0)
  return {
    ...raw,
    id,
    loanId: id,
    loanNo: raw.loanNo || '',
    loanType: raw.loanType || '',
    loanPurpose: raw.loanPurpose || '',
    remarks: raw.remarks || '',
    bankName: raw.bankLender || raw.bankName || '',
    sanctionAmount: Number.isFinite(sanction) ? sanction : 0,
    disbursedAmount: Number.isFinite(disbursed) ? disbursed : 0,
    outstandingAmount: Number.isFinite(outAmount) ? outAmount : 0,
    outstandingPrincipal: Number.isFinite(outPrincipal) ? outPrincipal : 0,
    emi: Number(raw.emi ?? raw.emiAmount ?? 0) || 0,
    startDate: raw.startDate?.slice(0, 10) || '',
    endDate: raw.endDate?.slice(0, 10) || '',
    nextEmiDueDate: raw.nextEmiDueDate?.slice(0, 10) || '',
  }
}

function normalizePayment(raw) {
  return {
    ...raw,
    id: raw.voucherNo || String(raw.paymentId ?? raw.id ?? ''),
    loanNo: raw.loanNo || '',
    paymentMode: raw.paymentMode || '',
    paymentDate: raw.paymentDate?.slice(0, 10) || '',
    principal: Number(raw.principal ?? 0) || 0,
    interest: Number(raw.interest ?? 0) || 0,
    penalty: Number(raw.penalty ?? 0) || 0,
    totalPayment: Number(raw.totalPayment ?? 0) || 0,
  }
}

export default function Loans() {
  const { t } = useLocalization()
  // Navigation Views: 'loans' | 'payments' | 'schedules' | 'disbursements' | 'reports'
  const [view, setView] = useState('loans')

  const [loans, setLoans] = useState([])
  const [payments, setPayments] = useState([])
  const [summary, setSummary] = useState(null)
  const [paymentSummary, setPaymentSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [apiError, setApiError] = useState('')
  const [modalError, setModalError] = useState('')
  const [toast, setToast] = useState('')

  // Modals state
  const [loanModal, setLoanModal] = useState(null) // null | { isEdit: boolean, data: object }
  const [paymentModal, setPaymentModal] = useState(null) // null | { isEdit: boolean, data: object }
  const [disbursementModal, setDisbursementModal] = useState(null) // null | { loanId: number, loanNo: string, ... }
  const [bankAccountsList, setBankAccountsList] = useState([])

  useEffect(() => {
    loanService.bankAccounts().then(setBankAccountsList).catch(() => {})
  }, [])
  const [closeModal, setCloseModal] = useState(null) // null | { loan: object }
  const [viewLoanDetails, setViewLoanDetails] = useState(null) // null | detailed loan object
  const [detailTab, setDetailTab] = useState('overview') // 'overview' | 'schedule' | 'disbursements' | 'payments' | 'documents' | 'settlement'
  const [deleteConfirm, setDeleteConfirm] = useState(null) // null | { type: 'loan', item: object }

  // Schedules View state
  const [scheduleLoanNo, setScheduleLoanNo] = useState('')
  const [activeLoanSchedule, setActiveLoanSchedule] = useState([])
  const [loadingSchedule, setLoadingSchedule] = useState(false)

  // Reports View state
  const [activeReportId, setActiveReportId] = useState('summary')
  const [reportData, setReportData] = useState([])
  const [loadingReport, setLoadingReport] = useState(false)
  const [reportFromDate, setReportFromDate] = useState('')
  const [reportToDate, setReportToDate] = useState('')
  const [reportBankFilter, setReportBankFilter] = useState('All')
  const [reportTypeFilter, setReportTypeFilter] = useState('All')
  const [reportStatusFilter, setReportStatusFilter] = useState('All')

  // Document Upload State
  const [uploadDocType, setUploadDocType] = useState('Sanction Letter')
  const [uploadingDoc, setUploadingDoc] = useState(false)

  // Filters for lists
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [typeFilter, setTypeFilter] = useState('All')
  const [bankFilter, setBankFilter] = useState('All')
  const [paymentModeFilter, setPaymentModeFilter] = useState('All')
  const [selectedLoanFilter, setSelectedLoanFilter] = useState('All')
  const [disbursementQuery, setDisbursementQuery] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 8

  const toastTimerRef = useRef(null)
  const reportReqIdRef = useRef(0)

  useEffect(() => () => clearTimeout(toastTimerRef.current), [])

  // Close topmost modal on Escape
  useEffect(() => {
    const hasModal = Boolean(deleteConfirm || viewLoanDetails || closeModal || disbursementModal || paymentModal || loanModal)
    if (!hasModal) return undefined
    const handleEsc = (e) => {
      if (e.key !== 'Escape' || saving) return
      if (deleteConfirm) setDeleteConfirm(null)
      else if (viewLoanDetails) setViewLoanDetails(null)
      else if (closeModal) setCloseModal(null)
      else if (disbursementModal) setDisbursementModal(null)
      else if (paymentModal) setPaymentModal(null)
      else if (loanModal) setLoanModal(null)
      setModalError('')
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [deleteConfirm, viewLoanDetails, closeModal, disbursementModal, paymentModal, loanModal, saving])

  const showToast = (msg) => {
    clearTimeout(toastTimerRef.current)
    setToast(msg)
    toastTimerRef.current = setTimeout(() => setToast(''), 3500)
  }

  // Load schedule for specific loan
  const loadLoanSchedule = useCallback(async (loanId) => {
    if (!loanId) {
      setActiveLoanSchedule([])
      return
    }
    setLoadingSchedule(true)
    try {
      const schedule = await loanService.schedule(loanId)
      setActiveLoanSchedule(schedule || [])
    } catch (error) {
      console.error('[Error loading schedule]:', error)
      setApiError(error.friendlyMessage || error.message || 'Unable to load loan schedule.')
    } finally {
      setLoadingSchedule(false)
    }
  }, [])

  // Load Main Data
  const loadData = useCallback(async (isActive = () => true) => {
    try {
      const [records, paid, totals, paidTotals] = await Promise.all([
        loanService.list(),
        loanService.payments(),
        loanService.summary().catch(err => { console.warn('Loan summary notice:', err); return null; }),
        loanService.paymentSummary().catch(err => { console.warn('Payment summary notice:', err); return null; }),
      ])
      if (!isActive()) return
      const normalizedLoans = (records || []).map(normalizeLoan)
      setLoans(normalizedLoans)
      setPayments((paid || []).map(normalizePayment))
      setSummary(totals || null)
      setPaymentSummary(paidTotals || null)
      setApiError('')
      setScheduleLoanNo((prev) => {
        if (prev && normalizedLoans.some((l) => l.loanNo === prev)) return prev
        return normalizedLoans[0]?.loanNo || ''
      })
    } catch (error) {
      if (!isActive()) return
      console.warn('[Loans loadData notice]:', error)
      setApiError(error.friendlyMessage || error.message)
    }
  }, [])

  useEffect(() => {
    let active = true
    const init = async () => {
      await loadData(() => active)
      if (active) setLoading(false)
    }
    init()
    return () => { active = false }
  }, [loadData])

  // Action mutation runner
  const mutate = async (action, closeCallback, successMessage, { insideModal = false } = {}) => {
    if (saving) return
    setSaving(true)
    setApiError('')
    setModalError('')
    try {
      const result = await action()
      if (closeCallback) closeCallback()
      const msg = typeof successMessage === 'function' ? successMessage(result) : successMessage
      if (msg) showToast(msg)
      await loadData()
      if (view === 'schedules' && scheduleLoanNo) {
        const currentTarget = loans.find((l) => l.loanNo === scheduleLoanNo)
        if (currentTarget) await loadLoanSchedule(currentTarget.loanId)
      }
    } catch (error) {
      const msg = error.friendlyMessage || error.message || 'Operation failed.'
      if (insideModal) setModalError(msg)
      else setApiError(msg)
    } finally {
      setSaving(false)
    }
  }

  // Load report data with race guard & date validation
  const loadReportData = useCallback(async () => {
    if (reportFromDate && reportToDate && reportFromDate > reportToDate) {
      setApiError('Report "From" date cannot be later than "To" date.')
      setReportData([])
      return
    }
    const reqId = ++reportReqIdRef.current
    setLoadingReport(true)
    try {
      const params = {}
      if (reportFromDate) params.fromDate = reportFromDate
      if (reportToDate) params.toDate = reportToDate
      if (reportBankFilter !== 'All') params.bank = reportBankFilter
      if (reportTypeFilter !== 'All') params.loanType = reportTypeFilter
      if (reportStatusFilter !== 'All') params.status = reportStatusFilter

      const data = await loanService.report(activeReportId, params)
      if (reqId !== reportReqIdRef.current) return
      setReportData(Array.isArray(data) ? data : [])
      setApiError('')
    } catch (error) {
      if (reqId !== reportReqIdRef.current) return
      console.error('[Error loading report]:', error)
      setApiError(error.friendlyMessage || error.message || 'Unable to load loan report.')
    } finally {
      if (reqId === reportReqIdRef.current) setLoadingReport(false)
    }
  }, [activeReportId, reportFromDate, reportToDate, reportBankFilter, reportTypeFilter, reportStatusFilter])

  useEffect(() => {
    if (view !== 'reports') return undefined
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) loadReportData()
    })
    return () => { cancelled = true }
  }, [view, loadReportData])

  // Recalculate schedule handler
  const handleRecalculateSchedule = async (loanId) => {
    await mutate(
      () => loanService.recalculateSchedule(loanId),
      () => loadLoanSchedule(loanId),
      'Repayment schedule recalculated based on current outstanding principal.'
    )
  }

  // Authoritative Backend KPI Figures (from GET /api/Loan/summary & /api/Loan/payment-summary)
  const totalSanctioned = Number(summary?.totalSanctioned ?? 0)
  const totalDisbursed = Number(summary?.totalDisbursed ?? 0)
  const totalOutstanding = Number(summary?.totalOutstanding ?? 0)
  const activeLoansCount = Number(summary?.activeLoans ?? 0)
  const totalLoansCount = Number(summary?.totalLoans ?? 0)

  const totalAmountPaid = Number(paymentSummary?.totalAmountPaid ?? 0)
  const totalPrincipalPaid = Number(paymentSummary?.principalReductions ?? 0)
  const totalInterestPaid = Number(paymentSummary?.interestAndCharges ?? 0)

  const totalRepaidPct = totalSanctioned > 0 ? (totalPrincipalPaid / totalSanctioned) * 100 : 0

  // Filtered Loans
  const filteredLoans = useMemo(() => {
    const q = query.trim().toLowerCase()
    return loans.filter((loan) => {
      const matchText = !q ||
        (loan.loanNo || '').toLowerCase().includes(q) ||
        (loan.loanAccountNo && loan.loanAccountNo.toLowerCase().includes(q)) ||
        (loan.bankName || '').toLowerCase().includes(q) ||
        (loan.loanType || '').toLowerCase().includes(q) ||
        (loan.remarks && loan.remarks.toLowerCase().includes(q))

      const matchStatus = statusFilter === 'All' || loan.status === statusFilter
      const matchType = typeFilter === 'All' || loan.loanType === typeFilter
      const matchBank = bankFilter === 'All' || loan.bankName === bankFilter
      return matchText && matchStatus && matchType && matchBank
    })
  }, [loans, query, statusFilter, typeFilter, bankFilter])

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    const q = query.trim().toLowerCase()
    return payments.filter((p) => {
      const matchText = !q ||
        (p.loanNo || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q) ||
        (p.paymentMode || '').toLowerCase().includes(q) ||
        (p.referenceNo && p.referenceNo.toLowerCase().includes(q)) ||
        (p.remarks && p.remarks.toLowerCase().includes(q))

      const matchMode = paymentModeFilter === 'All' || p.paymentMode === paymentModeFilter
      const matchLoan = selectedLoanFilter === 'All' || p.loanNo === selectedLoanFilter
      return matchText && matchMode && matchLoan
    })
  }, [payments, query, paymentModeFilter, selectedLoanFilter])

  // Disbursements flattened list
  const allDisbursements = useMemo(() => {
    const list = []
    loans.forEach(l => {
      if (l.disbursements && l.disbursements.length > 0) {
        l.disbursements.forEach(d => {
          list.push({ ...d, loanNo: l.loanNo, bankName: l.bankName, loanType: l.loanType })
        })
      }
    })
    return list.sort((a, b) => new Date(b.disbursementDate) - new Date(a.disbursementDate))
  }, [loans])

  const filteredDisbursements = useMemo(() => {
    const q = disbursementQuery.trim().toLowerCase()
    return allDisbursements.filter((d) => {
      if (!q) return true
      return (
        (d.disbursementNo || '').toLowerCase().includes(q) ||
        (d.loanNo || '').toLowerCase().includes(q) ||
        (d.bankName || '').toLowerCase().includes(q) ||
        (d.bankAccount || '').toLowerCase().includes(q) ||
        (d.referenceNo || '').toLowerCase().includes(q)
      )
    })
  }, [allDisbursements, disbursementQuery])

  const eligiblePaymentLoans = useMemo(
    () => loans.filter((l) => l.status !== 'Closed'),
    [loans]
  )

  const eligibleDisbursementLoan = useMemo(
    () => loans.find((l) => l.status !== 'Closed' && l.disbursedAmount < l.sanctionAmount),
    [loans]
  )

  // Pagination for Active View
  const activeList = view === 'loans'
    ? filteredLoans
    : (view === 'payments' ? filteredPayments : (view === 'disbursements' ? filteredDisbursements : []))
  const pageCount = Math.max(1, Math.ceil(activeList.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pagedRecords = activeList.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  // Open Add Loan
  const handleOpenAddLoan = () => {
    setModalError('')
    const nextNum = Math.max(0, ...loans.map((loan) => Number((loan.loanNo || '').split('-').at(-1)) || 0)) + 1
    const generatedCode = `LOAN-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`
    setLoanModal({
      isEdit: false,
      data: {
        loanNo: generatedCode,
        loanAccountNo: '',
        bankName: '',
        loanType: 'Crop Loan (KCC)',
        loanPurpose: 'Seasonal agricultural cultivation & farm inputs financing',
        sanctionAmount: '',
        disbursedAmount: '',
        interestRate: '7.0',
        interestType: 'Fixed',
        tenureMonths: 12,
        repaymentFrequency: 'Monthly',
        startDate: todayDate(),
        endDate: '',
        emi: '',
        outstandingAmount: '',
        processingFees: '0',
        status: 'Active',
        remarks: '',
      },
    })
  }

  // Open Edit Loan
  const handleOpenEditLoan = (loan) => {
    setModalError('')
    setLoanModal({
      isEdit: true,
      data: {
        ...loan,
        bankName: loan.bankName || loan.bankLender || '',
        tenureMonths: loan.tenureMonths || 12,
        repaymentFrequency: loan.repaymentFrequency || 'Monthly',
        interestType: loan.interestType || 'Fixed',
      },
    })
  }

  const resolveAccountSelection = (accountKey) => {
    const match = bankAccountsList.find((a) => a.key === accountKey)
    if (!match) return { bankAccountId: undefined, cashAccountId: undefined, bankAccount: undefined }
    return {
      bankAccountId: match.accountKind === 'Bank' ? match.apiId : undefined,
      cashAccountId: match.accountKind === 'Cash' ? match.apiId : undefined,
      bankAccount: match.displayName,
    }
  }

  const getLoanAccountKey = (loan) => {
    if (!loan) return ''
    if (loan.bankAccountId) return `bank:${loan.bankAccountId}`
    if (loan.cashAccountId) return `cash:${loan.cashAccountId}`
    return ''
  }

  // Save Loan
  const handleSaveLoan = (e) => {
    e.preventDefault()
    setModalError('')
    const form = e.currentTarget
    const formData = new FormData(form)

    const sanction = parseAmount(formData.get('sanctionAmount'))
    if (sanction <= 0) {
      setModalError('Please enter a valid sanction amount greater than ₹0.')
      return
    }

    const rate = parseRate(formData.get('interestRate'))
    if (rate < 0 || rate > 100) {
      setModalError('Interest rate must be between 0% and 100%.')
      return
    }
    const tenureRaw = Number(formData.get('tenureMonths'))
    if (!Number.isFinite(tenureRaw) || tenureRaw < 1) {
      setModalError('Loan tenure must be at least 1 month.')
      return
    }
    const tenure = Math.round(tenureRaw)
    const frequency = formData.get('repaymentFrequency') || 'Monthly'
    const disbursedRaw = formData.get('disbursedAmount')
    const statusVal = formData.get('status') || 'Active'
    const disbursed = disbursedRaw !== '' ? parseAmount(disbursedRaw) : (statusVal === 'Pending' ? 0 : sanction)

    if (disbursed < 0) {
      setModalError('Disbursed amount cannot be negative.')
      return
    }
    if (disbursed > sanction) {
      setModalError('Disbursed amount cannot exceed the sanctioned amount without an authorized revision.')
      return
    }

    const emiRaw = formData.get('emi')
    const emiVal = emiRaw !== '' ? parseAmount(emiRaw) : undefined
    if (emiVal !== undefined && emiVal < 0) {
      setModalError('Scheduled EMI cannot be negative.')
      return
    }
    const processingFees = parseAmount(formData.get('processingFees'))
    if (processingFees < 0) {
      setModalError('Processing fees cannot be negative.')
      return
    }

    const startDate = formData.get('startDate') || todayDate()
    const endDateStr = formData.get('endDate') || undefined
    if (endDateStr && endDateStr < startDate) {
      setModalError('Loan End Date cannot be earlier than Start Date.')
      return
    }
    const outRaw = formData.get('outstandingAmount')
    const outVal = outRaw !== '' ? parseAmount(outRaw) : undefined
    if (outVal !== undefined && outVal < 0) {
      setModalError('Current outstanding principal cannot be negative.')
      return
    }

    const { bankAccountId, cashAccountId } = resolveAccountSelection(formData.get('accountKey') || '')
    const newLoanObj = {
      loanNo: formData.get('loanNo')?.trim() || undefined,
      loanAccountNo: formData.get('loanAccountNo')?.trim() || '',
      bankName: formData.get('bankName')?.trim() || 'Cooperative Bank',
      loanType: formData.get('loanType') || 'Crop Loan (KCC)',
      loanPurpose: formData.get('loanPurpose')?.trim() || '',
      sanctionAmount: sanction,
      disbursedAmount: disbursed,
      interestRate: rate,
      interestType: formData.get('interestType') || 'Fixed',
      tenureMonths: tenure,
      repaymentFrequency: frequency,
      startDate,
      endDate: endDateStr,
      emi: emiVal,
      outstandingAmount: outVal,
      processingFees,
      status: statusVal,
      remarks: formData.get('remarks')?.trim() || '',
      bankAccountId,
      cashAccountId,
    }

    if (
      newLoanObj.loanNo &&
      loans.some(
        (l) =>
          (l.loanNo || '').toLowerCase() === newLoanObj.loanNo.toLowerCase() &&
          (!loanModal.isEdit || l.loanId !== loanModal.data.loanId)
      )
    ) {
      setModalError('This loan number already exists.')
      return
    }

    mutate(
      () => loanService.save(newLoanObj, loanModal.isEdit ? loanModal.data.loanId : undefined),
      () => setLoanModal(null),
      `Loan ${newLoanObj.loanNo} successfully saved with complete amortization schedule.`,
      { insideModal: true }
    )
  }

  // Delete Loan Safe Handler
  const handleDeleteLoan = () => {
    if (!deleteConfirm || deleteConfirm.type !== 'loan') return
    const target = deleteConfirm.item
    mutate(
      () => loanService.remove(target.loanId ?? target.id),
      () => setDeleteConfirm(null),
      `Loan ${target.loanNo} deleted.`,
      { insideModal: true }
    )
  }

  // Open Payment Modal
  const handleOpenAddPayment = (preselectedLoanNo = '', installmentNo = null) => {
    setModalError('')
    const nonClosed = loans.filter((l) => l.status !== 'Closed')
    if (nonClosed.length === 0) {
      setApiError('No open loans are available for recording payments.')
      return
    }
    const year = new Date().getFullYear()
    const suffix = String(Date.now()).slice(-4)
    const nextPayId = `VCH-LN-${year}-${String(payments.length + 1).padStart(3, '0')}-${suffix}`
    const preselectedValid = preselectedLoanNo && nonClosed.some((l) => l.loanNo === preselectedLoanNo)
    const defaultLoan = preselectedValid ? preselectedLoanNo : (nonClosed.find((l) => l.status === 'Active')?.loanNo || nonClosed[0]?.loanNo || '')
    const targetLoan = nonClosed.find((l) => l.loanNo === defaultLoan)

    let defPrincipal = ''
    let defInterest = ''
    let defEmi = targetLoan?.emi || 0

    if (targetLoan && targetLoan.emi > 0) {
      const periods = targetLoan.repaymentFrequency === 'Quarterly' ? 4
        : targetLoan.repaymentFrequency === 'Half-Yearly' ? 2
        : (targetLoan.repaymentFrequency === 'Annual' || targetLoan.repaymentFrequency === 'Yearly') ? 1
        : 12
      const periodRate = (targetLoan.interestRate / 100) / periods
      const principalBase = targetLoan.outstandingPrincipal ?? targetLoan.sanctionAmount
      const estInterest = Math.round((principalBase * periodRate) * 100) / 100
      defInterest = Math.min(targetLoan.emi, estInterest)
      defPrincipal = Math.round(Math.max(0, targetLoan.emi - defInterest) * 100) / 100
    }

    setPaymentModal({
      isEdit: false,
      data: {
        voucherNo: nextPayId,
        loanNo: defaultLoan,
        installmentNumber: installmentNo,
        paymentDate: todayDate(),
        principal: defPrincipal,
        interest: defInterest,
        penalty: 0,
        totalPayment: defEmi,
        paymentMode: 'Bank Transfer / NEFT / RTGS',
        accountKey: getLoanAccountKey(targetLoan),
        referenceNo: '',
        remarks: '',
        paymentType: 'Regular EMI',
      },
    })
  }

  // Save Payment
  const handleSavePayment = (e) => {
    e.preventDefault()
    setModalError('')
    const form = e.currentTarget
    const formData = new FormData(form)

    const loanNo = formData.get('loanNo')
    const principal = parseAmount(formData.get('principal'))
    const interest = parseAmount(formData.get('interest'))
    const penalty = parseAmount(formData.get('penalty'))
    if (principal < 0 || interest < 0 || penalty < 0) {
      setModalError('Principal, interest, and penalty amounts cannot be negative.')
      return
    }
    const totalPayment = principal + interest + penalty

    if (totalPayment <= 0) {
      setModalError('Total payment amount must be greater than ₹0.')
      return
    }

    const targetLoan = loans.find((l) => l.loanNo === loanNo)
    if (!targetLoan || targetLoan.status === 'Closed') {
      setModalError('Selected loan is closed or was not found.')
      return
    }

    const maxPrincipal = targetLoan.outstandingPrincipal ?? targetLoan.outstandingAmount ?? 0
    if (principal > maxPrincipal) {
      setModalError(`Principal payment (₹${principal.toLocaleString('en-IN')}) cannot exceed the current outstanding principal (₹${maxPrincipal.toLocaleString('en-IN')}).`)
      return
    }

    const instRaw = formData.get('installmentNumber')
    const instNum = instRaw ? parseInt(instRaw, 10) : undefined
    if (instNum !== undefined && (!Number.isFinite(instNum) || instNum < 1)) {
      setModalError('Installment number must be a positive integer.')
      return
    }

    const { bankAccountId, cashAccountId, bankAccount } = resolveAccountSelection(formData.get('accountKey') || '')
    const paymentObj = {
      voucherNo: formData.get('voucherNo')?.trim() || undefined,
      loanNo,
      installmentNumber: instNum,
      paymentDate: formData.get('paymentDate') || todayDate(),
      principal,
      interest,
      penalty,
      totalPayment,
      paymentMode: formData.get('paymentMode') || 'Bank Transfer / NEFT / RTGS',
      bankAccountId,
      cashAccountId,
      bankAccount,
      referenceNo: formData.get('referenceNo')?.trim() || undefined,
      remarks: formData.get('remarks')?.trim() || '',
      paymentType: formData.get('paymentType') || 'Regular EMI',
    }

    mutate(
      () => loanService.recordPayment(targetLoan.loanId, paymentObj),
      () => setPaymentModal(null),
      (saved) => `Payment voucher ${saved?.voucherNo || paymentObj.voucherNo || 'auto-generated'} recorded for loan ${loanNo}.`,
      { insideModal: true }
    )
  }

  // Open Disbursement Modal
  const handleOpenDisbursement = (loan) => {
    setModalError('')
    const year = new Date().getFullYear()
    const prefix = `DSB-${year}-`
    let maxSeq = Number(loan.disbursementsCount ?? loan.disbursements?.length ?? 0)
    if (loan.disbursedAmount > 0 && maxSeq === 0) maxSeq = 1
    allDisbursements.forEach((d) => {
      if (d.disbursementNo && d.disbursementNo.startsWith(prefix)) {
        const n = parseInt(d.disbursementNo.slice(prefix.length), 10)
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n
      }
    })
    const nextDsbNo = `${prefix}${String(maxSeq + 1).padStart(3, '0')}-${String(Date.now()).slice(-3)}`
    const availableToDisburse = Math.max(0, loan.sanctionAmount - (loan.disbursedAmount ?? 0))

    setDisbursementModal({
      loanId: loan.loanId,
      loanNo: loan.loanNo,
      bankName: loan.bankName,
      sanctionAmount: loan.sanctionAmount,
      disbursedAmount: loan.disbursedAmount ?? 0,
      availableToDisburse,
      disbursementNo: nextDsbNo,
      disbursementDate: todayDate(),
      amount: availableToDisburse,
      bankAccount: loan.bankName,
      accountKey: getLoanAccountKey(loan),
      referenceNo: '',
      remarks: 'Subsequent tranche disbursement for crop operation',
    })
  }

  // Save Disbursement
  const handleSaveDisbursement = (e) => {
    e.preventDefault()
    setModalError('')
    const form = e.currentTarget
    const formData = new FormData(form)

    const amount = parseAmount(formData.get('disbursedAmount'))
    if (amount <= 0) {
      setModalError('Please enter a valid disbursement amount greater than ₹0.')
      return
    }

    if (amount > disbursementModal.availableToDisburse) {
      setModalError(`Disbursement amount (₹${amount.toLocaleString('en-IN')}) exceeds remaining sanctioned limit (₹${disbursementModal.availableToDisburse.toLocaleString('en-IN')}).`)
      return
    }

    const dsbNo = formData.get('disbursementNo')?.trim()
    if (dsbNo && allDisbursements.some((d) => String(d.disbursementNo || '').toLowerCase() === dsbNo.toLowerCase())) {
      setModalError(`Disbursement number "${dsbNo}" already exists. Please use a unique disbursement number.`)
      return
    }

    const { bankAccountId, cashAccountId, bankAccount } = resolveAccountSelection(formData.get('accountKey') || disbursementModal.accountKey || '')
    const dsbObj = {
      disbursementNo: dsbNo,
      disbursementDate: formData.get('disbursementDate') || todayDate(),
      disbursedAmount: amount,
      bankAccount: bankAccount || formData.get('bankAccount')?.trim() || disbursementModal.bankName,
      bankAccountId,
      cashAccountId,
      referenceNo: formData.get('referenceNo')?.trim() || undefined,
      remarks: formData.get('remarks')?.trim() || '',
    }

    mutate(
      () => loanService.recordDisbursement(disbursementModal.loanId, dsbObj),
      () => setDisbursementModal(null),
      `Disbursement ${dsbObj.disbursementNo} of ${formatCurrency(amount)} recorded.`,
      { insideModal: true }
    )
  }

  // Open Loan Closure Modal
  const handleOpenCloseLoan = (loan) => {
    setModalError('')
    setCloseModal({
      loan,
      closedDate: todayDate(),
      settlementAmount: loan.outstandingPrincipal ?? loan.outstandingAmount ?? 0,
      paymentMode: 'Bank Transfer / NEFT / RTGS',
      accountKey: getLoanAccountKey(loan),
      referenceNo: '',
      remarks: 'Full loan payoff, settlement and account closure',
    })
  }

  // Save Loan Closure
  const handleSaveCloseLoan = (e) => {
    e.preventDefault()
    setModalError('')
    const form = e.currentTarget
    const formData = new FormData(form)

    const finalSettlementAmount = parseAmount(formData.get('finalSettlementAmount'))
    if (finalSettlementAmount < 0) {
      setModalError('Final settlement amount cannot be negative.')
      return
    }

    const { bankAccountId, cashAccountId, bankAccount } = resolveAccountSelection(formData.get('accountKey') || '')
    const closureObj = {
      closedDate: formData.get('closedDate') || todayDate(),
      finalSettlementAmount,
      paymentMode: formData.get('paymentMode') || 'Bank Transfer / NEFT / RTGS',
      bankAccountId,
      cashAccountId,
      bankAccount,
      referenceNo: formData.get('referenceNo')?.trim() || `NOC-${uniqueSuffix()}`,
      remarks: formData.get('remarks')?.trim() || 'Loan closed in full.',
      closureCertificateUrl: formData.get('closureCertificateUrl')?.trim() || '',
    }

    mutate(
      () => loanService.closeLoan(closeModal.loan.loanId, closureObj),
      () => setCloseModal(null),
      `Loan ${closeModal.loan.loanNo} successfully settled and marked as Closed.`,
      { insideModal: true }
    )
  }

  // Open Full Loan Details
  const openLoanDetails = async (loan) => {
    setModalError('')
    try {
      const detailed = await loanService.detail(loan.loanId)
      setViewLoanDetails(normalizeLoan(detailed))
      setDetailTab('overview')
    } catch (error) {
      setApiError(error.friendlyMessage || error.message)
    }
  }

  // Document Upload Handler
  const handleUploadDoc = async (e) => {
    const inputEl = e.target
    const file = inputEl.files?.[0]
    if (!file || !viewLoanDetails) return
    setModalError('')
    const maxBytes = 10 * 1024 * 1024
    const allowedExt = /\.(pdf|jpg|jpeg|png|doc|docx|xls|xlsx)$/i
    if (!allowedExt.test(file.name)) {
      setModalError('Unsupported file type. Please upload PDF, JPG, PNG, DOC/DOCX, or XLS/XLSX.')
      inputEl.value = ''
      return
    }
    if (file.size > maxBytes) {
      setModalError('File size exceeds the 10 MB limit.')
      inputEl.value = ''
      return
    }
    setUploadingDoc(true)
    try {
      await loanService.uploadDocument(viewLoanDetails.loanId, file, uploadDocType)
      showToast(`Document "${file.name}" uploaded successfully.`)
      const detailed = await loanService.detail(viewLoanDetails.loanId)
      setViewLoanDetails(normalizeLoan(detailed))
    } catch (err) {
      setModalError(err.friendlyMessage || err.message || 'Unable to upload document.')
    } finally {
      setUploadingDoc(false)
      inputEl.value = ''
    }
  }

  // Export Report to CSV / Excel
  const handleExportCSV = () => {
    if (!reportData || reportData.length === 0) {
      setApiError('No data available to export for this report.')
      return
    }

    const keys = Object.keys(reportData[0])
    const formatHeader = (col) => col.replace(/([A-Z])/g, ' $1').trim().toUpperCase()
    const headerRow = keys.map((k) => escapeCsvCell(formatHeader(k))).join(',')
    const dataRows = reportData.map((row) =>
      keys.map((k) => {
        const val = row[k]
        const isDate = typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)
        return escapeCsvCell(isDate ? formatDate(val) : (val ?? ''))
      }).join(',')
    )

    const csvContent = [headerRow, ...dataRows].join('\n')
    downloadBlobFile(csvContent, `AGRIMAN_Loan_Report_${activeReportId}_${todayDate()}.csv`)
  }

  return (
    <div className="users-page finance-screen" aria-busy={loading || saving}>
      {/* Toast Notification */}
      {toast && (
        <div className="user-toast" role="status">
          <CheckCircleIcon size={18} />
          <span>{toast}</span>
        </div>
      )}

      {/* API / Network Alert Banner */}
      {apiError && (
        <div className="loan-error-banner" role="alert">
          <div>
            <strong>{t('Notice')}:</strong>{' '}
            {/ERR_NGROK|ngrok|Failed to fetch|NetworkError|ECONNREFUSED|502|503/i.test(apiError)
              ? t('Unable to connect to the Loan & Finance service right now. Please check your connection and retry.')
              : apiError}
          </div>
          <button
            type="button"
            className="loan-btn-action"
            disabled={loading || saving}
            onClick={async () => {
              setLoading(true)
              await loadData()
              setLoading(false)
            }}
          >
            {t('Retry Loading')}
          </button>
        </div>
      )}

      {/* 1. Standard Enterprise Header */}
      <FinancePageHeader
        moduleKey="loans"
        breadcrumb={t('Loans & Finance')}
        title={t('Loan & Finance Management')}
        description={t('Complete enterprise agricultural credit, multi-tranche disbursements, repayment schedules, and debt liabilities.')}
        actions={
          <>
            {view === 'loans' && (
              <button className="fin-btn-primary" type="button" onClick={handleOpenAddLoan} disabled={loading || saving}>
                <PlusSvgIcon /> {t('Add New Loan')}
              </button>
            )}
            {view === 'payments' && (
              <button className="fin-btn-primary" type="button" onClick={() => handleOpenAddPayment()} disabled={loading || saving || !eligiblePaymentLoans.length}>
                <PlusSvgIcon /> {t('Record Loan Payment')}
              </button>
            )}
            {view === 'disbursements' && (
              <button className="fin-btn-primary" type="button" onClick={() => eligibleDisbursementLoan && handleOpenDisbursement(eligibleDisbursementLoan)} disabled={loading || saving || !eligibleDisbursementLoan}>
                <PlusSvgIcon /> {t('Record Disbursement')}
              </button>
            )}
            {view === 'reports' && (
              <button className="fin-btn-secondary" type="button" onClick={handleExportCSV} disabled={loadingReport || reportData.length === 0}>
                <DownloadSvgIcon /> {t('Export Report (CSV)')}
              </button>
            )}
          </>
        }
      />

      {/* 2. Top-Level Module Sub-Navigation Switch */}
      <div className="finance-view-switch">
        <button
          className={view === 'loans' ? 'selected' : ''}
          type="button"
          onClick={() => { setView('loans'); setPage(1) }}
        >
          <LandmarkIcon size={15} />
          {t('Loan Registry')}
          <span className="tab-count">{loans.length}</span>
        </button>

        <button
          className={view === 'payments' ? 'selected' : ''}
          type="button"
          onClick={() => { setView('payments'); setPage(1) }}
        >
          <ReceiptTextIcon size={15} />
          {t('Payment Vouchers')}
          <span className="tab-count">{payments.length}</span>
        </button>

        <button
          className={view === 'schedules' ? 'selected' : ''}
          type="button"
          onClick={() => {
            setView('schedules')
            setPage(1)
            const target = loans.find((l) => l.loanNo === scheduleLoanNo) || loans[0]
            if (target) {
              setScheduleLoanNo(target.loanNo)
              loadLoanSchedule(target.loanId)
            }
          }}
        >
          <CalendarIcon size={15} />
          {t('Repayment Schedules')}
        </button>

        <button
          className={view === 'disbursements' ? 'selected' : ''}
          type="button"
          onClick={() => { setView('disbursements'); setPage(1) }}
        >
          <CoinsIcon size={15} />
          {t('Disbursements')}
          <span className="tab-count">{allDisbursements.length}</span>
        </button>

        <button
          className={view === 'reports' ? 'selected' : ''}
          type="button"
          onClick={() => { setView('reports'); setPage(1) }}
        >
          <FileTextIcon size={15} />
          {t('Loan Reports & Analytics')}
        </button>
      </div>

      {/* 3. Overview KPI Summary Cards (Real Backend Figures) */}
      <div className="loan-stats-grid">
        {view === 'payments' ? (
          <>
            <div className="loan-stat-card">
              <div className="loan-stat-icon loan-icon-green">
                <ReceiptTextIcon size={20} />
              </div>
              <div className="loan-stat-info">
                <small>{t('Total Payments')}</small>
                <strong>{paymentSummary?.totalPaymentsCount ?? payments.length} {t('Vouchers')}</strong>
                <span>{t('Recorded EMI payments')}</span>
              </div>
            </div>

            <div className="loan-stat-card">
              <div className="loan-stat-icon loan-icon-blue">
                <WalletIcon size={20} />
              </div>
              <div className="loan-stat-info">
                <small>{t('Total Amount Paid')}</small>
                <strong>{formatCurrency(totalAmountPaid)}</strong>
                <span>{t('Cumulative cash outflow')}</span>
              </div>
            </div>

            <div className="loan-stat-card">
              <div className="loan-stat-icon loan-icon-purple">
                <CoinsIcon size={20} />
              </div>
              <div className="loan-stat-info">
                <small>{t('Principal Reductions')}</small>
                <strong>{formatCurrency(totalPrincipalPaid)}</strong>
                <span>{t('Direct liability relief')}</span>
              </div>
            </div>

            <div className="loan-stat-card">
              <div className="loan-stat-icon loan-icon-amber">
                <LandmarkIcon size={20} />
              </div>
              <div className="loan-stat-info">
                <small>{t('Interest & Charges')}</small>
                <strong>{formatCurrency(totalInterestPaid)}</strong>
                <span>{t('Financing cost paid')}</span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="loan-stat-card">
              <div className="loan-stat-icon loan-icon-green">
                <LandmarkIcon size={20} />
              </div>
              <div className="loan-stat-info">
                <small>{t('Active Loans')}</small>
                <strong>{activeLoansCount} {t('Active')}</strong>
                <span>{totalLoansCount} {t('registered debt facilities')}</span>
              </div>
            </div>

            <div className="loan-stat-card">
              <div className="loan-stat-icon loan-icon-blue">
                <CoinsIcon size={20} />
              </div>
              <div className="loan-stat-info">
                <small>{t('Total Sanctioned Amount')}</small>
                <strong>{formatCurrency(totalSanctioned)}</strong>
                <span>{t('Disbursed')}: {formatCurrency(totalDisbursed)}</span>
              </div>
            </div>

            <div className="loan-stat-card">
              <div className="loan-stat-icon loan-icon-amber">
                <WalletIcon size={20} />
              </div>
              <div className="loan-stat-info">
                <small>{t('Total Outstanding Amount')}</small>
                <strong>{formatCurrency(totalOutstanding)}</strong>
                <span>{t('Unpaid principal liability')}</span>
              </div>
            </div>

            <div className="loan-stat-card">
              <div className="loan-stat-icon loan-icon-purple">
                <CheckCircleIcon size={20} />
              </div>
              <div className="loan-stat-info">
                <small>{t('Total Amount Paid')}</small>
                <strong>{formatCurrency(totalAmountPaid)}</strong>
                <span>{t('Principal')}: {formatCurrency(totalPrincipalPaid)} ({totalRepaidPct.toFixed(1)}%)</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 4. MAIN PANEL CONTENT BY VIEW */}

      {/* VIEW A: LOANS REGISTRY */}
      {view === 'loans' && (
        <div className="users-panel">
          {/* Toolbar & Filters */}
          <div className="users-toolbar">
            <div className="user-search">
              <SearchIcon size={16} />
              <input
                type="text"
                placeholder={t('Search by loan no, account no, bank / lender, loan type...')}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setPage(1) }}
              />
            </div>

            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}>
              <option value="All">{t('All Statuses')}</option>
              <option value="Active">{t('Active')}</option>
              <option value="Closed">{t('Closed')}</option>
              <option value="Overdue">{t('Overdue')}</option>
              <option value="Pending">{t('Pending')}</option>
            </select>

            <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1) }}>
              <option value="All">{t('All Loan Types')}</option>
              {LOAN_TYPES.map(lt => <option key={lt} value={lt}>{t(lt)}</option>)}
            </select>

            <select value={bankFilter} onChange={(e) => { setBankFilter(e.target.value); setPage(1) }}>
              <option value="All">{t('All Lenders')}</option>
              {Array.from(new Set(loans.map(l => l.bankName).filter(Boolean))).map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            {(query || statusFilter !== 'All' || typeFilter !== 'All' || bankFilter !== 'All') && (
              <button
                type="button"
                className="reset-button"
                onClick={() => {
                  setQuery('')
                  setStatusFilter('All')
                  setTypeFilter('All')
                  setBankFilter('All')
                  setPage(1)
                }}
              >
                {t('Reset Filters')}
              </button>
            )}
          </div>

          {/* Table */}
          <div className="users-table-wrap">
            <table className="users-table">
              <thead>
                <tr>
                  <th>{t('LOAN NO')}</th>
                  <th>{t('BANK / LENDER')}</th>
                  <th>{t('LOAN TYPE')}</th>
                  <th>{t('SANCTIONED')}</th>
                  <th>{t('DISBURSED')}</th>
                  <th>{t('INTEREST')}</th>
                  <th>{t('TENURE')}</th>
                  <th>{t('EMI')}</th>
                  <th>{t('OUTSTANDING')}</th>
                  <th>{t('STATUS')}</th>
                  <th style={{ textAlign: 'right', paddingRight: '16px' }}>{t('ACTIONS')}</th>
                </tr>
              </thead>
              <tbody>
                {loading && pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '40px 16px', color: '#64748b', fontSize: '13px' }}>
                      {t('Loading loan records…')}
                    </td>
                  </tr>
                ) : apiError && pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '44px 16px' }}>
                      <div style={{ color: '#b91c1c', fontSize: '13px' }}>
                        <strong>{t('Unable to load loan records')}</strong>
                        <p style={{ margin: '4px 0 12px', fontSize: '12px', color: '#64748b' }}>
                          {/ERR_NGROK|ngrok|Failed to fetch|NetworkError|ECONNREFUSED|502|503/i.test(apiError)
                            ? t('Unable to connect to the Loan & Finance service right now.')
                            : apiError}
                        </p>
                        <button
                          type="button"
                          className="loan-btn-action"
                          onClick={async () => {
                            setLoading(true)
                            await loadData()
                            setLoading(false)
                          }}
                        >
                          {t('Retry Connection')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '48px 16px' }}>
                      <div style={{ color: '#64748b', fontSize: '13px' }}>
                        <LandmarkIcon size={32} style={{ margin: '0 auto 8px', display: 'block', opacity: 0.5 }} />
                        <strong>{t('No loan records found')}</strong>
                        <p style={{ margin: '4px 0 12px', fontSize: '11.5px' }}>{t('Register a new loan or adjust your search filter criteria.')}</p>
                        <button type="button" className="loan-btn-action" onClick={handleOpenAddLoan}>
                          <PlusIcon size={14} /> {t('Register New Loan')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  pagedRecords.map((loan) => (
                    <tr key={loan.loanId}>
                      <td>
                        <span className="loan-code-chip">{loan.loanNo}</span>
                        {loan.loanAccountNo && (
                          <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '2px' }}>
                            A/c: {loan.loanAccountNo}
                          </div>
                        )}
                      </td>
                      <td>
                        <strong style={{ display: 'block', fontSize: '12px' }}>{loan.bankName}</strong>
                        <span style={{ fontSize: '10px', color: '#64748b' }}>{t('Start')}: {formatDate(loan.startDate)}</span>
                      </td>
                      <td>
                        <span className="loan-type-pill">{t(loan.loanType)}</span>
                      </td>
                      <td>
                        <strong style={{ fontSize: '12.5px' }}>{formatCurrency(loan.sanctionAmount)}</strong>
                      </td>
                      <td>
                        <span style={{ fontSize: '12px', color: '#2563eb', fontWeight: 600 }}>
                          {formatCurrency(loan.disbursedAmount)}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontWeight: 600 }}>{loan.interestRate}%</span>
                        <small style={{ display: 'block', fontSize: '9px', color: '#64748b' }}>{t(loan.interestType)}</small>
                      </td>
                      <td>
                        <span>{loan.tenureMonths} {t('Mo')}</span>
                        <small style={{ display: 'block', fontSize: '9px', color: '#64748b' }}>{t(loan.repaymentFrequency)}</small>
                      </td>
                      <td>
                        <strong>{formatCurrency(loan.emi)}</strong>
                        {loan.nextEmiDueDate && (
                          <small style={{ display: 'block', fontSize: '9px', color: '#b45309' }}>
                            {t('Due')}: {formatDate(loan.nextEmiDueDate)}
                          </small>
                        )}
                      </td>
                      <td>
                        {(() => {
                          const outstanding = loan.outstandingPrincipal ?? loan.outstandingAmount ?? 0
                          const repaidPct = loan.disbursedAmount > 0
                            ? Math.max(0, Math.min(100, ((loan.disbursedAmount - outstanding) / loan.disbursedAmount) * 100))
                            : 0
                          return (
                            <>
                              <strong style={{ color: outstanding > 0 ? '#b45309' : '#15803d', fontSize: '13px' }}>
                                {formatCurrency(outstanding)}
                              </strong>
                              <div className="loan-progress-wrap" style={{ marginTop: '3px' }}>
                                <div className="loan-progress-bar">
                                  <div
                                    className="loan-progress-fill"
                                    style={{ width: `${repaidPct}%` }}
                                  />
                                </div>
                              </div>
                            </>
                          )
                        })()}
                      </td>
                      <td>
                        <span className={`loan-status-badge loan-status-${(loan.status || 'Active').toLowerCase()}`}>
                          <i />
                          {t(loan.status || 'Active')}
                        </span>
                      </td>
<td style={{ textAlign: 'center' }}>
                        <div className="loan-actions-cell" style={{ justifyContent: 'center' }}>
                          <TableActionMenu
                            items={[
                              {
                                label: t('View Details'),
                                icon: 'view',
                                onClick: () => openLoanDetails(loan),
                              },
                              loan.status !== 'Closed' ? {
                                label: t('Record Payment'),
                                icon: 'pay',
                                onClick: () => handleOpenAddPayment(loan.loanNo),
                              } : null,
                              loan.status !== 'Closed' && loan.disbursedAmount < loan.sanctionAmount ? {
                                label: t('Disburse Funds'),
                                icon: <CoinsIcon size={14} />,
                                onClick: () => handleOpenDisbursement(loan),
                              } : null,
                              loan.status !== 'Closed' ? {
                                label: t('Settle & Close'),
                                icon: <ShieldCheckIcon size={14} />,
                                onClick: () => handleOpenCloseLoan(loan),
                              } : null,
                              {
                                label: t('Edit Loan'),
                                icon: 'edit',
                                onClick: () => handleOpenEditLoan(loan),
                              },
                              {
                                label: t('Delete Loan'),
                                icon: 'delete',
                                danger: true,
                                onClick: () => setDeleteConfirm({ type: 'loan', item: loan }),
                              },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Pagination */}
          <div className="users-table-footer">
            <span className="users-counter">
              {t('Showing')} {activeList.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, activeList.length)} {t('of')} {activeList.length} {t('loans')}
            </span>
            <div className="pagination">
              <button type="button" aria-label={t('Previous page')} disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                ‹
              </button>
              {Array.from({ length: pageCount }, (_, i) => (
                <button
                  key={i + 1}
                  className={currentPage === i + 1 ? 'current' : ''}
                  type="button"
                  onClick={() => setPage(i + 1)}
                >
                  {i + 1}
                </button>
              ))}
              <button type="button" aria-label={t('Next page')} disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
                ›
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW B: PAYMENT VOUCHERS */}
      {view === 'payments' && (
        <div className="users-panel">
          <div className="users-toolbar">
            <div className="user-search">
              <SearchIcon size={16} />
              <input
                type="text"
                placeholder={t('Search by voucher no, loan no, payment mode, reference...')}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setPage(1) }}
              />
            </div>

            <select value={selectedLoanFilter} onChange={(e) => { setSelectedLoanFilter(e.target.value); setPage(1) }}>
              <option value="All">{t('All Loan Numbers')}</option>
              {loans.map(l => <option key={l.loanNo} value={l.loanNo}>{l.loanNo} - {l.bankName}</option>)}
            </select>

            <select value={paymentModeFilter} onChange={(e) => { setPaymentModeFilter(e.target.value); setPage(1) }}>
              <option value="All">{t('All Payment Modes')}</option>
              {PAYMENT_MODES.map(m => <option key={m} value={m}>{t(m)}</option>)}
            </select>

            {(query || selectedLoanFilter !== 'All' || paymentModeFilter !== 'All') && (
              <button
                type="button"
                className="reset-button"
                onClick={() => {
                  setQuery('')
                  setSelectedLoanFilter('All')
                  setPaymentModeFilter('All')
                  setPage(1)
                }}
              >
                {t('Reset Filters')}
              </button>
            )}
          </div>

          <div className="users-table-wrap">
            <table className="users-table">
              <thead>
                <tr>
                  <th>{t('VOUCHER NO')}</th>
                  <th>{t('LOAN NO')}</th>
                  <th>{t('PAYMENT DATE')}</th>
                  <th>{t('TYPE')}</th>
                  <th>{t('INST #')}</th>
                  <th style={{ textAlign: 'right' }}>{t('PRINCIPAL')}</th>
                  <th style={{ textAlign: 'right' }}>{t('INTEREST')}</th>
                  <th style={{ textAlign: 'right' }}>{t('PENALTY')}</th>
                  <th style={{ textAlign: 'right' }}>{t('TOTAL PAID')}</th>
                  <th>{t('PAYMENT MODE')}</th>
                  <th>{t('REFERENCE NO')}</th>
                  <th>{t('REMARKS')}</th>
                </tr>
              </thead>
              <tbody>
                {loading && pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={12} style={{ textAlign: 'center', padding: '40px 16px', color: '#64748b', fontSize: '13px' }}>
                      {t('Loading payment vouchers…')}
                    </td>
                  </tr>
                ) : apiError && pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={12} style={{ textAlign: 'center', padding: '44px 16px' }}>
                      <div style={{ color: '#b91c1c', fontSize: '13px' }}>
                        <strong>{t('Unable to load payment vouchers')}</strong>
                        <p style={{ margin: '4px 0 12px', fontSize: '12px', color: '#64748b' }}>
                          {/ERR_NGROK|ngrok|Failed to fetch|NetworkError|ECONNREFUSED|502|503/i.test(apiError)
                            ? t('Unable to connect to the Loan & Finance service right now.')
                            : apiError}
                        </p>
                        <button
                          type="button"
                          className="loan-btn-action"
                          onClick={async () => {
                            setLoading(true)
                            await loadData()
                            setLoading(false)
                          }}
                        >
                          {t('Retry Connection')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={12} style={{ textAlign: 'center', padding: '48px 16px' }}>
                      <div style={{ color: '#64748b', fontSize: '13px' }}>
                        <ReceiptTextIcon size={32} style={{ margin: '0 auto 8px', display: 'block', opacity: 0.5 }} />
                        <strong>{t('No loan payments recorded')}</strong>
                        <p style={{ margin: '4px 0 12px', fontSize: '11.5px' }}>{t('Record a new installment or loan settlement payment voucher.')}</p>
                        <button type="button" className="loan-btn-action" onClick={() => handleOpenAddPayment()} disabled={!eligiblePaymentLoans.length}>
                          <PlusIcon size={14} /> {t('Record Payment')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  pagedRecords.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <span className="loan-code-chip">{p.voucherNo || p.id}</span>
                      </td>
                      <td>
                        <strong>{p.loanNo}</strong>
                        {p.bankName && <small style={{ display: 'block', color: '#64748b', fontSize: '9.5px' }}>{p.bankName}</small>}
                      </td>
                      <td>{formatDate(p.paymentDate)}</td>
                      <td>
                        <span className="loan-type-chip-sm">
                          {t(p.paymentType || 'Regular EMI')}
                        </span>
                      </td>
                      <td>{p.installmentNumber ? `#${p.installmentNumber}` : '—'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#15803d' }}>
                        {formatCurrency(p.principal)}
                      </td>
                      <td style={{ textAlign: 'right', color: '#b45309' }}>
                        {formatCurrency(p.interest)}
                      </td>
                      <td style={{ textAlign: 'right', color: p.penalty > 0 ? '#dc2626' : '#64748b' }}>
                        {formatCurrency(p.penalty)}
                      </td>
                      <td className="loan-payment-total-cell">
                        {formatCurrency(p.totalPayment)}
                      </td>
                      <td>
                        <span className="loan-payment-mode-text">{t(p.paymentMode)}</span>
                      </td>
                      <td>
                        <span style={{ fontFamily: 'monospace', fontSize: '10.5px' }}>{p.referenceNo || '—'}</span>
                      </td>
                      <td>
                        <span style={{ fontSize: '10.5px', color: '#64748b' }}>{p.remarks || '—'}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="users-table-footer">
            <span className="users-counter">
              {t('Showing')} {activeList.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, activeList.length)} {t('of')} {activeList.length} {t('vouchers')}
            </span>
            <div className="pagination">
              <button type="button" aria-label={t('Previous page')} disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                ‹
              </button>
              {Array.from({ length: pageCount }, (_, i) => (
                <button
                  key={i + 1}
                  className={currentPage === i + 1 ? 'current' : ''}
                  type="button"
                  onClick={() => setPage(i + 1)}
                >
                  {i + 1}
                </button>
              ))}
              <button type="button" aria-label={t('Next page')} disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
                ›
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW C: REPAYMENT SCHEDULES */}
      {view === 'schedules' && (
        <div className="users-panel">
          <div className="users-toolbar" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <label className="loan-field-label">{t('Select Farm Loan')}:</label>
              <select
                value={scheduleLoanNo}
                onChange={(e) => {
                  setScheduleLoanNo(e.target.value)
                  const target = loans.find(l => l.loanNo === e.target.value)
                  if (target) loadLoanSchedule(target.loanId)
                }}
                style={{ height: '36px', minWidth: '220px' }}
              >
                {loans.length === 0 && <option value="">{t('No loans available')}</option>}
                {loans.map(l => (
                  <option key={l.loanNo} value={l.loanNo}>
                    {l.loanNo} – {l.bankName} ({t('Bal')}: {formatCurrency(l.outstandingPrincipal ?? l.outstandingAmount ?? 0)})
                  </option>
                ))}
              </select>
            </div>

            {scheduleLoanNo && (() => {
              const selectedScheduleLoan = loans.find(l => l.loanNo === scheduleLoanNo)
              const isClosed = selectedScheduleLoan?.status === 'Closed'
              return (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="loan-btn-action"
                    disabled={saving || loadingSchedule || !selectedScheduleLoan}
                    onClick={() => {
                      if (selectedScheduleLoan) handleRecalculateSchedule(selectedScheduleLoan.loanId)
                    }}
                  >
                    {saving ? t('Recalculating...') : t('Recalculate Schedule')}
                  </button>
                  <button
                    type="button"
                    className="loan-btn-action loan-btn-pay"
                    disabled={saving || loadingSchedule || isClosed}
                    onClick={() => handleOpenAddPayment(scheduleLoanNo)}
                  >
                    <ReceiptTextIcon size={14} /> {t('Record Payment')}
                  </button>
                </div>
              )
            })()}
          </div>

          {/* Schedule Table */}
          <div className="users-table-wrap">
            <table className="users-table">
              <thead>
                <tr>
                  <th>{t('INST #')}</th>
                  <th>{t('DUE DATE')}</th>
                  <th style={{ textAlign: 'right' }}>{t('OPENING PRINCIPAL')}</th>
                  <th style={{ textAlign: 'right' }}>{t('PRINCIPAL')}</th>
                  <th style={{ textAlign: 'right' }}>{t('INTEREST')}</th>
                  <th style={{ textAlign: 'right' }}>{t('SCHEDULED EMI')}</th>
                  <th style={{ textAlign: 'right' }}>{t('PAID AMOUNT')}</th>
                  <th style={{ textAlign: 'right' }}>{t('REMAINING')}</th>
                  <th style={{ textAlign: 'right' }}>{t('CLOSING PRINCIPAL')}</th>
                  <th>{t('STATUS')}</th>
                  <th style={{ textAlign: 'center' }}>{t('ACTION')}</th>
                </tr>
              </thead>
              <tbody>
                {loadingSchedule ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '32px' }}>{t('Loading repayment schedule...')}</td>
                  </tr>
                ) : activeLoanSchedule.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '48px 16px' }}>
                      <CalendarIcon size={32} style={{ margin: '0 auto 8px', display: 'block', opacity: 0.5 }} />
                      <strong>{t('No schedule generated yet')}</strong>
                      <p style={{ margin: '4px 0 12px', fontSize: '11.5px' }}>{t('Click below to generate the standard amortization schedule for this loan.')}</p>
                      <button
                        type="button"
                        className="loan-btn-action"
                        disabled={saving || loadingSchedule || !scheduleLoanNo}
                        onClick={() => {
                          const target = loans.find(l => l.loanNo === scheduleLoanNo)
                          if (target) handleRecalculateSchedule(target.loanId)
                        }}
                      >
                        {t('Generate Amortization Schedule')}
                      </button>
                    </td>
                  </tr>
                ) : (
                  activeLoanSchedule.map((inst) => {
                    const selectedScheduleLoan = loans.find(l => l.loanNo === scheduleLoanNo)
                    const isClosed = selectedScheduleLoan?.status === 'Closed'
                    return (
                      <tr key={inst.id || inst.installmentNumber}>
                        <td style={{ fontWeight: 700 }}>#{inst.installmentNumber}</td>
                        <td>{formatDate(inst.dueDate)}</td>
                        <td style={{ textAlign: 'right' }}>{formatCurrency(inst.openingPrincipal)}</td>
                        <td style={{ textAlign: 'right', color: '#15803d', fontWeight: 600 }}>{formatCurrency(inst.principalAmount)}</td>
                        <td style={{ textAlign: 'right', color: '#b45309' }}>{formatCurrency(inst.interestAmount)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 750 }}>{formatCurrency(inst.emiAmount)}</td>
                        <td style={{ textAlign: 'right', color: '#2563eb' }}>{formatCurrency(inst.paidAmount)}</td>
                        <td style={{ textAlign: 'right', color: inst.remainingAmount > 0 ? '#dc2626' : '#15803d', fontWeight: 600 }}>
                          {formatCurrency(inst.remainingAmount)}
                        </td>
                        <td style={{ textAlign: 'right' }}>{formatCurrency(inst.closingPrincipal)}</td>
                        <td>
                          <span className={`inst-pill ${(inst.status || 'Pending').toLowerCase().replace(' ', '-')}`}>
                            {t(inst.status || 'Pending')}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {inst.status !== 'Paid' && !isClosed && (
                            <button
                              type="button"
                              className="loan-btn-action loan-btn-pay"
                              style={{ padding: '2px 6px', fontSize: '9.5px' }}
                              disabled={saving || loadingSchedule}
                              onClick={() => handleOpenAddPayment(scheduleLoanNo, inst.installmentNumber)}
                            >
                              {t('Pay Inst')} #{inst.installmentNumber}
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW D: DISBURSEMENTS */}
      {view === 'disbursements' && (
        <div className="users-panel">
          <div className="users-toolbar" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <strong className="loan-toolbar-title">{t('Multi-Tranche Loan Disbursements')}</strong>
              <span style={{ display: 'block', fontSize: '11px', color: '#64748b' }}>
                {t('Track all credit tranches drawn against sanctioned agricultural facilities.')}
              </span>
            </div>
            <div className="user-search" style={{ maxWidth: '320px' }}>
              <SearchIcon size={16} />
              <input
                type="text"
                placeholder={t('Search disbursement, loan no, lender, ref...')}
                value={disbursementQuery}
                onChange={(e) => { setDisbursementQuery(e.target.value); setPage(1) }}
              />
            </div>
          </div>

          <div className="users-table-wrap">
            <table className="users-table">
              <thead>
                <tr>
                  <th>{t('DISBURSEMENT NO')}</th>
                  <th>{t('LOAN NO')}</th>
                  <th>{t('LENDER')}</th>
                  <th>{t('FACILITY TYPE')}</th>
                  <th>{t('DISBURSEMENT DATE')}</th>
                  <th style={{ textAlign: 'right' }}>{t('DISBURSED AMOUNT')}</th>
                  <th>{t('BANK ACCOUNT')}</th>
                  <th>{t('REFERENCE NO')}</th>
                  <th>{t('REMARKS')}</th>
                </tr>
              </thead>
              <tbody>
                {loading && pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '40px 16px', color: '#64748b', fontSize: '13px' }}>
                      {t('Loading disbursements…')}
                    </td>
                  </tr>
                ) : apiError && pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '44px 16px' }}>
                      <div style={{ color: '#b91c1c', fontSize: '13px' }}>
                        <strong>{t('Unable to load disbursements')}</strong>
                        <p style={{ margin: '4px 0 12px', fontSize: '12px', color: '#64748b' }}>
                          {/ERR_NGROK|ngrok|Failed to fetch|NetworkError|ECONNREFUSED|502|503/i.test(apiError)
                            ? t('Unable to connect to the Loan & Finance service right now.')
                            : apiError}
                        </p>
                        <button
                          type="button"
                          className="loan-btn-action"
                          onClick={async () => {
                            setLoading(true)
                            await loadData()
                            setLoading(false)
                          }}
                        >
                          {t('Retry Connection')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : pagedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '48px 16px' }}>
                      <CoinsIcon size={32} style={{ margin: '0 auto 8px', display: 'block', opacity: 0.5 }} />
                      <strong>{t('No disbursements recorded')}</strong>
                      <p style={{ margin: '4px 0 12px', fontSize: '11.5px' }}>{t('Record a new loan tranche disbursement or adjust your search filter.')}</p>
                    </td>
                  </tr>
                ) : (
                  pagedRecords.map((d, idx) => (
                    <tr key={d.id || idx}>
                      <td>
                        <span className="loan-code-chip">{d.disbursementNo}</span>
                      </td>
                      <td><strong>{d.loanNo}</strong></td>
                      <td>{d.bankName}</td>
                      <td><span className="loan-type-pill">{t(d.loanType)}</span></td>
                      <td>{formatDate(d.disbursementDate)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#2563eb', fontSize: '12.5px' }}>
                        {formatCurrency(d.disbursedAmount)}
                      </td>
                      <td>{d.bankAccount || '—'}</td>
                      <td><span style={{ fontFamily: 'monospace', fontSize: '10.5px' }}>{d.referenceNo || '—'}</span></td>
                      <td><span style={{ fontSize: '10.5px', color: '#64748b' }}>{d.remarks || '—'}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="users-table-footer">
            <span className="users-counter">
              {t('Showing')} {activeList.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, activeList.length)} {t('of')} {activeList.length} {t('disbursements')}
            </span>
            <div className="pagination">
              <button type="button" aria-label={t('Previous page')} disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                ‹
              </button>
              {Array.from({ length: pageCount }, (_, i) => (
                <button
                  key={i + 1}
                  className={currentPage === i + 1 ? 'current' : ''}
                  type="button"
                  onClick={() => setPage(i + 1)}
                >
                  {i + 1}
                </button>
              ))}
              <button type="button" aria-label={t('Next page')} disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
                ›
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW E: LOAN REPORTS & STATEMENTS */}
      {view === 'reports' && (
        <div className="users-panel">
          <div className="loan-reports-toolbar">
            <div className="loan-reports-filters">
              <label className="loan-field-label">{t('Report')}:</label>
              <select
                value={activeReportId}
                onChange={(e) => setActiveReportId(e.target.value)}
                style={{ height: '34px', minWidth: '220px', fontWeight: 600 }}
              >
                {REPORT_TYPES.map(r => <option key={r.id} value={r.id}>{t(r.name)}</option>)}
              </select>

              <label style={{ fontSize: '11px', color: '#64748b', marginLeft: '6px' }}>{t('From')}:</label>
              <input
                type="date"
                value={reportFromDate}
                onChange={(e) => setReportFromDate(e.target.value)}
                style={{ height: '34px', padding: '0 8px', fontSize: '11px' }}
              />

              <label style={{ fontSize: '11px', color: '#64748b' }}>{t('To')}:</label>
              <input
                type="date"
                value={reportToDate}
                onChange={(e) => setReportToDate(e.target.value)}
                style={{ height: '34px', padding: '0 8px', fontSize: '11px' }}
              />

              <select
                value={reportBankFilter}
                onChange={(e) => setReportBankFilter(e.target.value)}
                style={{ height: '34px' }}
              >
                <option value="All">{t('All Lenders')}</option>
                {Array.from(new Set(loans.map(l => l.bankName).filter(Boolean))).map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>

              <select
                value={reportTypeFilter}
                onChange={(e) => setReportTypeFilter(e.target.value)}
                style={{ height: '34px' }}
              >
                <option value="All">{t('All Loan Types')}</option>
                {LOAN_TYPES.map(lt => (
                  <option key={lt} value={lt}>{t(lt)}</option>
                ))}
              </select>

              <select
                value={reportStatusFilter}
                onChange={(e) => setReportStatusFilter(e.target.value)}
                style={{ height: '34px' }}
              >
                <option value="All">{t('All Statuses')}</option>
                <option value="Active">{t('Active')}</option>
                <option value="Pending">{t('Pending')}</option>
                <option value="Overdue">{t('Overdue')}</option>
                <option value="Closed">{t('Closed')}</option>
              </select>
            </div>

            <div className="loan-reports-actions">
              <button type="button" className="loan-export-btn" onClick={handleExportCSV} disabled={loadingReport || reportData.length === 0}>
                <DownloadIcon size={14} /> {t('Export CSV / Excel')}
              </button>
              <button type="button" className="loan-print-btn" onClick={() => window.print()}>
                <PrinterIcon size={14} /> {t('Print Statement')}
              </button>
            </div>
          </div>

          {/* Render Active Report Data Table */}
          <div className="users-table-wrap">
            {loadingReport ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>{t('Generating report data...')}</div>
            ) : reportData.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 16px', color: '#64748b' }}>
                <FileTextIcon size={32} style={{ margin: '0 auto 8px', display: 'block', opacity: 0.5 }} />
                <strong>{t('No records found for the selected report filters')}</strong>
                <p style={{ margin: '4px 0 0', fontSize: '11.5px' }}>{t('Adjust your date range or filter criteria above.')}</p>
              </div>
            ) : (
              <table className="users-table">
                <thead>
                  <tr>
                    {Object.keys(reportData[0]).map(col => (
                      <th key={col}>{col.replace(/([A-Z])/g, ' $1').toUpperCase()}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportData.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {Object.keys(row).map(col => {
                        const val = row[col]
                        const lowerCol = col.toLowerCase()
                        const isDate = typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)
                        const isRate = typeof val === 'number' && lowerCol.includes('rate')
                        const isAmount = !isRate && typeof val === 'number' && (lowerCol.includes('amount') || lowerCol.includes('principal') || lowerCol.includes('interest') || lowerCol.includes('paid') || lowerCol.includes('emi') || lowerCol.includes('penalty') || lowerCol.includes('balance') || lowerCol.includes('sanction') || lowerCol.includes('disburs') || lowerCol.includes('outstand') || lowerCol.includes('fee') || lowerCol.includes('settlement'))
                        return (
                          <td key={col}>
                            {isDate ? formatDate(val) : (isRate ? `${val}%` : (isAmount ? formatCurrency(val) : String(val ?? '—')))}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: ADD / EDIT LOAN                                                  */}
      {/* ========================================================================= */}
      {loanModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !saving && setLoanModal(null)}>
          <div className="user-modal user-modal-card" style={{ maxWidth: '720px' }}>
            <div className="modal-header">
              <div>
                <h2>{loanModal.isEdit ? t('Edit Loan Facility') : t('Register New Farm Loan')}</h2>
                <p>{t('Configure sanction credit terms, interest calculation method, and repayment schedule.')}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => !saving && setLoanModal(null)}>×</button>
            </div>

            {modalError && (
              <div className="loan-error-banner" role="alert" style={{ margin: '12px 24px 0' }}>
                <div><strong>{t('Error')}:</strong> {modalError}</div>
              </div>
            )}

            <form onSubmit={handleSaveLoan}>
              <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
                <div className="form-section">
                  <h3>1. {t('BASIC LOAN & LENDER IDENTIFICATION')}</h3>
                  <div className="form-grid">
                    <label>
                      {t('Loan Number')} <em>*</em>
                      <input
                        type="text"
                        name="loanNo"
                        defaultValue={loanModal.data.loanNo}
                        required
                        placeholder="e.g. LOAN-2026-001"
                      />
                    </label>

                    <label>
                      {t('Loan Account Number (Bank)')}
                      <input
                        type="text"
                        name="loanAccountNo"
                        defaultValue={loanModal.data.loanAccountNo}
                        placeholder="e.g. A/C 984501238475"
                      />
                    </label>

                    <label>
                      {t('Bank / Lending Institution')} <em>*</em>
                      <select
                        name="bankName"
                        defaultValue={loanModal.data.bankName || ''}
                        required
                      >
                        <option value="" disabled>{t('Select Bank / Lender...')}</option>
                        {COMMON_BANKS.map(b => <option key={b} value={b}>{b}</option>)}
                        {loanModal.data.bankName && !COMMON_BANKS.includes(loanModal.data.bankName) && (
                          <option value={loanModal.data.bankName}>{loanModal.data.bankName}</option>
                        )}
                      </select>
                    </label>

                    <label>
                      {t('Loan Type')} <em>*</em>
                      <select name="loanType" defaultValue={loanModal.data.loanType}>
                        {LOAN_TYPES.map(lt => <option key={lt} value={lt}>{t(lt)}</option>)}
                      </select>
                    </label>

                    <label className="field-wide">
                      {t('Linked Bank / Cash Account')}
                      <select
                        name="accountKey"
                        defaultValue={getLoanAccountKey(loanModal.data)}
                      >
                        <option value="">{t('Select Bank / Cash Account (Optional)...')}</option>
                        {bankAccountsList.map((ba) => (
                          <option key={ba.key} value={ba.key}>
                            {ba.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                <div className="form-section">
                  <h3>2. {t('CREDIT AMOUNTS, TENURE & INTEREST TERMS')}</h3>
                  <div className="form-grid">
                    <label>
                      {t('Sanctioned Amount')} (₹) <em>*</em>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        name="sanctionAmount"
                        defaultValue={loanModal.data.sanctionAmount}
                        required
                        placeholder="e.g. 500000"
                      />
                    </label>

                    <label>
                      {t('Disbursed Amount')} (₹)
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="disbursedAmount"
                        defaultValue={loanModal.data.disbursedAmount}
                        placeholder={t('Defaults to sanction amount')}
                      />
                    </label>

                    <label>
                      {t('Annual Interest Rate')} (% p.a.) <em>*</em>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        name="interestRate"
                        defaultValue={loanModal.data.interestRate}
                        required
                        placeholder="e.g. 7.0"
                      />
                    </label>

                    <label>
                      {t('Interest Rate Type')}
                      <select name="interestType" defaultValue={loanModal.data.interestType || 'Fixed'}>
                        <option value="Fixed">{t('Fixed Interest Rate')}</option>
                        <option value="Floating">{t('Floating Interest Rate')}</option>
                      </select>
                    </label>

                    <label>
                      {t('Loan Tenure (Months)')} <em>*</em>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        name="tenureMonths"
                        defaultValue={loanModal.data.tenureMonths || 12}
                        required
                        placeholder="e.g. 12"
                      />
                    </label>

                    <label>
                      {t('Repayment Frequency')} <em>*</em>
                      <select name="repaymentFrequency" defaultValue={loanModal.data.repaymentFrequency || 'Monthly'}>
                        {FREQUENCIES.map(f => <option key={f} value={f}>{t(f)}</option>)}
                      </select>
                    </label>

                    <label>
                      {t('Scheduled EMI')} (₹)
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="emi"
                        defaultValue={loanModal.data.emi}
                        placeholder={t('Auto-calculated from terms')}
                      />
                    </label>

                    <label>
                      {t('Processing Fees & Charges')} (₹)
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="processingFees"
                        defaultValue={loanModal.data.processingFees ?? 0}
                        placeholder="e.g. 2500"
                      />
                    </label>

                    <label>
                      {t('Start Date (Disbursal Date)')} <em>*</em>
                      <input
                        type="date"
                        name="startDate"
                        defaultValue={loanModal.data.startDate || todayDate()}
                        required
                      />
                    </label>

                    <label>
                      {t('Maturity / End Date')}
                      <input
                        type="date"
                        name="endDate"
                        defaultValue={loanModal.data.endDate}
                      />
                    </label>

                    <label>
                      {t('Current Outstanding Principal')} (₹)
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="outstandingAmount"
                        defaultValue={loanModal.data.outstandingAmount}
                        placeholder={t('Leave blank to match disbursed')}
                      />
                    </label>

                    <label>
                      {t('Status')}
                      <select name="status" defaultValue={loanModal.data.status || 'Active'}>
                        <option value="Active">{t('Active')}</option>
                        <option value="Pending">{t('Pending')}</option>
                        <option value="Overdue">{t('Overdue')}</option>
                        <option value="Closed">{t('Closed')}</option>
                      </select>
                    </label>

                    <label className="field-wide">
                      {t('Loan Purpose')}
                      <input
                        type="text"
                        name="loanPurpose"
                        defaultValue={loanModal.data.loanPurpose}
                        placeholder={t('e.g. Seasonal agricultural cultivation & farm inputs financing')}
                      />
                    </label>

                    <label className="field-wide">
                      {t('Remarks & Operational Notes')}
                      <textarea
                        name="remarks"
                        rows={2}
                        defaultValue={loanModal.data.remarks}
                        placeholder={t('e.g. Subsidised interest rate under government scheme')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <span>{t('All mandatory fields marked with an asterisk (*).')}</span>
                <div>
                  <button type="button" onClick={() => setLoanModal(null)} disabled={saving}>{t('Cancel')}</button>
                  <button type="submit" className="save-button" disabled={saving}>
                    {saving ? t('Saving...') : (loanModal.isEdit ? t('Update Loan') : t('Register Loan'))}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: RECORD PAYMENT                                                   */}
      {/* ========================================================================= */}
      {paymentModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !saving && setPaymentModal(null)}>
          <div className="user-modal user-modal-card" style={{ maxWidth: '620px' }}>
            <div className="modal-header">
              <div>
                <h2>{t('Record Loan Payment Voucher')}</h2>
                <p>{t('Record installment repayment, separate principal vs interest, and update balance.')}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => !saving && setPaymentModal(null)}>×</button>
            </div>

            {modalError && (
              <div className="loan-error-banner" role="alert" style={{ margin: '12px 24px 0' }}>
                <div><strong>{t('Error')}:</strong> {modalError}</div>
              </div>
            )}

            <form onSubmit={handleSavePayment}>
              <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
                <div className="form-section">
                  <div className="form-grid">
                    <label>
                      {t('Voucher Number (Optional)')}
                      <input
                        type="text"
                        name="voucherNo"
                        defaultValue=""
                        placeholder={t('Auto-generated if left blank')}
                      />
                    </label>

                    <label>
                      {t('Target Loan')} <em>*</em>
                      <select
                        name="loanNo"
                        value={paymentModal.data.loanNo}
                        onChange={(e) => {
                          const selectedNo = e.target.value
                          const target = eligiblePaymentLoans.find((l) => l.loanNo === selectedNo)
                          let defPrincipal = ''
                          let defInterest = ''
                          if (target && target.emi > 0) {
                            const periodsPerYear = target.repaymentFrequency === 'Quarterly' ? 4 : target.repaymentFrequency === 'Half-Yearly' ? 2 : target.repaymentFrequency === 'Yearly' ? 1 : 12
                            const periodicRate = (target.interestRate / 100) / periodsPerYear
                            const principalBase = target.outstandingPrincipal ?? target.sanctionAmount
                            const estInterest = Math.round((principalBase * periodicRate + Number.EPSILON) * 100) / 100
                            defInterest = Math.min(target.emi, estInterest)
                            defPrincipal = Math.round((Math.max(0, target.emi - defInterest) + Number.EPSILON) * 100) / 100
                          }
                          setPaymentModal((prev) => ({
                            ...prev,
                            data: {
                              ...prev.data,
                              loanNo: selectedNo,
                              installmentNumber: '',
                              principal: defPrincipal,
                              interest: defInterest,
                              totalPayment: Math.round(((Number(defPrincipal || 0) + Number(defInterest || 0) + Number(prev.data.penalty || 0)) + Number.EPSILON) * 100) / 100,
                            },
                          }))
                        }}
                        required
                      >
                        {eligiblePaymentLoans.map(l => (
                          <option key={l.loanNo} value={l.loanNo}>
                            {l.loanNo} – {l.bankName} ({t('Bal')}: {formatCurrency(l.outstandingPrincipal ?? l.outstandingAmount ?? 0)})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      {t('Payment Date')} <em>*</em>
                      <input
                        type="date"
                        name="paymentDate"
                        defaultValue={paymentModal.data.paymentDate || todayDate()}
                        required
                      />
                    </label>

                    <label>
                      {t('Payment Type')}
                      <select name="paymentType" defaultValue={paymentModal.data.paymentType || 'Regular EMI'}>
                        <option value="Regular EMI">{t('Regular EMI Installment')}</option>
                        <option value="Partial Payment">{t('Partial Payment')}</option>
                        <option value="Advance Payment">{t('Advance Payment')}</option>
                        <option value="Prepayment / Foreclosure">{t('Prepayment / Foreclosure')}</option>
                      </select>
                    </label>

                    <label>
                      {t('Installment Number (Optional)')}
                      <input
                        type="number"
                        min="1"
                        step="1"
                        name="installmentNumber"
                        defaultValue={paymentModal.data.installmentNumber || ''}
                        placeholder={t('e.g. 1 (auto-allocates if empty)')}
                      />
                    </label>

                    <label>
                      {t('Payment Mode')} <em>*</em>
                      <select name="paymentMode" defaultValue={paymentModal.data.paymentMode}>
                        {PAYMENT_MODES.map(m => <option key={m} value={m}>{t(m)}</option>)}
                      </select>
                    </label>

                    <label>
                      {t('Paid From Bank / Cash Account')}
                      <select name="accountKey" defaultValue={paymentModal.data.accountKey || ''}>
                        <option value="">{t('Select Bank / Cash Account...')}</option>
                        {bankAccountsList.map((ba) => (
                          <option key={ba.key} value={ba.key}>
                            {ba.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                <div className="form-section">
                  <h3>{t('PAYMENT ALLOCATION BREAKDOWN')}</h3>
                  <div className="form-grid">
                    <label>
                      {t('Principal Portion')} (₹) <em>*</em>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="principal"
                        value={paymentModal.data.principal}
                        onChange={(e) => {
                          const p = e.target.value
                          setPaymentModal((prev) => ({
                            ...prev,
                            data: {
                              ...prev.data,
                              principal: p,
                              totalPayment: Math.round(((parseAmount(p) + parseAmount(prev.data.interest) + parseAmount(prev.data.penalty)) + Number.EPSILON) * 100) / 100,
                            },
                          }))
                        }}
                        required
                        placeholder={t('Reduces outstanding principal')}
                      />
                    </label>

                    <label>
                      {t('Interest Portion')} (₹) <em>*</em>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="interest"
                        value={paymentModal.data.interest}
                        onChange={(e) => {
                          const intr = e.target.value
                          setPaymentModal((prev) => ({
                            ...prev,
                            data: {
                              ...prev.data,
                              interest: intr,
                              totalPayment: Math.round(((parseAmount(prev.data.principal) + parseAmount(intr) + parseAmount(prev.data.penalty)) + Number.EPSILON) * 100) / 100,
                            },
                          }))
                        }}
                        required
                        placeholder={t('Financing cost')}
                      />
                    </label>

                    <label>
                      {t('Late Penalty / Other Charges')} (₹)
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="penalty"
                        value={paymentModal.data.penalty ?? 0}
                        onChange={(e) => {
                          const pen = e.target.value
                          setPaymentModal((prev) => ({
                            ...prev,
                            data: {
                              ...prev.data,
                              penalty: pen,
                              totalPayment: Math.round(((parseAmount(prev.data.principal) + parseAmount(prev.data.interest) + parseAmount(pen)) + Number.EPSILON) * 100) / 100,
                            },
                          }))
                        }}
                        placeholder={t('Optional penalty')}
                      />
                    </label>

                    <label>
                      {t('Total Payment')} (₹)
                      <input
                        type="text"
                        readOnly
                        className="loan-readonly-input"
                        value={formatCurrency((parseAmount(paymentModal.data.principal) + parseAmount(paymentModal.data.interest) + parseAmount(paymentModal.data.penalty)))}
                      />
                    </label>

                    <label>
                      {t('Transaction Reference / UTR')}
                      <input
                        type="text"
                        name="referenceNo"
                        defaultValue={paymentModal.data.referenceNo}
                        placeholder="e.g. UTR-983475201"
                      />
                    </label>

                    <label className="field-wide">
                      {t('Remarks / Notes')}
                      <input
                        type="text"
                        name="remarks"
                        defaultValue={paymentModal.data.remarks}
                        placeholder={t('e.g. 5th monthly EMI paid via SBI netbanking')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <span>{t('Principal repayment directly reduces liability; interest is accounted separately.')}</span>
                <div>
                  <button type="button" onClick={() => setPaymentModal(null)} disabled={saving}>{t('Cancel')}</button>
                  <button type="submit" className="save-button" disabled={saving}>
                    {saving ? t('Recording...') : t('Record Payment Voucher')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: RECORD DISBURSEMENT                                              */}
      {/* ========================================================================= */}
      {disbursementModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !saving && setDisbursementModal(null)}>
          <div className="user-modal user-modal-card" style={{ maxWidth: '580px' }}>
            <div className="modal-header">
              <div>
                <h2>{t('Record Loan Disbursement')}</h2>
                <p>{t('Record additional credit tranche for Loan')} {disbursementModal.loanNo}.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => !saving && setDisbursementModal(null)}>×</button>
            </div>

            {modalError && (
              <div className="loan-error-banner" role="alert" style={{ margin: '12px 24px 0' }}>
                <div><strong>{t('Error')}:</strong> {modalError}</div>
              </div>
            )}

            <form onSubmit={handleSaveDisbursement}>
              <div className="modal-body">
                <div className="loan-payoff-box" style={{ margin: '14px 0' }}>
                  <div className="loan-payoff-row">
                    <span>{t('Total Sanctioned Limit')}:</span>
                    <strong>{formatCurrency(disbursementModal.sanctionAmount)}</strong>
                  </div>
                  <div className="loan-payoff-row">
                    <span>{t('Already Disbursed')}:</span>
                    <strong style={{ color: '#2563eb' }}>{formatCurrency(disbursementModal.disbursedAmount)}</strong>
                  </div>
                  <div className="loan-payoff-row total">
                    <span>{t('Maximum Available to Disburse')}:</span>
                    <strong style={{ color: '#15803d' }}>{formatCurrency(disbursementModal.availableToDisburse)}</strong>
                  </div>
                </div>

                <div className="form-grid">
                  <label>
                    {t('Disbursement Number')} <em>*</em>
                    <input
                      type="text"
                      name="disbursementNo"
                      defaultValue={disbursementModal.disbursementNo}
                      required
                    />
                  </label>

                  <label>
                    {t('Disbursement Date')} <em>*</em>
                    <input
                      type="date"
                      name="disbursementDate"
                      defaultValue={disbursementModal.disbursementDate}
                      required
                    />
                  </label>

                  <label>
                    {t('Amount to Disburse')} (₹) <em>*</em>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      name="disbursedAmount"
                      defaultValue={disbursementModal.amount}
                      max={disbursementModal.availableToDisburse}
                      required
                    />
                  </label>

                  <label className="field-wide">
                    {t('Select Eligible Loan')} *
                    <select
                      value={disbursementModal.loanId}
                      onChange={(e) => {
                        const chosen = loans.find((l) => String(l.loanId) === String(e.target.value))
                        if (chosen) {
                          const avail = Math.max(0, (Number(chosen.sanctionAmount) || 0) - (Number(chosen.disbursedAmount) || 0))
                          setDisbursementModal((prev) => ({
                            ...prev,
                            loanId: chosen.loanId,
                            loanNo: chosen.loanNo,
                            bankName: chosen.bankName,
                            sanctionAmount: chosen.sanctionAmount,
                            disbursedAmount: chosen.disbursedAmount,
                            availableToDisburse: avail,
                            amount: avail > 0 ? String(avail) : '',
                            bankAccount: chosen.bankName || prev.bankAccount,
                            accountKey: getLoanAccountKey(chosen),
                          }))
                        }
                      }}
                    >
                      {loans
                        .filter((l) => l.status === 'Active' && ((Number(l.sanctionAmount) || 0) - (Number(l.disbursedAmount) || 0)) > 0)
                        .map((l) => (
                          <option key={l.loanId} value={l.loanId}>
                            {l.loanNo} — {l.bankName} ({t('Avail')}: {formatCurrency((Number(l.sanctionAmount) || 0) - (Number(l.disbursedAmount) || 0))})
                          </option>
                        ))}
                    </select>
                  </label>

                  <label>
                    {t('Destination Bank / Cash Account')}
                    {bankAccountsList.length > 0 ? (
                      <select
                        name="accountKey"
                        value={disbursementModal.accountKey || ''}
                        onChange={(e) => {
                          const key = e.target.value
                          const match = bankAccountsList.find((ba) => ba.key === key)
                          setDisbursementModal((prev) => ({
                            ...prev,
                            accountKey: key,
                            bankAccount: match?.displayName || prev.bankAccount,
                          }))
                        }}
                      >
                        <option value="">{t('Select Bank / Cash Account...')}</option>
                        {bankAccountsList.map((ba) => (
                          <option key={ba.key} value={ba.key}>
                            {ba.displayName}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        name="bankAccount"
                        defaultValue={disbursementModal.bankAccount}
                        placeholder="e.g. Farm Operations SBI Current A/c"
                      />
                    )}
                  </label>

                  <label className="field-wide">
                    {t('Reference / UTR Number')}
                    <input
                      type="text"
                      name="referenceNo"
                      defaultValue={disbursementModal.referenceNo}
                      placeholder="e.g. UTR-DSB-98341"
                    />
                  </label>

                  <label className="field-wide">
                    {t('Disbursement Remarks')}
                    <textarea
                      name="remarks"
                      rows={2}
                      defaultValue={disbursementModal.remarks}
                    />
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <span>{t('Disbursements cannot exceed sanctioned limit.')}</span>
                <div>
                  <button type="button" onClick={() => setDisbursementModal(null)} disabled={saving}>{t('Cancel')}</button>
                  <button type="submit" className="save-button" disabled={saving}>
                    {saving ? t('Saving...') : t('Confirm Disbursement')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: LOAN SETTLEMENT & CLOSURE                                        */}
      {/* ========================================================================= */}
      {closeModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !saving && setCloseModal(null)}>
          <div className="user-modal user-modal-card" style={{ maxWidth: '580px' }}>
            <div className="modal-header">
              <div>
                <h2>{t('Loan Settlement & Account Closure')}</h2>
                <p>{t('Final payoff calculation, closure certificate attachment, and account status update.')}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => !saving && setCloseModal(null)}>×</button>
            </div>

            {modalError && (
              <div className="loan-error-banner" role="alert" style={{ margin: '12px 24px 0' }}>
                <div><strong>{t('Error')}:</strong> {modalError}</div>
              </div>
            )}

            <form onSubmit={handleSaveCloseLoan}>
              <div className="modal-body">
                <div className="loan-payoff-box" style={{ margin: '14px 0' }}>
                  <div className="loan-payoff-row">
                    <span>{t('Loan Facility')}:</span>
                    <strong>{closeModal.loan.loanNo} ({closeModal.loan.bankName})</strong>
                  </div>
                  <div className="loan-payoff-row">
                    <span>{t('Current Outstanding Principal')}:</span>
                    <strong style={{ color: '#b45309' }}>
                      {formatCurrency(closeModal.loan.outstandingPrincipal ?? closeModal.loan.outstandingAmount ?? 0)}
                    </strong>
                  </div>
                  <div className="loan-payoff-row total">
                    <span>{t('Final Payoff Settlement Required')}:</span>
                    <strong style={{ color: '#15803d', fontSize: '16px' }}>
                      {formatCurrency(closeModal.settlementAmount)}
                    </strong>
                  </div>
                </div>

                <div className="form-grid">
                  <label>
                    {t('Closure / Settlement Date')} <em>*</em>
                    <input
                      type="date"
                      name="closedDate"
                      defaultValue={closeModal.closedDate}
                      required
                    />
                  </label>

                  <label>
                    {t('Final Settlement Amount')} (₹) <em>*</em>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      name="finalSettlementAmount"
                      defaultValue={closeModal.settlementAmount}
                      required
                    />
                  </label>

                  <label>
                    {t('Payment Mode')}
                    <select name="paymentMode" defaultValue={closeModal.paymentMode}>
                      {PAYMENT_MODES.map(m => <option key={m} value={m}>{t(m)}</option>)}
                    </select>
                  </label>

                  <label>
                    {t('Settlement Bank / Cash Account')}
                    <select name="accountKey" defaultValue={closeModal.accountKey || ''}>
                      <option value="">{t('Select Bank / Cash Account...')}</option>
                      {bankAccountsList.map((ba) => (
                        <option key={ba.key} value={ba.key}>
                          {ba.displayName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    {t('Settlement UTR / Ref Number')}
                    <input
                      type="text"
                      name="referenceNo"
                      defaultValue={closeModal.referenceNo}
                      placeholder="e.g. UTR-CLOSURE-0091"
                    />
                  </label>

                  <label className="field-wide">
                    {t('Bank NOC / Closure Certificate URL (Optional)')}
                    <input
                      type="text"
                      name="closureCertificateUrl"
                      placeholder={t('https://... or uploaded file path')}
                    />
                  </label>

                  <label className="field-wide">
                    {t('Closure Statement Notes')}
                    <textarea
                      name="remarks"
                      rows={2}
                      defaultValue={closeModal.remarks}
                    />
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <span>{t('Closing loan permanently settles all outstanding balance and prevents ordinary payments.')}</span>
                <div>
                  <button type="button" onClick={() => setCloseModal(null)} disabled={saving}>{t('Cancel')}</button>
                  <button type="submit" className="save-button" style={{ background: '#059669' }} disabled={saving}>
                    {saving ? t('Closing...') : t('Confirm Payoff & Close Loan')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: DETAILED VIEW DIALOG WITH TABS                                   */}
      {/* ========================================================================= */}
      {viewLoanDetails && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setViewLoanDetails(null)}>
          <div className="user-modal user-modal-card loan-view-dialog">
            <div className="modal-header">
              <div>
                <h2>{viewLoanDetails.loanNo} – {viewLoanDetails.bankName}</h2>
                <p>{t(viewLoanDetails.loanType)} | A/c: {viewLoanDetails.loanAccountNo || 'N/A'}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setViewLoanDetails(null)}>×</button>
            </div>

            {modalError && (
              <div className="loan-error-banner" role="alert" style={{ margin: '12px 24px 0' }}>
                <div><strong>{t('Error')}:</strong> {modalError}</div>
              </div>
            )}

            {/* Sub-Tabs Navigation */}
            <div className="loan-tabs-subnav">
              <button
                type="button"
                className={`loan-tab-subbtn ${detailTab === 'overview' ? 'active' : ''}`}
                onClick={() => setDetailTab('overview')}
              >
                {t('Overview')}
              </button>
              <button
                type="button"
                className={`loan-tab-subbtn ${detailTab === 'schedule' ? 'active' : ''}`}
                onClick={() => setDetailTab('schedule')}
              >
                {t('Repayment Schedule')} ({viewLoanDetails.installments?.length || 0})
              </button>
              <button
                type="button"
                className={`loan-tab-subbtn ${detailTab === 'disbursements' ? 'active' : ''}`}
                onClick={() => setDetailTab('disbursements')}
              >
                {t('Disbursements')} ({viewLoanDetails.disbursements?.length || 0})
              </button>
              <button
                type="button"
                className={`loan-tab-subbtn ${detailTab === 'payments' ? 'active' : ''}`}
                onClick={() => setDetailTab('payments')}
              >
                {t('Payment Vouchers')} ({viewLoanDetails.payments?.length || 0})
              </button>
              <button
                type="button"
                className={`loan-tab-subbtn ${detailTab === 'documents' ? 'active' : ''}`}
                onClick={() => setDetailTab('documents')}
              >
                {t('Documents')} ({viewLoanDetails.documents?.length || 0})
              </button>
            </div>

            <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              {/* TAB 1: OVERVIEW */}
              {detailTab === 'overview' && (
                <div>
                  <div className="loan-view-header-card">
                    <div>
                      <small style={{ color: '#64748b', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700 }}>
                        {t('Current Outstanding Principal')}
                      </small>
                      <div style={{ fontSize: '24px', fontWeight: 800, color: (viewLoanDetails.outstandingPrincipal ?? viewLoanDetails.outstandingAmount ?? 0) > 0 ? '#b45309' : '#15803d' }}>
                        {formatCurrency(viewLoanDetails.outstandingPrincipal ?? viewLoanDetails.outstandingAmount ?? 0)}
                      </div>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>
                        {t('Sanctioned')}: {formatCurrency(viewLoanDetails.sanctionAmount)} | {t('Disbursed')}: {formatCurrency(viewLoanDetails.disbursedAmount)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      {viewLoanDetails.status !== 'Closed' && (
                        <button
                          type="button"
                          className="loan-btn-action loan-btn-pay"
                          onClick={() => {
                            const lNo = viewLoanDetails.loanNo
                            setViewLoanDetails(null)
                            handleOpenAddPayment(lNo)
                          }}
                        >
                          <ReceiptTextIcon size={14} /> {t('Record Payment')}
                        </button>
                      )}
                      {viewLoanDetails.status !== 'Closed' && (
                        <button
                          type="button"
                          className="loan-btn-action"
                          style={{ color: '#059669', borderColor: '#a7f3d0' }}
                          onClick={() => {
                            const l = viewLoanDetails
                            setViewLoanDetails(null)
                            handleOpenCloseLoan(l)
                          }}
                        >
                          <ShieldCheckIcon size={14} /> {t('Settle & Close')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="loan-view-grid">
                    <div className="loan-view-item">
                      <small>{t('Interest Terms')}</small>
                      <strong>{viewLoanDetails.interestRate}% p.a.</strong>
                      <span>{t(viewLoanDetails.interestType)}</span>
                    </div>

                    <div className="loan-view-item">
                      <small>{t('Tenure & Frequency')}</small>
                      <strong>{viewLoanDetails.tenureMonths} {t('Months')}</strong>
                      <span>{t(viewLoanDetails.repaymentFrequency)}</span>
                    </div>

                    <div className="loan-view-item">
                      <small>{t('Installment EMI')}</small>
                      <strong>{formatCurrency(viewLoanDetails.emi)}</strong>
                      <span>{t('Next Due')}: {formatDate(viewLoanDetails.nextEmiDueDate)}</span>
                    </div>

                    <div className="loan-view-item">
                      <small>{t('Start / End Dates')}</small>
                      <strong>{formatDate(viewLoanDetails.startDate)}</strong>
                      <span>{t('Maturity')}: {formatDate(viewLoanDetails.endDate)}</span>
                    </div>

                    <div className="loan-view-item">
                      <small>{t('Principal Repaid So Far')}</small>
                      <strong style={{ color: '#15803d' }}>{formatCurrency(viewLoanDetails.principalPaid)}</strong>
                      <span>{t('Total Paid')}: {formatCurrency(viewLoanDetails.totalPaid)}</span>
                    </div>

                    <div className="loan-view-item">
                      <small>{t('Interest & Charges Paid')}</small>
                      <strong style={{ color: '#b45309' }}>{formatCurrency(viewLoanDetails.interestPaid)}</strong>
                      <span>{t('Processing Fees')}: {formatCurrency(viewLoanDetails.processingFees)}</span>
                    </div>
                  </div>

                  {(viewLoanDetails.loanPurpose || viewLoanDetails.remarks) && (
                    <div className="loan-remarks-box">
                      {viewLoanDetails.loanPurpose && (
                        <div style={{ marginBottom: viewLoanDetails.remarks ? '4px' : 0 }}>
                          <strong>{t('Loan Purpose')}:</strong> {viewLoanDetails.loanPurpose}
                        </div>
                      )}
                      {viewLoanDetails.remarks && (
                        <div>
                          <strong>{t('Notes')}:</strong> {viewLoanDetails.remarks}
                        </div>
                      )}
                    </div>
                  )}

                  {viewLoanDetails.status === 'Closed' && (
                    <div style={{ marginTop: '14px', background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '12px 14px', borderRadius: '6px', fontSize: '12px', color: '#065f46' }}>
                      <CheckCircleIcon size={16} style={{ display: 'inline', verticalAlign: '-3px', marginRight: '6px' }} />
                      <strong>{t('Account Closed')}:</strong> {t('Settled on')} {formatDate(viewLoanDetails.closedDate)}. {viewLoanDetails.closureRemarks}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: SCHEDULE */}
              {detailTab === 'schedule' && (
                <div className="users-table-wrap">
                  <table className="loan-sub-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>{t('DUE DATE')}</th>
                        <th style={{ textAlign: 'right' }}>{t('OPENING')}</th>
                        <th style={{ textAlign: 'right' }}>{t('PRINCIPAL')}</th>
                        <th style={{ textAlign: 'right' }}>{t('INTEREST')}</th>
                        <th style={{ textAlign: 'right' }}>{t('EMI')}</th>
                        <th style={{ textAlign: 'right' }}>{t('PAID')}</th>
                        <th style={{ textAlign: 'right' }}>{t('REMAINING')}</th>
                        <th>{t('STATUS')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewLoanDetails.installments?.map(inst => (
                        <tr key={inst.id}>
                          <td><strong>#{inst.installmentNumber}</strong></td>
                          <td>{formatDate(inst.dueDate)}</td>
                          <td style={{ textAlign: 'right' }}>{formatCurrency(inst.openingPrincipal)}</td>
                          <td style={{ textAlign: 'right', color: '#15803d' }}>{formatCurrency(inst.principalAmount)}</td>
                          <td style={{ textAlign: 'right', color: '#b45309' }}>{formatCurrency(inst.interestAmount)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatCurrency(inst.emiAmount)}</td>
                          <td style={{ textAlign: 'right', color: '#2563eb' }}>{formatCurrency(inst.paidAmount)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatCurrency(inst.remainingAmount)}</td>
                          <td>
                            <span className={`inst-pill ${(inst.status || 'Pending').toLowerCase().replace(' ', '-')}`}>
                              {t(inst.status || 'Pending')}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 3: DISBURSEMENTS */}
              {detailTab === 'disbursements' && (
                <div className="users-table-wrap">
                  <table className="loan-sub-table">
                    <thead>
                      <tr>
                        <th>{t('DISBURSEMENT NO')}</th>
                        <th>{t('DATE')}</th>
                        <th style={{ textAlign: 'right' }}>{t('AMOUNT')}</th>
                        <th>{t('BANK ACCOUNT')}</th>
                        <th>{t('REFERENCE NO')}</th>
                        <th>{t('REMARKS')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewLoanDetails.disbursements?.map(d => (
                        <tr key={d.id}>
                          <td><strong>{d.disbursementNo}</strong></td>
                          <td>{formatDate(d.disbursementDate)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: '#2563eb' }}>
                            {formatCurrency(d.disbursedAmount)}
                          </td>
                          <td>{d.bankAccount || '—'}</td>
                          <td><span style={{ fontFamily: 'monospace' }}>{d.referenceNo || '—'}</span></td>
                          <td>{d.remarks || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 4: PAYMENTS */}
              {detailTab === 'payments' && (
                <div className="users-table-wrap">
                  <table className="loan-sub-table">
                    <thead>
                      <tr>
                        <th>{t('VOUCHER NO')}</th>
                        <th>{t('DATE')}</th>
                        <th>{t('TYPE')}</th>
                        <th>{t('INST #')}</th>
                        <th style={{ textAlign: 'right' }}>{t('PRINCIPAL')}</th>
                        <th style={{ textAlign: 'right' }}>{t('INTEREST')}</th>
                        <th style={{ textAlign: 'right' }}>{t('TOTAL PAID')}</th>
                        <th>{t('MODE')}</th>
                        <th>{t('REFERENCE NO')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewLoanDetails.payments?.map(p => (
                        <tr key={p.paymentId || p.id}>
                          <td><strong>{p.voucherNo || p.id}</strong></td>
                          <td>{formatDate(p.paymentDate)}</td>
                          <td>{t(p.paymentType)}</td>
                          <td>{p.installmentNumber ? `#${p.installmentNumber}` : '—'}</td>
                          <td style={{ textAlign: 'right', color: '#15803d', fontWeight: 600 }}>{formatCurrency(p.principal)}</td>
                          <td style={{ textAlign: 'right', color: '#b45309' }}>{formatCurrency(p.interest)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 750 }}>{formatCurrency(p.totalPayment)}</td>
                          <td>{t(p.paymentMode)}</td>
                          <td><span style={{ fontFamily: 'monospace' }}>{p.referenceNo || '—'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* TAB 5: DOCUMENTS */}
              {detailTab === 'documents' && (
                <div>
                  <div className="loan-doc-upload-box">
                    <select
                      value={uploadDocType}
                      onChange={(e) => setUploadDocType(e.target.value)}
                      style={{ height: '34px', fontSize: '11px' }}
                    >
                      <option value="Sanction Letter">{t('Sanction Letter')}</option>
                      <option value="Agreement">{t('Loan Agreement')}</option>
                      <option value="Promissory Note">{t('Promissory Note')}</option>
                      <option value="Closure Certificate / NOC">{t('Closure Certificate / NOC')}</option>
                      <option value="Other">{t('Other Document')}</option>
                    </select>

                    <label className="loan-btn-action" style={{ cursor: 'pointer' }}>
                      <PlusIcon size={14} /> {t('Choose File to Upload')}
                      <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" onChange={handleUploadDoc} disabled={uploadingDoc} />
                    </label>

                    {uploadingDoc && <span style={{ fontSize: '11px', color: '#2563eb' }}>{t('Uploading...')}</span>}
                  </div>

                  <div className="users-table-wrap">
                    <table className="loan-sub-table">
                      <thead>
                        <tr>
                          <th>{t('DOCUMENT NAME')}</th>
                          <th>{t('TYPE')}</th>
                          <th>{t('UPLOADED ON')}</th>
                          <th>{t('LINK / ACTION')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewLoanDetails.documents?.length === 0 ? (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                              {t('No documents attached yet.')}
                            </td>
                          </tr>
                        ) : (
                          viewLoanDetails.documents?.map(doc => (
                              <tr key={doc.id}>
                                <td><strong>{doc.documentName}</strong></td>
                                <td><span className="loan-type-pill">{t(doc.documentType)}</span></td>
                                <td>{formatDate(doc.uploadedAt)}</td>
                                <td>
                                  <div style={{ display: 'flex', gap: 8 }}>
                                    <button
                                      type="button"
                                      className="loan-btn-action"
                                      onClick={async () => {
                                        try {
                                          const blob = await loanService.downloadDocumentBlob(viewLoanDetails.loanId, doc.id)
                                          const url = URL.createObjectURL(blob)
                                          window.open(url, '_blank', 'noopener,noreferrer')
                                          setTimeout(() => URL.revokeObjectURL(url), 60000)
                                        } catch (err) {
                                          setApiError(err?.friendlyMessage || err?.message || 'Unable to download document.')
                                        }
                                      }}
                                    >
                                      {t('View File')}
                                    </button>
                                    <button
                                      type="button"
                                      className="loan-btn-action"
                                      onClick={async () => {
                                        try {
                                          await loanService.deleteDocument(viewLoanDetails.loanId, doc.id)
                                          const refreshed = await loanService.detail(viewLoanDetails.loanId)
                                          setViewLoanDetails(normalizeLoan(refreshed))
                                          showToast('Document deleted.')
                                        } catch (err) {
                                          setApiError(err?.friendlyMessage || err?.message || 'Unable to delete document.')
                                        }
                                      }}
                                    >
                                      {t('Delete')}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <span>{t('Facility Record ID')} #{viewLoanDetails.loanId}</span>
              <button type="button" onClick={() => setViewLoanDetails(null)}>{t('Close')}</button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CONFIRM DELETE DIALOG                                                     */}
      {/* ========================================================================= */}
      {deleteConfirm && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !saving && setDeleteConfirm(null)}>
          <div className="user-modal confirm-dialog">
            <div className="delete-symbol">!</div>
            <h2>{t('Delete Loan Facility?')}</h2>
            <p>
              {t('Are you sure you want to delete loan')} <strong>{deleteConfirm.item.loanNo}</strong> {t('from')} <strong>{deleteConfirm.item.bankName}</strong>?
              {' '}{t('This action cannot be undone. Loans with recorded financial payment transactions are permanently protected from deletion.')}
            </p>
            {modalError && (
              <div className="loan-error-banner" role="alert" style={{ margin: '10px 0' }}>
                <div><strong>{t('Error')}:</strong> {modalError}</div>
              </div>
            )}
            <div className="dialog-actions">
              <button type="button" onClick={() => setDeleteConfirm(null)} disabled={saving}>{t('Cancel')}</button>
              <button type="button" className="delete-button" onClick={handleDeleteLoan} disabled={saving}>
                {saving ? t('Deleting...') : t('Confirm Delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
