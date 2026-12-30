# AGRIMAN – Super Admin Company Module Management Implementation Report

**Target Route:** `/super-admin/modules`  
**Date:** 2026-12-29  
**Scope:** Existing Company Module Management frontend, backend dependency/catalog consistency, company-wise access enforcement, and unit verification (no redesign, no duplicate APIs, no mock data, no unrelated module changes).

---

## 1. Frontend Report

### Existing Issues Identified
1. **Dependency validation warned instead of blocking:** `buildModuleToggleConfirmation` only appended a warning notice when disabling a module with enabled dependents (e.g. `Masters` while `Agriculture Operations` is enabled) or enabling a module with disabled prerequisites. It still allowed the user to confirm the invalid change.
2. **Stale response race condition when switching companies:** `handleSelectCompany` lacked a request sequence guard; switching rapidly between two companies could let a slower response overwrite the newer selection.
3. **Company ID / modules desynchronization on API failure:** `handleSelectCompany` updated `selectedCompanyId` before `loadCompanyModules(nextId)` completed, so a failed fetch left the previous company's modules displayed under the new company's label.
4. **No read-only "View Submodules" right-side drawer:** Modules only had a centered `ModuleDetailModal` displaying submodule names as flat chips without descriptions or total submodule count.
5. **Inconsistent `dependents` metadata:** `MODULE_CATALOG_META` listed `finance` and `notifications` as dependents of `inventory` (and `finance` as a dependent of `sales`), even though neither `finance` nor `notifications` declares `inventory`/`sales` in `dependencies`.
6. **KPI Grid Alignment (previously fixed):** `.sa-modules-kpi-grid` previously stacked KPI cards vertically on desktop; it now uses a 4/2/1 responsive grid.

### Files Modified / Created
- **Modified:** `frontend/src/SuperAdmin/superAdminModuleUtils.js`
  - Aligned `MODULE_CATALOG_META.inventory.dependents` (`['sales', 'reports']`) and `sales.dependents` (`['reports']`) with the hard `dependencies` single source of truth.
  - Added `SUBMODULE_DESCRIPTIONS` and `getSubmoduleDescription()` for the actual registered submodules.
  - Added `getDirectDependentsForModule()` and `validateModuleToggle()` to strictly block invalid Core disables, globally disabled enables, disabling modules with enabled hard dependents, and enabling modules with disabled prerequisites.
- **Created:** `frontend/src/SuperAdmin/components/SubmodulesDrawer.jsx`
  - Read-only right-side drawer displaying parent module name, icon, total submodule count, effective company-level status (`Enabled` / `Disabled` / `Disabled Globally`), actual submodule names, concise descriptions, and Escape / backdrop close handling.
- **Modified:** `frontend/src/SuperAdmin/pages/ModuleManagement.jsx`
  - Added `companyRequestSeqRef` to ignore stale responses during rapid company switches.
  - Deferred `setSelectedCompanyId(nextId)` until `loadCompanyModules(nextId)` succeeds so UI never mismatches company header and module rows.
  - Enforced `validateModuleToggle()` before opening `ConfirmActionModal` and showed clear warning toast messages (never silently enabling/disabling related modules).
  - Added submodule count badge and **View Submodules** button on cards with registered submodules, opening `SubmodulesDrawer` while keeping **Details** (`ModuleDetailModal`) and the existing **immediate single-toggle save + confirmation modal** workflow intact.
- **Modified:** `frontend/src/SuperAdmin/superAdmin.css`
  - Added minimal scoped styles for `.sa-mod-subcount-chip`, `.sa-mod-card-actions`, `.sa-drawer-backdrop`, and `.sa-submod-drawer*`. No global CSS files were modified.

### API Integration Status
All existing APIs were reused (no duplicate endpoints introduced):
- `GET /api/v1/super-admin/companies?pageSize=200` — Fetches registered companies.
- `GET /api/v1/super-admin/modules?companyId={id}` — Fetches registered modules, submodules, dependencies, dependents, global status, and company-specific effective status.
- `PUT /api/v1/super-admin/companies/{id}/modules/{moduleKey}` — Persists company-level toggle (immediate save after `ConfirmActionModal`).
- `GET /api/v1/super-admin/companies/{id}` — Existing fallback if a response lacks `companyEnabled`.

