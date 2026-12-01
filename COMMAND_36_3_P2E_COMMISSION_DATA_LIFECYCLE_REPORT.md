# تقرير إنجاز COMMAND 36.3 — P2-E.3: تكامل الأرشفة والنسخ الاحتياطي والاستعادة لمنظومة العمولات

**المشروع:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**المرحلة:** COMMAND 36.3 — Data Lifecycle Integration Only (دون تعديل واجهات المستخدم أو قواعد احتساب العمولات)  
**تاريخ التقرير:** 2026-11-27  
**الحالة:** مُنفَّذ ومُختبَر ومُتحقَّق منه بالكامل (132/132 اختبار ناجح + `tsc --noEmit` + `vite build`)

---

## 1. قائمة الملفات المعدَّلة والمُنشأة

### الملفات المعدَّلة:
1. `src/types/irm.ts`
   - إضافة `'COMMISSION_RECORD' | 'COMMISSION_PARTNER' | 'COMMISSION_RULE'` إلى `ArchivableEntityType`.
   - إضافة `'BULK_RESTORE_ARCHIVED_RECORDS'` إلى `SensitiveOperationType`.
   - إضافة أكواد المنع الخاصة بالعمولات إلى `ArchiveEligibilityEvaluation`:
     `COMMISSION_UNPAID_BALANCE`، `COMMISSION_OPEN_CLAWBACK`، `COMMISSION_INCOMPLETE_SETTLEMENT`، `COMMISSION_OPEN_PARTNER_OBLIGATIONS`، `COMMISSION_RULE_ACTIVE_OR_LINKED`.
   - إضافة أنواع الاستعادة الجماعية: `BulkRestoreArchivedRecordsInput`، `BulkRestoreItemResult`، `BulkRestoreOutcome`.
   - إضافة `archivedAt?: string | null` و`archiveReason?: string | null` إلى `CommissionRule`.
2. `src/services/archiveEngine.ts`
   - إضافة التسميات العربية للكيانات الثلاثة في `ARCHIVABLE_ENTITY_LABELS_AR`.
   - دعم علامات الأرشفة في `isEntityCurrentlyArchivedPure` وفحص الوجود في `checkEntityExistsPure` وقوائم المرشحين في `listArchivableCandidatesPure`.
   - تنفيذ قواعد أهلية الأرشفة الصارمة لـ `COMMISSION_RECORD` و`COMMISSION_PARTNER` و`COMMISSION_RULE` في `evaluateArchiveEligibilityPure`.
   - تنفيذ قواعد حماية الاستعادة ومنع التعارضات في `evaluateRestoreEligibilityPure`.
3. `src/services/backupFormatEngine.ts`
   - رفع نسخة بنية البيانات إلى `CURRENT_BACKUP_SCHEMA_VERSION = 2` مع الإبقاء على `formatVersion = 1` (`IRMBAK_HYBRID_V1`).
   - زيادة `tablesCount` في `IrmbakManifest` من `25` إلى `31`.
   - إضافة `CommissionCollectionsSummary` ضمن `IrmbakMetadataHeader`.
   - إضافة `normalizeSnapshotForCommissionLifecycle` و`buildCommissionCollectionsSummary` و`validateCommissionSnapshotIntegrityPure`.
   - دمج مجموعات العمولات الست في `computeCanonicalHash` و`createIrmbakArchive` و`parseIrmbakArchive` مع التوافق الخلفي للنسخ القديمة (V1 وV2).
4. `src/services/restoreService.ts`
   - دمج `normalizeSnapshotForCommissionLifecycle` و`validateCommissionSnapshotIntegrityPure` داخل `validateReferentialIntegrity` قبل أي تطبيق للنسخة على الحالة الحية.
