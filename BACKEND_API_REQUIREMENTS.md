# BACKEND API REQUIREMENTS & DEPENDENCIES

**Note:** Per strict frontend-only scope, NO backend controllers, services, DTOs, SQL scripts, or migrations were modified. This report documents every backend capability required to complete end-to-end onboarding and RBAC.

---

| # | Capability | Existing Endpoint (if any) | Missing Capability / Required Change | Priority |
| --- | --- | --- | --- | --- |
| 1 | Company & Individual Onboarding | `POST /api/v1/super-admin/companies` | Wrap onboarding in `db.Database.CreateExecutionStrategy().ExecuteAsync(...)` to eliminate `MySqlRetryingExecutionStrategy does not support user-initiated transactions.` | **P0** |
| 2 | Manual Company Code | `CompanyOnboardingDto` | Add optional `Code` field with unique constraint validation (`PAF-001`, `JAF-001`) or confirm auto-generated `CMP-NNN` policy | **P1** |
| 3 | Atomic Multi-Farm & Parcel Onboarding | None inside onboarding DTO | Accept optional `farms[]` and nested `parcels[]` (Owned / Leased-in / Leased-out) during registration, or expose a transactional bulk endpoint | **P0** |
| 4 | Login Invitation / Password Setup | `POST /api/v1/super-admin/companies` | Support password setup or email invitation flow for Primary Farm Owner without exposing plaintext passwords | **P0** |
| 5 | Total Registered Farms KPI | `GET /api/v1/super-admin/companies` summary | Add `TotalCompanyAccounts`, `TotalIndividualAccounts`, and `TotalRegisteredFarms` to `SuperAdminCompaniesSummaryDto` | **P1** |
| 6 | Account-Scoped Employee Management | `/api/v1/users` | Strictly scope employee CRUD, search, and pagination to the authenticated Farm Owner's `companyId`/`tenantId` | **P0** |
| 7 | Account-Scoped Roles | `/api/v1/roles` | Support tenant-scoped roles so editing a role in Company A never affects Company B | **P0** |
| 8 | Explicit Deny Permission Overrides | `GET/PUT /api/v1/users/{id}/permissions` | Current `AuthController.GetEffectivePermissions` performs additive union (`role ∪ direct`). Add `effect: 'allow' | 'deny'` support to override inherited role permissions | **P1** |
| 9 | Farm-Wise Access Assignments | Missing | Add `user_farm_assignments` mapping and return `allowedFarmIds[]` in `/api/v1/auth/me` and login response | **P0** |
| 10 | Server-Side Farm Scope Enforcement | All business controllers | Enforce `tenantId` AND `allowedFarmIds` on Dashboard, Farms, Agriculture, Labour, Machinery, Finance, Inventory, Sales, Reports, Notifications, and Exports | **P0** |
| 11 | Lease Overlap & Area Enforcement | Land/Lease endpoints | Enforce `leasedOutArea <= availableOwnedArea`, date ordering, and non-overlapping lease periods server-side inside transactions | **P1** |
| 12 | Onboarding-Only Super Admin Policy | Super Admin controllers | Restrict onboarding-only Super Admin role from employee operational endpoints when required by product policy | **P1** |
| 13 | Partial Failure / Idempotency | `POST /api/v1/super-admin/companies` | Add idempotency key header support to prevent duplicate company/owner creation on retry | **P1** |
| 14 | Active Backend Deployment | Remote tunnel (`frontend/.env`) | Restore reachable backend URL (current tunnel previously returned HTTP `502` / timeout) | **P0** |
