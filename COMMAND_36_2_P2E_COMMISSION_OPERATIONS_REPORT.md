# COMMAND 36.2 — P2-E.2: Commission Repository, Reservation Lifecycle Integration & Atomic Financial Operations
## تقرير الإنجاز والتحقق الفني والأدلة التنفيذية

**المشروع:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**المرحلة:** COMMAND 36.2 (P2-E.2) — Backend / Repository / Atomic Financial Operations فقط  
**الحالة:** مكتمل ومُتحقَّق منه بالكامل ضمن بيئة Node/TypeScript + Web Smoke Verification (دون المساس بواجهات UI أو الأرشفة أو النسخ الاحتياطي المقررة لـ COMMAND 36.3)

---

## 1. نطاق التنفيذ والالتزام بحدود المرحلة

تم الالتزام الصارم بحدود المرحلة **COMMAND 36.2**:
- **المنفَّذ:** طبقة التخزين الدائم المحلية داخل `IrmDatabaseSnapshot`، محرك العمليات الذرية `commissionOperationsEngine.ts`، التكامل الكامل في `irmRepository.ts` عبر جميع نقاط دورة حياة الحجز، حوكمة الاعتماد والصلاحيات الدقيقة، الصرف والعكس والتحصيل النقدي والمقاصة غير النقدية، تقرير الربحية الصافية بعد العمولات، ومجموعة الاختبارات التكاملية الشاملة (`commissionOperations.test.ts`).
- **المؤجَّل عمداً لـ COMMAND 36.3:** لم يتم تعديل أي ملف واجهة مستخدم (`src/components/*`, `src/App.tsx`) ولم يتم تعديل `src/services/archiveEngine.ts` أو `src/services/backupFormatEngine.ts`.
- **المحظورات المحترَمة 100%:**
  - لا توجد أي عمولات مستحقة لنا من الموردين (`Supplier Receivable Commission`).
  - لا يوجد أي تحويل ضمني بين `SAR` و`MAD`.
  - لا توجد أي اتصالات خارجية أو سحابية (Offline-First نقي 100%).

---

## 2. الملفات المُنشأة والمُحدَّثة

