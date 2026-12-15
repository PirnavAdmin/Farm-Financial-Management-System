import TableActionMenu from '../../TableActionMenu';
import { useEffect, useMemo, useState, useRef } from 'react';
import { useLocalization } from '../../LocalizationContext.jsx';
import salesService, { formatCurrency, formatDate } from '../../services/salesService';
import ComboInput from '../ComboInput';
import './receivables.css';

export default function Receivables({ onNavigate }) {
  const { t } = useLocalization();
  // Active Tab: 'receivables' | 'payments'
  const [activeTab, setActiveTab] = useState('receivables');

  const [sales, setSales] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [apiReceivables, setApiReceivables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  // Filters state
  const [query, setQuery] = useState('');
  const [buyerFilter, setBuyerFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [modeFilter, setModeFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');

  // Unified Filters Dropdown State
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterDropdownRef = useRef(null);

  useEffect(() => {
    if (!isFilterOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target)) {
        setIsFilterOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutsideClick);
    return () => window.removeEventListener('mousedown', handleOutsideClick);
  }, [isFilterOpen]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (buyerFilter !== 'All') count++;
    if (activeTab === 'receivables') {
      if (statusFilter !== 'All') count++;
    } else {
      if (modeFilter !== 'All') count++;
      if (dateFilter) count++;
    }
    return count;
  }, [buyerFilter, statusFilter, modeFilter, dateFilter, activeTab]);

  // Pagination
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Modals state
  const [paymentModal, setPaymentModal] = useState(null); // null | { isEdit?: boolean, targetSale?: object }
  const [viewPayment, setViewPayment] = useState(null); // null | payment object
  const [viewSale, setViewSale] = useState(null); // null | sale object
  const [deleteConfirm, setDeleteConfirm] = useState(null); // null | payment object
  const [deleteSaleConfirm, setDeleteSaleConfirm] = useState(null); // null | receivable object

  // Form matching EXACT screen fields dynamically for both tabs
  const initialForm = {
    // Payment History Records screen fields:
    paymentNo: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    buyer: '',
    salesNo: '',
    paymentAmount: '',
    paymentMode: 'Bank',
    referenceNo: '',
    remarks: '',
    // Receivables & Outstanding Balances screen fields:
    salesDate: new Date().toISOString().slice(0, 10),
    totalSalesAmount: '',
    amountReceived: '',
    outstandingAmount: 0,
    paymentStatus: 'Pending'
  };
  const [formData, setFormData] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Load data
  const loadData = async () => {
    setLoading(true);
    try {
      const [salesList, buyersList, paymentsList, receivablesList] = await Promise.all([
        salesService.getSales(),
        salesService.getBuyers(),
        salesService.getPayments(),
        salesService.getReceivables().catch(() => [])
      ]);
      setSales(salesList);
      setBuyers(buyersList);
      setPayments(paymentsList);
      setApiReceivables(Array.isArray(receivablesList) ? receivablesList : []);
    } catch (err) {
      console.error('[Receivables] Error loading data:', err);
      setToast(err.friendlyMessage || err.message || 'Failed to load receivables data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [query, buyerFilter, statusFilter, modeFilter, dateFilter, activeTab]);

  // Compute Receivables mapped rows matching exact screen columns
  const receivables = useMemo(() => {
    const apiMap = new Map(
      (apiReceivables || []).map((r) => [String(r.salesNo || '').toLowerCase(), r])
    );
    return sales.map((sale) => {
      const apiRow = apiMap.get(String(sale.salesNo || '').toLowerCase());
      const related = payments.filter((p) => p.salesNo === sale.salesNo);
      const rawReceived = related.reduce((sum, p) => sum + (Number(p.paymentAmount) || 0), 0);
      const totalAmount = Number(apiRow?.totalSalesAmount ?? sale.netAmount) || 0;
      const amountReceived =
        apiRow && apiRow.amountReceived !== undefined
          ? Number(apiRow.amountReceived) || 0
          : sale.paymentStatus === 'Paid'
          ? totalAmount
          : Math.min(totalAmount, rawReceived);
      const outstandingAmount =
        apiRow && apiRow.outstandingAmount !== undefined
          ? Math.max(0, Number(apiRow.outstandingAmount) || 0)
          : Math.max(0, Math.round((totalAmount - amountReceived) * 100) / 100);

      let status = apiRow?.paymentStatus || sale.paymentStatus;
      if (!status || status === 'Pending') {
        if (outstandingAmount <= 0 && amountReceived > 0) status = 'Paid';
        else if (amountReceived > 0) status = 'Partially Paid';
        else status = 'Pending';
      }

      const paymentSources = related.length > 0 ? related : apiRow?.payments || [];
      const latestPayment = [...paymentSources].sort(
        (a, b) =>
          String(b?.paymentDate || '').localeCompare(String(a?.paymentDate || '')) ||
          (Number(b?.id) || 0) - (Number(a?.id) || 0)
      )[0];
      const paymentMode = latestPayment?.paymentMode || sale.paymentMode || '';

      return {
        ...sale,
        totalSalesAmount: totalAmount,
        amountReceived,
        outstandingAmount,
        computedStatus: status,
        paymentMode,
        paymentsCount: apiRow?.paymentsCount ?? related.length
      };
    });
  }, [sales, payments, apiReceivables]);

  // KPI Calculations
  const totalReceivablesInvoiced = receivables.reduce((sum, r) => sum + (Number(r.totalSalesAmount) || 0), 0);
  const totalAmountReceived = receivables.reduce((sum, r) => sum + (Number(r.amountReceived) || 0), 0);
  const totalOutstanding = Math.max(0, Math.round((totalReceivablesInvoiced - totalAmountReceived) * 100) / 100);
  const pendingInvoicesCount = receivables.filter((r) => r.computedStatus !== 'Paid').length;

  const KNOWN_FIRM_TO_BUYER_NAME = {
    'annapurna rice millers': 'P. Satyanarayana',
    'annapurna grain processors ltd': 'P. Satyanarayana',
    'sri lakshmi traders': 'K. Venkateswara Rao',
    'sri lakshmi agri traders': 'K. Venkateswara Rao',
    'dairy cooperative society': 'N. Sambasiva Rao',
    'guntur milk producers union': 'N. Sambasiva Rao',
    'hyderabad wholesale mandi': 'Rajesh Agarwal',
    'telangana agro mandi pvt ltd': 'Rajesh Agarwal',
    'kisan export & trading co': 'M. Srinivasa Rao',
    'kisan export commercial ventures': 'M. Srinivasa Rao'
  };

  const getDisplayBuyerName = (buyerName) => {
    const clean = String(buyerName || '').trim();
    if (!clean) return '';
    const lower = clean.toLowerCase();
    const matched = buyers.find(
      (b) => String(b?.businessName || '').trim().toLowerCase() === lower
    );
    if (matched?.buyerName) return matched.buyerName;
    return KNOWN_FIRM_TO_BUYER_NAME[lower] || clean;
  };

  // Filtered Receivables
  const filteredReceivables = useMemo(() => {
    const q = query.trim().toLowerCase();
    return receivables.filter((r) => {
      const displayBuyer = getDisplayBuyerName(r.buyer);
      const matchSearch =
        !q ||
        (r.salesNo && r.salesNo.toLowerCase().includes(q)) ||
        (r.buyer && r.buyer.toLowerCase().includes(q)) ||
        displayBuyer.toLowerCase().includes(q) ||
        (r.crop && r.crop.toLowerCase().includes(q));

      const matchBuyer =
        buyerFilter === 'All' || r.buyer === buyerFilter || displayBuyer === buyerFilter;
      const matchStatus =
        statusFilter === 'All' ||
        r.computedStatus.toLowerCase() === statusFilter.toLowerCase();

      return matchSearch && matchBuyer && matchStatus;
    });
  }, [receivables, buyers, query, buyerFilter, statusFilter]);

  const comparePaymentNo = (a, b) => {
    const parseParts = (val) => {
      const m = String(val || '').trim().match(/^SPAY[- ](\d{4})[- ](\d+)$/i);
      return m ? [Number(m[1]), Number(m[2])] : null;
    };
    const partsA = parseParts(a?.paymentNo);
    const partsB = parseParts(b?.paymentNo);
    if (partsA && partsB) {
      if (partsA[0] !== partsB[0]) return partsA[0] - partsB[0];
      if (partsA[1] !== partsB[1]) return partsA[1] - partsB[1];
    }
    const cmp = String(a?.paymentNo || '').localeCompare(String(b?.paymentNo || ''), undefined, {
      numeric: true,
      sensitivity: 'base'
    });
    if (cmp !== 0) return cmp;
    return (Number(a?.id) || 0) - (Number(b?.id) || 0);
  };

  // Filtered Payments (sorted descending by Payment Number so newest entries appear on top)
  const filteredPayments = useMemo(() => {
    const q = query.trim().toLowerCase();
    return payments
      .filter((p) => {
        const displayBuyer = getDisplayBuyerName(p.buyer);
        const matchSearch =
          !q ||
          (p.paymentNo && p.paymentNo.toLowerCase().includes(q)) ||
          (p.buyer && p.buyer.toLowerCase().includes(q)) ||
          displayBuyer.toLowerCase().includes(q) ||
          (p.salesNo && p.salesNo.toLowerCase().includes(q)) ||
          (p.referenceNo && p.referenceNo.toLowerCase().includes(q)) ||
          (p.remarks && p.remarks.toLowerCase().includes(q));

        const matchBuyer =
          buyerFilter === 'All' || p.buyer === buyerFilter || displayBuyer === buyerFilter;
        const matchMode =
          modeFilter === 'All' ||
          (p.paymentMode || '').toLowerCase() === modeFilter.toLowerCase();
        const matchDate = !dateFilter || (p.paymentDate || '').slice(0, 10) === dateFilter;

        return matchSearch && matchBuyer && matchMode && matchDate;
      })
      .sort((a, b) => comparePaymentNo(b, a));
  }, [payments, buyers, query, buyerFilter, modeFilter, dateFilter]);

  // Current active page list
  const currentItems = activeTab === 'receivables' ? filteredReceivables : filteredPayments;
  const totalRecords = currentItems.length;
  const pageCount = Math.max(1, Math.ceil(totalRecords / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = currentItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Auto-generate next Payment Voucher Number (e.g. SPAY-2026-002)
  const generateNextPaymentNo = () => {
    const currentYear = new Date().getFullYear();
    const prefix = `SPAY-${currentYear}-`;
    let maxSeq = 0;
    payments.forEach((p) => {
      if (p.paymentNo && p.paymentNo.startsWith(prefix)) {
        const num = parseInt(p.paymentNo.replace(prefix, ''), 10);
        if (!isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    });
    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  };

  // Available sales filtered for buyer or all receivables
  const availableSalesForBuyer = useMemo(() => {
    if (!formData.buyer) return receivables;
    const filtered = receivables.filter(
      (r) => r.buyer === formData.buyer || getDisplayBuyerName(r.buyer) === formData.buyer
    );
    return filtered.length > 0 ? filtered : receivables;
  }, [receivables, buyers, formData.buyer]);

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
    receivables.forEach((r) => {
      const displayBuyer = getDisplayBuyerName(r?.buyer);
      if (displayBuyer && !map.has(displayBuyer)) {
        map.set(displayBuyer, { value: displayBuyer, label: displayBuyer });
      }
    });
    payments.forEach((p) => {
      const displayBuyer = getDisplayBuyerName(p?.buyer);
      if (displayBuyer && !map.has(displayBuyer)) {
        map.set(displayBuyer, { value: displayBuyer, label: displayBuyer });
      }
    });
    return Array.from(map.values());
  }, [buyers, receivables, payments]);

  const paymentSalesNoOptions = useMemo(
    () =>
      availableSalesForBuyer.map((r) => ({
        value: r.salesNo,
        label: `${r.salesNo} — ${getDisplayBuyerName(r.buyer)} (${formatCurrency(r.outstandingAmount > 0 ? r.outstandingAmount : r.totalSalesAmount)})`
      })),
    [availableSalesForBuyer, buyers]
  );

  const receivableSalesNoOptions = useMemo(
    () =>
      receivables.map((r) => ({
        value: r.salesNo,
        label: `${r.salesNo} — ${getDisplayBuyerName(r.buyer)} (${formatCurrency(r.totalSalesAmount)})`
      })),
    [receivables, buyers]
  );

  // Open Record Payment Modal with screen-matching fields for the active tab
  const openRecordPaymentModal = (preselectedSale = null) => {
    const targetSale = preselectedSale || null;
    const isPaymentTab = activeTab === 'payments';

    if (isPaymentTab) {
      const defaultPaymentNo = generateNextPaymentNo();
      const defaultAmount = targetSale
        ? (Number(targetSale.outstandingAmount) || Number(targetSale.totalSalesAmount) || '')
        : '';

      setFormData({
        paymentNo: defaultPaymentNo,
        paymentDate: new Date().toISOString().slice(0, 10),
        buyer: getDisplayBuyerName(targetSale?.buyer),
        salesNo: targetSale?.salesNo || '',
        paymentAmount: defaultAmount,
        paymentMode: 'Bank',
        referenceNo: '',
        remarks: targetSale?.salesNo ? `Payment received for sale #${targetSale.salesNo}` : ''
      });
    } else {
      const total = targetSale ? Number(targetSale.totalSalesAmount ?? targetSale.netAmount) || 0 : 0;
      const received = targetSale ? Number(targetSale.amountReceived) || 0 : 0;
      const outstanding = targetSale ? targetSale.outstandingAmount : 0;
      const status = targetSale ? targetSale.computedStatus || 'Pending' : 'Pending';

      setFormData({
        buyer: getDisplayBuyerName(targetSale?.buyer),
        salesNo: targetSale?.salesNo || '',
        salesDate: targetSale?.salesDate ? targetSale.salesDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
        totalSalesAmount: total || '',
        amountReceived: received || '',
        outstandingAmount: outstanding || 0,
        paymentStatus: status || 'Pending',
        paymentMode: targetSale?.paymentMode || 'Bank'
      });
    }

    setFormErrors({});
    setPaymentModal({ targetSale, tab: activeTab });
  };

  // When Reference Sales Number changes in modal
  const handleSaleSelect = (e) => {
    const selectedSalesNo = e.target.value;
    const selected = receivables.find((r) => r.salesNo === selectedSalesNo);
    if (activeTab === 'payments') {
      if (selected) {
        const balance = Number(selected.outstandingAmount) || 0;
        setFormData((prev) => ({
          ...prev,
          salesNo: selectedSalesNo,
          buyer: getDisplayBuyerName(selected.buyer) || prev.buyer,
          paymentAmount: balance > 0 ? balance : Number(selected.totalSalesAmount) || prev.paymentAmount,
          remarks: `Payment for sale #${selectedSalesNo}`
        }));
      } else {
        setFormData((prev) => ({ ...prev, salesNo: selectedSalesNo }));
      }
    } else {
      if (selected) {
        const total = Number(selected.totalSalesAmount ?? selected.netAmount) || 0;
        const received = Number(selected.amountReceived) || 0;
        const outstanding = Math.max(0, Math.round((total - received) * 100) / 100);

        setFormData((prev) => ({
          ...prev,
          salesNo: selectedSalesNo,
          buyer: getDisplayBuyerName(selected.buyer) || prev.buyer,
          salesDate: (selected.salesDate || '').slice(0, 10) || prev.salesDate,
          totalSalesAmount: total,
          amountReceived: received,
          outstandingAmount: outstanding,
          paymentStatus: selected.computedStatus || (outstanding === 0 ? 'Paid' : received > 0 ? 'Partially Paid' : 'Pending'),
          paymentMode: selected.paymentMode || prev.paymentMode || 'Bank'
        }));
      } else {
        setFormData((prev) => ({ ...prev, salesNo: selectedSalesNo }));
      }
    }
    if (formErrors.salesNo) setFormErrors((prev) => ({ ...prev, salesNo: '' }));
  };

  // When Buyer changes in modal
  const handleBuyerSelect = (e) => {
    const selectedBuyer = e.target.value;
    const matchingSale = receivables.find(
      (r) => r.buyer === selectedBuyer || getDisplayBuyerName(r.buyer) === selectedBuyer
    );
    if (activeTab === 'payments') {
      if (matchingSale) {
        const balance = Number(matchingSale.outstandingAmount) || 0;
        setFormData((prev) => ({
          ...prev,
          buyer: selectedBuyer,
          salesNo: matchingSale.salesNo,
          paymentAmount: balance > 0 ? balance : Number(matchingSale.totalSalesAmount) || prev.paymentAmount,
          remarks: `Payment for sale #${matchingSale.salesNo}`
        }));
      } else {
        setFormData((prev) => ({ ...prev, buyer: selectedBuyer }));
      }
    } else {
      if (matchingSale) {
        const total = Number(matchingSale.totalSalesAmount ?? matchingSale.netAmount) || 0;
        const received = Number(matchingSale.amountReceived) || 0;
        const outstanding = Math.max(0, Math.round((total - received) * 100) / 100);
        setFormData((prev) => ({
          ...prev,
          buyer: selectedBuyer,
          salesNo: matchingSale.salesNo,
          salesDate: (matchingSale.salesDate || '').slice(0, 10),
          totalSalesAmount: total,
          amountReceived: received,
          outstandingAmount: outstanding,
          paymentStatus: matchingSale.computedStatus,
          paymentMode: matchingSale.paymentMode || prev.paymentMode || 'Bank'
        }));
      } else {
        setFormData((prev) => ({ ...prev, buyer: selectedBuyer }));
      }
    }
    if (formErrors.buyer) setFormErrors((prev) => ({ ...prev, buyer: '' }));
  };

  // Re-calculate Outstanding Amount and Payment Status dynamically when amounts change
  const handleAmountReceivedChange = (e) => {
    const val = e.target.value;
    setFormData((prev) => {
      const total = parseFloat(prev.totalSalesAmount) || 0;
      const rec = parseFloat(val) || 0;
      const out = Math.max(0, Math.round((total - rec) * 100) / 100);

      let status = 'Pending';
      if (rec >= total && total > 0) {
        status = 'Paid';
      } else if (rec > 0) {
        status = 'Partially Paid';
      }

      return {
        ...prev,
        amountReceived: val,
        outstandingAmount: out,
        paymentStatus: status
      };
    });
    if (formErrors.amountReceived) setFormErrors((prev) => ({ ...prev, amountReceived: '' }));
  };

  const handleTotalSalesAmountChange = (e) => {
    const val = e.target.value;
    setFormData((prev) => {
      const total = parseFloat(val) || 0;
      const rec = parseFloat(prev.amountReceived) || 0;
      const out = Math.max(0, Math.round((total - rec) * 100) / 100);

      let status = 'Pending';
      if (rec >= total && total > 0) {
        status = 'Paid';
      } else if (rec > 0) {
        status = 'Partially Paid';
      }

      return {
        ...prev,
        totalSalesAmount: val,
        outstandingAmount: out,
        paymentStatus: status
      };
    });
    if (formErrors.totalSalesAmount) setFormErrors((prev) => ({ ...prev, totalSalesAmount: '' }));
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) setFormErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const validateForm = () => {
    const errors = {};
    if (activeTab === 'payments') {
      if (!formData.paymentDate) errors.paymentDate = t('Payment Date is required.');
      if (!formData.buyer?.trim()) errors.buyer = t('Buyer is required.');
      if (!formData.salesNo?.trim()) errors.salesNo = t('Reference Sales Number is required.');
      const amt = parseFloat(formData.paymentAmount);
      if (isNaN(amt) || amt <= 0) errors.paymentAmount = t('Enter a valid payment amount greater than 0.');
      if (!formData.paymentMode) errors.paymentMode = t('Payment Mode is required.');
    } else {
      if (!formData.buyer?.trim()) errors.buyer = t('Buyer is required.');
      if (!formData.salesNo?.trim()) errors.salesNo = t('Sales Number is required.');
      if (!formData.salesDate) errors.salesDate = t('Sales Date is required.');

      const total = parseFloat(formData.totalSalesAmount);
      if (isNaN(total) || total < 0) errors.totalSalesAmount = t('Enter a valid Total Sales Amount.');

      const rec = parseFloat(formData.amountReceived);
      if (isNaN(rec) || rec < 0) errors.amountReceived = t('Enter a valid Amount Received.');
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSavePayment = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      if (activeTab === 'payments') {
        const finalPaymentNo = formData.paymentNo?.trim() || generateNextPaymentNo();
        const matchedSale = sales.find((s) => s.salesNo === formData.salesNo);
        const buyerNeedle = String(formData.buyer || '').trim().toLowerCase();
        const matchedBuyer = buyers.find(
          (b) =>
            String(b?.buyerName || '').trim().toLowerCase() === buyerNeedle ||
            String(b?.businessName || '').trim().toLowerCase() === buyerNeedle
        );
        await salesService.recordPayment({
          paymentNo: finalPaymentNo,
          paymentDate: formData.paymentDate,
          saleId: matchedSale?.id,
          buyerId: matchedSale?.buyerId || matchedBuyer?.id,
          buyer: formData.buyer,
          salesNo: formData.salesNo,
          paymentAmount: parseFloat(formData.paymentAmount),
          paymentMode: formData.paymentMode || 'Bank',
          referenceNo: formData.referenceNo?.trim() || null,
          remarks: formData.remarks?.trim() || null
        });
        setToast(`Payment voucher #${finalPaymentNo} recorded successfully.`);
      } else {
        await salesService.updateReceivable(formData);
        setToast(`Receivables & payment for ${formData.salesNo} updated.`);
      }
      setPaymentModal(null);
      await loadData();
    } catch (err) {
      setToast(err.friendlyMessage || err.message || 'Failed to save details.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayment = async () => {
    if (!deleteConfirm) return;
    try {
      await salesService.deletePayment(deleteConfirm.id);
      setToast(`Payment voucher #${deleteConfirm.paymentNo} deleted.`);
      setDeleteConfirm(null);
      if (viewPayment?.id === deleteConfirm.id) setViewPayment(null);
      await loadData();
    } catch (err) {
      setToast(err.friendlyMessage || err.message || 'Failed to delete payment.');
    }
  };

  const handleDeleteReceivable = async () => {
    if (!deleteSaleConfirm) return;
    try {
      await salesService.deleteSale(deleteSaleConfirm.id);
      setToast(`Receivable #${deleteSaleConfirm.salesNo} deleted.`);
      setDeleteSaleConfirm(null);
      if (viewSale?.id === deleteSaleConfirm.id) setViewSale(null);
      await loadData();
    } catch (err) {
      setToast(err.friendlyMessage || err.message || 'Failed to delete receivable.');
    }
  };

  const resetFilters = () => {
    setQuery('');
    setBuyerFilter('All');
    setStatusFilter('All');
    setModeFilter('All');
    setDateFilter('');
    setPage(1);
  };

  return (
    <div className="users-page sales-page-container receivables-page-container">
      {/* Title & Header */}
      <div className="users-title-row">
        <div>
          <div className="users-eyebrow">
            {t('SALES')} <span>/</span> {t('PAYMENTS & RECEIVABLES')}
          </div>
          <h1>{t('Payments & Receivables')}</h1>
          <p>{t('Monitor buyer outstanding ledger balances, payment history, and collection reconciliations.')}</p>
        </div>
        <button className="users-add" type="button" onClick={() => openRecordPaymentModal()}>
          <span>＋</span> {t('Record Payment')}
        </button>
      </div>

      {/* KPI Stats Cards */}
      <div className="sales-stats-grid">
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
            <small>{t('TOTAL RECEIVABLES')}</small>
            <strong>{formatCurrency(totalReceivablesInvoiced)}</strong>
            <span>{t('Net invoiced harvest value')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-green">✓</span>
          <div className="sales-stat-info">
            <small>{t('AMOUNT COLLECTED')}</small>
            <strong>{formatCurrency(totalAmountReceived)}</strong>
            <span>{t('Total payments received')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-rose">⏳</span>
          <div className="sales-stat-info">
            <small>{t('OUTSTANDING BALANCE')}</small>
            <strong style={{ color: totalOutstanding > 0 ? '#b91c1c' : '#15803d' }}>
              {formatCurrency(totalOutstanding)}
            </strong>
            <span>{t('Remaining balance due')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-amber">▤</span>
          <div className="sales-stat-info">
            <small>{t('PENDING INVOICES')}</small>
            <strong>{pendingInvoicesCount} {t('Pending')}</strong>
            <span>{t('Awaiting full settlement')}</span>
          </div>
        </article>
      </div>

      {/* View Switcher Tabs */}
      <div className="sales-view-switch">
        <button
          type="button"
          className={activeTab === 'receivables' ? 'selected' : ''}
          onClick={() => setActiveTab('receivables')}
        >
          <span>{t('Receivables & Outstanding Balances')}</span>
          <span className="tab-count">{receivables.length}</span>
        </button>
        <button
          type="button"
          className={activeTab === 'payments' ? 'selected' : ''}
          onClick={() => setActiveTab('payments')}
        >
          <span>{t('Payment History Records')}</span>
          <span className="tab-count">{payments.length}</span>
        </button>
      </div>

      {/* Main Table Panel */}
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
              placeholder={
                activeTab === 'receivables'
                  ? t('Search by Buyer, Sales No, Crop...')
                  : t('Search by Voucher No, Buyer, Sales No, Ref...')
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="sales-toolbar-filters">
            {/* Unified "Filters" Dropdown Button */}
            <div className="sales-filters-dropdown-wrap" ref={filterDropdownRef}>
              <button
                type="button"
                className={`sales-filters-btn ${isFilterOpen ? 'active' : ''} ${activeFiltersCount > 0 ? 'has-active' : ''}`}
                onClick={() => setIsFilterOpen((prev) => !prev)}
                title={activeTab === 'receivables' ? t('Filter by Buyer and Payment Status') : t('Filter by Buyer, Payment Mode and Payment Date')}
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
                      <span>{t('Filters')}</span>
                    </div>
                    {activeFiltersCount > 0 && (
                      <button
                        type="button"
                        className="sales-filters-clear-btn"
                        onClick={() => {
                          setBuyerFilter('All');
                          setStatusFilter('All');
                          setModeFilter('All');
                          setDateFilter('');
                        }}
                      >
                        {t('Clear all')}
                      </button>
                    )}
                  </div>

                  <div className="sales-filters-dropdown-body">
                    {/* Option 1: Buyer */}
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

                    {/* Option 2: Payment Status / Payment Mode & Payment Date */}
                    {activeTab === 'receivables' ? (
                      <div className="sales-filter-group">
                        <label className="sales-filter-group-label">{t('Payment Status')}</label>
                        <select
                          value={statusFilter}
                          onChange={(e) => setStatusFilter(e.target.value)}
                          title={t('Filter by payment status')}
                        >
                          <option value="All">{t('All Payment Statuses')}</option>
                          <option value="Pending">{t('Pending')}</option>
                          <option value="Partially Paid">{t('Partially Paid')}</option>
                          <option value="Paid">{t('Paid')}</option>
                        </select>
                      </div>
                    ) : (
                      <>
                        <div className="sales-filter-group">
                          <label className="sales-filter-group-label">{t('Payment Mode')}</label>
                          <select
                            value={modeFilter}
                            onChange={(e) => setModeFilter(e.target.value)}
                            title={t('Filter by payment mode')}
                          >
                            <option value="All">{t('All Payment Modes')}</option>
                            <option value="Bank">{t('Bank Transfer')}</option>
                            <option value="UPI">{t('UPI')}</option>
                            <option value="Cash">{t('Cash')}</option>
                          </select>
                        </div>

                        <div className="sales-filter-group">
                          <label className="sales-filter-group-label">{t('Payment Date')}</label>
                          <input
                            type="date"
                            value={dateFilter}
                            onChange={(e) => setDateFilter(e.target.value)}
                            title={t('Filter by payment date')}
                          />
                        </div>
                      </>
                    )}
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

        {/* Dynamic Table Content */}
        {activeTab === 'receivables' ? (
          /* TAB 1: RECEIVABLES SECTION */
          <div className="sales-table-wrap receivables-table-wrap">
            <table className="sales-table receivables-main-table">
              <thead>
                <tr>
                  <th>{t('BUYER')}</th>
                  <th>{t('SALES NUMBER')}</th>
                  <th>{t('SALES DATE')}</th>
                  <th>{t('TOTAL SALES AMOUNT')}</th>
                  <th>{t('AMOUNT RECEIVED')}</th>
                  <th>{t('OUTSTANDING AMOUNT')}</th>
                  <th>{t('PAYMENT STATUS')}</th>
                  <th style={{ textAlign: 'center' }}>{t('ACTIONS')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '36px' }}>
                      <div style={{ color: '#64748b', fontSize: '13px' }}>{t('Loading receivables...')}</div>
                    </td>
                  </tr>
                ) : pageRows.length === 0 ? (
                  <tr>
                    <td colSpan="8">
                      <div className="users-empty">
                        <span>⌕</span>
                        <strong>{t('No receivables records found')}</strong>
                        <p>{t('No sales match your search or filter criteria.')}</p>
                        <button type="button" onClick={resetFilters}>
                          {t('Clear Filters')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  pageRows.map((item) => {
                    const isPaid = (item.computedStatus || '').toLowerCase() === 'paid';
                    const isPartial = (item.computedStatus || '').toLowerCase().includes('part');

                    return (
                      <tr key={item.id || item.salesNo}>
                        <td>
                          <strong>{getDisplayBuyerName(item.buyer)}</strong>
                        </td>
                        <td>
                          <span className="sales-code-badge">{item.salesNo}</span>
                        </td>
                        <td>{formatDate(item.salesDate)}</td>
                        <td className="sales-bold-amount">{formatCurrency(item.totalSalesAmount)}</td>
                        <td style={{ color: '#166534', fontWeight: 650 }}>
                          {formatCurrency(item.amountReceived)}
                        </td>
                        <td>
                          <strong style={{ color: item.outstandingAmount > 0 ? '#b91c1c' : '#166534' }}>
                            {formatCurrency(item.outstandingAmount)}
                          </strong>
                        </td>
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
                            <i /> {t(item.computedStatus)}
                          </span>
                        </td>
                        <td>
                          <div className="sales-actions-cell" style={{ justifyContent: 'center' }}>
                            <TableActionMenu
                              items={[
                                { label: t('Edit'), icon: 'edit', onClick: () => openRecordPaymentModal(item) },
                                { label: t('View Sale Details'), icon: 'view', onClick: () => setViewSale(item) },
                                { label: t('Delete'), icon: 'delete', danger: true, onClick: () => setDeleteSaleConfirm(item) },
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
        ) : (
          /* TAB 2: PAYMENTS SECTION */
          <div className="sales-table-wrap receivables-table-wrap">
            <table className="sales-table payments-history-table">
              <thead>
                <tr>
                  <th>{t('PAYMENT NUMBER')}</th>
                  <th>{t('PAYMENT DATE')}</th>
                  <th>{t('BUYER')}</th>
                  <th>{t('REFERENCE SALES NO')}</th>
                  <th>{t('PAYMENT AMOUNT')}</th>
                  <th>{t('PAYMENT MODE')}</th>
                  <th>{t('REFERENCE NO')}</th>
                  <th>{t('REMARKS')}</th>
                  <th style={{ textAlign: 'center' }}>{t('ACTIONS')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '36px' }}>
                      <div style={{ color: '#64748b', fontSize: '13px' }}>{t('Loading payment vouchers...')}</div>
                    </td>
                  </tr>
                ) : pageRows.length === 0 ? (
                  <tr>
                    <td colSpan="9">
                      <div className="users-empty">
                        <span>⌕</span>
                        <strong>{t('No payment vouchers found')}</strong>
                        <p>{t('Record a payment or adjust your search filters.')}</p>
                        <button type="button" onClick={resetFilters}>
                          {t('Clear Filters')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  pageRows.map((payment) => (
                    <tr key={payment.id || payment.paymentNo}>
                      <td>
                        <span className="sales-code-badge">{payment.paymentNo}</span>
                      </td>
                      <td>{formatDate(payment.paymentDate)}</td>
                      <td>
                        <strong>{getDisplayBuyerName(payment.buyer)}</strong>
                      </td>
                      <td>
                        <span
                          className="sales-code-badge"
                          style={{ cursor: 'pointer', background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0' }}
                          title="Click to view related sale"
                          onClick={() => {
                            const foundSale = sales.find((s) => s.salesNo === payment.salesNo);
                            if (foundSale) setViewSale(foundSale);
                          }}
                        >
                          {payment.salesNo}
                        </span>
                      </td>
                      <td className="sales-bold-amount" style={{ color: '#166534' }}>
                        {formatCurrency(payment.paymentAmount)}
                      </td>
                      <td>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: '12px',
                            fontSize: '10.5px',
                            fontWeight: 650,
                            background:
                              payment.paymentMode === 'UPI'
                                ? '#eff6ff'
                                : payment.paymentMode === 'Cash'
                                ? '#fefce8'
                                : '#f0fdf4',
                            color:
                              payment.paymentMode === 'UPI'
                                ? '#1d4ed8'
                                : payment.paymentMode === 'Cash'
                                ? '#854d0e'
                                : '#15803d',
                            border: '1px solid currentColor'
                          }}
                        >
                          {t(payment.paymentMode || 'Bank')}
                        </span>
                      </td>
                      <td>
                        {payment.referenceNo ? (
                          <code style={{ fontSize: '11px', background: '#f8fafc', padding: '2px 5px', borderRadius: '4px' }}>
                            {payment.referenceNo}
                          </code>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td title={payment.remarks}>
                        {payment.remarks || '—'}
                      </td>
                      <td>
                        <div className="sales-actions-cell" style={{ justifyContent: 'center' }}>
                          <TableActionMenu
                            items={[
                              { label: t('View Voucher Slip'), icon: 'view', onClick: () => setViewPayment(payment) },
                              { label: t('Delete Voucher'), icon: 'delete', danger: true, onClick: () => setDeleteConfirm(payment) },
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
        )}

        {/* Footer & Pagination */}
        <div className="users-table-footer">
          <span>
            {t('Showing')} <strong>{totalRecords ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, totalRecords)}</strong> {t('of')} <strong>{totalRecords}</strong> {activeTab === 'receivables' ? t('sales balances') : t('payment vouchers')}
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

      {/* RECORD PAYMENT / RECEIVABLE MODAL — EXACT SCREEN FIELDS */}
      {paymentModal && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setPaymentModal(null)}
        >
          <form className="user-modal sales-modal-large" style={{ maxWidth: '620px' }} onSubmit={handleSavePayment}>
            {activeTab === 'payments' ? (
              /* TAB 2: EXACT PAYMENT HISTORY RECORDS SCREEN COLUMNS ONLY */
              <>
                <header className="modal-header">
                  <div>
                    <span>{t('SALES / RECORD PAYMENT')}</span>
                    <h2>{t('Record Payment')}</h2>
                    <p>{t('Fields match the screen columns: Payment Number, Payment Date, Buyer, Reference Sales No, Payment Amount, Payment Mode, Reference No, Remarks.')}</p>
                  </div>
                  <button
                    type="button"
                    className="modal-close"
                    onClick={() => setPaymentModal(null)}
                  >
                    ×
                  </button>
                </header>

                <div className="modal-body" style={{ padding: 0 }}>
                  <div className="sales-form-section">
                    {/* 1. Payment Number & 2. Payment Date */}
                    <div className="sales-form-grid-2">
                      <label>
                        {t('Payment Number')}
                        <input
                          type="text"
                          name="paymentNo"
                          value={formData.paymentNo || ''}
                          onChange={handleFormChange}
                          placeholder={t('e.g. SPAY-2026-002')}
                        />
                      </label>

                      <label>
                        {t('Payment Date')} *
                        <input
                          type="date"
                          name="paymentDate"
                          value={formData.paymentDate || ''}
                          onChange={handleFormChange}
                          required
                        />
                        {formErrors.paymentDate && <small className="field-error">{formErrors.paymentDate}</small>}
                      </label>
                    </div>

                    {/* 3. Buyer & 4. Reference Sales No */}
                    <div className="sales-form-grid-2" style={{ marginTop: '10px' }}>
                      <label>
                        {t('Buyer')} *
                        <ComboInput
                          name="buyer"
                          value={formData.buyer || ''}
                          onChange={handleBuyerSelect}
                          options={buyerOptions}
                          placeholder={t('Select or enter Buyer')}
                          required
                        />
                        {formErrors.buyer && <small className="field-error">{formErrors.buyer}</small>}
                      </label>

                      <label>
                        {t('Reference Sales No')} *
                        <ComboInput
                          name="salesNo"
                          value={formData.salesNo || ''}
                          onChange={handleSaleSelect}
                          options={paymentSalesNoOptions}
                          placeholder={t('Select or enter Reference Sales No')}
                          required
                        />
                        {formErrors.salesNo && <small className="field-error">{formErrors.salesNo}</small>}
                      </label>
                    </div>

                    {/* 5. Payment Amount & 6. Payment Mode */}
                    <div className="sales-form-grid-2" style={{ marginTop: '10px' }}>
                      <label>
                        {t('Payment Amount (₹)')} *
                        <input
                          type="number"
                          name="paymentAmount"
                          step="any"
                          min="0.01"
                          placeholder={t('Enter payment amount')}
                          value={formData.paymentAmount ?? ''}
                          onChange={handleFormChange}
                          required
                        />
                        {formErrors.paymentAmount && <small className="field-error">{formErrors.paymentAmount}</small>}
                      </label>

                      <label>
                        {t('Payment Mode')} *
                        <select
                          name="paymentMode"
                          value={formData.paymentMode || 'Bank'}
                          onChange={handleFormChange}
                          required
                        >
                          <option value="Bank">{t('Bank Transfer')}</option>
                          <option value="UPI">{t('UPI')}</option>
                          <option value="Cash">{t('Cash')}</option>
                        </select>
                        {formErrors.paymentMode && <small className="field-error">{formErrors.paymentMode}</small>}
                      </label>
                    </div>

                    {/* 7. Reference No & 8. Remarks */}
                    <div className="sales-form-grid-2" style={{ marginTop: '10px' }}>
                      <label>
                        {t('Reference No')}
                        <input
                          type="text"
                          name="referenceNo"
                          placeholder={t('UTR / Cheque No')}
                          value={formData.referenceNo || ''}
                          onChange={handleFormChange}
                        />
                      </label>

                      <label>
                        {t('Remarks')}
                        <input
                          type="text"
                          name="remarks"
                          placeholder={t('Payment remarks')}
                          value={formData.remarks || ''}
                          onChange={handleFormChange}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <footer className="modal-footer">
                  <span style={{ fontSize: '13px', color: '#475569', fontWeight: 600 }}>
                    {formData.paymentAmount ? `${t('Payment Amount:')} ${formatCurrency(formData.paymentAmount)}` : ''}
                  </span>
                  <div>
                    <button type="button" onClick={() => setPaymentModal(null)}>
                      {t('Cancel')}
                    </button>
                    <button className="save-button" type="submit" disabled={saving}>
                      {saving ? t('Saving...') : t('Record Payment')}
                    </button>
                  </div>
                </footer>
              </>
            ) : (
              /* TAB 1: EXACT RECEIVABLES SCREEN COLUMNS ONLY */
              <>
                <header className="modal-header">
                  <div>
                    <span>{t('SALES / RECORD PAYMENT')}</span>
                    <h2>{t('Record Payment & Receivable Details')}</h2>
                    <p>{t('Fields match the screen columns: Buyer, Sales No, Sales Date, Total Sales Amount, Amount Received, Outstanding Amount, and Payment Status.')}</p>
                  </div>
                  <button
                    type="button"
                    className="modal-close"
                    onClick={() => setPaymentModal(null)}
                  >
                    ×
                  </button>
                </header>

                <div className="modal-body" style={{ padding: 0 }}>
                  <div className="sales-form-section">
                    {/* 1. Buyer & 2. Sales Number */}
                    <div className="sales-form-grid-2">
                      <label>
                        {t('Buyer')} *
                        <ComboInput
                          name="buyer"
                          value={formData.buyer || ''}
                          onChange={handleBuyerSelect}
                          options={buyerOptions}
                          placeholder={t('Select or enter Buyer')}
                          required
                        />
                        {formErrors.buyer && <small className="field-error">{formErrors.buyer}</small>}
                      </label>

                      <label>
                        {t('Sales Number')} *
                        <ComboInput
                          name="salesNo"
                          value={formData.salesNo || ''}
                          onChange={handleSaleSelect}
                          options={receivableSalesNoOptions}
                          placeholder={t('Select or enter Sales Number')}
                          required
                        />
                        {formErrors.salesNo && <small className="field-error">{formErrors.salesNo}</small>}
                      </label>
                    </div>

                    {/* 3. Sales Date & 4. Total Sales Amount */}
                    <div className="sales-form-grid-2" style={{ marginTop: '10px' }}>
                      <label>
                        {t('Sales Date')} *
                        <input
                          type="date"
                          name="salesDate"
                          value={formData.salesDate || ''}
                          onChange={handleFormChange}
                          required
                        />
                        {formErrors.salesDate && <small className="field-error">{formErrors.salesDate}</small>}
                      </label>

                      <label>
                        {t('Total Sales Amount (₹)')} *
                        <input
                          type="number"
                          name="totalSalesAmount"
                          step="any"
                          min="0"
                          placeholder={t('e.g. 220000')}
                          value={formData.totalSalesAmount ?? ''}
                          onChange={handleTotalSalesAmountChange}
                          required
                        />
                        {formErrors.totalSalesAmount && <small className="field-error">{formErrors.totalSalesAmount}</small>}
                      </label>
                    </div>

                    {/* 5. Amount Received & 6. Outstanding Amount */}
                    <div className="sales-form-grid-2" style={{ marginTop: '10px' }}>
                      <label>
                        {t('Amount Received (₹)')} *
                        <input
                          type="number"
                          name="amountReceived"
                          step="any"
                          min="0"
                          placeholder={t('Enter amount received')}
                          value={formData.amountReceived ?? ''}
                          onChange={handleAmountReceivedChange}
                          required
                        />
                        {formErrors.amountReceived && <small className="field-error">{formErrors.amountReceived}</small>}
                      </label>

                      <label>
                        {t('Outstanding Amount (₹)')}
                        <input
                          type="number"
                          name="outstandingAmount"
                          value={formData.outstandingAmount ?? ''}
                          readOnly
                          style={{
                            background: '#f8fafc',
                            fontWeight: 750,
                            color: Number(formData.outstandingAmount) > 0 ? '#b91c1c' : '#15803d'
                          }}
                          title={t('Auto-calculated: Total Sales Amount − Amount Received')}
                        />
                      </label>
                    </div>

                    {/* 7. Payment Status */}
                    <div style={{ marginTop: '10px' }}>
                      <label>
                        {t('Payment Status')} *
                        <select
                          name="paymentStatus"
                          value={formData.paymentStatus || 'Pending'}
                          onChange={handleFormChange}
                          required
                        >
                          <option value="Paid">{t('Paid')}</option>
                          <option value="Partially Paid">{t('Partially Paid')}</option>
                          <option value="Pending">{t('Pending')}</option>
                        </select>
                      </label>
                    </div>
                  </div>
                </div>

                <footer className="modal-footer">
                  <span>
                    {t('Outstanding Amount')} = {formatCurrency(formData.totalSalesAmount || 0)} − {formatCurrency(formData.amountReceived || 0)} = {formatCurrency(formData.outstandingAmount || 0)}
                  </span>
                  <div>
                    <button type="button" onClick={() => setPaymentModal(null)}>
                      {t('Cancel')}
                    </button>
                    <button className="save-button" type="submit" disabled={saving}>
                      {saving ? t('Saving...') : t('Record Payment')}
                    </button>
                  </div>
                </footer>
              </>
            )}
          </form>
        </div>
      )}

      {/* VIEW PAYMENT VOUCHER MODAL */}
      {viewPayment && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setViewPayment(null)}
        >
          <div className="user-modal sales-modal-large" style={{ maxWidth: '540px' }}>
            <header className="modal-header">
              <div>
                <span>{t('SALES / PAYMENT RECEIPT VOUCHER')}</span>
                <h2>{t('Voucher')} #{viewPayment.paymentNo}</h2>
                <p>{t('Recorded cash/bank collection receipt voucher.')}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setViewPayment(null)}
              >
                ×
              </button>
            </header>

            <div className="modal-body" style={{ padding: 0 }}>
              <div className="sales-detail-card">
                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('VOUCHER NO')}</small>
                    <span className="sales-code-badge">{viewPayment.paymentNo}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('PAYMENT DATE')}</small>
                    <span>{formatDate(viewPayment.paymentDate)}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('PAYMENT MODE')}</small>
                    <strong style={{ color: '#2563eb' }}>{viewPayment.paymentMode}</strong>
                  </div>
                </div>

                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('BUYER / PAYEE')}</small>
                    <strong>{getDisplayBuyerName(viewPayment.buyer)}</strong>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('REFERENCE SALE')}</small>
                    <span className="sales-code-badge">{viewPayment.salesNo}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('AMOUNT RECEIVED')}</small>
                    <strong style={{ color: '#15803d', fontSize: '18px' }}>
                      {formatCurrency(viewPayment.paymentAmount)}
                    </strong>
                  </div>
                </div>

                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('TRANSACTION / UTR NO')}</small>
                    <code>{viewPayment.referenceNo || '—'}</code>
                  </div>
                  <div className="sales-detail-item" style={{ gridColumn: 'span 2' }}>
                    <small>{t('REMARKS')}</small>
                    <span>{viewPayment.remarks || t('None')}</span>
                  </div>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('Collection Receipt')}</span>
              <div>
                <button type="button" onClick={() => setViewPayment(null)}>
                  {t('Close')}
                </button>
                <button
                  type="button"
                  className="save-button"
                  onClick={() => {
                    const foundSale = sales.find((s) => s.salesNo === viewPayment.salesNo);
                    if (foundSale) {
                      setViewPayment(null);
                      setViewSale(foundSale);
                    }
                  }}
                >
                  {t('View Related Sale')}
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* VIEW SALE MODAL */}
      {viewSale && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setViewSale(null)}
        >
          <div className="user-modal sales-modal-large" style={{ maxWidth: '620px' }}>
            <header className="modal-header">
              <div>
                <span>{t('SALES / SALE DETAILS')}</span>
                <h2>{t('Sale')} #{viewSale.salesNo}</h2>
                <p>{t('Complete sales invoice details and collection status.')}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setViewSale(null)}
              >
                ×
              </button>
            </header>

            <div className="modal-body" style={{ padding: 0 }}>
              <div className="sales-detail-card">
                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('SALES NO')}</small>
                    <span className="sales-code-badge">{viewSale.salesNo}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('DATE')}</small>
                    <span>{formatDate(viewSale.salesDate)}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('BUYER')}</small>
                    <strong>{getDisplayBuyerName(viewSale.buyer)}</strong>
                  </div>
                </div>

                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('CROP')}</small>
                    <span className="sales-crop-pill">{viewSale.crop}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('QUANTITY & RATE')}</small>
                    <span>
                      {(Number(viewSale.quantity) || 0).toLocaleString('en-IN')} {viewSale.unit} @ {formatCurrency(viewSale.rate)}
                    </span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('NET INVOICE VALUE')}</small>
                    <strong style={{ color: '#15803d', fontSize: '16px' }}>
                      {formatCurrency(viewSale.netAmount)}
                    </strong>
                  </div>
                </div>

                <div className="sales-detail-row" style={{ background: '#f8fafc', padding: '10px' }}>
                  <div className="sales-detail-item">
                    <small>{t('GROSS AMOUNT')}</small>
                    <span>{formatCurrency(viewSale.grossAmount)}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('COMMISSION')}</small>
                    <span>− {formatCurrency(viewSale.commission || 0)}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('TRANSPORT')}</small>
                    <span>− {formatCurrency(viewSale.transport || 0)}</span>
                  </div>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('View-only details')}</span>
              <div>
                <button type="button" onClick={() => setViewSale(null)}>
                  {t('Close')}
                </button>
                <button
                  type="button"
                  className="save-button"
                  onClick={() => {
                    const target = viewSale;
                    setViewSale(null);
                    openRecordPaymentModal(target);
                  }}
                >
                  {t('Record Payment For This Sale')}
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirm && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setDeleteConfirm(null)}
        >
          <div className="sales-delete-modal">
            <span className="sales-delete-icon">⚠️</span>
            <h3>{t('Delete Payment Voucher?')}</h3>
            <p>
              {t('Are you sure you want to delete payment voucher')} <strong>#{deleteConfirm.paymentNo}</strong> {t('for')} <strong>{getDisplayBuyerName(deleteConfirm.buyer)}</strong> ({formatCurrency(deleteConfirm.paymentAmount)})?
              <br />
              <span style={{ fontSize: '11px', color: '#b91c1c' }}>
                {t('The outstanding balance for sale')} #{deleteConfirm.salesNo} {t('will be restored automatically.')}
              </span>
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
                onClick={handleDeletePayment}
              >
                {t('Yes, Delete Payment')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE RECEIVABLE CONFIRMATION MODAL */}
      {deleteSaleConfirm && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setDeleteSaleConfirm(null)}
        >
          <div className="sales-delete-modal">
            <span className="sales-delete-icon">⚠️</span>
            <h3>{t('Delete Receivable Record?')}</h3>
            <p>
              {t('Are you sure you want to delete receivable')} <strong>#{deleteSaleConfirm.salesNo}</strong> {t('for')} <strong>{getDisplayBuyerName(deleteSaleConfirm.buyer)}</strong> ({formatCurrency(deleteSaleConfirm.totalSalesAmount)})?
            </p>
            <div className="sales-delete-actions">
              <button
                type="button"
                className="sales-delete-cancel"
                onClick={() => setDeleteSaleConfirm(null)}
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                className="sales-delete-confirm"
                onClick={handleDeleteReceivable}
              >
                {t('Yes, Delete Receivable')}
              </button>
            </div>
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
