# COMMAND 35 — P2-D: Records Archiving & Historical Data Management Report
# تقرير تنفيذ المرحلة COMMAND 35 (P2-D): الأرشفة وإدارة السجلات التاريخية

**Project:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**Phase:** COMMAND 35 — P2-D (Records Archiving & Historical Data Management)  
**Architecture Policy:** Strict Offline-First (Local SQLite / IndexedDB / `.irmbak`, Zero Cloud Database, Zero External Servers)  
**Verification Date:** 27/11/2026  

---

## 1. ملخص التصنيفات الاعتمادية (Verification Status Summary)

| المكوّن / المطلب | التصنيف الدقيق | الدليل المثبت |
|---|---|---|
| نموذج بيانات الأرشفة الموحد (`ArchiveRecord` + `archivedAt`/`archiveReason`) دون قاعدة أرشيف موازية | **VERIFIED** | `src/types/irm.ts`، `src/repositories/seedData.ts`، واختبارات `src/services/archiveEngine.test.ts` (9/9) |
| محرك أهلية الأرشفة الحتمي النقي للكيانات الـ 10 (`archiveEngine.ts`) | **VERIFIED** | `src/services/archiveEngine.ts` + اختبارات `C35-01` إلى `C35-11` |
| عمليات الأرشفة الفردية والجماعية الصادقة والاستعادة الآمنة بدون تكرار مع `allocationLock` وOCC وIdempotency | **VERIFIED** | `src/repositories/irmRepository.ts` + اختبارات `C35-01` إلى `C35-13` |
| حماية سلامة كشوف الحساب والأرصدة والمخزون والمرفقات عند الأرشفة والاستعادة | **VERIFIED** | اختبارات `C35-14` إلى `C35-17` (مطابقة تامة لكشف العميل والمورد وحركات المخزون والمرفقات) |
| الصلاحيات التفصيلية (`ARCHIVE_*`) وسجل التدقيق (`ARCHIVE` / `RESTORE` + المحاولات المرفوضة) | **VERIFIED** | اختبارات `C35-18` و`C35-19` |
| التوافق مع النسخ الاحتياطي والاستعادة `.irmbak` والنسخ القديمة التي لا تحتوي `archiveRecords` | **VERIFIED** | `src/services/backupFormatEngine.ts` + اختبار `C35-20` |
| واجهة مركز الأرشيف (`ArchiveCenterView`) + الإجراءات السياقية + فلاتر إخفاء المؤرشف | **VERIFIED** | تحقق فعلي في متصفح Chromium على Desktop (`1440×900`) وMobile (`390×844`) — `0px` تجاوز أفقي و`0` أخطاء |
| الاختبارات التراجعية للنظام بالكامل (`irmEngine` + `documentAttachmentEngine` + `archiveEngine`) | **VERIFIED** | `109/109 PASS` (`0 fail`) + `tsc --noEmit` (`0 errors`) + `vite build` ناجح |
| التشغيل الفعلي على بيئة Android / iOS Native SQLite عبر Capacitor | **NOT TESTED** (مؤكد سكونياً عبر طبقة `sqliteEngine` / `STATICALLY CONFIRMED`) | بيئة الاختبار المتاحة هي Node.js + متصفح Chromium على الويب؛ لم تُنفّذ تجربة على جهاز Android/iOS فعلي |
| تفعيل سياسات احتفاظ تلقائية مبنية على الزمن أو الحذف الفيزيائي التلقائي | **PROPOSED** (غير مفعّل عمداً التزاماً بقواعد COMMAND 35) | الأرشفة يدوية/صريحة فقط ولا يتم أي حذف تلقائي أو أرشفة تلقائية بمجرد تقادم السجل |

---

## 2. الملفات المنشأة والمعدّلة (Files Created & Modified)

