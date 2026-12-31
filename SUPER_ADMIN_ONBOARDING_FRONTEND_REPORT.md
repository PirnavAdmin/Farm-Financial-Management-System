# SUPER ADMIN ONBOARDING — FRONTEND IMPLEMENTATION REPORT

**Project:** AGRIMAN – Farm Financial Management System  
**Scope:** Strictly **Frontend Only** (no backend, DB, migration, or API contract modifications).  
**Verified Frontend Root:** `frontend/package.json` exists; `database/frontend` removed via merged PR #2 (`9d3f021`).

---

## 1. Existing Functionality Audited & Reused
- `frontend/src/SuperAdmin/SuperAdminSidebar.jsx`
- `frontend/src/SuperAdmin/SuperAdminPortal.jsx`
- `frontend/src/SuperAdmin/pages/Companies.jsx`
- `frontend/src/SuperAdmin/components/AddCompanyWizard.jsx`
- `frontend/src/SuperAdmin/components/CompanyDetailModal.jsx`
- `frontend/src/SuperAdmin/components/CompanyOverviewDrawer.jsx`
- `frontend/src/SuperAdmin/superAdminCompanyUtils.js`
- `frontend/src/services/superAdminService.js`

## 2. Changes Implemented
- **Onboarding-Only Super Admin Navigation** (`SuperAdminSidebar.jsx`, `SuperAdminPortal.jsx`):
  - `MAIN` → `Dashboard`
  - `ACCOUNT MANAGEMENT` → `Companies & Individuals` (reuses `SA_Companies` route)
  - Hid employee-management items (`Users`, `Roles`, `Modules`) from the onboarding-only sidebar without deleting any existing files.
  - Added `OnboardingScopeNotice` guard when navigating directly to `SA_Users`, `SA_Roles`, or `SA_Modules`.
- **Registration List Page** (`Companies.jsx`):
  - Header standardized to **`Companies & Individuals`** / `"Register farm owners and manage account onboarding."` / `[Refresh] [+ Add Account]`.
- **Reusable Farm & Land Onboarding Component** (`frontend/src/SuperAdmin/components/FarmAndLandStep.jsx`):
  - Supports multiple farms and multiple land parcels per farm.
  - Expand / collapse, edit, and remove with inline confirmation.
  - Conditional fields for **Owned**, **Leased-in**, and **Leased-out** land parcels.
  - Fetches agricultural master data (`crops`, `units`, `soil-types`, `irrigation-sources`) via existing `superAdminService.getAgriData(...)`.
  - Live normalized land summary strip (`Total Farms`, `Land Parcels`, `Owned`, `Leased-in`, `Leased-out`, `Operational Area`).
- **Pure Land Area Normalization & Lease Validation Utility** (`frontend/src/SuperAdmin/farmLandUtils.js`):
  - Normalizes `Acres`, `Guntas` (`1/40`), `Hectares` (`2.47105381`), and `Square Feet` (`1/43560`).
  - `Operational Area = Owned + Active Leased-in - Active Leased-out`.
  - Validates positive area, chronological lease dates, leased-out ≤ available owned area, overlapping lease periods, duplicate survey numbers, PIN code, and Indian mobile numbers.
- **Strict Real-Time Validation** (`superAdminCompanyUtils.js`, `AddCompanyWizard.jsx`, `CompanyDetailModal.jsx`):
  - Company Name: prevents leading whitespace, rejects whitespace-only values.
  - Email: prevents whitespace, validates format, `500ms` debounce.
  - Indian Mobile: `/^[6-9][0-9]{9}$/`, optional `+91` prefix, blocks starting digits `0–5`, rejects invalid paste without silent conversion, exact message `"Please enter a valid 10-digit Indian mobile number."`.
  - PIN Code: `/^[1-9][0-9]{5}$/`, numeric only, max 6 digits, blocks leading `0`, `500ms` debounce for incomplete typing like `123`, lookup triggers only on valid 6-digit PIN.

## 3. Files Created
- `frontend/src/SuperAdmin/farmLandUtils.js`
- `frontend/src/SuperAdmin/components/FarmAndLandStep.jsx`

## 4. Files Modified
- `frontend/src/SuperAdmin/SuperAdminSidebar.jsx`
- `frontend/src/SuperAdmin/SuperAdminPortal.jsx`
- `frontend/src/SuperAdmin/pages/Companies.jsx`
- `frontend/src/SuperAdmin/superAdminCompanyUtils.js`
- `frontend/src/SuperAdmin/components/AddCompanyWizard.jsx`
- `frontend/src/SuperAdmin/components/CompanyDetailModal.jsx`
- `frontend/src/SuperAdmin/superAdmin.css` (scoped `.sa-fl-*`, `.sa-cmp-*`, `.sa-input-invalid` styles)

## 5. Missing Backend Dependencies
- Full list documented in [BACKEND_API_REQUIREMENTS.md](./BACKEND_API_REQUIREMENTS.md), including manual `CompanyCode`, atomic onboarding transaction for Company + Owner + Farms + Parcels + Lease records, and password/invitation setup.

## 6. Testing Status
- Unit tests (`verify_onboarding_and_rbac.mjs` & `verify_company_validations.mjs`): **PASS**
- `oxlint`: **PASS** (`0 errors`; 1 pre-existing fast-refresh warning on `SUPER_ADMIN_SCREEN_LABELS`)
- Live API / browser E2E testing: **BLOCKED** (Super Admin login required + backend HTTP `502` / timeout).
