import React from 'react'
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'
import { DEMO_PLATFORM_ACTIVITY } from '../data/superAdminDemoData.js'
import { useSuperAdminPreview } from '../SuperAdminPreviewContext.jsx'

export default function SuperAdminDashboard({ onSelectScreen }) {
  const { isLive, dashboard, companies, users } = useSuperAdminPreview()

  const totalCompanies = isLive && dashboard ? dashboard.totalCompanies : companies.length
  const activeCompanies = isLive && dashboard ? dashboard.activeCompanies : companies.filter((c) => c.status === 'Active').length
  const suspendedCompanies = isLive && dashboard ? dashboard.suspendedCompanies : companies.filter((c) => c.status === 'Suspended').length
  const pendingApprovals = isLive && dashboard ? dashboard.pendingApprovals : companies.filter((c) => c.status === 'Pending Approval').length
  const totalUsers = isLive && dashboard ? dashboard.totalUsers : users.length
  const activeFarmOwners = isLive && dashboard
    ? dashboard.activeFarmOwners
    : users.filter((u) => u.role === 'Farm Owner' && u.status === 'Active').length
  const recentActivity = isLive && dashboard && Array.isArray(dashboard.recentActivity)
    ? dashboard.recentActivity
    : DEMO_PLATFORM_ACTIVITY

  const pct = (val) => (totalCompanies > 0 ? Math.round((val / totalCompanies) * 100) : 0)

  const kpis = [
    { label: 'Total Companies', value: totalCompanies, meta: 'Registered on AGRIMAN', icon: Building2 },
    { label: 'Active Companies', value: activeCompanies, meta: 'Currently active', icon: CheckCircle2 },
    { label: 'Suspended Companies', value: suspendedCompanies, meta: 'Temporarily paused', icon: ShieldAlert },
    { label: 'Total Users', value: totalUsers, meta: 'Across all companies', icon: Users },
    { label: 'Active Farm Owners', value: activeFarmOwners, meta: 'Primary company administrators', icon: UserCheck },
    { label: 'Pending Approvals', value: pendingApprovals, meta: 'Waiting for review', icon: Clock },
  ]

  const recentCompanies = isLive && dashboard && Array.isArray(dashboard.recentCompanies)
    ? dashboard.recentCompanies
    : [...companies]
      .sort((a, b) => (b.registrationDate || '').localeCompare(a.registrationDate || ''))
      .slice(0, 5)

  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Dashboard
            {!isLive && <DemoDataBadge />}
          </h1>
          <p className="sa-page-desc">
            Summary of registered companies, Farm Owners, users, and pending approvals.
          </p>
        </div>
        <div className="sa-page-actions">
          <button type="button" className="sa-btn-secondary" onClick={() => onSelectScreen?.('SA_Users')}>
            View Users
          </button>
          <button type="button" className="sa-btn-accent" onClick={() => onSelectScreen?.('SA_Companies')}>
            Manage Companies
          </button>
        </div>
      </div>

      <section className="sa-kpi-grid" aria-label="Dashboard summary cards">
        {kpis.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="sa-kpi-card">
              <div className="sa-kpi-top">
                <span className="sa-kpi-label">{item.label}</span>
                <span className="sa-kpi-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
              </div>
              <div className="sa-kpi-value">{item.value}</div>
              <div className="sa-kpi-meta">{item.meta}</div>
            </div>
          )
        })}
      </section>

      <section className="sa-two-col">
        <div className="sa-card">
          <div className="sa-card-header">
            <h2 className="sa-card-title">
              Company Status Overview
              {!isLive && <DemoDataBadge label="Sample" />}
            </h2>
          </div>
          <div className="sa-card-body">
            <div className="sa-status-bars">
              <div className="sa-bar-row">
                <div className="sa-bar-meta">
                  <strong>Active Companies</strong>
                  <span>{activeCompanies} ({pct(activeCompanies)}%)</span>
                </div>
                <div className="sa-bar-track">
                  <div className="sa-bar-fill active" style={{ width: `${pct(activeCompanies)}%` }} />
                </div>
              </div>

              <div className="sa-bar-row">
                <div className="sa-bar-meta">
                  <strong>Pending Approvals</strong>
                  <span>{pendingApprovals} ({pct(pendingApprovals)}%)</span>
                </div>
                <div className="sa-bar-track">
                  <div className="sa-bar-fill pending" style={{ width: `${pct(pendingApprovals)}%` }} />
                </div>
              </div>

              <div className="sa-bar-row">
                <div className="sa-bar-meta">
                  <strong>Suspended Companies</strong>
                  <span>{suspendedCompanies} ({pct(suspendedCompanies)}%)</span>
                </div>
                <div className="sa-bar-track">
                  <div className="sa-bar-fill suspended" style={{ width: `${pct(suspendedCompanies)}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="sa-card">
          <div className="sa-card-header">
            <h2 className="sa-card-title">
              Recent User Activity
              {!isLive && <DemoDataBadge label="Sample" />}
            </h2>
          </div>
          <div className="sa-activity-list">
            {recentActivity.length === 0 ? (
              <div className="sa-empty-state">No recent activity yet.</div>
            ) : recentActivity.map((entry) => (
              <div key={entry.id} className="sa-activity-item">
                <span className="sa-activity-dot" aria-hidden="true" />
                <div>
                  <div className="sa-activity-text">{entry.text}</div>
                  <div className="sa-activity-meta">{entry.meta}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="sa-card">
        <div className="sa-card-header">
          <h2 className="sa-card-title">
            Recent Company Registrations
            {!isLive && <DemoDataBadge label="Sample" />}
          </h2>
          <button type="button" className="sa-btn-secondary sa-btn-sm" onClick={() => onSelectScreen?.('SA_Companies')}>
            <span>View All</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Company ID</th>
                <th>Company Name</th>
                <th>Type</th>
                <th>Farm Owner</th>
                <th>Registration Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentCompanies.map((c) => {
                const statusClass =
                  c.status === 'Active'
                    ? 'sa-status-success'
                    : c.status === 'Pending Approval'
                    ? 'sa-status-warning'
                    : 'sa-status-danger'
                return (
                  <tr key={c.id}>
                    <td><strong>{c.code}</strong></td>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.type}</td>
                    <td>{c.ownerName}</td>
                    <td>{c.registrationDate}</td>
                    <td><span className={`sa-status ${statusClass}`}>{c.status}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
