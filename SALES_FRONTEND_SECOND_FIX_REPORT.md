# SALES FRONTEND SECOND FIX REPORT

**Project:** FFMS – AGRIMAN  
**Module:** Sales (`Customers`, `Sales Transactions`, `Today's Market Prices`, `Payments & Receivables`, `salesService.js`, `marketPriceService.js`)  
**Previous Commit Inspected:** `2fe69a9`  
**Note on Missing Input Files:** `SALES_FRONTEND_COMPLETE_AUDIT_REPORT.md` and `SALES_FRONTEND_REAUDIT_REPORT.md` were not present in the repository. All items explicitly specified in the second-round task brief (`SAL-FE-RE-001`, `SAL-FE-RE-002`, `SAL-FE-RE-003`, `SAL-FE-RE-004`, `SAL-FE-REC-004`, `SAL-FE-SVC-003`, `SAL-FE-SVC-005`, `SAL-FE-FIN-001`, plus all previously fixed findings from commit `2fe69a9`) were verified directly against the source code and backend DTOs/controllers. Issues referenced only by ID without an audit report in the repo (`SAL-FE-CUS-002..007`, `SAL-FE-SALE-004..008`, `SAL-FE-MKT-007`, `SAL-FE-REC-002`, `SAL-FE-REC-005`, `SAL-FE-REC-006`) cannot have their unprinted criteria verified without `SALES_FRONTEND_REAUDIT_REPORT.md` and are noted honestly below.

---

## 1. Second-Round Fix & Verification Table

