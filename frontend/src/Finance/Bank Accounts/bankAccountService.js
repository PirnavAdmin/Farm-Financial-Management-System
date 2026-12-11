import api from '../../services/api';

// ── Helpers ──────────────────────────────────────────────────────────────────

function parseAccountIdentity(idOrKey, fallbackKind = null) {
  const raw = String(idOrKey ?? '').trim();
  if (raw.startsWith('cash:')) {
    return { isCash: true, kind: 'Cash', apiId: Number(raw.slice(5)) };
  }
  if (raw.startsWith('bank:')) {
    return { isCash: false, kind: 'Bank', apiId: Number(raw.slice(5)) };
  }
  const numId = Number(raw);
  const isCash = fallbackKind === 'Cash';
  return { isCash, kind: isCash ? 'Cash' : 'Bank', apiId: numId };
}

// ── Service Definition ────────────────────────────────────────────────────────

export const bankAccountService = {
  /**
   * Fetch all bank accounts and cash accounts strictly from backend (/api/BankAccounts and /api/CashAccounts).
   */
  async getBankAccounts(params = {}) {
    const [bankRes, cashRes] = await Promise.all([
      api.get('/api/BankAccounts', { params }),
      api.get('/api/CashAccounts'),
    ]);

    const bankRows = Array.isArray(bankRes.data) ? bankRes.data : (Array.isArray(bankRes.data?.data) ? bankRes.data.data : []);
    const cashRows = Array.isArray(cashRes.data) ? cashRes.data : (Array.isArray(cashRes.data?.data) ? cashRes.data.data : []);

    const mappedBanks = bankRows.map((b) => ({
      id: `bank:${b.id}`,
      apiId: Number(b.id),
      accountKind: b.accountType === 'Cash' || b.accountType === 'Cash Account' ? 'Cash' : 'Bank',
      farmerId: b.farmerId ?? null,
      accountHolderName: b.accountHolderName || b.accountName || '',
      accountName: b.accountName || `${b.bankName || 'Bank'} Account`,
      bankName: b.bankName || '',
      accountNumber: String(b.accountNumber || '').trim(),
      ifsc: String(b.ifsc || '').toUpperCase(),
      branch: b.branch || '',
      branchAddress: b.branchAddress || '',
      accountType: b.accountType || 'Current Account',
      openingBalance: Number(b.openingBalance) || 0,
      currentBalance: Number(b.currentBalance ?? b.openingBalance) || 0,
      backendCurrentBalance: Number(b.currentBalance ?? b.openingBalance) || 0,
      openingBalanceDate: b.openingBalanceDate
        ? String(b.openingBalanceDate).slice(0, 10)
        : (b.createdAt ? String(b.createdAt).slice(0, 10) : ''),
      minimumBalance: Number(b.minimumBalance) || 0,
      status: b.status || 'Active',
      remarks: b.remarks || '',
    }));

    const mappedCash = cashRows.map((c) => ({
      id: `cash:${c.id}`,
      apiId: Number(c.id),
      accountKind: 'Cash',
      farmerId: c.farmerId ?? null,
      accountHolderName: c.custodian || 'Farm Custodian',
      accountName: c.accountName || 'Cash Account',
      bankName: 'Cash Account',
      accountNumber: String(c.accountCode || `CASH-${c.id}`),
      ifsc: 'CASH',
      branch: c.location || 'Main Farm Office',
      branchAddress: '',
      accountType: 'Cash Account',
      openingBalance: Number(c.openingBalance) || 0,
      currentBalance: Number(c.currentBalance ?? c.openingBalance) || 0,
      backendCurrentBalance: Number(c.currentBalance ?? c.openingBalance) || 0,
      openingBalanceDate: c.createdAt ? String(c.createdAt).slice(0, 10) : '',
      minimumBalance: 0,
      status: c.status || 'Active',
      remarks: c.remarks || '',
    }));

    return [...mappedBanks, ...mappedCash];
  },

  /**
   * Create a new Bank Account (/api/BankAccounts) or Cash Account (/api/CashAccounts).
   */
  async createBankAccount(data) {
    const isCash = data.accountType === 'Cash Account' || data.bankName === 'Cash Account' || data.accountKind === 'Cash';
    const openingBalance = Number(data.openingBalance) || 0;

    if (isCash) {
      const res = await api.post('/api/CashAccounts', {
        farmerId: data.farmerId ?? undefined,
        accountCode: String(data.accountNumber || '').trim() || undefined,
        accountName: String(data.accountName || 'Cash Account').trim(),
        location: String(data.branch || 'Main Farm Office').trim(),
        custodian: String(data.accountHolderName || '').trim() || undefined,
        openingBalance,
        currentBalance: openingBalance,
        status: data.status || 'Active',
        remarks: data.remarks || '',
      });
      const c = res.data?.data || res.data;
      return {
        id: `cash:${c.id}`,
        apiId: Number(c.id),
        accountKind: 'Cash',
        farmerId: c.farmerId ?? null,
        accountName: c.accountName,
        bankName: 'Cash Account',
        accountNumber: c.accountCode,
        ifsc: 'CASH',
        branch: c.location,
        accountType: 'Cash Account',
        openingBalance: Number(c.openingBalance) || 0,
        currentBalance: Number(c.currentBalance ?? c.openingBalance) || 0,
        status: c.status || 'Active',
        remarks: c.remarks || '',
      };
    }

    const bankName = String(data.bankName || '').trim();
    const accountNumber = String(data.accountNumber || '').trim();
    if (!bankName) throw new Error('Bank name is required.');
    if (!accountNumber) throw new Error('Account number is required.');

    const payload = {
      farmerId: data.farmerId ?? undefined,
      accountName: data.accountName || `${bankName} Account`,
      accountHolderName: data.accountHolderName || '',
      bankName,
      accountNumber,
      ifsc: String(data.ifsc || '').trim().toUpperCase(),
      branch: data.branch || '',
      branchAddress: data.branchAddress || '',
      accountType: data.accountType || 'Current Account',
      openingBalance,
      openingBalanceDate: data.openingBalanceDate ? String(data.openingBalanceDate).slice(0, 10) : undefined,
      currentBalance: openingBalance,
      minimumBalance: Number(data.minimumBalance) || 0,
      status: data.status || 'Active',
      remarks: data.remarks || '',
    };

    const res = await api.post('/api/BankAccounts', payload);
    const created = res.data?.data || res.data;
    return created ? { ...created, apiId: created.id, accountKind: 'Bank' } : created;
  },

  /**
   * Update existing bank or cash account strictly via backend API.
   */
  async updateBankAccount(id, data) {
    const parsed = parseAccountIdentity(
      id,
      (data.accountType === 'Cash Account' || data.bankName === 'Cash Account' || data.accountKind === 'Cash') ? 'Cash' : 'Bank'
    );
    const isCash = parsed.isCash;
    const apiId = parsed.apiId;

    if (isCash) {
      const res = await api.put(`/api/CashAccounts/${encodeURIComponent(apiId)}`, {
        id: apiId,
        farmerId: data.farmerId ?? undefined,
        accountCode: String(data.accountNumber || '').trim(),
        accountName: String(data.accountName || '').trim(),
        location: String(data.branch || 'Main Farm Office').trim(),
        custodian: String(data.accountHolderName || '').trim() || undefined,
        openingBalance: Number(data.openingBalance) || 0,
        ...(data.currentBalance !== undefined ? { currentBalance: Number(data.currentBalance) } : {}),
        status: data.status || 'Active',
        remarks: data.remarks || '',
      });
      return res.data?.data || res.data;
    }

    const bankName = String(data.bankName || '').trim();
    const accountNumber = String(data.accountNumber || '').trim();
    const payload = {
      id: apiId,
      farmerId: data.farmerId ?? undefined,
      accountName: data.accountName || `${bankName} Account`,
      accountHolderName: data.accountHolderName || '',
      bankName,
      accountNumber,
      ifsc: String(data.ifsc || '').trim().toUpperCase(),
      branch: data.branch || '',
      branchAddress: data.branchAddress || '',
      accountType: data.accountType || 'Current Account',
      openingBalance: Number(data.openingBalance) || 0,
      openingBalanceDate: data.openingBalanceDate ? String(data.openingBalanceDate).slice(0, 10) : undefined,
      ...(data.currentBalance !== undefined ? { currentBalance: Number(data.currentBalance) || 0 } : {}),
      minimumBalance: Number(data.minimumBalance) || 0,
      status: data.status || 'Active',
      remarks: data.remarks || '',
    };

    const res = await api.put(`/api/BankAccounts/${encodeURIComponent(apiId)}`, payload);
    return res.data?.data || res.data;
  },

  /**
   * Delete bank or cash account strictly via backend API.
   */
  async deleteBankAccount(id) {
    const { isCash, apiId } = parseAccountIdentity(id);
    await api.delete(isCash ? `/api/CashAccounts/${encodeURIComponent(apiId)}` : `/api/BankAccounts/${encodeURIComponent(apiId)}`);
    return true;
  },

  /**
   * Fetch registered Farmers from /api/Farmers
   */
  async getFarmers() {
    const res = await api.get('/api/Farmers');
    return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
  },

  /**
   * Fetch all transactions from backend /api/BankAccounts/transactions.
   */
  async getTransactions(accountId = null) {
    const params = {};
    if (accountId && accountId !== 'All') {
      const { isCash, apiId } = parseAccountIdentity(accountId);
      if (isCash && Number.isFinite(apiId)) params.cashAccountId = apiId;
      else if (Number.isFinite(apiId)) params.bankAccountId = apiId;
    }
    const res = await api.get('/api/BankAccounts/transactions', { params });
    const rows = Array.isArray(res.data) ? res.data : (res.data?.data ?? []);
    return rows.map((t) => ({
      id: t.id,
      transactionNo: t.transactionNo,
      accountId: t.cashAccountId ? `cash:${t.cashAccountId}` : (t.bankAccountId ? `bank:${t.bankAccountId}` : null),
      accountKind: t.accountKind || (t.cashAccountId ? 'Cash' : 'Bank'),
      accountNumber: t.accountNumber || '',
      bankName: t.accountName || '',
      date: t.transactionDate ? String(t.transactionDate).slice(0, 10) : '',
      referenceNo: t.referenceNo || t.transactionNo || '',
      description: t.description || '',
      type: t.transactionType || 'Direct Deposit',
      category: t.category || 'General',
      credit: Number(t.credit) || 0,
      debit: Number(t.debit) || 0,
      runningBalance: Number(t.runningBalance ?? 0),
      mode: t.mode || '',
      linkedRef: t.linkedRef || '',
      status: t.reconciled ? 'Reconciled' : (t.status || 'Completed'),
      reconciled: Boolean(t.reconciled),
      reconciledDate: t.reconciledDate ? String(t.reconciledDate).slice(0, 10) : null,
      remarks: t.remarks || '',
    }));
  },

  /**
   * Record a Direct Deposit (Money In) via backend /api/BankAccounts/deposit
   */
  async recordDeposit(deposit) {
    const amount = Number(deposit.amount) || 0;
    if (amount <= 0) throw new Error('Deposit amount must be greater than ₹0');

    const parsed = parseAccountIdentity(
      deposit.accountId,
      (deposit.bankName === 'Cash Account' || deposit.accountKind === 'Cash') ? 'Cash' : 'Bank'
    );
    const idempotencyKey = deposit.idempotencyKey || (
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );

    if (parsed.kind === 'Cash') {
      const res = await api.post(`/api/CashAccounts/${encodeURIComponent(parsed.apiId)}/adjust`, {
        type: 'Cash In',
        amount,
        transactionDate: deposit.depositDate || undefined,
        category: deposit.category || 'Cash Deposit',
        description: deposit.description || 'Direct Farm Deposit',
        referenceNo: deposit.referenceNo || undefined,
        remarks: deposit.remarks || undefined,
        idempotencyKey,
      });
      return res.data?.transaction || res.data;
    }

    const res = await api.post('/api/BankAccounts/deposit', {
      accountKind: parsed.kind,
      accountId: parsed.apiId,
      amount,
      mode: deposit.mode || undefined,
      transactionDate: deposit.depositDate || undefined,
      category: deposit.category || 'Direct Deposit',
      description: deposit.description || 'Direct Farm Deposit',
      referenceNo: deposit.referenceNo || undefined,
      remarks: deposit.remarks || undefined,
      idempotencyKey,
    });
    return res.data?.transaction || res.data;
  },

  /**
   * Record a Direct Withdrawal (Money Out) via backend /api/BankAccounts/withdraw
   */
  async recordWithdrawal(withdrawal) {
    const amount = Number(withdrawal.amount) || 0;
    if (amount <= 0) throw new Error('Withdrawal amount must be greater than ₹0');

    const parsed = parseAccountIdentity(
      withdrawal.accountId,
      (withdrawal.bankName === 'Cash Account' || withdrawal.accountKind === 'Cash') ? 'Cash' : 'Bank'
    );
    const idempotencyKey = withdrawal.idempotencyKey || (
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );

    if (parsed.kind === 'Cash') {
      const res = await api.post(`/api/CashAccounts/${encodeURIComponent(parsed.apiId)}/adjust`, {
        type: 'Cash Out',
        amount,
        transactionDate: withdrawal.withdrawalDate || undefined,
        category: withdrawal.category || 'Cash Withdrawal',
        description: withdrawal.description || 'Direct Farm Cash Withdrawal',
        referenceNo: withdrawal.referenceNo || undefined,
        remarks: withdrawal.remarks || undefined,
        idempotencyKey,
      });
      return res.data?.transaction || res.data;
    }

    const res = await api.post('/api/BankAccounts/withdraw', {
      accountKind: parsed.kind,
      accountId: parsed.apiId,
      amount,
      mode: withdrawal.mode || undefined,
      transactionDate: withdrawal.withdrawalDate || undefined,
      category: withdrawal.category || 'Cash Withdrawal',
      description: withdrawal.description || 'Direct Farm Cash Withdrawal',
      referenceNo: withdrawal.referenceNo || undefined,
      remarks: withdrawal.remarks || undefined,
      idempotencyKey,
    });
    return res.data?.transaction || res.data;
  },

  /**
   * Record an Internal Transfer between Bank/Cash accounts via backend /api/BankAccounts/transfer
   */
  async recordTransfer(transfer) {
    const amount = Number(transfer.amount) || 0;
    if (amount <= 0) throw new Error('Transfer amount must be greater than ₹0');
    if (transfer.fromAccountId === transfer.toAccountId) {
      throw new Error('Source and destination accounts must be different');
    }

    const fromParsed = parseAccountIdentity(transfer.fromAccountId, transfer.fromBankName === 'Cash Account' ? 'Cash' : 'Bank');
    const toParsed = parseAccountIdentity(transfer.toAccountId, transfer.toBankName === 'Cash Account' ? 'Cash' : 'Bank');
    const idempotencyKey = transfer.idempotencyKey || (
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );

    const res = await api.post('/api/BankAccounts/transfer', {
      fromKind: fromParsed.kind,
      fromAccountId: fromParsed.apiId,
      toKind: toParsed.kind,
      toAccountId: toParsed.apiId,
      amount,
      transactionDate: transfer.transferDate || undefined,
      description: transfer.description || 'Internal transfer',
      referenceNo: transfer.referenceNo || undefined,
      idempotencyKey,
    });
    return res.data;
  },

  /**
   * Update reconciliation status for a transaction
   */
  async reconcileTransaction(transactionId, reconciled = true) {
    const res = await api.patch(
      `/api/BankAccounts/transactions/${Number(transactionId)}/reconcile?reconciled=${Boolean(reconciled)}`,
      { reconciled: Boolean(reconciled) }
    );
    return res.data;
  },

  /**
   * Persist bank statement reconciliation snapshot via POST /api/BankAccounts/{id}/reconcile
   */
  async saveReconciliation(recon) {
    const { apiId } = parseAccountIdentity(recon?.accountId ?? recon?.bankAccountId);
    if (!apiId) throw new Error('A valid bank account ID is required for reconciliation.');

    const res = await api.post(`/api/BankAccounts/${encodeURIComponent(apiId)}/reconcile`, {
      statementDate: recon.statementDate || undefined,
      statementOpeningBalance: Number(recon.statementOpeningBalance) || 0,
      statementClosingBalance: Number(recon.statementClosingBalance ?? recon.statementBalance) || 0,
      notes: recon.notes || '',
    });
    return res.data?.data || res.data;
  },

  /**
   * Fetch persisted reconciliation history from GET /api/BankAccounts/reconciliations
   */
  async getReconciliations(accountId = null) {
    const parsed = accountId ? parseAccountIdentity(accountId) : null;
    const apiId = parsed?.apiId ?? null;
    const url = apiId && Number.isFinite(apiId)
      ? `/api/BankAccounts/${encodeURIComponent(apiId)}/reconciliations`
      : '/api/BankAccounts/reconciliations';
    const res = await api.get(url);
    return Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
  },

  /**
   * Fetch backend portfolio summary from GET /api/BankAccounts/summary
   */
  async getSummary() {
    const res = await api.get('/api/BankAccounts/summary');
    return res.data?.data || res.data || null;
  },

  // ── Backend-Authoritative Balance & Summary Mappers ─────────────────────────

  computeRunningBalances(transactions, openingBalance = 0) {
    if (!Array.isArray(transactions) || transactions.length === 0) return [];
    const indexed = transactions.map((t, idx) => ({ t, idx }));
    const chronological = [...indexed].sort((a, b) => {
      const dateCmp = String(a.t.date || '').localeCompare(String(b.t.date || ''));
      if (dateCmp !== 0) return dateCmp;
      return (Number(a.t.id) || 0) - (Number(b.t.id) || 0) || a.idx - b.idx;
    });

    let running = Number(openingBalance) || 0;
    const balanceByIdx = new Map();
    for (const { t, idx } of chronological) {
      if (t.status !== 'Cancelled' && t.type !== 'Opening Balance') {
        running += (Number(t.credit) || 0) - (Number(t.debit) || 0);
      }
      balanceByIdx.set(idx, running);
    }

    return transactions.map((t, idx) => ({
      ...t,
      runningBalance: balanceByIdx.get(idx) ?? (Number(t.runningBalance) || 0),
    }));
  },

  computeAccountBalances(accounts, transactions = []) {
    const txList = Array.isArray(transactions) ? transactions : [];
    return (Array.isArray(accounts) ? accounts : []).map((acc) => {
      const accTxns = txList.filter(
        (t) =>
          (t.accountId === acc.id || String(t.accountNumber) === String(acc.accountNumber)) &&
          t.status !== 'Cancelled' &&
          t.type !== 'Opening Balance'
      );
      const totalCredits = accTxns.reduce((sum, t) => sum + (Number(t.credit) || 0), 0);
      const totalDebits = accTxns.reduce((sum, t) => sum + (Number(t.debit) || 0), 0);
      const openingBalance = Number(acc.openingBalance) || 0;
      return {
        ...acc,
        openingBalance,
        totalCredits: accTxns.length > 0 ? totalCredits : (Number(acc.totalCredits) || 0),
        totalDebits: accTxns.length > 0 ? totalDebits : (Number(acc.totalDebits) || 0),
        currentBalance: Number(acc.currentBalance ?? acc.backendCurrentBalance ?? acc.openingBalance) || 0,
      };
    });
  },

  computeSummaryKpis(accountsWithBalances, transactions = [], backendSummary = null) {
    const list = Array.isArray(accountsWithBalances) ? accountsWithBalances : [];
    const txList = Array.isArray(transactions) ? transactions : [];
    const activeAccounts = list.filter((a) => a.status === 'Active');
    const totalAvailableBalance = activeAccounts.reduce(
      (sum, a) => sum + (Number(a.currentBalance) || 0),
      0
    );
    const INTERNAL_TRANSFER_TYPES = new Set([
      'Transfer In',
      'Transfer Out',
      'Internal Transfer In',
      'Internal Transfer Out',
    ]);
    const eligibleTxns = txList.filter(
      (t) => t.status !== 'Cancelled' && t.type !== 'Opening Balance' && !INTERNAL_TRANSFER_TYPES.has(t.type)
    );
    const computedReceived = eligibleTxns.reduce((sum, t) => sum + (Number(t.credit) || 0), 0);
    const computedPaid = eligibleTxns.reduce((sum, t) => sum + (Number(t.debit) || 0), 0);

    return {
      totalAccounts: list.length,
      activeAccountsCount: activeAccounts.length,
      totalAvailableBalance,
      totalMoneyReceived: backendSummary && txList.length === 0 ? (Number(backendSummary.totalMoneyReceived) || 0) : computedReceived,
      totalMoneyPaid: backendSummary && txList.length === 0 ? (Number(backendSummary.totalMoneyPaid) || 0) : computedPaid,
    };
  },

  // ── Formatting Utilities ────────────────────────────────────────────────────

  maskAccountNumber(accountNo, isRevealed = false) {
    if (!accountNo) return '—';
    const s = String(accountNo).trim();
    if (isRevealed || s.startsWith('CASH') || s.length <= 4) return s;
    const last4 = s.slice(-4);
    const maskedLength = Math.max(0, s.length - 4);
    const bullets = '•'.repeat(Math.min(8, maskedLength));
    return `${bullets} ${last4}`;
  },

  formatCurrency(val) {
    const n = Number(String(val ?? '').replace(/[^\d.-]/g, ''));
    if (!Number.isFinite(n)) return '₹0';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(n);
  },

  formatDate(val) {
    if (!val) return '';
    const m = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const [, year, month, day] = m;
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${day} ${months[parseInt(month, 10) - 1]} ${year}`;
    }
    return val;
  },

  parseAmount(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const clean = String(val ?? '').replace(/[^\d.-]/g, '');
    const n = parseFloat(clean);
    return Number.isFinite(n) ? n : 0;
  },

  /**
   * Export transactions as CSV via GET /api/BankAccounts/transactions/export/csv
   */
  async exportTransactionsCsv(params = {}) {
    const res = await api.get('/api/BankAccounts/transactions/export/csv', {
      params,
      responseType: 'blob',
    });
    return res.data;
  },

  /**
   * Export bank accounts registry as CSV via GET /api/BankAccounts/export/csv
   */
  async exportAccountsCsv() {
    const res = await api.get('/api/BankAccounts/export/csv', {
      responseType: 'blob',
    });
    return res.data;
  },

  /**
   * Fetch supported payment modes via GET /api/BankAccounts/payment-modes (with fallback)
   */
  async getPaymentModes() {
    const fallback = ['NEFT', 'RTGS', 'IMPS', 'UPI', 'Cheque', 'Cash', 'Card'];
    try {
      const res = await api.get('/api/BankAccounts/payment-modes');
      const rows = Array.isArray(res.data?.data) ? res.data.data : (Array.isArray(res.data) ? res.data : []);
      return rows.length > 0 ? rows : fallback;
    } catch {
      return fallback;
    }
  },

  /**
   * Adjust Cash Account balance via POST /api/CashAccounts/{id}/adjust
   */
  async adjustCashAccount(id, payload) {
    const { apiId } = parseAccountIdentity(id, 'Cash');
    const idempotencyKey = payload.idempotencyKey || (
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );
    const normalizedType = payload.type
      || (String(payload.adjustmentType || '').toLowerCase() === 'debit' ? 'Cash Out' : 'Cash In');
    const { adjustmentType: _unusedAdjustmentType, ...rest } = payload;
    const res = await api.post(`/api/CashAccounts/${encodeURIComponent(apiId)}/adjust`, {
      ...rest,
      type: normalizedType,
      idempotencyKey,
    });
    return res.data;
  },

  /**
   * Fetch transactions for a specific Bank or Cash account
   */
  async getAccountTransactions(id, accountKind = 'Bank') {
    const parsed = parseAccountIdentity(id, accountKind);
    const endpoint = parsed.isCash
      ? `/api/CashAccounts/${encodeURIComponent(parsed.apiId)}/transactions`
      : `/api/BankAccounts/${encodeURIComponent(parsed.apiId)}/transactions`;
    const res = await api.get(endpoint);
    return Array.isArray(res.data?.data) ? res.data.data : (Array.isArray(res.data) ? res.data : []);
  },
};

export default bankAccountService;