| الملف | الدور |
|---|---|
| `src/types/irm.ts` | إضافة `'COMMISSION'` إلى `AuditLog['actionType']`؛ إضافة حركات الخزينة الجديدة `'COMMISSION_PAYOUT' \| 'COMMISSION_REVERSAL_IN' \| 'COMMISSION_CLAWBACK_IN'`؛ إضافة `linkedCommissionPayoutId` و`linkedCommissionRecordId` في `CashMovement`؛ إضافة `salesOwnerUserId / salesOwnerName / referringPartnerId / referringPartnerType` في `CustomerReservation` و`CreateReservationInput`؛ توسيع `CommissionPermissionCode` إلى 10 صلاحيات دقيقة؛ إضافة نماذج `CommissionPayout` و`CommissionPayoutAllocation` و`CommissionClawbackCollectionRecord` و`SensitiveOperationType` للعمولات. |
| `src/services/commissionEngine.ts` | تحديث `isReservationSupplyCostFinalizedPure` لمعاملة حجوزات `ON_REQUEST` التي لا تزال في حالة `REQUEST` كتكلفة غير مؤكدة (منع احتساب عمولة هامش قبل تأكيد المورد الفعلي). |
| `src/services/irmEngine.ts` | توسيع `TransactionalStateSlice` بمجموعات العمولات؛ دعم التسميات العربية واتجاهات التدفق (`isCashMovementInflow`) لـ `COMMISSION_PAYOUT` (خارج) و`COMMISSION_REVERSAL_IN` و`COMMISSION_CLAWBACK_IN` (داخل)؛ حفظ حقول `salesOwnerUserId / salesOwnerName / referringPartnerId / referringPartnerType` عند إنشاء الحجز. |
| `src/repositories/seedData.ts` | إضافة المجموعات الدائمة الست داخل `IrmDatabaseSnapshot` (`commissionPartners`, `commissionRules`, `commissionRecords`, `commissionPayouts`, `commissionClawbackOffsets`, `commissionClawbackCollections`) مهيأة فارغة `[]`؛ إسناد صلاحيات `COMMISSION_*` للأدوار الافتراضية (`ROLE-ADMIN` كامل الـ10، `ROLE-BOOKING` عرض وإنشاء سجل فقط، `ROLE-ACCOUNTANT` عرض وإنشاء وصرف وإدارة ومقاصة الاسترداد دون الاعتماد). |
| `src/services/commissionOperationsEngine.ts` *(جديد)* | محرك عمليات العمولات الذري فوق `executeTransactionalUnitOfWork` مع OCC وIdempotency (عبر دالة تجزئة 64-bit FNV-1a حتمية `hashOperationFingerprint`)، وإعادة تقييم دورة حياة الحجز `syncReservationCommissionsInDraftPure`، وجميع عمليات الشركاء والقواعد والسجلات والاعتماد والرفض والإلغاء والتعديل والصرف والعكس والتحصيل والمقاصة. |
| `src/repositories/irmRepository.ts` | ترقية اللقطات القديمة (`ensureDefaultUsersAndRoles`) تلقائياً لتهيئة مجموعات العمولات والصلاحيات المفقودة دون كسر البيانات؛ ربط `syncReservationCommissionsInDraftPure` ذرياً في جميع نقاط دورة حياة الحجز الـ9؛ إضافة دوال القراءة والاستعلام وتقرير `getProfitabilityAfterCommissionsReport()` وجميع دوال الكتابة المحمية بـ `allocationLock.runAtomically` + RBAC + تسجيل محاولات الرفض في `AuditLog`. |
| `src/services/commissionOperations.test.ts` *(جديد)* | 10 اختبارات تكاملية مركّبة تغطي كافة السيناريوهات الـ20 المطلوبة بالكامل. |

---

## 3. الضمانات المعمارية والمالية المُثبتة

1. **فصل صارم بين المصروفات التشغيلية والعمولات (Zero Double-Counting):**
   - صرف العمولة (`payCommissionRecords`) يسجل فقط `CommissionPayout` + حركة خزينة `COMMISSION_PAYOUT` ويخصم `FinancialAccount.currentBalance`.
   - **لا يُنشئ أبداً** أي سجل داخل `expenses[]` ولا يُعدّل `reservation.otherExpensesAmount`.
   - تقرير الربحية `getProfitabilityAfterCommissionsReport()` يحسب لكل عملة (`SAR` / `MAD`) على حدة:
     `Net Profit After Commissions = Net Profit Before Commissions - Approved Commission Expense`
     حيث يُعترف بمصروف العمولة عند الاعتماد (`APPROVED / PARTIALLY_PAID / PAID / CLAWBACK_DUE`) ولا يتضاعف عند الصرف النقدي.
2. **حوكمة الاعتماد وفصل الصلاحيات:**
   - `Maker-Checker` افتراضي (`createdByUserId !== approverUserId`).
   - **حظر مطلق لاعتماد المستفيد لعمولته الشخصية** (`beneficiaryUserId === approverUserId`) حتى لو كان `ROLE-ADMIN` وحتى في وضع المستخدم الوحيد.
   - **استثناء المالك الوحيد الموثّق (Single-Owner Exception):** مسموح فقط لـ `ROLE-ADMIN` عند عدم وجود أي معتمد نشط آخر في النظام، ولعمولة مستفيد **آخر**، مع إلزام تدوين سبب موثق وتسجيل تحذير صريح `[SINGLE_OWNER_EXCEPTION_WARNING]` في `AuditLog`.
