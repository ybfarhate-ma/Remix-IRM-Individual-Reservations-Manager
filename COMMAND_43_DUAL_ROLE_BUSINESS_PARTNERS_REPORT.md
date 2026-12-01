# COMMAND 43 — Dual-Role Business Partners (Travel Agency Customer–Supplier Integration)

## 1. Executive Summary & Scope Compliance

- **Status**: Completed within the exact scope of COMMAND 43.
- **Mission Delivered**: A `TRAVEL_AGENCY` Customer in IRM Pro can now operate simultaneously as a Supplier without duplicating registration or maintaining contact/identity fields in two places, while preserving **100% commercial and financial independence** (separate stable Customer and Supplier IDs, separate AR/AP ledgers, zero automatic netting/offset, strict SAR/MAD isolation).
- **Preserved Architecture**:
  - COMMAND 38–41 Royal Velvet Hospitality Enterprise Design System, RTL layout, responsive breakpoints, and all 3 UI density modes preserved without redesign.
  - COMMAND 42 authentication hardening (PBKDF2-HMAC-SHA256 at 600,000 iterations, lockout, session security, credential redaction, production-data protection) preserved intact.
  - COMMAND 37.3 `PartyCommercialRelationship` (tax/offset governance) remains strictly separate from operational `DualRolePartnerRelationship`.
  - **Out-of-scope boundaries respected**: COMMAND 44 was NOT started; automatic balance netting/offset was NOT implemented; zero unnecessary npm dependencies were added; zero destructive database resets were introduced.

---

## 2. Offline-First & Server-Connection Audit (Mandatory `SOUL.md` / `AGENTS.md` Disclosure)

> **هل هذا الكود يتصل بأي خادم؟**
>
> **لا.** جميع عمليات COMMAND 43 — إنشاء الشركاء المزدوجين، التفعيل والربط الذري، مزامنة الهوية المشتركة، كشف التشابه، التحكم بالصلاحيات (RBAC)، الأرشفة المستقلة، الترحيل (Migration)، والتدقيق (Audit Trail) — تعمل **محلياً 100% بنمط Offline-First** عبر IndexedDB على الويب/PWA ومعمارية `@capacitor-community/sqlite` المحلية على المنصات الأصلية. لا يوجد أي خادم للمطور، ولا Firebase/Firestore/Supabase، ولا قاعدة بيانات سحابية، ولا أي اتصال بـ Gemini أو واجهات ذكاء اصطناعي خارجية. ويظل النسخ الاحتياطي الاختياري المصرّح به مسبقاً إلى حساب Google Drive الشخصي للمستخدم (`appDataFolder`) معزولاً واختيارياً كما هو مقرر في السياسة المعمارية.

---

## 3. Architectural & Implementation Summary

### 3.1 Domain Model & Non-Destructive Migration
- **`/src/types/irm.ts`**:
  - Added `DualRolePartnerRelationship`, `PartnerSharedIdentity`, `SharedPartnerIdentityField`, `PartnerDuplicateCandidate`, `DualRoleAgencyCreationInput/Result`, `ActivateSupplierRoleInput/Result`, `LinkExistingSupplierInput/Result`, `LinkedPartnerSummary`.
  - Extended `Customer` and `Supplier` with optional shared-identity and cross-link references (`linkedSupplierId`, `linkedCustomerId`, `partnerRelationshipId`, `tradeName`, `legalName`, `contactPerson`, `registrationNumber`, `taxId`, `website`, `city`) without breaking any existing record or stable ID.
  - Added `dualRolePartnersMigratedVersion` to `SystemMigrationMetadata` and extended `SensitiveOperationType` for dual-role partner mutations.
- **`/src/repositories/seedData.ts`**:
  - Added `partnerRelationships?: DualRolePartnerRelationship[]` to `IrmDatabaseSnapshot`.
  - Updated clean production snapshot metadata to `schemaVersion: 43`, `dualRolePartnersMigratedVersion: 1`, `MIGRATION_43_DUAL_ROLE_PARTNERS_V1`.
- **`/src/repositories/irmRepository.ts`**:
  - Added `MIGRATION_43_DUAL_ROLE_PARTNERS_V1` (idempotent, non-destructive; initializes `partnerRelationships: []` on legacy snapshots and **never** auto-links existing same-name records).

