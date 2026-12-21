import React from 'react'
import { AGRI_RECOMMENDATIONS, PEST_GUIDANCE } from '../data/aiProDemoData.js'
import PreviewDataBadge from './PreviewDataBadge.jsx'

export default function AgriculturalIntelligence() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="ai-kpi-grid">
        <div className="ai-card">
          <div className="ai-kpi-label">Active Season Guide</div>
          <div className="ai-kpi-value">Kharif</div>
          <div className="ai-kpi-sub">Sample regional calendar</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Top Recommended Crops</div>
          <div className="ai-kpi-value">4</div>
          <div className="ai-kpi-sub">Matched to soil &amp; irrigation</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Soil &amp; Water Focus</div>
          <div className="ai-kpi-value">Drip</div>
          <div className="ai-kpi-sub">Illustrative water-saving guide</div>
        </div>
        <div className="ai-card">
          <div className="ai-kpi-label">Pest Advisories</div>
          <div className="ai-kpi-value">3</div>
          <div className="ai-kpi-sub">Preview scouting reminders</div>
        </div>
      </div>

      <div className="ai-card">
        <h3 className="ai-card-title">
          Crop Recommendations &amp; Variety Comparison
          <PreviewDataBadge />
        </h3>
        <div className="ai-table-wrap">
          <table className="ai-table">
            <thead>
              <tr>
                <th>Crop / Variety</th>
                <th>Season</th>
                <th>Soil Suitability</th>
                <th>Irrigation</th>
                <th>Duration</th>
                <th>Est. Yield (Sample)</th>
              </tr>
            </thead>
            <tbody>
              {AGRI_RECOMMENDATIONS.map((row) => (
                <tr key={row.crop}>
                  <td><strong>{row.crop}</strong></td>
                  <td><span className="ai-status-pill">{row.season}</span></td>
                  <td>{row.soil}</td>
                  <td>{row.irrigation}</td>
                  <td>{row.duration}</td>
                  <td>{row.estYield}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ai-grid-3">
        {PEST_GUIDANCE.map((pest) => (
          <div key={pest.name} className="ai-card">
            <h4 className="ai-card-title" style={{ marginBottom: 8 }}>
              {pest.name}
              <PreviewDataBadge label="Guide" />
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
