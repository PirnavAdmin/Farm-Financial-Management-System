import api from '../../services/api'

const root = '/api/Loan'

const dateTime = (value) => {
  if (!value) return undefined
  return value.includes('T') ? value : `${value.slice(0, 10)}T00:00:00`
}

const resolveAccountFields = (obj = {}) => {
  let bankAccountId = obj.bankAccountId != null && obj.bankAccountId !== '' ? Number(obj.bankAccountId) : undefined
  let cashAccountId = obj.cashAccountId != null && obj.cashAccountId !== '' ? Number(obj.cashAccountId) : undefined
  if (!bankAccountId && !cashAccountId && typeof obj.accountKey === 'string' && obj.accountKey.includes(':')) {
    const [kind, rawId] = obj.accountKey.split(':')
    const numId = Number(rawId)
    if (Number.isFinite(numId) && numId > 0) {
      if (kind === 'bank') bankAccountId = numId
      else if (kind === 'cash') cashAccountId = numId
    }
  }
  return {
    bankAccountId: Number.isFinite(bankAccountId) && bankAccountId > 0 ? bankAccountId : undefined,
    cashAccountId: Number.isFinite(cashAccountId) && cashAccountId > 0 ? cashAccountId : undefined,
  }
}

export const loanService = {
  // 1. GET /api/Loan (list loans with search, status, loanType, bank query filters)
  async list(params) {
    const res = await api.get(root, { params })
    return res.data
  },

  // 2. GET /api/Loan/summary (KPI summary card figures)
  async summary() {
    const res = await api.get(`${root}/summary`)
    return res.data
  },

  // 3. GET /api/Loan/payments (list payment vouchers with search, loanNo, paymentMode filters)
  async payments(params) {
    const res = await api.get(`${root}/payments`, { params })
    return res.data
  },

  // 4. GET /api/Loan/payment-summary (payment summary totals)
  async paymentSummary() {
    const res = await api.get(`${root}/payment-summary`)
    return res.data
  },

  // 5. GET /api/Loan/{id} (loan details with installments, disbursements, payments, documents)
  async detail(id) {
    const res = await api.get(`${root}/${id}`)
    return res.data
  },

  // 6. POST /api/Loan & PUT /api/Loan/{id} (create or update loan)
  async save(loan, id) {
    const { bankAccountId, cashAccountId } = resolveAccountFields(loan)
    const body = {
      loanId: id ?? 0,
      loanNo: loan.loanNo,
      loanAccountNo: loan.loanAccountNo || loan.accountNo || undefined,
      bankLender: loan.bankName || loan.bankLender,
      loanType: loan.loanType,
      loanPurpose: loan.loanPurpose || undefined,
      sanctionAmount: Number(loan.sanctionAmount ?? 0),
      disbursedAmount: loan.disbursedAmount !== undefined && loan.disbursedAmount !== '' ? Number(loan.disbursedAmount) : undefined,
      outstandingAmount: loan.outstandingAmount !== undefined && loan.outstandingAmount !== '' ? Number(loan.outstandingAmount) : undefined,
      interestRate: Number(loan.interestRate ?? 0),
      interestType: loan.interestType || 'Fixed',
      tenureMonths: Number(loan.tenureMonths ?? 12),
      repaymentFrequency: loan.repaymentFrequency || 'Monthly',
      emi: loan.emi !== undefined && loan.emi !== '' ? Number(loan.emi) : undefined,
      startDate: dateTime(loan.startDate),
      endDate: loan.endDate ? dateTime(loan.endDate) : undefined,
      processingFees: Number(loan.processingFees ?? 0),
      status: loan.status || 'Active',
      remarks: loan.remarks || undefined,
      bankAccountId,
      cashAccountId,
    }
    const res = id == null
      ? await api.post(root, body)
      : await api.put(`${root}/${id}`, body)
    return res.data
  },

  // 7. DELETE /api/Loan/{id} (delete loan)
  async remove(id) {
    const res = await api.delete(`${root}/${id}`)
    return res.data
  },

  // 8. POST /api/Loan/{loanId}/payments (record loan payment voucher)
  async recordPayment(loanId, payment) {
    const { id, loanNo: _loanNo, accountKey: _accountKey, ...fields } = payment
    const { bankAccountId, cashAccountId } = resolveAccountFields(payment)
    const res = await api.post(`${root}/${loanId}/payments`, {
      ...fields,
      voucherNo: payment.voucherNo || id || undefined,
      paymentDate: dateTime(payment.paymentDate),
      principal: Number(payment.principal) || 0,
      interest: Number(payment.interest) || 0,
      penalty: Number(payment.penalty) || 0,
      totalPayment: Number(payment.totalPayment) || 0,
      installmentNumber: payment.installmentNumber ? Number(payment.installmentNumber) : undefined,
      paymentType: payment.paymentType || 'Regular EMI',
      bankAccountId,
      cashAccountId,
    })
    return res.data
  },

  // 9. GET /api/Loan/{loanId}/disbursements (list loan tranches)
  async disbursements(loanId) {
    const res = await api.get(`${root}/${loanId}/disbursements`)
    return res.data
  },

  // 10. POST /api/Loan/{loanId}/disbursements (record additional tranche)
  async recordDisbursement(loanId, disbursement) {
    const { accountKey: _accountKey, ...fields } = disbursement
    const { bankAccountId, cashAccountId } = resolveAccountFields(disbursement)
    const res = await api.post(`${root}/${loanId}/disbursements`, {
      ...fields,
      disbursementDate: dateTime(disbursement.disbursementDate),
      disbursedAmount: Number(disbursement.disbursedAmount) || 0,
      bankAccountId,
      cashAccountId,
    })
    return res.data
  },

  // 11. GET /api/Loan/{loanId}/schedule (repayment schedule)
  async schedule(loanId) {
    const res = await api.get(`${root}/${loanId}/schedule`)
    return res.data
  },

  // 12. POST /api/Loan/{loanId}/recalculate-schedule (recalculate schedule)
  async recalculateSchedule(loanId) {
    const res = await api.post(`${root}/${loanId}/recalculate-schedule`, {})
    return res.data
  },

  // 13. POST /api/Loan/{loanId}/close (settle and close loan)
  async closeLoan(loanId, closureData) {
    const { accountKey: _accountKey, ...fields } = closureData
    const { bankAccountId, cashAccountId } = resolveAccountFields(closureData)
    const res = await api.post(`${root}/${loanId}/close`, {
      ...fields,
      closedDate: dateTime(closureData.closedDate),
      finalSettlementAmount: Number(closureData.finalSettlementAmount) || 0,
      bankAccountId,
      cashAccountId,
    })
    return res.data
  },

  // 14. GET /api/Loan/reports/{reportType} (all 10 reports with filters)
  async report(reportType, params) {
    const res = await api.get(`${root}/reports/${reportType}`, { params })
    return res.data
  },

  // 15. POST /api/Loan/{loanId}/documents (upload loan documentation)
  async uploadDocument(loanId, file, documentType) {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('documentType', documentType || 'Sanction Letter')
    const res = await api.post(`${root}/${loanId}/documents`, formData, {
      headers: { 'Content-Type': undefined },
      transformRequest: [
        (data, headers) => {
          if (headers && typeof headers.delete === 'function') {
            headers.delete('Content-Type')
          } else if (headers) {
            delete headers['Content-Type']
          }
          return data
        },
      ],
    })
    return res.data
  },

  // 16. GET /api/Loan/{loanId}/documents/{docId}/download (authenticated blob download)
  async downloadDocumentBlob(loanId, docId) {
    const res = await api.get(`${root}/${loanId}/documents/${docId}/download`, {
      responseType: 'blob',
    })
    return res.data
  },

  // 17. DELETE /api/Loan/{loanId}/documents/{docId}
  async deleteDocument(loanId, docId) {
    const res = await api.delete(`${root}/${loanId}/documents/${docId}`)
    return res.data
  },

  // 18. GET /api/BankAccounts & /api/CashAccounts (for loan bank/cash account selector)
  async bankAccounts() {
    const [bankRes, cashRes] = await Promise.allSettled([
      api.get('/api/BankAccounts'),
      api.get('/api/CashAccounts'),
    ])
    const extractRows = (res) => {
      if (res.status !== 'fulfilled') return []
      const payload = res.value?.data
      return Array.isArray(payload?.data) ? payload.data : (Array.isArray(payload) ? payload : [])
    }
    const banks = extractRows(bankRes).map((b) => ({
      ...b,
      key: `bank:${b.id}`,
      accountKind: 'Bank',
      apiId: b.id,
      bankAccountId: b.id,
      cashAccountId: undefined,
      displayName: `${b.bankName || 'Bank'} - ${b.accountName || 'Account'}${b.accountNumber ? ` (${b.accountNumber})` : ''}`,
    }))
    const cashes = extractRows(cashRes).map((c) => ({
      ...c,
      key: `cash:${c.id}`,
      accountKind: 'Cash',
      apiId: c.id,
      bankAccountId: undefined,
      cashAccountId: c.id,
      bankName: 'Cash Account',
      accountNumber: c.accountCode || `CASH-${c.id}`,
      displayName: `Cash - ${c.accountName || 'Cash Account'} (${c.accountCode || `CASH-${c.id}`})`,
    }))
    return [...banks, ...cashes]
  },
}

export default loanService
