import React from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { INVENTORY_LOW_STOCK, INVENTORY_MOVEMENT_DATA } from '../data/aiProDemoData.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function InventoryIntelligence() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-kpi-grid">
        <div className="ai-card">
          <div className="ai-kpi-label">Tracked Products (Sample)</div>
          <div className="ai-kpi-value">48</div>
          <div className="ai-kpi-sub">Seeds, fertilizers, kits</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Low Stock Alerts (Sample)</div>
          <div className="ai-kpi-value" style={{ color: '#d97706' }}>3</div>
          <div className="ai-kpi-sub">Below reorder level</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Total Purchases (Sample)</div>
          <div className="ai-kpi-value">₹1,92,000</div>
          <div className="ai-kpi-sub">Current season preview</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Stock Value (Sample)</div>
          <div className="ai-kpi-value">₹78,500</div>
          <div className="ai-kpi-sub">Estimated on hand</div>
        </div>
      </div>

      <div className="ai-grid-2">
        <div className="ai-card">
          <h3 className="ai-card-title">
            Low Stock Overview
            <PreviewDataBadge />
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
                {INVENTORY_LOW_STOCK.map((row) => (
                  <tr key={row.item}>
                    <td><strong>{row.item}</strong></td>
                    <td>{row.stock}</td>
                    <td>{row.reorder}</td>
                    <td>
                      <span
                        className={`ai-status-pill${
                          row.status === 'Critical' ? ' danger' : row.status === 'Low Stock' ? ' warn' : ''
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="ai-card">
          <h3 className="ai-card-title">
            Product Movement (Purchased vs Used)
            <PreviewDataBadge />
          </h3>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={INVENTORY_MOVEMENT_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="purchased" name="Purchased" fill="#166534" radius={[4, 4, 0, 0]} />
                <Bar dataKey="used" name="Used" fill="#86efac" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
