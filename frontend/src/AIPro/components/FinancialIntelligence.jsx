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
import { formatInr } from '../services/aiProService.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function FinancialIntelligence({ data }) {
  const fin = data || {}
  const monthly = Array.isArray(fin.monthlyData) ? fin.monthlyData : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-kpi-grid">
        <div className="ai-card">
          <div className="ai-kpi-label">Total Income</div>
          <div className="ai-kpi-value">{formatInr(fin.totalIncome)}</div>
          <div className="ai-kpi-sub">Crop sales &amp; farm income</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Total Expenses</div>
          <div className="ai-kpi-value">{formatInr(fin.totalExpenses)}</div>
          <div className="ai-kpi-sub">Inputs, labour, machinery</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Net Profit</div>
          <div className="ai-kpi-value" style={{ color: Number(fin.netProfit) >= 0 ? 'var(--ai-accent)' : 'var(--ai-danger)' }}>
            {formatInr(fin.netProfit)}
          </div>
          <div className="ai-kpi-sub">{Number(fin.profitMarginPercent ?? 0).toFixed(1)}% operating margin</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Outstanding Loans</div>
          <div className="ai-kpi-value">{formatInr(fin.outstandingLoans)}</div>
          <div className="ai-kpi-sub">{fin.activeLoansCount ?? 0} active loan(s)</div>
        </div>
      </div>

      <div className="ai-grid-2">
        <div className="ai-card">
          <h3 className="ai-card-title">
            Income vs Expenses
            <PreviewDataBadge label="Live Data" variant="live" />
          </h3>
          <div style={{ width: '100%', height: 260 }}>
            {monthly.length === 0 ? (
              <div style={{ paddingTop: 90, textAlign: 'center', color: 'var(--ai-text-muted)', fontSize: 13 }}>
                No monthly financial records available yet.
              </div>
            ) : (
              <ResponsiveContainer>
                <BarChart data={monthly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(val) => formatInr(val)} />
                  <Legend />
                  <Bar dataKey="income" name="Income (₹)" fill="#166534" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expense" name="Expenses (₹)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="ai-card">
          <h3 className="ai-card-title">
            Monthly Cash Flow
            <PreviewDataBadge label="Live Data" variant="live" />
          </h3>
          <div style={{ width: '100%', height: 260 }}>
            {monthly.length === 0 ? (
              <div style={{ paddingTop: 90, textAlign: 'center', color: 'var(--ai-text-muted)', fontSize: 13 }}>
                No monthly cash flow records available yet.
              </div>
            ) : (
              <ResponsiveContainer>
                <AreaChart data={monthly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(val) => formatInr(val)} />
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
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