5. `src/services/commissionOperationsEngine.ts`
   - استبعاد الشركاء المؤرشفين (`archivedAt`) من الاكتشاف التلقائي في `discoverCandidateBeneficiariesForReservation` واستبعاد القواعد المؤرشفة (`archivedAt`) من المطابقة التلقائية في `syncReservationCommissionsInDraftPure`.
6. `src/repositories/irmRepository.ts`
   - توسيع `setEntityArchiveMarker` لدعم `'COMMISSION_RECORD' | 'COMMISSION_PARTNER' | 'COMMISSION_RULE'` مع الحفاظ الكامل على جميع الحركات المالية التاريخية وسجلات الصرف والمقاصة والاسترداد.
   - تنفيذ `bulkRestoreArchivedRecords` عبر `allocationLock` و`RBAC (ARCHIVE_RESTORE)` و`Idempotency (BULK_RESTORE_ARCHIVED_RECORDS)` و`OCC` و`AuditLog`.

### الملفات الجديدة:
7. `src/services/commissionDataLifecycle.test.ts`
   - حزمة اختبارات تكاملية شاملة تغطي السيناريوهات 1–19 للأرشفة والاستعادة والنسخ الاحتياطي والتحقق المرجعي والتوافق مع V1/V2 والتراجع الذري.

### تأكيد نطاق المرحلة (عدم تعديل الواجهات):
- لم يُعدَّل أي ملف داخل `src/components/*` أو `src/App.tsx`.
- لم تُغيَّر قواعد احتساب العمولات أو حوكمة الاستحقاق أو معادلة الربحية.

---

## 2. قواعد أهلية الأرشفة والاستعادة الآمنة للعمولات

### أولاً: قواعد الأرشفة (`evaluateArchiveEligibilityPure`)

1. **سجل العمولة (`COMMISSION_RECORD`)**:
   - **يُمنع الأرشفة** إذا كانت `remainingPayableAmount > 0` (`COMMISSION_UNPAID_BALANCE`).
   - **يُمنع الأرشفة** إذا كان السجل في حالة `CLAWBACK_DUE` أو `clawbackDueAmount > 0` **حتى لو كانت `status === 'PAID'`** (`COMMISSION_OPEN_CLAWBACK`).
   - **يُمنع الأرشفة** إذا كان الحجز في حالة انتظار إعادة اعتماد `requiresReapproval === true`.
   - **يُمنع الأرشفة** إذا كانت حالة السجل مفتوحة (`PENDING_ACCRUAL` / `ACCRUED` / `APPROVED` / `PARTIALLY_PAID`) أو لم يُغلَق التزام الحجز المرتبط بعد، أو كانت أي روابط صرف/عكس/تحصيل/مقاصة مفقودة أو غير متزنة (`COMMISSION_INCOMPLETE_SETTLEMENT`).
   - **يُسمح بالأرشفة** فقط عندما تكون العمولة مستقرة/مسوّاة نهائياً (`PAID` بلا رصيد متبقٍ ولا Clawback مفتوح، أو `CANCELLED` / `REJECTED` / `REVERSED` / `CLAWBACK_SETTLED`) مع سلامة الروابط التاريخية.

2. **الشريك/الوسيط التجاري (`COMMISSION_PARTNER`)**:
   - **يُمنع الأرشفة** إذا كان الشريك ما زال نشطاً (`isActive === true`) أو مرتبطاً بسجلات عمولات غير مسوّاة أو Clawback مفتوح أو بقواعد عمولات غير مؤرشفة (`COMMISSION_OPEN_PARTNER_OBLIGATIONS`).
   - **يُسمح بالأرشفة** بعد تعطيله (`isActive === false`) وإغلاق/أرشفة أو تسوية جميع التزاماته المفتوحة وقواعده النشطة.