### ملفات جديدة
1. `src/services/archiveEngine.ts` — محرك نقي وحتمي (`pure deterministic`) لقواعد أهلية الأرشفة لـ 10 كيانات، قواعد الاستعادة، معاينة الأرشفة الجماعية، التصفية التاريخية، وقائمة المرشحين، وتقييم الصلاحيات التفصيلية.
2. `src/components/ArchiveCenterView.tsx` — واجهة «مركز الأرشيف والسجلات التاريخية (Archive Center)» الكاملة المتجاوبة (Desktop & Mobile) مع تبويبَي «سجل الأرشيف التاريخي» و«معاينة الأهلية والأرشفة الجماعية»، نوافذ `UnifiedModal` للأرشفة الفردية/الجماعية/تقرير النتائج الجزئية/الاستعادة، والمكوّن السياقي القابل لإعادة الاستخدام `<RecordArchiveActionButton />`.
3. `src/services/archiveEngine.test.ts` — حزمة اختبارات آلية تغطي السيناريوهات الـ 20 المطلوبة في COMMAND 35 بالكامل (`9` كتل اختبار شاملة).
4. `COMMAND_35_P2D_ARCHIVING_AND_HISTORICAL_RECORDS_REPORT.md` — هذا التقرير.

### ملفات معدّلة (امتداد معماري محدود وآمن)
1. `src/types/irm.ts` — إضافة `'ARCHIVE'` لـ `AuditLog['actionType']` و`NavigationModuleId`، وإضافة عمليات Idempotency (`ARCHIVE_RECORD`, `BULK_ARCHIVE`, `RESTORE_ARCHIVED_RECORD`)، وحقول `archivedAt`/`archiveReason` الاختيارية للكيانات الـ 6 المتبقية (بعد أن كانت موجودة مسبقاً على `Hotel`, `Supplier`, `Contract`, `Customer`)، وتعريفات أنواع الأرشفة الموحدة (`ArchiveRecord`, `ArchiveEligibilityEvaluation`, `BulkArchivePreview`, `BulkArchiveOutcome`, `RestoreArchivedRecordInput/Outcome`, وغيرها).
2. `src/repositories/seedData.ts` — إضافة `archiveRecords?: ArchiveRecord[]` (مُهيأة بقيمة `[]`) إلى `IrmDatabaseSnapshot`، وتوزيع الصلاحيات التفصيلية `ARCHIVE_VIEW`, `ARCHIVE_RECORD`, `ARCHIVE_BULK`, `ARCHIVE_RESTORE`, `ARCHIVE_RETENTION_MANAGE` على الأدوار.
3. `src/services/backupFormatEngine.ts` — تضمين `archiveRecords` شرطياً في `computeCanonicalHash` (فقط عند وجود سجلات لضمان توافق 100% مع بصمات النسخ القديمة V1/V2) وإضافتها في `recordsCount`.
4. `src/repositories/irmRepository.ts` — إضافة دوال المستودع الذرية: `canCurrentUserPerformArchiveAction`, `previewArchiveEligibility`, `previewBulkArchive`, `getArchiveRecords`, `getArchivableCandidates`, `archiveSingleRecord`, `bulkArchiveRecords`, `restoreArchivedRecord` باستخدام `allocationLock.runAtomically` + RBAC + OCC + Idempotency + Audit Trail.
5. `src/App.tsx` — إضافة مدخل «الأرشيف والسجلات التاريخية» (`nav-ARCHIVE`) تحت مجموعة «النظام والحوكمة» وربطه بـ `<ArchiveCenterView />` مع دعم الانتقال السياقي المباشر للسجل الأصلي.
6. `src/components/ReservationsAndSupplierRequestsView.tsx` — إضافة زر تبديل «إظهار/إخفاء المؤرشف» (`toggle-archived-reservations-btn`؛ الافتراضي: إخفاء المؤرشف من القائمة التشغيلية النشطة) ودمج `<RecordArchiveActionButton entityType="RESERVATION" />` في بطاقة تفاصيل الحجز.
7. `src/components/ContractsAndInventoryView.tsx` — إضافة زر تبديل «إظهار/إخفاء العقود المؤرشفة» (`toggle-archived-contracts-btn`) ودمج `<RecordArchiveActionButton entityType="CONTRACT" />` في تفاصيل العقد.
8. `src/components/SalesQuotationsPanel.tsx` — إضافة زر تبديل «إظهار/إخفاء عروض الأسعار المؤرشفة» (`toggle-archived-quotations-btn`) ودمج `<RecordArchiveActionButton entityType="SALES_QUOTATION" />` في نافذة تفاصيل العرض.
9. `src/components/InvoicesAndAgingPanel.tsx` — دمج `<RecordArchiveActionButton />` داخل نافذة تفاصيل الفاتورة (مع بقاء تقارير أعمار الديون شاملة 100% للفواتير التاريخية المؤرشفة).

