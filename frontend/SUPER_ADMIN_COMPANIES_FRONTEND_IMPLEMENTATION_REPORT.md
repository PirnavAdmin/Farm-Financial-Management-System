# AGRIMAN – Super Admin Companies Frontend Implementation Report

**Route:** `/super-admin/companies`  
**Scope:** Strictly **FRONTEND ONLY** (no backend controllers, DTOs, database tables, SQL queries, other Super Admin modules, or global CSS modified).

---

## A. Existing Implementation Audit

Files inspected and reused:
- `frontend/src/SuperAdmin/pages/Companies.jsx`
- `frontend/src/SuperAdmin/components/CompanyDetailModal.jsx`
- `frontend/src/SuperAdmin/components/AddCompanyWizard.jsx`
- `frontend/src/SuperAdmin/superAdminCompanyUtils.js`
- `frontend/src/services/superAdminService.js`
- `frontend/src/SuperAdmin/superAdmin.css`
- Read-only DTO verification: `backend/AgriMan.Unified.Api/DTOs/SuperAdmin/SuperAdminDtos.cs` (`CompanyOnboardingDto`, `SuperAdminCompaniesSummaryDto`)

Already working functionality preserved:
- Server-side paginated listing (`GET /api/v1/super-admin/companies`)
- Debounced search, registration type filter (`All`, `Individual`, `Company`), status filter (`All`, `Active`, `Inactive`, `Suspended`, `Pending Approval`), and Clear Filters
- Three-step Company registration wizard (`Company Details` → `Primary Farm Owner` → `Review & Confirm`) and two-step Individual registration flow with session draft persistence
- Edit modal, Activate / Deactivate / Suspend / Delete confirmation dialogs, and `SaveToast` notifications
- 4 KPI cards backed by `summary` or complete snapshot (never paginated slice totals)

---

## B. Key Gaps Found & Fixed

1. **Page Header Alignment & Copy**:
   - Standardized to title **`Companies`** and subtitle **`Manage registered companies, primary administrators and company access.`**
   - Right-aligned `Refresh | + Add Company` buttons with `44px` height and `12px` gap.
2. **Missing Company Overview Drawer**:
   - Created `frontend/src/SuperAdmin/components/CompanyOverviewDrawer.jsx` (read-only right-side slide-over drawer) opened by clicking any **Company Name** or choosing `View Details`, `View Users`, `View Modules`, or `Activity History` in the row `⋮` menu.
   - Added **5 tabs** backed strictly by existing real APIs:
     1. **Company Details** — full profile, immutable company code, status, primary admin, contact number, address, quick links (`Edit Company`, `Manage Users`, `Manage Modules`).
     2. **Users** — strictly scoped via `getCompanyUsers(company.id)`, with search, pagination, and `Primary Admin` badge.
     3. **Roles & Permissions** — read-only summary derived from the selected company's users + `getRoles()` catalog.
     4. **Module Access** — read-only company module configuration via `getModules(company.id)` + `Manage Modules` shortcut.
     5. **Activity History** — company-specific entries filtered from `getAuditLogs({ page: 1, pageSize: 100 })`.
   - Enforced strict company isolation via React `key` remounting per `(company.id, tab)` and stale-response sequence guarding (`reqSeqRef`).
3. **Table Columns & Pagination**:
   - Added `Total Users` and `Enabled Modules` columns (`—` if absent from API payload).
   - Formatted phone numbers with `formatCompanyPhone` (`+91 XXXXX XXXXX`).
   - Added rows-per-page selector supporting `10`, `20`, and `50` records per page.
4. **Edit Unsaved Changes Protection**:
   - Added an inline discard-changes confirmation bar inside `CompanyDetailModal.jsx` when closing/canceling with unsaved edits.
5. **Status Confirmation Clarity**:
   - Updated `buildCompanyStatusConfirm` to always show Company Name, Company Code, Primary Admin, affected user count, and expected impact.
6. **Raw Backend Error Sanitization**:
   - Added `buildCompanyFriendlyError(err, action)` in `superAdminCompanyUtils.js` covering:
     - `MySqlRetryingExecutionStrategy does not support user-initiated transactions.` → `"Unable to complete company registration. Please verify the company status before retrying."`
     - `400`, `401`, `403`, `404`, `409`, `422`, `500`, `502`, `503`, `504`, `ERR_NGROK_3200`, `ERR_NETWORK`, timeouts, raw HTML, and stack traces.

---

## C. Files Created & Modified

### Created
- `frontend/src/SuperAdmin/components/CompanyOverviewDrawer.jsx`
- `frontend/SUPER_ADMIN_COMPANIES_FRONTEND_IMPLEMENTATION_REPORT.md`

### Modified
- `frontend/src/SuperAdmin/superAdminCompanyUtils.js`
- `frontend/src/SuperAdmin/components/CompanyDetailModal.jsx`
- `frontend/src/SuperAdmin/pages/Companies.jsx`
- `frontend/src/SuperAdmin/superAdmin.css` (strictly scoped `.sa-cmp-*` rules appended)