3. **قاعدة العمولة (`COMMISSION_RULE`)**:
   - **يُمنع الأرشفة** إذا كانت القاعدة نشطة (`isActive === true`) أو سارية مستقبلاً أو مرتبطة بسجلات عمولات مفتوحة أو حجوزات نشطة غير مغلقة (`COMMISSION_RULE_ACTIVE_OR_LINKED`).
   - **يُسمح بالأرشفة** عند تعطيلها (`isActive === false`) وعدم ارتباطها بالتزامات أو حجوزات مفتوحة.

### ثانياً: الاستعادة الآمنة ومنع التعارض (`evaluateRestoreEligibilityPure` & `bulkRestoreArchivedRecords`)

- التحقق المسبق من صلاحيات `ARCHIVE_CREATE` / `ARCHIVE_RESTORE` (RBAC).
- دعم الأرشفة الفردية والجماعية (`bulkArchiveRecords`) والاستعادة الفردية والجماعية (`restoreArchivedRecord` و`bulkRestoreArchivedRecords`) مع `Idempotency` و`OCC` و`AuditLog` (`ARCHIVE`).
- **منع الاستعادة عند التعارض**:
  - رفض استعادة `COMMISSION_RECORD` إذا كان الحجز الأب غير موجود (`RESERVATION_MISSING`)، أو إذا وُجد سجل نشط آخر بنفس `dedupeKey` لتفادي تكرار الالتزام.
  - رفض استعادة `COMMISSION_PARTNER` أو `COMMISSION_RULE` إذا وُجد سجل نشط آخر بنفس الكود (`code`) أو تعارض فهرس نشط.
- **حماية الدفاتر المالية**:
  - الأرشفة والاستعادة عمليتان تنظيميتان فقط: **لا تُحذف أي حركة خزينة (`CashMovement`) ولا تُنشأ أي حركة نقدية جديدة عند الاستعادة**، وتبقى روابط `CommissionPayout` و`CommissionClawbackCollectionRecord` و`CommissionClawbackOffsetAllocation` سليمة 100%.

---

## 3. المجموعات المضافة إلى النسخ الاحتياطي والتغييرات في Schema

### المجموعات المشمولة في الحفظ والتحقق (`IrmDatabaseSnapshot` و`BackupFormatEngine`):
1. `commissionPartners`
2. `commissionRules`
3. `commissionRecords`
4. `commissionPayouts` (بما فيها مصفوفة `allocations`)
5. `commissionClawbackOffsets`
6. `commissionClawbackCollections`
- بالإضافة إلى حفظ والتحقق من:
  - حركات الخزينة الخاصة بالعمولات (`COMMISSION_PAYOUT`, `COMMISSION_REVERSAL_IN`, `COMMISSION_CLAWBACK_IN`) في `cashMovements`.
  - لقطة الاحتساب المحاسبية `calculationSnapshot` وحالات الاعتماد/الرفض/الإلغاء/الاسترداد داخل كل `CommissionRecord`.
  - سجلات التدقيق الخاصة بالعمولات (`auditLogs` مع `actionType: 'COMMISSION'`).
  - سجلات الأرشيف التاريخية (`archiveRecords`).

### تغيير رقم النسخة (`Schema Version`):
- `formatVersion`: بقي **`1`** (`IRMBAK_HYBRID_V1`) للحفاظ على استقرار الترويسة الثنائية (32 بايت) والتشفير (`AES-256-GCM` + `PBKDF2WithHmacSHA256`) وبصمة التكامل (`SHA-256` عبر `canonicalDataHash` و`payloadSha256`).
- `schemaVersion`: رُفع إلى **`2`** (`CURRENT_BACKUP_SCHEMA_VERSION = 2`).
- `tablesCount`: رُفع من **`25`** إلى **`31`** (بإضافة مجموعات العمولات الست).
- أُضيف ملخص تحققي إلى `IrmbakMetadataHeader` باسم `commissionCollectionsSummary` يحتوي أعداد المجموعات الست وحركات العمولات النقدية، ويُطابَق فعلياً عند القراءة في `parseIrmbakArchive`.

---