### 3.2 Shared Identity Whitelist vs Financial & Commercial Independence
- **`/src/services/dualRolePartnerEngine.ts`** (pure decoupled domain engine):
  - **Shared Identity Whitelist (propagates bidirectionally on linked updates)**: `tradeName`, `legalName`, `contactPerson`, `phone`, `email`, `country`, `city`, `address`, `registrationNumber`, `taxId`, `website`.
  - **Role-Specific Fields (strictly isolated, never cross-copied)**: `id`, `code`, `preferredCurrency` vs `defaultCurrency`, `creditLimit`, `paymentTerms`, `cancellationPolicy`, `requestMethod`, `hotelIds`, `notes`, `isActive`, `archivedAt`, Customer AR transactions/invoices vs Supplier AP transactions/contracts/settlements.
  - **Financial Isolation**: Customer AR and Supplier AP remain in separate ledgers (`customerTransactions` vs `supplierTransactions`) with separate SAR and MAD buckets and zero automatic netting.

### 3.3 Atomic Transactions, Rollback, Idempotency & Duplicate Prevention
- **`createTravelAgencyAtomic`**:
  - Executes Customer creation, optional independent Supplier creation (or explicit linking to an existing unlinked Supplier), and `DualRolePartnerRelationship` creation atomically; rolls back cleanly on failure (verified via fault injection in `C43-03`).
  - Supports `idempotencyKey` replay protection against double-click or retry duplication (`C43-04`).
  - Detects similar/matching existing Suppliers (`findMatchingSuppliersForCustomerIdentity`) by registration number, tax ID, phone, email, or normalized name, pauses for explicit user resolution (link with confirmation vs create separate), and **never auto-merges** (`C43-07`).
  - Rejects linking an already-linked Customer or Supplier (`C43-08`) and strictly blocks non-`TRAVEL_AGENCY` (`INDIVIDUAL`) customers from dual-role creation, activation, or linking (`C43-16`).
- **`activateSupplierRoleForExistingCustomer` & `linkExistingSupplierToCustomer`**:
  - Preserves the existing Customer ID, code, history, and ledger while activating or explicitly linking a Supplier record.

### 3.4 Granular RBAC, Restricted Data Scoping & Audit Trail
- **`/src/services/permissionCatalog.ts`**:
  - Added 8 granular permissions: `CUSTOMERS_VIEW`, `CUSTOMERS_CREATE`, `CUSTOMERS_EDIT`, `SUPPLIERS_VIEW`, `SUPPLIERS_CREATE`, `SUPPLIERS_EDIT`, `PARTNER_RELATIONSHIPS_VIEW`, `PARTNER_RELATIONSHIPS_MANAGE`.
  - Custom granular roles remain strictly isolated without silent privilege expansion.
- **`/src/repositories/irmRepository.ts`**:
  - `getSnapshot()` enforces restricted data scoping: customer-only users receive empty `suppliers` / `partnerRelationships` and redacted `linkedSupplierId` / `partnerRelationshipId`; supplier-only users receive empty `customers` / `partnerRelationships` and redacted `linkedCustomerId` / `partnerRelationshipId` (`C43-15`).
  - Unauthorized dual-role creation, activation, linking, or shared-identity edits on linked partners are blocked at the repository layer and recorded in `auditLogs` (`actionType: 'AUTH'`, `newValue: 'REJECTED: ...'`) (`C43-14`).
  - Shared-identity propagation writes explicit field-level diff audit entries on `DualRolePartnerRelationship` (`C43-09`, `C43-10`).

### 3.5 Fabricated Identity Default Elimination & Country/Currency Independence
- Removed all hardcoded fabricated placeholders (`client@irm-partner.com`, `supply@irm-partner.com`, `DOC-${Date.now()}`, currency-inferred country) from `HotelsSuppliersCustomersView.tsx`, `QuickEntityModal.tsx`, and `QuickEntityModals.tsx`.
- Added explicit validation in `dualRolePartnerEngine.ts` rejecting fabricated placeholder emails and synthetic `DOC-` timestamp strings (`C43-21`).
- Static grep confirmed zero occurrences of fabricated defaults remain anywhere in `src/` outside the rejection blocklist in `src/services/dualRolePartnerEngine.ts`.

### 3.6 Independent Archiving Lifecycle & `.irmbak` Backup/Restore
- **`setEntityArchiveMarker` (`irmRepository.ts`)**:
  - Archiving a Customer transitions the relationship to `CUSTOMER_ARCHIVED` while keeping the linked Supplier active; restoring returns it to `ACTIVE` (`C43-17`).
  - Archiving a Supplier transitions the relationship to `SUPPLIER_ARCHIVED` while keeping the linked Customer active (`C43-18`).
- **`/src/services/backupFormatEngine.ts`**:
  - Included `partnerRelationships` in `computeCanonicalHash`, `recordsCount`, `createIrmbakArchive`, and `parseIrmbakArchive`.
  - Runs `normalizeSnapshotForDualRolePartners` and `validateDualRolePartnersSnapshotIntegrityPure` on restore, preserving valid links and rejecting corrupted/dangling references (`C43-19`).