---

## 3. الكيانات المدعومة وقواعد الأهلية والمنع (Supported Entities & Eligibility Rules)

يدعم النظام الأرشفة التنظيمية غير المدمّرة لـ **10 كيانات رئيسية** عبر محرك واحد (`evaluateArchiveEligibilityPure`):

| الكيان (`ArchiveEntityType`) | شروط الأهلية للأرشفة | شروط المنع الحتمية مع توضيح السبب والإجراء المطلوب |
|---|---|---|
| `RESERVATION` (حجز عميل) | حالة نهائية (`COMPLETED` أو `CANCELLED` أو `NO_SHOW`) + لا توجد ذمة مفتوحة غير مسوّاة (رصيد عميل/مورد = 0 أو متسق مع الإلغاء) + لا يوجد مبلغ استرداد معلق (`refundableToCustomerAmount > 0`) + لا توجد فواتير مفتوحة مرتبطة بالحجز | يُمنع إذا كان `CONFIRMED` أو `TENTATIVE`، أو إذا بقي رصيد مالي مفتوح أو استرداد عميل غير مُنفّذ أو فاتورة عميل/مورد غير مسددة |
| `CONTRACT` (عقد توريد فندقي) | حالة منتهية/مغلقة (`EXPIRED` أو `SUSPENDED`) + لا توجد حجوزات نشطة (`CONFIRMED`/`TENTATIVE`) ولا طلبات موردين قيد المعالجة مرتبطة بالعقد | يُمنع إذا كان `ACTIVE` أو `DRAFT` أو مرتبطاً بحجز نشط أو طلب مورد غير مغلق |
| `SALES_QUOTATION` (عرض سعر) | حالة منتهية (`REJECTED` أو `EXPIRED` أو `CANCELLED` أو `CONVERTED`) | يُمنع إذا كان `DRAFT` أو `ISSUED` أو `ACCEPTED` (بانتظار رد العميل أو التحويل لحجز) |
| `SUPPLIER_REQUEST` (طلب مورد) | حالة مغلقة (`CONFIRMED` مكتمل التسوية أو `REJECTED` أو `CANCELLED`) ولا يرتبط بحجز عميل ما زال نشطاً | يُمنع إذا كان `PENDING` أو `SENT` أو مرتبطاً بحجز نشط |
| `CUSTOMER_INVOICE` (فاتورة عميل) | حالة `PAID` (رصيد متبقٍ = 0) أو `VOID` | يُمنع إذا كان `DRAFT` أو `ISSUED` أو `PARTIALLY_PAID` أو `OVERDUE` أو `outstandingBalance > 0` |
| `SUPPLIER_INVOICE` (فاتورة مورد) | حالة `PAID` (رصيد متبقٍ = 0) أو `VOID` | يُمنع إذا كان `DRAFT` أو `ISSUED` أو `PARTIALLY_PAID` أو `OVERDUE` أو `outstandingBalance > 0` |
| `EXPENSE` (مصروف تشغيلي) | حالة مسوّاة (`PAID`) ولا يتبع تسوية معلقة | يُمنع إذا لم يكن مسدداً أو كان غير مكتمل التسوية |
| `CUSTOMER` (عميل / وكالة) | لا توجد حجوزات نشطة، ولا عروض أسعار مفتوحة، ولا فواتير مفتوحة، ورصيد كشف الحساب بجميع العملات (SAR/MAD) = 0 | يُمنع وجود أي حجز نشط أو عرض مفتوح أو رصيد ذمم مفتوح |
| `SUPPLIER` (مورد فندقي) | لا توجد عقود نشطة، ولا طلبات موردين مفتوحة، ولا فواتير مورد مفتوحة، ورصيد كشف الحساب بجميع العملات = 0 | يُمنع وجود أي عقد سارٍ أو التزام مالي مفتوح |
| `HOTEL` (فندق) | لا توجد عقود سارية ولا حجوزات نشطة مرتبطة بالفندق | يُمنع إذا ارتبط بعقد سارٍ أو حجز نشط |

