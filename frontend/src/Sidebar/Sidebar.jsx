import React from 'react'
import './Sidebar.css'
import {
  ChevronDownIcon,
  ChevronUpIcon,
  getMainIcon,
  getChildIcon
} from './SidebarIcons'
import { useLocalization } from '../LocalizationContext.jsx'

export const defaultSidebarMenuGroups = [
  { label: 'Dashboard' },
  {
    label: 'Masters',
    children: [
      'Farmers',
      'Farms',
      'Crops',
      'Products',
      'Suppliers'
    ]
  },
  {
    label: 'Agriculture',
    children: [
      'Crop Season',
      'Crop Activities',
      'Labour Management',
      'Machinery Usage'
    ]
  },
  {
    label: 'Finance',
    children: [
      'Income',
      'Expenses',
      'Payments',
      'Receipts',
      'Loans & Finance',
      'Bank Accounts'
    ]
  },
  {
    label: 'Inventory',
    children: [
      'Purchases',
      'Stock In',
      'Stock Out',
      'Stock Transfer',
      'Stock Adjustment',
      'Stock Ledger',
      'Low Stock'
    ]
  },
  {
    label: 'Sales',
    children: ['Customers', 'Sales', 'Receivables']
  },
  { label: 'Reports' },
  { label: 'Notifications' },
  { label: 'Settings' },
  { label: 'Help & Support' }
]

export default function Sidebar({
  active = 'Dashboard',
  selectItem,
  expanded = {},
  setExpanded,
  sidebarCollapsed = false,
  mobileOpen = false,
  onCloseMobile,
  notificationCount = 3,
  menuGroups = defaultSidebarMenuGroups
}) {
  const { t } = useLocalization()

  const isMatchActive = (child) => {
    if (child === active) return true
    if ((child === 'Loans & Finance' || child === 'Loans') && (active === 'Loans' || active === 'Loans & Finance')) {
      return true
    }
    if (
      child === 'Labour Management' &&
      (active === 'Labour Management' ||
        active === 'Labour Attendance' ||
        active === 'Labour' ||
        active === 'Labour Master' ||
        active === 'Labour Payments')
    ) {
      return true
    }
    return false
  }

  const handleGroupClick = (group) => {
    if (group.children && group.children.length > 0) {
      if (setExpanded) {
        setExpanded((current) => (
          current[group.label] ? {} : { [group.label]: true }
        ))
      }
    } else {
      if (selectItem) {
        selectItem(group.label)
      }
    }
  }

  const handleSubmenuClick = (child) => {
    if (selectItem) {
      selectItem(child)
    }
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}>
        {/* 1. Branding Header */}
        <div className="sidebar-brand-section">
          <a
            className="sidebar-brand"
            href="/dashboard"
            onClick={(e) => {
              e.preventDefault()
              selectItem && selectItem('Dashboard')
            }}
            title="AGRIMAN - Farm Financial Management"
          >
            <img
              className="sidebar-logo"
              src="/agriman-logo.png"
              alt="AGRIMAN Logo"
            />
            <div className="sidebar-brand-text">
              <span className="sidebar-brand-title">
                AGRIMAN<sup>®</sup>
              </span>
              <span className="sidebar-brand-sub">Farm Financial Management</span>
            </div>
          </a>
          <button
            type="button"
            className="sidebar-mobile-close"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

      <div className="sidebar-divider" />

      {/* 2. Workspace Label */}
      <div className="sidebar-workspace-header">
        <span className="workspace-text">{t('WORKSPACE')}</span>
      </div>

      {/* 3. Main Navigation List */}
      <nav className="sidebar-nav" aria-label="Main navigation">
        {menuGroups.map((group) => {
          const hasChildren = Boolean(group.children && group.children.length > 0)
          const isOpen = Boolean(expanded[group.label])
          const MainIcon = getMainIcon(group.label)

          // Direct match or one of its children is active
          const isDirectActive =
            active === group.label ||
            (group.label === 'Settings' &&
              ['Users', 'Roles', 'Company', 'Audit Log'].includes(active)) ||
            (group.label === 'Reports' &&
              (active === 'Reports' ||
                active.startsWith('Reports/') ||
                active.startsWith('Reports:') ||
                active === 'Profit & Loss' ||
                active === 'P&L' ||
                active === 'Cash Flow' ||
                active === 'Payables'))
          const hasActiveChild = hasChildren && group.children.some(isMatchActive)

          // State classes
          const isActive = isDirectActive && !hasChildren
          const isExpandedOpen = hasChildren && isOpen

          return (
            <React.Fragment key={group.label}>
              {/* Subtle divider separating Notifications & Settings */}
              {group.label === 'Notifications' && (
                <div className="sidebar-group-divider" />
              )}

              <div className="sidebar-menu-group">
                <button
                  type="button"
                  className={`sidebar-menu-item${isActive ? ' active' : ''}${
                    isExpandedOpen ? ' expanded-open' : ''
                  }${hasActiveChild && !isOpen ? ' has-active-child' : ''}`}
                  aria-expanded={hasChildren ? isOpen : undefined}
                  onClick={() => handleGroupClick(group)}
                >
                  <span className="sidebar-item-icon" aria-hidden="true">
                    <MainIcon size={18} />
                  </span>

                  <span className="sidebar-item-label">{t(group.label)}</span>

                  {/* Notifications Badge */}
                  {group.label === 'Notifications' && (
                    <span className="sidebar-badge">{notificationCount}</span>
                  )}

                  {/* Expand/Collapse Chevron */}
                  {hasChildren && (
                    <span className="sidebar-chevron" aria-hidden="true">
                      {isOpen ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
                    </span>
                  )}
                </button>

                {/* Submenu Tree */}
                {hasChildren && isOpen && (
                  <div className="sidebar-submenu">
                    {group.children.map((child) => {
                      const isSelected = isMatchActive(child)
                      const ChildIcon = getChildIcon(group.label, child)

                      return (
                        <button
                          type="button"
                          key={child}
                          className={`sidebar-submenu-item${isSelected ? ' selected' : ''}`}
                          onClick={() => handleSubmenuClick(child)}
                        >
                          <span className="sidebar-submenu-icon" aria-hidden="true">
                            <ChildIcon size={18} />
                          </span>
                          <span className="sidebar-submenu-label">{t(child)}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </React.Fragment>
          )
        })}
      </nav>
    </aside>
    </>
  )
}
