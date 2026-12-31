import TableActionMenu from '../../TableActionMenu';
import { useEffect, useMemo, useState, useRef } from 'react';
import { useLocalization } from '../../LocalizationContext.jsx';
import salesService, { formatCurrency, formatDate } from '../../services/salesService';
import ComboInput from '../ComboInput';
import TodaysPriceModal from './TodaysPriceModal';
import './sales.css';

export default function Sales({ onNavigate }) {
  const { t } = useLocalization();
  const [sales, setSales] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [farms, setFarms] = useState([]);
  const [crops, setCrops] = useState([]);

  const buyerOptions = useMemo(() => {
    const map = new Map();
    buyers.forEach((b) => {
      if (b?.buyerName) {
        map.set(b.buyerName, {
          value: b.buyerName,
          label: b.buyerCode ? `${b.buyerName} (${b.buyerCode})` : b.buyerName
        });
      }
    });
    sales.forEach((s) => {
      if (s?.buyer && !map.has(s.buyer)) {
        map.set(s.buyer, { value: s.buyer, label: s.buyer });
      }
    });
    return Array.from(map.values());
  }, [buyers, sales]);

  const farmOptions = useMemo(() => {
    const set = new Set(farms.filter(Boolean));
    sales.forEach((s) => {
      if (s?.farm) set.add(s.farm);
    });
    return Array.from(set);
  }, [farms, sales]);

  const cropOptions = useMemo(() => {
    const set = new Set(crops.filter(Boolean));
    sales.forEach((s) => {
      if (s?.crop) set.add(s.crop);
    });
    return Array.from(set);
  }, [crops, sales]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [lookupErrors, setLookupErrors] = useState({ farms: '', crops: '' });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => setToast(message ? { message, type } : null);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);

  // Filters state
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [buyerFilter, setBuyerFilter] = useState('All');
  const [farmFilter, setFarmFilter] = useState('All');
  const [cropFilter, setCropFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Unified "Filters" dropdown state
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [showTodaysPrice, setShowTodaysPrice] = useState(false);
  const filterDropdownRef = useRef(null);

  // Close filter dropdown on outside click
  useEffect(() => {
    if (!isFilterOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target)) {
        setIsFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isFilterOpen]);

  // Active filters count (excluding search query)
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (fromDate) count++;
    if (toDate) count++;
    if (buyerFilter !== 'All') count++;
    if (farmFilter !== 'All') count++;
    if (cropFilter !== 'All') count++;
    if (statusFilter !== 'All') count++;
    return count;
  }, [fromDate, toDate, buyerFilter, farmFilter, cropFilter, statusFilter]);

  // Pagination state
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Modals state
  const [saleModal, setSaleModal] = useState(null); // null | { isEdit: boolean, data: object }
  const [viewDetails, setViewDetails] = useState(null); // null | sale object
  const [deleteConfirm, setDeleteConfirm] = useState(null); // null | sale object

  // Form state
  const initialForm = {
    salesNo: '',
    salesDate: '',
    buyer: '',
    farm: '',
    crop: '',
    quantity: '',
    unit: '',
    rate: '',
    grossAmount: 0,
    commission: '',
    transport: '',
    netAmount: 0,
    paymentStatus: ''
  };
  const [formData, setFormData] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});

  // Toast auto-hide
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Load all data (with explicit lookup error tracking for Farms & Crops)
  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [salesList, buyersList, paymentsList, farmsRes, cropsRes] = await Promise.all([
        salesService.getSales(),
        salesService.getBuyers(),
        salesService.getPayments(),
        salesService.getFarms().then(
          (data) => ({ ok: true, data }),
          (err) => ({ ok: false, error: err?.friendlyMessage || err?.message || 'Failed to load farms.' })
        ),
        salesService.getCrops().then(
          (data) => ({ ok: true, data }),
          (err) => ({ ok: false, error: err?.friendlyMessage || err?.message || 'Failed to load crops.' })
        )
      ]);
      setSales(salesList);
      setBuyers(buyersList);
      setPayments(paymentsList);
      setFarms(farmsRes.ok ? farmsRes.data : []);
      setCrops(cropsRes.ok ? cropsRes.data : []);
      setLookupErrors({
        farms: farmsRes.ok ? '' : farmsRes.error,
        crops: cropsRes.ok ? '' : cropsRes.error
      });
    } catch (err) {
      console.error('[Sales] Error loading data:', err);
      const msg = err.friendlyMessage || err.message || 'Failed to load sales data.';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const retryLookups = async () => {
    const [farmsRes, cropsRes] = await Promise.all([
      salesService.getFarms().then(
        (data) => ({ ok: true, data }),
        (err) => ({ ok: false, error: err?.friendlyMessage || err?.message || 'Failed to load farms.' })
      ),
      salesService.getCrops().then(
        (data) => ({ ok: true, data }),
        (err) => ({ ok: false, error: err?.friendlyMessage || err?.message || 'Failed to load crops.' })
      )
    ]);
    if (farmsRes.ok) setFarms(farmsRes.data);
    if (cropsRes.ok) setCrops(cropsRes.data);
    setLookupErrors({
      farms: farmsRes.ok ? '' : farmsRes.error,
      crops: cropsRes.ok ? '' : cropsRes.error
    });
    if (farmsRes.ok && cropsRes.ok) {
      showToast(t('Farms and crops loaded.'), 'success');
    } else {
      showToast(farmsRes.error || cropsRes.error, 'error');
    }
  };

  useEffect(() => {
    loadData();
    const handleSalesUpdated = () => {
      loadData();
    };
    window.addEventListener('agriman:sales-updated', handleSalesUpdated);
    return () => {
      window.removeEventListener('agriman:sales-updated', handleSalesUpdated);
    };
  }, []);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [query, fromDate, toDate, buyerFilter, farmFilter, cropFilter, statusFilter]);

  const toFiniteOrZero = (raw) => {
    if (raw === '' || raw === null || raw === undefined) return 0;
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  };

  // Handle Form Change with dynamic auto-calculation
  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const next = { ...prev, [name]: value };

      const qty = Math.max(0, toFiniteOrZero(name === 'quantity' ? value : next.quantity));
      const rate = Math.max(0, toFiniteOrZero(name === 'rate' ? value : next.rate));
      const comm = Math.max(0, toFiniteOrZero(name === 'commission' ? value : next.commission));
      const transp = Math.max(0, toFiniteOrZero(name === 'transport' ? value : next.transport));

      const gross = Math.round(qty * rate * 100) / 100;
      const net = Math.max(0, Math.round((gross - comm - transp) * 100) / 100);

      next.grossAmount = Number.isFinite(gross) ? gross : 0;
      next.netAmount = Number.isFinite(net) ? net : 0;

      return next;
    });

    if (formErrors[name] || formErrors.submit || formErrors.netAmount) {
      setFormErrors((prev) => ({ ...prev, [name]: '', submit: '', netAmount: '' }));
    }
  };

  // Natural ascending sort by Sales No (SAL-2026-001, SAL-2026-002, ...)
  const compareSalesNo = (a, b) => {
    const cmp = String(a?.salesNo || '').localeCompare(String(b?.salesNo || ''), undefined, {
      numeric: true,
      sensitivity: 'base'
    });
    if (cmp !== 0) return cmp;
    return (Number(a?.id) || 0) - (Number(b?.id) || 0);
  };

  // Always preserve permanent backend-generated Sales No without renumbering on delete/filter
  const getDisplaySalesNo = (sale) => sale?.salesNo || '';

  // Open Add Modal
  const openAddModal = () => {
    const year = String(new Date().getFullYear());
    const existingSeq = sales
      .map((s) => s.salesNo)
      .filter((no) => no && no.startsWith(`SAL-${year}-`))
      .map((no) => parseInt(no.replace(`SAL-${year}-`, ''), 10))
      .filter((n) => !isNaN(n));
    const nextBackendSeq = existingSeq.length > 0 ? Math.max(...existingSeq) + 1 : 1;
    const backendSalesNo = `SAL-${year}-${String(nextBackendSeq).padStart(3, '0')}`;

    setFormData({
      ...initialForm,
      salesNo: backendSalesNo,
      salesDate: '',
      buyer: '',
      farm: '',
      crop: '',
      quantity: '',
      unit: '',
      rate: '',
      grossAmount: 0,
      commission: '',
      transport: '',
      netAmount: 0,
      paymentStatus: ''
    });
    setFormErrors({});
    setSaleModal({ isEdit: false, backendSalesNo });
  };

  // Open Edit Modal
  const openEditModal = (sale) => {
    setFormData({
      id: sale.id,
      salesNo: sale.salesNo || '',
      salesDate: (sale.salesDate || '').slice(0, 10),
      buyer: sale.buyer,
      farm: sale.farm,
      crop: sale.crop,
      quantity: sale.quantity,
      unit: sale.unit || 'Quintals',
      rate: sale.rate,
      grossAmount: sale.grossAmount,
      commission: sale.commission ?? '',
      transport: sale.transport ?? '',
      netAmount: sale.netAmount,
      paymentStatus: sale.paymentStatus || 'Pending'
    });
    setFormErrors({});
    setSaleModal({ isEdit: true, data: sale });
  };

  const parseOptionalNonNegative = (raw) => {
    if (raw === '' || raw === null || raw === undefined) {
      return { valid: true, value: 0 };
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) {
      return { valid: false, value: 0 };
    }
    return { valid: true, value: Math.round(num * 100) / 100 };
  };

  // Validate form
  const validateForm = () => {
    const errors = {};
    if (!formData.buyer?.trim()) errors.buyer = t('Buyer is required.');
    if (!formData.farm?.trim()) errors.farm = t('Farm is required.');
    if (!formData.crop?.trim()) errors.crop = t('Crop is required.');
    if (!formData.unit?.trim()) errors.unit = t('Unit is required.');
    if (!formData.salesDate) errors.salesDate = t('Sales Date is required.');

    const qty = Number(formData.quantity);
    if (formData.quantity === '' || !Number.isFinite(qty) || qty <= 0) {
      errors.quantity = t('Quantity must be greater than 0.');
    }

    const rate = Number(formData.rate);
    if (formData.rate === '' || !Number.isFinite(rate) || rate <= 0) {
      errors.rate = t('Rate must be greater than 0.');
    }

    const commCheck = parseOptionalNonNegative(formData.commission);
    if (!commCheck.valid) errors.commission = t('Commission must be a valid non-negative number.');

    const transpCheck = parseOptionalNonNegative(formData.transport);
    if (!transpCheck.valid) errors.transport = t('Transport must be a valid non-negative number.');

    const gross = Number.isFinite(qty) && Number.isFinite(rate) ? Math.round(qty * rate * 100) / 100 : 0;
    const rawNet = Math.round((gross - commCheck.value - transpCheck.value) * 100) / 100;
    if (rawNet < 0) errors.netAmount = t('Deductions cannot exceed Gross Amount.');

    if (saleModal?.isEdit && saleModal.data) {
      const linkedPaid = payments
        .filter((p) => p.salesNo === saleModal.data.salesNo)
        .reduce((sum, p) => sum + (Number(p.paymentAmount) || 0), 0);
      const alreadyCollected = Math.max(linkedPaid, Number(saleModal.data.paidAmount) || 0);
      if (alreadyCollected > 0 && rawNet < alreadyCollected - 0.01) {
        errors.netAmount = `${t('Net Amount cannot be less than already collected amount')} (${formatCurrency(alreadyCollected)}).`;
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle Save
  const handleSave = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!validateForm()) return;

    savingRef.current = true;
    setSaving(true);
    try {
      const buyerNeedle = String(formData.buyer || '').trim().toLowerCase();
      const matchedBuyer = buyers.find(
        (b) =>
          String(b?.buyerName || '').trim().toLowerCase() === buyerNeedle ||
          String(b?.businessName || '').trim().toLowerCase() === buyerNeedle
      );
      const qty = Math.max(0, Number(formData.quantity) || 0);
      const rate = Math.max(0, Number(formData.rate) || 0);
      const commission = parseOptionalNonNegative(formData.commission).value;
      const transport = parseOptionalNonNegative(formData.transport).value;
      const grossAmt = Math.round(qty * rate * 100) / 100;
      const netAmt = Math.max(0, Math.round((grossAmt - commission - transport) * 100) / 100);

      const payload = {
        ...formData,
        commission,
        transport,
        grossAmount: grossAmt,
        netAmount: netAmt,
        buyerId: matchedBuyer?.id || formData.buyerId || undefined,
        salesNo: saleModal.isEdit ? saleModal.data.salesNo : saleModal.backendSalesNo,
        items:
          qty > 0 && rate > 0 && formData.crop?.trim()
            ? [
                {
                  crop: formData.crop.trim(),
                  quantity: qty,
                  unit: formData.unit || 'Quintals',
                  rate,
                  amount: grossAmt
                }
              ]
            : undefined
      };
      if (saleModal.isEdit) {
        const updated = await salesService.updateSale(formData.id, payload);
        showToast(`Sale #${updated?.salesNo || payload.salesNo} updated successfully.`, 'success');
      } else {
        const created = await salesService.createSale(payload);
        showToast(`Sale #${created?.salesNo || payload.salesNo} created successfully.`, 'success');
      }
      const wasCreate = !saleModal.isEdit;
      setSaleModal(null);
      if (wasCreate) setPage(1);
      await loadData();
    } catch (err) {
      const msg = err.friendlyMessage || err.message || 'Failed to save sales record.';
      setFormErrors((prev) => ({ ...prev, submit: msg }));
      showToast(msg, 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  // Handle Delete
  const handleDelete = async () => {
    if (!deleteConfirm || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      const displayNo = getDisplaySalesNo(deleteConfirm);
      await salesService.deleteSale(deleteConfirm.id);
      showToast(`Sale #${displayNo} deleted.`, 'success');
      setDeleteConfirm(null);
      if (viewDetails?.id === deleteConfirm.id) setViewDetails(null);
      await loadData();
    } catch (err) {
      showToast(err.friendlyMessage || err.message || 'Failed to delete sale.', 'error');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  // Apply selected market price from TodaysPriceModal to Sales form (with unit compatibility check)
  const handleApplyMarketPrice = (priceRow) => {
    if (!priceRow || priceRow.price === null || !Number.isFinite(Number(priceRow.price)) || Number(priceRow.price) <= 0) {
      showToast(t('Selected market price is unavailable.'), 'error');
      return;
    }

    const rawUnit = String(priceRow.unit || 'Quintal').trim().toLowerCase();
    const baseMarketUnit = rawUnit.startsWith('quintal')
      ? 'Quintals'
      : rawUnit === 'kg'
      ? 'kg'
      : rawUnit === 'ton'
      ? 'Ton'
      : null;

    if (!baseMarketUnit) {
      showToast(`${t('Unsupported market price unit')}: ${priceRow.unit}`, 'error');
      return;
    }

    const convertPriceToUnit = (price, fromUnit, toUnit) => {
      const p = Number(price);
      if (fromUnit === toUnit) return Math.round(p * 100) / 100;
      if (fromUnit === 'Quintals' && toUnit === 'kg') return Math.round((p / 100) * 100) / 100;
      if (fromUnit === 'Quintals' && toUnit === 'Ton') return Math.round((p * 10) * 100) / 100;
      if (fromUnit === 'kg' && toUnit === 'Quintals') return Math.round((p * 100) * 100) / 100;
      if (fromUnit === 'kg' && toUnit === 'Ton') return Math.round((p * 1000) * 100) / 100;
      if (fromUnit === 'Ton' && toUnit === 'Quintals') return Math.round((p / 10) * 100) / 100;
      if (fromUnit === 'Ton' && toUnit === 'kg') return Math.round((p / 1000) * 100) / 100;
      return null;
    };

    if (saleModal) {
      const targetUnit = formData.unit || baseMarketUnit;
      const convertedRate = convertPriceToUnit(priceRow.price, baseMarketUnit, targetUnit);
      if (convertedRate === null) {
        showToast(
          `${t('Cannot apply')} ${baseMarketUnit} ${t('market price to incompatible unit')} '${targetUnit}'.`,
          'error'
        );
        return;
      }

      setFormData((prev) => {
        const qty = Math.max(0, toFiniteOrZero(prev.quantity));
        const comm = Math.max(0, toFiniteOrZero(prev.commission));
        const transp = Math.max(0, toFiniteOrZero(prev.transport));
        const gross = Math.round(qty * convertedRate * 100) / 100;
        const net = Math.max(0, Math.round((gross - comm - transp) * 100) / 100);
        return {
          ...prev,
          crop: prev.crop?.trim() ? prev.crop : priceRow.crop,
          unit: targetUnit,
          rate: convertedRate,
          grossAmount: gross,
          netAmount: net
        };
      });
      setShowTodaysPrice(false);
      showToast(`${t('Applied market rate')} ${formatCurrency(convertedRate)} / ${targetUnit} ${t('for')} ${priceRow.crop}.`, 'success');
      return;
    }

    const year = String(new Date().getFullYear());
    const existingSeq = sales
      .map((s) => s.salesNo)
      .filter((no) => no && no.startsWith(`SAL-${year}-`))
      .map((no) => parseInt(no.replace(`SAL-${year}-`, ''), 10))
      .filter((n) => !isNaN(n));
    const nextBackendSeq = existingSeq.length > 0 ? Math.max(...existingSeq) + 1 : 1;
    const backendSalesNo = `SAL-${year}-${String(nextBackendSeq).padStart(3, '0')}`;

    setFormData({
      ...initialForm,
      salesNo: backendSalesNo,
      crop: priceRow.crop,
      unit: baseMarketUnit,
      rate: Math.round(Number(priceRow.price) * 100) / 100
    });
    setFormErrors({});
    setSaleModal({ isEdit: false, backendSalesNo });
    setShowTodaysPrice(false);
    showToast(`${t('Applied market rate')} ${formatCurrency(priceRow.price)} / ${baseMarketUnit} ${t('for')} ${priceRow.crop}.`, 'success');
  };

  // KPI Calculations
  const totalSalesCount = sales.length;
  const totalGross = sales.reduce((sum, s) => sum + (Number(s.grossAmount) || 0), 0);
  const totalDeductions = sales.reduce((sum, s) => sum + (Number(s.commission) || 0) + (Number(s.transport) || 0), 0);
  const totalNet = sales.reduce((sum, s) => sum + (Number(s.netAmount) || 0), 0);

  const getDisplayBuyerName = (buyerName) => String(buyerName || '').trim();

  // Filtered Sales (sorted in descending Sales No order so newly added sales appear on top)
  const filteredSales = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sales
      .filter((s) => {
      // Search
      const matchSearch =
        !q ||
        getDisplaySalesNo(s).toLowerCase().includes(q) ||
        (s.salesNo && s.salesNo.toLowerCase().includes(q)) ||
        (s.buyer && s.buyer.toLowerCase().includes(q)) ||
        getDisplayBuyerName(s.buyer).toLowerCase().includes(q) ||
        (s.farm && s.farm.toLowerCase().includes(q)) ||
        (s.crop && s.crop.toLowerCase().includes(q));

      // Date Range
      const saleDate = (s.salesDate || '').slice(0, 10);
      const matchFrom = !fromDate || saleDate >= fromDate;
      const matchTo = !toDate || saleDate <= toDate;

      // Dropdown filters
      const matchBuyer = buyerFilter === 'All' || s.buyer === buyerFilter;
      const matchFarm = farmFilter === 'All' || s.farm === farmFilter;
      const matchCrop = cropFilter === 'All' || s.crop === cropFilter;

      // Status
      const matchStatus =
        statusFilter === 'All' ||
        (s.paymentStatus || 'Pending').toLowerCase() === statusFilter.toLowerCase();

      return matchSearch && matchFrom && matchTo && matchBuyer && matchFarm && matchCrop && matchStatus;
    })
      .sort((a, b) => compareSalesNo(b, a));
  }, [sales, query, fromDate, toDate, buyerFilter, farmFilter, cropFilter, statusFilter]);

  // Pagination calculations
  const totalRecords = filteredSales.length;
  const pageCount = Math.max(1, Math.ceil(totalRecords / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filteredSales.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Reset all filters
  const resetFilters = () => {
    setQuery('');
    setFromDate('');
    setToDate('');
    setBuyerFilter('All');
    setFarmFilter('All');
    setCropFilter('All');
    setStatusFilter('All');
    setPage(1);
  };

  return (
    <div className="users-page sales-page-container sales-transactions-page">
      {/* Title & Header */}
      <div className="users-title-row">
        <div>
          <div className="users-eyebrow">
            {t('SALES')} <span>/</span> {t('SALES TRANSACTIONS')}
          </div>
          <h1>{t('Sales Transactions')}</h1>
          <p>{t('Record crop and farm produce sales, automated pricing, deductions, and payment status.')}</p>
        </div>
        <button className="users-add" type="button" onClick={openAddModal}>
          <span>＋</span> {t('Add New Sale')}
        </button>
      </div>

      {/* KPI Stats Cards */}
      <div className="sales-stats-grid">
        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-green">▤</span>
          <div className="sales-stat-info">
            <small>{t('TOTAL SALES')}</small>
            <strong>{totalSalesCount} {t('Transactions')}</strong>
            <span>{t('Recorded sales cycles')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-blue" aria-label={t('Indian Rupee')}>
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 3h12" />
              <path d="M6 8h12" />
              <path d="M6 13l8.5 8" />
              <path d="M6 13h3a4 4 0 0 0 0-8" />
            </svg>
          </span>
          <div className="sales-stat-info">
            <small>{t('GROSS AMOUNT')}</small>
            <strong>{formatCurrency(totalGross)}</strong>
            <span>{t('Total harvest billing')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-amber">⇄</span>
          <div className="sales-stat-info">
            <small>{t('COMMISSION & TRANSPORT')}</small>
            <strong>{formatCurrency(totalDeductions)}</strong>
            <span>{t('Operational deductions')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-purple">✓</span>
          <div className="sales-stat-info">
            <small>{t('NET REALIZED AMOUNT')}</small>
            <strong>{formatCurrency(totalNet)}</strong>
            <span>{t('Actual farm receivables')}</span>
          </div>
        </article>
      </div>

      {/* Main Panel */}
      <section className="users-panel">
        {/* Filters Toolbar */}
        <div className="sales-toolbar">
          <div className="sales-search">
            <svg
              className="sales-search-icon"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              placeholder={t('Search by Sales No, Buyer, Farm, Crop...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="sales-toolbar-filters">
            <button
              type="button"
              className="sales-todays-price-btn"
              onClick={() => setShowTodaysPrice(true)}
              title={t("View today's crop market prices")}
            >
              {t("Today's Price")}
            </button>

            {/* Unified "Filters" Dropdown */}
            <div className="sales-filters-dropdown-wrap" ref={filterDropdownRef}>
            <button
              type="button"
              className={`sales-filters-btn ${isFilterOpen ? 'active' : ''} ${activeFiltersCount > 0 ? 'has-active' : ''}`}
              onClick={() => setIsFilterOpen((prev) => !prev)}
              title={t('Filter by date, buyer, farm, crop, status')}
              aria-haspopup="true"
              aria-expanded={isFilterOpen}
            >
              <span>{t('Filters')}</span>
              {activeFiltersCount > 0 && (
                <span className="sales-filters-count-badge">{activeFiltersCount}</span>
              )}
              <svg
                className={`sales-filters-chevron ${isFilterOpen ? 'rotated' : ''}`}
                width="10"
                height="10"
                viewBox="0 0 12 12"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M2.4 4.5h7.2a.5.5 0 0 1 .38.83l-3.6 4.1a.5.5 0 0 1-.76 0l-3.6-4.1a.5.5 0 0 1 .38-.83z" />
              </svg>
            </button>

            {isFilterOpen && (
              <div className="sales-filters-dropdown-menu">
                <div className="sales-filters-dropdown-header">
                  <div className="sales-filters-header-title">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                    </svg>
                    <span>{t('Filter Sales')}</span>
                  </div>
                  {activeFiltersCount > 0 && (
                    <button
                      type="button"
                      className="sales-filters-clear-btn"
                      onClick={() => {
                        setFromDate('');
                        setToDate('');
                        setBuyerFilter('All');
                        setFarmFilter('All');
                        setCropFilter('All');
                        setStatusFilter('All');
                      }}
                    >
                      {t('Clear all')}
                    </button>
                  )}
                </div>

                <div className="sales-filters-dropdown-body">
                  {/* Sales Date Range: From & To */}
                  <div className="sales-filter-group">
                    <label className="sales-filter-group-label">{t('Sales Date Range')}</label>
                    <div className="sales-filter-dates-row">
                      <div className="sales-filter-date-col">
                        <span>{t('From:')}</span>
                        <input
                          type="date"
                          value={fromDate}
                          onChange={(e) => setFromDate(e.target.value)}
                          title={t('Filter from sales date')}
                        />
                      </div>
                      <div className="sales-filter-date-col">
                        <span>{t('To:')}</span>
                        <input
                          type="date"
                          value={toDate}
                          onChange={(e) => setToDate(e.target.value)}
                          title={t('Filter to sales date')}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="sales-filter-dropdowns-grid">
                    {/* Buyer */}
                    <div className="sales-filter-group">
                      <label className="sales-filter-group-label">{t('Buyer')}</label>
                      <select
                        value={buyerFilter}
                        onChange={(e) => setBuyerFilter(e.target.value)}
                        title={t('Filter by Buyer')}
                      >
                        <option value="All">{t('All Buyers')}</option>
                        {buyers.map((b) => (
                          <option key={b.id || b.buyerCode} value={b.buyerName}>
                            {b.buyerName}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Farm */}
                    <div className="sales-filter-group">
                      <label className="sales-filter-group-label">{t('Farm')}</label>
                      <select
                        value={farmFilter}
                        onChange={(e) => setFarmFilter(e.target.value)}
                        title={t('Filter by Farm')}
                      >
                        <option value="All">{t('All Farms')}</option>
                        {farms.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Crop */}
                    <div className="sales-filter-group">
                      <label className="sales-filter-group-label">{t('Crop')}</label>
                      <select
                        value={cropFilter}
                        onChange={(e) => setCropFilter(e.target.value)}
                        title={t('Filter by Crop')}
                      >
                        <option value="All">{t('All Crops')}</option>
                        {crops.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Payment Status */}
                    <div className="sales-filter-group">
                      <label className="sales-filter-group-label">{t('Payment Status')}</label>
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        title={t('Filter by Payment Status')}
                      >
                        <option value="All">{t('All Payment Statuses')}</option>
                        <option value="Paid">{t('Paid')}</option>
                        <option value="Partially Paid">{t('Partially Paid')}</option>
                        <option value="Pending">{t('Pending')}</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="sales-filters-dropdown-footer">
                  <button
                    type="button"
                    className="sales-filters-apply-action"
                    onClick={() => setIsFilterOpen(false)}
                  >
                    {t('Done')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

        {/* Data Table */}
        <div className="sales-table-wrap sales-records-table-wrap">
          <table className="sales-table sales-records-table">
            <thead>
              <tr>
                <th>{t('SALES NO')}</th>
                <th>{t('SALES DATE')}</th>
                <th>{t('BUYER')}</th>
                <th>{t('FARM')}</th>
                <th>{t('CROP')}</th>
                <th>{t('QTY')}</th>
                <th>{t('UNIT')}</th>
                <th>{t('RATE')}</th>
                <th>{t('GROSS AMOUNT')}</th>
                <th>{t('COMMISSION')}</th>
                <th>{t('TRANSPORT')}</th>
                <th>{t('NET AMOUNT')}</th>
                <th>{t('STATUS')}</th>
                <th style={{ textAlign: 'center' }}>{t('ACTIONS')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="14" style={{ textAlign: 'center', padding: '36px' }}>
                    <div style={{ color: '#64748b', fontSize: '13px' }}>{t('Loading sales transactions...')}</div>
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan="14">
                    <div className="users-empty">
                      <span>⚠️</span>
                      <strong>{t('Unable to load sales transactions')}</strong>
                      <p>{loadError}</p>
                      <button type="button" onClick={loadData}>
                        {t('Retry')}
                      </button>
                    </div>
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan="14">
                    <div className="users-empty">
                      <span>⌕</span>
                      <strong>{t('No sales transactions found')}</strong>
                      <p>{t('Try clearing filters or add a new sales entry.')}</p>
                      <button type="button" onClick={resetFilters}>
                        {t('Clear Filters')}
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((sale) => {
                  const status = sale.paymentStatus || 'Pending';
                  const isPaid = status.toLowerCase() === 'paid';
                  const isPartial = status.toLowerCase().includes('part');

                  return (
                    <tr key={sale.id || sale.salesNo}>
                      <td>
                        <span className="sales-code-badge">{getDisplaySalesNo(sale)}</span>
                      </td>
                      <td>{formatDate(sale.salesDate)}</td>
                      <td>
                        <strong>{getDisplayBuyerName(sale.buyer)}</strong>
                      </td>
                      <td>{sale.farm || '—'}</td>
                      <td>
                        <span className="sales-crop-pill">{sale.crop}</span>
                      </td>
                      <td>{(Number(sale.quantity) || 0).toLocaleString('en-IN')}</td>
                      <td>{sale.unit}</td>
                      <td>{formatCurrency(sale.rate)}</td>
                      <td>{formatCurrency(sale.grossAmount)}</td>
                      <td>{formatCurrency(sale.commission || 0)}</td>
                      <td>{formatCurrency(sale.transport || 0)}</td>
                      <td className="sales-bold-amount">{formatCurrency(sale.netAmount)}</td>
                      <td>
                        <span
                          className={`sales-status-badge ${
                            isPaid
                              ? 'sales-status-paid'
                              : isPartial
                              ? 'sales-status-partial'
                              : 'sales-status-pending'
                          }`}
                        >
                          <i /> {t(status)}
                        </span>
                      </td>
                      <td>
                        <div className="sales-actions-cell" style={{ justifyContent: 'center' }}>
                          <TableActionMenu
                            items={[
                              { label: t('View Details'), icon: 'view', onClick: () => setViewDetails(sale) },
                              { label: t('Edit Sale'), icon: 'edit', onClick: () => openEditModal(sale) },
                              { label: t('Delete Sale'), icon: 'delete', danger: true, onClick: () => setDeleteConfirm(sale) },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer & Pagination */}
        <div className="users-table-footer">
          <span>
            {t('Showing')} <strong>{totalRecords ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, totalRecords)}</strong> {t('of')} <strong>{totalRecords}</strong> {t('sales records')}
          </span>
          <div className="pagination">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ‹
            </button>
            {Array.from({ length: pageCount }, (_, i) => (
              <button
                key={i + 1}
                type="button"
                className={currentPage === i + 1 ? 'current' : ''}
                onClick={() => setPage(i + 1)}
              >
                {i + 1}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage === pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            >
              ›
            </button>
          </div>
        </div>
      </section>

      {/* ADD / EDIT SALES ENTRY MODAL */}
      {saleModal && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setSaleModal(null)}
        >
          <form className="user-modal sales-modal-large" onSubmit={handleSave}>
            <header className="modal-header">
              <div>
                <span>{saleModal.isEdit ? t('SALES / EDIT SALE') : t('SALES')}</span>
                <h2>{saleModal.isEdit ? `${t('Edit Sale')} #${formData.salesNo}` : t('Add New Sale')}</h2>
                <p>{t('Fill in the sales information, product rates, deductions, and payment status.')}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setSaleModal(null)}
              >
                ×
              </button>
            </header>

            <div className="modal-body" style={{ padding: 0 }}>
              {/* SECTION 1: Sales Information */}
              <div className="sales-form-section">
                <div className="sales-section-title">{t('1. Sales Information')}</div>
                <div className="sales-form-grid-3">
                  <label>
                    {t('Sales No')}
                    <input
                      type="text"
                      name="salesNo"
                      value={formData.salesNo}
                      readOnly
                      style={{ background: '#f8fafc', color: '#64748b', cursor: 'not-allowed' }}
                      title={t('Auto-generated unique Sales Number')}
                    />
                  </label>

                  <label>
                    {t('Sales Date')} *
                    <input
                      type="date"
                      name="salesDate"
                      value={formData.salesDate}
                      onChange={handleFormChange}
                      required
                    />
                    {formErrors.salesDate && <small className="field-error">{formErrors.salesDate}</small>}
                  </label>

                  <label>
                    {t('Buyer / Customer')} *
                    <ComboInput
                      name="buyer"
                      value={formData.buyer}
                      onChange={handleFormChange}
                      options={buyerOptions}
                      placeholder={t('Select or enter Buyer')}
                      required
                    />
                    {formErrors.buyer && <small className="field-error">{formErrors.buyer}</small>}
                  </label>
                </div>

                <div className="sales-form-grid-2" style={{ marginTop: '8px' }}>
                  <label>
                    {t('Farm')} *
                    <ComboInput
                      name="farm"
                      value={formData.farm}
                      onChange={handleFormChange}
                      options={farmOptions}
                      placeholder={lookupErrors.farms ? t('Farms unavailable — retry') : t('Select or enter Farm')}
                      disabled={Boolean(lookupErrors.farms) && farmOptions.length === 0}
                      required
                    />
                    {lookupErrors.farms && (
                      <small className="field-error">
                        {lookupErrors.farms}{' '}
                        <button type="button" onClick={retryLookups} style={{ textDecoration: 'underline', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}>
                          {t('Retry')}
                        </button>
                      </small>
                    )}
                    {formErrors.farm && <small className="field-error">{formErrors.farm}</small>}
                  </label>

                  <label>
                    {t('Crop')} *
                    <ComboInput
                      name="crop"
                      value={formData.crop}
                      onChange={handleFormChange}
                      options={cropOptions}
                      placeholder={lookupErrors.crops ? t('Crops unavailable — retry') : t('Select or enter Crop')}
                      disabled={Boolean(lookupErrors.crops) && cropOptions.length === 0}
                      required
                    />
                    {lookupErrors.crops && (
                      <small className="field-error">
                        {lookupErrors.crops}{' '}
                        <button type="button" onClick={retryLookups} style={{ textDecoration: 'underline', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}>
                          {t('Retry')}
                        </button>
                      </small>
                    )}
                    {formErrors.crop && <small className="field-error">{formErrors.crop}</small>}
                  </label>
                </div>
              </div>

              {/* SECTION 2: Product / Sales Details */}
              <div className="sales-form-section">
                <div className="sales-section-title">{t('2. Product / Sales Details')}</div>
                <div className="sales-form-grid-3">
                  <label>
                    {t('Quantity')} *
                    <input
                      type="number"
                      name="quantity"
                      step="any"
                      min="0.01"
                      placeholder={t('e.g. 150')}
                      value={formData.quantity}
                      onChange={handleFormChange}
                      required
                    />
                    {formErrors.quantity && <small className="field-error">{formErrors.quantity}</small>}
                  </label>

                  <label>
                    {t('Unit')} *
                    <select
                      name="unit"
                      value={formData.unit}
                      onChange={handleFormChange}
                      required
                    >
                      <option value="">{t('Select Unit')}</option>
                      <option value="Quintals">{t('Quintals')}</option>
                      <option value="kg">{t('kg')}</option>
                      <option value="Ton">{t('Ton')}</option>
                      <option value="Bags">{t('Bags')}</option>
                      <option value="Litre">{t('Litre')}</option>
                    </select>
                    {formErrors.unit && <small className="field-error">{formErrors.unit}</small>}
                  </label>

                  <label>
                    {t('Rate (₹ per unit)')} *
                    <input
                      type="number"
                      name="rate"
                      step="any"
                      min="0.01"
                      placeholder={t('e.g. 2200')}
                      value={formData.rate}
                      onChange={handleFormChange}
                      required
                    />
                    {formErrors.rate && <small className="field-error">{formErrors.rate}</small>}
                  </label>
                </div>
              </div>

              {/* SECTION 3: Amount & Payment Details */}
              <div className="sales-form-section">
                <div className="sales-section-title">{t('3. Amount & Payment Details (Auto-Calculated)')}</div>
                <div className="sales-form-grid-2">
                  <div className="sales-calc-display-box">
                    <small>{t('GROSS AMOUNT (Qty × Rate)')}</small>
                    <strong>{formatCurrency(formData.grossAmount)}</strong>
                  </div>

                  <div className="sales-calc-display-box" style={{ background: '#f8fafc', borderColor: '#cbd5e1' }}>
                    <small>{t('NET REALIZED AMOUNT (Gross − Deductions)')}</small>
                    <strong style={{ color: '#0f172a' }}>{formatCurrency(formData.netAmount)}</strong>
                  </div>
                </div>

                <div className="sales-form-grid-3" style={{ marginTop: '8px' }}>
                  <label>
                    {t('Commission (₹)')}
                    <input
                      type="number"
                      name="commission"
                      step="any"
                      min="0"
                      placeholder={t('e.g. 1500')}
                      value={formData.commission}
                      onChange={handleFormChange}
                    />
                    {formErrors.commission && <small className="field-error">{formErrors.commission}</small>}
                  </label>

                  <label>
                    {t('Transport (₹)')}
                    <input
                      type="number"
                      name="transport"
                      step="any"
                      min="0"
                      placeholder={t('e.g. 2000')}
                      value={formData.transport}
                      onChange={handleFormChange}
                    />
                    {formErrors.transport && <small className="field-error">{formErrors.transport}</small>}
                  </label>

                  <label>
                    {t('Payment Status')}
                    <select
                      name="paymentStatus"
                      value={formData.paymentStatus}
                      onChange={handleFormChange}
                    >
                      <option value="">{t('Select Payment Status')}</option>
                      <option value="Pending">{t('Pending (Unpaid)')}</option>
                      <option value="Partially Paid">{t('Partially Paid')}</option>
                      <option value="Paid">{t('Paid (Full Settlement)')}</option>
                    </select>
                  </label>
                </div>

                {formErrors.netAmount && (
                  <div className="field-error" style={{ marginTop: '8px' }}>
                    {formErrors.netAmount}
                  </div>
                )}
                {formErrors.submit && (
                  <div className="field-error" style={{ marginTop: '8px', padding: '8px 10px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px' }}>
                    {formErrors.submit}
                  </div>
                )}
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('Automatic computation: Gross = Qty × Rate; Net = Gross − Comm − Transp')}</span>
              <div>
                <button type="button" onClick={() => setSaleModal(null)}>
                  {t('Cancel')}
                </button>
                <button className="save-button" type="submit" disabled={saving}>
                  {saving ? t('Saving...') : saleModal.isEdit ? t('Update Sale Record') : t('Save')}
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {/* VIEW SALE DETAILS MODAL */}
      {viewDetails && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setViewDetails(null)}
        >
          <div className="user-modal sales-modal-large" style={{ maxWidth: '680px' }}>
            <header className="modal-header">
              <div>
                <span>{t('SALES / SALE DETAILS')}</span>
                <h2>{t('Sale')} #{getDisplaySalesNo(viewDetails)}</h2>
                <p>{t('Complete harvest billing, breakdown, and collection history.')}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setViewDetails(null)}
              >
                ×
              </button>
            </header>

            <div className="modal-body" style={{ padding: 0 }}>
              <div className="sales-detail-card">
                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('SALES NUMBER')}</small>
                    <span className="sales-code-badge">{getDisplaySalesNo(viewDetails)}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('SALES DATE')}</small>
                    <span>{formatDate(viewDetails.salesDate)}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('PAYMENT STATUS')}</small>
                    <div>
                      <span
                        className={`sales-status-badge ${
                          (viewDetails.paymentStatus || '').toLowerCase() === 'paid'
                            ? 'sales-status-paid'
                            : (viewDetails.paymentStatus || '').toLowerCase().includes('part')
                            ? 'sales-status-partial'
                            : 'sales-status-pending'
                        }`}
                      >
                        <i /> {t(viewDetails.paymentStatus || 'Pending')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('BUYER / CUSTOMER')}</small>
                    <strong>{getDisplayBuyerName(viewDetails.buyer)}</strong>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('FARM')}</small>
                    <span>{viewDetails.farm || '—'}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('CROP PRODUCE')}</small>
                    <span className="sales-crop-pill">{viewDetails.crop}</span>
                  </div>
                </div>

                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('QUANTITY & UNIT')}</small>
                    <span>
                      {(Number(viewDetails.quantity) || 0).toLocaleString('en-IN')} {viewDetails.unit}
                    </span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('UNIT RATE')}</small>
                    <span>{formatCurrency(viewDetails.rate)} / {viewDetails.unit}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('GROSS AMOUNT')}</small>
                    <strong style={{ color: '#2563eb' }}>{formatCurrency(viewDetails.grossAmount)}</strong>
                  </div>
                </div>

                <div className="sales-detail-row" style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px' }}>
                  <div className="sales-detail-item">
                    <small>{t('COMMISSION')}</small>
                    <span style={{ color: '#b45309' }}>− {formatCurrency(viewDetails.commission || 0)}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('TRANSPORT')}</small>
                    <span style={{ color: '#b45309' }}>− {formatCurrency(viewDetails.transport || 0)}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('NET REALIZED AMOUNT')}</small>
                    <strong style={{ color: '#15803d', fontSize: '18px' }}>
                      {formatCurrency(viewDetails.netAmount)}
                    </strong>
                  </div>
                </div>

                {/* Related Payments Section */}
                <div style={{ marginTop: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="sales-section-title" style={{ margin: 0 }}>
                      {t('Related Payment Collections')}
                    </div>
                    {onNavigate && (
                      <button
                        type="button"
                        className="sales-btn-action"
                        style={{ fontSize: '11px' }}
                        onClick={() => {
                          setViewDetails(null);
                          onNavigate('Payments & Receivables');
                        }}
                      >
                        {t('Go to Payments & Receivables →')}
                      </button>
                    )}
                  </div>

                  {(() => {
                    const related =
                      payments.filter((p) => p.salesNo === viewDetails.salesNo).length > 0
                        ? payments.filter((p) => p.salesNo === viewDetails.salesNo)
                        : Array.isArray(viewDetails.payments)
                        ? viewDetails.payments
                        : [];
                    const totalCollected = related.reduce((sum, p) => sum + (Number(p.paymentAmount) || 0), 0);
                    const balanceDue = Math.max(0, viewDetails.netAmount - totalCollected);

                    if (related.length === 0) {
                      return (
                        <div style={{ padding: '16px', textAlign: 'center', background: '#fafafa', borderRadius: '6px', color: '#64748b', fontSize: '12px', marginTop: '8px' }}>
                          {t('No payment receipts recorded yet for this sale. Outstanding balance:')} <strong>{formatCurrency(viewDetails.netAmount)}</strong>.
                        </div>
                      );
                    }

                    return (
                      <div style={{ marginTop: '8px' }}>
                        <table className="sales-mini-table">
                          <thead>
                            <tr>
                              <th>{t('VOUCHER')}</th>
                              <th>{t('DATE')}</th>
                              <th>{t('MODE')}</th>
                              <th>{t('REF NO')}</th>
                              <th>{t('AMOUNT')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {related.map((p) => (
                              <tr key={p.id || p.paymentNo}>
                                <td><span className="sales-code-badge">{p.paymentNo}</span></td>
                                <td>{formatDate(p.paymentDate)}</td>
                                <td>{p.paymentMode}</td>
                                <td>{p.referenceNo || '—'}</td>
                                <td><strong>{formatCurrency(p.paymentAmount)}</strong></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 4px 0', fontSize: '12px' }}>
                          <span>{t('Total Collected:')} <strong style={{ color: '#15803d' }}>{formatCurrency(totalCollected)}</strong></span>
                          <span>{t('Balance Due:')} <strong style={{ color: balanceDue > 0 ? '#b91c1c' : '#15803d' }}>{formatCurrency(balanceDue)}</strong></span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('View-only details mode')}</span>
              <div>
                <button type="button" onClick={() => setViewDetails(null)}>
                  {t('Close')}
                </button>
                <button
                  type="button"
                  className="save-button"
                  onClick={() => {
                    const target = viewDetails;
                    setViewDetails(null);
                    openEditModal(target);
                  }}
                >
                  {t('Edit This Sale')}
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG */}
      {deleteConfirm && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setDeleteConfirm(null)}
        >
          <div className="sales-delete-modal">
            <span className="sales-delete-icon">⚠️</span>
            <h3>{t('Confirm Deletion')}</h3>
            <p>
              {t('Are you sure you want to delete sales record')} <strong>#{getDisplaySalesNo(deleteConfirm)}</strong> {t('for')} <strong>{getDisplayBuyerName(deleteConfirm.buyer)}</strong> ({formatCurrency(deleteConfirm.netAmount)})?
              <br />
              <span style={{ fontSize: '11px', color: '#dc2626' }}>{t('This will remove associated line items and payment references.')}</span>
            </p>
            <div className="sales-delete-actions">
              <button
                type="button"
                className="sales-delete-cancel"
                onClick={() => setDeleteConfirm(null)}
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                className="sales-delete-confirm"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? t('Deleting...') : t('Yes, Delete Record')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TODAY'S CROP PRICE MODAL */}
      {showTodaysPrice && (
        <TodaysPriceModal
          crops={cropOptions}
          sales={sales}
          onApplyPrice={handleApplyMarketPrice}
          onClose={() => setShowTodaysPrice(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className="user-toast"
          role="status"
          style={toast.type === 'error' ? { background: '#fef2f2', color: '#991b1b', borderColor: '#fecaca' } : undefined}
        >
          <span style={toast.type === 'error' ? { background: '#fee2e2', color: '#b91c1c' } : undefined}>
            {toast.type === 'error' ? '⚠️' : '✓'}
          </span>
          {toast.message}
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