**قاعدة عامة حاسمة:**
- يُمنع تكرار أرشفة سجل مؤرشف بالفعل (`ALREADY_ARCHIVED`)، كما تحمي مفاتيح `Idempotency` و`OCC` من النقر المزدوج أو التعديل المتزامن.
- لا يتم تحويل أي سجل للأرشيف تلقائياً بسبب تقادم تاريخه؛ كل عملية أرشفة تتطلب قراراً صريحاً ومسبباً من مستخدم مخوّل.

---

## 4. سلامة البيانات التاريخية والمالية والمخزنية والمرفقات (Integrity Guarantees)

1. **لا حذف فيزيائي ولا قاعدة أرشيف موازية:** يحتفظ السجل الأصلي بموقعه ومعرّفه الفريد (`id`) في `IrmDatabaseSnapshot` مع توثيق حالته التاريخية في `archiveRecords[]` وعلامة `archivedAt`/`archiveReason` فقط.
2. **سلامة كشوف الحساب والتقارير المالية:** تبقى جميع القيود في `customerTransactions` و`supplierTransactions` و`payments` و`cashMovements` و`paymentAllocations` كما هي دون حذف أو تعديل؛ تقارير أعمار الديون وكشوف الحساب (SAR وMAD) وتقارير الربحية تبقى شاملة ومطابقة 100% قبل وبعد الأرشفة وبعد الاستعادة (مُثبت في `C35-14` و`C35-15`).
3. **سلامة سجل المخزون:** لا تُحذف أو تُعدّل أي حركة في `inventoryLedger` عند الأرشفة، ولا يُعاد خصم أو إنشاء أي حركة مخزون عند الاستعادة (مُثبت في `C35-12` و`C35-16`).
4. **سلامة المرفقات والوثائق (COMMAND 34):** تبقى المرفقات المرتبطة بالسجل المؤرشف قابلة للوصول والتحقق من بصمتها `SHA-256` دون كسر المرجع أو حذف الملف الفعلي (مُثبت في `C35-17`).
5. **أرشفة جماعية صادقة (Honest Partial Batch Reporting):** عند تمرير دفعة مختلطة (سجلات مؤهلة + غير مؤهلة)، تُنفَّذ الأرشفة للمؤهلة فقط وتُرجَع نتيجة `PARTIAL` (وليس `COMPLETED`) مع تفصيل كل سجل ناجح وكل سجل متجاوَز مع سبب المنع والإجراء المطلوب (مُثبت في `C35-10`, `C35-11` والتحقق الفعلي في المتصفح).
6. **صلاحيات RBAC وسجل التدقيق:**
   - الصلاحيات التفصيلية: `ARCHIVE_VIEW`, `ARCHIVE_RECORD`, `ARCHIVE_BULK`, `ARCHIVE_RESTORE`, `ARCHIVE_RETENTION_MANAGE`.
   - الدور `ROLE-ADMIN`: جميع الصلاحيات الخمس.
   - الدور `ROLE-ACCOUNTANT`: `ARCHIVE_VIEW` و`ARCHIVE_RECORD` (يُمنع من الأرشفة الجماعية والاستعادة).
   - الدور `ROLE-BOOKING`: `ARCHIVE_VIEW` فقط (يُمنع من الأرشفة والاستعادة).
   - تُسجَّل كل عملية أرشفة (`ARCHIVE`)، وكل عملية استعادة (`RESTORE`)، وكل محاولة مرفوضة بسبب الصلاحيات في `auditLogs` (مُثبت في `C35-18` و`C35-19`).

