import TableActionMenu from '../../TableActionMenu';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocalization } from '../../LocalizationContext.jsx';
import {
  supplierService,
  normalizeSupplier,
  normalizeTransaction,
  normalizePayment,
  SEED_SUPPLIERS,
  SEED_TRANSACTIONS,
  SEED_PAYMENTS
} from '../../services/supplierService.js';
import './suppliers.css';

// Currency formatter for Indian Rupees (₹)
const formatINR = (val) => {
  const num = Number(val) || 0;
  return '₹ ' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

const formatSupplierDate = (value) => {
  const [year, month, day] = String(value || '').slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return value || '—';
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
  'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
];

const SUPPLIER_TYPES = [
  'Seeds',
  'Fertilizers',
  'Pesticides',
  'Farm Machinery',
  'Irrigation & Equipment',
  'Bio-Inputs & Nutrients',
  'Feed & Fodder',
  'Packaging',
  'General Farm Inputs'
];

const EMPTY_SUPPLIER_FORM = {
  supplierCode: '',
  supplierName: '',
  supplierType: 'Seeds',
  mobile: '',
  email: '',
  address: '',
  city: '',
  district: '',
  state: 'Andhra Pradesh',
  pinCode: '',
  gstin: '',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  branchName: '',
  openingBalance: 0,
  status: 'Active',
  notes: ''
};

const EMPTY_TRANSACTION_FORM = {
  transactionCode: '',
  transactionDate: new Date().toISOString().split('T')[0],
  supplierId: '',
  supplierName: '',
  transactionType: 'Purchase',
  referenceNo: '',
  category: 'Seeds',
  itemsSummary: '',
  amount: '',
  paidAmount: '',
  notes: ''
};

const EMPTY_PAYMENT_FORM = {
  paymentCode: '',
  paymentDate: new Date().toISOString().split('T')[0],
  supplierId: '',
  supplierName: '',
  amountPaid: '',
  paymentMode: 'Bank Transfer',
  referenceNo: '',
  bankAccount: 'SBI Farm Operational A/C - 8812',
  notes: ''
};

export default function Suppliers({ initialTab = 'suppliers', onNavigate }) {
  const { t } = useLocalization();
  const [activeTab, setActiveTab] = useState(initialTab); // 'suppliers' | 'transactions' | 'payments' | 'ledger'

  // Data states
  const [suppliersList, setSuppliersList] = useState([]);
  const [transactionsList, setTransactionsList] = useState([]);
  const [paymentsList, setPaymentsList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [selectedLedgerSupplierId, setSelectedLedgerSupplierId] = useState('');

  // Pagination
  const [page, setPage] = useState(1);
  const pageSize = 7;

  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supplierFormData, setSupplierFormData] = useState(EMPTY_SUPPLIER_FORM);
  const [formErrors, setFormErrors] = useState({});

  const [viewingSupplier, setViewingSupplier] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { type, item }

  // Three-dot action menu state
  const [openActionMenuId, setOpenActionMenuId] = useState(null);

  useEffect(() => {
    if (!openActionMenuId) return;
    const handleClickOutside = () => setOpenActionMenuId(null);
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, [openActionMenuId]);

  // Quick Transaction & Payment Modals
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [txFormData, setTxFormData] = useState(EMPTY_TRANSACTION_FORM);

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentFormData, setPaymentFormData] = useState(EMPTY_PAYMENT_FORM);

  // Toast feedback
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ── Load All Data ──────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [suppliers, transactions, payments] = await Promise.all([
        supplierService.getSuppliers(),
        supplierService.getTransactions(),
        supplierService.getPayments()
      ]);

      const normalizedSuppliers = (suppliers || []).map((s, idx) => normalizeSupplier(s, idx));
      const normalizedTransactions = (transactions || []).map((t, idx) => normalizeTransaction(t, idx)).filter(Boolean);
      const normalizedPayments = (payments || []).map((p, idx) => normalizePayment(p, idx)).filter(Boolean);

      setSuppliersList(normalizedSuppliers);
      setTransactionsList(normalizedTransactions);
      setPaymentsList(normalizedPayments);

      if (!selectedLedgerSupplierId && normalizedSuppliers.length > 0) {
        setSelectedLedgerSupplierId(String(normalizedSuppliers[0].id));
      }
    } catch (err) {
      console.error('[Suppliers] Error fetching data:', err);
      showToast('Loaded local supplier records.', 'info');
    } finally {
      setLoading(false);
    }
  }, [selectedLedgerSupplierId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ── Filtered Suppliers ─────────────────────────────────────────────────────
  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return suppliersList.filter((s) => {
      const sName = String(s.supplierName || '');
      const sCode = String(s.supplierCode || '');
      const sMobile = String(s.mobile || '');
      const sGstin = String(s.gstin || '');
      const sCity = String(s.city || '');
      const sDistrict = String(s.district || '');
      const sType = String(s.supplierType || '');

      const matchesSearch =
        !q ||
        sName.toLowerCase().includes(q) ||
        sCode.toLowerCase().includes(q) ||
        sMobile.includes(q) ||
        sGstin.toLowerCase().includes(q) ||
        sCity.toLowerCase().includes(q) ||
        sDistrict.toLowerCase().includes(q) ||
        sType.toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'All' || s.status === statusFilter;
      const matchesType = typeFilter === 'All' || s.supplierType === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [suppliersList, searchQuery, statusFilter, typeFilter]);

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredSuppliers.length / pageSize));
  const currentSuppliersPage = filteredSuppliers.slice((page - 1) * pageSize, page * pageSize);

  // ── Filtered Transactions ──────────────────────────────────────────────────
  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactionsList.filter((t) => {
      const tSupplier = String(t.supplierName || '');
      const tCode = String(t.transactionCode || '');
      const tRef = String(t.referenceNo || '');
      const tCategory = String(t.category || '');

      const matchesSearch =
        !q ||
        tSupplier.toLowerCase().includes(q) ||
        tCode.toLowerCase().includes(q) ||
        tRef.toLowerCase().includes(q) ||
        tCategory.toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'All' || t.paymentStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [transactionsList, searchQuery, statusFilter]);

  // ── Filtered Payments ──────────────────────────────────────────────────────
  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return paymentsList.filter((p) => {
      const pSupplier = String(p.supplierName || '');
      const pCode = String(p.paymentCode || '');
      const pRef = String(p.referenceNo || '');
      const pMode = String(p.paymentMode || '');

      return (
        !q ||
        pSupplier.toLowerCase().includes(q) ||
        pCode.toLowerCase().includes(q) ||
        pRef.toLowerCase().includes(q) ||
        pMode.toLowerCase().includes(q)
      );
    });
  }, [paymentsList, searchQuery]);

  // ── Form Validation ────────────────────────────────────────────────────────
  const validateSupplierForm = () => {
    const errs = {};
    if (!supplierFormData.supplierName?.trim()) {
      errs.supplierName = 'Supplier Name is required';
    }
    if (!supplierFormData.mobile?.trim()) {
      errs.mobile = 'Mobile Number is required';
    } else if (!/^\d{10}$/.test(supplierFormData.mobile.trim())) {
      errs.mobile = 'Enter a valid 10-digit mobile number';
    }
    if (!supplierFormData.address?.trim()) {
      errs.address = 'Address is required';
    }
    if (supplierFormData.gstin?.trim()) {
      const gstinVal = supplierFormData.gstin.trim();
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i.test(gstinVal)) {
        errs.gstin = 'Invalid GSTIN format (e.g., 37ABCDE1234F1Z5)';
      }
    }
    if (supplierFormData.pinCode?.trim() && !/^\d{6}$/.test(supplierFormData.pinCode.trim())) {
      errs.pinCode = 'PIN code must be 6 digits';
    }
    if (supplierFormData.email?.trim() && !/\S+@\S+\.\S+/.test(supplierFormData.email.trim())) {
      errs.email = 'Invalid email address';
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // ── Open Add Modal ─────────────────────────────────────────────────────────
  const handleOpenAdd = () => {
    const nextCode = supplierService.generateSupplierCode(suppliersList);
    setSupplierFormData({
      ...EMPTY_SUPPLIER_FORM,
      supplierCode: nextCode
    });
    setEditingSupplier(null);
    setFormErrors({});
    setIsFormOpen(true);
  };

  // ── Open Edit Modal ────────────────────────────────────────────────────────
  const handleOpenEdit = (supplier) => {
    setSupplierFormData({
      ...EMPTY_SUPPLIER_FORM,
      ...supplier,
      openingBalance: supplier.openingBalance !== undefined ? supplier.openingBalance : 0
    });
    setEditingSupplier(supplier);
    setFormErrors({});
    setIsFormOpen(true);
  };

  // ── Save Supplier (Create / Update) ────────────────────────────────────────
  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (!validateSupplierForm()) return;

    try {
      if (editingSupplier) {
        const updated = await supplierService.updateSupplier(editingSupplier.id, supplierFormData);
        setSuppliersList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        showToast(`Supplier "${updated.supplierName}" updated successfully.`);
      } else {
        const created = await supplierService.createSupplier(supplierFormData);
        setSuppliersList((prev) => [created, ...prev]);
        showToast(`Supplier "${created.supplierName}" registered successfully.`);
      }
      setIsFormOpen(false);
      setEditingSupplier(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to save supplier. Please verify details.', 'error');
    }
  };

  // ── Toggle Status ──────────────────────────────────────────────────────────
  const handleToggleStatus = async (supplier) => {
    const newStatus = supplier.status === 'Active' ? 'Inactive' : 'Active';
    try {
      const updated = await supplierService.updateSupplier(supplier.id, {
        ...supplier,
        status: newStatus
      });
      setSuppliersList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      showToast(`Supplier status updated to ${newStatus}.`);
    } catch {
      showToast('Could not update status.', 'error');
    }
  };

  // ── Delete Supplier ────────────────────────────────────────────────────────
  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    try {
      if (deleteConfirm.type === 'supplier') {
        await supplierService.deleteSupplier(deleteConfirm.item.id);
        setSuppliersList((prev) => prev.filter((s) => s.id !== deleteConfirm.item.id));
        showToast(`Supplier "${deleteConfirm.item.supplierName}" deleted.`);
      } else if (deleteConfirm.type === 'transaction') {
        await supplierService.deleteTransaction(deleteConfirm.item.id);
        setTransactionsList((prev) => prev.filter((t) => t.id !== deleteConfirm.item.id));
        showToast(`Transaction "${deleteConfirm.item.transactionCode}" deleted.`);
      } else if (deleteConfirm.type === 'payment') {
        await supplierService.deletePayment(deleteConfirm.item.id);
        setPaymentsList((prev) => prev.filter((p) => p.id !== deleteConfirm.item.id));
        showToast(`Payment voucher "${deleteConfirm.item.paymentCode}" deleted.`);
      }
    } catch (err) {
      console.error(err);
      showToast('Delete operation failed.', 'error');
    } finally {
      setDeleteConfirm(null);
    }
  };

  // ── Open Quick Payment Modal for a Supplier ────────────────────────────────
  const handleQuickPay = (supplier) => {
    const nextCode = supplierService.generatePaymentCode(paymentsList);
    setPaymentFormData({
      ...EMPTY_PAYMENT_FORM,
      paymentCode: nextCode,
      supplierId: supplier.id,
      supplierName: supplier.supplierName,
      amountPaid: ''
    });
    setIsPaymentModalOpen(true);
  };

  // ── Save Transaction (Bill) ────────────────────────────────────────────────
  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    if (!txFormData.supplierId || !txFormData.amount) {
      showToast('Please select supplier and specify bill amount.', 'error');
      return;
    }
    const sup = suppliersList.find((s) => String(s.id) === String(txFormData.supplierId));
    try {
      const newTx = await supplierService.createTransaction({
        ...txFormData,
        supplierName: sup ? sup.supplierName : txFormData.supplierName
      });
      setTransactionsList((prev) => [newTx, ...prev]);
      setIsTxModalOpen(false);
      showToast(`Purchase invoice ${newTx.transactionCode} recorded.`);
    } catch {
      showToast('Failed to record transaction.', 'error');
    }
  };

  // ── Save Payment ───────────────────────────────────────────────────────────
  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!paymentFormData.supplierId || !paymentFormData.amountPaid) {
      showToast('Please select supplier and enter payment amount.', 'error');
      return;
    }
    const sup = suppliersList.find((s) => String(s.id) === String(paymentFormData.supplierId));
    try {
      const newPy = await supplierService.createPayment({
        ...paymentFormData,
        supplierName: sup ? sup.supplierName : paymentFormData.supplierName
      });
      setPaymentsList((prev) => [newPy, ...prev]);
      setIsPaymentModalOpen(false);
      showToast(`Payment voucher ${newPy.paymentCode} saved successfully.`);
    } catch {
      showToast('Failed to save payment voucher.', 'error');
    }
  };

  // ── Export to CSV ──────────────────────────────────────────────────────────
  const handleExportCSV = () => {
    const headers = [
      'Supplier Code',
      'Supplier Name',
      'Supplier Type',
      'Mobile',
      'Email',
      'Address',
      'City',
      'District',
      'State',
      'PIN',
      'GSTIN',
      'Bank Name',
      'Account Number',
      'IFSC',
      'Opening Balance',
      'Status'
    ];

    const rows = filteredSuppliers.map((s) => [
      `"${s.supplierCode || ''}"`,
      `"${s.supplierName || ''}"`,
      `"${s.supplierType || ''}"`,
      `"${s.mobile || ''}"`,
      `"${s.email || ''}"`,
      `"${s.address || ''}"`,
      `"${s.city || ''}"`,
      `"${s.district || ''}"`,
      `"${s.state || ''}"`,
      `"${s.pinCode || ''}"`,
      `"${s.gstin || ''}"`,
      `"${s.bankName || ''}"`,
      `"${s.accountNumber || ''}"`,
      `"${s.ifscCode || ''}"`,
      `"${s.openingBalance || 0}"`,
      `"${s.status || 'Active'}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `agriman_suppliers_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Supplier records exported to CSV.');
  };

  // ── Active Supplier Ledger Statement Calculation ──────────────────────────
  const currentStatement = useMemo(() => {
    if (!selectedLedgerSupplierId) return null;
    return supplierService.getSupplierStatement(
      selectedLedgerSupplierId,
      suppliersList,
      transactionsList,
      paymentsList
    );
  }, [selectedLedgerSupplierId, suppliersList, transactionsList, paymentsList]);

  const summaryCards = useMemo(() => {
    const card = (label, value, hint, icon, variant = '') => ({
      label, value, hint, icon, variant
    });

    if (activeTab === 'transactions') {
      const totalInvoiced = filteredTransactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
      const totalPaid = filteredTransactions.reduce((sum, tx) => sum + (Number(tx.paidAmount) || 0), 0);
      const totalDue = filteredTransactions.reduce((sum, tx) => sum + (Number(tx.balanceAmount) || 0), 0);
      return [
        card(t('PURCHASE BILLS'), filteredTransactions.length, t('Matching purchase invoices'), '🧾'),
        card(t('TOTAL INVOICED'), formatINR(totalInvoiced), t('Across displayed bills'), '₹', 'info'),
        card(t('TOTAL PAID'), formatINR(totalPaid), t('Paid against displayed bills'), '✓', 'active'),
        card(t('BALANCE DUE'), formatINR(totalDue), t('Outstanding on displayed bills'), '₹', 'warning')
      ];
    }

    if (activeTab === 'payments') {
      const totalPaid = filteredPayments.reduce((sum, payment) => sum + (Number(payment.amountPaid) || 0), 0);
      const supplierCount = new Set(filteredPayments.map((payment) => String(payment.supplierId))).size;
      const paymentModes = [...new Set(filteredPayments.map((payment) => payment.paymentMode).filter(Boolean))];
      return [
        card(t('PAYMENT VOUCHERS'), filteredPayments.length, t('Matching payment records'), '🧾'),
        card(t('TOTAL PAID'), formatINR(totalPaid), t('Across displayed vouchers'), '₹', 'active'),
        card(t('SUPPLIERS PAID'), supplierCount, t('With matching payment vouchers'), '🏢', 'info'),
        card(t('PAYMENT METHODS'), paymentModes.length, paymentModes.join(', ') || t('No payment methods'), '↔')
      ];
    }

    if (activeTab === 'ledger') {
      return [
        card(t('OPENING BALANCE'), formatINR(currentStatement?.openingBalance), currentStatement?.supplier.supplierName || t('Selected supplier'), '↗'),
        card(t('TOTAL INVOICED'), formatINR(currentStatement?.totalDebit), t('Supplier purchase bills'), '₹', 'info'),
        card(t('TOTAL PAID'), formatINR(currentStatement?.totalCredit), t('Supplier payments'), '✓', 'active'),
        card(t('CURRENT BALANCE'), formatINR(currentStatement?.netDue), t('Outstanding for selected supplier'), '₹', 'warning')
      ];
    }

    const activeSuppliers = filteredSuppliers.filter((supplier) => (
      String(supplier.status).toLowerCase() === 'active'
    ));
    const totalPayables = filteredSuppliers.reduce((sum, supplier) => (
      sum + supplierService.computeSupplierFinancials(supplier, transactionsList, paymentsList).outstandingBalance
    ), 0);
    const totalInvoiced = filteredSuppliers.reduce((sum, supplier) => (
      sum + supplierService.computeSupplierFinancials(supplier, transactionsList, paymentsList).totalPurchases
    ), 0);

    return [
      card(t('TOTAL SUPPLIERS'), filteredSuppliers.length, `${activeSuppliers.length} ${t('Active vendors')}`, '🏢'),
      card(t('ACTIVE STATUS'), activeSuppliers.length, `${filteredSuppliers.length - activeSuppliers.length} ${t('Inactive')}`, '✓', 'active'),
      card(t('OUTSTANDING PAYABLES'), formatINR(totalPayables), t('Net pending settlements'), '₹', 'warning'),
      card(t('TOTAL PURCHASES INVOICED'), formatINR(totalInvoiced), t('For listed suppliers'), '📑', 'info')
    ];
  }, [
    activeTab,
    filteredSuppliers,
    filteredTransactions,
    filteredPayments,
    currentStatement,
    transactionsList,
    paymentsList,
    t
  ]);

  return (
    <div className="sup-page">
      {/* ── Page Header ───────────────────────────────────────────────────── */}
      <div className="sup-page-head">
        <div>
          <div className="sup-eyebrow">
            {t('MASTERS')} <span>/</span> {t('SUPPLIER MANAGEMENT')}
          </div>
          <h1 className="sup-title">{t('Supplier Management')}</h1>
          <p className="sup-subtitle">
            {t('Manage agricultural input suppliers, purchase bills, payment settlements, and ledger accounts.')}
          </p>
        </div>
        <div className="sup-head-actions">
          <button className="sup-btn-secondary" type="button" onClick={handleExportCSV}>
            <span>⬇</span> {t('Export CSV')}
          </button>
          {activeTab === 'suppliers' && (
            <button className="sup-btn-primary" type="button" onClick={handleOpenAdd}>
              <span>＋</span> {t('Add Supplier')}
            </button>
          )}
          {activeTab === 'transactions' && (
            <button
              className="sup-btn-primary"
              type="button"
              onClick={() => {
                const nextCode = supplierService.generateTransactionCode(transactionsList);
                setTxFormData({
                  ...EMPTY_TRANSACTION_FORM,
                  transactionCode: nextCode,
                  supplierId: suppliersList[0]?.id || ''
                });
                setIsTxModalOpen(true);
              }}
            >
              <span>＋</span> {t('Record Purchase Bill')}
            </button>
          )}
          {activeTab === 'payments' && (
            <button
              className="sup-btn-primary"
              type="button"
              onClick={() => {
                const nextCode = supplierService.generatePaymentCode(paymentsList);
                setPaymentFormData({
                  ...EMPTY_PAYMENT_FORM,
                  paymentCode: nextCode,
                  supplierId: suppliersList[0]?.id || ''
                });
                setIsPaymentModalOpen(true);
              }}
            >
              <span>＋</span> {t('Record Payment')}
            </button>
          )}
        </div>
      </div>

      {/* ── Navigation Tabs ───────────────────────────────────────────────── */}
      <div className="sup-tabs-nav" role="tablist">
        <button
          className={`sup-tab-btn ${activeTab === 'suppliers' ? 'active' : ''}`}
          type="button"
          onClick={() => {
            setActiveTab('suppliers');
            setPage(1);
          }}
        >
          <span>{t('Suppliers Directory')}</span>
        </button>

        <button
          className={`sup-tab-btn ${activeTab === 'transactions' ? 'active' : ''}`}
          type="button"
          onClick={() => {
            setActiveTab('transactions');
            setPage(1);
          }}
        >
          <span>{t('Purchase Bills & Invoices')}</span>
        </button>

        <button
          className={`sup-tab-btn ${activeTab === 'payments' ? 'active' : ''}`}
          type="button"
          onClick={() => {
            setActiveTab('payments');
            setPage(1);
          }}
        >
          <span>{t('Payment Vouchers')}</span>
        </button>

        <button
          className={`sup-tab-btn ${activeTab === 'ledger' ? 'active' : ''}`}
          type="button"
          onClick={() => setActiveTab('ledger')}
        >
          <span>{t('Supplier Statements & Ledger')}</span>
        </button>
      </div>

      {/* ── Summary KPI Cards ─────────────────────────────────────────────── */}
      <div className="sup-stats-grid">
        {summaryCards.map((summary) => (
          <div className="sup-stat-card" key={summary.label}>
            <div className={`sup-stat-icon ${summary.variant}`.trim()}>{summary.icon}</div>
            <div className="sup-stat-info">
              <span className="sup-stat-label">{summary.label}</span>
              <strong className="sup-stat-val">{summary.value}</strong>
              <span className="sup-stat-hint">{summary.hint}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ── TAB 1: SUPPLIERS DIRECTORY ────────────────────────────────────── */}
      {activeTab === 'suppliers' && (
        <section className="sup-panel">
          {/* Toolbar */}
          <div className="sup-toolbar sup-directory-toolbar">
            <div className="sup-search-box">
              <span>⌕</span>
              <input
                className="sup-search-input"
                placeholder={t('Search by supplier name, code, mobile, GSTIN, city...')}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="sup-directory-filters">
              <select
                className="sup-select-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="All">{t('All Statuses')}</option>
                <option value="Active">{t('Active')}</option>
                <option value="Inactive">{t('Inactive')}</option>
              </select>

              <select
                className="sup-select-filter"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="All">{t('All Categories')}</option>
                {SUPPLIER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(type)}
                  </option>
                ))}
              </select>

              {(searchQuery || statusFilter !== 'All' || typeFilter !== 'All') && (
                <button
                  className="sup-reset-btn"
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('All');
                    setTypeFilter('All');
                    setPage(1);
                  }}
                >
                  ↻ {t('Reset')}
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="sup-table-wrap sup-directory-table-wrap">
            <table className="sup-table sup-directory-table">
              <thead>
                <tr>
                  <th>{t('CODE')}</th>
                  <th>{t('SUPPLIER NAME & CATEGORY')}</th>
                  <th>{t('MOBILE')}</th>
                  <th>{t('ADDRESS & CITY')}</th>
                  <th>{t('GSTIN')}</th>
                  <th>{t('BANK DETAILS')}</th>
                  <th>{t('OPENING BAL')}</th>
                  <th>{t('OUTSTANDING')}</th>
                  <th>{t('STATUS')}</th>
                  <th>{t('ACTIONS')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="10" className="sup-empty-state">
                      <div className="sup-empty-icon">⏳</div>
                      <strong>{t('Loading suppliers...')}</strong>
                      <p>{t('Connecting to database...')}</p>
                    </td>
                  </tr>
                ) : currentSuppliersPage.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="sup-empty-state">
                      <div className="sup-empty-icon">🔍</div>
                      <strong>{t('No suppliers found')}</strong>
                      <p>{t('Try adjusting your search query or filter criteria.')}</p>
                      <button className="sup-btn-primary" type="button" onClick={handleOpenAdd}>
                        + {t('Add First Supplier')}
                      </button>
                    </td>
                  </tr>
                ) : (
                  currentSuppliersPage.map((s, index) => {
                    const fin = supplierService.computeSupplierFinancials(s, transactionsList, paymentsList);
                    const displayName = s.supplierName || s.supplier || 'Supplier';
                    const isNearBottom = index >= currentSuppliersPage.length - 2 && currentSuppliersPage.length > 2;

                    return (
                      <tr key={s.id}>
                        <td>
                          <span className="sup-code-badge">{s.supplierCode || `SUP-${s.id}`}</span>
                        </td>
                        <td>
                          <div className="sup-name-cell">
                            <div className="sup-name-info">
                              <strong title={displayName}>{displayName}</strong>
                              <span className="sup-type-tag">{s.supplierType || 'General'}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div>{s.mobile || '—'}</div>
                        </td>
                        <td>
                          <div>{s.address || '—'}</div>
                          <small style={{ color: '#64748b' }}>
                            {[s.city, s.district, s.state].filter(Boolean).join(', ')}
                          </small>
                        </td>
                        <td>
                          {s.gstin ? (
                            <span className="sup-gstin-badge">{s.gstin}</span>
                          ) : (
                            <span style={{ color: '#cbd5e1' }}>—</span>
                          )}
                        </td>
                        <td>
                          <div className="sup-bank-cell">
                            <span className="sup-bank-name">{s.bankName || '—'}</span>
                            {s.accountNumber && (
                              <span className="sup-bank-acc">
                                A/C: ••••{String(s.accountNumber).slice(-4)} | {s.ifscCode || ''}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="sup-amount">{formatINR(s.openingBalance)}</span>
                        </td>
                        <td>
                          <span className={`sup-amount ${fin.outstandingBalance > 0 ? 'due' : 'cleared'}`}>
                            {formatINR(fin.outstandingBalance)}
                          </span>
                        </td>
                        <td>
                          <button
                            className={`sup-status-pill ${s.status === 'Active' ? 'active' : 'inactive'}`}
                            type="button"
                            title={t(`Click to toggle to ${s.status === 'Active' ? 'Inactive' : 'Active'}`)}
                            onClick={() => handleToggleStatus(s)}
                          >
                            <span className="sup-status-dot" />
                            {t(s.status || 'Active')}
                          </button>
                        </td>
                        <td>
                          <div className="sup-actions">
                            <button
                              className={`sup-action-btn sup-menu-trigger ${openActionMenuId === s.id ? 'active' : ''}`}
                              type="button"
                              title={t('Actions')}
                              aria-label={t('Actions menu')}
                              aria-expanded={openActionMenuId === s.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenActionMenuId(openActionMenuId === s.id ? null : s.id);
                              }}
                            >
                              ⋮
                            </button>
                            {openActionMenuId === s.id && (
                              <div
                                className={`sup-action-dropdown ${isNearBottom ? 'drop-up' : ''}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  className="sup-action-menu-item"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    setViewingSupplier(s);
                                  }}
                                >
                                  <span className="sup-menu-item-icon">👁</span> {t('View')}
                                </button>
                                <button
                                  type="button"
                                  className="sup-action-menu-item"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    handleOpenEdit(s);
                                  }}
                                >
                                  <span className="sup-menu-item-icon">✎</span> {t('Edit')}
                                </button>
                                <button
                                  type="button"
                                  className="sup-action-menu-item"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    handleQuickPay(s);
                                  }}
                                >
                                  <span className="sup-menu-item-icon">₹</span> {t('Payment')}
                                </button>
                                <button
                                  type="button"
                                  className="sup-action-menu-item delete"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    setDeleteConfirm({ type: 'supplier', item: s });
                                  }}
                                >
                                  <span className="sup-menu-item-icon">⛌</span> {t('Delete')}
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer & Pagination */}
          <div className="sup-table-footer">
            <span>
              {t('Showing')} <strong>{filteredSuppliers.length ? (page - 1) * pageSize + 1 : 0}</strong>–
              <strong>{Math.min(page * pageSize, filteredSuppliers.length)}</strong> {t('of')}{' '}
              <strong>{filteredSuppliers.length}</strong> {t('suppliers')}
            </span>
            <div className="sup-pagination">
              <button
                className="sup-pg-btn"
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                ‹
              </button>
              {Array.from({ length: totalPages }, (_, i) => (
                <button
                  key={i + 1}
                  className={`sup-pg-btn ${page === i + 1 ? 'active' : ''}`}
                  type="button"
                  onClick={() => setPage(i + 1)}
                >
                  {i + 1}
                </button>
              ))}
              <button
                className="sup-pg-btn"
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                ›
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ── TAB 2: PURCHASE BILLS & TRANSACTIONS ─────────────────────────── */}
      {activeTab === 'transactions' && (
        <section className="sup-panel">
          <div className="sup-toolbar sup-transactions-toolbar">
            <div className="sup-search-box">
              <span>⌕</span>
              <input
                className="sup-search-input"
                placeholder={t('Search transactions by code, invoice number, supplier...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="sup-select-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">{t('All Payment Statuses')}</option>
              <option value="Paid">{t('Paid')}</option>
              <option value="Partially Paid">{t('Partially Paid')}</option>
              <option value="Pending">{t('Pending')}</option>
            </select>
          </div>

          <div className="sup-table-wrap sup-transactions-table-wrap">
            <table className="sup-table sup-transactions-table">
              <thead>
                <tr>
                  <th>{t('TX CODE')}</th>
                  <th>{t('DATE')}</th>
                  <th>{t('SUPPLIER NAME')}</th>
                  <th>{t('INVOICE / REF NO')}</th>
                  <th>{t('CATEGORY & ITEMS')}</th>
                  <th>{t('INVOICE AMOUNT')}</th>
                  <th>{t('PAID AMOUNT')}</th>
                  <th>{t('BALANCE DUE')}</th>
                  <th>{t('PAY STATUS')}</th>
                  <th>{t('ACTIONS')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="sup-empty-state">
                      <div className="sup-empty-icon">🧾</div>
                      <strong>{t('No purchase transactions found')}</strong>
                      <p>{t('Click "Record Purchase Bill" to log supplier deliveries.')}</p>
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td>
                        <span className="sup-code-badge">{tx.transactionCode}</span>
                      </td>
                      <td>{formatSupplierDate(tx.transactionDate)}</td>
                      <td>
                        <strong>{tx.supplierName}</strong>
                      </td>
                      <td>
                        <span className="sup-gstin-badge">{tx.referenceNo || '—'}</span>
                      </td>
                      <td>
                        <div>
                          <span className="sup-type-tag">{tx.category}</span>
                        </div>
                        <small style={{ color: '#64748b' }}>{tx.itemsSummary}</small>
                      </td>
                      <td>
                        <span className="sup-amount">{formatINR(tx.amount)}</span>
                      </td>
                      <td>
                        <span className="sup-amount cleared">{formatINR(tx.paidAmount)}</span>
                      </td>
                      <td>
                        <span className={`sup-amount ${tx.balanceAmount > 0 ? 'due' : 'cleared'}`}>
                          {formatINR(tx.balanceAmount)}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`sup-payment-badge ${
                            tx.paymentStatus === 'Paid'
                              ? 'paid'
                              : tx.paymentStatus === 'Partially Paid'
                              ? 'partially-paid'
                              : 'pending'
                          }`}
                        >
                          {t(tx.paymentStatus)}
                        </span>
                      </td>
                      <td>
                        <div className="sup-actions">
                          <TableActionMenu
                            items={[
                              {
                                label: t('Delete Transaction'),
                                icon: 'delete',
                                danger: true,
                                onClick: () => setDeleteConfirm({ type: 'transaction', item: tx })
                              }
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
        </section>
      )}

      {/* ── TAB 3: PAYMENT VOUCHERS ───────────────────────────────────────── */}
      {activeTab === 'payments' && (
        <section className="sup-panel">
          <div className="sup-toolbar sup-payments-toolbar">
            <div className="sup-search-box">
              <span>⌕</span>
              <input
                className="sup-search-input"
                placeholder={t('Search payments by voucher code, supplier name, UTR...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="sup-table-wrap sup-payments-table-wrap">
            <table className="sup-table sup-payments-table">
              <thead>
                <tr>
                  <th>{t('VOUCHER NO')}</th>
                  <th>{t('PAYMENT DATE')}</th>
                  <th>{t('SUPPLIER NAME')}</th>
                  <th>{t('AMOUNT PAID')}</th>
                  <th>{t('PAYMENT MODE')}</th>
                  <th>{t('REFERENCE / UTR NO')}</th>
                  <th>{t('FROM BANK ACCOUNT')}</th>
                  <th>{t('REMARKS')}</th>
                  <th>{t('ACTIONS')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="sup-empty-state">
                      <div className="sup-empty-icon">💳</div>
                      <strong>{t('No payment vouchers found')}</strong>
                      <p>{t('Click "Record Payment" to issue a supplier payment settlement.')}</p>
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((py) => (
                    <tr key={py.id}>
                      <td>
                        <span className="sup-code-badge">{py.paymentCode}</span>
                      </td>
                      <td>{formatSupplierDate(py.paymentDate)}</td>
                      <td>
                        <strong>{py.supplierName}</strong>
                      </td>
                      <td>
                        <strong style={{ color: '#15803d', fontSize: '13px' }}>
                          {formatINR(py.amountPaid)}
                        </strong>
                      </td>
                      <td>
                        <span className="sup-type-tag">{py.paymentMode}</span>
                      </td>
                      <td>
                        <span className="sup-gstin-badge">{py.referenceNo || '—'}</span>
                      </td>
                      <td>
                        <small style={{ color: '#475569' }}>{py.bankAccount}</small>
                      </td>
                      <td>
                        <small style={{ color: '#64748b' }}>{py.notes || '—'}</small>
                      </td>
                      <td>
                        <div className="sup-actions">
                          <TableActionMenu
                            align="right"
                            items={[{
                              label: t('Delete Payment Voucher'),
                              icon: 'delete',
                              danger: true,
                              onClick: () => setDeleteConfirm({ type: 'payment', item: py })
                            }]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ── TAB 4: SUPPLIER STATEMENTS & LEDGER ───────────────────────────── */}
      {activeTab === 'ledger' && (
        <section className="sup-panel" style={{ padding: '20px' }}>
          <div className="sup-statement-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <label className="sup-label" style={{ margin: 0 }}>
                {t('Select Supplier')}:
              </label>
              <select
                className="sup-select"
                style={{ width: '280px' }}
                value={selectedLedgerSupplierId}
                onChange={(e) => setSelectedLedgerSupplierId(e.target.value)}
              >
                {suppliersList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.supplierCode} - {s.supplierName} ({s.supplierType})
                  </option>
                ))}
              </select>
            </div>

            {currentStatement && (
              <div className="sup-ledger-summary-strip">
                <div className="sup-ledger-summary-item">
                  <small>{t('Opening Balance')}</small>
                  <strong>{formatINR(currentStatement.openingBalance)}</strong>
                </div>
                <div className="sup-ledger-summary-item">
                  <small>{t('Total Invoiced')}</small>
                  <strong style={{ color: '#2563eb' }}>{formatINR(currentStatement.totalDebit)}</strong>
                </div>
                <div className="sup-ledger-summary-item">
                  <small>{t('Total Paid')}</small>
                  <strong style={{ color: '#16a34a' }}>{formatINR(currentStatement.totalCredit)}</strong>
                </div>
                <div className="sup-ledger-summary-item">
                  <small>{t('Current Outstanding Due')}</small>
                  <strong style={{ color: currentStatement.netDue > 0 ? '#b45309' : '#16a34a' }}>
                    {formatINR(currentStatement.netDue)}
                  </strong>
                </div>
              </div>
            )}
          </div>

          {currentStatement ? (
            <div className="sup-table-wrap sup-ledger-table-wrap">
              <table className="sup-table sup-ledger-table">
                <thead>
                  <tr>
                    <th>{t('DATE')}</th>
                    <th>{t('ENTRY TYPE')}</th>
                    <th>{t('VOUCHER / INVOICE REF')}</th>
                    <th>{t('DESCRIPTION')}</th>
                    <th style={{ textAlign: 'right' }}>{t('DEBIT (INVOICE ₹)')}</th>
                    <th style={{ textAlign: 'right' }}>{t('CREDIT (PAYMENT ₹)')}</th>
                    <th style={{ textAlign: 'right' }}>{t('RUNNING BALANCE')}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ background: '#f8faf9' }}>
                    <td>—</td>
                    <td>
                      <strong>{t('Opening Balance')}</strong>
                    </td>
                    <td>—</td>
                    <td>{t('Carried forward opening balance')}</td>
                    <td style={{ textAlign: 'right' }}>{formatINR(currentStatement.openingBalance)}</td>
                    <td style={{ textAlign: 'right' }}>—</td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold' }}>
                      {formatINR(currentStatement.openingBalance)}
                    </td>
                  </tr>

                  {currentStatement.entries.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="sup-empty-state">
                        <p>{t('No transactions or payments recorded yet for this supplier.')}</p>
                      </td>
                    </tr>
                  ) : (
                    currentStatement.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td>{entry.date}</td>
                        <td>
                          <span
                            className={`sup-type-tag ${entry.debit > 0 ? '' : 'sup-payment-badge paid'}`}
                          >
                            {entry.type}
                          </span>
                        </td>
                        <td>
                          <span className="sup-gstin-badge">{entry.ref}</span>
                        </td>
                        <td>{entry.description}</td>
                        <td style={{ textAlign: 'right', color: entry.debit ? '#1e293b' : '#94a3b8' }}>
                          {entry.debit ? formatINR(entry.debit) : '—'}
                        </td>
                        <td style={{ textAlign: 'right', color: entry.credit ? '#16a34a' : '#94a3b8' }}>
                          {entry.credit ? formatINR(entry.credit) : '—'}
                        </td>
                        <td
                          style={{
                            textAlign: 'right',
                            fontWeight: 600,
                            color: entry.balance > 0 ? '#b45309' : '#16a34a'
                          }}
                        >
                          {formatINR(entry.balance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="sup-empty-state">
              <strong>{t('Select a supplier to display account statement.')}</strong>
            </div>
          )}
        </section>
      )}

      {/* ── MODAL 1: ADD / EDIT SUPPLIER ──────────────────────────────────── */}
      {isFormOpen && (
        <div
          className="sup-modal-backdrop sup-register-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setIsFormOpen(false)}
        >
          <div className="sup-modal wide sup-register-modal">
            <div className="sup-modal-header">
              <div>
                <h3>{editingSupplier ? t('Edit Supplier Details') : t('Register New Supplier')}</h3>
                <p>{t('Provide supplier profile, contact, tax identification, and banking details.')}</p>
              </div>
              <button
                className="sup-modal-close"
                type="button"
                aria-label={t('Close')}
                onClick={() => setIsFormOpen(false)}
              >
                ×
              </button>
            </div>

            <form className="sup-supplier-form" onSubmit={handleSaveSupplier}>
              <div className="sup-modal-body sup-supplier-form-body">
                {/* 1. Basic Details */}
                <div>
                  <h4 className="sup-section-title">1. {t('Basic Supplier Information')}</h4>
                  <div className="sup-form-grid">
                    <div className="sup-field">
                      <label className="sup-label">
                        {t('Supplier Code')} <em>*</em>
                      </label>
                      <input
                        className="sup-input"
                        value={supplierFormData.supplierCode}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, supplierCode: e.target.value })
                        }
                        placeholder="e.g. SUP-001"
                        required
                      />
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">
                        {t('Supplier Category / Type')} <em>*</em>
                      </label>
                      <select
                        className="sup-select"
                        value={supplierFormData.supplierType}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, supplierType: e.target.value })
                        }
                        required
                      >
                        {SUPPLIER_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {t(type)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sup-field full">
                      <label className="sup-label">
                        {t('Supplier / Firm Name')} <em>*</em>
                      </label>
                      <input
                        className="sup-input"
                        value={supplierFormData.supplierName}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, supplierName: e.target.value })
                        }
                        placeholder={t('Enter full legal business or company name')}
                        required
                      />
                      {formErrors.supplierName && (
                        <span className="sup-field-error">{formErrors.supplierName}</span>
                      )}
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">
                        {t('Contact Mobile Number')} <em>*</em>
                      </label>
                      <input
                        className="sup-input"
                        type="tel"
                        maxLength="10"
                        value={supplierFormData.mobile}
                        onChange={(e) =>
                          setSupplierFormData({
                            ...supplierFormData,
                            mobile: e.target.value.replace(/\D/g, '')
                          })
                        }
                        placeholder={t('10-digit mobile (e.g. 9849123410)')}
                        required
                      />
                      {formErrors.mobile && (
                        <span className="sup-field-error">{formErrors.mobile}</span>
                      )}
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('Email Address')}</label>
                      <input
                        className="sup-input"
                        type="email"
                        value={supplierFormData.email}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, email: e.target.value })
                        }
                        placeholder="contact@supplier.com"
                      />
                      {formErrors.email && (
                        <span className="sup-field-error">{formErrors.email}</span>
                      )}
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('Status')}</label>
                      <select
                        className="sup-select"
                        value={supplierFormData.status}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, status: e.target.value })
                        }
                      >
                        <option value="Active">{t('Active')}</option>
                        <option value="Inactive">{t('Inactive')}</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. Address Details */}
                <div>
                  <h4 className="sup-section-title">2. {t('Address & Location')}</h4>
                  <div className="sup-form-grid">
                    <div className="sup-field full">
                      <label className="sup-label">
                        {t('Street Address / Landmark')} <em>*</em>
                      </label>
                      <input
                        className="sup-input"
                        value={supplierFormData.address}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, address: e.target.value })
                        }
                        placeholder={t('Plot / Street / Godown address')}
                        required
                      />
                      {formErrors.address && (
                        <span className="sup-field-error">{formErrors.address}</span>
                      )}
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('City / Town / Mandal')}</label>
                      <input
                        className="sup-input"
                        value={supplierFormData.city}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, city: e.target.value })
                        }
                        placeholder="e.g. Vijayawada"
                      />
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('District')}</label>
                      <input
                        className="sup-input"
                        value={supplierFormData.district}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, district: e.target.value })
                        }
                        placeholder="e.g. Krishna"
                      />
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('State')}</label>
                      <select
                        className="sup-select"
                        value={supplierFormData.state}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, state: e.target.value })
                        }
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('PIN Code')}</label>
                      <input
                        className="sup-input"
                        maxLength="6"
                        value={supplierFormData.pinCode}
                        onChange={(e) =>
                          setSupplierFormData({
                            ...supplierFormData,
                            pinCode: e.target.value.replace(/\D/g, '')
                          })
                        }
                        placeholder={t('6-digit PIN')}
                      />
                      {formErrors.pinCode && (
                        <span className="sup-field-error">{formErrors.pinCode}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3. GSTIN & Tax Details */}
                <div>
                  <h4 className="sup-section-title">3. {t('GSTIN & Tax Identification')}</h4>
                  <div className="sup-form-grid">
                    <div className="sup-field full">
                      <label className="sup-label">{t('GSTIN (15 characters)')}</label>
                      <input
                        className="sup-input"
                        maxLength="15"
                        style={{ textTransform: 'uppercase', fontFamily: 'monospace' }}
                        value={supplierFormData.gstin}
                        onChange={(e) =>
                          setSupplierFormData({
                            ...supplierFormData,
                            gstin: e.target.value.toUpperCase()
                          })
                        }
                        placeholder="e.g. 37AABCN1234F1Z8"
                      />
                      {formErrors.gstin && (
                        <span className="sup-field-error">{formErrors.gstin}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4. Bank Details */}
                <div>
                  <h4 className="sup-section-title">4. {t('Bank & Settlement Details')}</h4>
                  <div className="sup-form-grid">
                    <div className="sup-field">
                      <label className="sup-label">{t('Bank Name')}</label>
                      <input
                        className="sup-input"
                        value={supplierFormData.bankName}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, bankName: e.target.value })
                        }
                        placeholder="e.g. State Bank of India, HDFC"
                      />
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('Account Number')}</label>
                      <input
                        className="sup-input"
                        style={{ fontFamily: 'monospace' }}
                        value={supplierFormData.accountNumber}
                        onChange={(e) =>
                          setSupplierFormData({
                            ...supplierFormData,
                            accountNumber: e.target.value.replace(/\D/g, '')
                          })
                        }
                        placeholder={t('Enter bank account number')}
                      />
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('IFSC Code')}</label>
                      <input
                        className="sup-input"
                        maxLength="11"
                        style={{ textTransform: 'uppercase', fontFamily: 'monospace' }}
                        value={supplierFormData.ifscCode}
                        onChange={(e) =>
                          setSupplierFormData({
                            ...supplierFormData,
                            ifscCode: e.target.value.toUpperCase()
                          })
                        }
                        placeholder="e.g. SBIN0001234"
                      />
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('Branch Name')}</label>
                      <input
                        className="sup-input"
                        value={supplierFormData.branchName}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, branchName: e.target.value })
                        }
                        placeholder="e.g. Autonagar Branch"
                      />
                    </div>
                  </div>
                </div>

                {/* 5. Opening Balance & Notes */}
                <div>
                  <h4 className="sup-section-title">5. {t('Opening Balance & Accounting')}</h4>
                  <div className="sup-form-grid">
                    <div className="sup-field">
                      <label className="sup-label">{t('Opening Balance (INR ₹)')}</label>
                      <input
                        className="sup-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={supplierFormData.openingBalance}
                        onChange={(e) =>
                          setSupplierFormData({
                            ...supplierFormData,
                            openingBalance: e.target.value
                          })
                        }
                        placeholder="0.00"
                      />
                      <small style={{ color: '#94a3b8', fontSize: '10px' }}>
                        {t('Initial debit/payable balance as of starting date')}
                      </small>
                    </div>

                    <div className="sup-field">
                      <label className="sup-label">{t('Remarks / Notes')}</label>
                      <input
                        className="sup-input"
                        value={supplierFormData.notes}
                        onChange={(e) =>
                          setSupplierFormData({ ...supplierFormData, notes: e.target.value })
                        }
                        placeholder={t('Optional remarks or specialty products')}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="sup-modal-footer">
                <button
                  className="sup-btn-secondary"
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                >
                  {t('Cancel')}
                </button>
                <button className="sup-btn-primary" type="submit">
                  {editingSupplier ? t('Update Supplier') : t('Save Supplier')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: VIEW SUPPLIER PROFILE ────────────────────────────────── */}
      {viewingSupplier && (
        <div
          className="sup-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setViewingSupplier(null)}
        >
          <div className="sup-modal wide">
            <div className="sup-modal-header">
              <div>
                <h3>{t('Supplier Profile & Financial Summary')}</h3>
                <p>{t('Complete directory record, bank account, and invoice history.')}</p>
              </div>
              <button
                className="sup-modal-close"
                type="button"
                onClick={() => setViewingSupplier(null)}
              >
                ×
              </button>
            </div>

            <div className="sup-modal-body">
              {/* Header Card */}
              <div className="sup-view-header-card">
                <div className="sup-view-avatar">
                  {((viewingSupplier.supplierName || viewingSupplier.supplier || 'S') + '').charAt(0).toUpperCase()}
                </div>
                <div className="sup-view-title" style={{ flex: 1 }}>
                  <h2>{viewingSupplier.supplierName || viewingSupplier.supplier || t('Supplier Profile')}</h2>
                  <div className="sup-view-tags">
                    <span className="sup-code-badge">{viewingSupplier.supplierCode || `SUP-${viewingSupplier.id}`}</span>
                    <span className="sup-type-tag">{viewingSupplier.supplierType || t('General')}</span>
                    <span
                      className={`sup-status-pill ${
                        viewingSupplier.status === 'Active' ? 'active' : 'inactive'
                      }`}
                    >
                      <span className="sup-status-dot" />
                      {t(viewingSupplier.status || 'Active')}
                    </span>
                  </div>
                </div>
                <button
                  className="sup-btn-primary"
                  type="button"
                  onClick={() => {
                    const sup = viewingSupplier;
                    setViewingSupplier(null);
                    handleOpenEdit(sup);
                  }}
                >
                  ✎ {t('Edit Profile')}
                </button>
              </div>

              {/* Financial Metrics */}
              {(() => {
                const fin = supplierService.computeSupplierFinancials(
                  viewingSupplier,
                  transactionsList,
                  paymentsList
                );
                return (
                  <div className="sup-view-metrics-grid">
                    <div className="sup-view-metric-box">
                      <small>{t('Opening Balance')}</small>
                      <strong>{formatINR(fin.openingBalance)}</strong>
                    </div>
                    <div className="sup-view-metric-box">
                      <small>{t('Total Purchases')}</small>
                      <strong style={{ color: '#2563eb' }}>{formatINR(fin.totalPurchases)}</strong>
                    </div>
                    <div className="sup-view-metric-box">
                      <small>{t('Total Paid')}</small>
                      <strong style={{ color: '#16a34a' }}>{formatINR(fin.totalPayments)}</strong>
                    </div>
                    <div className="sup-view-metric-box">
                      <small>{t('Outstanding Payable')}</small>
                      <strong style={{ color: fin.outstandingBalance > 0 ? '#b45309' : '#16a34a' }}>
                        {formatINR(fin.outstandingBalance)}
                      </strong>
                    </div>
                  </div>
                );
              })()}

              {/* Detailed Cards */}
              <div className="sup-detail-grid">
                {/* Contact & Address */}
                <div className="sup-detail-card">
                  <h4>📞 {t('Contact & Location')}</h4>
                  <div className="sup-detail-list">
                    <div className="sup-detail-row">
                      <span>{t('Mobile')}:</span>
                      <strong>{viewingSupplier.mobile || '—'}</strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('Email')}:</span>
                      <strong>{viewingSupplier.email || '—'}</strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('Address')}:</span>
                      <strong>{viewingSupplier.address || '—'}</strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('City / Mandal')}:</span>
                      <strong>{viewingSupplier.city || '—'}</strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('District & State')}:</span>
                      <strong>
                        {[viewingSupplier.district, viewingSupplier.state].filter(Boolean).join(', ') || '—'}
                      </strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('PIN Code')}:</span>
                      <strong>{viewingSupplier.pinCode || '—'}</strong>
                    </div>
                  </div>
                </div>

                {/* Tax & Banking */}
                <div className="sup-detail-card">
                  <h4>🏦 {t('Tax & Banking Details')}</h4>
                  <div className="sup-detail-list">
                    <div className="sup-detail-row">
                      <span>{t('GSTIN')}:</span>
                      <strong style={{ fontFamily: 'monospace' }}>
                        {viewingSupplier.gstin || t('Not Registered')}
                      </strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('Bank Name')}:</span>
                      <strong>{viewingSupplier.bankName || '—'}</strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('Account Number')}:</span>
                      <strong style={{ fontFamily: 'monospace' }}>
                        {viewingSupplier.accountNumber || '—'}
                      </strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('IFSC Code')}:</span>
                      <strong style={{ fontFamily: 'monospace' }}>
                        {viewingSupplier.ifscCode || '—'}
                      </strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('Branch')}:</span>
                      <strong>{viewingSupplier.branchName || '—'}</strong>
                    </div>
                    <div className="sup-detail-row">
                      <span>{t('Notes')}:</span>
                      <strong style={{ fontWeight: 400 }}>{viewingSupplier.notes || '—'}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Bills for this supplier */}
              <div>
                <h4 className="sup-section-title">{t('Recent Purchase Bills')}</h4>
                <div className="sup-table-wrap">
                  <table className="sup-table">
                    <thead>
                      <tr>
                        <th>{t('CODE')}</th>
                        <th>{t('DATE')}</th>
                        <th>{t('REF NO')}</th>
                        <th>{t('ITEMS')}</th>
                        <th>{t('BILL AMOUNT')}</th>
                        <th>{t('STATUS')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactionsList
                        .filter((t) => String(t.supplierId) === String(viewingSupplier.id))
                        .map((tx) => (
                          <tr key={tx.id}>
                            <td>
                              <span className="sup-code-badge">{tx.transactionCode}</span>
                            </td>
                            <td>{tx.transactionDate}</td>
                            <td>{tx.referenceNo}</td>
                            <td>{tx.itemsSummary}</td>
                            <td>{formatINR(tx.amount)}</td>
                            <td>
                              <span
                                className={`sup-payment-badge ${
                                  tx.paymentStatus === 'Paid' ? 'paid' : 'pending'
                                }`}
                              >
                                {tx.paymentStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      {transactionsList.filter(
                        (t) => String(t.supplierId) === String(viewingSupplier.id)
                      ).length === 0 && (
                        <tr>
                          <td colSpan="6" style={{ textAlign: 'center', color: '#94a3b8' }}>
                            {t('No purchase transactions on record.')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="sup-modal-footer">
              <button
                className="sup-btn-secondary"
                type="button"
                onClick={() => setViewingSupplier(null)}
              >
                {t('Close')}
              </button>
              <button
                className="sup-btn-primary"
                type="button"
                onClick={() => {
                  const s = viewingSupplier;
                  setViewingSupplier(null);
                  handleQuickPay(s);
                }}
              >
                ₹ {t('Record Payment')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: RECORD PURCHASE BILL ─────────────────────────────────── */}
      {isTxModalOpen && (
        <div
          className="sup-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setIsTxModalOpen(false)}
        >
          <div className="sup-modal">
            <div className="sup-modal-header">
              <div>
                <h3>{t('Record Supplier Purchase Bill')}</h3>
                <p>{t('Log inward agricultural inputs, seeds, fertilizers, or machinery invoice.')}</p>
              </div>
              <button
                className="sup-modal-close"
                type="button"
                onClick={() => setIsTxModalOpen(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveTransaction}>
              <div className="sup-modal-body">
                <div className="sup-form-grid">
                  <div className="sup-field">
                    <label className="sup-label">{t('Transaction Code')}</label>
                    <input
                      className="sup-input"
                      value={txFormData.transactionCode}
                      onChange={(e) =>
                        setTxFormData({ ...txFormData, transactionCode: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">{t('Invoice Date')}</label>
                    <input
                      className="sup-input"
                      type="date"
                      value={txFormData.transactionDate}
                      onChange={(e) =>
                        setTxFormData({ ...txFormData, transactionDate: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="sup-field full">
                    <label className="sup-label">
                      {t('Supplier')} <em>*</em>
                    </label>
                    <select
                      className="sup-select"
                      value={txFormData.supplierId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        const match = suppliersList.find((s) => String(s.id) === sid);
                        setTxFormData({
                          ...txFormData,
                          supplierId: sid,
                          supplierName: match?.supplierName || '',
                          category: match?.supplierType || 'General'
                        });
                      }}
                      required
                    >
                      <option value="">{t('Select Supplier')}</option>
                      {suppliersList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.supplierCode} - {s.supplierName} ({s.supplierType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">{t('Invoice / Bill Reference No')}</label>
                    <input
                      className="sup-input"
                      value={txFormData.referenceNo}
                      onChange={(e) =>
                        setTxFormData({ ...txFormData, referenceNo: e.target.value })
                      }
                      placeholder="e.g. INV-2026-901"
                      required
                    />
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">{t('Category')}</label>
                    <select
                      className="sup-select"
                      value={txFormData.category}
                      onChange={(e) =>
                        setTxFormData({ ...txFormData, category: e.target.value })
                      }
                    >
                      {SUPPLIER_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {t(type)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sup-field full">
                    <label className="sup-label">{t('Items Summary / Description')}</label>
                    <input
                      className="sup-input"
                      value={txFormData.itemsSummary}
                      onChange={(e) =>
                        setTxFormData({ ...txFormData, itemsSummary: e.target.value })
                      }
                      placeholder={t('e.g. 50 Bags Urea (45kg) + 10 Bags DAP')}
                      required
                    />
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">
                      {t('Invoice Total Amount (₹)')} <em>*</em>
                    </label>
                    <input
                      className="sup-input"
                      type="number"
                      step="0.01"
                      min="0"
                      value={txFormData.amount}
                      onChange={(e) =>
                        setTxFormData({ ...txFormData, amount: e.target.value })
                      }
                      placeholder="0.00"
                      required
                    />
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">{t('Amount Paid Now (₹)')}</label>
                    <input
                      className="sup-input"
                      type="number"
                      step="0.01"
                      min="0"
                      value={txFormData.paidAmount}
                      onChange={(e) =>
                        setTxFormData({ ...txFormData, paidAmount: e.target.value })
                      }
                      placeholder="0.00"
                    />
                  </div>

                  <div className="sup-field full">
                    <label className="sup-label">{t('Remarks')}</label>
                    <input
                      className="sup-input"
                      value={txFormData.notes}
                      onChange={(e) =>
                        setTxFormData({ ...txFormData, notes: e.target.value })
                      }
                      placeholder={t('Delivery verification or batch notes')}
                    />
                  </div>
                </div>
              </div>

              <div className="sup-modal-footer">
                <button
                  className="sup-btn-secondary"
                  type="button"
                  onClick={() => setIsTxModalOpen(false)}
                >
                  {t('Cancel')}
                </button>
                <button className="sup-btn-primary" type="submit">
                  {t('Record Invoice Bill')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 4: RECORD PAYMENT VOUCHER ───────────────────────────────── */}
      {isPaymentModalOpen && (
        <div
          className="sup-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setIsPaymentModalOpen(false)}
        >
          <div className="sup-modal">
            <div className="sup-modal-header">
              <div>
                <h3>{t('Record Supplier Payment Voucher')}</h3>
                <p>{t('Issue settlement to supplier via Bank Transfer, UPI, Cheque, or Cash.')}</p>
              </div>
              <button
                className="sup-modal-close"
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSavePayment}>
              <div className="sup-modal-body">
                <div className="sup-form-grid">
                  <div className="sup-field">
                    <label className="sup-label">{t('Voucher Code')}</label>
                    <input
                      className="sup-input"
                      value={paymentFormData.paymentCode}
                      onChange={(e) =>
                        setPaymentFormData({ ...paymentFormData, paymentCode: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">{t('Payment Date')}</label>
                    <input
                      className="sup-input"
                      type="date"
                      value={paymentFormData.paymentDate}
                      onChange={(e) =>
                        setPaymentFormData({ ...paymentFormData, paymentDate: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="sup-field full">
                    <label className="sup-label">
                      {t('Pay To Supplier')} <em>*</em>
                    </label>
                    <select
                      className="sup-select"
                      value={paymentFormData.supplierId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        const match = suppliersList.find((s) => String(s.id) === sid);
                        setPaymentFormData({
                          ...paymentFormData,
                          supplierId: sid,
                          supplierName: match?.supplierName || ''
                        });
                      }}
                      required
                    >
                      <option value="">{t('Select Supplier')}</option>
                      {suppliersList.map((s) => {
                        const fin = supplierService.computeSupplierFinancials(
                          s,
                          transactionsList,
                          paymentsList
                        );
                        return (
                          <option key={s.id} value={s.id}>
                            {s.supplierCode} - {s.supplierName} ({t('Due')}: {formatINR(fin.outstandingBalance)})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">
                      {t('Amount Paid (INR ₹)')} <em>*</em>
                    </label>
                    <input
                      className="sup-input"
                      type="number"
                      step="0.01"
                      min="1"
                      value={paymentFormData.amountPaid}
                      onChange={(e) =>
                        setPaymentFormData({ ...paymentFormData, amountPaid: e.target.value })
                      }
                      placeholder="0.00"
                      required
                    />
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">{t('Payment Mode')}</label>
                    <select
                      className="sup-select"
                      value={paymentFormData.paymentMode}
                      onChange={(e) =>
                        setPaymentFormData({ ...paymentFormData, paymentMode: e.target.value })
                      }
                    >
                      <option value="Bank Transfer">{t('Bank Transfer (NEFT/RTGS/IMPS)')}</option>
                      <option value="UPI">{t('UPI (Google Pay / PhonePe)')}</option>
                      <option value="Cheque">{t('Cheque')}</option>
                      <option value="Cash">{t('Cash')}</option>
                    </select>
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">{t('Reference No / UTR / Cheque No')}</label>
                    <input
                      className="sup-input"
                      value={paymentFormData.referenceNo}
                      onChange={(e) =>
                        setPaymentFormData({ ...paymentFormData, referenceNo: e.target.value })
                      }
                      placeholder="e.g. UTR-SBI-99238472"
                      required
                    />
                  </div>

                  <div className="sup-field">
                    <label className="sup-label">{t('Source Bank Account')}</label>
                    <input
                      className="sup-input"
                      value={paymentFormData.bankAccount}
                      onChange={(e) =>
                        setPaymentFormData({ ...paymentFormData, bankAccount: e.target.value })
                      }
                      placeholder="e.g. SBI Farm Operational A/C - 8812"
                    />
                  </div>

                  <div className="sup-field full">
                    <label className="sup-label">{t('Payment Notes')}</label>
                    <input
                      className="sup-input"
                      value={paymentFormData.notes}
                      onChange={(e) =>
                        setPaymentFormData({ ...paymentFormData, notes: e.target.value })
                      }
                      placeholder={t('e.g. Full settlement for invoice #...')}
                    />
                  </div>
                </div>
              </div>

              <div className="sup-modal-footer">
                <button
                  className="sup-btn-secondary"
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                >
                  {t('Cancel')}
                </button>
                <button className="sup-btn-primary" type="submit">
                  {t('Save Payment Voucher')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 5: CONFIRM DELETE ───────────────────────────────────────── */}
      {deleteConfirm && (
        <div
          className="sup-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setDeleteConfirm(null)}
        >
          <div className="sup-modal compact">
            <div className="sup-modal-header">
              <div>
                <h3 style={{ color: '#dc2626' }}>{t('Confirm Delete')}</h3>
                <p>{t('This action cannot be undone.')}</p>
              </div>
              <button
                className="sup-modal-close"
                type="button"
                onClick={() => setDeleteConfirm(null)}
              >
                ×
              </button>
            </div>

            <div className="sup-modal-body">
              <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5, color: '#334155' }}>
                {t('Are you sure you want to permanently delete')}{' '}
                <strong>
                  {deleteConfirm.type === 'supplier'
                    ? `${t('Supplier')} "${deleteConfirm.item.supplierName}" (${deleteConfirm.item.supplierCode})`
                    : deleteConfirm.type === 'transaction'
                    ? `${t('Purchase Transaction')} "${deleteConfirm.item.transactionCode}"`
                    : `${t('Payment Voucher')} "${deleteConfirm.item.paymentCode}"`}
                </strong>
                ?
              </p>
            </div>

            <div className="sup-modal-footer">
              <button
                className="sup-btn-secondary"
                type="button"
                onClick={() => setDeleteConfirm(null)}
              >
                {t('Cancel')}
              </button>
              <button
                className="sup-btn-primary"
                style={{ background: '#dc2626' }}
                type="button"
                onClick={handleConfirmDelete}
              >
                {t('Yes, Delete Permanently')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Toast Notification ────────────────────────────────────────────── */}
      {toast && (
        <div className={`sup-toast ${toast.type === 'error' ? 'error' : ''}`} role="alert">
          <span>{toast.type === 'error' ? '⚠️' : '✓'}</span>
          <span>{toast.message}</span>
          <button className="sup-toast-close" type="button" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
