# COMMAND 37.1 — P0/P1 CORE DOMAIN & PURE TAX ENGINE REPORT
## Unified Taxes, Fees, Net Revenue & Profitability Calculation (`IRM Pro`)

**Project:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**Phase:** `COMMAND 37.1` (First Execution Phase under `COMMAND 37` Gap Analysis)  
**Baseline Reference:** `COMMAND_37_FUNCTIONAL_GAP_ANALYSIS.md`  
**Architecture Mode:** 100% Offline-First (`@capacitor-community/sqlite`, Zero Cloud / Zero Remote APIs)

---

## 1. Executive Summary (`VERIFIED`)

`COMMAND 37.1` completes the P0/P1 core mathematical, domain-model, profitability, quotation, amendment, and commission foundation defined in `COMMAND_37_FUNCTIONAL_GAP_ANALYSIS.md`:

- **Resolved P0-01 (`Pass-Through Tax Profit Inflation`)**: Gross and net profit across `calculateReservationFinancials`, `createCustomerReservationTransactional`, `amendCustomerReservationTransactional`, `selectSupplierOfferPure`, `amendReservationSupplyCostPure`, `calculateDetailedReservationProfitabilityPure`, `summarizeProfitabilityByCurrencyPure`, `SalesQuotation`, and `commissionEngine.ts` now strictly exclude pass-through taxes & fees (`HOTEL_PASS_THROUGH`, `GOVERNMENT_TAX`, `MUNICIPAL_FEE`) while explicitly recognizing broker-retained fees (`BROKER_REVENUE`) in commercial revenue and broker profit.
- **Resolved P0-02 (`Inclusive Tax Zeroing`)**: Built deterministic basis-point reverse extraction (`extractInclusiveTaxPure`) so `sellPricesIncludeTax = true` with an active percentage/rule extracts exact embedded pass-through tax from gross sell without inflating `totalSellAmount`, and isolates `netCommercialSellAmount` for profit and commission calculations.
- **Resolved P0-03 (`Amendment Tax/Fee Sync`)**: `previewCustomerReservationAmendmentPure` and `amendCustomerReservationTransactional` now recalculate structured `taxBreakdown` (`ReservationTaxSummary`) and pass-through / broker-fee fields cleanly across every amendment, including inclusive/exclusive mode changes and `taxAndFeeRules`.
- **Resolved P1-01 / P1-04 Foundation (`Structured Rule Stack & Quotations`)**: Added immutable rule snapshots (`TaxAndFeeRuleSnapshot`), multi-layer compounding (`applyOrder`, `applyOnPreviousRules`), `PER_NIGHT` / `PER_PERSON_NIGHT` / `PER_ROOM_NIGHT` / `PERCENTAGE` / `FIXED` calculation methods, and preserved structured tax/fee rules and scalar breakdowns through `SalesQuotation` creation, issuance, and `convertQuotationToReservationTransactional`.
- **Verification**: All **8 test suites (141/141 tests)** pass and `tsc --noEmit` (`npm run lint`) exits with `0` errors.

---

## 2. Implemented Domain Model & `src/services/taxAndFeeEngine.ts` (`VERIFIED`)

### 2.1 Domain Types (`/src/types/irm.ts`, 4,194 lines)
Added and extended strict TypeScript interfaces and unions:
- **Core Tax & Fee Primitives**:
  - `TaxAndFeeKind`: structured classification of VAT/TVA, tourism/municipal/service taxes & fees.
  - `TaxAndFeeCalculationMethod`: `PERCENTAGE`, `FIXED`, `PER_NIGHT`, `PER_ROOM_NIGHT`, `PER_PERSON_NIGHT`.
  - `TaxAndFeeBeneficiaryClassification`: `GOVERNMENT_TAX`, `HOTEL_PASS_THROUGH`, `MUNICIPAL_FEE`, `BROKER_REVENUE`.
  - `TaxAndFeeCalculationBase`: commercial bases (`NET_SELL_BEFORE_TAX`, `SUBTOTAL_BEFORE_DISCOUNT`, `ROOM_REVENUE`, `SUPPLY_COST`, plus stacked previous-rule base).
  - `TaxAndFeeRule` & `TaxAndFeeRuleSnapshot` (immutable frozen rule state embedded per line item).
  - `TaxAndFeeLineItem` & extended `ReservationTaxSummary` (preserving legacy scalar compatibility alongside itemized `lines[]`, totals by beneficiary, inclusive extraction markers, and pricing formula metadata).
