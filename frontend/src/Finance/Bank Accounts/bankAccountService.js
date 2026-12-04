import api from '../../services/api';

// Seed accounts with realistic agricultural details
export const SEED_ACCOUNTS = [
  {
    id: 1,
    farmerId: 1,
    accountHolderName: 'Ramesh Kumar (FARM-001)',
    accountName: 'AGRIMAN Main Operational Account',
    bankName: 'HDFC Bank',
    accountNumber: '50100428912456',
    ifsc: 'HDFC0001042',
    branch: 'Vijayawada Rural',
    branchAddress: 'Main Road, Benz Circle, Vijayawada, AP - 520010',
    accountType: 'Current Account',
    openingBalance: 200000,
    openingBalanceDate: '2026-04-01',
    minimumBalance: 10000,
    status: 'Active',
    remarks: 'Primary operational bank account for sales receipts and supplier settlements',
  },
  {
    id: 2,
    farmerId: 1,
    accountHolderName: 'Ramesh Kumar (FARM-001)',
    accountName: 'KCC & Subsidized Agriculture Credit Account',
    bankName: 'State Bank of India',
    accountNumber: '31980045217891',
    ifsc: 'SBIN0004521',
    branch: 'Agri Commercial Branch, Guntur',
    branchAddress: 'Kisan Bhawan Road, Guntur, AP - 522002',
    accountType: 'Agricultural Business Account',
    openingBalance: 150000,
    openingBalanceDate: '2026-04-01',
    minimumBalance: 5000,
    status: 'Active',
    remarks: 'Dedicated account for Kisan Credit Card loan inflows and seasonal crop disbursements',
  },
  {
    id: 3,
    farmerId: 1,
    accountHolderName: 'Ramesh Kumar (FARM-001)',
    accountName: 'Farm Cash & Vault Reserve',
    bankName: 'Cash Account',
    accountNumber: 'CASH-VAULT-001',
    ifsc: 'CASH0000001',
    branch: 'Main Farm Office',
    branchAddress: 'Central Agriman Farmhouse, Plot 4A, Vijayawada',
    accountType: 'Cash Account',
    openingBalance: 35000,
    openingBalanceDate: '2026-04-01',
    minimumBalance: 0,
    status: 'Active',
    remarks: 'Physical petty cash for daily labor wages and local spot purchases',
  },
  {
    id: 4,
    farmerId: 1,
    accountHolderName: 'Ramesh Kumar (FARM-001)',
    accountName: 'District Co-op Reserve Savings',
    bankName: 'District Cooperative Central Bank (DCCB)',
    accountNumber: '1004589230112',
    ifsc: 'DCCB0000412',
    branch: 'Tenali Branch',
    branchAddress: 'Bazaar Street, Tenali, AP - 522201',
    accountType: 'Savings Account',
    openingBalance: 75000,
    openingBalanceDate: '2026-04-01',
    minimumBalance: 2000,
    status: 'Active',
    remarks: 'Emergency reserve savings with local cooperative',
  },
];

