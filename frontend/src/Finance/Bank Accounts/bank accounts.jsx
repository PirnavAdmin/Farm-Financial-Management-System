import React, { useEffect, useMemo, useState } from 'react';
import TableActionMenu from '../../TableActionMenu';
import './bank accounts.css';
import { bankAccountService } from './bankAccountService';
import { downloadBlobFile, escapeCsvCell } from '../financeCsvUtils';
import FinancePageHeader, { DownloadSvgIcon, PlusSvgIcon } from '../FinancePageHeader';
import {
  LandmarkIcon,
  WalletIcon,
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  ArrowLeftRightIcon,
  CheckCircleIcon,
  AlertCircleIcon,
  FileTextIcon,
  DownloadIcon,
  PlusIcon,
  SearchIcon,
  EyeIcon,
  EyeOffIcon,
  RefreshIcon,
  ShieldCheckIcon,
} from './BankIcons';

// Account Types supported across agricultural operations
const ACCOUNT_TYPES = [
  'Current Account',
  'Savings Account',
  'Agricultural Business Account',
  'Overdraft',
  'KCC',
  'Cash Account',
  'Other',
];

// Common Banks
const COMMON_BANKS = [
  'HDFC Bank',
  'State Bank of India',
  'District Cooperative Central Bank (DCCB)',
  'Canara Bank',
  'ICICI Bank Rural',
  'Punjab National Bank',
  'Bank of Baroda',
  'Cash Account',
  'Other Bank',
];

// Transaction Categories for Direct Movements
const DEPOSIT_CATEGORIES = [
  'Direct Deposit',
  'Government Subsidy',
  'Capital Infusion',
  'Rental Income Deposit',
  'Other Deposit',
];

const WITHDRAWAL_CATEGORIES = [
  'Cash Withdrawal',
  'Petty Cash Replenishment',
  'Bank Service Charges',
  'Direct Farm Operating Expense',
  'Other Withdrawal',
];

const PAYMENT_MODES = [
  'Bank Transfer / NEFT / RTGS',
  'UPI / QR Code',
  'Cheque',
  'Cash / ATM',
  'Auto Debit / ECS',
  'Other',
];