## 4. التوافق مع النسخ الاحتياطية القديمة (Legacy V1 & V2)

- النسخ القديمة **V1** (حزمة JSON مضغوطة خام دون غلاف `__irmbakPayloadEnvelopeV2` وبـ `schemaVersion: 1` ودون حقول العمولات) والنسخ **V2** (`__irmbakPayloadEnvelopeV2` بـ `schemaVersion: 1` ومرفقات ثنائية ودون حقول العمولات) تُقرأ وتُستعاد بنجاح ودون فقدان أي بيانات تاريخية.
- يقوم كل من `BackupFormatEngine.parseIrmbakArchive` و`RestoreService.validateReferentialIntegrity` بتشغيل `normalizeSnapshotForCommissionLifecycle` لترقية اللقطة غير التدميرية (Non-destructive upgrade) وتهيئة المجموعات الست بقيم `[]` افتراضية آمنة، كما تضمن `ensureDefaultUsersAndRoles` في `irmRepository.ts` وجودها دائماً.

---

## 5. نتائج اختبارات الاستعادة الفعلية ومقارنة الأرصدة والتراجع الذري

### نتائج التشغيل الفعلي لملف الاختبار الجديد `src/services/commissionDataLifecycle.test.ts`:
تم تنفيذ الأمر:
`npx --yes tsx --test src/services/commissionDataLifecycle.test.ts`
النتيجة: **6/6 اختبارات فرعية ناجحة (0 فشل، المدة 3735.73ms)** تغطي السيناريوهات 1–19:
1. **`COMMAND 36.3 (1–5)` — PASS**: السماح بأرشفة العمولة المسواة نهائياً دون حذف حركات الخزينة؛ المنع الفعلي لأرشفة العمولة غير المدفوعة، والعمولة التي عليها `CLAWBACK_DUE` **حتى لو كانت `PAID`**، والعمولة ذات الروابط الناقصة، والشريك النشط أو ذي الالتزامات المفتوحة، والقاعدة النشطة أو المرتبطة بعمولات/حجوزات مفتوحة.
2. **`COMMAND 36.3 (6–9)` — PASS**: الأرشفة الفردية والجماعية والاستعادة الفردية والجماعية تحفظ روابط `CommissionPayout` و`CashMovement` و`CommissionClawbackCollectionRecord` و`CommissionClawbackOffsetAllocation` بدقة وبـ **0 حركات مالية مكررة**؛ ومنع استعادة عمولة لحجز مفقود أو `dedupeKey` مكرر أو تعارض كود شريك/قاعدة؛ واستبعاد الشريك/القاعدة المؤرشفين من الحجوزات الجديدة؛ ورفض RBAC.
3. **`COMMAND 36.3 (10, 11, 12, 17, 18)` — PASS**: إنشاء ملف `.irmbak` مشفر فعلياً (`AES-256-GCM` + `PBKDF2-SHA256`) بـ `schemaVersion: 2` و`tablesCount: 31` و`commissionCollectionsSummary` مطابق، والتحقق من فك التشفير وفشل التلاعب بالبيانات (`SHA-256` tamper rejection)، ثم الاستعادة الكاملة عبر `RestoreService` إلى مستودع جديد مع مطابقة حرفية للمجموعات الست، و`archiveRecords`، و`auditLogs`، و`cashMovements` (**0 حركات إضافية**)، ومطابقة أرصدة الحسابات عبر `calculateFinancialAccountLedgerBalancePure` في كل من **SAR** و**MAD** (`isReconciled === true`).
4. **`COMMAND 36.3 (13 & 14)` — PASS**: استعادة حزمة **Legacy V1** حقيقية وحزمة **Legacy V2** حقيقية (مرفق ثنائي `BLOB-LEGACY-V2-1`) خاليتين من مجموعات العمولات، والترقية التلقائية إلى مصفوفات `[]` دون أخطاء أو فقدان بيانات.
5. **`COMMAND 36.3 (15 & 16)` — PASS**: رفض النسخ أو الاستعادة عند كسر مرجع `reservationId` أو فقدان `CashMovement` مرتبط بصرف، أو اختلاف رصيد `FinancialAccount` عن مجموع حركات الخزينة، أو وجود حركة `COMMISSION_PAYOUT` يتيمة، أو مخالفة `createsCashMovement === false` في المقاصة غير النقدية؛ كما تم اختبار فشل `commitStateCallback` أثناء الاستعادة وإثبات التراجع الذري الكامل (`safetySnapshot` rollback: `commitAttempts === 2`) وعودة الحالة الحية 100% كما كانت قبل الاستعادة.
6. **`COMMAND 36.3 (19)` — PASS**: اختبار End-to-End عبر دوال المستودع الفعلية `irmRepository.createAndStoreBackupArchive({ uploadToDrive: false })` ثم تغيير الحالة ثم استدعاء `irmRepository.restoreSelectedBackup(backupId)` والتحقق من استرجاع الحالة المخزنة للعمولات بدقة.