// Seed transactions reflecting agricultural operations
export const SEED_TRANSACTIONS = [
  {
    id: 'TXN-2026-001',
    accountId: 1,
    accountNumber: '50100428912456',
    bankName: 'HDFC Bank',
    date: '2026-04-01',
    referenceNo: 'INIT-OP-BAL',
    description: 'Initial Opening Balance Carryforward',
    type: 'Direct Deposit',
    category: 'Opening Balance',
    credit: 200000,
    debit: 0,
    linkedRef: 'OB-2026',
    status: 'Reconciled',
    reconciled: true,
  },
  {
    id: 'TXN-2026-002',
    accountId: 2,
    accountNumber: '31980045217891',
    bankName: 'State Bank of India',
    date: '2026-04-01',
    referenceNo: 'INIT-OP-BAL',
    description: 'KCC Account Opening Sanction Inflow',
    type: 'Direct Deposit',
    category: 'Opening Balance',
    credit: 150000,
    debit: 0,
    linkedRef: 'OB-2026',
    status: 'Reconciled',
    reconciled: true,
  },
  {
    id: 'TXN-2026-003',
    accountId: 3,
    accountNumber: 'CASH-VAULT-001',
    bankName: 'Cash Account',
    date: '2026-04-01',
    referenceNo: 'INIT-OP-BAL',
    description: 'Petty Cash Opening Vault Balance',
    type: 'Direct Deposit',
    category: 'Opening Balance',
    credit: 35000,
    debit: 0,
    linkedRef: 'OB-2026',
    status: 'Reconciled',
    reconciled: true,
  },
  {
    id: 'TXN-2026-004',
    accountId: 1,
    accountNumber: '50100428912456',
    bankName: 'HDFC Bank',
    date: '2026-05-15',
    referenceNo: 'REC-2026-042',
    description: 'Paddy Harvest Collection from Sri Lakshmi Traders',
    type: 'Customer Receipt',
    category: 'Crop Sales',
    credit: 380000,
    debit: 0,
    linkedRef: 'SALES-2026-088',
    status: 'Completed',
    reconciled: true,
  },
  {
    id: 'TXN-2026-005',
    accountId: 1,
    accountNumber: '50100428912456',
    bankName: 'HDFC Bank',
    date: '2026-06-10',
    referenceNo: 'PMT-2026-015',
    description: 'Bulk Urea & Complex Fertilizer Payment to Coromandel',
    type: 'Supplier Payment',
    category: 'Fertilizers & Chemicals',
    credit: 0,
    debit: 125000,
    linkedRef: 'EXP-2026-034',
    status: 'Completed',
    reconciled: true,
  },
  {
    id: 'TXN-2026-006',
    accountId: 2,
    accountNumber: '31980045217891',
    bankName: 'State Bank of India',
    date: '2026-07-02',
    referenceNo: 'DSB-2026-001',
    description: 'Kisan Credit Card Loan 1st Tranche Release',
    type: 'Loan Disbursement',
    category: 'Financing',
    credit: 250000,
    debit: 0,
    linkedRef: 'LOAN-2026-001',
    status: 'Completed',
    reconciled: true,
  },
  {
    id: 'TXN-2026-007',
    accountId: 1,
    accountNumber: '50100428912456',
    bankName: 'HDFC Bank',
    date: '2026-08-20',
    referenceNo: 'TRF-2026-001',
    description: 'Cash replenishment from HDFC Bank to Farm Cash Vault',
    type: 'Internal Transfer Out',
    category: 'Internal Transfer',
    credit: 0,
    debit: 50000,
    linkedRef: 'TRF-2026-001',
    status: 'Completed',
    reconciled: true,
  },
  {
    id: 'TXN-2026-008',
    accountId: 3,
    accountNumber: 'CASH-VAULT-001',
    bankName: 'Cash Account',
    date: '2026-08-20',
    referenceNo: 'TRF-2026-001',
    description: 'Cash received from HDFC Bank ATM replenishment',
    type: 'Internal Transfer In',
    category: 'Internal Transfer',
    credit: 50000,
    debit: 0,
    linkedRef: 'TRF-2026-001',
    status: 'Completed',
    reconciled: true,
  },
  {
    id: 'TXN-2026-009',
    accountId: 3,
    accountNumber: 'CASH-VAULT-001',
    bankName: 'Cash Account',
    date: '2026-09-05',
    referenceNo: 'PMT-2026-072',
    description: 'Transplanting & Weeding Seasonal Labor Wages (Cash)',
    type: 'Expense Settlement',
    category: 'Labor Wages',
    credit: 0,
    debit: 32000,
    linkedRef: 'EXP-2026-081',
    status: 'Completed',
    reconciled: true,
  },
  {
    id: 'TXN-2026-010',
    accountId: 2,
    accountNumber: '31980045217891',
    bankName: 'State Bank of India',
    date: '2026-10-15',
    referenceNo: 'PMT-2026-095',
    description: 'KCC Half-Yearly Interest Repayment',
    type: 'Loan Repayment',
    category: 'Loan EMI / Interest',
    credit: 0,
    debit: 18500,
    linkedRef: 'LOAN-2026-001',
    status: 'Completed',
    reconciled: true,
  },
  {
    id: 'TXN-2026-011',
    accountId: 1,
    accountNumber: '50100428912456',
    bankName: 'HDFC Bank',
    date: '2026-11-10',
    referenceNo: 'DEP-2026-004',
    description: 'Solar Drip Irrigation State Government Subsidy Inflow',
    type: 'Direct Deposit',
    category: 'Government Subsidy',
    credit: 75000,
    debit: 0,
    linkedRef: 'SUB-2026-90',
    status: 'Completed',
    reconciled: false,
  },
];

