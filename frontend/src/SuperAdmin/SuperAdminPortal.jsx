import React from 'react'
import SuperAdminLayout from './SuperAdminLayout.jsx'
import { SuperAdminPreviewProvider } from './SuperAdminPreviewContext.jsx'
import SuperAdminDashboard from './pages/SuperAdminDashboard.jsx'
import Companies from './pages/Companies.jsx'
import AgriculturalData from './pages/AgriculturalData.jsx'
import Integrations from './pages/Integrations.jsx'
import SystemMonitoring from './pages/SystemMonitoring.jsx'
import SuperAdminAuditLogs from './pages/SuperAdminAuditLogs.jsx'
import PlatformSettings from './pages/PlatformSettings.jsx'

function OnboardingScopeNotice({ sectionLabel, onGoToRegistrations }) {
  return (
    <div className="sa-card sa-empty-state" role="alert">
      <strong>Managed by Farm Owner</strong>
      <span>
        {sectionLabel} is managed directly by each account&apos;s Farm Owner inside their own workspace under Settings. Super Admin is focused on account onboarding and primary Farm Owner registration.
      </span>
      <button
        type="button"
        className="sa-btn-accent"
        style={{ marginTop: 14 }}
        onClick={onGoToRegistrations}
      >
        Go to Companies &amp; Individuals
      </button>
    </div>
  )
}

export default function SuperAdminPortal({ active, onSelectScreen, onExitPreview }) {
  const handleSelectScreen = (screenKey) => {
    onSelectScreen?.(screenKey)
  }

  const renderScreen = () => {
    switch (active) {
      case 'SA_Companies':
        return <Companies />
      case 'SA_Users':
        return (
          <OnboardingScopeNotice
            sectionLabel="Employee / User Management"
            onGoToRegistrations={() => handleSelectScreen('SA_Companies')}
          />
        )
      case 'SA_Roles':
        return (
          <OnboardingScopeNotice
            sectionLabel="Employee Roles & Permissions"
            onGoToRegistrations={() => handleSelectScreen('SA_Companies')}
          />
        )
      case 'SA_Modules':
        return (
          <OnboardingScopeNotice
            sectionLabel="Employee Module Access"
            onGoToRegistrations={() => handleSelectScreen('SA_Companies')}
          />
        )
      case 'SA_AgriData':
        return <AgriculturalData />
      case 'SA_Integrations':
        return <Integrations />
      case 'SA_Monitoring':
        return <SystemMonitoring />
      case 'SA_AuditLogs':
        return <SuperAdminAuditLogs />
      case 'SA_Settings':
        return <PlatformSettings />
      case 'SA_Dashboard':
      default:
        return <SuperAdminDashboard onSelectScreen={onSelectScreen} />
    }
  }

  return (
    <SuperAdminPreviewProvider>
      <SuperAdminLayout
        active={active}
        onSelectScreen={handleSelectScreen}
        onExitPreview={onExitPreview}
      >
        {renderScreen()}
      </SuperAdminLayout>
    </SuperAdminPreviewProvider>
  )
}
