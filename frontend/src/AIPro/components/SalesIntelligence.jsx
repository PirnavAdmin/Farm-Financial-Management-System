import React from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatInr } from '../services/aiProService.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function SalesIntelligence({ data }) {
  const sales = data || {}
  const trend = Array.isArray(sales.salesTrend) ? sales.salesTrend : []
  const customers = Array.isArray(sales.customers) ? sales.customers : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-kpi-grid">
        <div className="ai-card">
          <div className="ai-kpi-label">Total Sales</div>
          <div className="ai-kpi-value">{formatInr(sales.totalSales)}</div>
          <div className="ai-kpi-sub">{sales.totalOrders ?? 0} order(s)</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Active Buyers</div>
          <div className="ai-kpi-value">{sales.activeCustomers ?? customers.length}</div>
          <div className="ai-kpi-sub">Wholesale &amp; mandi buyers</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Collected</div>
          <div className="ai-kpi-value" style={{ color: 'var(--ai-accent)' }}>{formatInr(sales.collectedAmount)}</div>
          <div className="ai-kpi-sub">{Number(sales.collectionRatePercent ?? 0).toFixed(1)}% collected</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Receivables Pending</div>
          <div className="ai-kpi-value" style={{ color: Number(sales.pendingReceivables) > 0 ? '#d97706' : 'var(--ai-accent)' }}>
            {formatInr(sales.pendingReceivables)}
          </div>
          <div className="ai-kpi-sub">Outstanding buyer balance</div>
        </div>
      </div>

      <div className="ai-grid-2">
        <div className="ai-card">
          <h3 className="ai-card-title">
            Sales Trend
            <PreviewDataBadge label="Live Data" variant="live" />
          </h3>
          <div style={{ width: '100%', height: 240 }}>
            {trend.length === 0 ? (
              <div style={{ paddingTop: 90, textAlign: 'center', color: 'var(--ai-text-muted)', fontSize: 13 }}>
                No sales trend data recorded yet.
              </div>
            ) : (
              <ResponsiveContainer>
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(val) => formatInr(val)} />
                  <Line type="monotone" dataKey="sales" name="Sales (₹)" stroke="#166534" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="ai-card">
          <h3 className="ai-card-title">
            Customer &amp; Receivables Overview
            <PreviewDataBadge label="Live Data" variant="live" />
          </h3>
          <div className="ai-table-wrap">
            <table className="ai-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Orders</th>
                  <th>Total</th>
                  <th>Pending</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ai-text-muted)', padding: 18 }}>
                      No customer sales recorded yet.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.name}>
                      <td><strong>{c.name}</strong></td>
                      <td>{c.orders}</td>
                      <td>{c.total}</td>
                      <td>{c.pending}</td>
                      <td>
                        <span className={`ai-status-pill${c.status === 'Pending' || c.status === 'Partial' ? ' warn' : ''}`}>
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
