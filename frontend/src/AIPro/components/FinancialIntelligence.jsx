import React from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { FINANCE_MONTHLY_DATA } from '../data/aiProDemoData.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function FinancialIntelligence() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-kpi-grid">
        <div className="ai-card">
          <div className="ai-kpi-label">Total Income (Sample)</div>
          <div className="ai-kpi-value">₹8,45,000</div>
          <div className="ai-kpi-sub">Jul–Dec preview total</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Total Expenses (Sample)</div>
          <div className="ai-kpi-value">₹5,12,000</div>
          <div className="ai-kpi-sub">Inputs, labour, fuel</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Net Surplus (Sample)</div>
          <div className="ai-kpi-value" style={{ color: 'var(--ai-accent)' }}>₹3,33,000</div>
          <div className="ai-kpi-sub">39.4% illustrative margin</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Outstanding Loans (Sample)</div>
          <div className="ai-kpi-value">₹4,20,000</div>
          <div className="ai-kpi-sub">2 sample active loans</div>
        </div>
      </div>

      <div className="ai-grid-2">
        <div className="ai-card">
          <h3 className="ai-card-title">
            Income vs Expenses
            <PreviewDataBadge />
          </h3>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={FINANCE_MONTHLY_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="income" name="Income (₹)" fill="#166534" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Expenses (₹)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ai-card">
          <h3 className="ai-card-title">
            Monthly Cash Flow
            <PreviewDataBadge />
          </h3>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <AreaChart data={FINANCE_MONTHLY_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="cashFlow"
                  name="Net Cash Flow (₹)"
                  stroke="#16a34a"
                  fill="#bbf7d0"
                  fillOpacity={0.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