- **Entity & Transaction Extensions**:
  - `CustomerReservation`, `ReservationProfitabilityDetail`, `ReservationAmendmentInput`, `ReservationAmendmentPreview`, `CreateReservationInput`, `ReservationCreationPreview`.
  - `SalesQuotation`, `SalesQuotationSnapshot`, `CreateSalesQuotationInput`.
  - `CommissionRule` (`excludeBrokerFeeFromSellBase`) and `CommissionCalculationSnapshot` (`reservationPassThroughTaxesAndFees`, `reservationBrokerFeeRevenue`, `reservationInclusiveTaxExtracted`).

### 2.2 Pure Calculation Engine (`/src/services/taxAndFeeEngine.ts`, 1,138 lines)
Pure deterministic module with zero React, Repository, SQLite, network, or circular dependencies:
- **Integer-Cent & Basis-Point Precision**: `toTaxCents`, `fromTaxCents`, `roundTaxPercentageOfCents`.
- **Classification & Rule Lifecycle**: `isPassThroughClassification`, `isBrokerRevenueClassification`, `isTaxAndFeeRuleEffectiveOnDatePure`.
- **Validation**: `validateTaxAndFeeRulesPure` (rejects duplicate rule IDs/codes, `SAR` vs `MAD` currency mismatches, negative rates/amounts, percentages > 100%, `NaN`/`Infinity`, and inverted effective date windows).
- **Inclusive Extraction**: `extractInclusiveTaxPure` (deterministic integer-cent extraction across 1 or multiple stacked inclusive percentage rules plus embedded inclusive fixed/unit fees, preserving exact `net + extracted == gross` reconciliation).
- **Multi-Layer Evaluator & Builder**: `calculateTaxAndFeeLinesPure`, `computePassThroughTotalsPure`, `buildReservationTaxSummaryPure` (supports `applyOrder`, `applyOnPreviousRules` cascading taxes, `PER_NIGHT`, `PER_ROOM_NIGHT`, `PER_PERSON_NIGHT`, plus automatic compatibility synthesis for legacy scalar fields).
- **Unified Profit/Net-Sell Decomposition**: `decomposeReservationSellAndProfitPure` & `computeReservationNetSellPure` (reconciles structured `taxBreakdown`, explicit scalar fields, and pre-37.1 legacy bookings without `NaN` or double counting).

---

## 3. Core Calculation & P0-01/P0-02 Fixes in `src/services/irmEngine.ts` (`VERIFIED`)

