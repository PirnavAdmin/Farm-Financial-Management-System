import React from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatInr } from '../services/aiProService.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function InventoryIntelligence({ data }) {
  const inv = data || {}
  const lowStockItems = Array.isArray(inv.lowStockItems) ? inv.lowStockItems : []
  const movementData = Array.isArray(inv.movementData) ? inv.movementData : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-kpi-grid">
        <div className="ai-card">
          <div className="ai-kpi-label">Tracked Products</div>
          <div className="ai-kpi-value">{inv.trackedProducts ?? 0}</div>
          <div className="ai-kpi-sub">Active inventory catalog</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Low Stock Alerts</div>
          <div className="ai-kpi-value" style={{ color: Number(inv.lowStockCount) > 0 ? '#d97706' : 'var(--ai-accent)' }}>
            {inv.lowStockCount ?? 0}
          </div>
          <div className="ai-kpi-sub">Below reorder threshold</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Total Purchases</div>
          <div className="ai-kpi-value">{formatInr(inv.totalPurchases)}</div>
          <div className="ai-kpi-sub">Recorded input purchases</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Stock Value</div>
          <div className="ai-kpi-value">{formatInr(inv.stockValue)}</div>
          <div className="ai-kpi-sub">Current warehouse valuation</div>
        </div>
      </div>

      <div className="ai-grid-2">
        <div className="ai-card">
          <h3 className="ai-card-title">
            Stock &amp; Reorder Alerts
            <PreviewDataBadge label="Live Data" variant="live" />
          </h3>
          <div className="ai-table-wrap">
            <table className="ai-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>In Stock</th>
                  <th>Reorder Level</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {lowStockItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--ai-text-muted)', padding: 18 }}>
                      All tracked inventory items are adequately stocked.
                    </td>
                  </tr>
                ) : (
                  lowStockItems.map((row, idx) => (
                    <tr key={`${row.productId}-${row.item}-${idx}`}>
                      <td><strong>{row.item}</strong></td>
                      <td>{row.stock} {row.unit || ''}</td>
                      <td>{row.reorder}</td>
                      <td>
                        <span
                          className={`ai-status-pill${
                            /critical|out/i.test(row.status) ? ' danger' : /low/i.test(row.status) ? ' warn' : ''
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="ai-card">
          <h3 className="ai-card-title">
            Stock by Category (Available vs Consumed)
            <PreviewDataBadge label="Live Data" variant="live" />
          </h3>
          <div style={{ width: '100%', height: 240 }}>
            {movementData.length === 0 ? (
              <div style={{ paddingTop: 90, textAlign: 'center', color: 'var(--ai-text-muted)', fontSize: 13 }}>
                No inventory category movement recorded yet.
              </div>
            ) : (
              <ResponsiveContainer>
                <BarChart data={movementData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="purchased" name="Available + Used" fill="#166534" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="used" name="Consumed" fill="#86efac" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