### Frontend Testing Results
- **`oxlint`** on `ModuleManagement.jsx`, `SubmodulesDrawer.jsx`, `ModuleDetailModal.jsx`, and `superAdminModuleUtils.js`: **PASS (`0 warnings, 0 errors`)**.
- **`npm --prefix frontend run build`**: **PASS (`3295 modules transformed`, exit code `0`)**.
- **Unit validation script (`verify_company_modules_rules.mjs`)**: **PASS (`9/9` assertions)**:
  - Core module (`Dashboard`) disable blocked.
  - Globally disabled module (`Document Import`) enable blocked.
  - Hard dependents derived strictly from `dependencies`.
  - Disabling `Masters` blocked while dependent modules are enabled.
  - Enabling `Agriculture Operations` blocked while `Masters` is disabled.
  - Disabling `Agriculture Operations` allowed once `Reports` is disabled.
  - KPI invariant verified: `enabledModules + disabledModules === totalModules`.
  - Combined search + status filter works (including submodule keyword search).
  - Submodule descriptions populated.

---

## 2. Backend Report

### Existing Issues Identified
1. **Missing server-side dependency validation in `SuperAdminCompaniesController.ToggleCompanyModule`:** Direct API calls could disable `masters` while `agriculture`, `finance`, `inventory`, `sales`, or `reports` were still enabled, or enable a dependent module while its prerequisite was disabled.
2. **Inconsistent `Dependents` metadata returned by `SuperAdminModulesController.GetModules`:** Returned static `def.Dependents` (which listed `finance`/`notifications` under `inventory`) instead of deriving direct hard dependents from `Dependencies`.
3. **Defensive duplicate-key guard in `GetEffectiveEnabledModulesAsync`:** Used `.ToDictionary(...)` directly instead of `.GroupBy(...).ToDictionary(...)`.

### Controllers and Services Modified
- **`backend/AgriMan.Unified.Api/Data/SuperAdmin/SuperAdminModuleCatalog.cs`**
  - Added `GetDirectDependents(string? key)` deriving hard dependents strictly from `All.Where(m => m.Dependencies.Contains(key))`.
  - Hardened `GetEffectiveEnabledModulesAsync` with `.GroupBy(...).ToDictionary(...)`.
- **`backend/AgriMan.Unified.Api/Controllers/SuperAdmin/SuperAdminCompaniesController.cs`**
  - Added server-side dependency validation to `ToggleCompanyModule`:
    - Blocks disabling a module if any direct dependent module is effectively enabled for that company (`400 BadRequest`).
    - Blocks enabling a module if any required dependency is disabled for that company or globally (`400 BadRequest`).
    - Preserves `dashboard` Core protection (`400 BadRequest`), global-disable protection (`400 BadRequest`), company isolation, and `IAuditService` logging (`CompanyModule`).
- **`backend/AgriMan.Unified.Api/Controllers/SuperAdmin/SuperAdminPlatformController.cs`**
  - Updated `BuildModuleDto` to populate `Dependents` from `SuperAdminModuleCatalog.GetDirectDependents(module.Key)`.
- **`backend/AgriMan.Unified.Api.Tests/SuperAdminModuleTests.cs`**
  - Updated isolation and middleware tests to respect dependency order (`reports` -> `sales` -> `inventory`).
  - Added assertions proving disabling `inventory`/`masters` with active dependents returns `400 BadRequest`, and enabling `sales` while `inventory` is disabled returns `400 BadRequest`.

### APIs Reused (No New/Duplicate Endpoints)
- `GET /api/v1/super-admin/companies`
- `GET /api/v1/super-admin/modules?companyId={id}`
- `PUT /api/v1/super-admin/companies/{id}/modules/{moduleKey}`
- `PATCH /api/v1/super-admin/modules/{key}`
- `GET /api/v1/super-admin/audit-logs`

### Database Changes
- **No schema changes or migrations required.** Existing tables already enforce uniqueness and FK integrity:
  - `platform_modules` (`UNIQUE KEY IX_platform_modules_Key`)
  - `company_modules` (`UNIQUE KEY IX_company_modules_CompanyId_ModuleKey`, `FK` to `tenant_companies` with `ON DELETE CASCADE`)
  - `tenant_companies`
- Existing `SuperAdminDbInitializer` safely backfills missing `company_modules` rows without altering explicit overrides or deleting business records.

### Authorization Implementation (Verified Existing Wiring)
- **Super Admin Controllers:** All require `[Authorize(Policy = "SuperAdminOnly")]`.
- **Login / Session:** `AuthController.cs` (lines 290, 397, 503) populates `userInfo.EnabledModules` via `SuperAdminModuleCatalog.GetEffectiveEnabledModulesAsync`.
- **API Gate:** `ModuleAccessMiddleware` registered in `Program.cs` (line 985) returns `403` for `MODULE_DISABLED_GLOBALLY`, `MODULE_DISABLED_FOR_COMPANY`, and `COMPANY_INACTIVE`.
- **Sidebar & Direct URL:** `App.jsx` filters sidebar menu items via `filterSidebarMenuByEnabledModules` and blocks direct navigation via `isActiveModuleBlocked`.
- **Role Permissions:** Existing RBAC permissions remain independent and enforced; enabling a company module does not elevate user role permissions.

