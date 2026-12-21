import React from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SALES_CUSTOMERS, SALES_TREND_DATA } from '../data/aiProDemoData.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function SalesIntelligence() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-kpi-grid">
        <div className="ai-card">
          <div className="ai-kpi-label">Total Sales (Sample)</div>
          <div className="ai-kpi-value">₹8,45,000</div>
          <div className="ai-kpi-sub">22 sample orders</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Active Customers (Sample)</div>
          <div className="ai-kpi-value">4</div>
          <div className="ai-kpi-sub">Wholesale buyers</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Collected (Sample)</div>
          <div className="ai-kpi-value" style={{ color: 'var(--ai-accent)' }}>₹7,30,000</div>
          <div className="ai-kpi-sub">86.4% collected</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Receivables Pending (Sample)</div>
          <div className="ai-kpi-value" style={{ color: '#d97706' }}>₹1,15,000</div>
          <div className="ai-kpi-sub">Across 2 buyers</div>
        </div>
      </div>

      <div className="ai-grid-2">
        <div className="ai-card">
          <h3 className="ai-card-title">
            Sales Trend
            <PreviewDataBadge />
          </h3>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <LineChart data={SALES_TREND_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Line type="monotone" dataKey="sales" name="Sales (₹)" stroke="#166534" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ai-card">
          <h3 className="ai-card-title">
            Customer &amp; Receivables Overview
            <PreviewDataBadge />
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
                {SALES_CUSTOMERS.map((c) => (
                  <tr key={c.name}>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.orders}</td>
                    <td>{c.total}</td>
                    <td>{c.pending}</td>
                    <td>
                      <span className={`ai-status-pill${c.status === 'Pending' ? ' warn' : ''}`}>
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