---

## D. Backend Dependencies & Limitations (Not Changed in Frontend-Only Scope)

1. **Manual Company Code Entry (`NOT SUPPORTED` by backend DTO)**:
   - Verified in `SuperAdminDtos.cs:92-108`: `CompanyOnboardingDto` does **not** accept a `Code` property (`Name`, `RegistrationNumber`, `Email`, `Phone`, `Address` only).
   - The backend auto-generates `CMP-NNN` via `GenerateNextCompanyCodeAsync`. Frontend intentionally does **not** fake manual company code entry.
2. **`MySqlRetryingExecutionStrategy` Transaction Error**:
   - Backend registration previously returned `"MySqlRetryingExecutionStrategy does not support user-initiated transactions."`.
   - Frontend now intercepts and displays a clean, safe user-facing message. The backend team should wrap the registration transaction in `db.Database.CreateExecutionStrategy().ExecuteAsync(...)`.
3. **`TotalCompanyUsers` KPI Field**:
   - `SuperAdminCompaniesSummaryDto` provides `TotalRegisteredAccounts`, `ActiveAccounts`, `InactiveOrSuspendedAccounts`, `PendingApprovalAccounts`, and `TotalFarmOwners` (no aggregate `TotalCompanyUsers`). Frontend preserves exact server-backed KPIs rather than computing fake totals from paginated slices.
4. **Live Backend Tunnel Status**:
   - Live API calls depend on the remote backend tunnel (`lubricate-movable-dawdler.ngrok-free.dev` in `frontend/.env`). No local backend/MySQL runs on this laptop, so live read-only verification against `Jaya Agro Farms Pvt Ltd` (`CMP-002`) remains `BLOCKED` until the backend server is reachable.

---

## E. APIs Reused (No New APIs Invented)

- `GET /api/v1/super-admin/companies`
- `GET /api/v1/super-admin/companies/{id}`
- `POST /api/v1/super-admin/companies`
- `PUT /api/v1/super-admin/companies/{id}`
- `PATCH /api/v1/super-admin/companies/{id}/status`
- `DELETE /api/v1/super-admin/companies/{id}`
- `GET /api/v1/super-admin/companies/{id}/users`
- `GET /api/v1/super-admin/roles`
- `GET /api/v1/super-admin/modules?companyId={id}`
- `GET /api/v1/super-admin/audit-logs?page=1&pageSize=100`

---

## F. Testing & Verification Results

| Check | Status | Notes |
| --- | --- | --- |
| Utility Unit Tests (`verify_companies_utils.mjs`) | **PASS** | All assertions passed (`ALL_COMPANIES_UTILS_CHECKS_PASSED`) |
| `oxlint` (4 Companies files) | **PASS** | `0 warnings and 0 errors` |
| Vite Production Build (`npm --prefix frontend run build`) | **PASS** | `3306 modules transformed`, built cleanly |
| Header alignment & button sizing | **PASS** | Code & scoped CSS verified (`44px`, `12px` gap) |
| Clickable Company Name → 5-Tab Overview Drawer | **PASS** | Code, key isolation, and `reqSeqRef` guard verified |
| Unsaved Changes Guard in Edit Modal | **PASS** | Code verified (`isDirty` + inline discard confirmation) |
| Friendly Error Sanitizer (`MySqlRetryingExecutionStrategy`) | **PASS** | Unit-tested in `verify_companies_utils.mjs` |
| Pagination `10 / 20 / 50` selector | **PASS** | Wired to `pageSize` state and API request params |
| Manual Company Code (`PAF-001` / `JAF-001`) | **NOT SUPPORTED** | Backend DTO lacks `Code`; auto-generates `CMP-NNN` |
| Live Browser E2E on `CMP-002` (`Jaya Agro Farms Pvt Ltd`) | **BLOCKED** | Backend server/tunnel offline locally; browser subagent not re-launched after user takeover |

---

## G. Simple English Workflow Explanation

1. **Open `/super-admin/companies`** to see all registered companies and individual farm owners with real counts at the top.
2. **Search or filter** by name, code, email, phone, type, or status, and switch rows per page between `10`, `20`, or `50`.
3. **Click a Company Name** (or choose `View Details` / `View Users` / `View Modules` / `Activity History` from `⋮`) to open the **Company Overview** drawer on the right.
4. **Use the 5 tabs** inside the drawer to review company info, users (only for that company), role coverage, enabled modules, and recent audit activity without switching pages.
5. **Click `Edit Details`** to update allowed fields (code, type, and registration date stay locked). Closing with unsaved changes asks for confirmation before discarding.
6. **Activate / Deactivate / Suspend / Delete** always shows a confirmation modal with the company name, code, primary admin, and affected user count before calling the server.
7. **If the backend fails** (such as a database transaction error or offline server), a clear friendly message is shown instead of raw technical error text.
