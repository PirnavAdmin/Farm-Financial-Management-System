import React from 'react'
import { formatInr } from '../services/aiProService.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function AgriculturalIntelligence({ data }) {
  const agri = data || {}
  const crops = Array.isArray(agri.cropPerformance) ? agri.cropPerformance : []
  const pests = Array.isArray(agri.pestAdvisories) ? agri.pestAdvisories : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-kpi-grid">
        <div className="ai-card">
          <div className="ai-kpi-label">Active Season</div>
          <div className="ai-kpi-value" style={{ fontSize: 18 }}>{agri.activeSeason || 'Current'}</div>
          <div className="ai-kpi-sub">{agri.activeSeasonsCount || 0} active season(s)</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Tracked Crops</div>
          <div className="ai-kpi-value">{agri.totalCrops ?? crops.length}</div>
          <div className="ai-kpi-sub">Live crop P&amp;L profiles</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Cultivated Area</div>
          <div className="ai-kpi-value">{agri.totalCultivatedAcres ?? 0} Acres</div>
          <div className="ai-kpi-sub">Across registered farm parcels</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Pest Advisories</div>
          <div className="ai-kpi-value">{agri.pestAdvisoriesCount ?? pests.length}</div>
          <div className="ai-kpi-sub">Matched to active crops</div>
        </div>
      </div>

      <div className="ai-card">
        <h3 className="ai-card-title">
          Live Crop Profitability &amp; Unit Economics
          <PreviewDataBadge label="Live Data" variant="live" />
        </h3>
        <div className="ai-table-wrap">
          <table className="ai-table">
            <thead>
              <tr>
                <th>Crop</th>
                <th>Season</th>
                <th>Area (Acres)</th>
                <th>Income</th>
                <th>Expenses</th>
                <th>Net Profit</th>
                <th>Profit / Acre</th>
                <th>ROI %</th>
              </tr>
            </thead>
            <tbody>
              {crops.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--ai-text-muted)', padding: 18 }}>
                    No crop records found yet.
                  </td>
                </tr>
              ) : (
                crops.map((row, idx) => (
                  <tr key={`${row.cropId ?? 'crop'}-${row.crop}-${idx}`}>
                    <td><strong>{row.crop}</strong></td>
                    <td><span className="ai-status-pill">{row.season || 'Kharif'}</span></td>
                    <td>{row.areaAcres ?? 0}</td>
                    <td>{formatInr(row.totalIncome)}</td>
                    <td>{formatInr(row.totalExpenses)}</td>
                    <td style={{ fontWeight: 600, color: Number(row.netProfit) >= 0 ? 'var(--ai-accent)' : 'var(--ai-danger)' }}>
                      {formatInr(row.netProfit)}
                    </td>
                    <td>{formatInr(row.profitPerAcre)}</td>
                    <td><strong>{Number(row.roiPercent ?? 0).toFixed(1)}%</strong></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ai-grid-3">
        {pests.map((pest) => (
          <div key={pest.name} className="ai-card">
            <h4 className="ai-card-title" style={{ marginBottom: 8 }}>
              {pest.name}
              <PreviewDataBadge label={pest.crop || 'Advisory'} variant="live" />
            </h4>
            <p className="ai-pro-desc" style={{ marginBottom: 6 }}>
              <strong>Signs:</strong> {pest.signs}
            </p>
            <p className="ai-pro-desc">
              <strong>Guidance:</strong> {pest.action}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