---

## 5. نتائج الاختبارات الآلية والبناء (Automated Tests, Typecheck & Build Evidence)

### 5.1 حزمة اختبارات COMMAND 35 (`src/services/archiveEngine.test.ts`) — **VERIFIED (9/9 PASS)**
الأمر المنفذ:
```bash
npx --yes tsx --test src/services/archiveEngine.test.ts
```
النتيجة الفعلية: `tests 9 | pass 9 | fail 0` (المدة: `1573.47ms`):
1. `C35-01, C35-02 & C35-03: Archive eligible completed reservation; reject active reservation & unresolved financial balance` — **PASS** (`82.06ms`)
2. `C35-04 & C35-05: Archive eligible rejected quotation & reject quotation awaiting acceptance` — **PASS** (`81.72ms`)
3. `C35-06 & C35-07: Archive eligible expired contract & reject contract with active commitments` — **PASS** (`64.87ms`)
4. `C35-08 & C35-09: Reject invoice with outstanding balance & archive eligible paid invoice` — **PASS** (`80.39ms`)
5. `C35-10 & C35-11: Bulk archive eligible records & honestly report skipped ineligible records in a mixed batch` — **PASS** (`80.88ms`)
6. `C35-12 & C35-13: Restore archived record safely without duplicating entries & prevent duplicate archive operations` — **PASS** (`108.07ms`)
7. `C35-14, C35-15, C35-16 & C35-17: Preserve customer/supplier statements, ledger balances, inventory history & attachment access` — **PASS** (`91.67ms`)
8. `C35-18 & C35-19: Enforce granular Archive RBAC & record every archive, restore, and denied attempt in Audit Trail` — **PASS** (`147.37ms`)
9. `C35-20: Preserve archive metadata & restored history across .irmbak backup/restore AND remain 100% compatible with legacy backups` — **PASS** (`295.64ms`)

### 5.2 الاختبارات التراجعية الكاملة للمشروع — **VERIFIED (109/109 PASS)**
الأمر المنفذ:
```bash
npx --yes tsx --test src/services/archiveEngine.test.ts src/services/documentAttachmentEngine.test.ts src/services/irmEngine.test.ts
```
النتيجة الفعلية: `tests 109 | pass 109 | fail 0` (المدة: `4871.64ms`) — صفر تراجعات في المراحل COMMAND 23–34.

### 5.3 الفحص الساكن والبناء الإنتاجي — **VERIFIED**
- `tsc --noEmit` (`npm run lint`): **0 errors** (Exit code 0).
- `vite build` (`compile_applet`): **Build succeeded**.

---

## 6. التحقق الفعلي في متصفح Chromium (Desktop & Mobile Browser Verification) — **VERIFIED**

تم تشغيل التطبيق على `http://localhost:3000` والتحقق منه فعلياً عبر Chromium باستخدام `playwright-cli`:

