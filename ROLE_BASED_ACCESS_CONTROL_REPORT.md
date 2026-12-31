# ROLE-BASED ACCESS CONTROL (RBAC) REPORT

**Project:** AGRIMAN – Farm Financial Management System  
**File:** `frontend/src/utils/rbacUtils.js`

---

## 1. Implemented Reusable Helpers
All helpers are exported from `frontend/src/utils/rbacUtils.js` and are **fail-closed** when authorization data is missing (`null` / unavailable):

| Helper | Purpose |
| --- | --- |
| `canView(moduleKey, ctx)` | Checks `<module>.view` effective permission |
| `canCreate(moduleKey, ctx)` | Checks `<module>.create` effective permission |
| `canEdit(moduleKey, ctx)` | Checks `<module>.edit` effective permission |
| `canDelete(moduleKey, ctx)` | Checks `<module>.delete` effective permission |
| `hasModuleAccess(moduleKey, ctx)` | Checks BOTH company-enabled module AND `<module>.view` |
| `hasFarmAccess(farmId, allowedFarmIds, role, roles)` | Checks farm-level authorization (fail-closed if list is missing for non-admin roles) |
| `filterSidebarMenuByAccess(menuGroups, ctx)` | Filters sidebar groups & children using module enablement + `<module>.view` |
| `getModuleAccessStatus(ctx)` | Returns `{ allowed, reason, moduleKey }` (`ok`, `loading`, `module_disabled`, `permission_denied`) |

## 2. Access Hierarchy
1. Platform restrictions (globally disabled modules)
2. Account status (Active / Inactive / Suspended)
3. Account-enabled modules (`enabledModules`)
4. Role permissions (dynamic from API)
5. Individual permission overrides (additive union on current backend — explicit deny requires backend support)
6. Authorized farm scope (`allowedFarmIds`)

## 3. Verified Isolation Cases (`verify_onboarding_and_rbac.mjs`)
- **PASS**: Employee A (`agriculture.view`, `agriculture.create`, `inventory.view`) cannot access `finance` or `agriculture.edit`/`delete`.
- **PASS**: Employee B (`agriculture.view`, `finance.view`) can view `finance` but cannot create `agriculture`.
- **PASS**: Missing permissions (`null`) fail closed (`false`).
- **PASS**: Disabled company module blocks access even when role has view permission.
- **PASS**: `hasFarmAccess('farm-B', ['farm-A'], 'Manager', ['Manager'])` returns `false`.
- **PASS**: `hasFarmAccess('farm-A', null, 'Manager', ['Manager'])` fails closed (`false`).

## 4. Security Reminder
Frontend route guards and hidden buttons improve UX only. **The ASP.NET Core backend MUST enforce tenant, role, permission, and farm scope on every API endpoint.**
