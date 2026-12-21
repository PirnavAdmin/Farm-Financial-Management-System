import React, { useState } from 'react'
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

export default function IntelligenceDashboard() {
  const [subTab, setSubTab] = useState('agri')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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

      {subTab === 'agri' && <AgriculturalIntelligence />}
      {subTab === 'finance' && <FinancialIntelligence />}
      {subTab === 'inventory' && <InventoryIntelligence />}
      {subTab === 'sales' && <SalesIntelligence />}
    </div>
  )
}
