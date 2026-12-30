import React, { useState } from 'react'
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
  const [usersCompanyId, setUsersCompanyId] = useState('All')
  const [modulesCompanyId, setModulesCompanyId] = useState('')

  const handleManageCompanyUsers = (companyId) => {
    setUsersCompanyId(companyId ? String(companyId) : 'All')
    onSelectScreen?.('SA_Users')
  }

  const handleManageCompanyModules = (companyId) => {
    setModulesCompanyId(companyId ? String(companyId) : '')
    onSelectScreen?.('SA_Modules')
  }

  const handleSelectScreen = (screenKey) => {
    if (screenKey === 'SA_Users' && active !== 'SA_Users') {
      setUsersCompanyId('All')
    }
    onSelectScreen?.(screenKey)
  }

  const renderScreen = () => {
    switch (active) {
      case 'SA_Companies':
        return (
          <Companies
            onManageUsers={handleManageCompanyUsers}
            onManageModules={handleManageCompanyModules}
          />
        )
      case 'SA_Users':
        return <SuperAdminUsers key={usersCompanyId} initialCompanyId={usersCompanyId} />
      case 'SA_Roles':
        return <SuperAdminRoles />
      case 'SA_Modules':
        return <ModuleManagement key={modulesCompanyId || 'default'} initialCompanyId={modulesCompanyId} />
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
