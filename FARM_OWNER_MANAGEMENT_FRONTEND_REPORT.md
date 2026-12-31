# FARM OWNER MANAGEMENT — FRONTEND REPORT

**Project:** AGRIMAN – Farm Financial Management System  
**Scope:** Strictly **Frontend Only** audit and reuse mapping for Farm Owner workspace.

---

## 1. Existing Workspace Modules Audited
Under `frontend/src/Settings/`:
- `Users/Users.jsx` — Farm Owner Employee / User Management screen
- `Roles/roles.jsx` — Roles & Permissions screen
- `Company/company.jsx` — Account / Company Settings
- `Audit Log/audit log.jsx` — Account Activity History
- `Help Support/help support.jsx` — Help & Support

Under `frontend/src/SuperAdmin/components/` (reusable patterns preserved, not deleted):
- `AssignedUsersDrawer.jsx`
- `RolePermissionsDrawer.jsx`
- `UserPermissionsModal.jsx`

## 2. Account Parity (Company vs Individual)
- Both **Company** and **Individual** accounts represent independent tenant accounts with a **Primary Farm Owner** admin.
- The only registration difference is that Company accounts collect organization details, while Individual accounts do not.
- Individual accounts are **not** treated as employees and retain full farm & employee management capabilities when authorized by the backend.

## 3. Required Backend Scoping (Not Faked in Frontend)
- Employee creation, role assignment, individual permission overrides, and farm-wise access assignments must be strictly scoped by the backend to the authenticated Farm Owner's account ID (`tenantId` / `companyId`).
- Global role update APIs must **never** be used for account-specific role changes.
- See [BACKEND_API_REQUIREMENTS.md](./BACKEND_API_REQUIREMENTS.md) for full endpoint specifications.

## 4. Remaining Limitations
- Account-scoped employee roles, multi-farm assignment APIs, and explicit deny permission overrides require backend support.
- Live Farm Owner login E2E verification is **BLOCKED** while the remote backend server is offline (`502` / timeout).
