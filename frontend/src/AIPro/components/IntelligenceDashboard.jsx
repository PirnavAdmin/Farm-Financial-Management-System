import React, { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { aiProService } from '../services/aiProService.js'
import AgriculturalIntelligence from './AgriculturalIntelligence.jsx'
import FinancialIntelligence from './FinancialIntelligence.jsx'
import InventoryIntelligence from './InventoryIntelligence.jsx'
import SalesIntelligence from './SalesIntelligence.jsx'

const TABS = [
  { key: 'agri', label: 'Agricultural' },
  { key: 'finance', label: 'Financial' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'sales', label: 'Sales' },
]

export default function IntelligenceDashboard({ initialSubTab = 'agri' }) {
  const [subTab, setSubTab] = useState(initialSubTab || 'agri')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  const loadData = useCallback(() => {
    setLoading(true)
    setError(null)
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    aiProService.getIntelligenceData()
      .then((result) => {
        if (!cancelled) {
          setData(result)
          setError(null)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || 'Could not load live intelligence data.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div className="ai-subtabs" role="tablist" aria-label="Intelligence categories">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={subTab === t.key}
              className={`ai-subtab${subTab === t.key ? ' active' : ''}`}
              onClick={() => setSubTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="ai-btn-secondary"
          onClick={loadData}
          disabled={loading}
          title="Refresh live data"
        >
          <RefreshCw size={13} aria-hidden="true" />
          <span>{loading ? 'Refreshing...' : 'Refresh Live Data'}</span>
        </button>
      </div>

      {error && (
        <div className="ai-error-strip" role="alert">
          <span>{error}</span>
          <button type="button" className="ai-btn-secondary" style={{ height: 28 }} onClick={loadData}>
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="ai-card" style={{ padding: 28, textAlign: 'center', color: 'var(--ai-text-muted)' }}>
          Loading live AGRIMAN intelligence across crops, finance, inventory, and sales...
        </div>
      ) : (
        <>
          {subTab === 'agri' && <AgriculturalIntelligence data={data?.agricultural} />}
          {subTab === 'finance' && <FinancialIntelligence data={data?.financial} />}
          {subTab === 'inventory' && <InventoryIntelligence data={data?.inventory} />}
          {subTab === 'sales' && <SalesIntelligence data={data?.sales} />}
        </>
      )}
    </div>
  )
}
