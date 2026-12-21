import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { INITIAL_COMPANIES, INITIAL_USERS } from './data/superAdminDemoData.js'
import superAdminService, { hasSuperAdminToken } from '../services/superAdminService.js'

const SuperAdminPreviewContext = createContext(null)

export function SuperAdminPreviewProvider({ children }) {
  const isLive = hasSuperAdminToken()
  const [companies, setCompanies] = useState(() => (isLive ? [] : INITIAL_COMPANIES))
  const [users, setUsers] = useState(() => (isLive ? [] : INITIAL_USERS))
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(isLive)
  const [apiError, setApiError] = useState('')

  const refreshAll = useCallback(async () => {
    if (!hasSuperAdminToken()) return
    setLoading(true)
    setApiError('')
    try {
      const [cmpRes, usrRes, dashRes] = await Promise.all([
        superAdminService.getCompanies({ pageSize: 200 }),
        superAdminService.getUsers({ pageSize: 200 }),
        superAdminService.getDashboard(),
      ])
      setCompanies(Array.isArray(cmpRes?.items) ? cmpRes.items : [])
      setUsers(Array.isArray(usrRes?.items) ? usrRes.items : [])
      setDashboard(dashRes || null)
    } catch (err) {
      setApiError(err?.friendlyMessage || err?.message || 'Failed to load Super Admin data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isLive) {
      refreshAll()
    }
  }, [isLive, refreshAll])

  const addCompanyWithOwner = useCallback(async (payload) => {
    if (hasSuperAdminToken()) {
      const res = await superAdminService.createCompany(payload)
      await refreshAll()
      return res?.company || res
    }

    const nextId = Date.now()
    const nextNum = String(companies.length + 1).padStart(3, '0')
    if (payload.registrationType === 'individual') {
      const { individual } = payload
      const newCompany = {
        id: nextId,
        code: `CMP-${nextNum}`,
        name: individual.name.trim(),
        type: 'Individual',
        registrationNumber: null,
        ownerName: individual.name.trim(),
        email: individual.email.trim(),
        phone: individual.mobile.trim(),
        altContact: individual.altContact?.trim() || '',
        address: individual.address.trim(),
        registrationDate: new Date().toISOString().slice(0, 10),
        status: 'Pending Approval',
      }
      const newOwnerUser = {
        id: nextId + 1,
        companyId: nextId,
        companyName: newCompany.name,
        name: individual.name.trim(),
        email: individual.email.trim(),
        mobile: individual.mobile.trim(),
        role: 'Farm Owner',
        isPrimaryOwner: true,
        status: 'Active',
        lastLogin: 'Never (Preview)',
      }
      setCompanies((prev) => [newCompany, ...prev])
      setUsers((prev) => [newOwnerUser, ...prev])
      return newCompany
    }

    const { company, owner } = payload
    const newCompany = {
      id: nextId,
      code: `CMP-${nextNum}`,
      name: company.name.trim(),
      type: 'Organization',
      registrationNumber: company.registrationNumber?.trim() || null,
      ownerName: owner.name.trim(),
      email: company.email.trim(),
      phone: company.phone.trim(),
      address: company.address.trim(),
      registrationDate: new Date().toISOString().slice(0, 10),
      status: 'Pending Approval',
    }
    const newOwnerUser = {
      id: nextId + 1,
      companyId: nextId,
      companyName: newCompany.name,
      name: owner.name.trim(),
      email: owner.email.trim(),
      mobile: owner.mobile.trim(),
      role: 'Farm Owner',
      isPrimaryOwner: true,
      status: 'Active',
      lastLogin: 'Never (Preview)',
    }
    setCompanies((prev) => [newCompany, ...prev])
    setUsers((prev) => [newOwnerUser, ...prev])
    return newCompany
  }, [companies.length, refreshAll])

  const updateCompany = useCallback(async (id, updates) => {
    if (hasSuperAdminToken()) {
      const updated = await superAdminService.updateCompany(id, updates)
      await refreshAll()
      return updated
    }
    setCompanies((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)))
    if (updates.name) {
      setUsers((prev) => prev.map((u) => (u.companyId === id ? { ...u, companyName: updates.name } : u)))
    }
    return updates
  }, [refreshAll])

  const setCompanyStatus = useCallback(async (id, status, reason = '') => {
    if (hasSuperAdminToken()) {
      const updated = await superAdminService.updateCompanyStatus(id, status, reason)
      await refreshAll()
      return updated
    }
    setCompanies((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)))
    return { id, status }
  }, [refreshAll])

  const addUser = useCallback(async (payload) => {
    if (hasSuperAdminToken()) {
      const created = await superAdminService.createUser(payload)
      await refreshAll()
      return created
    }
    const nextId = Date.now()
    if (payload.accountType === 'individual') {
      const newUser = {
        id: nextId,
        accountType: 'Individual',
        companyId: null,
        companyName: 'Individual (Personal)',
        name: payload.name.trim(),
        email: payload.email.trim(),
        mobile: payload.mobile.trim(),
        altContact: payload.altContact?.trim() || '',
        role: payload.role,
        isPrimaryOwner: payload.role === 'Farm Owner',
        status: payload.status || 'Active',
        lastLogin: 'Never (Preview)',
      }
      setUsers((prev) => [newUser, ...prev])
      return newUser
    }
    const matchedCompany = companies.find((c) => String(c.id) === String(payload.companyId))
    const newUser = {
      id: nextId,
      accountType: 'Company',
      companyId: matchedCompany ? matchedCompany.id : null,
      companyName: matchedCompany ? matchedCompany.name : 'Unassigned',
      name: payload.name.trim(),
      email: payload.email.trim(),
      mobile: payload.mobile.trim(),
      role: payload.role,
      isPrimaryOwner: payload.role === 'Farm Owner',
      status: payload.status || 'Active',
      lastLogin: 'Never (Preview)',
    }
    setUsers((prev) => [newUser, ...prev])
    return newUser
  }, [companies, refreshAll])

  const updateUser = useCallback(async (id, updates) => {
    if (hasSuperAdminToken()) {
      const updated = await superAdminService.updateUser(id, updates)
      await refreshAll()
      return updated
    }
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id !== id) return u
        const matchedCompany = updates.companyId
          ? companies.find((c) => String(c.id) === String(updates.companyId))
          : null
        return {
          ...u,
          ...updates,
          companyId: matchedCompany ? matchedCompany.id : u.companyId,
          companyName: matchedCompany ? matchedCompany.name : u.companyName,
          isPrimaryOwner: updates.role ? updates.role === 'Farm Owner' : u.isPrimaryOwner,
        }
      })
    )
    return updates
  }, [companies, refreshAll])

  const toggleUserStatus = useCallback(async (id, currentStatus) => {
    const nextIsActive = currentStatus ? currentStatus !== 'Active' : undefined
    if (hasSuperAdminToken()) {
      const target = users.find((u) => u.id === id)
      const isActive = nextIsActive !== undefined ? nextIsActive : target?.status !== 'Active'
      const updated = await superAdminService.updateUserStatus(id, isActive)
      await refreshAll()
      return updated
    }
    setUsers((prev) =>
      prev.map((u) =>
        u.id === id ? { ...u, status: u.status === 'Active' ? 'Inactive' : 'Active' } : u
      )
    )
    return { id }
  }, [refreshAll, users])

  return (
    <SuperAdminPreviewContext.Provider
      value={{
        isLive,
        loading,
        apiError,
        dashboard,
        companies,
        users,
        refreshAll,
        addCompanyWithOwner,
        updateCompany,
        setCompanyStatus,
        addUser,
        updateUser,
        toggleUserStatus,
      }}
    >
      {children}
    </SuperAdminPreviewContext.Provider>
  )
}

export function useSuperAdminPreview() {
  const ctx = useContext(SuperAdminPreviewContext)
  if (!ctx) {
    throw new Error('useSuperAdminPreview must be used inside SuperAdminPreviewProvider')
  }
  return ctx
}