3. **الفصل المحاسبي بين العمليات الثلاث بعد الصرف:**
   - **عكس الصرف (`reverseCommissionPayout`):** حركة `COMMISSION_REVERSAL_IN` مرتبطة بـ `linkedReversalOfMovementId`، لا تحذف الحركة الأصلية أبداً، وتمنع العكس المزدوج.
   - **تحصيل استرداد نقدي (`collectCommissionClawback`):** حركة `COMMISSION_CLAWBACK_IN` مع `linkedReversalOfMovementId: null` وسقف أقصى `clawbackDueAmount`.
   - **مقاصة غير نقدية (`applyCommissionClawbackOffset`):** تسجل `CommissionClawbackOffsetAllocation` وتخفض `clawbackDueAmount` والمبلغ المتبقي للصرف في السجل الهدف دون إنشاء أي `CashMovement` (`0` حركات خزينة).
4. **ربط جميع أحداث دورة حياة الحجز الـ9:**
   - `createCustomerReservation`, `convertQuotationToReservation`, `selectSupplierOffer`, `updateSupplierRequestStatus`, `recordPayment`, `recordMultiInvoicePayment`, `allocateExistingPaymentToInvoices`, `recordPaymentAndAllocateToInvoices`, `updateOperationalStatus`, `updateReservationStatus`, `amendCustomerReservation`, `amendReservationCost`, `executeReservationCancellationOrNoShow`, `waiveOrReduceCancellationPenalty`.
   - الشرط الافتراضي `ON_CHECK_OUT_COMPLETED_AND_PAID` يظل `PROJECTED` حتى يكتمل **كلا الشرطين معاً** (تسجيل المغادرة + السداد الكامل للعميل).
   - التعديل بالزيادة بعد `APPROVED` يُعيد السجل إلى `ELIGIBLE` مع `requiresReapproval = true`؛ والتعديل بالنقصان أو زيادة تكلفة التوريد أو الإلغاء بعد `PAID` يُنتج `CLAWBACK_DUE` مع الحفاظ على `paidAmount` التاريخي.
5. **ثبات اللقطات التاريخية وتوافق اللقطات القديمة:**
   - تعديل قاعدة عمولة لاحقاً لا يغيّر `calculationSnapshot` ولا مبالغ السجلات القائمة.
   - تعطيل شريك لديه التزامات عمولة أو استرداد مفتوحة مرفوض بـ `CONFLICT`.
   - اللقطات القديمة الخالية من حقول `commission*` وصلاحيات `COMMISSION_*` تُرقّى تلقائياً عند التهيئة دون أي خطأ.

---

## 4. نتائج الاختبارات والتحقق الفعلي

### 4.1 الاختبارات الآلية (`node:test` عبر `tsx`)
تم تشغيل جميع ملفات الاختبار الخمسة في المشروع معاً بعد آخر تعديل برمجي:

```bash
npx --yes tsx --test src/services/commissionOperations.test.ts src/services/commissionEngine.test.ts src/services/archiveEngine.test.ts src/services/documentAttachmentEngine.test.ts src/services/irmEngine.test.ts
```

- **إجمالي الاختبارات:** `126` اختباراً
- **النجاح (PASS):** `126 / 126`
- **الفشل (FAIL):** `0`
- **المتخطى (SKIPPED):** `0`

