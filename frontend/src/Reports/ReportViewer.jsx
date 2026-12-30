import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Filter,
  RotateCcw,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  CalendarDays,
  CalendarRange,
  ChartNoAxesCombined,
  ArrowLeftRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  Wheat,
  MapPin,
  Ruler,
  Users,
  Tractor,
  Boxes,
  ClipboardList,
  ShoppingCart,
  PackageMinus,
  TriangleAlert,
  AlertCircle,
  IndianRupee,
  Sprout,
  Package
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { getReportById } from './reportsCatalog';
import { fetchReportData, exportReportToCSV, formatINR, formatDate, getTodayIST, generateSampleRows } from './reportsService';
import { printDailyIncomeReport } from './printReportHelper';
import {
  buildAppliedFilterPills,
  formatTimestampDDMMYYYY,
  isFullDateColumn
} from './reportDateUtils.js';
import { useLocalization } from '../LocalizationContext.jsx';
import SaveToast from '../components/SaveToast';
import DatePickerInput from '../components/DatePickerInput.jsx';
import './reports.css';

const ICON_MAP = {
  IndianRupee,
  Sprout,
  Package,
  TrendingUp,
  TrendingDown,
  CalendarDays,
  CalendarRange,
  ChartNoAxesCombined,
  ArrowLeftRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  Wheat,
  MapPin,
  Ruler,
  Users,
  Tractor,
  Boxes,
  ClipboardList,
  ShoppingCart,
  PackageMinus,
  TriangleAlert
};

