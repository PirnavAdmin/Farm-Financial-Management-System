import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  IndianRupee,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { useLocalization } from '../../LocalizationContext.jsx';
import {
  supplierService,
  normalizeSupplier,
  normalizeTransaction,
  normalizePayment
} from '../../services/supplierService.js';
import './suppliers.css';

// Currency formatter for Indian Rupees (₹)
const formatINR = (val) => {
  const num = Number(val) || 0;
  return '₹ ' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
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

export default function Suppliers({ onNavigate }) {
  const { t } = useLocalization();

  // Data states
  const [suppliersList, setSuppliersList] = useState([]);
  const [transactionsList, setTransactionsList] = useState([]);
  const [paymentsList, setPaymentsList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');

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
    } catch (err) {
      console.error('[Suppliers] Error fetching data:', err);
      showToast('Loaded local supplier records.', 'info');
    } finally {
      setLoading(false);
    }
  }, []);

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

  // Pagination slice & Sorting
  const [sortConfig, setSortConfig] = useState({ key: 'code', dir: 'asc' });

  const handleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
    setPage(1);
  };

  const handleCopyText = (label, value, e) => {
    e.stopPropagation();
    if (!value) return;
    navigator.clipboard?.writeText(String(value)).then(() => {
      showToast(`${label} copied: ${value}`);
    }).catch(() => {});
  };

  const sortedSuppliers = useMemo(() => {
    const list = [...filteredSuppliers];
    const dir = sortConfig.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      if (sortConfig.key === 'openingBalance') {
        return ((Number(a.openingBalance) || 0) - (Number(b.openingBalance) || 0)) * dir;
      }
      if (sortConfig.key === 'name') {
        const na = String(a.supplierName || a.supplier || '').toLowerCase();
        const nb = String(b.supplierName || b.supplier || '').toLowerCase();
        return na.localeCompare(nb) * dir;
      }
      const ca = String(a.supplierCode || `SUP-${a.id || 0}`).toLowerCase();
      const cb = String(b.supplierCode || `SUP-${b.id || 0}`).toLowerCase();
      return ca.localeCompare(cb, undefined, { numeric: true }) * dir;
    });
    return list;
  }, [filteredSuppliers, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(sortedSuppliers.length / pageSize));
  const currentSuppliersPage = sortedSuppliers.slice((page - 1) * pageSize, page * pageSize);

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
      await supplierService.deleteSupplier(deleteConfirm.item.id);
      setSuppliersList((prev) => prev.filter((s) => s.id !== deleteConfirm.item.id));
      showToast(`Supplier "${deleteConfirm.item.supplierName}" deleted.`);
    } catch (err) {
      console.error(err);
      showToast('Delete operation failed.', 'error');
    } finally {
      setDeleteConfirm(null);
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

  const summaryCards = useMemo(() => {
    const card = (label, value, hint, icon, variant = '', onClick = null, isActiveFilter = false) => ({
      label, value, hint, icon, variant, onClick, isActiveFilter
    });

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
      card(
        t('TOTAL SUPPLIERS'),
        filteredSuppliers.length,
        `${activeSuppliers.length} ${t('Active vendors')}`,
        <Building2 size={18} strokeWidth={2} aria-hidden="true" />,
        '',
        () => {
          setStatusFilter('All');
          setPage(1);
        },
        statusFilter === 'All'
      ),
      card(
        t('ACTIVE STATUS'),
        activeSuppliers.length,
        `${filteredSuppliers.length - activeSuppliers.length} ${t('Inactive')}`,
        <CheckCircle2 size={18} strokeWidth={2} aria-hidden="true" />,
        'active',
        () => {
          setStatusFilter((prev) => (prev === 'Active' ? 'All' : 'Active'));
          setPage(1);
        },
        statusFilter === 'Active'
      ),
      card(
        t('OUTSTANDING PAYABLES'),
        formatINR(totalPayables),
        t('Opening balance + unpaid invoices'),
        <IndianRupee size={18} strokeWidth={2} aria-hidden="true" />,
        'warning'
      ),
      card(
        t('TOTAL PURCHASES INVOICED'),
        formatINR(totalInvoiced),
        t('For listed suppliers'),
        <FileText size={18} strokeWidth={2} aria-hidden="true" />,
        'info'
      )
    ];
  }, [filteredSuppliers, transactionsList, paymentsList, statusFilter, t]);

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
            {t('Manage agricultural input suppliers, contact details, GSTIN, banking, and opening balances.')}
          </p>
        </div>
        <div className="sup-head-actions">
          <button className="sup-btn-secondary" type="button" onClick={handleExportCSV}>
            <Download size={14} strokeWidth={2} aria-hidden="true" />
            {t('Export CSV')}
          </button>
          <button className="sup-btn-primary" type="button" onClick={handleOpenAdd}>
            <Plus size={15} strokeWidth={2.5} aria-hidden="true" />
            {t('Add Supplier')}
          </button>
        </div>
      </div>

      {/* ── Summary KPI Cards ─────────────────────────────────────────────── */}
      <div className="sup-stats-grid">
        {summaryCards.map((summary) => (
          <div
            className={`sup-stat-card ${summary.onClick ? 'clickable' : ''} ${summary.isActiveFilter ? 'selected' : ''}`.trim()}
            key={summary.label}
            onClick={summary.onClick || undefined}
            role={summary.onClick ? 'button' : undefined}
            tabIndex={summary.onClick ? 0 : undefined}
            onKeyDown={summary.onClick ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                summary.onClick();
              }
            } : undefined}
          >
            <div className={`sup-stat-icon ${summary.variant}`.trim()}>{summary.icon}</div>
            <div className="sup-stat-info">
              <span className="sup-stat-label">{summary.label}</span>
              <strong className="sup-stat-val">{summary.value}</strong>
              <span className="sup-stat-hint">{summary.hint}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ── SUPPLIERS DIRECTORY ───────────────────────────────────────────── */}
      <section className="sup-panel">
          {/* Toolbar */}
          <div className="sup-toolbar sup-directory-toolbar">
            <div className="sup-search-box">
              <Search size={15} strokeWidth={2} aria-hidden="true" />
              <input
                className="sup-search-input"
                placeholder={t('Search by supplier name, code, mobile, GSTIN, city...')}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="sup-search-clear"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  title={t('Clear search')}
                  aria-label={t('Clear search')}
                >
                  <X size={13} strokeWidth={2.2} aria-hidden="true" />
                </button>
              )}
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
                  <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
                  {t('Reset')}
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="sup-table-wrap sup-directory-table-wrap">
            <table className="sup-table sup-directory-table">
              <thead>
                <tr>
                  <th className="sup-sortable-th" onClick={() => handleSort('code')}>
                    {t('CODE')} {sortConfig.key === 'code' ? (sortConfig.dir === 'asc' ? '↑' : '↓') : '↕'}
                  </th>
                  <th className="sup-sortable-th" onClick={() => handleSort('name')}>
                    {t('SUPPLIER NAME & CATEGORY')} {sortConfig.key === 'name' ? (sortConfig.dir === 'asc' ? '↑' : '↓') : '↕'}
                  </th>
                  <th>{t('MOBILE')}</th>
                  <th>{t('ADDRESS & CITY')}</th>
                  <th>{t('GSTIN')}</th>
                  <th>{t('BANK DETAILS')}</th>
                  <th className="sup-sortable-th" onClick={() => handleSort('openingBalance')}>
                    {t('OPENING BAL')} {sortConfig.key === 'openingBalance' ? (sortConfig.dir === 'asc' ? '↑' : '↓') : '↕'}
                  </th>
                  <th>{t('STATUS')}</th>
                  <th>{t('ACTIONS')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" className="sup-empty-state">
                      <div className="sup-empty-icon">⏳</div>
                      <strong>{t('Loading suppliers...')}</strong>
                      <p>{t('Connecting to database...')}</p>
                    </td>
                  </tr>
                ) : currentSuppliersPage.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="sup-empty-state">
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
                    const displayName = s.supplierName || s.supplier || 'Supplier';
                    const isNearBottom = index >= currentSuppliersPage.length - 2 && currentSuppliersPage.length > 2;

                    return (
                      <tr
                        key={s.id}
                        className="sup-row-clickable"
                        onClick={() => setViewingSupplier(s)}
                        title={t('Click to view supplier details')}
                      >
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
                          {s.mobile ? (
                            <button
                              type="button"
                              className="sup-copy-inline"
                              onClick={(e) => handleCopyText('Mobile', s.mobile, e)}
                              title={t('Click to copy mobile number')}
                            >
                              <span>{s.mobile}</span>
                              <Copy size={11} strokeWidth={2} className="sup-copy-icon" aria-hidden="true" />
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <div>{s.address || '—'}</div>
                          <small style={{ color: '#64748b' }}>
                            {[s.city, s.district, s.state].filter(Boolean).join(', ')}
                          </small>
                        </td>
                        <td>
                          {s.gstin ? (
                            <button
                              type="button"
                              className="sup-gstin-badge sup-gstin-copy"
                              onClick={(e) => handleCopyText('GSTIN', s.gstin, e)}
                              title={t('Click to copy GSTIN')}
                            >
                              {s.gstin}
                            </button>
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
                        <td onClick={(e) => e.stopPropagation()}>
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
                        <td onClick={(e) => e.stopPropagation()}>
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
                              <MoreVertical size={15} strokeWidth={2} aria-hidden="true" />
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
                                  <Eye size={14} strokeWidth={2} className="sup-menu-item-icon" aria-hidden="true" /> {t('View')}
                                </button>
                                <button
                                  type="button"
                                  className="sup-action-menu-item"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    handleOpenEdit(s);
                                  }}
                                >
                                  <Pencil size={14} strokeWidth={2} className="sup-menu-item-icon" aria-hidden="true" /> {t('Edit')}
                                </button>
                                <button
                                  type="button"
                                  className="sup-action-menu-item delete"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    setDeleteConfirm({ type: 'supplier', item: s });
                                  }}
                                >
                                  <Trash2 size={14} strokeWidth={2} className="sup-menu-item-icon" aria-hidden="true" /> {t('Delete')}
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
                  const sup = viewingSupplier;
                  setViewingSupplier(null);
                  handleOpenEdit(sup);
                }}
              >
                ✎ {t('Edit Profile')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: CONFIRM DELETE ───────────────────────────────────────── */}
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
                  {`${t('Supplier')} "${deleteConfirm.item.supplierName}" (${deleteConfirm.item.supplierCode})`}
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