### 3.7 UI/UX Integration (No Native Browser Dialogs)
- **`/src/components/HotelsSuppliersCustomersView.tsx`**:
  - Added unchecked-by-default dual-role checkbox `«هل يمكن التعامل مع هذه الوكالة كمورد أيضاً؟»` (`customer-form-dual-role-checkbox`) on new `TRAVEL_AGENCY` creation (RBAC-gated), optional independent Supplier currency & payment terms, per-open idempotency key, and in-app duplicate-resolution panel.
  - Added in-app `UnifiedModal` (`activate-supplier-role-modal`) on existing unlinked `TRAVEL_AGENCY` customers to create an independent Supplier or link an existing unlinked Supplier with mandatory confirmation checkbox.
  - Added explicit shared-identity fields across Customer and Supplier forms, RBAC-gated role filters (`جميع الأدوار | عميل فقط / مورد فقط | شريك مزدوج`), discreet `«عميل ومورد»` badges, and contextual `«عرض ملف المورد»` / `«عرض ملف العميل»` navigation actions.
- **`/src/components/QuickEntityModal.tsx` & `/src/components/QuickEntityModals.tsx`**:
  - Updated quick-creation flows to remove fabricated defaults, add explicit Country/City/Email fields, and expose the unchecked-by-default dual-role option backed by `createTravelAgencyAtomic` with inline duplicate resolution.
- **`/src/App.tsx`**:
  - Updated Global Search to enforce `CUSTOMERS_VIEW` / `SUPPLIERS_VIEW` gating and conditional `(عميل ومورد)` tagging.
- Verified zero `window.alert`, `window.confirm`, or `window.prompt` calls across all modified components.

---

## 4. Verification Evidence Matrix (Honest Classification)

| Check / Area | Command / Method | Actual Result | Classification |
| :--- | :--- | :--- | :--- |
| **COMMAND 43 Unit & Integration Suite (`C43-01` – `C43-22`)** | `npx --yes tsx --test src/services/dualRolePartners.test.ts` | **22 / 22 PASS**, 0 FAIL, 0 SKIPPED (5.34s) | **VERIFIED** |
| **Full Regression Suite (All Services)** | `npx --yes tsx --test src/services/*.test.ts` | **197 / 197 PASS**, 0 FAIL, 0 SKIPPED (32.72s — 175 existing + 22 COMMAND 43 tests) | **VERIFIED** |
| **TypeScript Strict Type-Check** | `lint_applet` (`tsc --noEmit`) | Exit code 0 — **0 errors** across app & test files | **VERIFIED** |
| **Production Bundle Build** | `compile_applet` (Vite build) | **Build succeeded — applet compiled** | **VERIFIED** |
| **Live Browser E2E (Desktop 1440×900 & Mobile 390×844)** | Headless Chromium via `playwright-cli` on `http://localhost:3000` | Exit code 0; verified admin login, unchecked default checkbox, single-role agency with Morocco+SAR+blank email, dual-role creation (Customer SAR + Supplier MAD), dual-role filter, cross-navigation (`عرض ملف المورد` / `عرض ملف العميل`), live bidirectional shared-identity sync with independent currencies, in-app supplier activation modal, and visual screenshot inspection (desktop & mobile) | **VERIFIED** |
| **Static Compliance Audit** | `grep` across modified `src/` files | 0 `window.alert`/`confirm`/`prompt`; 0 fabricated defaults outside engine blocklist; 0 external API/cloud DB calls | **STATICALLY CONFIRMED** |
| **Android Native `@capacitor-community/sqlite` Runtime & Device Google Drive Backup** | Physical/emulator Android runtime not available in Linux container | Storage/repository/backup interfaces preserved per offline-first spec; live Android native runtime not executed in this environment | **NOT TESTED** (architecture **STATICALLY CONFIRMED**) |

---

## 5. Modified & Added Files

- **Added**:
  - `src/services/dualRolePartnerEngine.ts`
  - `src/services/dualRolePartners.test.ts`
  - `COMMAND_43_DUAL_ROLE_BUSINESS_PARTNERS_REPORT.md`
- **Modified**:
  - `src/types/irm.ts`
  - `src/repositories/seedData.ts`
  - `src/services/permissionCatalog.ts`
  - `src/services/backupFormatEngine.ts`
  - `src/repositories/irmRepository.ts`
  - `src/components/HotelsSuppliersCustomersView.tsx`
  - `src/components/QuickEntityModal.tsx`
  - `src/components/QuickEntityModals.tsx`
  - `src/App.tsx`