export default function BankAccounts() {
  const [view, setView] = useState('accounts'); // 'accounts' | 'transactions' | 'transfers' | 'reconciliation' | 'reports'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [toast, setToast] = useState('');

  // Primary Data State
  const [rawAccounts, setRawAccounts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [reconciliations, setReconciliations] = useState([]);
  const [backendSummary, setBackendSummary] = useState(null);

  // Filters for Accounts Registry
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [bankFilter, setBankFilter] = useState('All');
  const [revealedAccounts, setRevealedAccounts] = useState(new Set());
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Filters for Transactions View
  const [selectedAccountFilter, setSelectedAccountFilter] = useState('All');
  const [txnTypeFilter, setTxnTypeFilter] = useState('All');
  const [txnSearch, setTxnSearch] = useState('');
  const [txnDirectionFilter, setTxnDirectionFilter] = useState('All');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');

  // Modals State
  const [accountModal, setAccountModal] = useState(null); // { isEdit: boolean, data: object }
  const [depositModal, setDepositModal] = useState(null); // { isOpen: boolean, data: object }
  const [withdrawalModal, setWithdrawalModal] = useState(null); // { isOpen: boolean, data: object }
  const [transferModal, setTransferModal] = useState(null); // { isOpen: boolean, data: object }
  const [detailModal, setDetailModal] = useState(null); // account object

  // Reconciliation State
  const [reconAccountNo, setReconAccountNo] = useState('');
  const [reconStatementDate, setReconStatementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reconOpeningBalInput, setReconOpeningBalInput] = useState('');
  const [reconClosingBal, setReconClosingBal] = useState('0');
  const [reconNotes, setReconNotes] = useState('');
  const [reconSearch, setReconSearch] = useState('');

  // Transfers & Reports Search
  const [transfersSearch, setTransfersSearch] = useState('');
  const [reportsSearch, setReportsSearch] = useState('');

  // Reports State
  const [reportType, setReportType] = useState('summary');
  const [reportAccountNo, setReportAccountNo] = useState('All');
  const [txnMenuOpen, setTxnMenuOpen] = useState(false);
  const txnMenuRef = React.useRef(null);
  const pageRootRef = React.useRef(null);

  const handleTabSwitch = (nextView) => {
    setView(nextView);
    const scrollHost = pageRootRef.current?.closest('.page-content') || pageRootRef.current?.parentElement;
    if (scrollHost && typeof scrollHost.scrollTo === 'function') {
      scrollHost.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (!txnMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (txnMenuRef.current && !txnMenuRef.current.contains(e.target)) {
        setTxnMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setTxnMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [txnMenuOpen]);

  // Toast auto-clear
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Load initial data from service & API
  const loadData = async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const [accs, txns, fList, recons, summary] = await Promise.all([
        bankAccountService.getBankAccounts(),
        bankAccountService.getTransactions(),
        bankAccountService.getFarmers(),
        bankAccountService.getReconciliations().catch(() => []),
        bankAccountService.getSummary().catch(() => null),
      ]);

      setRawAccounts(accs);
      setTransactions(txns);
      setFarmers(fList);
      setReconciliations(Array.isArray(recons) ? recons : []);
      setBackendSummary(summary);

      if (accs.length > 0 && !reconAccountNo) {
        setReconAccountNo(accs[0].accountNumber);
      }
    } catch (err) {
      console.error('[BankAccounts] Error loading accounts data:', err);
      setErrorBanner(err?.friendlyMessage || err?.message || 'Unable to load bank accounts from the server. Please check your connection and retry.');
      setRawAccounts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Compute actual balances for each account
  const accounts = useMemo(() => {
    return bankAccountService.computeAccountBalances(rawAccounts, transactions);
  }, [rawAccounts, transactions]);

  // Compute KPI Summary Metrics
  const summaryKpis = useMemo(() => {
    return bankAccountService.computeSummaryKpis(accounts, transactions, backendSummary);
  }, [accounts, transactions, backendSummary]);

  // Filtered Accounts
  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((acc) => {
      const matchText =
        !q ||
        acc.accountName.toLowerCase().includes(q) ||
        acc.bankName.toLowerCase().includes(q) ||
        acc.accountNumber.toLowerCase().includes(q) ||
        (acc.branch && acc.branch.toLowerCase().includes(q)) ||
        (acc.accountHolderName && acc.accountHolderName.toLowerCase().includes(q));

      const matchStatus = statusFilter === 'All' || acc.status === statusFilter;
      const matchType = typeFilter === 'All' || acc.accountType === typeFilter;
      const matchBank = bankFilter === 'All' || acc.bankName === bankFilter;

      return matchText && matchStatus && matchType && matchBank;
    });
  }, [accounts, query, statusFilter, typeFilter, bankFilter]);

  // Pagination for Accounts Table
  const pageCount = Math.max(1, Math.ceil(filteredAccounts.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pagedAccounts = filteredAccounts.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Toggle reveal account number
  const toggleRevealAccount = (accountNo) => {
    setRevealedAccounts((prev) => {
      const next = new Set(prev);
      if (next.has(accountNo)) next.delete(accountNo);
      else next.add(accountNo);
      return next;
    });
  };

  // Filtered Transactions & Running Balance
  const filteredTransactions = useMemo(() => {
    let list = transactions;
    if (selectedAccountFilter !== 'All') {
      list = list.filter((t) => String(t.accountNumber) === selectedAccountFilter);
    }
    if (txnTypeFilter !== 'All') {
      list = list.filter((t) => t.type === txnTypeFilter);
    }
    const q = txnSearch.trim().toLowerCase();
    if (q) {
      list = list.filter((t) =>
        [t.date, t.description, t.referenceNo, t.bankName, t.type, t.category]
          .some((v) => String(v || '').toLowerCase().includes(q))
      );
    }
    if (txnDirectionFilter === 'Credit') {
      list = list.filter((t) => Number(t.credit) > 0);
    } else if (txnDirectionFilter === 'Debit') {
      list = list.filter((t) => Number(t.debit) > 0);
    }
    if (dateFromFilter) {
      list = list.filter((t) => t.date >= dateFromFilter);
    }
    if (dateToFilter) {
      list = list.filter((t) => t.date <= dateToFilter);
    }

    // Determine starting opening balance for selected account
    let opBal = 0;
    if (selectedAccountFilter !== 'All') {
      const found = accounts.find((a) => String(a.accountNumber) === selectedAccountFilter);
      if (found) opBal = found.openingBalance;
    } else {
      opBal = accounts.reduce((sum, a) => sum + (a.openingBalance || 0), 0);
    }

    return bankAccountService.computeRunningBalances(list, opBal);
  }, [transactions, selectedAccountFilter, txnTypeFilter, txnSearch, txnDirectionFilter, dateFromFilter, dateToFilter, accounts]);

  // Internal Transfers list
  const transferTransactions = useMemo(() => {
    const q = transfersSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (t.type !== 'Internal Transfer Out' && t.type !== 'Transfer Out') return false;
      if (!q) return true;
      return [t.referenceNo, t.date, t.bankName, t.accountNumber, t.description]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [transactions, transfersSearch]);

  // Active bank options for filters
  const distinctBanks = useMemo(() => {
    return [...new Set(accounts.map((a) => a.bankName).filter(Boolean))];
  }, [accounts]);

  // ── Handlers: Account CRUD ──────────────────────────────────────────────────

  const handleOpenAddAccount = () => {
    setAccountModal({
      isEdit: false,
      data: {
        accountName: '',
        bankName: 'HDFC Bank',
        accountType: 'Current Account',
        farmerId: farmers[0]?.id || 1,
        accountHolderName: farmers[0]?.farmerName || 'Primary Farm Owner',
        accountNumber: '',
        confirmAccountNumber: '',
        ifsc: '',
        branch: '',
        branchAddress: '',
        openingBalance: '0',
        openingBalanceDate: new Date().toISOString().slice(0, 10),
        minimumBalance: '0',
        status: 'Active',
        remarks: '',
      },
    });
  };

  const handleOpenEditAccount = (acc) => {
    setAccountModal({
      isEdit: true,
      data: {
        ...acc,
        confirmAccountNumber: acc.accountNumber,
        openingBalance: String(acc.openingBalance || 0),
        minimumBalance: String(acc.minimumBalance || 0),
      },
    });
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    const accountName = String(formData.get('accountName') || '').trim();
    const bankName = String(formData.get('bankName') || '').trim();
    const accountType = String(formData.get('accountType') || 'Current Account').trim();
    const farmerId = Number(formData.get('farmerId')) || 1;
    const accountNumber = String(formData.get('accountNumber') || '').trim();
    const confirmAccountNumber = String(formData.get('confirmAccountNumber') || '').trim();
    const ifsc = String(formData.get('ifsc') || '').trim().toUpperCase();
    const branch = String(formData.get('branch') || '').trim();
    const branchAddress = String(formData.get('branchAddress') || '').trim();
    const openingBalance = bankAccountService.parseAmount(formData.get('openingBalance'));
    const openingBalanceDate = String(formData.get('openingBalanceDate') || '').trim();
    const minimumBalance = bankAccountService.parseAmount(formData.get('minimumBalance'));
    const status = String(formData.get('status') || 'Active').trim();
    const remarks = String(formData.get('remarks') || '').trim();

    // Validations
    if (!accountName) {
      alert('Please enter an Account Name.');
      return;
    }
    if (!bankName) {
      alert('Please select or specify a Bank Name.');
      return;
    }
    if (!accountNumber) {
      alert('Please enter an Account Number.');
      return;
    }
    if (!accountModal.isEdit && accountNumber !== confirmAccountNumber) {
      alert('Account Number and Confirm Account Number do not match.');
      return;
    }
    if (bankName !== 'Cash Account' && !ifsc) {
      alert('Please enter an IFSC code for bank accounts.');
      return;
    }

    // Check duplicate account number within organization
    if (!accountModal.isEdit) {
      const exists = accounts.some((a) => a.accountNumber.toLowerCase() === accountNumber.toLowerCase());
      if (exists) {
        alert(`An account with number ${accountNumber} already exists in this organization.`);
        return;
      }
    }

    const selectedFarmer = farmers.find((f) => f.id === farmerId);
    const accountHolderName = selectedFarmer ? selectedFarmer.farmerName : 'Primary Farm Owner';

    const payload = {
      farmerId,
      accountHolderName,
      accountName,
      bankName,
      accountType,
      accountNumber,
      ifsc: bankName === 'Cash Account' ? 'CASH0000001' : ifsc,
      branch: branch || (bankName === 'Cash Account' ? 'Main Office' : 'Main Branch'),
      branchAddress,
      openingBalance,
      openingBalanceDate,
      minimumBalance,
      status,
      remarks,
    };

    if (saving) return;
    setSaving(true);
    try {
      if (accountModal.isEdit) {
        await bankAccountService.updateBankAccount(accountModal.data.id, payload);
        setToast(`Bank account ${accountName} updated successfully.`);
      } else {
        await bankAccountService.createBankAccount(payload);
        setToast(`Bank account ${accountName} created successfully.`);
      }
      setAccountModal(null);
      await loadData();
    } catch (err) {
      console.error('[BankAccounts] Error saving account:', err);
      alert(`Failed to save account: ${err?.friendlyMessage || err?.message || 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async (acc) => {
    if (acc.currentBalance !== 0) {
      const confirmed = window.confirm(
        `Account has a current balance of ${bankAccountService.formatCurrency(acc.currentBalance)}. Deleting or deactivating may affect financial balance continuity. Do you wish to proceed?`
      );
      if (!confirmed) return;
    } else {
      if (!window.confirm(`Are you sure you want to remove account "${acc.accountName}"?`)) return;
    }

    try {
      await bankAccountService.deleteBankAccount(acc.id);
      setToast(`Account "${acc.accountName}" removed.`);
      await loadData();
    } catch (err) {
      console.error('[BankAccounts] Delete failed:', err);
      alert(`Error deleting account: ${err?.friendlyMessage || err?.message || 'Unknown error'}`);
    }
  };

  // ── Handlers: Deposits, Withdrawals & Transfers ─────────────────────────────

  const handleOpenDeposit = (acc = null) => {
    const defaultAcc = acc || accounts.find((a) => a.status === 'Active') || accounts[0];
    if (!defaultAcc) {
      alert('Please add an active bank account first.');
      return;
    }
    setDepositModal({
      isOpen: true,
      data: {
        accountId: defaultAcc.id,
        accountNumber: defaultAcc.accountNumber,
        bankName: defaultAcc.bankName,
        accountName: defaultAcc.accountName,
        depositDate: new Date().toISOString().slice(0, 10),
        amount: '',
        mode: 'Bank Transfer / NEFT / RTGS',
        referenceNo: '',
        category: 'Direct Deposit',
        description: 'Direct agricultural fund deposit',
        remarks: '',
      },
    });
  };

  const handleSaveDeposit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amount = bankAccountService.parseAmount(formData.get('amount'));
    if (amount <= 0) {
      alert('Please enter a valid deposit amount greater than ₹0.');
      return;
    }

    const accountId = String(formData.get('accountId') || '').trim();
    const targetAcc = accounts.find((a) => String(a.id) === accountId);
    if (!targetAcc || targetAcc.status !== 'Active') {
      alert('Selected account is not active for deposits.');
      return;
    }

    if (saving) return;
    setSaving(true);
    try {
      await bankAccountService.recordDeposit({
        accountId,
        accountNumber: targetAcc.accountNumber,
        bankName: targetAcc.bankName,
        accountKind: targetAcc.accountKind,
        depositDate: formData.get('depositDate'),
        amount,
        mode: formData.get('mode'),
        referenceNo: formData.get('referenceNo') || undefined,
        category: formData.get('category'),
        description: formData.get('description'),
        remarks: formData.get('remarks'),
      });
      setDepositModal(null);
      setToast(`Deposit of ${bankAccountService.formatCurrency(amount)} recorded successfully.`);
      await loadData();
    } catch (err) {
      alert(`Deposit failed: ${err?.friendlyMessage || err?.message || 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenWithdrawal = (acc = null) => {
    const defaultAcc = acc || accounts.find((a) => a.status === 'Active') || accounts[0];
    if (!defaultAcc) {
      alert('Please add an active bank account first.');
      return;
    }
    setWithdrawalModal({
      isOpen: true,
      data: {
        accountId: defaultAcc.id,
        accountNumber: defaultAcc.accountNumber,
        bankName: defaultAcc.bankName,
        accountName: defaultAcc.accountName,
        currentBalance: defaultAcc.currentBalance,
        withdrawalDate: new Date().toISOString().slice(0, 10),
        amount: '',
        mode: defaultAcc.bankName === 'Cash Account' ? 'Cash / ATM' : 'Cheque',
        referenceNo: '',
        category: 'Cash Withdrawal',
        description: 'Direct cash withdrawal for farm needs',
        remarks: '',
      },
    });
  };

  const handleSaveWithdrawal = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amount = bankAccountService.parseAmount(formData.get('amount'));
    if (amount <= 0) {
      alert('Please enter a valid withdrawal amount greater than ₹0.');
      return;
    }

    const accountId = String(formData.get('accountId') || '').trim();
    const targetAcc = accounts.find((a) => String(a.id) === accountId);
    if (!targetAcc || targetAcc.status !== 'Active') {
      alert('Selected account is not active for withdrawals.');
      return;
    }

    if (amount > targetAcc.currentBalance) {
      alert(`Insufficient balance in ${targetAcc.accountName} (Available: ${bankAccountService.formatCurrency(targetAcc.currentBalance)}).`);
      return;
    }

    if (saving) return;
    setSaving(true);
    try {
      await bankAccountService.recordWithdrawal({
        accountId,
        accountNumber: targetAcc.accountNumber,
        bankName: targetAcc.bankName,
        accountKind: targetAcc.accountKind,
        withdrawalDate: formData.get('withdrawalDate'),
        amount,
        mode: formData.get('mode'),
        referenceNo: formData.get('referenceNo') || undefined,
        category: formData.get('category'),
        description: formData.get('description'),
        remarks: formData.get('remarks'),
      });
      setWithdrawalModal(null);
      setToast(`Withdrawal of ${bankAccountService.formatCurrency(amount)} recorded.`);
      await loadData();
    } catch (err) {
      alert(`Withdrawal failed: ${err?.friendlyMessage || err?.message || 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenTransfer = () => {
    const activeAccs = accounts.filter((a) => a.status === 'Active');
    if (activeAccs.length < 2) {
      alert('At least two active bank accounts are required to perform an internal transfer.');
      return;
    }
    setTransferModal({
      isOpen: true,
      data: {
        fromAccountId: activeAccs[0].id,
        toAccountId: activeAccs[1].id,
        transferDate: new Date().toISOString().slice(0, 10),
        amount: '',
        referenceNo: `TRF-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
        description: 'Fund movement between farm accounts',
      },
    });
  };

  const handleSaveTransfer = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amount = bankAccountService.parseAmount(formData.get('amount'));
    const fromAccountId = String(formData.get('fromAccountId') || '').trim();
    const toAccountId = String(formData.get('toAccountId') || '').trim();

    if (fromAccountId === toAccountId) {
      alert('Source and destination accounts must be different.');
      return;
    }
    if (amount <= 0) {
      alert('Please enter a valid transfer amount greater than ₹0.');
      return;
    }

    const sourceAcc = accounts.find((a) => String(a.id) === fromAccountId);
    const destAcc = accounts.find((a) => String(a.id) === toAccountId);
    if (!sourceAcc || !destAcc) {
      alert('Please select valid source and destination accounts.');
      return;
    }

    if (amount > sourceAcc.currentBalance) {
      alert(`Insufficient funds in source account ${sourceAcc.accountName}. Available: ${bankAccountService.formatCurrency(sourceAcc.currentBalance)}`);
      return;
    }

    if (saving) return;
    setSaving(true);
    try {
      await bankAccountService.recordTransfer({
        fromAccountId,
        fromAccountNumber: sourceAcc.accountNumber,
        fromBankName: sourceAcc.bankName,
        fromAccountName: sourceAcc.accountName,
        toAccountId,
        toAccountNumber: destAcc.accountNumber,
        toBankName: destAcc.bankName,
        toAccountName: destAcc.accountName,
        transferDate: formData.get('transferDate'),
        amount,
        referenceNo: formData.get('referenceNo'),
        description: formData.get('description'),
      });
      setTransferModal(null);
      setToast(`Internal transfer of ${bankAccountService.formatCurrency(amount)} completed.`);
      await loadData();
    } catch (err) {
      alert(`Transfer failed: ${err?.friendlyMessage || err?.message || 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  // ── Reconciliation Computation ──

  const reconSelectedAccount = useMemo(() => {
    return accounts.find((a) => a.accountNumber === reconAccountNo) || accounts[0];
  }, [accounts, reconAccountNo]);

  const reconTransactions = useMemo(() => {
    if (!reconSelectedAccount) return [];
    const cutoff = reconStatementDate ? String(reconStatementDate).slice(0, 10) : '';
    return transactions.filter(
      (t) =>
        (t.accountId === reconSelectedAccount.id || String(t.accountNumber) === String(reconSelectedAccount.accountNumber)) &&
        t.status !== 'Cancelled' &&
        t.type !== 'Opening Balance' &&
        (!cutoff || String(t.date || '').slice(0, 10) <= cutoff)
    );
  }, [transactions, reconSelectedAccount, reconStatementDate]);

  const filteredReconTransactions = useMemo(() => {
    const q = reconSearch.trim().toLowerCase();
    if (!q) return reconTransactions;
    return reconTransactions.filter((t) =>
      [t.date, t.description, t.referenceNo, t.type, t.category]
        .some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [reconTransactions, reconSearch]);

  const reconMatchedCount = reconTransactions.filter((t) => t.reconciled).length;

  const reconOpeningBal = reconOpeningBalInput !== ''
    ? bankAccountService.parseAmount(reconOpeningBalInput)
    : (reconSelectedAccount ? reconSelectedAccount.openingBalance : 0);
  const reconSystemBalance = useMemo(() => {
    if (!reconSelectedAccount) return 0;
    const baseOpening = Number(reconSelectedAccount.openingBalance) || 0;
    const netMovements = reconTransactions.reduce(
      (sum, t) => sum + (Number(t.credit) || 0) - (Number(t.debit) || 0),
      0
    );
    return baseOpening + netMovements;
  }, [reconSelectedAccount, reconTransactions]);
  const reconStatementNum = bankAccountService.parseAmount(reconClosingBal);
  const reconDifference = reconSystemBalance - reconStatementNum;
  const isReconBalanced = Math.abs(reconDifference) < 0.01;

  const handleToggleReconcile = async (txnId, currentVal) => {
    try {
      await bankAccountService.reconcileTransaction(txnId, !currentVal);
      const refreshed = await bankAccountService.getTransactions();
      setTransactions(refreshed);
    } catch (err) {
      setErrorBanner(err?.friendlyMessage || err?.message || 'Unable to update reconciliation status.');
    }
  };

  const handleSaveReconStatement = async () => {
    if (!reconSelectedAccount) return;
    if (reconSelectedAccount.accountKind === 'Cash') {
      alert('Bank statement reconciliation applies to Bank Accounts.');
      return;
    }
    try {
      const reconRecord = await bankAccountService.saveReconciliation({
        accountId: reconSelectedAccount.apiId ?? reconSelectedAccount.id,
        accountNumber: reconSelectedAccount.accountNumber,
        statementDate: reconStatementDate,
        statementOpeningBalance: reconOpeningBal,
        statementClosingBalance: reconClosingBal,
        notes: reconNotes,
      });
      setToast(`Reconciliation saved: ${reconRecord.status}`);
      await loadData();
    } catch (err) {
      alert(`Reconciliation save failed: ${err?.friendlyMessage || err?.message || 'Unknown error'}`);
    }
  };

  // ── Filtered Reports Data & CSV Export ──

  const reportAccounts = useMemo(() => {
    const q = reportsSearch.trim().toLowerCase();
    let list = reportAccountNo === 'All' ? accounts : accounts.filter((a) => String(a.accountNumber) === String(reportAccountNo));
    if (q) {
      list = list.filter((a) =>
        [a.accountName, a.bankName, a.accountNumber, a.accountType, a.branch]
          .some((v) => String(v || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [accounts, reportAccountNo, reportsSearch]);

  const reportTransactions = useMemo(() => {
    let list = transactions;
    if (reportAccountNo !== 'All') {
      list = list.filter((t) => String(t.accountNumber) === String(reportAccountNo));
    }
    switch (reportType) {
      case 'deposits':
        list = list.filter((t) => Number(t.credit || 0) > 0 || /deposit|receipt|income|cash in/i.test(t.type || ''));
        break;
      case 'withdrawals':
        list = list.filter((t) => Number(t.debit || 0) > 0 || /withdraw|payment|expense|cash out/i.test(t.type || ''));
        break;
      case 'moneyin':
        list = list.filter((t) => Number(t.credit || 0) > 0);
        break;
      case 'moneyout':
        list = list.filter((t) => Number(t.debit || 0) > 0);
        break;
      case 'transfers':
        list = list.filter((t) => /transfer/i.test(t.type || ''));
        break;
      case 'reconciliation':
        list = list.filter((t) => Boolean(t.reconciled));
        break;
      default:
        break;
    }
    const q = reportsSearch.trim().toLowerCase();
    if (q) {
      list = list.filter((t) =>
        [t.date, t.description, t.referenceNo, t.bankName, t.type, t.category]
          .some((v) => String(v || '').toLowerCase().includes(q))
      );
    }
    return list;
  }, [transactions, reportAccountNo, reportType, reportsSearch]);

  const monthlyGroupedReport = useMemo(() => {
    if (reportType !== 'deposits' && reportType !== 'withdrawals') return [];
    const groups = new Map();
    reportTransactions.forEach((t) => {
      const monthKey = String(t.date || '').slice(0, 7) || 'Unknown';
      const amt = reportType === 'deposits' ? Number(t.credit || 0) : Number(t.debit || 0);
      const prev = groups.get(monthKey) || { month: monthKey, count: 0, total: 0 };
      groups.set(monthKey, { month: monthKey, count: prev.count + 1, total: prev.total + amt });
    });
    return Array.from(groups.values()).sort((a, b) => b.month.localeCompare(a.month));
  }, [reportTransactions, reportType]);

  const handleExportCSV = async () => {
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      if (reportType === 'summary' || reportType === 'balance') {
        const headers = ['Account Name', 'Bank', 'Account Number', 'Type', 'Opening Balance', 'Total Credits', 'Total Debits', 'Current Balance', 'Status'];
        const rows = reportAccounts.map((a) => [
          a.accountName,
          a.bankName,
          a.accountNumber,
          a.accountType,
          Number(a.openingBalance || 0).toFixed(2),
          Number(a.totalCredits || 0).toFixed(2),
          Number(a.totalDebits || 0).toFixed(2),
          Number(a.currentBalance || 0).toFixed(2),
          a.status,
        ]);
        const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
        downloadBlobFile(csv, `bank_accounts_${reportType}_${dateStr}.csv`);
      } else {
        try {
          const exportParams = {
            accountNumber: reportAccountNo !== 'All' ? reportAccountNo : undefined,
            search: reportsSearch.trim() || undefined,
          };
          if (reportType === 'moneyin' || reportType === 'deposits') {
            exportParams.direction = 'Credit';
          } else if (reportType === 'moneyout' || reportType === 'withdrawals') {
            exportParams.direction = 'Debit';
          } else if (reportType === 'reconciliation') {
            exportParams.reconciled = true;
          }
          if (reportType !== 'transfers') {
            const blob = await bankAccountService.exportTransactionsCsv(exportParams);
            if (blob && (blob.size > 0 || (typeof blob === 'string' && blob.length > 0))) {
              downloadBlobFile(blob, `bank_transactions_${reportType}_${dateStr}.csv`);
              setToast('Bank transactions CSV exported successfully.');
              return;
            }
          }
        } catch {
          // Fall back to client-side CSV generation if backend export fails
        }
        const headers = ['Date', 'Ref No', 'Description', 'Bank Account', 'Type', 'Money In', 'Money Out', 'Balance', 'Status'];
        const rows = reportTransactions.map((t) => [
          t.date,
          t.referenceNo,
          t.description,
          t.bankName,
          t.type,
          Number(t.credit || 0).toFixed(2),
          Number(t.debit || 0).toFixed(2),
          Number(t.runningBalance || 0).toFixed(2),
          t.status,
        ]);
        const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
        downloadBlobFile(csv, `bank_transactions_${reportType}_${dateStr}.csv`);
      }
      setToast('Bank accounts CSV exported successfully.');
    } catch (err) {
      setErrorBanner(err?.friendlyMessage || err?.message || 'Unable to export bank accounts CSV.');
    }
  };

  return (
    <div ref={pageRootRef} className="users-page finance-screen">
      {/* 1. Standard Enterprise Header */}
      <FinancePageHeader
        moduleKey="bank-accounts"
        breadcrumb="Bank Accounts"
        title="Bank Accounts"
        description="Manage agricultural bank accounts, monitor balances, track deposits & withdrawals, view transaction history, and reconcile statements."
        actions={
          <>
            <div className="bank-txn-dropdown-wrap" ref={txnMenuRef}>
              <button
                className="fin-btn-secondary"
                type="button"
                onClick={() => setTxnMenuOpen((o) => !o)}
                disabled={loading || !accounts.length}
                aria-haspopup="menu"
                aria-expanded={txnMenuOpen}
              >
                <ArrowLeftRightIcon size={15} />
                <span>Transactions</span>
                <span aria-hidden="true" style={{ fontSize: '11px', opacity: 0.75 }}>▾</span>
              </button>
              {txnMenuOpen && (
                <div className="bank-txn-menu" role="menu" aria-label="Bank transaction actions">
                  <button
                    type="button"
                    role="menuitem"
                    className="bank-txn-menu-item"
                    onClick={() => { setTxnMenuOpen(false); handleOpenDeposit(); }}
                    disabled={loading || !accounts.length}
                  >
                    <ArrowDownLeftIcon size={14} />
                    <span>Record Deposit</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="bank-txn-menu-item"
                    onClick={() => { setTxnMenuOpen(false); handleOpenWithdrawal(); }}
                    disabled={loading || !accounts.length}
                  >
                    <ArrowUpRightIcon size={14} />
                    <span>Record Withdrawal</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="bank-txn-menu-item"
                    onClick={() => { setTxnMenuOpen(false); handleOpenTransfer(); }}
                    disabled={loading || accounts.length < 2}
                  >
                    <ArrowLeftRightIcon size={14} />
                    <span>Internal Transfer</span>
                  </button>
                </div>
              )}
            </div>
            {view === 'reports' && (
              <button className="fin-btn-secondary" type="button" onClick={handleExportCSV}>
                <DownloadSvgIcon /> Export CSV
              </button>
            )}
            <button className="fin-btn-primary" type="button" onClick={handleOpenAddAccount} disabled={loading}>
              <PlusSvgIcon /> Add Bank Account
            </button>
          </>
        }
      />

      {/* Offline / Tunnel Banner if needed */}
      {errorBanner && (
        <div className="bank-alert-banner">
          <div>
            <AlertCircleIcon size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {errorBanner}
          </div>
          <button type="button" onClick={loadData}>
            <RefreshIcon size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} /> Retry
          </button>
        </div>
      )}

      {/* 2. Top-Level Module Sub-Navigation Switch */}
      <div className="finance-view-switch">
        <button className={view === 'accounts' ? 'selected' : ''} type="button" onClick={() => handleTabSwitch('accounts')}>
          <LandmarkIcon size={15} />
          Bank Accounts Registry
          <span className="tab-count">{accounts.length}</span>
        </button>

        <button className={view === 'transactions' ? 'selected' : ''} type="button" onClick={() => handleTabSwitch('transactions')}>
          <FileTextIcon size={15} />
          Ledger &amp; Transactions
          <span className="tab-count">{transactions.length}</span>
        </button>

        <button className={view === 'transfers' ? 'selected' : ''} type="button" onClick={() => handleTabSwitch('transfers')}>
          <ArrowLeftRightIcon size={15} />
          Internal Transfers
          <span className="tab-count">{transferTransactions.length}</span>
        </button>

        <button className={view === 'reconciliation' ? 'selected' : ''} type="button" onClick={() => handleTabSwitch('reconciliation')}>
          <ShieldCheckIcon size={15} />
          Bank Reconciliation
        </button>

        <button className={view === 'reports' ? 'selected' : ''} type="button" onClick={() => handleTabSwitch('reports')}>
          <DownloadIcon size={15} />
          Financial Reports
        </button>
      </div>

      {/* 3. Four Primary KPI Summary Cards */}
      <div className="bank-stats-grid">
        <div className="bank-stat-card">
          <div className="bank-stat-icon bank-icon-green">
            <LandmarkIcon size={20} />
          </div>
          <div className="bank-stat-info">
            <small>Total Bank Accounts</small>
            <strong>{summaryKpis.activeAccountsCount} Active</strong>
            <span>{summaryKpis.totalAccounts} total registered accounts</span>
          </div>
        </div>

        <div className="bank-stat-card">
          <div className="bank-stat-icon bank-icon-blue">
            <WalletIcon size={20} />
          </div>
          <div className="bank-stat-info">
            <small>Total Available Balance</small>
            <strong>{bankAccountService.formatCurrency(summaryKpis.totalAvailableBalance)}</strong>
            <span>Across all active bank & cash accounts</span>
          </div>
        </div>

        <div className="bank-stat-card">
          <div className="bank-stat-icon bank-icon-amber">
            <ArrowDownLeftIcon size={20} />
          </div>
          <div className="bank-stat-info">
            <small>Total Money Received</small>
            <strong>{bankAccountService.formatCurrency(summaryKpis.totalMoneyReceived)}</strong>
            <span>All confirmed collections & deposits</span>
          </div>
        </div>

        <div className="bank-stat-card">
          <div className="bank-stat-icon bank-icon-purple">
            <ArrowUpRightIcon size={20} />
          </div>
          <div className="bank-stat-info">
            <small>Total Money Paid</small>
            <strong>{bankAccountService.formatCurrency(summaryKpis.totalMoneyPaid)}</strong>
            <span>All confirmed payouts & disbursements</span>
          </div>
        </div>
      </div>

      {/* 4. MAIN PANEL CONTENT BY VIEW */}

      {/* VIEW A: BANK ACCOUNTS REGISTRY */}
      {view === 'accounts' && (
        <section className="users-panel">
          <div className="bank-toolbar">
            <div className="bank-search-wrap">
              <SearchIcon size={14} color="#6a7d6e" />
              <input
                aria-label="Search Bank Accounts"
                placeholder="Search by account name, bank, masked number, or holder..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select className="bank-filter-select" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Closed">Closed</option>
            </select>

            <select className="bank-filter-select" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
              <option value="All">All Account Types</option>
              {ACCOUNT_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <select className="bank-filter-select" value={bankFilter} onChange={(e) => { setBankFilter(e.target.value); setPage(1); }}>
              <option value="All">All Banks</option>
              {distinctBanks.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            <button
              className="bank-reset-btn"
              type="button"
              onClick={() => {
                setQuery('');
                setStatusFilter('All');
                setTypeFilter('All');
                setBankFilter('All');
                setPage(1);
              }}
            >
              <RefreshIcon size={12} /> Reset Filters
            </button>
          </div>

          <div className="users-table-wrap">
            <table className="users-table bank-registry-table">
              <thead>
                <tr>
                  <th>ACCOUNT NAME</th>
                  <th>BANK NAME</th>
                  <th>ACCOUNT NUMBER</th>
                  <th>ACCOUNT TYPE</th>
                  <th>BRANCH / IFSC</th>
                  <th className="bank-col-amount">OPENING BAL</th>
                  <th className="bank-col-amount">CURRENT BALANCE</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {pagedAccounts.map((acc) => {
                  const isRevealed = revealedAccounts.has(acc.accountNumber);
                  return (
                    <tr key={acc.id || acc.accountNumber}>
                      <td className="user-id">
                        <strong className="bank-account-name-cell" title={acc.accountName}>{acc.accountName}</strong>
                        <div className="bank-holder-sub" title={acc.accountHolderName}>{acc.accountHolderName}</div>
                      </td>
                      <td>
                        <span className="bank-cell-ellipsis" title={acc.bankName}>{acc.bankName}</span>
                      </td>
                      <td>
                        <div className="masked-acc-cell">
                          <span>{bankAccountService.maskAccountNumber(acc.accountNumber, isRevealed)}</span>
                          <button
                            type="button"
                            className="account-reveal-btn"
                            title={isRevealed ? 'Mask account number' : 'Reveal account number'}
                            onClick={() => toggleRevealAccount(acc.accountNumber)}
                          >
                            {isRevealed ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
                          </button>
                        </div>
                      </td>
                      <td>
                        <span className="account-type-badge">{acc.accountType}</span>
                      </td>
                      <td>
                        <div className="bank-cell-ellipsis" title={acc.branch || 'Main Branch'}>{acc.branch || 'Main Branch'}</div>
                        <small style={{ color: '#7a8c7e', fontSize: '10.5px' }}>{acc.ifsc}</small>
                      </td>
                      <td className="bank-col-amount">{bankAccountService.formatCurrency(acc.openingBalance)}</td>
                      <td className="bank-col-amount">
                        <strong className="running-balance-cell" style={{ color: acc.currentBalance < 0 ? '#b02828' : '#1e6d30' }}>
                          {bankAccountService.formatCurrency(acc.currentBalance)}
                        </strong>
                      </td>
                      <td>
                        <span className={`status-badge ${acc.status.toLowerCase()}`}>{acc.status}</span>
                      </td>
                      <td>
                        <TableActionMenu
                          items={[
                            {
                              label: 'View Statement / Details',
                              icon: 'view',
                              onClick: () => setDetailModal(acc),
                            },
                            {
                              label: 'Record Deposit',
                              icon: 'add',
                              onClick: () => handleOpenDeposit(acc),
                            },
                            {
                              label: 'Record Withdrawal',
                              icon: 'transfer',
                              onClick: () => handleOpenWithdrawal(acc),
                            },
                            {
                              label: 'Edit Account Details',
                              icon: 'edit',
                              onClick: () => handleOpenEditAccount(acc),
                            },
                            {
                              label: 'Delete Account',
                              icon: 'delete',
                              danger: true,
                              onClick: () => handleDeleteAccount(acc),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}

                {pagedAccounts.length === 0 && (
                  <tr>
                    <td colSpan={9}>
                      <div className="users-empty">
                        <span>⌕</span>
                        <strong>No bank accounts found</strong>
                        <p>Adjust your search filters or register a new bank account.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="users-table-footer">
            <span>
              Showing <strong>{filteredAccounts.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filteredAccounts.length)}</strong> of <strong>{filteredAccounts.length}</strong> accounts
            </span>
            <div className="pagination">
              <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
                ‹
              </button>
              {Array.from({ length: pageCount }, (_, index) => (
                <button type="button" className={currentPage === index + 1 ? 'current' : ''} key={index} onClick={() => setPage(index + 1)}>
                  {index + 1}
                </button>
              ))}
              <button type="button" aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>
                ›
              </button>
            </div>
          </div>
        </section>
      )}

      {/* VIEW B: LEDGER & TRANSACTIONS */}
      {view === 'transactions' && (
        <section className="users-panel">
          <div className="bank-toolbar">
            <input
              type="text"
              className="bank-search-input"
              placeholder="Search transactions..."
              value={txnSearch}
              onChange={(e) => { setTxnSearch(e.target.value); }}
              aria-label="Search transactions"
            />
            <select className="bank-filter-select" value={selectedAccountFilter} onChange={(e) => setSelectedAccountFilter(e.target.value)}>
              <option value="All">All Bank Accounts</option>
              {accounts.map((a) => (
                <option key={`${a.accountKind || 'Bank'}-${a.id}-${a.accountNumber}`} value={a.accountNumber}>
                  {a.bankName} - {a.accountName} ({bankAccountService.maskAccountNumber(a.accountNumber, false)})
                </option>
              ))}
            </select>

            <select className="bank-filter-select" value={txnTypeFilter} onChange={(e) => setTxnTypeFilter(e.target.value)}>
              <option value="All">All Transaction Types</option>
              <option value="Receipt Collection">Receipt Collection</option>
              <option value="Payment Disbursement">Payment Disbursement</option>
              <option value="Expense Disbursement">Expense Disbursement</option>
              <option value="Income Collection">Income Collection</option>
              <option value="Transfer In">Transfer In</option>
              <option value="Transfer Out">Transfer Out</option>
              <option value="Cash In">Cash In</option>
              <option value="Cash Out">Cash Out</option>
              <option value="Receipt Reversal">Receipt Reversal</option>
              <option value="Payment Reversal">Payment Reversal</option>
            </select>

            <select className="bank-filter-select" value={txnDirectionFilter} onChange={(e) => setTxnDirectionFilter(e.target.value)}>
              <option value="All">All Directions</option>
              <option value="Credit">Money In (Credits)</option>
              <option value="Debit">Money Out (Debits)</option>
            </select>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '11px', color: '#55695a' }}>
              <span>From:</span>
              <input type="date" className="bank-filter-select" value={dateFromFilter} onChange={(e) => setDateFromFilter(e.target.value)} />
              <span>To:</span>
              <input type="date" className="bank-filter-select" value={dateToFilter} onChange={(e) => setDateToFilter(e.target.value)} />
            </div>

            <button
              className="bank-reset-btn"
              type="button"
              onClick={() => {
                setSelectedAccountFilter('All');
                setTxnTypeFilter('All');
                setTxnDirectionFilter('All');
                setDateFromFilter('');
                setDateToFilter('');
              }}
            >
              <RefreshIcon size={12} /> Reset
            </button>
          </div>

          <div className="users-table-wrap">
            <table className="users-table">
              <thead>
                <tr>
                  <th>DATE</th>
                  <th>REF NO</th>
                  <th>DESCRIPTION & PARTICULARS</th>
                  <th>ACCOUNT / BANK</th>
                  <th>TYPE</th>
                  <th>MONEY IN (CREDIT)</th>
                  <th>MONEY OUT (DEBIT)</th>
                  <th>RUNNING BALANCE</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((t) => (
                  <tr key={t.id}>
                    <td>{bankAccountService.formatDate(t.date)}</td>
                    <td className="user-id">
                      <strong>{t.referenceNo}</strong>
                      {t.linkedRef && <div style={{ fontSize: '10px', color: '#7a8c7e' }}>Link: {t.linkedRef}</div>}
                    </td>
                    <td>
                      <div>{t.description}</div>
                      <small style={{ color: '#728476', fontSize: '10.5px' }}>{t.category}</small>
                    </td>
                    <td>
                      <strong>{t.bankName}</strong>
                      <div style={{ fontSize: '10.5px', color: '#687b6d' }}>{bankAccountService.maskAccountNumber(t.accountNumber, false)}</div>
                    </td>
                    <td>
                      <span className="account-type-badge">{t.type}</span>
                    </td>
                    <td>
                      {Number(t.credit) > 0 ? (
                        <span className="money-in">+{bankAccountService.formatCurrency(t.credit)}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {Number(t.debit) > 0 ? (
                        <span className="money-out">-{bankAccountService.formatCurrency(t.debit)}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <strong className="running-balance-cell">{bankAccountService.formatCurrency(t.runningBalance)}</strong>
                    </td>
                    <td>
                      <span className={`status-badge ${t.status.toLowerCase()}`}>{t.status}</span>
                    </td>
                  </tr>
                ))}

                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={9}>
                      <div className="users-empty">
                        <span>⌕</span>
                        <strong>No transactions found</strong>
                        <p>No financial movements match the active criteria.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VIEW C: INTERNAL TRANSFERS */}
      {view === 'transfers' && (
        <section className="users-panel">
          <div className="bank-toolbar" style={{ justifyContent: 'space-between' }}>
            <div style={{ fontSize: '12px', color: '#3a5040' }}>
              <strong>Internal Account Transfers</strong> — Moves funds between accounts without altering the overall cash position of the agricultural business.
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input
                type="text"
                className="bank-search-input"
                placeholder="Search transfers..."
                value={transfersSearch}
                onChange={(e) => setTransfersSearch(e.target.value)}
                aria-label="Search transfers"
              />
              <button className="bank-btn-primary" type="button" onClick={handleOpenTransfer} disabled={accounts.length < 2}>
                <PlusIcon size={15} /> New Internal Transfer
              </button>
            </div>
          </div>

          <div className="users-table-wrap">
            <table className="users-table">
              <thead>
                <tr>
                  <th>TRANSFER REF</th>
                  <th>DATE</th>
                  <th>SOURCE ACCOUNT (DEBITED)</th>
                  <th>DESTINATION ACCOUNT (CREDITED)</th>
                  <th>AMOUNT TRANSFERRED</th>
                  <th>DESCRIPTION</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {transferTransactions.map((t) => {
                  // Find paired incoming credit transaction
                  const paired = transactions.find(
                    (p) => (p.type === 'Internal Transfer In' || p.type === 'Transfer In') && p.referenceNo === t.referenceNo
                  );
                  return (
                    <tr key={t.id}>
                      <td className="user-id">
                        <strong>{t.referenceNo}</strong>
                      </td>
                      <td>{bankAccountService.formatDate(t.date)}</td>
                      <td>
                        <strong>{t.bankName}</strong>
                        <div style={{ fontSize: '11px', color: '#687b6d' }}>{bankAccountService.maskAccountNumber(t.accountNumber, false)}</div>
                      </td>
                      <td>
                        <strong>{paired ? paired.bankName : 'Destination Account'}</strong>
                        <div style={{ fontSize: '11px', color: '#687b6d' }}>{paired ? bankAccountService.maskAccountNumber(paired.accountNumber, false) : '—'}</div>
                      </td>
                      <td>
                        <strong className="running-balance-cell">{bankAccountService.formatCurrency(t.debit)}</strong>
                      </td>
                      <td>{t.description}</td>
                      <td>
                        <span className="status-badge active">Completed</span>
                      </td>
                    </tr>
                  );
                })}

                {transferTransactions.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <div className="users-empty">
                        <span>⌕</span>
                        <strong>No internal transfers recorded</strong>
                        <p>Transfer funds between accounts to record capital reallocations or petty cash top-ups.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VIEW D: BANK RECONCILIATION */}
      {view === 'reconciliation' && (
        <section className="users-panel" style={{ padding: '20px' }}>
          <div style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: '16px', fontWeight: 700, color: '#1f3022', margin: '0 0 6px' }}>
              Bank Statement Reconciliation
            </h2>
            <p style={{ fontSize: '12px', color: '#657768', margin: 0 }}>
              Compare system records against the official bank statement to verify that all deposits, withdrawals, and bank charges match.
            </p>
          </div>

          <div className="form-grid-3" style={{ marginBottom: 20 }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#4a5d4e', marginBottom: 4 }}>
                SELECT BANK ACCOUNT
              </label>
              <select
                className="bank-filter-select"
                style={{ width: '100%' }}
                value={reconAccountNo}
                onChange={(e) => {
                  setReconAccountNo(e.target.value);
                  setReconOpeningBalInput('');
                  setReconClosingBal('0');
                }}
              >
                {accounts.filter((a) => a.accountKind !== 'Cash').map((a) => (
                  <option key={`${a.accountKind || 'Bank'}-${a.id}-${a.accountNumber}`} value={a.accountNumber}>
                    {a.bankName} - {a.accountName} ({bankAccountService.maskAccountNumber(a.accountNumber, false)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#4a5d4e', marginBottom: 4 }}>
                STATEMENT CUT-OFF DATE
              </label>
              <input
                type="date"
                className="bank-filter-select"
                style={{ width: '100%' }}
                value={reconStatementDate}
                onChange={(e) => setReconStatementDate(e.target.value)}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#4a5d4e', marginBottom: 4 }}>
                STATEMENT CLOSING BALANCE (₹)
              </label>
              <input
                type="number"
                step="any"
                className="bank-filter-select"
                style={{ width: '100%' }}
                placeholder="Enter bank statement balance"
                value={reconClosingBal}
                onChange={(e) => setReconClosingBal(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-3" style={{ marginBottom: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#4a5d4e', marginBottom: 4 }}>
                STATEMENT OPENING BALANCE (₹)
              </label>
              <input
                type="number"
                step="any"
                className="bank-filter-select"
                style={{ width: '100%' }}
                placeholder={String(reconSelectedAccount?.openingBalance ?? 0)}
                value={reconOpeningBalInput}
                onChange={(e) => setReconOpeningBalInput(e.target.value)}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#4a5d4e', marginBottom: 4 }}>
                RECONCILIATION NOTES
              </label>
              <input
                type="text"
                className="bank-filter-select"
                style={{ width: '100%' }}
                placeholder="Optional statement notes or remarks..."
                value={reconNotes}
                onChange={(e) => setReconNotes(e.target.value)}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#4a5d4e', marginBottom: 4 }}>
                SEARCH TRANSACTIONS
              </label>
              <input
                type="text"
                className="bank-search-input"
                style={{ width: '100%' }}
                placeholder="Search recon transactions..."
                value={reconSearch}
                onChange={(e) => setReconSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Reconciliation Balance Comparison Bar */}
          <div className="recon-summary-bar">
            <div className="recon-box">
              <small>SYSTEM BOOK BALANCE</small>
              <strong>{bankAccountService.formatCurrency(reconSystemBalance)}</strong>
            </div>

            <div className="recon-box">
              <small>STATEMENT CLOSING BALANCE</small>
              <strong>{bankAccountService.formatCurrency(reconStatementNum)}</strong>
            </div>

            <div className="recon-box">
              <small>DIFFERENCE AMOUNT</small>
              <strong className={isReconBalanced ? 'recon-diff-balanced' : 'recon-diff-warning'}>
                {bankAccountService.formatCurrency(reconDifference)}
              </strong>
            </div>

            <div className="recon-box">
              <small>MATCHED TRANSACTIONS</small>
              <strong>
                {reconMatchedCount} of {reconTransactions.length}
              </strong>
            </div>
          </div>

          {/* Transactions to Reconcile */}
          <div className="users-table-wrap" style={{ marginTop: 14 }}>
            <table className="users-table">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>RECON</th>
                  <th>DATE</th>
                  <th>REF NO</th>
                  <th>DESCRIPTION</th>
                  <th>MONEY IN</th>
                  <th>MONEY OUT</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {filteredReconTransactions.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={Boolean(t.reconciled)}
                        onChange={() => handleToggleReconcile(t.id, t.reconciled)}
                        style={{ cursor: 'pointer', transform: 'scale(1.15)' }}
                      />
                    </td>
                    <td>{bankAccountService.formatDate(t.date)}</td>
                    <td className="user-id">
                      <strong>{t.referenceNo}</strong>
                    </td>
                    <td>{t.description}</td>
                    <td>
                      {Number(t.credit) > 0 ? (
                        <span className="money-in">+{bankAccountService.formatCurrency(t.credit)}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {Number(t.debit) > 0 ? (
                        <span className="money-out">-{bankAccountService.formatCurrency(t.debit)}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span className={`status-badge ${t.reconciled ? 'reconciled' : 'inactive'}`}>
                        {t.reconciled ? 'Reconciled' : 'Unmatched'}
                      </span>
                    </td>
                  </tr>
                ))}
                {reconTransactions.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <div className="users-empty">
                        <span>✓</span>
                        <strong>No transactions found for this account</strong>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button className="bank-btn-primary" type="button" onClick={handleSaveReconStatement}>
              <CheckCircleIcon size={16} /> Finalize Reconciliation Session
            </button>
          </div>

          <div style={{ marginTop: 24 }}>
            <h3 style={{ marginBottom: 12, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
              Saved Reconciliation History ({reconciliations.length})
            </h3>
            <div className="users-table-wrap">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>Statement Date</th>
                    <th>Account</th>
                    <th>Account No</th>
                    <th>Statement Closing</th>
                    <th>System Balance</th>
                    <th>Difference</th>
                    <th>Matched / Unmatched</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {reconciliations.map((rec) => (
                    <tr key={rec.id}>
                      <td>{bankAccountService.formatDate(rec.statementDate)}</td>
                      <td><strong>{rec.accountName || rec.bankName}</strong></td>
                      <td>{bankAccountService.maskAccountNumber(rec.accountNumber, true)}</td>
                      <td className="amount-cell">{bankAccountService.formatCurrency(rec.statementClosingBalance)}</td>
                      <td className="amount-cell">{bankAccountService.formatCurrency(rec.systemBalance)}</td>
                      <td className="amount-cell" style={{ color: Math.abs(Number(rec.differenceAmount) || 0) < 0.01 ? '#15803d' : '#b45309' }}>
                        {bankAccountService.formatCurrency(rec.differenceAmount)}
                      </td>
                      <td>{rec.matchedCount} / {rec.unmatchedCount}</td>
                      <td>
                        <span className={`status-badge ${rec.status === 'Balanced' || rec.status === 'Reconciled' ? 'reconciled' : 'inactive'}`}>
                          {rec.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {reconciliations.length === 0 && (
                    <tr>
                      <td colSpan={8}>
                        <div className="users-empty">
                          <span>✓</span>
                          <strong>No saved reconciliation sessions yet</strong>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* VIEW E: REPORTS & ANALYTICS */}
      {view === 'reports' && (
        <section className="users-panel bank-reports-panel">
          <div className="bank-reports-header">
            <div className="bank-reports-heading">
              <h2>Bank &amp; Cash Accounts Financial Reports</h2>
              <p>
                Comprehensive financial reporting and audit exports for farm bank accounts and liquidity.
              </p>
            </div>
            <button className="bank-btn-primary" type="button" onClick={handleExportCSV}>
              <DownloadIcon size={15} /> Download CSV Report
            </button>
          </div>

          <div className="bank-reports-filters">
            <div className="bank-report-field">
              <label htmlFor="bank-report-type">Select Report Type</label>
              <select id="bank-report-type" className="bank-filter-select" value={reportType} onChange={(e) => setReportType(e.target.value)}>
                <option value="summary">1. Bank Account Summary</option>
                <option value="balance">2. Account-wise Balance Report</option>
                <option value="history">3. Complete Transaction History</option>
                <option value="deposits">4. Monthly Deposits Report</option>
                <option value="withdrawals">5. Monthly Withdrawals Report</option>
                <option value="moneyin">6. Incoming Transactions (Money In)</option>
                <option value="moneyout">7. Outgoing Transactions (Money Out)</option>
                <option value="transfers">8. Account Transfer History</option>
                <option value="reconciliation">9. Bank Reconciliation Report</option>
                <option value="statement">10. Account Statement</option>
              </select>
            </div>

            <div className="bank-report-field">
              <label htmlFor="bank-report-account">Target Account</label>
              <select id="bank-report-account" className="bank-filter-select" value={reportAccountNo} onChange={(e) => setReportAccountNo(e.target.value)}>
                <option value="All">All Bank Accounts</option>
                {accounts.map((a) => (
                  <option key={`${a.accountKind || 'Bank'}-${a.id}-${a.accountNumber}`} value={a.accountNumber}>
                    {a.bankName} - {a.accountName}
                  </option>
                ))}
              </select>
            </div>

            <div className="bank-report-field">
              <label htmlFor="bank-report-search">Search Report</label>
              <input
                id="bank-report-search"
                type="text"
                className="bank-search-input"
                placeholder="Search report rows..."
                value={reportsSearch}
                onChange={(e) => setReportsSearch(e.target.value)}
              />
            </div>
          </div>

          {(reportType === 'deposits' || reportType === 'withdrawals') && monthlyGroupedReport.length > 0 && (
            <div className="users-table-wrap" style={{ marginBottom: 16 }}>
              <table className="users-table">
                <thead>
                  <tr>
                    <th>MONTH (YYYY-MM)</th>
                    <th>TRANSACTIONS COUNT</th>
                    <th>{reportType === 'deposits' ? 'TOTAL DEPOSITS' : 'TOTAL WITHDRAWALS'}</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyGroupedReport.map((m) => (
                    <tr key={m.month}>
                      <td><strong>{m.month}</strong></td>
                      <td>{m.count}</td>
                      <td><strong>{bankAccountService.formatCurrency(m.total)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Render Active Report Preview */}
          <div className="users-table-wrap">
            <table className="users-table bank-reports-table">
              <thead>
                {reportType === 'summary' || reportType === 'balance' ? (
                  <tr>
                    <th>Account Name</th>
                    <th>Bank</th>
                    <th>Account Number</th>
                    <th>Type</th>
                    <th className="bank-col-amount">Opening Balance</th>
                    <th className="bank-col-amount">Total Credits</th>
                    <th className="bank-col-amount">Total Debit</th>
                    <th className="bank-col-amount">Current Balance</th>
                    <th>Status</th>
                  </tr>
                ) : (
                  <tr>
                    <th>Date</th>
                    <th>Ref No</th>
                    <th>Description</th>
                    <th>Bank Account</th>
                    <th>Type</th>
                    <th className="bank-col-amount">Money In</th>
                    <th className="bank-col-amount">Money Out</th>
                    <th className="bank-col-amount">Balance</th>
                    <th>Status</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {reportType === 'summary' || reportType === 'balance'
                  ? reportAccounts.map((a) => (
                      <tr key={a.id || a.accountNumber}>
                        <td>
                          <strong className="bank-account-name-cell" title={a.accountName}>{a.accountName}</strong>
                        </td>
                        <td>{a.bankName}</td>
                        <td>{bankAccountService.maskAccountNumber(a.accountNumber, false)}</td>
                        <td>{a.accountType}</td>
                        <td className="bank-col-amount">{bankAccountService.formatCurrency(a.openingBalance)}</td>
                        <td className="bank-col-amount">
                          <span className="money-in">+{bankAccountService.formatCurrency(a.totalCredits)}</span>
                        </td>
                        <td className="bank-col-amount">
                          <span className="money-out">-{bankAccountService.formatCurrency(a.totalDebits)}</span>
                        </td>
                        <td className="bank-col-amount">
                          <strong className="running-balance-cell">{bankAccountService.formatCurrency(a.currentBalance)}</strong>
                        </td>
                        <td>
                          <span className={`status-badge ${a.status.toLowerCase()}`}>{a.status}</span>
                        </td>
                      </tr>
                    ))
                  : reportTransactions.map((t) => (
                      <tr key={t.id}>
                        <td>{bankAccountService.formatDate(t.date)}</td>
                        <td className="user-id">
                          <strong>{t.referenceNo}</strong>
                        </td>
                        <td>
                          <span className="bank-account-name-cell" title={t.description}>{t.description}</span>
                        </td>
                        <td>{t.bankName}</td>
                        <td>{t.type}</td>
                        <td className="bank-col-amount">{Number(t.credit) > 0 ? `+${bankAccountService.formatCurrency(t.credit)}` : '—'}</td>
                        <td className="bank-col-amount">{Number(t.debit) > 0 ? `-${bankAccountService.formatCurrency(t.debit)}` : '—'}</td>
                        <td className="bank-col-amount">
                          <strong>{bankAccountService.formatCurrency(t.runningBalance)}</strong>
                        </td>
                        <td>
                          <span className={`status-badge ${t.status.toLowerCase()}`}>{t.status}</span>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. MODALS & DIALOGS */}

      {/* Modal A: Add / Edit Bank Account */}
      {accountModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setAccountModal(null)}>
          <form className="user-modal bank-modal-wide" onSubmit={handleSaveAccount}>
            <header className="modal-header">
              <div>
                <span>FINANCE / BANK ACCOUNTS</span>
                <h2>{accountModal.isEdit ? 'Edit Bank Account' : 'Add New Bank Account'}</h2>
                <p>Register bank accounts, cash vaults, and credit facilities for your agricultural operations.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setAccountModal(null)}>
                ×
              </button>
            </header>

            <div className="modal-body">
              {/* Section A: Basic Account Information */}
              <div className="form-section-title">A. Basic Account Information</div>
              <div className="form-grid-2">
                <div>
                  <label>
                    Account Name *
                    <input
                      name="accountName"
                      required
                      defaultValue={accountModal.data.accountName}
                      placeholder="e.g. AGRIMAN Operational Account"
                    />
                  </label>
                </div>

                <div>
                  <label>
                    Bank Name *
                    <select name="bankName" defaultValue={accountModal.data.bankName}>
                      {COMMON_BANKS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Account Type *
                    <select name="accountType" defaultValue={accountModal.data.accountType}>
                      {ACCOUNT_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Account Holder / Farmer Association *
                    <select name="farmerId" defaultValue={accountModal.data.farmerId}>
                      {farmers.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.farmerName} ({f.farmerCode || `ID #${f.id}`})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Account Number *
                    <input
                      name="accountNumber"
                      required
                      defaultValue={accountModal.data.accountNumber}
                      placeholder="e.g. 50100428912456"
                    />
                  </label>
                </div>

                <div>
                  <label>
                    Confirm Account Number *
                    <input
                      name="confirmAccountNumber"
                      required
                      defaultValue={accountModal.data.confirmAccountNumber}
                      placeholder="Re-enter account number"
                    />
                  </label>
                </div>
              </div>

              {/* Section B: Bank Details */}
              <div className="form-section-title">B. Bank Details</div>
              <div className="form-grid-2">
                <div>
                  <label>
                    IFSC Code *
                    <input
                      name="ifsc"
                      defaultValue={accountModal.data.ifsc}
                      placeholder="e.g. HDFC0001042"
                      style={{ textTransform: 'uppercase' }}
                    />
                  </label>
                </div>

                <div>
                  <label>
                    Branch Name
                    <input
                      name="branch"
                      defaultValue={accountModal.data.branch}
                      placeholder="e.g. Vijayawada Rural Branch"
                    />
                  </label>
                </div>

                <div className="full-width-field">
                  <label>
                    Branch Address
                    <input
                      name="branchAddress"
                      defaultValue={accountModal.data.branchAddress}
                      placeholder="e.g. Benz Circle, Vijayawada, Andhra Pradesh"
                    />
                  </label>
                </div>
              </div>

              {/* Section C: Financial Information */}
              <div className="form-section-title">C. Financial Information</div>
              <div className="form-grid-3">
                <div>
                  <label>
                    Opening Balance (₹) *
                    <input
                      name="openingBalance"
                      type="number"
                      step="any"
                      required
                      defaultValue={accountModal.data.openingBalance}
                      placeholder="0.00"
                    />
                  </label>
                  <div className="form-notice">Starting funds at opening date</div>
                </div>

                <div>
                  <label>
                    Opening Balance Date *
                    <input
                      name="openingBalanceDate"
                      type="date"
                      required
                      defaultValue={accountModal.data.openingBalanceDate}
                    />
                  </label>
                </div>

                <div>
                  <label>
                    Minimum Balance (₹)
                    <input
                      name="minimumBalance"
                      type="number"
                      step="any"
                      defaultValue={accountModal.data.minimumBalance}
                      placeholder="0.00"
                    />
                  </label>
                </div>
              </div>

              {/* Section D: Account Status & Remarks */}
              <div className="form-section-title">D. Account Status & Remarks</div>
              <div className="form-grid-2">
                <div>
                  <label>
                    Account Status
                    <select name="status" defaultValue={accountModal.data.status}>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </label>
                </div>

                <div className="full-width-field">
                  <label>
                    Remarks / Operational Notes
                    <input
                      name="remarks"
                      defaultValue={accountModal.data.remarks}
                      placeholder="e.g. Primary settlement account for crop sales"
                    />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>All account data is protected and masked across standard views.</span>
              <div>
                <button type="button" onClick={() => setAccountModal(null)}>
                  Cancel
                </button>
                <button className="save-button" type="submit" disabled={saving}>
                  {accountModal.isEdit ? 'Update Account' : 'Save Account'}
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {/* Modal B: Direct Deposit */}
      {depositModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setDepositModal(null)}>
          <form className="user-modal" onSubmit={handleSaveDeposit}>
            <header className="modal-header">
              <div>
                <span>FINANCE / DIRECT DEPOSIT</span>
                <h2>Record Direct Deposit</h2>
                <p>Deposit funds directly into a bank account or farm cash vault.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setDepositModal(null)}>
                ×
              </button>
            </header>

            <div className="modal-body">
              <div className="form-grid-2">
                <div>
                  <label>
                    Deposit Into Account *
                    <select name="accountId" defaultValue={depositModal.data.accountId}>
                      {accounts.filter((a) => a.status === 'Active').map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.bankName} - {a.accountName}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Deposit Date *
                    <input name="depositDate" type="date" required defaultValue={depositModal.data.depositDate} />
                  </label>
                </div>

                <div>
                  <label>
                    Deposit Amount (₹) *
                    <input name="amount" type="number" step="any" required placeholder="Enter amount" />
                  </label>
                </div>

                <div>
                  <label>
                    Deposit Mode *
                    <select name="mode" defaultValue={depositModal.data.mode}>
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Deposit Category *
                    <select name="category" defaultValue={depositModal.data.category}>
                      {DEPOSIT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Reference / Challan No
                    <input name="referenceNo" placeholder="e.g. CHN-998811 or UTR" />
                  </label>
                </div>

                <div className="full-width-field">
                  <label>
                    Description / Purpose *
                    <input name="description" required defaultValue={depositModal.data.description} />
                  </label>
                </div>

                <div className="full-width-field">
                  <label>
                    Remarks
                    <input name="remarks" placeholder="Optional notes" />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>Deposits are recorded as confirmed credits in the account ledger.</span>
              <div>
                <button type="button" onClick={() => setDepositModal(null)}>
                  Cancel
                </button>
                <button className="save-button" type="submit" disabled={saving}>
                  Record Deposit
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {/* Modal C: Direct Withdrawal */}
      {withdrawalModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setWithdrawalModal(null)}>
          <form className="user-modal" onSubmit={handleSaveWithdrawal}>
            <header className="modal-header">
              <div>
                <span>FINANCE / DIRECT WITHDRAWAL</span>
                <h2>Record Direct Withdrawal</h2>
                <p>Withdraw cash or funds from a bank account.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setWithdrawalModal(null)}>
                ×
              </button>
            </header>

            <div className="modal-body">
              <div className="form-grid-2">
                <div>
                  <label>
                    Withdraw From Account *
                    <select name="accountId" defaultValue={withdrawalModal.data.accountId}>
                      {accounts.filter((a) => a.status === 'Active').map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.bankName} - {a.accountName} (Bal: {bankAccountService.formatCurrency(a.currentBalance)})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Withdrawal Date *
                    <input name="withdrawalDate" type="date" required defaultValue={withdrawalModal.data.withdrawalDate} />
                  </label>
                </div>

                <div>
                  <label>
                    Withdrawal Amount (₹) *
                    <input name="amount" type="number" step="any" required placeholder="Enter amount" />
                  </label>
                </div>

                <div>
                  <label>
                    Withdrawal Mode *
                    <select name="mode" defaultValue={withdrawalModal.data.mode}>
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Withdrawal Category *
                    <select name="category" defaultValue={withdrawalModal.data.category}>
                      {WITHDRAWAL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Cheque / Slip / ATM Reference
                    <input name="referenceNo" placeholder="e.g. CHQ-40012 or ATM-Slip" />
                  </label>
                </div>

                <div className="full-width-field">
                  <label>
                    Description / Purpose *
                    <input name="description" required defaultValue={withdrawalModal.data.description} />
                  </label>
                </div>

                <div className="full-width-field">
                  <label>
                    Remarks
                    <input name="remarks" placeholder="Optional notes" />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>Withdrawals decrease the account balance and record an auditable debit.</span>
              <div>
                <button type="button" onClick={() => setWithdrawalModal(null)}>
                  Cancel
                </button>
                <button className="save-button" type="submit" disabled={saving}>
                  Record Withdrawal
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {/* Modal D: Internal Account Transfer */}
      {transferModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setTransferModal(null)}>
          <form className="user-modal" onSubmit={handleSaveTransfer}>
            <header className="modal-header">
              <div>
                <span>FINANCE / INTERNAL TRANSFER</span>
                <h2>Transfer Between Accounts</h2>
                <p>Transfer funds between your bank accounts without impacting overall farm profitability.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setTransferModal(null)}>
                ×
              </button>
            </header>

            <div className="modal-body">
              <div className="form-grid-2">
                <div>
                  <label>
                    Source Account (From) *
                    <select name="fromAccountId" defaultValue={transferModal.data.fromAccountId}>
                      {accounts.filter((a) => a.status === 'Active').map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.bankName} - {a.accountName} (Avail: {bankAccountService.formatCurrency(a.currentBalance)})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Destination Account (To) *
                    <select name="toAccountId" defaultValue={transferModal.data.toAccountId}>
                      {accounts.filter((a) => a.status === 'Active').map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.bankName} - {a.accountName}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <label>
                    Transfer Date *
                    <input name="transferDate" type="date" required defaultValue={transferModal.data.transferDate} />
                  </label>
                </div>

                <div>
                  <label>
                    Transfer Amount (₹) *
                    <input name="amount" type="number" step="any" required placeholder="Enter amount" />
                  </label>
                </div>

                <div>
                  <label>
                    Transfer Reference *
                    <input name="referenceNo" required defaultValue={transferModal.data.referenceNo} />
                  </label>
                </div>

                <div className="full-width-field">
                  <label>
                    Description / Transfer Reason *
                    <input name="description" required defaultValue={transferModal.data.description} />
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>Transfers are cash-neutral and atomic across source and destination ledgers.</span>
              <div>
                <button type="button" onClick={() => setTransferModal(null)}>
                  Cancel
                </button>
                <button className="save-button" type="submit" disabled={saving}>
                  Execute Transfer
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {/* Modal E: Account Details & Statement View */}
      {detailModal && (
        <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setDetailModal(null)}>
          <div className="user-modal bank-modal-wide">
            <header className="modal-header">
              <div>
                <span>ACCOUNT DETAILS & STATEMENT</span>
                <h2>{detailModal.accountName}</h2>
                <p>{detailModal.bankName} — {detailModal.accountType}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setDetailModal(null)}>
                ×
              </button>
            </header>

            <div className="modal-body">
              <div className="account-detail-card">
                <div className="account-detail-header">
                  <div>
                    <h3 style={{ margin: '0 0 4px', fontSize: '17px', color: '#1a2e1d' }}>
                      {detailModal.accountName}
                    </h3>
                    <div style={{ color: '#687b6d', fontSize: '12px' }}>
                      Holder: <strong>{detailModal.accountHolderName}</strong>
                    </div>
                  </div>
                  <span className={`status-badge ${detailModal.status.toLowerCase()}`}>{detailModal.status}</span>
                </div>

                <div className="account-detail-meta">
                  <div className="account-detail-item">
                    <small>Account Number</small>
                    <strong>{detailModal.accountNumber}</strong>
                  </div>

                  <div className="account-detail-item">
                    <small>IFSC Code</small>
                    <strong>{detailModal.ifsc}</strong>
                  </div>

                  <div className="account-detail-item">
                    <small>Branch</small>
                    <strong>{detailModal.branch || 'Main Branch'}</strong>
                  </div>

                  <div className="account-detail-item">
                    <small>Opening Balance</small>
                    <strong>{bankAccountService.formatCurrency(detailModal.openingBalance)}</strong>
                  </div>

                  <div className="account-detail-item">
                    <small>Current Balance</small>
                    <strong style={{ color: '#1e6d30', fontSize: '15px' }}>
                      {bankAccountService.formatCurrency(detailModal.currentBalance)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Account Recent Statement */}
              <div style={{ margin: '14px 0 8px', fontWeight: 700, fontSize: '12px', color: '#273b2a' }}>
                Recent Account Statement Activity
              </div>
              <div className="users-table-wrap">
                <table className="users-table">
                  <thead>
                    <tr>
                      <th>DATE</th>
                      <th>REF NO</th>
                      <th>DESCRIPTION</th>
                      <th>MONEY IN</th>
                      <th>MONEY OUT</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions
                      .filter((t) => t.accountId === detailModal.id || String(t.accountNumber) === String(detailModal.accountNumber))
                      .slice(0, 5)
                      .map((t) => (
                        <tr key={t.id}>
                          <td>{bankAccountService.formatDate(t.date)}</td>
                          <td>{t.referenceNo}</td>
                          <td>{t.description}</td>
                          <td>{Number(t.credit) > 0 ? `+${bankAccountService.formatCurrency(t.credit)}` : '—'}</td>
                          <td>{Number(t.debit) > 0 ? `-${bankAccountService.formatCurrency(t.debit)}` : '—'}</td>
                          <td>
                            <span className={`status-badge ${t.status.toLowerCase()}`}>{t.status}</span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            <footer className="modal-footer">
              <span>Account history is synchronized with the unified finance ledger.</span>
              <div>
                <button type="button" onClick={() => setDetailModal(null)}>
                  Close
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="user-toast" role="status">
          <span>✓</span>
          {toast}
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast('')}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
