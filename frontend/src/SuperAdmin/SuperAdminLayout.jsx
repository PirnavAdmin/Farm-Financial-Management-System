import React, { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import './superAdmin.css'
import SuperAdminSidebar from './SuperAdminSidebar.jsx'
import SuperAdminHeader from './SuperAdminHeader.jsx'
import { hasSuperAdminToken } from '../services/superAdminService.js'

export default function SuperAdminLayout({ active, onSelectScreen, onExitPreview, children }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const isLive = hasSuperAdminToken()

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return (
    <div className="sa-portal">
      <SuperAdminSidebar
        active={active}
        onSelect={onSelectScreen}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="sa-main-wrap">
        <SuperAdminHeader
          active={active}
          onToggleMobile={() => setMobileOpen((prev) => !prev)}
          onExitPreview={onExitPreview}
        />

        {!isLive && (
          <div className="sa-demo-banner" role="status">
            <AlertCircle size={15} aria-hidden="true" />
            <span>
              Preview Mode: This page currently uses sample data. Live system connection is not enabled.
            </span>
          </div>
        )}

        <main className="sa-content">
          {children}
        </main>

        <footer className="sa-footer">
          <span>© 2026 AGRIMAN Admin Panel</span>
          <span>
            {isLive
              ? 'Live system — connected to AGRIMAN Platform API'
              : 'Preview mode — changes are not saved to the live system.'}
          </span>
        </footer>
      </div>
    </div>
  )
}