Updated all pure calculation and transactional reservation/quotation pathways in `/src/services/irmEngine.ts` (21,678 lines):
1. **`calculateReservationFinancials`**: Computes `netCommercialSellAmount`, `passThroughTaxesAndFeesAmount`, `brokerFeeRevenueAmount`, `recognizedCommercialRevenue`, and `expectedGrossProfit` strictly excluding pass-through taxes/fees while including `BROKER_REVENUE`.
2. **`previewCustomerReservationCreationPure` & `createCustomerReservationTransactional`**: Accepts structured `taxAndFeeRules` and scalar tax/fee flags (`sellPricesIncludeTax`, `appliedSellTaxPercent`, `additionalFeesAmount`, `additionalFeesClassification`), freezes `taxBreakdown`, and records commercial profit accurately without altering customer `totalSellAmount` totals for inclusive mode.
3. **`previewCustomerReservationAmendmentPure` & `amendCustomerReservationTransactional`**: Recalculates structured `taxBreakdown`, `netCommercialSellAmount`, `passThroughTaxesAndFeesAmount`, and `brokerFeeRevenueAmount` on reservation edits, extends duplicate-amendment fingerprint coverage, and updates `expectedGrossProfit`/`expectedNetProfit` atomically.
4. **`selectSupplierOfferPure` & `amendReservationSupplyCostPure`**: Uses `decomposeReservationSellAndProfitPure` so supplier offer selection and supply-cost amendments preserve pass-through tax exclusion on `expectedGrossProfit`/`expectedNetProfit` without mutating `totalSellAmount`.
5. **`calculateDetailedReservationProfitabilityPure` & `summarizeProfitabilityByCurrencyPure`**: Computes itemized per-reservation profitability and `SAR` / `MAD` aggregate totals (`expectedGrossProfit`, `expectedNetProfit`) strictly net of pass-through taxes & fees.
6. **`createSalesQuotationTransactional`, `issueSalesQuotationTransactional` & `convertQuotationToReservationTransactional`**: Stores structured `taxBreakdown`, `passThroughTaxesAndFeesAmount`, and `brokerFeeRevenueAmount` on quotations and forwards `taxAndFeeRules` / scalar tax parameters intact when converting an issued/accepted quotation into a reservation.

---

## 4. Commission Engine Alignment (`VERIFIED`)

Updated `/src/services/commissionEngine.ts` (2,074 lines):
- **`getReservationNetSellExTaxCents(reservation, options?)`**: Uses `computeReservationNetSellPure` to strip both inclusive and exclusive pass-through taxes & fees from `NET_SELL_EXCLUDING_TAX`, while retaining `BROKER_REVENUE` fees by default unless `excludeBrokerFeeFromSellBase === true` on the `CommissionRule`.
- **`calculateCommissionAmountPure`**: Updated both `CUSTOM_MANUAL` and rule-driven (`PERCENT_OF_NET_SELL`, `PERCENT_OF_GROSS_MARGIN`, `PERCENT_OF_NET_PROFIT`, `FIXED_PER_RESERVATION`, `TIERED_MARGIN`) branches to calculate `grossMarginCents` and `netProfitCents` strictly from commercial revenue excluding pass-through taxes, apply `excludeBrokerFeeFromSellBase` consistently, and populate snapshot fields:
  - `reservationPassThroughTaxesAndFees`
  - `reservationBrokerFeeRevenue`
  - `reservationInclusiveTaxExtracted`
  - Existing frozen `CommissionRecord` objects remain untouched unless explicitly recalculated.
- **`calculateProfitabilityAfterCommissionsPure`**: Uses `decomposeReservationSellAndProfitPure` so broker margin after commissions uses net commercial revenue (plus broker-retained fees) as denominator and avoids double-deducting pass-through taxes, while preserving strict `SAR` vs `MAD` separation.

---

## 5. Reconciled Legacy Test Assertions (`VERIFIED`)

During migration from pre-37.1 profit semantics (where `taxesAndFeesAmount` was previously treated as part of broker revenue/margin), 5 pre-existing test assertions reflecting that P0-01 defect were updated with transparent rationale:

1. `/src/services/irmEngine.test.ts:6235` (`taxExclContractPricing.expectedGrossProfit`): updated `460 -> 220` because `240 SAR` exclusive 15% VAT on `1,600 SAR` net sell (`1,600 - 1,380 = 220`) is pass-through tax, not broker profit.
2. `/src/services/irmEngine.test.ts:6259` (`centsPricing.expectedGrossProfit`): updated `245.97 -> 155.18` because `90.79 SAR` exclusive 15% VAT is excluded from broker gross profit (`605.25 - 450.07 = 155.18`).
3. `/src/services/commissionEngine.test.ts` (`C36.1-01`): updated margin commission expectation `700 -> 400` because `GROSS_MARGIN` base on `11,500` total sell with `1,500` pass-through tax and `8,000` supply cost is `2,000` (not `3,500`), yielding `20% * 2,000 = 400`.
4. `/src/services/commissionEngine.test.ts:509` (`C36.1-03`): updated margin recalculation expectation `525 -> 300` (`15% * (10,000 - 8,000) = 300`).
5. `/src/services/commissionEngine.test.ts` (`C36.1-07`): set explicit `taxesAndFeesAmount: 0` on non-tax baseline reservations (`resSar`, `resMad`) so SAR/MAD non-tax commission baseline assertions match isolated inputs.