const getDefaultAllDatesState = (meta) => {
  const next = {};
  (meta?.filterConfig || []).forEach((cfg) => {
    if (cfg.allowAllDates) {
      next[cfg.key] = !meta?.defaultFilters?.[cfg.key];
    }
  });
  return next;
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function ReportViewer({
  reportId,
  onBackToReports,
  onNavigateHome
}) {
  const { t } = useLocalization();
  const reportMeta = getReportById(reportId);
  const [filters, setFilters] = useState(() => ({ ...(reportMeta?.defaultFilters || {}) }));
  const [appliedFilters, setAppliedFilters] = useState(() => ({ ...(reportMeta?.defaultFilters || {}) }));
  const [allDatesState, setAllDatesState] = useState(() => getDefaultAllDatesState(reportMeta));
  const [dateErrors, setDateErrors] = useState({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState(null);
  const [saveToast, setSaveToast] = useState(null);

  // Stale request & abort controller tracking
  const requestIdRef = useRef(0);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    const meta = getReportById(reportId);
    const defaults = { ...(meta?.defaultFilters || {}) };
    setFilters(defaults);
    setAppliedFilters(defaults);
    setAllDatesState(getDefaultAllDatesState(meta));
    setDateErrors({});
    setPage(1);
    setError(null);
    setReportData(null);
  }, [reportId]);

  const loadData = useCallback(async () => {
    if (!reportMeta) return;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const currentRequestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const data = await fetchReportData(
        reportMeta.id,
        appliedFilters,
        { page, pageSize },
        controller.signal
      );

      // Prevent race conditions where an older response arrives later
      if (currentRequestId === requestIdRef.current) {
        setReportData(data);
        setLoading(false);
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      if (currentRequestId === requestIdRef.current) {
        console.error(`[ReportViewer] Request error for ${reportMeta.id}:`, err);
        const isDevPreviewEnabled = Boolean(
          appliedFilters?.useDevSample ||
          (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ENABLE_DEV_SAMPLE === 'true') ||
          (typeof window !== 'undefined' && (
            window.sessionStorage?.getItem('agriman_dev_sample') === 'true' ||
            window.localStorage?.getItem('agriman_dev_sample') === 'true'
          ))
        );

        if (isDevPreviewEnabled) {
          const sampleRows = generateSampleRows(reportMeta.id, appliedFilters);
          setReportData({
            reportId: reportMeta.id,
            reportName: reportMeta.name,
            columns: reportMeta.columns,
            summaryCards: [
              { label: 'Total Records', value: String(sampleRows.length), hint: 'Development sample preview' },
              { label: 'Backend Status', value: 'Reconnecting...', hint: 'Offline fallback active' }
            ],
            rows: sampleRows.slice(0, pageSize),
            allFilteredRows: sampleRows,
            totalCount: sampleRows.length,
            page: 1,
            pageSize,
            totalPages: Math.ceil(sampleRows.length / pageSize) || 1,
            isAuthoritativeBackend: false,
            backendNotice: `Offline preview: ${err.friendlyMessage || err.message || 'Connecting to backend API...'}`
          });
          setError(null);
        } else {
          const statusPart = err.statusCode ? `HTTP ${err.statusCode}` : '';
          const detailMsg = err.response?.data?.message;
          const baseMsg = err.friendlyMessage || err.message || 'Failed to fetch report records from server.';
          const fullMsg = detailMsg && detailMsg !== baseMsg
            ? `${statusPart ? statusPart + ' — ' : ''}${baseMsg}: ${detailMsg}`
            : `${statusPart ? statusPart + ' — ' : ''}${baseMsg}`;
          setError(fullMsg);
          setReportData(null);
        }
        setLoading(false);
      }
    }
  }, [reportMeta, appliedFilters, page, pageSize]);

  useEffect(() => {
    loadData();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [loadData]);

  const validateDateFilters = (targetFilters, targetAllDates) => {
    const nextErrors = {};
    let firstInvalidKey = null;
    (reportMeta?.filterConfig || []).forEach((cfg) => {
      if (cfg.allowAllDates && !targetAllDates[cfg.key]) {
        const val = String(targetFilters[cfg.key] || '').trim();
        if (!ISO_DATE_RE.test(val)) {
          nextErrors[cfg.key] = t('Please select a valid date (DD/MM/YYYY) or turn All Dates ON.');
          if (!firstInvalidKey) firstInvalidKey = cfg.key;
        } else if (cfg.maxToday && val > getTodayIST()) {
          nextErrors[cfg.key] = t('Date cannot be in the future.');
          if (!firstInvalidKey) firstInvalidKey = cfg.key;
        }
      }
    });
    return { valid: Object.keys(nextErrors).length === 0, errors: nextErrors, firstInvalidKey };
  };

  const handleToggleAllDates = (cfg) => {
    const nextIsOn = !allDatesState[cfg.key];
    const nextAllDates = { ...allDatesState, [cfg.key]: nextIsOn };
    setAllDatesState(nextAllDates);
    setDateErrors((prev) => {
      if (!prev[cfg.key]) return prev;
      const copy = { ...prev };
      delete copy[cfg.key];
      return copy;
    });

    if (nextIsOn) {
      // ON: clear date restriction and disable date picker; auto-apply if configured
      const nextFilters = { ...filters, [cfg.key]: '' };
      setFilters(nextFilters);
      if (cfg.autoApplyOnChange) {
        const check = validateDateFilters(nextFilters, nextAllDates);
        if (check.valid) {
          setPage(1);
          setAppliedFilters(nextFilters);
        }
      }
    }
    // OFF: enable date picker with DD/MM/YYYY placeholder until a valid date is selected
  };

  const handleFilterChange = (key, value, autoApply = false) => {
    const next = { ...filters, [key]: value };
    setFilters(next);

    const cfg = (reportMeta?.filterConfig || []).find((f) => f.key === key);
    if (cfg?.allowAllDates) {
      const isOff = !allDatesState[key];
      if (ISO_DATE_RE.test(String(value || ''))) {
        setDateErrors((prev) => {
          if (!prev[key]) return prev;
          const copy = { ...prev };
          delete copy[key];
          return copy;
        });
      }
      if (autoApply) {
        if (isOff && !ISO_DATE_RE.test(String(value || ''))) {
          return;
        }
        const check = validateDateFilters(next, allDatesState);
        if (!check.valid) {
          setDateErrors(check.errors);
          return;
        }
        setPage(1);
        setAppliedFilters(next);
      }
      return;
    }

    if (autoApply) {
      if (key === 'date' && value && !ISO_DATE_RE.test(value)) {
        return;
      }
      const check = validateDateFilters(next, allDatesState);
      if (!check.valid) {
        setDateErrors(check.errors);
        return;
      }
      setPage(1);
      setAppliedFilters(next);
    }
  };

  const handleApplyFilters = (e) => {
    if (e) e.preventDefault();
    const check = validateDateFilters(filters, allDatesState);
    if (!check.valid) {
      setDateErrors(check.errors);
      if (check.firstInvalidKey && typeof document !== 'undefined') {
        document.getElementById(`filter-${check.firstInvalidKey}`)?.focus();
      }
      return;
    }
    setDateErrors({});
    setPage(1);
    setAppliedFilters({ ...filters });
  };

  const handleResetFilters = () => {
    const defaultVals = { ...(reportMeta?.defaultFilters || {}) };
    if (reportMeta?.id === 'daily-income') {
      defaultVals.date = getTodayIST();
    }
    setFilters(defaultVals);
    setAppliedFilters(defaultVals);
    setAllDatesState(getDefaultAllDatesState(reportMeta));
    setDateErrors({});
    setPage(1);
    setExportFeedback(null);
  };

  const handleExport = () => {
    setExportFeedback(null);
    const rowsToExport = reportData?.allFilteredRows || reportData?.rows || [];

    if (!rowsToExport || rowsToExport.length === 0) {
      setExportFeedback({
        type: 'warning',
        message: 'No records available to export for the applied filters.'
      });
      setTimeout(() => setExportFeedback(null), 4000);
      return;
    }

    try {
      setIsExporting(true);
      const datePart = appliedFilters.date || getTodayIST();
      const exportFilename = `${reportMeta.id}-${datePart}.csv`;

      exportReportToCSV(
        reportMeta.name,
        reportData?.columns || reportMeta.columns,
        rowsToExport,
        exportFilename
      );

      setExportFeedback({
        type: 'success',
        message: `Successfully exported ${rowsToExport.length} records to ${exportFilename}`
      });
      setTimeout(() => setExportFeedback(null), 4000);
    } catch (err) {
      console.error('Export CSV failed:', err);
      setExportFeedback({
        type: 'error',
        message: 'Failed to generate CSV export. Please try again.'
      });
      setTimeout(() => setExportFeedback(null), 5000);
    } finally {
      setIsExporting(false);
    }
  };

  const getEmptyStateCopy = (meta) => {
    if (!meta) {
      return {
        title: 'No Records Found',
        message: 'No matching entries were found for the selected filters.'
      };
    }
    switch (meta.id) {
      case 'daily-income':
        return {
          title: 'No Daily Income Records Found',
          message: 'No crop sales or farm income receipts matched your selected date, farm, crop, or payment mode filters.'
        };
      case 'daily-expense':
        return {
          title: 'No Daily Expense Records Found',
          message: 'No expense vouchers, wages, or input purchases matched your selected date, farm, category, or payment mode.'
        };
      case 'receivables':
        return {
          title: 'No Outstanding Receivables Found',
          message: 'No pending, partially paid, or overdue buyer invoices matched your selected filters.'
        };
      case 'payables':
        return {
          title: 'No Outstanding Payables Found',
          message: 'No supplier bills, wages, or pending payables matched your selected filters.'
        };
      case 'low-stock':
        return {
          title: 'No Low Stock Alerts',
          message: 'All products matching these filters are currently above their configured minimum reorder level.'
        };
      default:
        return {
          title: `No ${meta.name} Records Found`,
          message: `No matching ${meta.name.toLowerCase()} entries were found for the selected filters. Adjust filters or reset to defaults.`
        };
    }
  };

  const handlePrint = () => {
    if (loading || error || !reportData) return;
    const showPrintClosedToast = () => {
      setSaveToast({
        id: Date.now(),
        title: 'Print preview closed.',
        message: `${reportMeta.name} print dialog closed.`
      });
    };

    try {
      const rowsToPrint = reportData?.allFilteredRows || reportData?.rows || [];
      const totalAmount = rowsToPrint.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      const cashAmount = rowsToPrint.reduce((sum, r) => sum + (Number(r.cashReceivedAmount) || 0), 0);
      const bankAmount = rowsToPrint.reduce((sum, r) => sum + (Number(r.bankReceivedAmount) || 0), 0);
      const txnCount = rowsToPrint.length;

      printDailyIncomeReport({
        reportMeta,
        columns: reportData?.columns || reportMeta.columns,
        rowMode: reportData?.rowMode,
        appliedFilters,
        rows: rowsToPrint,
        totalAmount,
        cashAmount,
        bankAmount,
        txnCount,
        summaryCards: reportData?.summaryCards || [],
        onAfterPrint: showPrintClosedToast
      });
    } catch (err) {
      console.error('Print dialog error:', err);
      try {
        window.addEventListener('afterprint', showPrintClosedToast, { once: true });
        window.print();
      } catch {
        window.removeEventListener('afterprint', showPrintClosedToast);
        setExportFeedback({
          type: 'error',
          message: 'Printing is unavailable or blocked by browser settings.'
        });
        setTimeout(() => setExportFeedback(null), 4000);
      }
    }
  };

  if (!reportMeta) {
    return (
      <div className="rpt-container">
        <div className="rpt-error-box">
          <AlertCircle size={24} />
          <h2>{t('Report Not Found')}</h2>
          <p>{t('The requested report ID')} &quot;{reportId}&quot; {t('does not exist in the catalog.')}</p>
          <button type="button" className="rpt-btn-primary" onClick={onBackToReports}>
            {t('Return to Reports')}
          </button>
        </div>
      </div>
    );
  }

  const ReportIcon = ICON_MAP[reportMeta.iconName] || ChartNoAxesCombined;
  const columns = reportData?.columns || reportMeta.columns || [];
  const rows = reportData?.rows || [];
  const summaryCards = reportData?.summaryCards || [];
  const totalCount = reportData?.totalCount || 0;
  const totalPages = reportData?.totalPages || 1;

  const printRows = reportData?.allFilteredRows || reportData?.rows || [];
  const isDailyIncome = reportMeta?.id === 'daily-income' && reportData?.rowMode !== 'aggregate';
  const printTotalAmount = printRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const printCashAmount = printRows.reduce((sum, r) => sum + (Number(r.cashReceivedAmount) || 0), 0);
  const printBankAmount = printRows.reduce((sum, r) => sum + (Number(r.bankReceivedAmount) || 0), 0);
  const printTxnCount = printRows.length;
  const emptyStateCopy = getEmptyStateCopy(reportMeta);
  const appliedFilterPills = buildAppliedFilterPills(reportMeta, appliedFilters, t);
  const hasRangeFilter = Boolean(
    reportMeta?.filterConfig?.some((cfg) => cfg.key === 'fromDate' || cfg.key === 'toDate') ||
    appliedFilters.fromDate ||
    appliedFilters.toDate
  );
  const printDateHeaderLabel = hasRangeFilter ? 'Period:' : 'Transaction Date:';
  const printDateHeaderValue = hasRangeFilter
    ? (appliedFilters.fromDate || appliedFilters.toDate
        ? `${appliedFilters.fromDate ? formatDate(appliedFilters.fromDate) : 'Start'} – ${appliedFilters.toDate ? formatDate(appliedFilters.toDate) : 'Present'}`
        : 'All Dates')
    : (appliedFilters.date ? formatDate(appliedFilters.date) : 'All Dates');

  return (
    <div className="rpt-container">
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── SCREEN VIEW (Interactive workspace view, hidden during print) ─ */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <div className="rpt-screen-view">
        {/* ── 1. Top Breadcrumb ─────────────────────────────────────────────── */}
        <nav className="rpt-breadcrumb" aria-label={t('Breadcrumb')}>
        <button
          type="button"
          className="rpt-breadcrumb-link"
          onClick={onNavigateHome}
        >
          {t('Home')}
        </button>
        <span className="rpt-breadcrumb-sep">/</span>
        <button
          type="button"
          className="rpt-breadcrumb-link"
          onClick={onBackToReports}
        >
          {t('Reports')}
        </button>
        <span className="rpt-breadcrumb-sep">/</span>
        <span className="rpt-breadcrumb-current" aria-current="page">
          {t(reportMeta.name)}
        </span>
      </nav>

      {/* ── 2. Report Title & Back Navigation Header ─────────────────────── */}
      <div className="rpt-view-head">
        <div className="rpt-view-head-main">
          <button
            type="button"
            className="rpt-btn-back"
            onClick={onBackToReports}
            aria-label={t('Back to Reports Hub')}
          >
            <ArrowLeft size={16} strokeWidth={2} />
            <span>{t('Back to Reports')}</span>
          </button>

          <div className="rpt-title-wrap">
            <div className={`rpt-title-icon-badge ${reportMeta.category}`}>
              <ReportIcon size={22} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <h1 className="rpt-view-title">{t(reportMeta.name)}</h1>
              <p className="rpt-view-subtitle">{t(reportMeta.description)}</p>
            </div>
          </div>
        </div>

        <div className="rpt-head-actions">
          <button
            type="button"
            className="rpt-btn-export"
            onClick={handleExport}
            disabled={loading || isExporting || Boolean(error) || !reportData}
            title={t('Download CSV report for applied filters')}
          >
            <Download size={16} strokeWidth={2} aria-hidden="true" />
            <span>{isExporting ? t('Exporting...') : t('Export CSV')}</span>
          </button>
          <button
            type="button"
            className="rpt-btn-print"
            onClick={handlePrint}
            disabled={loading || Boolean(error) || !reportData}
            title={t('Print report document')}
          >
            <Printer size={16} strokeWidth={2} aria-hidden="true" />
            <span>{t('Print')}</span>
          </button>
        </div>
      </div>

      {/* ── Feedback Banner ──────────────────────────────────────────────── */}
      {exportFeedback && (
        <div className={`rpt-feedback-banner ${exportFeedback.type}`}>
          <span>{exportFeedback.message}</span>
          <button
            type="button"
            className="rpt-feedback-close"
            onClick={() => setExportFeedback(null)}
            aria-label="Close message"
          >
            ×
          </button>
        </div>
      )}

      {/* ── 3. Filter Panel ───────────────────────────────────────────────── */}
      <form className="rpt-filter-panel" onSubmit={handleApplyFilters}>
        <div className="rpt-filter-grid">
          {reportMeta.filterConfig?.map((cfg) => {
            const isAllDatesOn = Boolean(cfg.allowAllDates && allDatesState[cfg.key]);
            const dateErrorMsg = dateErrors[cfg.key];
            return (
            <div key={cfg.key} className="rpt-filter-item">
              <div className="rpt-filter-label-row">
                <label htmlFor={`filter-${cfg.key}`} className="rpt-filter-label">
                  {t(cfg.label)}
                </label>
                {cfg.allowAllDates && (
                  <button
                    type="button"
                    role="switch"
                    id={`toggle-all-dates-${cfg.key}`}
                    aria-checked={isAllDatesOn}
                    aria-controls={`filter-${cfg.key}`}
                    className={`rpt-all-dates-switch ${isAllDatesOn ? 'on' : 'off'}`}
                    onClick={() => handleToggleAllDates(cfg)}
                    title={
                      isAllDatesOn
                        ? t('All Dates is ON — switch OFF to select a specific date')
                        : t('All Dates is OFF — switch ON to show all available dates')
                    }
                  >
                    <span className="rpt-all-dates-switch-text">{t('All Dates')}</span>
                    <span className="rpt-all-dates-switch-track" aria-hidden="true">
                      <span className="rpt-all-dates-switch-thumb" />
                    </span>
                    <span className="rpt-all-dates-switch-state" aria-hidden="true">
                      {isAllDatesOn ? t('ON') : t('OFF')}
                    </span>
                  </button>
                )}
              </div>
              {cfg.type === 'select' ? (
                <div className="rpt-select-wrap">
                  <select
                    id={`filter-${cfg.key}`}
                    className="rpt-filter-select"
                    value={filters[cfg.key] || ''}
                    onChange={(e) => handleFilterChange(cfg.key, e.target.value, Boolean(cfg.autoApplyOnChange))}
                  >
                    {cfg.options?.map((opt) => (
                      <option key={opt} value={opt}>
                        {t(opt)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <DatePickerInput
                    id={`filter-${cfg.key}`}
                    className={isAllDatesOn ? 'rpt-date-is-all' : ''}
                    value={filters[cfg.key] || ''}
                    max={cfg.maxToday ? getTodayIST() : undefined}
                    placeholder="DD/MM/YYYY"
                    disabled={isAllDatesOn}
                    disabledDisplayText={isAllDatesOn ? t('All Dates') : ''}
                    ariaInvalid={Boolean(dateErrorMsg)}
                    ariaDescribedBy={dateErrorMsg ? `filter-${cfg.key}-error` : undefined}
                    ariaLabel={isAllDatesOn ? `${t(cfg.label)} (${t('All Dates')})` : t(cfg.label)}
                    onInvalidInput={() => {
                      setDateErrors((prev) => ({
                        ...prev,
                        [cfg.key]: cfg.maxToday
                          ? t('Enter a valid date (DD/MM/YYYY) up to today.')
                          : t('Please select a valid date (DD/MM/YYYY).')
                      }));
                    }}
                    onChange={(iso) => handleFilterChange(cfg.key, iso, Boolean(cfg.autoApplyOnChange))}
                  />
                  {dateErrorMsg && (
                    <p
                      id={`filter-${cfg.key}-error`}
                      className="rpt-filter-error"
                      role="alert"
                    >
                      {dateErrorMsg}
                    </p>
                  )}
                </>
              )}
            </div>
            );
          })}

          <div className="rpt-filter-actions">
            <button
              type="submit"
              className="rpt-btn-primary"
              disabled={loading}
              title={t('Apply selected filters')}
            >
              {loading ? (
                <>
                  <span className="rpt-btn-spinner" aria-hidden="true" />
                  <span>{t('Applying...')}</span>
                </>
              ) : (
                <>
                  <Filter size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{t('Apply Filters')}</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="rpt-btn-reset"
              onClick={handleResetFilters}
              disabled={loading}
              title={t('Reset all filters to defaults')}
            >
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t('Reset')}</span>
            </button>
          </div>
        </div>
      </form>

      {appliedFilterPills.length > 0 && (
        <div className="rpt-applied-filters" aria-label={t('Applied Filters')}>
          <span className="rpt-applied-filter-title">{t('Applied Filters')}:</span>
          {appliedFilterPills.map((pill) => (
            <span key={pill.key} className="rpt-applied-filter-pill">
              <strong>{pill.label}:</strong> {pill.value}
            </span>
          ))}
        </div>
      )}

      {/* ── 4. Authoritative Summary Cards ───────────────────────────────── */}
      <div className="rpt-summary-grid">
        {summaryCards.map((card, idx) => (
          <div key={idx} className="rpt-summary-card">
            <span className="rpt-summary-label">{t(card.label)}</span>
            <div className="rpt-summary-val">{card.value}</div>
            {card.hint && <span className="rpt-summary-hint">{t(card.hint)}</span>}
          </div>
        ))}
      </div>

      {/* Optional Backend Notice Pill */}
      {reportData?.backendNotice && (
        <div className="rpt-notice-bar">
          <span className="rpt-notice-tag">{t('Data Source')}</span>
          <span className="rpt-notice-text">{reportData.backendNotice}</span>
        </div>
      )}

      {/* ── 4b. Cash Flow Analytics Dashboard (Monthly Trend & Mode Liquidity) */}
      {reportMeta.id === 'cash-flow' && !loading && !error && reportData?.cashFlowMeta && (
        <section className="rpt-cashflow-dashboard" aria-label={t('Cash Flow Dashboard')}>
          <div className="rpt-cf-card">
            <div className="rpt-cf-card-head">
              <div>
                <h2 className="rpt-cf-card-title">{t('Monthly Cash Flow Trend')}</h2>
                <p className="rpt-cf-card-sub">{t('Cash inflows vs outflows across active months')}</p>
              </div>
            </div>
            {reportData.cashFlowMeta.monthlyCashFlow.length === 0 ? (
              <div className="rpt-cf-empty">{t('No monthly cash flow points for the selected filters.')}</div>
            ) : (
              <div className="rpt-cf-chart-wrap">
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart
                    data={reportData.cashFlowMeta.monthlyCashFlow}
                    margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="monthLabel"
                      tick={{ fill: '#64748b', fontSize: 12, fontWeight: 500 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v) => {
                        const n = Number(v) || 0;
                        if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
                        if (Math.abs(n) >= 1000) return `₹${(n / 1000).toFixed(0)}k`;
                        return `₹${n}`;
                      }}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val, name) => [
                        formatINR(val),
                        name === 'inflow' ? 'Cash Inflow' : name === 'outflow' ? 'Cash Outflow' : 'Net Cash Flow'
                      ]}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px'
                      }}
                    />
                    <Legend
                      verticalAlign="bottom"
                      height={28}
                      iconType="circle"
                      iconSize={8}
                      itemSorter={(item) => {
                        const order = ['inflow', 'outflow', 'netCashFlow'];
                        const idx = order.indexOf(item?.dataKey);
                        return idx === -1 ? 99 : idx;
                      }}
                      wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }}
                    />
                    <Bar dataKey="inflow" name="Cash Inflow" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="outflow" name="Cash Outflow" fill="#e58a2b" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="netCashFlow" name="Net Cash Flow" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rpt-cf-card">
            <div className="rpt-cf-card-head">
              <div>
                <h2 className="rpt-cf-card-title">{t('Liquidity by Payment Mode')}</h2>
                <p className="rpt-cf-card-sub">{t('Inflow, outflow & net position per channel')}</p>
              </div>
            </div>
            {reportData.cashFlowMeta.byPaymentMode.length === 0 ? (
              <div className="rpt-cf-empty">{t('No payment channel activity for the selected filters.')}</div>
            ) : (
              <div className="rpt-cf-mode-list">
                {reportData.cashFlowMeta.byPaymentMode.map((m) => (
                  <div key={m.paymentMode} className="rpt-cf-mode-row">
                    <div className="rpt-cf-mode-name">{m.paymentMode}</div>
                    <div className="rpt-cf-mode-metrics">
                      <span className="rpt-cf-pill in">In: {formatINR(m.inflow)}</span>
                      <span className="rpt-cf-pill out">Out: {formatINR(m.outflow)}</span>
                      <span className={`rpt-cf-pill net ${m.netFlow >= 0 ? 'pos' : 'neg'}`}>
                        Net: {formatINR(m.netFlow)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(reportData.cashFlowMeta.inflowSources.length > 0 || reportData.cashFlowMeta.outflowSources.length > 0) && (
              <div className="rpt-cf-sources">
                {reportData.cashFlowMeta.inflowSources.length > 0 && (
                  <div className="rpt-cf-source-group">
                    <div className="rpt-cf-source-group-title in">Cash Inflow</div>
                    <div className="rpt-cf-source-chips">
                      {reportData.cashFlowMeta.inflowSources.map((s) => (
                        <span key={`in-${s.label}`} className="rpt-cf-source-chip in">
                          +{s.label}: {formatINR(s.amount)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {reportData.cashFlowMeta.outflowSources.length > 0 && (
                  <div className="rpt-cf-source-group">
                    <div className="rpt-cf-source-group-title out">Cash Outflow</div>
                    <div className="rpt-cf-source-chips">
                      {reportData.cashFlowMeta.outflowSources.map((s) => (
                        <span key={`out-${s.label}`} className="rpt-cf-source-chip out">
                          -{s.label}: {formatINR(s.amount)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── 5. Results Table & States ─────────────────────────────────────── */}
      <div className="rpt-table-container">
        {loading ? (
          <div className="rpt-loading-state">
            <div className="rpt-spinner" aria-hidden="true" />
            <p>{t('Loading')} {t(reportMeta.name)} {t('records...')}</p>
          </div>
        ) : error ? (
          <div className="rpt-error-state" role="alert">
            <AlertCircle size={32} className="rpt-error-icon" />
            <h3>{t('Unable to load')} {t(reportMeta.name)}</h3>
            <p>{error}</p>
            <button type="button" className="rpt-btn-primary" onClick={loadData}>
              <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
              <span>{t('Retry')}</span>
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="rpt-empty-state">
            <h3>{t(emptyStateCopy.title)}</h3>
            <p>{t(emptyStateCopy.message)}</p>
            <button type="button" className="rpt-btn-reset" onClick={handleResetFilters}>
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t('Reset Filters')}</span>
            </button>
          </div>
        ) : (
          <div className="rpt-table-wrap">
            <table className="rpt-table">
              <colgroup>
                {columns.map((col, idx) => (
                  <col
                    key={idx}
                    style={{ width: col.width || 'auto' }}
                  />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {columns.map((col, idx) => (
                    <th
                      key={idx}
                      className={col.align === 'center' ? 'align-center' : 'align-left'}
                    >
                      {t(col.label)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIdx) => (
                  <tr key={row.id || rowIdx}>
                    {columns.map((col, colIdx) => {
                      const rawVal = row[col.key];
                      const isAlignCentered = col.align === 'center';

                      let displayVal = rawVal;
                      if (col.isCurrency) {
                        displayVal = formatINR(rawVal);
                      } else if (isFullDateColumn(col)) {
                        displayVal = formatDate(rawVal);
                      } else if (rawVal === undefined || rawVal === null || rawVal === '') {
                        displayVal = '—';
                      }

                      return (
                        <td
                          key={colIdx}
                          className={`${isAlignCentered ? 'align-center' : 'align-left'}${
                            col.isHighlight ? ' font-highlight' : ''
                          }`}
                        >
                          {col.isBadge ? (
                            <span className={`rpt-status-badge ${String(displayVal).toLowerCase().replace(/[^a-z0-9]/g, '-')}`}>
                              {displayVal}
                            </span>
                          ) : (
                            displayVal
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 6. Pagination & Record Count ─────────────────────────────────── */}
      {!loading && !error && rows.length > 0 && (
        <div className="rpt-pagination-bar">
          <div className="rpt-page-info">
            {t('Showing')}{' '}
            <strong>{(page - 1) * pageSize + 1}</strong> {t('to')}{' '}
            <strong>{Math.min(page * pageSize, totalCount)}</strong> {t('of')}{' '}
            <strong>{totalCount}</strong>{' '}
            {reportData?.rowMode === 'aggregate'
              ? `${t('daily summary')} ${totalCount === 1 ? t('row') : t('rows')}`
              : t('records')}
            {reportData?.rowMode === 'aggregate' && reportData?.totalTransactions !== undefined && (
              <>
                {' '}• <strong>{reportData.totalTransactions}</strong>{' '}
                {reportData.totalTransactions === 1 ? t('transaction') : t('transactions')} {t('total')}
              </>
            )}
          </div>

          <div className="rpt-pagination-controls">
            <div className="rpt-pagesize-wrap">
              <label htmlFor="rpt-pagesize" className="rpt-pagesize-label">
                {t('Rows:')}
              </label>
              <select
                id="rpt-pagesize"
                className="rpt-pagesize-select"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>

            <button
              type="button"
              className="rpt-page-btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label={t('Previous page')}
            >
              <ChevronLeft size={16} />
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
              .map((p, idx, arr) => {
                const prev = arr[idx - 1];
                const showEllipsis = prev && p - prev > 1;

                return (
                  <React.Fragment key={p}>
                    {showEllipsis && <span className="rpt-page-ellipsis">…</span>}
                    <button
                      type="button"
                      className={`rpt-page-btn ${page === p ? 'active' : ''}`}
                      onClick={() => setPage(p)}
                      aria-current={page === p ? 'page' : undefined}
                    >
                      {p}
                    </button>
                  </React.Fragment>
                );
              })}

            <button
              type="button"
              className="rpt-page-btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label={t('Next page')}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* ── PRINT VIEW (Displayed only during print / Save as PDF) ─────── */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <div className="rpt-print-view" aria-hidden="true">
        {/* 1. Report Header */}
        <div className="rpt-print-header">
          <div className="rpt-print-brand-wrap">
            <img
              src="/agriman-logo.png"
              alt="AGRIMAN Logo"
              className="rpt-print-brand-logo"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="rpt-print-brand-text">
              <div className="rpt-print-brand-name">AGRIMAN</div>
              <div className="rpt-print-brand-sub">Farm Financial Management System</div>
            </div>
          </div>

          <div className="rpt-print-header-meta">
            <h1 className="rpt-print-doc-title">
              {isDailyIncome ? 'Daily Income Report' : reportMeta.name}
            </h1>
            <div className="rpt-print-meta-row">
              <strong>{printDateHeaderLabel}</strong>{' '}
              {printDateHeaderValue}
            </div>
            <div className="rpt-print-meta-row">
              <strong>Generated:</strong>{' '}
              {formatTimestampDDMMYYYY()}
            </div>
          </div>
        </div>

        {/* Thin dark-green divider */}
        <hr className="rpt-print-divider" />

        {/* 2. Applied Filters (Compact Horizontal Section) */}
        <div className="rpt-print-filters-bar">
          <span className="rpt-print-filter-title">Applied Filters:</span>
          {appliedFilterPills.map((pill) => (
            <span key={pill.key} className="rpt-print-filter-pill">
              <strong>{pill.label}:</strong> {pill.value}
            </span>
          ))}
        </div>

        {/* 3. Summary Cards (Four equal-width cards with green, blue, amber, and purple accents) */}
        {isDailyIncome ? (
          <div className="rpt-print-kpi-grid">
            <div className="rpt-print-kpi-card accent-green">
              <span className="rpt-print-kpi-label">TOTAL DAILY INCOME</span>
              <div className="rpt-print-kpi-val">{formatINR(printTotalAmount)}</div>
            </div>
            <div className="rpt-print-kpi-card accent-blue">
              <span className="rpt-print-kpi-label">CASH RECEIVED</span>
              <div className="rpt-print-kpi-val">{formatINR(printCashAmount)}</div>
            </div>
            <div className="rpt-print-kpi-card accent-amber">
              <span className="rpt-print-kpi-label">BANK / ONLINE RECEIVED</span>
              <div className="rpt-print-kpi-val">{formatINR(printBankAmount)}</div>
            </div>
            <div className="rpt-print-kpi-card accent-purple">
              <span className="rpt-print-kpi-label">TRANSACTIONS AUDITED</span>
              <div className="rpt-print-kpi-val">{printTxnCount}</div>
            </div>
          </div>
        ) : (
          <div className="rpt-print-kpi-grid">
            {summaryCards.map((card, idx) => (
              <div
                key={idx}
                className={`rpt-print-kpi-card ${
                  idx === 0
                    ? 'accent-green'
                    : idx === 1
                    ? 'accent-blue'
                    : idx === 2
                    ? 'accent-amber'
                    : 'accent-purple'
                }`}
              >
                <span className="rpt-print-kpi-label">{card.label}</span>
                <div className="rpt-print-kpi-val">{card.value}</div>
              </div>
            ))}
          </div>
        )}

        {/* 4. Transaction Table */}
        <div className="rpt-print-table-wrap">
          {isDailyIncome ? (
            <table className="rpt-print-table">
              <colgroup>
                <col style={{ width: '45px' }} />
                <col style={{ width: '90px' }} />
                <col style={{ width: '105px' }} />
                <col style={{ width: '135px' }} />
                <col style={{ width: '130px' }} />
                <col style={{ width: '85px' }} />
                <col style={{ width: '130px' }} />
                <col style={{ width: '135px' }} />
                <col style={{ width: '105px' }} />
                <col style={{ width: '95px' }} />
              </colgroup>
              <thead>
                <tr>
                  <th className="text-center">S.No.</th>
                  <th className="text-center">Date</th>
                  <th className="text-center">Income No.</th>
                  <th className="text-left">Farmer</th>
                  <th className="text-left">Farm</th>
                  <th className="text-left">Crop</th>
                  <th className="text-left">Income Type</th>
                  <th className="text-left">Buyer / Source</th>
                  <th className="text-right">Amount (₹)</th>
                  <th className="text-center">Payment Mode</th>
                </tr>
              </thead>
              <tbody>
                {printRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="text-center"
                      style={{ padding: '24px', color: '#64748b' }}
                    >
                      No income transactions matched the selected filters.
                    </td>
                  </tr>
                ) : (
                  printRows.map((row, idx) => (
                    <tr key={row.id || idx}>
                      <td className="text-center">{idx + 1}</td>
                      <td className="text-center">{formatDate(row.date)}</td>
                      <td className="text-center" style={{ fontWeight: 600 }}>
                        {row.incomeNo || '—'}
                      </td>
                      <td className="text-left">{row.farmer || '—'}</td>
                      <td className="text-left">{row.farm || '—'}</td>
                      <td className="text-left">{row.crop || '—'}</td>
                      <td className="text-left">{row.incomeType || '—'}</td>
                      <td className="text-left">{row.buyer || '—'}</td>
                      <td className="text-right">{formatINR(row.amount)}</td>
                      <td className="text-center">{row.paymentMode || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {/* 5. Total Income Row */}
              <tfoot>
                <tr className="rpt-print-total-row">
                  <td colSpan={8} className="rpt-print-total-label">
                    TOTAL DAILY INCOME
                  </td>
                  <td className="rpt-print-total-amount">
                    {formatINR(printTotalAmount)}
                  </td>
                  <td className="rpt-print-total-mode">
                    {printTxnCount} {printTxnCount === 1 ? 'Record' : 'Records'}
                  </td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table className="rpt-print-table">
              <thead>
                <tr>
                  {columns.map((col, idx) => (
                    <th
                      key={idx}
                      className={
                        col.isCurrency
                          ? 'text-right'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                      }
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {printRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length}
                      className="text-center"
                      style={{ padding: '24px', color: '#64748b' }}
                    >
                      No records matched the selected filters.
                    </td>
                  </tr>
                ) : (
                  printRows.map((row, rowIdx) => (
                    <tr key={row.id || rowIdx}>
                      {columns.map((col, colIdx) => {
                        const rawVal = row[col.key];
                        const displayVal = col.isCurrency
                          ? formatINR(rawVal)
                          : isFullDateColumn(col)
                          ? formatDate(rawVal)
                          : rawVal === undefined || rawVal === null || rawVal === ''
                          ? '—'
                          : rawVal;
                        return (
                          <td
                            key={colIdx}
                            className={
                              col.isCurrency
                                ? 'text-right'
                                : col.align === 'center'
                                ? 'text-center'
                                : 'text-left'
                            }
                          >
                            {displayVal}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* 6. Print Footer */}
        <div className="rpt-print-footer">
          <div className="rpt-print-footer-left">
            <span>AGRIMAN – Farm Financial Management</span>
            <span className="rpt-print-footer-dot">•</span>
            <span>Official Farm Accounts & Audit Record</span>
          </div>
          <div className="rpt-print-footer-right">
            <span>{reportMeta.name}</span>
          </div>
        </div>
      </div>

      <SaveToast
        toast={saveToast}
        onDismiss={() => setSaveToast(null)}
        duration={3000}
      />
    </div>
  );
}
