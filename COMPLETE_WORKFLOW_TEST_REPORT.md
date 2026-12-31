# COMPLETE WORKFLOW TEST REPORT

**Project:** AGRIMAN – Farm Financial Management System  
**Date:** 2026-12-31  
**Mode:** Automated unit tests, lint, and production build executed locally. Live API / browser E2E honestly reported as `BLOCKED` where login or backend server is unavailable.

---

| Test Suite / Check | Status | Notes |
| --- | --- | --- |
| Frontend folder structure (`frontend/package.json` exists, `database/frontend` absent) | **PASS** | Confirmed via PowerShell check on `main` (`9d3f021`) |
| Land unit conversions (`Acres`, `Guntas`, `Hectares`, `Sq Ft`) | **PASS** | `verify_onboarding_and_rbac.mjs` |
| Operational area formula (`100 + 10 - 20 = 90.00 Acres`) | **PASS** | `verify_onboarding_and_rbac.mjs` |
| Mixed-unit normalization (`40 Guntas + 1 Hectare = 3.4711 Acres`) | **PASS** | `verify_onboarding_and_rbac.mjs` |
| Duplicate survey number rejection within same farm | **PASS** | `verify_onboarding_and_rbac.mjs` |
| Lease End Date ≤ Start Date rejection | **PASS** | `verify_onboarding_and_rbac.mjs` |
| Leased-out area > available owned area (overlapping period) rejection | **PASS** | `verify_onboarding_and_rbac.mjs` |
| Strict Indian Mobile (`/^[6-9][0-9]{9}$/`, blocks `0–5`, invalid paste preserved) | **PASS** | `verify_company_validations.mjs` |
| Strict Indian PIN Code (`/^[1-9][0-9]{5}$/`, blocks `0`, rejects `123`) | **PASS** | `verify_company_validations.mjs` |
| RBAC helpers (`canView`, `canCreate`, `canEdit`, `canDelete`, `hasModuleAccess`, `hasFarmAccess`) | **PASS** | `verify_onboarding_and_rbac.mjs` |
| Employee A vs Employee B permission isolation | **PASS** | `verify_onboarding_and_rbac.mjs` |
| Fail-closed behavior on missing permissions / farm list | **PASS** | `verify_onboarding_and_rbac.mjs` |
| `oxlint` (6 modified/created files) | **PASS** | `0 errors`, 1 pre-existing warning (`SUPER_ADMIN_SCREEN_LABELS`) |
| Vite Production Build (`npm --prefix frontend run build`) | **PASS** | Verified in `task-5845` |
| Live Browser Company Registration (3 farms, multiple parcels, 3 employees) | **BLOCKED** | Super Admin login required + backend HTTP `502` / timeout |
| Live Browser Individual Registration (2 farms, 2 employees) | **BLOCKED** | Super Admin login required + backend HTTP `502` / timeout |
| Live API Farm-Wise Isolation across modules | **BLOCKED** | Requires backend `allowedFarmIds` enforcement (see `BACKEND_API_REQUIREMENTS.md`) |

---

## Manual Verification Steps (Once Backend Is Online)
1. Start frontend from root `frontend/`: `cd frontend && npm run dev`.
2. Sign in to `/super-admin/login` and open **`Companies & Individuals`**.
3. Confirm sidebar shows `MAIN → Dashboard` and `ACCOUNT MANAGEMENT → Companies & Individuals` (no employee-management `Users`, `Roles`, `Modules` links).
4. Open **`+ Add Account`**, verify strict mobile (`1234567890`, `5555555555`, `9876543210`) and PIN (`123`, `000000`, `500001`) validation.
5. Verify Farm & Land step calculations (`Owned + Leased-in - Leased-out = Operational`).
6. Verify Farm Owner login and Settings → Users / Roles isolation.
