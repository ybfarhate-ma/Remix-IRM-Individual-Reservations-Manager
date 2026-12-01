# COMMAND 28 — P1-C: Customer Credit Limit & Outstanding Exposure Control Report
**System:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**Priority:** P1-C (Credit Governance & Financial Risk Control)  
**Architecture Compliance:** 100% Offline-First (`@capacitor-community/sqlite` / Local Browser Store, Zero Cloud DB, Zero External Server/AI Calls)  
**Reference Date:** `26/11/2026` (`DD/MM/YYYY` formatting enforced)

---

## 1. Executive Summary
تم تنفيذ وإغلاق منظومة **الرقابة الائتمانية وحدود الائتمان للعملاء والوكالات (P1-C)** بالكامل دون إنشاء أي دفتر مالي موازٍ، مع ربط حساب المكشوف مباشرة بالدفتر الرسمي `customerTransactions` (مع احتساب الحجوزات النشطة غير المرحلة لتجنب أي فجوة زمنية ومنع الازدواج الحسابي)، وعزل كامل بين العملات (`SAR` vs `MAD`) باستخدام حسابات `integer cents` (`toCents` / `fromCents`).

- **هل هذا الكود يتصل بأي خادم؟** **لا.** المنطق بالكامل يعمل محلياً 100% بنمط **Offline-First** (Pure Deterministic TypeScript + Local SQLite / Browser Persistence + Local `.irmbak` Archive). تم التحقق عبر فحص الشجرة البرمجية (`OFFLINE_FIRST_CLEAN`: صفر استخدام لـ Firebase أو Supabase أو Cloud SQL أو Gemini API).

---

## 2. Modified & Verified Files

