import TableActionMenu from '../../TableActionMenu';
import { useEffect, useMemo, useState } from 'react';
import { useLocalization } from '../../LocalizationContext.jsx';
import salesService, { formatCurrency, formatDate } from '../../services/salesService';
import './customers.css';

export default function Customers({ onNavigate }) {
  const { t } = useLocalization();
  const [buyers, setBuyers] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  // Filters
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Pagination
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Modals
  const [buyerModal, setBuyerModal] = useState(null); // null | { isEdit: boolean, data: object }
  const [viewDetails, setViewDetails] = useState(null); // null | buyer object
  const [viewLedgerSales, setViewLedgerSales] = useState(null); // null | array from /api/Buyers/{id}/ledger
  const [deleteConfirm, setDeleteConfirm] = useState(null); // null | buyer object

  // Form State
  const initialForm = {
    buyerCode: '',
    buyerName: '',
    mobile: '',
    address: '',
    businessName: '',
    gstin: '',
    openingBalance: '',
    status: ''
  };
  const [formData, setFormData] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Helper to sort buyers in ascending numeric order by Buyer Code
  const sortBuyersByCode = (buyerList) => {
    return [...(buyerList || [])].sort((a, b) => {
      const codeA = a?.buyerCode || '';
      const codeB = b?.buyerCode || '';
      const numA = parseInt(String(codeA).replace(/\D/g, ''), 10);
      const numB = parseInt(String(codeB).replace(/\D/g, ''), 10);

      if (!isNaN(numA) && !isNaN(numB)) {
        if (numA !== numB) return numA - numB;
      }
      return String(codeA).localeCompare(String(codeB), undefined, { numeric: true, sensitivity: 'base' });
    });
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [buyersList, salesList] = await Promise.all([
        salesService.getBuyers(),
        salesService.getSales()
      ]);
      setBuyers(sortBuyersByCode(buyersList || []));
      setSales(salesList || []);
    } catch (err) {
      console.error('[Customers] Error loading data:', err);
      setToast(err.friendlyMessage || err.message || 'Failed to load customers data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  // Open View Details with live /api/Buyers/{id}/ledger enrichment
  const openViewDetails = async (buyer) => {
    setViewLedgerSales(null);
    setViewDetails(buyer);
    if (!buyer?.id) return;
    try {
      const ledger = await salesService.getBuyerLedger(buyer.id);
      if (ledger) {
        if (ledger.buyer) {
          setViewDetails((prev) => (prev?.id === buyer.id ? { ...prev, ...ledger.buyer } : prev));
        }
        if (Array.isArray(ledger.sales)) {
          setViewLedgerSales(ledger.sales);
        }
      }
    } catch {
      // Keep client-side sales history fallback if ledger endpoint is unavailable
    }
  };

  // Open Add Modal
  const openAddModal = () => {
    const existingNumbers = buyers
      .map((b) => {
        const digits = String(b.buyerCode || '').replace(/\D/g, '');
        return digits ? parseInt(digits, 10) : NaN;
      })
      .filter((n) => !isNaN(n));
    const nextSeq = existingNumbers.length > 0 ? Math.max(...existingNumbers) + 1 : 1;
    const generatedCode = `BUY-${String(nextSeq).padStart(3, '0')}`;

    setFormData({
      ...initialForm,
      buyerCode: generatedCode,
      openingBalance: '',
      status: ''
    });
    setFormErrors({});
    setBuyerModal({ isEdit: false });
  };

  // Open Edit Modal
  const openEditModal = (buyer) => {
    const cleanMobile = String(buyer.mobile || '')
      .replace(/\D/g, '')
      .replace(/^91(?=\d{10}$)/, '')
      .slice(0, 10);
    const cleanGstin = String(buyer.gstin || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 15);
    setFormData({
      id: buyer.id,
      buyerCode: buyer.buyerCode,
      buyerName: buyer.buyerName,
      mobile: cleanMobile,
      address: buyer.address || '',
      businessName: buyer.businessName || '',
      gstin: cleanGstin,
      openingBalance: buyer.openingBalance || 0,
      status: buyer.status || 'Active'
    });
    setFormErrors({});
    setBuyerModal({ isEdit: true, data: buyer });
  };

  const handleFormChange = (e) => {
    const { name } = e.target;
    let { value } = e.target;
    if (name === 'mobile') {
      value = String(value || '').replace(/\D/g, '').slice(0, 10);
    } else if (name === 'gstin') {
      value = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.buyerName?.trim()) errors.buyerName = 'Buyer Name is required.';
    if (!formData.mobile?.trim()) {
      errors.mobile = 'Mobile number is required.';
    } else if (!/^\d{10}$/.test(formData.mobile.trim())) {
      errors.mobile = 'Enter a valid 10-digit mobile number.';
    }

    if (formData.gstin?.trim() && !/^[A-Z0-9]{15}$/.test(formData.gstin.trim())) {
      errors.gstin = 'GSTIN must be 15 alphanumeric characters.';
    }

    if (formData.openingBalance < 0) {
      errors.openingBalance = 'Opening balance cannot be negative.';
    }

    // Duplicate check on Add
    if (!buyerModal.isEdit) {
      if (buyers.some((b) => b.buyerCode.toLowerCase() === formData.buyerCode.trim().toLowerCase())) {
        errors.buyerCode = `Buyer Code '${formData.buyerCode}' already exists.`;
      }
      if (buyers.some((b) => b.mobile.replace(/\D/g, '') === formData.mobile.replace(/\D/g, ''))) {
        errors.mobile = `A customer with mobile '${formData.mobile}' already exists.`;
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      if (buyerModal.isEdit) {
        await salesService.updateBuyer(formData.id, formData);
        setToast(`Buyer '${formData.buyerName}' updated.`);
      } else {
        await salesService.createBuyer(formData);
        setToast(`Buyer '${formData.buyerName}' added.`);
      }
      setBuyerModal(null);
      await loadData();
    } catch (err) {
      setToast(err.friendlyMessage || err.message || 'Failed to save buyer record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await salesService.deleteBuyer(deleteConfirm.id);
      setToast(`Buyer '${deleteConfirm.buyerName}' deleted.`);
      setDeleteConfirm(null);
      if (viewDetails?.id === deleteConfirm.id) setViewDetails(null);
      await loadData();
    } catch (err) {
      setToast(err.friendlyMessage || err.message || 'Failed to delete buyer.');
    }
  };

  // KPI Stats
  const totalBuyers = buyers.length;
  const activeBuyers = buyers.filter((b) => (b.status || 'Active') === 'Active').length;
  const totalOpeningBalance = buyers.reduce((sum, b) => sum + (Number(b.openingBalance) || 0), 0);
  const totalAssociatedSales = sales.length;

  // Filtered Buyers (always sorted in ascending numeric order by Buyer Code)
  const filteredBuyers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = buyers.filter((b) => {
      const matchSearch =
        !q ||
        (b.buyerCode && b.buyerCode.toLowerCase().includes(q)) ||
        (b.buyerName && b.buyerName.toLowerCase().includes(q)) ||
        (b.mobile && b.mobile.toLowerCase().includes(q)) ||
        (b.businessName && b.businessName.toLowerCase().includes(q)) ||
        (b.gstin && b.gstin.toLowerCase().includes(q)) ||
        (b.address && b.address.toLowerCase().includes(q));

      const matchStatus =
        statusFilter === 'All' || (b.status || 'Active').toLowerCase() === statusFilter.toLowerCase();

      return matchSearch && matchStatus;
    });

    return sortBuyersByCode(matched);
  }, [buyers, query, statusFilter]);

  const totalRecords = filteredBuyers.length;
  const pageCount = Math.max(1, Math.ceil(totalRecords / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filteredBuyers.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('All');
    setPage(1);
  };

  return (
    <div className="users-page sales-page-container customers-page-container">
      {/* Title & Header */}
      <div className="users-title-row">
        <div>
          <div className="users-eyebrow">
            {t('SALES')} <span>/</span> {t('CUSTOMERS')}
          </div>
          <h1>{t('Customers & Buyers')}</h1>
          <p>{t('Maintain registered buyer details, business identities, GSTIN, and opening ledger balances.')}</p>
        </div>
        <button className="users-add" type="button" onClick={openAddModal}>
          <span>＋</span> {t('Add Buyer')}
        </button>
      </div>

      {/* KPI Stats Cards */}
      <div className="sales-stats-grid">
        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-blue">👥</span>
          <div className="sales-stat-info">
            <small>{t('REGISTERED BUYERS')}</small>
            <strong>{totalBuyers} {t('Customers')}</strong>
            <span>{t('Active client accounts')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-green">✓</span>
          <div className="sales-stat-info">
            <small>{t('ACTIVE ACCOUNTS')}</small>
            <strong>{activeBuyers} {t('Active')}</strong>
            <span>{t('Eligible for new sales')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-amber" aria-label={t('Indian Rupee')}>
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
            <small>{t('OPENING BALANCES')}</small>
            <strong>{formatCurrency(totalOpeningBalance)}</strong>
            <span>{t('Initial buyer ledger credit')}</span>
          </div>
        </article>

        <article className="sales-stat-card">
          <span className="sales-stat-icon sales-icon-purple">▤</span>
          <div className="sales-stat-info">
            <small>{t('TOTAL SALES LINKED')}</small>
            <strong>{totalAssociatedSales} {t('Invoices')}</strong>
            <span>{t('Across all buyers')}</span>
          </div>
        </article>
      </div>

      {/* Main Panel */}
      <section className="users-panel">
        {/* Toolbar */}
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
              placeholder={t('Search by Buyer Code, Name, Mobile, Business, GSTIN...')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>


        </div>

        {/* Data Table */}
        <div className="sales-table-wrap customers-table-wrap">
          <table className="sales-table customers-table">
            <thead>
              <tr>
                <th style={{ width: '9%' }}>{t('BUYER CODE')}</th>
                <th style={{ width: '14%', textAlign: 'center' }} className="buyer-name-col">{t('BUYER NAME')}</th>
                <th style={{ width: '10%' }}>{t('MOBILE')}</th>
                <th style={{ width: '17%' }}>{t('ADDRESS')}</th>
                <th style={{ width: '14%' }}>{t('BUSINESS NAME')}</th>
                <th style={{ width: '15%', textAlign: 'center' }} className="gstin-col">{t('GSTIN')}</th>
                <th style={{ width: '13%', textAlign: 'center' }} className="opening-balance-col">{t('OPENING BALANCE')}</th>
                <th style={{ width: '8%', textAlign: 'center' }} className="actions-col">{t('ACTIONS')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '24px' }}>
                    <div style={{ color: '#64748b', fontSize: '13px' }}>{t('Loading buyers...')}</div>
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan="8">
                    <div className="users-empty" style={{ padding: '28px' }}>
                      <span>⌕</span>
                      <strong>{t('No buyer records found')}</strong>
                      <p>{t('Add a new buyer or try a different search term.')}</p>
                      <button type="button" onClick={resetFilters}>
                        {t('Clear Filters')}
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                pageRows.map((buyer) => (
                  <tr key={buyer.id || buyer.buyerCode}>
                    <td>
                      <span className="sales-code-badge">{buyer.buyerCode}</span>
                    </td>
                    <td className="buyer-name-col" title={buyer.buyerName}>
                      <strong>{buyer.buyerName}</strong>
                    </td>
                    <td>{buyer.mobile || '—'}</td>
                    <td title={buyer.address}>
                      {buyer.address || '—'}
                    </td>
                    <td title={buyer.businessName}>{buyer.businessName || '—'}</td>
                    <td className="gstin-col" title={buyer.gstin}>
                      {buyer.gstin ? (
                        <code className="customers-gstin-code">
                          {buyer.gstin}
                        </code>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="sales-bold-amount opening-balance-col">{formatCurrency(buyer.openingBalance || 0)}</td>
                    <td className="actions-col">
                      <div className="sales-actions-cell" style={{ justifyContent: 'center' }}>
                        <TableActionMenu
                          items={[
                            { label: t('View Details'), icon: 'view', onClick: () => openViewDetails(buyer) },
                            { label: t('Edit Buyer'), icon: 'edit', onClick: () => openEditModal(buyer) },
                            { label: t('Delete Buyer'), icon: 'delete', danger: true, onClick: () => setDeleteConfirm(buyer) },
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

        {/* Footer */}
        <div className="users-table-footer">
          <span>
            {t('Showing')} <strong>{totalRecords ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, totalRecords)}</strong> {t('of')} <strong>{totalRecords}</strong> {t('buyers')}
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

      {/* ADD / EDIT BUYER MODAL */}
      {buyerModal && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setBuyerModal(null)}
        >
          <form className="user-modal sales-modal-large" style={{ maxWidth: '640px' }} onSubmit={handleSave}>
            <header className="modal-header">
              <div>
                <span>{buyerModal.isEdit ? t('SALES / EDIT BUYER') : t('SALES / NEW BUYER')}</span>
                <h2>{buyerModal.isEdit ? `${t('Edit Buyer')}: ${formData.buyerName}` : t('Add New Buyer')}</h2>
                <p>{t('Register complete customer and trade commercial profile details.')}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setBuyerModal(null)}
              >
                ×
              </button>
            </header>

            <div className="modal-body" style={{ padding: 0 }}>
              <div className="sales-form-section">
                <div className="sales-form-grid-2">
                  <label>
                    {t('Buyer Code')} *
                    <input
                      type="text"
                      name="buyerCode"
                      value={formData.buyerCode}
                      onChange={handleFormChange}
                      required
                      placeholder={t('e.g. BUY-001')}
                      readOnly={buyerModal.isEdit}
                      style={buyerModal.isEdit ? { background: '#f8fafc', color: '#64748b' } : {}}
                    />
                    {formErrors.buyerCode && <small className="field-error">{formErrors.buyerCode}</small>}
                  </label>

                  <label>
                    {t('Buyer Name')} *
                    <input
                      type="text"
                      name="buyerName"
                      placeholder={t('e.g. K. Venkateswara Rao (Owner)')}
                      value={formData.buyerName}
                      onChange={handleFormChange}
                      required
                    />
                    {formErrors.buyerName && <small className="field-error">{formErrors.buyerName}</small>}
                  </label>
                </div>

                <div className="sales-form-grid-2" style={{ marginTop: '8px' }}>
                  <label>
                    {t('Mobile Number')} *
                    <input
                      type="tel"
                      name="mobile"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder={t('e.g. 9876543210')}
                      value={formData.mobile}
                      onChange={handleFormChange}
                      required
                    />
                    {formErrors.mobile && <small className="field-error">{formErrors.mobile}</small>}
                  </label>

                  <label>
                    {t('Business Name')}
                    <input
                      type="text"
                      name="businessName"
                      placeholder={t('e.g. Sri Lakshmi Traders')}
                      value={formData.businessName}
                      onChange={handleFormChange}
                    />
                  </label>
                </div>

                <div className="sales-form-grid-2" style={{ marginTop: '8px' }}>
                  <label>
                    {t('GSTIN')}
                    <input
                      type="text"
                      name="gstin"
                      maxLength={15}
                      placeholder={t('e.g. 37ABCDE1234F1Z5')}
                      value={formData.gstin}
                      onChange={handleFormChange}
                    />
                    {formErrors.gstin && <small className="field-error">{formErrors.gstin}</small>}
                  </label>

                  <label>
                    {t('Opening Balance (₹)')}
                    <input
                      type="number"
                      name="openingBalance"
                      step="any"
                      min="0"
                      placeholder={t('e.g. 25000')}
                      value={formData.openingBalance}
                      onChange={handleFormChange}
                    />
                    {formErrors.openingBalance && <small className="field-error">{formErrors.openingBalance}</small>}
                  </label>
                </div>

                <div style={{ marginTop: '8px' }}>
                  <label>
                    {t('Address')}
                    <textarea
                      name="address"
                      rows="1"
                      placeholder={t('Enter full business address, market yard, or town...')}
                      value={formData.address}
                      onChange={handleFormChange}
                      style={{ width: '100%', padding: '6px 11px', border: '1px solid #dcdfdc', borderRadius: '6px', fontSize: '12px', minHeight: '38px' }}
                    />
                  </label>
                </div>

                <div className="sales-form-grid-2" style={{ marginTop: '8px' }}>
                  <label>
                    {t('Status')}
                    <select
                      name="status"
                      value={formData.status}
                      onChange={handleFormChange}
                    >
                      <option value="">{t('Select Status')}</option>
                      <option value="Active">{t('Active')}</option>
                      <option value="Inactive">{t('Inactive')}</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('Required for sales billing and collection tracking')}</span>
              <div>
                <button type="button" onClick={() => setBuyerModal(null)}>
                  {t('Cancel')}
                </button>
                <button className="save-button" type="submit" disabled={saving}>
                  {saving ? t('Saving...') : buyerModal.isEdit ? t('Update Buyer') : t('Add Buyer')}
                </button>
              </div>
            </footer>
          </form>
        </div>
      )}

      {/* VIEW BUYER DETAILS MODAL */}
      {viewDetails && (
        <div
          className="dialog-backdrop sales-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setViewDetails(null)}
        >
          <div className="user-modal sales-modal-large" style={{ maxWidth: '620px' }}>
            <header className="modal-header">
              <div>
                <span>{t('SALES / BUYER PROFILE')}</span>
                <h2>{viewDetails.buyerName} ({viewDetails.buyerCode})</h2>
                <p>{t('Commercial customer profile and linked sales transactions.')}</p>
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
                    <small>{t('BUYER CODE')}</small>
                    <span className="sales-code-badge">{viewDetails.buyerCode}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('CONTACT MOBILE')}</small>
                    <span>{viewDetails.mobile || '—'}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('STATUS')}</small>
                    <div>
                      <span className={`sales-status-badge ${viewDetails.status === 'Active' ? 'sales-status-paid' : 'sales-status-pending'}`}>
                        <i /> {t(viewDetails.status || 'Active')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="sales-detail-row">
                  <div className="sales-detail-item">
                    <small>{t('BUSINESS NAME')}</small>
                    <strong>{viewDetails.businessName || '—'}</strong>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('GSTIN')}</small>
                    <span>{viewDetails.gstin || t('Unregistered')}</span>
                  </div>
                  <div className="sales-detail-item">
                    <small>{t('OPENING BALANCE')}</small>
                    <strong style={{ color: '#b45309' }}>{formatCurrency(viewDetails.openingBalance || 0)}</strong>
                  </div>
                </div>

                <div className="sales-detail-row">
                  <div className="sales-detail-item" style={{ gridColumn: 'span 3' }}>
                    <small>{t('ADDRESS')}</small>
                    <span>{viewDetails.address || '—'}</span>
                  </div>
                </div>

                {/* Buyer's Sales History */}
                <div style={{ marginTop: '10px' }}>
                  <div className="sales-section-title">{t('Sales History for this Buyer')}</div>
                  {(() => {
                    const buyerSales = Array.isArray(viewLedgerSales)
                      ? viewLedgerSales
                      : sales.filter(
                          (s) =>
                            s.buyer === viewDetails.buyerName ||
                            s.buyer === viewDetails.businessName ||
                            (s.buyerId && s.buyerId === viewDetails.id)
                        );
                    const totalPurchased = buyerSales.reduce((sum, s) => sum + (Number(s.netAmount) || 0), 0);

                    if (buyerSales.length === 0) {
                      return (
                        <div style={{ padding: '16px', textAlign: 'center', background: '#fafafa', borderRadius: '6px', color: '#64748b', fontSize: '12px' }}>
                          {t('No sales transactions recorded for this buyer yet.')}
                        </div>
                      );
                    }

                    return (
                      <div>
                        <table className="sales-mini-table">
                          <thead>
                            <tr>
                              <th>{t('SALES NO')}</th>
                              <th>{t('DATE')}</th>
                              <th>{t('CROP')}</th>
                              <th>{t('NET AMOUNT')}</th>
                              <th>{t('STATUS')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {buyerSales.map((s) => (
                              <tr key={s.id || s.salesNo}>
                                <td><span className="sales-code-badge">{s.salesNo}</span></td>
                                <td>{formatDate(s.salesDate)}</td>
                                <td>{s.crop}</td>
                                <td><strong>{formatCurrency(s.netAmount)}</strong></td>
                                <td>
                                  <span className={`sales-status-badge ${s.paymentStatus === 'Paid' ? 'sales-status-paid' : s.paymentStatus?.includes('Part') ? 'sales-status-partial' : 'sales-status-pending'}`}>
                                    <i /> {t(s.paymentStatus || 'Pending')}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <div style={{ marginTop: '10px', fontSize: '12px', fontWeight: 700, textAlign: 'right' }}>
                          {t('Total Invoiced Value:')} <span style={{ color: '#15803d' }}>{formatCurrency(totalPurchased)}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <span>{t('Customer Master Record')}</span>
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
                  {t('Edit Buyer Profile')}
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
            <h3>{t('Delete Buyer?')}</h3>
            <p>
              {t('Are you sure you want to remove buyer')} <strong>{deleteConfirm.buyerName}</strong> ({deleteConfirm.buyerCode})?
              <br />
              <span style={{ fontSize: '11px', color: '#64748b' }}>
                {t('Note: Existing sales recorded under this buyer will keep their sales history intact.')}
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
                onClick={handleDelete}
              >
                {t('Yes, Delete Buyer')}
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