---

## 6. Verification & Test Results Matrix (`VERIFIED`)

All checks ran **after** the final code edit (`npm run lint` / `npx --yes tsc --noEmit` and all 8 `tsx --test` suites):

| Check / Suite | Scope Covered | Result | Status Tag |
| :--- | :--- | :--- | :--- |
| `npx --yes tsc --noEmit` | Full TypeScript type-check across app & tests | Exit `0` (0 errors) | `VERIFIED` |
| `src/services/taxAndFeeEngine.test.ts` | Groups A–E (Exclusive/Inclusive VAT extraction, compound multi-rule stacks, reservation/amendment/supplier/quotation pass-through isolation, commission alignment, legacy & `.irmbak` roundtrip) | **5 / 5 passed** (0 failed) | `VERIFIED` |
| `src/services/irmEngine.test.ts` | Core reservations, contracts, amendments, cancellations, invoices, allocations, quotations, allotments (COMMAND 23–33) | **83 / 83 passed** (0 failed) | `VERIFIED` |
| `src/services/commissionEngine.test.ts` | Commission domain & pure calculation regression | **7 / 7 passed** (0 failed) | `VERIFIED` |
| `src/services/commissionOperations.test.ts` | Commission repository operations & atomic financial execution | **10 / 10 passed** (0 failed) | `VERIFIED` |
| `src/services/commissionDataLifecycle.test.ts` | Commission archiving & `.irmbak` data lifecycle | **6 / 6 passed** (0 failed) | `VERIFIED` |
| `src/services/commissionUiWorkflows.test.ts` | Commission UI workflows & reporting integration | **4 / 4 passed** (0 failed) | `VERIFIED` |
| `src/services/archiveEngine.test.ts` | Historical record archiving & retention integrity | **9 / 9 passed** (0 failed) | `VERIFIED` |
| `src/services/documentAttachmentEngine.test.ts` | Local-first attachment & document management integrity | **17 / 17 passed** (0 failed) | `VERIFIED` |
| **Total Automated Tests** | **All 8 suites combined** | **141 / 141 passed (0 failed)** | `VERIFIED` |

*(Runtime bundle & lint verification via `compile_applet` and `lint_applet` executed as final step immediately following this report.)*

---

## 7. Backward Compatibility & `.irmbak` Archive Integrity (`VERIFIED`)

- Reservations and quotations created prior to `COMMAND 37.1` without `taxBreakdown`, `netCommercialSellAmount`, `passThroughTaxesAndFeesAmount`, or `brokerFeeRevenueAmount` continue to work deterministically via `decomposeReservationSellAndProfitPure` (explicit scalar `taxesAndFeesAmount` fallback with legacy inclusive extraction support and zero `NaN` generation).
- `GroupE` in `src/services/taxAndFeeEngine.test.ts` explicitly verified `.irmbak` export/import roundtrip (`BackupFormatEngine.createIrmbakArchive` -> `BackupFormatEngine.parseIrmbakArchive`), confirming lossless preservation of `taxBreakdown`, `netCommercialSellAmount`, `passThroughTaxesAndFeesAmount`, and nested `ruleSnapshot` metadata in both snapshot payloads and archives.

---

## 8. Currency Isolation (`SAR` vs `MAD`) & Numeric Precision (`VERIFIED`)

