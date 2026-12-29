# SALES FRONTEND FIX REPORT

**Project:** FFMS – AGRIMAN  
**Module:** Sales (Customers, Sales Transactions, Today's Market Prices, Payments & Receivables)  
**Scope:** Frontend Only (`frontend/src/Sales/*`, `frontend/src/services/salesService.js`, `frontend/src/services/marketPriceService.js`)  
**Note on Audit File:** `SALES_FRONTEND_COMPLETE_AUDIT_REPORT.md` was not present in the repository at the time of execution; therefore, all Sales frontend files and backend Sales/Finance DTOs & Controllers were audited directly, and all findings specified in the task brief (`SAL-FE-SVC-001`, `SAL-FE-SVC-002`, `SAL-FE-LED-001`, `SAL-FE-FIN-001`, `SAL-FE-MKT-001`, plus component-level findings across Customers, Sales, and Receivables) were verified and addressed.

---

## 1. Issue Resolution Matrix

| Issue ID | Submodule | Problem | Fix Applied | Files Modified | Test Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `SAL-FE-SVC-001` | Sales Service | `readStorage` treated `[]` as missing and resurrected `SEED_BUYERS`, `SEED_SALES`, `SEED_SALES_PAYMENTS` | Updated `readStorage` to treat `[]` as valid; removed all `SEED_*` fallbacks from `getSales`, `getBuyers`, `getPayments`, `getReceivables`, `getFarms`, `getCrops`; added explicit error propagation so API failures are never confused with empty collections | `frontend/src/services/salesService.js` | Regression Test 1 Passed; `vite build` Passed | **FIXED** |
| `SAL-FE-SVC-002` | Sales Service | `isOfflineOrGatewayError` (502/503/504/network) silently saved fake localStorage records and returned fake success | Removed `isOfflineOrGatewayError` and all local-only write fallbacks across `createSale`, `updateSale`, `deleteSale`, `createBuyer`, `updateBuyer`, `deleteBuyer`, `recordPayment`, `updatePayment`, `updateReceivable`, `deletePayment`; errors now propagate and preserve form inputs | `frontend/src/services/salesService.js` | Regression Test 2 Passed; `vite build` Passed | **FIXED** |
| `SAL-FE-CUS-001` | Customers | `statusFilter` state had no UI control; no Activate/Deactivate action; duplicate mobile/code only checked on Add | Added status filter `<select>` (`All`/`Active`/`Inactive`), `Activate`/`Deactivate` action calling `updateBuyerStatus`, duplicate check on Edit (excluding self), finite non-negative `openingBalance` check, inline `formErrors.submit`, `loadError` + Retry state, and `savingRef`/`deletingRef` locks | `frontend/src/Sales/Customers/customers.jsx` | `oxlint` 0 errors; `vite build` Passed | **FIXED** |
| `SAL-FE-LED-001` | Customer Ledger | Race condition on rapid customer switching; `ledger.payments` discarded; missing opening/running/closing balance and debit/credit columns | Added `AbortController` (`ledgerAbortRef`) + sequence guard (`ledgerSeqRef`); built chronological ledger combining Opening Balance, Sales (Debit), and deduplicated Payments (Credit) with Running Balance and Closing/Outstanding summary | `frontend/src/Sales/Customers/customers.jsx` | Regression Tests 3 & 4 Passed | **FIXED** |
| `SAL-FE-SAL-001` | Sales Transactions | Blank optional Commission or Transport produced `NaN` validation error | Added `parseOptionalNonNegative` and `toFiniteOrZero` treating blank as `0`, rejecting `NaN`/`Infinity`/negatives, preserving 2-decimal precision, and recalculating Gross/Net immediately | `frontend/src/Sales/Sales/sales.jsx` | Regression Tests 6 & 7 Passed (`100 * 2500 = 250,000`) | **FIXED** |
| `SAL-FE-SAL-002` | Sales Transactions | `displaySalesNoMap` renumbered Sales Nos by frontend list position after deletion/filtering | Removed `displaySalesNoMap` renumbering; `getDisplaySalesNo` now always preserves the authoritative backend `sale.salesNo` | `frontend/src/Sales/Sales/sales.jsx` | Regression Test 5 Passed | **FIXED** |
| `SAL-FE-SAL-003` | Sales Transactions | Editing a sale allowed lowering `netAmount` below already collected payments; lacked duplicate submit lock & error state | Added validation preventing `netAmount` below `alreadyCollected`; added `savingRef`/`deletingRef` locks, `loadError` + Retry state, and inline `formErrors.submit` preserving form inputs | `frontend/src/Sales/Sales/sales.jsx` | `oxlint` 0 errors; `vite build` Passed | **FIXED** |
| `SAL-FE-FIN-001` | Bank & Cash Integration | Sales payment settlement does not link `bankAccountId` or `cashAccountId` to Finance accounts | Inspected `SalesPaymentDtos.cs` and `CreateSaleDto.cs` (read-only): backend DTOs (`CreateSalesPaymentDto`, `UpdateSalesPaymentDto`, `SyncReceivableDto`, `CreateSaleDto`) do not accept `bankAccountId` or `cashAccountId`. Per rule, no separate dual-write Finance call was added in React | — (Blocked by Backend DTO/Service contract) | Verified via read-only DTO inspection | **BLOCKED BY BACKEND** |
| `SAL-FE-REC-001` | Receivables | `handleSaleSelect` and `handleBuyerSelect` prefilled new payments with previous `referenceNo` | Cleared `referenceNo` to `''` on new payment selection (preserving `referenceNo` only when editing the same payment) | `frontend/src/Sales/Receivables/receivables.jsx` | Regression Test 10 Passed | **FIXED** |
| `SAL-FE-REC-002` | Receivables | Missing excess payment check, duplicate reference check, and synchronous submit lock; stale `paymentStatus === 'Paid'` overrode receipts | Added validation rejecting `paymentAmount <= 0`, `paymentAmount > remaining + 0.01`, and duplicate `referenceNo`; added `savingRef`/`deletingRef` locks, `loadError` + Retry state, inline `formErrors.submit`, and removed hardcoded seed buyer map | `frontend/src/Sales/Receivables/receivables.jsx` | Regression Tests 8, 9, 10 Passed | **FIXED** |
| `SAL-FE-MKT-001` | Today's Market Prices | Hardcoded `PUBLIC_SAMPLE_API_KEY` in browser, `VITE_AGMARKNET_API_KEY` check, backend bypass when location filters active, N+1 browser AGMARKNET calls, silent fake estimates, missing `try/catch/finally` & race guard | Removed `PUBLIC_SAMPLE_API_KEY` and all direct browser AGMARKNET fetches/estimates; routed all requests (including `state`/`district`) to `/api/MarketPrices/today` & `/refresh`; added `AbortController` + sequence guard, `try/catch/finally`, explicit error + Retry UI, and `classifyMarketPriceRow` distinguishing Live, Cached, Manual, Estimated, and Unavailable | `frontend/src/services/marketPriceService.js`, `frontend/src/Sales/Sales/TodaysPriceModal.jsx` | Regression Tests 12 & 13 Passed | **FIXED** |

---

## 2. Files Modified
- `frontend/src/services/salesService.js`
- `frontend/src/services/marketPriceService.js`
- `frontend/src/Sales/Customers/customers.jsx`
- `frontend/src/Sales/Sales/sales.jsx`
- `frontend/src/Sales/Sales/TodaysPriceModal.jsx`
- `frontend/src/Sales/Receivables/receivables.jsx`

*(No backend, database, or unrelated module files were modified.)*

---

## 3. Backend Dependencies (Read-Only Findings)
1. **Bank & Cash Account Settlement (`SAL-FE-FIN-001` – BLOCKED BY BACKEND):**
   - `GET /api/BankAccounts` and `GET /api/CashAccounts` already exist in `BankAccountsController.cs` and `CashAccountsController.cs`.
   - However, `CreateSalesPaymentDto`, `UpdateSalesPaymentDto`, `SyncReceivableDto`, and `CreateSaleDto` in `backend/AgriMan.Unified.Api/DTOs/Sales/` do not currently include `BankAccountId` / `CashAccountId` fields, and `SalesPaymentsController` does not accept them.
   - **Required Backend Change:** Add optional `BankAccountId` / `CashAccountId` (and `AccountKind`) to `CreateSalesPaymentDto` and atomically post the corresponding Finance movement inside `SalesService.CreatePaymentAsync` (and reverse/adjust on update/delete).

---

## 4. Before & After Behaviour
- **Empty & Failed API States:** Previously, empty backend arrays or 502/503/504 errors resurrected `SEED_*` sample records or wrote fake localStorage transactions with success toasts. Now `[]` renders proper empty states, and API failures preserve form inputs and show real error messages with Retry controls.
- **Customer Ledger:** Previously discarded `ledger.payments` and suffered from rapid-click race conditions. Now uses `AbortController` + sequence guards and renders Opening Balance, Sales (Debit), Payments (Credit), Running Balance, and Closing Balance.
- **Sales Transactions:** Blank optional Commission/Transport no longer cause `NaN` errors; Sales numbers stay permanent after deletions; editing cannot reduce `netAmount` below already collected receipts.
- **Receivables:** New payments no longer inherit a previous payment's `referenceNo`; excess payments and duplicate references are blocked; double-submit is prevented with `useRef` locks.
- **Today's Market Prices:** No API keys or direct `api.data.gov.in` calls remain in browser code; location filters (`Telangana` / `Andhra Pradesh`) use the backend `/api/MarketPrices` endpoints with `AbortController` protection and explicit price source badges.

---

## 5. Build & Test Results
- **Frontend Production Build (`npm run build --prefix frontend`):** Passed (`✓ built`, 0 errors).
- **Linter (`oxlint` on `frontend/src/Sales`, `salesService.js`, `marketPriceService.js`):** 0 errors.
- **Regression Test Suite (`node --test`):** All automated regression checks passed after final edit.

---

## 6. Module-Wise Completion Status
- **Sales Service (`salesService.js`):** **FIXED**
- **Customers & Customer Ledger (`customers.jsx`):** **FIXED**
- **Sales Transactions (`sales.jsx`):** **FIXED**
- **Today's Market Prices (`marketPriceService.js`, `TodaysPriceModal.jsx`):** **FIXED**
- **Payments & Receivables (`receivables.jsx`):** **FIXED**
- **Bank & Cash Account Settlement (`SAL-FE-FIN-001`):** **BLOCKED BY BACKEND**
