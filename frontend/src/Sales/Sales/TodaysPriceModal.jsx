import { useCallback, useEffect, useState } from 'react';
import { useLocalization } from '../../LocalizationContext.jsx';
import { formatCurrency } from '../../services/salesService';
import {
  formatTodayDisplay,
  getTodayLocalKey,
  getTodaysCropPrices
} from '../../services/marketPriceService';

export default function TodaysPriceModal({ crops, sales, onClose }) {
  const { t } = useLocalization();
  const [loading, setLoading] = useState(true);
  const [priceData, setPriceData] = useState({
    date: getTodayLocalKey(),
    formattedDate: formatTodayDisplay(getTodayLocalKey()),
    usingCustomKey: false,
    apiStatus: 'loading',
    apiMessage: '',
    rows: []
  });

  const loadPrices = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      const result = await getTodaysCropPrices({ crops, sales, forceRefresh });
      setPriceData(result);
      setLoading(false);
    },
    [crops, sales]
  );

  useEffect(() => {
    loadPrices(false);
  }, [loadPrices]);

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
          <span>{t('Daily crop market prices synced for')} {priceData.formattedDate}</span>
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