- `validateTaxAndFeeRulesPure` enforces strict `rule.currency === currency` equality and rejects cross-currency rule injection without implicit FX conversion.
- `summarizeProfitabilityByCurrencyPure` and `calculateProfitabilityAfterCommissionsPure` keep `SAR` and `MAD` aggregates strictly separate (`byCurrency.SAR` vs `byCurrency.MAD`).
- All cent calculations use `toTaxCents` / `fromTaxCents` / `roundTaxPercentageOfCents` and integer basis-point reverse-extraction (`extractInclusiveTaxPure`) so `netCommercialCents + extractedTaxCents === grossCents` exactly to the cent without IEEE-754 drift.

---

## 9. Offline-First & Compliance Audit (`VERIFIED` / `STATICALLY CONFIRMED`)

- **Network & Cloud Isolation (`VERIFIED`)**: Static `grep` scan across `src/types/irm.ts`, `src/services/taxAndFeeEngine.ts`, `src/services/irmEngine.ts`, `src/services/commissionEngine.ts`, and `src/services/taxAndFeeEngine.test.ts` confirmed **0** references to `fetch(`, `axios`, `firebase`, `supabase`, `mongodb`, `GEMINI_API_KEY`, `http://`, or `https://`.
- **Database Engine Preservation (`STATICALLY CONFIRMED`)**: Zero changes were made to `@capacitor-community/sqlite`, WAL mode setup, `BackupFormatEngine`, `archiveEngine`, or repository storage structure; `@capacitor-community/sqlite` remains the sole persistence technology in `package.json`.
- **No Unrequested AI or UI Features (`STATICALLY CONFIRMED`)**: Zero LLM integrations, external calls, or UI components modified in this phase.
- **Documentation Note (`VERIFIED`)**: `SOUL.md` is not present as a standalone file on disk in the repository root; its mandatory honesty, verification, and offline-first rules were followed directly from the active session directives.

---

## 10. Explicit Scope Boundaries & Unconfigured Items (`NOT CONFIGURED` / Deferred)

In strict accordance with `COMMAND 37.1` scope locks, the following items were **intentionally NOT modified** and remain scheduled for subsequent phases:

1. **`NOT CONFIGURED` — UI Modal Inclusive Tax Passing (`src/components/CreateReservationWizardModal.tsx:747`)**:
   - Line 747 (`appliedSellTaxPercent: sellPricesIncludeTax ? 0 : Number(appliedSellTaxPercent) || 0`) still zeroes out `appliedSellTaxPercent` in the UI wizard when `sellPricesIncludeTax` is toggled on. Preserved untouched in `37.1` and deferred to `COMMAND 37.4` (UI & Workflows), though the underlying backend engine (`calculateReservationTaxAndPricingPure` & `createCustomerReservationTransactional`) now supports inclusive extraction cleanly once UI stops passing `0`.
2. **Deferred to `COMMAND 37.2`**: `CustomerInvoice` / `SupplierInvoice` / credit-note / debit-note tax-line synchronization (`P0-04`), invoice payment/discount proportional tax breakdown, cancellation/no-show tax adjustments (`P1-03`), supplier input-tax vs output-tax calculation (`P1-02`), and `ContractRate.taxPercent` propagation.
3. **Deferred to `COMMAND 37.3`**: `TaxLiabilityLedger`, tax authority remittances, `CommercialAdjustment` / debt write-offs / client-supplier offset settlements (`P1-06`), withholding tax (`P3-02`), and tax period locks (`P3-01`).
4. **Deferred to `COMMAND 37.4`**: Tax rule configuration screens, reservation/quotation wizard tax UI updates, printable tax headers (`P2-01`), and multi-currency tax analytics dashboards (`P2-03`).

---

## 11. Readiness Verdict & Next Step Approval

- **Phase `COMMAND 37.1` Status**: Ready for architectural sign-off (`141/141` automated tests passing, `tsc --noEmit` passing with `0` errors, strictly offline-first).
- **Execution Stop Guarantee**: Execution stops here at the boundary of `COMMAND 37.1`. No `COMMAND 37.2` changes (invoices, ledgers, settlements, or UI) will be started until explicit user approval is granted.