| Issue ID | Previous Status | Changes Made | File | Line Number | Test Evidence | Current Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `SAL-FE-RE-001` | Open (Re-audit) | Excluded `Cancelled`/`Reversed` sales and payments from ledger totals; aligned `closingBalance` strictly with ledger entries (`openingBal + totalPurchased - totalPaid`) and running balance; preserved `AbortController` + `ledgerSeqRef` | `frontend/src/Sales/Customers/customers.jsx` | 842–875 | `node --test` #4 Passed; `vite build` Passed | **FIXED AND TESTED** |
| `SAL-FE-RE-002` | Open (Re-audit) | Replaced string `toast` with `{ message, type }` + `showToast(msg, 'success'\|'error')` across all 3 Sales submodules; error toasts render `⚠️` with red styling instead of green `✓`; added `deleting` disabled states | `frontend/src/Sales/Customers/customers.jsx`, `frontend/src/Sales/Sales/sales.jsx`, `frontend/src/Sales/Receivables/receivables.jsx` | `customers.jsx:13-17,81-86,1022-1042`; `sales.jsx:50-56,158-167,1490-1509`; `receivables.jsx:19-23,110-115,1485-1510` | `node --test` #5 Passed; `oxlint` 0 errors; `vite build` Passed | **FIXED AND TESTED** |
| `SAL-FE-RE-003` | Open (Re-audit) | Connected `onApplyPrice={handleApplyMarketPrice}` on `TodaysPriceModal` in `sales.jsx`; added unit normalization (`Quintal`→`Quintals`, `kg`, `Ton`), unit conversion/incompatibility guard, immediate Gross/Net recalculation, modal close, and Add Sale prefill when invoked from toolbar | `frontend/src/Sales/Sales/sales.jsx` | 443–518, 1493–1500 | `node --test` #6 Passed; `vite build` Passed (live browser click not run) | **FIXED IN SOURCE – RUNTIME NOT VERIFIED** |
| `SAL-FE-REC-004` | Open (Re-audit) | Replaced `if (!status \|\| status === 'Pending')` with explicit handling for `Cancelled`, `Reversed` (excluded from active KPI totals, `outstandingAmount = 0`), `Paid`, `Partially Paid`, `Overdue`, `Unpaid`, and `Pending`; excluded cancelled/reversed payments from `related` | `frontend/src/Sales/Receivables/receivables.jsx` | 134–180, 203–211 | `node --test` #8 Passed; `vite build` Passed | **FIXED AND TESTED** |
| `SAL-FE-SVC-003` | Partially Fixed | Removed silent `return []` catch blocks in `getFarms` and `getCrops` (now throw `toServiceError`); tracked `lookupErrors` in `sales.jsx` with inline Retry button and disabled dependent `ComboInput` when lookup fails | `frontend/src/services/salesService.js`, `frontend/src/Sales/Sales/sales.jsx`, `frontend/src/Sales/ComboInput.jsx` | `salesService.js:909-937`; `sales.jsx:133-191,1077-1114`; `ComboInput.jsx:4,53-91` | `node --test` #3 Passed; `vite build` Passed | **FIXED AND TESTED** |
| `SAL-FE-SVC-005` | Partially Fixed | Wrapped `getSalesSummary`, `getBuyersSummary`, and `getPaymentsSummary` in `try/catch` with `toServiceError` | `frontend/src/services/salesService.js` | 491–498, 621–628, 741–748 | `node --test` #3 Passed; `oxlint` 0 errors | **FIXED AND TESTED** |
| `SAL-FE-FIN-001` | Blocked | Re-verified `CreateSalesPaymentDto`, `UpdateSalesPaymentDto`, `SyncReceivableDto`, `CreateSaleDto` in read-only mode: no `BankAccountId` or `CashAccountId` fields exist on backend Sales DTOs | `backend/AgriMan.Unified.Api/DTOs/Sales/SalesPaymentDtos.cs` (read-only) | 5–52, 119–143 | Verified via DTO inspection | **BLOCKED BY BACKEND** |
| `SAL-FE-SVC-001` | Fixed (2fe69a9) | Verified `readStorage` treats `[]` as valid and no `SEED_*` fallback exists | `frontend/src/services/salesService.js` | 282–293 | `node --test` #1 Passed | **FIXED AND TESTED** |
| `SAL-FE-SVC-002` | Fixed (2fe69a9) | Verified `isOfflineOrGatewayError` removed and failed writes throw errors | `frontend/src/services/salesService.js` | 450–895 | `node --test` #2 Passed | **FIXED AND TESTED** |
| `SAL-FE-LED-001` | Fixed (2fe69a9) | Verified `AbortController` + `ledgerSeqRef`, `ledger.payments` rendering, and running balance | `frontend/src/Sales/Customers/customers.jsx` | 103–150, 842–970 | `node --test` #4 Passed | **FIXED AND TESTED** |
| `SAL-FE-MKT-001` | Fixed (2fe69a9) | Verified no `PUBLIC_SAMPLE_API_KEY` / browser `api.data.gov.in` calls, location filters routed to backend, `try/catch/finally` + `AbortController` | `frontend/src/services/marketPriceService.js`, `frontend/src/Sales/Sales/TodaysPriceModal.jsx` | `marketPriceService.js:1-190`; `TodaysPriceModal.jsx:40-108` | `node --test` #9 Passed; `vite build` Passed | **FIXED AND TESTED** |
| `SAL-FE-RE-004` | Open (Re-audit) | Created this report using verified statuses only and noting missing external audit files | `SALES_FRONTEND_SECOND_FIX_REPORT.md` | — | Verified against tool outputs | **FIXED AND TESTED** |
| `SAL-FE-CUS-002..007`, `SAL-FE-SALE-004..008`, `SAL-FE-MKT-007`, `SAL-FE-REC-002,005,006` | Unknown (Missing Audit File) | `SALES_FRONTEND_COMPLETE_AUDIT_REPORT.md` & `SALES_FRONTEND_REAUDIT_REPORT.md` were not in repo; exact criteria for these IDs could not be read | — | — | Not verifiable without missing report files | **BUSINESS CLARIFICATION REQUIRED** |

---

## 2. Backend Dependencies (Read-Only Findings)
1. **`SAL-FE-FIN-001` (Bank & Cash Account Settlement – BLOCKED BY BACKEND):**
   - `GET /api/BankAccounts` (`BankAccountsController.cs`) and `GET /api/CashAccounts` (`CashAccountsController.cs`) exist.
   - `CreateSalesPaymentDto`, `UpdateSalesPaymentDto`, `SyncReceivableDto`, and `CreateSaleDto` in `backend/AgriMan.Unified.Api/DTOs/Sales/` lack `BankAccountId` and `CashAccountId` properties, and `SalesService.CreatePaymentAsync` does not accept them.
   - **Required Backend Change:** Add optional `BankAccountId` / `CashAccountId` to `CreateSalesPaymentDto` (and `UpdateSalesPaymentDto`), validate account ownership/status, and atomically record/reverse the Finance account movement inside `SalesService`.

---

## 3. Verification Results
- **Regression Tests (`node --test`):** `9/9` passed (`fail 0`, `169.88ms`).
- **Linter (`oxlint` on `frontend/src/Sales`, `salesService.js`, `marketPriceService.js`):** `0 errors` (`27 warnings`).
- **Production Build (`npm --prefix frontend run build`):** Passed (`✓ built in 6.60s`, `3294 modules transformed`).