#### تفصيل تغطية `src/services/commissionOperations.test.ts` (جميع السيناريوهات 1–20):
| الاختبار | السيناريوهات المغطاة | النتيجة |
|---|---|---|
| Test 1 | **Scenario 1:** إنشاء حجز بقاعدة نشطة -> `PROJECTED` + إعادة إرسال Idempotency دون تكرار | PASS |
| Test 2 | **Scenario 2:** حجز `ON_REQUEST` قبل تأكيد المورد (معلّق `0`) وبعد اختيار العرض المؤكد (`isSupplyCostFinalized = true`) مع بقاء الشرط الافتراضي `PROJECTED` | PASS |
| Test 3 | **Scenarios 3, 4 & 5:** اشتراط تحقق Check-Out + السداد الكامل معاً (بكلتا الترتيبين ومع الدفع الجزئي) | PASS |
| Test 4 | **Scenarios 6, 7 & 8:** قيود آلة الحالات، Maker-Checker، الحظر الصارم لاعتماد المستفيد لنفسه، واستثناء المالك الوحيد الموثّق مع تحذير Audit | PASS |
| Test 5 | **Scenarios 9, 10, 11 & 12:** اعتماد ثنائي، صرف جزئي ثم كلي، صرف مجمع لنفس المستفيد، صفر تلوث في `expenses[]` و`otherExpensesAmount`، صفر خصم مزدوج في الربحية، وحماية العملة والسحب على المكشوف | PASS |
| Test 6 | **Scenario 13:** عكس الصرف (`COMMISSION_REVERSAL_IN`)، الحفاظ على الحركة الأصلية، استعادة الرصيد، ومنع العكس المزدوج | PASS |
| Test 7 | **Scenarios 14 & 15:** تعديل الحجز بالزيادة بعد `APPROVED` (إلزام إعادة الاعتماد)، وتعديل الحجز بالنقصان وتعديل تكلفة التوريد بعد `PAID` -> `CLAWBACK_DUE` | PASS |
| Test 8 | **Scenarios 16, 17 & 18:** الإلغاء وNo-Show (القاعدة الافتراضية وقاعدة الغرامة)، تحصيل الاسترداد النقدي (`COMMISSION_CLAWBACK_IN`)، والمقاصة غير النقدية (`0` حركات خزينة) | PASS |
| Test 9 | **Scenario 19:** حصانة اللقطات التاريخية عند تعديل القاعدة ومنع تعطيل شريك عليه التزامات مفتوحة | PASS |
| Test 10 | **Scenario 20:** Rollback كامل عند الفشل الوسطي، تعارض OCC، إعادة Idempotency، RBAC دقيق + تسجيل محاولات الرفض في `AuditLog`، مطابقة `buildFinancialReconciliationReportPure`، وترقية اللقطات القديمة | PASS |

### 4.2 التحقق من التجميع والأنواع (`TypeScript` + `Vite`)
- `tsc --noEmit` (`lint_applet`): **PASS — 0 أخطاء**
- `npm run build` (`compile_applet`): **PASS — بناء الإنتاج نجح بالكامل**

### 4.3 التحقق التشغيلي السريع في متصفح حقيقي (`Headless Chromium`)
- تم تشغيل `http://localhost:3000` وفتح التطبيق بالرمز `1234` والتنقل بين لوحة التحكم وحجوزات العملاء والصندوق والبنوك:
  - تحميل نظيف، واجهة RTL سليمة، جميع الحسابات البنكية والصناديق مطابقة (`مطابق`)، و**0 أخطاء تطبيق في Console** (الأخطاء الثلاثة الظاهرة في السجل هي WebSocket الخاص بـ Vite HMR المعطّل عمداً في بيئة الحاوية `DISABLE_HMR=true`).

---

## 5. إفصاح صريح عن حدود التحقق البيئي

- جميع الاختبارات المنفذة أُجريت في بيئة **Node.js / TypeScript + Chromium Web** داخل حاوية التطوير.
- لم يتم تشغيل اختبار فعلي على جهاز **Android مادي** أو محرك `@capacitor-community/sqlite` الأصيل أو رفع/استعادة فعلية على **Google Drive** ضمن هذه المرحلة.
- **الإجابة الصريحة على السؤال المعماري الإلزامي — هل هذا الكود يتصل بأي خادم؟**
  **لا.** جميع وحدات COMMAND 36.2 تعمل محلياً 100% بنمط **Offline-First** فوق الذاكرة/التخزين المحلي دون أي اتصال بأي خادم خارجي أو قاعدة بيانات سحابية أو API خارجية.

---

**التوقف المنضبط:** تم إتمام COMMAND 36.2 بالكامل وإيقاف التنفيذ هنا قبل البدء في COMMAND 36.3 (واجهة إدارة العمولات والتقارير المرئية والتكامل مع الأرشفة والنسخ الاحتياطي) بانتظار توجيهك.