| File | Scope & Responsibilities Implemented |
| :--- | :--- |
| `/src/types/irm.ts` | إضافة أنواع `CustomerCreditStatus`, `CustomerCurrencyCreditExposure`, `CustomerCreditSummary`, `CreditOverrideApproval`, `CreditOperationCheckResult`, وتوسيع `Customer.creditLimitsByCurrency`, `CreateReservationInput.initialPayment` و`creditOverrideApprovalId`, و`ReservationAmendmentInput.creditOverrideApprovalId`, وإضافة صلاحية `APPROVE_CREDIT_OVERRIDE`. |
| `/src/services/irmEngine.ts` | محرك حساب التعرض الائتماني النقي (`resolveCustomerCreditLimitForCurrencyPure`, `calculateCustomerCreditExposureForCurrencyPure`, `calculateCustomerCreditSummaryPure`, `evaluateCustomerCreditOperationPure`)، ودوال المعاملات الذرية (`requestCreditOverrideTransactional`, `approveCreditOverrideTransactional`, `rejectCreditOverrideTransactional`, `updateCustomerCreditLimitTransactional`)، وفرض الرقابة الذرية داخل `createCustomerReservationTransactional` (مع `initialPayment` الذري)، و`amendCustomerReservationTransactional` (`sellDelta > 0` فقط)، واستهلاك `CreditOverrideApproval` مرة واحدة، وفصل المهام الصارم `Creator !== Approver`. |
| `/src/repositories/irmRepository.ts` | حماية RBAC لصلاحيات `APPROVE_CREDIT_OVERRIDE` و`MANAGE_FINANCE`/`APPROVE_FINANCE`، ومنع رفع الحد عبر `saveCustomer` لغير المخولين، وربط `transitionCustomerReservationStatus` و`updateSupplierRequestStatus` (تحويل `REQUEST` -> `CONFIRMED`/`TENTATIVE` يفرض فحص الائتمان، والإلغاء يطلق `CREDIT_NOTE` يعيد تحرير السقف)، وتضمين `rolledBack` وواجهات الاستعلام والتنفيذ. |
| `/src/repositories/seedData.ts` & `/src/services/backupFormatEngine.ts` | إسناد `APPROVE_CREDIT_OVERRIDE` لدور المدير العام (`ROLE-ADMIN`)، ودعم حفظ/استرجاع `creditLimitsByCurrency` و`creditOverrideApprovals` في `.irmbak` دون كسر الأرشيفات السابقة. |
| `/src/components/HotelsSuppliersCustomersView.tsx` | إزالة القيمة الوهمية `|| 25000` وحفظ `0` الصريح، إضافة مقياس التعرض الائتماني في بطاقات وجدول العملاء، ملخص الائتمان متعدد العملات (`SAR` / `MAD` معزولان) في درج العميل، نموذج تعديل الحد الموثق بسبب، ولوحة اعتماد/رفض طلبات التجاوز مع تعطيل الاعتماد الذاتي (`Creator !== Approver`). |
| `/src/components/QuickEntityModal.tsx` & `/src/components/QuickEntityModals.tsx` | إزالة القيمة الوهمية `50000` واستبدالها بحقل حد ائتماني يبدأ بـ `0` ومحمي بصلاحية الاعتماد + معالجة أخطاء RBAC دون سقوط صامت. |
| `/src/components/CreateReservationWizardModal.tsx` | إزالة `recordPayment()` غير الذري بعد الإنشاء وربط `initialPayment` الذري + `creditOverrideApprovalId` في معاملة واحدة، وعرض بطاقة `wizard-credit-exposure-banner` في الخطوة الرابعة مع طلب التجاوز الفوري من المعالج. |
| `/src/components/AmendReservationModal.tsx` | عرض فحص الحد الائتماني عند التعديلات (`sellDelta > 0`) مع اختيار موافقة تجاوز أو إرسال طلب تجاوز مرتبط بالحجز. |
| `/src/components/FinanceStatementsAndCashView.tsx` | إضافة بطاقة `statement-customer-credit-exposure` المعزولة لكل عملة في كشف الحساب، وربط موافقة التجاوز في نافذة رد أموال العملاء (`REFUND_CUSTOMER_PAYMENT`). |
| `/src/components/OperationsReportsAndSettingsView.tsx` | إضافة صلاحية `APPROVE_CREDIT_OVERRIDE` إلى مصفوفة الصلاحيات وإدارة الأدوار. |
| `/src/services/irmEngine.test.ts` | إضافة 20 اختبار وحدة وتكامل تغطي جميع سيناريوهات COMMAND 28 (الاختبارات #62–#65). |

---

## 3. Architectural & Business Rules Enforced

1. **Zero Silent Fallback to Unlimited Credit**: غياب أو سلبية `creditLimit` / `creditLimitsByCurrency` يُعامل بأمان كـ `0` (`NO_LIMIT_DEFINED`)، ولا يمنح ائتماناً مفتوحاً أبداً.
2. **Official Ledger Single Source of Truth**: التعرض الائتماني مشتق مباشرة من `customerTransactions` (`debit - credit`) بالعملة نفسها، مع رصد الحجوزات المؤكدة/المؤقتة غير المرحلة فقط دون أي ازدواج أو دفتر موازٍ.
3. **Strict Currency Isolation (`SAR` vs `MAD`)**: حد الائتمان والمكشوف والرصيد الدائن المقدم والـ `CreditOverrideApproval` معزولون بالكامل لكل عملة ولا يوجد أي تحويل ضمني لـ FX أثناء الفحص الائتماني.
4. **Immediate Payment Unblocking**: السداد الفوري الكامل (`initialPayment` الذري) أو الجزئي يخفض الالتزام الصافي المفحوص (`netUncoveredSellAmount`)، وبالتالي ينجح الحجز المدفوع بالكامل حتى لعميل حده الائتماني `0`.
5. **Cancellation & Amendment Safety**:
   - إلغاء الحجز يرحّل `CREDIT_NOTE` ويعيد تحرير السقف فوراً.
   - تعديلات الحجز بزيادة السعر (`sellDelta > 0`) تخضع للرقابة الائتمانية، بينما التعديلات التي تخفض السعر أو لا تزيد الالتزام (`sellDelta <= 0`) لا تُحظر أبداً حتى لو كان العميل متجاوزاً للحد مسبقاً.
6. **Segregation of Duties (`Creator !== Approver`) & Single-Use Overrides**:
   - يُمنع منشئ طلب التجاوز من اعتماده لنفسه حتى لو كان `Admin` (`CONFLICT`).
   - الموافقة تُربط بالعميل والعملة ونوع العملية والحجز وسقف التجاوز، وتتحول إلى `CONSUMED` ذرياً عند التنفيذ لمنع إعادة الاستخدام.
7. **Concurrency, OCC & Atomic Rollback**: تنفيذ محمي بقفل `allocationLock` ونسخ التفاؤل `expectedVersion` و`idempotencyKey`، مع تراجع ذري 100% عند أي فشل محاكى (`RECORD_UPDATE_FAILURE`).

---

## 4. Verification Evidence & Honest Status Classification

### A. Automated Unit & Integration Tests (`VERIFIED`)
- **Command:** `npx --yes tsx --test src/services/irmEngine.test.ts`
- **Actual Result:** **`65 / 65 PASS` (`0 fail`, `0 skipped`, duration `3499ms`)**
  - يشمل كافة الاختبارات الرجعية السابقة (#1–#61: الأوامر 01–07 + COMMAND 23, 24, 25, 26, 27).
  - يشمل الاختبارات الجديدة (#62–#65: جميع الحالات 1–20 لـ COMMAND 28 بما فيها السباق التزامني `Promise.all`، التراجع الذري، Replay `ALREADY_PROCESSED`، `Creator !== Approver`، RBAC، عزل `SAR`/`MAD`، واختبار حفظ/استرجاع `.irmbak`).

### B. Build & TypeScript Static Verification (`VERIFIED`)
- **`compile_applet` (`vite build`):** **`Build succeeded - the applet is compiled`**
- **`lint_applet` (`npm run lint` -> `tsc --noEmit`):** **`Linting completed successfully` (`exit code 0`, zero errors)**

### C. Live Headless Chromium E2E Browser Verification (`VERIFIED`)
تم تشغيل متصفح Chromium عبر `playwright-cli` على `http://localhost:3000` بعد إعادة تشغيل خادم التطوير (`restart_dev_server`):
1. **Desktop (`1440×900`) — Customers & Quick Modal:** التحقق من عرض مؤشرات الائتمان، خلو نموذج الإضافة السريعة من أي حد افتراضي (`["0", "0"]`)، عرض ملخص الائتمان المعزول (`SAR` / `MAD`) في درج العميل، وتحديث حد الائتمان الموثق إلى `15,000 SAR (v2)` مع ظهور رسالة النجاح في `AuditLog`/Toast.
2. **Desktop (`1440×900`) — Finance Statements:** التحقق من بطاقة `statement-customer-credit-exposure` وعزل العملة وانعكاس التحديث الفوري (`15,000.00 SAR` حد / `11,000.00 SAR` متاح).
3. **Desktop (`1440×900`) — Create Reservation Wizard Step 4 (`ON_REQUEST`, `CONFIRMED`, `60,000 SAR`):**
   - تم حظر العملية وإظهار `تجاوز الحد (14,000.00 SAR)` وإرسال طلب تجاوز (`COVR-2026-401`) بنجاح.
   - بالعودة للخطوة 3 وإدخال دفعة فورية `60,000 SAR` (`100%`)، تحوّل مؤشر Step 4 إلى `ضمن الحد` (`0.00 SAR` التزام صافي) وأصبح الحجز متاحاً للتأكيد الذري.
4. **Segregation of Duties (`Creator !== Approver`) in UI:** في درج العميل، ظهر الطلب المقدم من المستخدم الحالي مع تعطيل أزرار `اعتماد التجاوز` و`رفض` وعبارة `فصل المهام: لا يمكن لمنشئ الطلب اعتماده لنفسه`.
5. **Mobile (`390×844`) & Runtime Hygiene:** `pageErrors: []` (صفر أخطاء JavaScript في المتصفح؛ أخطاء WebSocket الوحيدة ناتجة عن تعطيل HMR المتوقع)، `overflowDesktop: false`, `overflowMobile: false`.

### D. Native Android SQLite Binary Execution (`NOT CONFIGURED` in Container)
- **Status:** `STATICALLY CONFIRMED` عبر بنية `BackupFormatEngine` و`@capacitor-community/sqlite` وطبقة المستودع، و`NOT CONFIGURED` للتشغيل الفعلي على جهاز/محاكي Android في بيئة المتصفح الحالية.

---

**Audit Summary:** جميع معايير القبول لـ **COMMAND 28 — P1-C** مجتازة وموثقة بأدلة اختبارية فعلية دون أي تراجع وظيفي في المراحل السابقة.