### نتائج الاختبارات التراجعية والتحقق الشامل (Regression & Build Verification):
- **جميع ملفات الاختبار (6 ملفات):**
  `npx --yes tsx --test src/services/commissionDataLifecycle.test.ts src/services/commissionOperations.test.ts src/services/commissionEngine.test.ts src/services/archiveEngine.test.ts src/services/documentAttachmentEngine.test.ts src/services/irmEngine.test.ts`
  **النتيجة الفعلية:** `132 tests, 132 pass, 0 fail` (المدة 5492.23ms).
- **التحقق من الأنواع (`npm run lint` / `tsc --noEmit`):** **0 أخطاء**.
- **البناء الإنتاجي (`npm run build` / `vite build`):** **نجاح كامل**.
- **فحص المتصفح الفعلي (Headless Chromium عبر `playwright-cli` على `http://localhost:3000`):** تسجيل الدخول بالرقم السري `1234`، تحميل لوحة التحكم والبيانات وتنسيق التواريخ `DD/MM/YYYY` دون أي أخطاء تطبيق في وحدة التحكم (الأخطاء المسجلة في وحدة التحكم تقتصر على Vite HMR WebSocket المعطل في البيئة فقط).

---

## 6. الإفصاح عن الاختبارات غير المنفذة فعلياً

- لم يُختبر تنفيذ `@capacitor-community/sqlite` الفعلي (`VACUUM INTO`) ولا الرفع/التنزيل الحي عبر `Google Drive API` على جهاز Android فعلي في هذه الجلسة؛ إذ جرت جميع الاختبارات داخل بيئة Node.js + Chromium المحلية باستخدام طبقة التوافق الافتراضية لـ `sqliteEngine` ومحركي `BackupFormatEngine` و`RestoreService` و`IrmRepository`.

---

## 7. الإجابة الصريحة على سؤال الاتصال بالخوادم

**سؤال المراجعة المعمارية: هل هذا الكود يتصل بأي خادم؟**

**لا.** جميع الأكواد المضافة والمعدَّلة في **COMMAND 36.3** تعمل **محلياً 100% بنمط Offline-First**، ولا تُنشئ أو تستخدم أي خادم خارجي أو قاعدة بيانات سحابية (لا Firebase ولا Supabase ولا Cloud SQL ولا PostgreSQL ولا أي نقطة نهاية عن بُعد). وتقتصر جميع عمليات الأرشفة والتحقق وإنتاج حزم `.irmbak` المشفرة واستعادتها على الجهاز المحلي، مع إبقاء خيار الرفع الاختياري إلى Google Drive (`uploadToDrive`) مقتصراً على مسار التطبيق المعزول في حساب المستخدم الشخصي كما هو معتمد سابقاً ودون جعله إلزامياً.
