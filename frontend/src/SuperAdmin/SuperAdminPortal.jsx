import React from 'react'
import SuperAdminLayout from './SuperAdminLayout.jsx'
import { SuperAdminPreviewProvider } from './SuperAdminPreviewContext.jsx'
import SuperAdminDashboard from './pages/SuperAdminDashboard.jsx'
import Companies from './pages/Companies.jsx'
import SuperAdminUsers from './pages/SuperAdminUsers.jsx'
import SuperAdminRoles from './pages/SuperAdminRoles.jsx'
import ModuleManagement from './pages/ModuleManagement.jsx'
import AgriculturalData from './pages/AgriculturalData.jsx'
import Integrations from './pages/Integrations.jsx'
import SystemMonitoring from './pages/SystemMonitoring.jsx'
import SuperAdminAuditLogs from './pages/SuperAdminAuditLogs.jsx'
import PlatformSettings from './pages/PlatformSettings.jsx'

export default function SuperAdminPortal({ active, onSelectScreen, onExitPreview }) {
  const renderScreen = () => {
    switch (active) {
      case 'SA_Companies':
        return <Companies />
      case 'SA_Users':
        return <SuperAdminUsers />
      case 'SA_Roles':
        return <SuperAdminRoles />
      case 'SA_Modules':
        return <ModuleManagement />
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
        onSelectScreen={onSelectScreen}
        onExitPreview={onExitPreview}
      >
        {renderScreen()}
      </SuperAdminLayout>
    </SuperAdminPreviewProvider>
  )
}