| المحور المختبَر | النتيجة الفعلية المثبتة |
|---|---|
| فتح مركز الأرشيف (`nav-ARCHIVE`) ولافتة السلامة التاريخية | تم الفتح وظهرت بطاقات الإحصاء (KPI) ولافتة «الأرشفة عملية تنظيمية وليست حذفاً» بنجاح |
| الأرشفة الجماعية المختلطة عبر الواجهة (`SRQ-2026-503` مؤهل + `CNT-MKH-2026-01` غير مؤهل) | فُتحت نافذة `UnifiedModal` للمعاينة ثم ظهرت نافذة «تقرير نتائج الأرشفة الجماعية» بحالة **أرشفة جزئية**: أرشفة (1) سجل وتجاوز (1) سجل مع السبب والإجراء المطلوب |
| سجل الأرشيف وتنسيق التاريخ الموحد `DD/MM/YYYY` | ظهر السجل المؤرشف بتاريخ `27/11/2026` واسم المستخدم وسبب الأرشفة وحالة `مؤرشف (تاريخي)` |
| استعادة السجل من واجهة الأرشيف عبر `UnifiedModal` | تمت الاستعادة بنجاح، وتحدّثت الحالة إلى `تمت استعادته` والعدادات إلى (`0` مؤرشف حالياً / `1` تمت استعادته) مع إشعار داخلي دون أي تكرار مالي أو مخزني |
| الزر السياقي للأرشفة في شاشة الحجوزات (`IRM-2026-101` نشط) | فُتحت نافذة `UnifiedModal` داخل التطبيق تعرض رفض الأرشفة مع السبب والإجراء المطلوب، وظهرت أداة إخفاء/إظهار المؤرشف |
| النوافذ المنبثقة للمتصفح (`alert`/`confirm`/`prompt`) | **`0`** نوافذ متصفح (`dialogsSeenCount: 0`) — التزام 100% بـ `UnifiedModal` |
| التجاوز الأفقي على Desktop (`1440×900`) | **`0px`** في تبويب السجل وتبويب الأهلية (`desktopHistoryOverflowPx: 0`, `desktopEligibilityOverflowPx: 0`) |
| التجاوز الأفقي على Mobile (`390×844`) | **`0px`** في تبويب السجل وتبويب الأهلية (`mobileHistoryOverflowPx: 0`, `mobileEligibilityOverflowPx: 0`) |
| أخطاء Console / PageError للتطبيق | **`0`** (`consoleErrors: []`, `pageErrors: []`؛ باستثناء رسالة WebSocket HMR المعطّلة من بيئة التشغيل) |

---

## 7. حدود المنصة والقيود الصريحة (Explicit Limitations)

1. **بيئة Android/iOS Native SQLite (`NOT TESTED` في هذه الجلسة):** التوافق مع تخزين SQLite المحلي و`.irmbak` مؤكد سكونياً (`STATICALLY CONFIRMED`) عبر `sqliteEngine` و`BackupFormatEngine` ومُختبر فعلياً على محرك الويب وNode.js؛ لم يُختبر على جهاز Android/iOS حقيقي داخل هذه البيئة.
2. **الأرشفة التلقائية بالزمن (`PROPOSED` — غير مفعّلة عمداً):** لا يقوم النظام بأرشفة أو حذف أي سجل تلقائياً بناءً على عمره؛ يتم الاحتفاظ بحقل اختياري مرجعي لسياسة الاحتفاظ (`retentionPolicyRef`) للتوثيق الإداري فقط.

---

## 8. الإفصاح المعماري الإلزامي (Offline-First & Zero-Server Verification)

**هل يتصل كود COMMAND 35 بأي خادم خارجي؟**
- **لا إطلاقاً.** جميع عمليات الأرشفة، معاينة الأهلية، الأرشفة الجماعية، الاستعادة، التصفية التاريخية، الصلاحيات، وسجل التدقيق تعمل **محلياً 100% بنمط Offline-First** داخل التخزين المحلي (`IrmDatabaseSnapshot` / `sqliteEngine` / `.irmbak`) دون أي اتصال بأي خادم خارجي أو قاعدة بيانات سحابية أو خدمة ذكاء اصطناعي.
- (ملاحظة إيضاحية: تبقى ميزة النسخ الاحتياطي الاختيارية القائمة مسبقاً إلى حساب Google Drive الشخصي للمستخدم (`appDataFolder`) مستقلة تماماً وتُفعّل فقط بناءً على طلب المستخدم المصادَق عليه، وتحتفظ تلقائياً بسجلات الأرشيف ضمن ملف `.irmbak` المشفر).