### Backend Testing Results
- **`dotnet test --filter "FullyQualifiedName~SuperAdminModuleTests" --no-build`**: **PASS (`Total tests: 11, Passed: 11, Failed: 0`)**.
  - Verified Core protection, hard dependency blocking (disable & enable), company-level isolation, global disable precedence, middleware `403` enforcement, audit log entries, company lifecycle, and refresh token flow.

---

## 3. Actual Module Catalog, Mandatory Rules & Dependency Mapping

| Key | Module Name | Type | Hard Dependencies | Direct Hard Dependents | Submodules Count |
| --- | --- | --- | --- | --- | --- |
| `dashboard` | Dashboard | **Core (Mandatory)** | None | None | 1 |
| `masters` | Masters | Optional | None | Agriculture Operations, Finance & Accounting, Inventory & Purchases, Sales & Receivables, Reports | 5 |
| `agriculture` | Agriculture Operations | Optional | Masters | Reports | 4 |
| `finance` | Finance & Accounting | Optional | Masters | Reports | 6 |
| `inventory` | Inventory & Purchases | Optional | Masters | Sales & Receivables, Reports | 7 |
| `sales` | Sales & Receivables | Optional | Masters, Inventory & Purchases | Reports | 3 |
| `reports` | Reports | Optional | Masters, Agriculture Operations, Finance & Accounting, Inventory & Purchases, Sales & Receivables | None | 3 |
| `notifications` | Notifications | Optional | None | None | 2 |
| `docImport` | Document Import | Optional (Global default: Disabled) | None | None | 3 |

---

## 4. Complete Company Module Access Workflow

1. Super Admin opens `/super-admin/modules` with a live authenticated Super Admin session.
2. Frontend loads registered companies and defaults to the first company (or `initialCompanyId`).
3. Summary KPI cards display live `Total Companies`, `Total Modules`, `Enabled Modules`, and `Disabled Modules` (`Enabled + Disabled = Total Modules`).
4. Switching companies uses a sequence-guarded request; stale responses are discarded and errors never mismatch the company header and cards.
5. Clicking **View Submodules** opens the read-only right-side drawer showing registered submodules, descriptions, and effective company status.
6. Clicking a module toggle runs `validateModuleToggle()`:
   - Core (`Dashboard`) and globally disabled modules are locked.
   - Disabling a module with enabled dependents is blocked with an explicit message naming the dependent module(s).
   - Enabling a module with disabled prerequisites is blocked with an explicit message naming the required module(s).
7. Valid toggles open `ConfirmActionModal`, then call `PUT /api/v1/super-admin/companies/{id}/modules/{moduleKey}` (which re-validates Core protection, global status, and hard dependencies server-side).
8. On success, `IAuditService` logs the change in Activity History, data refreshes from the backend, and a success toast appears.
9. On the tenant side, `ModuleAccessMiddleware` immediately enforces `403` on disabled API routes, and `AuthController` + `App.jsx` hide disabled modules from the sidebar and block direct URL access while preserving all historical data.

---

## 5. Remaining Issues & Untested Functionality

1. **Live End-to-End Browser Verification (Blocked):** The remote backend tunnel configured in `frontend/.env` (`https://lubricate-movable-dawdler.ngrok-free.dev`) returned `ERR_NGROK_3200` (offline) and no local MySQL/ASP.NET Core backend is running on this laptop (`3306`/`5147`). Therefore, the following live flows are **UNTESTED against a live MySQL instance**:
   - Live company switching and save/refresh persistence in the browser.
   - Live `View Submodules` drawer interaction with real API data.
   - Live tenant Farm Owner login verifying sidebar hiding, direct URL restriction, and `403` API response after toggling a module.
   - Live Activity History page entry rendering.
   - Re-enabling a previously disabled module and inspecting preserved historical records in live MySQL.
2. **Backend Deployment Required:** Once the backend server & ngrok tunnel are restarted, ensure the updated `AgriMan.Unified.Api` code (containing the server-side dependency validation and aligned `Dependents`) is deployed to that server.
3. **Minor Mobile Header Observation:** On narrow `390px` viewports, the shared topbar breadcrumb (`Admin Panel / Modules`) slightly truncates beside the `Administrator` badge (outside strict scope of `/super-admin/modules` content).
4. **Immediate Save vs. Batch Save:** Because the existing backend only exposes single-module `PUT /api/v1/super-admin/companies/{id}/modules/{moduleKey}` and no batch endpoint, this implementation intentionally preserves the existing immediate-save + confirmation modal workflow (with no unsaved-batch Discard button) as directed by the specification.
