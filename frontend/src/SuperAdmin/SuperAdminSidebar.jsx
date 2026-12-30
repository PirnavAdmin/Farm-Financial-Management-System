import React from 'react'
import {
  Activity,
  Blocks,
  Building2,
  ClipboardList,
  LayoutDashboard,
  Plug,
  Settings,
  ShieldCheck,
  Sprout,
  Users,
  X,
} from 'lucide-react'

const NAV_GROUPS = [
  {
    label: 'MAIN',
    items: [
      { key: 'SA_Dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'MANAGE',
    items: [
      { key: 'SA_Companies', label: 'Companies', icon: Building2 },
      { key: 'SA_Users', label: 'Users', icon: Users },
      { key: 'SA_Roles', label: 'Roles', icon: ShieldCheck },
      { key: 'SA_Modules', label: 'Modules', icon: Blocks },
    ],
  },
  {
    label: 'AGRICULTURE',
    items: [
      { key: 'SA_AgriData', label: 'Crop & Farm Data', icon: Sprout },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { key: 'SA_Integrations', label: 'Connected Services', icon: Plug },
      { key: 'SA_Monitoring', label: 'System Health', icon: Activity },
      { key: 'SA_AuditLogs', label: 'Activity History', icon: ClipboardList },
      { key: 'SA_Settings', label: 'Settings', icon: Settings },
    ],
  },
]

export const SUPER_ADMIN_SCREEN_LABELS = NAV_GROUPS.flatMap((g) => g.items).reduce((acc, item) => {
  acc[item.key] = item.label
  return acc
}, {})

export default function SuperAdminSidebar({ active, onSelect, mobileOpen, onCloseMobile }) {
  return (
    <>
      <div
        className={`sa-sidebar-backdrop${mobileOpen ? ' open' : ''}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside className={`sa-sidebar${mobileOpen ? ' open' : ''}`} aria-label="Admin Navigation">
        <div className="sa-sidebar-brand">
          <div className="sa-sidebar-brand-left">
            <img src="/agriman-logo.png" alt="AGRIMAN Logo" className="sa-sidebar-logo" />
            <div>
              <div className="sa-sidebar-brand-title">AGRIMAN</div>
              <div className="sa-sidebar-brand-sub">Admin Panel</div>
            </div>
          </div>
          <button
            type="button"
            className="sa-sidebar-close-btn"
            onClick={onCloseMobile}
            aria-label="Close navigation"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav className="sa-sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="sa-nav-group-label">{group.label}</div>
              <div className="sa-nav-list">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const isActive = active === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`sa-nav-item${isActive ? ' active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        onSelect(item.key)
                        onCloseMobile?.()
                      }}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="sa-sidebar-footer">
          <span>AGRIMAN Admin Panel</span>
        </div>
      </aside>
    </>
  )
}
