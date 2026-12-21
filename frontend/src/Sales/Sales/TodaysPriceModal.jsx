import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalization } from '../../LocalizationContext.jsx';
import { formatCurrency } from '../../services/salesService';
import {
  ALL_MARKET_AREAS,
  ANDHRA_PRADESH_AREAS,
  formatTodayDisplay,
  getTodayLocalKey,
  getTodaysCropPrices,
  TELANGANA_AREAS
} from '../../services/marketPriceService';

export default function TodaysPriceModal({ crops, sales, onClose }) {
  const { t } = useLocalization();
  const [loading, setLoading] = useState(true);
  const [selectedState, setSelectedState] = useState('All');
  const [selectedAreaId, setSelectedAreaId] = useState('');
  const [priceData, setPriceData] = useState({
    date: getTodayLocalKey(),
    formattedDate: formatTodayDisplay(getTodayLocalKey()),
    usingCustomKey: false,
    apiStatus: 'loading',
    apiMessage: '',
    rows: []
  });

  const activeArea = useMemo(
    () => ALL_MARKET_AREAS.find((a) => a.id === selectedAreaId) || null,
    [selectedAreaId]
  );

  const visibleAreas = useMemo(() => {
    if (selectedState === 'Telangana') return TELANGANA_AREAS;
    if (selectedState === 'Andhra Pradesh') return ANDHRA_PRADESH_AREAS;
    return ALL_MARKET_AREAS;
  }, [selectedState]);

  const loadPrices = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      const stateParam = activeArea?.state || (selectedState !== 'All' ? selectedState : '');
      const districtParam = activeArea?.district || '';
      const areaLabelParam = activeArea?.label || '';
      const result = await getTodaysCropPrices({
        crops,
        sales,
        forceRefresh,
        state: stateParam,
        district: districtParam,
        areaLabel: areaLabelParam
      });
      setPriceData(result);
      setLoading(false);
    },
    [crops, sales, activeArea, selectedState]
  );

  const handleStateSelect = (nextState) => {
    setSelectedState(nextState);
    if (nextState === 'Telangana') setSelectedAreaId('ts-all');
    else if (nextState === 'Andhra Pradesh') setSelectedAreaId('ap-all');
    else setSelectedAreaId('');
  };

  const handleAreaChange = (areaId) => {
    setSelectedAreaId(areaId);
    if (!areaId) {
      setSelectedState('All');
      return;
    }
    const found = ALL_MARKET_AREAS.find((a) => a.id === areaId);
    if (found?.state) {
      setSelectedState(found.state);
    }
  };

  useEffect(() => {
    loadPrices(false);
  }, [loadPrices]);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const mainContent = document.querySelector('.main-content');

    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevMainOverflow = mainContent ? mainContent.style.overflow : '';

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    if (mainContent) mainContent.style.overflow = 'hidden';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      if (mainContent) mainContent.style.overflow = prevMainOverflow;
    };
  }, []);

  return (
    <div
      className="dialog-backdrop sales-modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="user-modal sales-modal-large" style={{ maxWidth: '720px' }}>
        <header className="modal-header">
          <div>
            <span>{t('SALES / MARKET PRICES')}</span>
            <h2>{t("Today's Crop Prices")} ({priceData.formattedDate})</h2>
            <p>{t('Daily market rates for project crops synced to')} {priceData.formattedDate}.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="modal-body" style={{ padding: 0 }}>
          <div className="sales-price-toolbar">
            <div className="sales-price-date-pill">
              {t('Date:')} <strong>{priceData.formattedDate}</strong>
            </div>

            <div className="sales-price-location-controls">
              <div className="sales-price-state-group" role="group" aria-label={t('Select State')}>
                {['All', 'Telangana', 'Andhra Pradesh'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`sales-price-state-btn${selectedState === st ? ' active' : ''}`}
                    onClick={() => handleStateSelect(st)}
                    disabled={loading}
                  >
                    {t(st === 'All' ? 'All Areas' : st)}
                  </button>
                ))}
              </div>

              <select
                className="sales-price-area-select"
                value={selectedAreaId}
                onChange={(e) => handleAreaChange(e.target.value)}
                disabled={loading}
                aria-label={t('Select Telangana or Andhra Pradesh Area')}
                title={t('Select market area')}
              >
                <option value="">{t('Select Area (TS / AP)')}</option>
                {selectedState === 'All' ? (
                  <>
                    <optgroup label={t('Telangana')}>
                      {TELANGANA_AREAS.map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={t('Andhra Pradesh')}>
                      {ANDHRA_PRADESH_AREAS.map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.label}
                        </option>
                      ))}
                    </optgroup>
                  </>
                ) : (
                  visibleAreas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.label}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="sales-price-actions">
              <button
                type="button"
                className="sales-price-refresh-btn"
                onClick={() => loadPrices(true)}
                disabled={loading}
              >
                {loading ? t('Updating...') : t('↻ Refresh Market')}
              </button>
            </div>
          </div>

          <div className="sales-price-table-wrap">
            <table className="sales-table sales-price-table">
              <thead>
                <tr>
                  <th style={{ width: '32%' }}>{t('CROP')}</th>
                  <th style={{ width: '34%' }}>{t('PRICE')}</th>
                  <th style={{ width: '34%' }}>{t('SOURCE / MARKET')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="3" style={{ padding: '24px', color: '#64748b' }}>
                      {t("Fetching today's crop market prices...")}
                    </td>
                  </tr>
                ) : priceData.rows.length === 0 ? (
                  <tr>
                    <td colSpan="3" style={{ padding: '24px', color: '#64748b' }}>
                      {t('No crops found in Crops Master.')}
                    </td>
                  </tr>
                ) : (
                  priceData.rows.map((row) => (
                    <tr key={row.crop}>
                      <td>
                        <span className="sales-crop-pill">{row.crop}</span>
                      </td>
                      <td>
                        <div className="sales-price-val-cell">
                          <strong>
                            {row.price !== null
                              ? `${formatCurrency(row.price)} / ${row.unit}`
                              : t('Unavailable')}
                          </strong>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`sales-price-source ${
                            row.source === 'AGMARKNET Live'
                              ? 'live'
                              : row.source === 'Updated Today'
                              ? 'manual'
                              : 'fallback'
                          }`}
                        >
                          {t(row.source)}
                        </span>
                        {row.market && (
                          <div className="sales-price-market-sub">
                            {row.market}
                            {row.marketDate ? ` (${row.marketDate})` : ''}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <footer className="modal-footer">
          <span>
            {t('Daily crop market prices synced for')} {priceData.formattedDate}
            {activeArea ? ` • ${activeArea.label}` : ''}
          </span>
          <div>
            <button type="button" onClick={onClose}>
              {t('Close')}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