// ── Service Definition ────────────────────────────────────────────────────────

export const bankAccountService = {
  /**
   * Fetch all bank accounts and cash accounts strictly from backend (/api/BankAccounts and /api/CashAccounts).
   */
  async getBankAccounts(params = {}) {
    const [bankRes, cashRes] = await Promise.all([
      api.get('/api/BankAccounts', { params }),
      api.get('/api/CashAccounts').catch((err) => { console.warn('[BankAccounts] CashAccounts fetch warning:', err?.message || err); return { data: [] }; }),
    ]);

    const bankRows = Array.isArray(bankRes.data) ? bankRes.data : (Array.isArray(bankRes.data?.data) ? bankRes.data.data : []);
    const cashRows = Array.isArray(cashRes.data) ? cashRes.data : (Array.isArray(cashRes.data?.data) ? cashRes.data.data : []);

    const mappedBanks = bankRows.map((b) => ({
      id: b.id,
      apiId: b.id,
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
      openingBalanceDate: b.openingBalanceDate || (b.createdAt ? String(b.createdAt).slice(0, 10) : ''),
      minimumBalance: Number(b.minimumBalance) || 0,
      status: b.status || 'Active',
      remarks: b.remarks || '',
    }));

    const mappedCash = cashRows.map((c) => ({
      id: 100000 + Number(c.id),
      apiId: c.id,
      accountKind: 'Cash',
      farmerId: null,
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
   * Fetch single bank account by ID from backend /api/BankAccounts/{id} or /api/CashAccounts/{id}
   */
  async getBankAccountById(id) {
    const numId = Number(id);
    if (numId >= 100000) {
      const res = await api.get(`/api/CashAccounts/${numId - 100000}`);
      return res.data?.data || res.data || null;
    }
    const res = await api.get(`/api/BankAccounts/${encodeURIComponent(id)}`);
    return res.data?.data || res.data || null;
  },

  /**
   * Create a new Bank Account (/api/BankAccounts) or Cash Account (/api/CashAccounts).
   */
  async createBankAccount(data) {
    const isCash = data.accountType === 'Cash Account' || data.bankName === 'Cash Account' || data.accountKind === 'Cash';
    const openingBalance = Number(data.openingBalance) || 0;

    if (isCash) {
      const res = await api.post('/api/CashAccounts', {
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
        id: 100000 + Number(c.id),
        apiId: c.id,
        accountKind: 'Cash',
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
      accountName: data.accountName || `${bankName} Account`,
      accountHolderName: data.accountHolderName || '',
      bankName,
      accountNumber,
      ifsc: String(data.ifsc || '').trim().toUpperCase(),
      branch: data.branch || '',
      accountType: data.accountType || 'Current Account',
      openingBalance,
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
    const numId = Number(id);
    const isCash = numId >= 100000 || data.accountType === 'Cash Account' || data.bankName === 'Cash Account' || data.accountKind === 'Cash';
    const apiId = numId >= 100000 ? numId - 100000 : numId;

    if (isCash) {
      const res = await api.put(`/api/CashAccounts/${encodeURIComponent(apiId)}`, {
        id: apiId,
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
      accountName: data.accountName || `${bankName} Account`,
      accountHolderName: data.accountHolderName || '',
      bankName,
      accountNumber,
      ifsc: String(data.ifsc || '').trim().toUpperCase(),
      branch: data.branch || '',
      branchAddress: data.branchAddress || '',
      accountType: data.accountType || 'Current Account',
      openingBalance: Number(data.openingBalance) || 0,
      currentBalance: Number(data.currentBalance ?? data.openingBalance) || 0,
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
    const numId = Number(id);
    const isCash = numId >= 100000;
    const apiId = isCash ? numId - 100000 : numId;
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
      const numId = Number(accountId);
      if (numId >= 100000) params.cashAccountId = numId - 100000;
      else if (Number.isFinite(numId)) params.bankAccountId = numId;
    }
    const res = await api.get('/api/BankAccounts/transactions', { params });
    const rows = Array.isArray(res.data) ? res.data : (res.data?.data ?? []);
    return rows.map((t) => ({
      id: t.id,
      transactionNo: t.transactionNo,
      accountId: t.cashAccountId ? (100000 + Number(t.cashAccountId)) : t.bankAccountId,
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

    const numId = Number(deposit.accountId);
    const isCash = numId >= 100000 || deposit.bankName === 'Cash Account' || deposit.accountKind === 'Cash';
    const apiId = numId >= 100000 ? numId - 100000 : numId;

    const res = await api.post('/api/BankAccounts/deposit', {
      accountKind: isCash ? 'Cash' : 'Bank',
      accountId: apiId,
      amount,
      transactionDate: deposit.depositDate || undefined,
      category: deposit.category || 'Direct Deposit',
      description: deposit.description || 'Direct Farm Deposit',
      referenceNo: deposit.referenceNo || undefined,
      remarks: deposit.remarks || undefined,
    });
    return res.data?.transaction || res.data;
  },

  /**
   * Record a Direct Withdrawal (Money Out) via backend /api/BankAccounts/withdraw
   */
  async recordWithdrawal(withdrawal) {
    const amount = Number(withdrawal.amount) || 0;
    if (amount <= 0) throw new Error('Withdrawal amount must be greater than ₹0');

    const numId = Number(withdrawal.accountId);
    const isCash = numId >= 100000 || withdrawal.bankName === 'Cash Account' || withdrawal.accountKind === 'Cash';
    const apiId = numId >= 100000 ? numId - 100000 : numId;

    const res = await api.post('/api/BankAccounts/withdraw', {
      accountKind: isCash ? 'Cash' : 'Bank',
      accountId: apiId,
      amount,
      transactionDate: withdrawal.withdrawalDate || undefined,
      category: withdrawal.category || 'Cash Withdrawal',
      description: withdrawal.description || 'Direct Farm Cash Withdrawal',
      referenceNo: withdrawal.referenceNo || undefined,
      remarks: withdrawal.remarks || undefined,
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

    const fromNumId = Number(transfer.fromAccountId);
    const toNumId = Number(transfer.toAccountId);
    const fromKind = fromNumId >= 100000 || transfer.fromBankName === 'Cash Account' ? 'Cash' : 'Bank';
    const toKind = toNumId >= 100000 || transfer.toBankName === 'Cash Account' ? 'Cash' : 'Bank';

    const res = await api.post('/api/BankAccounts/transfer', {
      fromKind,
      fromAccountId: fromNumId >= 100000 ? fromNumId - 100000 : fromNumId,
      toKind,
      toAccountId: toNumId >= 100000 ? toNumId - 100000 : toNumId,
      amount,
      transactionDate: transfer.transferDate || undefined,
      description: transfer.description || 'Internal transfer',
      referenceNo: transfer.referenceNo || undefined,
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
    const numId = Number(recon?.accountId ?? recon?.bankAccountId);
    const apiId = numId >= 100000 ? numId - 100000 : numId;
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
    const numId = accountId ? Number(accountId) : null;
    const apiId = numId && numId >= 100000 ? numId - 100000 : numId;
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

  /**
   * Export all bank accounts as CSV via GET /api/BankAccounts/export/csv
   */
  async exportAccountsCsv() {
    const res = await api.get('/api/BankAccounts/export/csv', { responseType: 'text' });
    return typeof res.data === 'string' ? res.data : String(res.data ?? '');
  },

  // ── Backend-Authoritative Balance & Summary Mappers ─────────────────────────

  computeRunningBalances(transactions) {
    return Array.isArray(transactions) ? transactions : [];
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
    const eligibleTxns = txList.filter((t) => t.status !== 'Cancelled' && t.type !== 'Opening Balance');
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
};

export default bankAccountService;
