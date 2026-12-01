# COMMAND 37.3 — P0 Tax Liability Ledger & Settlement Controls Report
**المشروع:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**المرحلة:** COMMAND 37.3 (P0-09 إلى P0-14 — طبقة إدارة الالتزامات والتسويات الضريبية وإقفال الفترات)  
**الحالة:** VERIFIED — جميع الفحوصات والاختبارات والـ Build والـ Lint نُفذت فعلياً بعد آخر تعديل ونجحت بنسبة 100%

---

## 1. الملخص التنفيذي (Executive Summary)

تم تنفيذ طبقة إدارة الالتزامات والتسويات الضريبية والرقابة المالية في IRM Pro ضمن نطاق Backend / Domain / Repository / Backup & Restore فقط، مع إعادة الاستخدام الكامل لمحرك الضرائب المعتمد في `COMMAND 37.1` و`COMMAND 37.2` (`src/services/taxAndFeeEngine.ts` و`src/services/irmEngine.ts`)، وآليات المشروع المعيارية (`executeTransactionalUnitOfWork`، وOCC، وIdempotency، و`allocationLock.runAtomically`، وRBAC، وAudit Trail).

شملت المرحلة العناصر الإلزامية الستة (`P0-09` إلى `P0-14`) مع عزل تام بين `SAR` و`MAD`، وحسابات مالية دقيقة بوحدة السنت الصحيحة (`toTaxCents` / `fromTaxCents`)، وحفظ التوافقية التامة للنسخ الاحتياطي `.irmbak` (V1 وV2) دون تعديل أي ملف واجهة `.tsx` ودون بدء `COMMAND 37.4`.

---

## 2. الملفات المعدلة والمضافة (Modified & Added Files)

### ملفات جديدة
1. **`src/services/taxGovernanceEngine.ts`** (4,083 سطراً)  
   المحرك الذري (Transactional Engine) لعمليات `P0-09`..`P0-14`، بما يشمل تسجيل وعكس قيود الالتزامات الضريبية، التوريد الضريبي وعكسه، التسويات التجارية وشطب الديون، العلاقات التجارية والمقاصة الثنائية Dual Control، حوكمة ضريبة الاستقطاع من المنبع، وإدارة إقفال وإعادة فتح الفترات الضريبية، كلها مبنية على `executeTransactionalUnitOfWork` وOCC وIdempotency وAudit Trail.
2. **`src/services/taxGovernanceAndSettlement.test.ts`** (1,353 سطراً)  
   مجموعة اختبارات التكامل والتحقق الشاملة (`C37.3-P0-09`..`C37.3-P0-14` و`C37.3-BACKUP-RESTORE`).

### ملفات معدلة
3. **`src/types/irm.ts`**  
   إضافة الكيانات والأنواع Domain Models لـ `P0-09`..`P0-14` (`TaxLiabilityEntry`, `TaxRemittanceRecord`, `CommercialAdjustmentRecord`, `PartyCommercialRelationship`, `ClientSupplierOffsetRecord`, `WithholdingTaxConfig`, `WithholdingTaxRecord`, `TaxPeriodRecord`, `TaxPeriodSummarySnapshot`, `TaxGovernanceCurrencySummary`, إضافة `nonCashSettledAmount?: number` إلى `CustomerInvoice` و`SupplierInvoice`، وتوسيع `CashMovementType` و`CashMovement` و`SensitiveOperationType` و`FinancialReconciliationSummary`).
4. **`src/repositories/seedData.ts`**  
   تهيئة المجموعات الثماني الجديدة فارغة `[]` في `createInitialSeedSnapshot()` (بما فيها بقاء `withholdingTaxConfigs: []` و`withholdingTaxRecords: []` معطلة افتراضياً)، ومواءمة صلاحيات RBAC الجديدة على `ROLE-ADMIN` ومجموعة الصلاحيات المقابلة لصانع القيد على `ROLE-ACCOUNTANT`.
5. **`src/services/taxAndFeeEngine.ts`**  
   إضافة الدوال الحسابية والتحليلية النقية لـ `P0-09`..`P0-14`: `isPassThroughLiabilityCategory`، `isRemittableTaxLiabilityCategory`، `buildTaxLiabilityDedupeKeyPure`، `buildTaxLiabilityCandidatesFromCustomerInvoicePure`، `buildTaxLiabilityCandidatesFromSupplierInvoicePure`، `buildTaxLiabilityCandidatesFromReservationPure`، `validateCommercialAdjustmentTaxImpactPure`، `calculateWithholdingTaxPure`، `doTaxPeriodCurrencyScopesOverlap`، `assertDateNotInLockedTaxPeriodPure`، `buildTaxPeriodPreviewSummaryPure`، `buildTaxGovernanceCurrencySummaryPure`.
6. **`src/services/irmEngine.ts`**  
   تضمين التحقق من إقفال الفترة الضريبية (`enforceTaxPeriodUnlockedOnDraft` مع احترام `hasOverridePermission` و`TAX_PERIOD_OVERRIDE_POST`) في المسارات المالية القائمة (إنشاء وتعديل وإلغاء الحجوزات، فواتير العملاء والموردين، المدفوعات والاستردادات، والمصروفات)، تحديث `deriveInvoiceStatusPure` و`syncInvoicesAfterPaymentRefundInDraft` لاحتساب `nonCashSettledAmount` دون كسر اللقطة الضريبية للفاتورة، وتوسيع `buildFinancialReconciliationReportPure` بملخص `taxGovernanceSummaryByCurrency` مع الحفاظ على بنية فحوصات المطابقة القائمة (`checks.length === 8`).
7. **`src/repositories/irmRepository.ts`**  
   تحديث `ensureDefaultUsersAndRoles`، تمرير صلاحية `TAX_PERIOD_OVERRIDE_POST` و`periodOverrideReason` إلى المسارات القائمة، وإضافة واجهات المستودع (getters + atomic mutators) لجميع عمليات `P0-09`..`P0-14` محمية بـ `allocationLock.runAtomically` وRBAC وتسجيل رفض الصلاحيات في `auditLogs`.
8. **`src/services/backupFormatEngine.ts`**  
   توسيع `normalizeSnapshotForTaxLifecycle` و`validateTaxLifecycleSnapshotIntegrityPure` و`computeCanonicalHash` و`createIrmbakArchive` لتغطية المجموعات الثماني الجديدة والتحقق المرجعي والمالي ومطابقة أرصدة `FinancialAccount` وحركات `CashMovement` المرتبطة بالتوريد الضريبي والاستقطاع، مع تحديد `tablesCount` ديناميكياً (`39` عند وجود سجلات حوكمة ضريبية أو `31` للحفاظ على التوافقية مع اختبارات/حزم `COMMAND 36.3`).
9. **`src/services/restoreService.ts`** (تم الفحص والتثبيت)  
   التحقق من أن `validateReferentialIntegrity` يستدعي `normalizeSnapshotForTaxLifecycle` و`validateTaxLifecycleSnapshotIntegrityPure` وأن الاستعادة تعتمد الحالة المستردة مباشرة دون إعادة توليد قيود التزامات ضريبية مكررة.

**تأكيد عدم تعديل الواجهات:** لم يتم تعديل أي ملف `.tsx` على الإطلاق.

---

## 3. P0-09: سجل الالتزامات الضريبية وسياسة الاعتراف (Tax Liability Ledger & Recognition Policy)

- تصنيف دقيق للالتزامات عبر `TaxLiabilityEntryCategory`:
  - `OUTPUT_TAX_PAYABLE` (ضريبة مخرجات مستحقة التوريد للسلطات الضريبية)
  - `RECOVERABLE_INPUT_TAX` (ضريبة مدخلات قابلة للاسترداد/المقاصة الضريبية، غير قابلة للتوريد كدفع ضريبي)
  - `SUPPLIER_COLLECTED_PASS_THROUGH` (رسوم تمرير مستحقة عبر المورد)
  - `MUNICIPAL_TOURISM_PASS_THROUGH` (رسوم بلدية/سياحية تمريرية — غير مصنفة كـ VAT مخرجات وليست صالحة للتوريد عبر قناة ضريبة القيمة المضافة العادية، وتُستبعد من التوريد إلا وفق قواعدها الصريحة)
  - `BROKER_FEE_TAX_OUTPUT` و`OTHER_TAX_LIABILITY`
- تطبيق `TaxRecognitionPolicy`: `ON_INVOICE_ISSUED`, `ON_PAYMENT_COLLECTED`, `ON_CHECK_OUT_COMPLETED`, `EXPLICIT_POLICY_OVERRIDE`.
- في `ON_PAYMENT_COLLECTED`، لا يُسمح بالاعتراف ما لم تكن هناك متحصلات فعلية محققة، وتُشتق الحصة النسبيّة المحصّلة بدقة السنت.
- منع الازدواجية عبر `buildTaxLiabilityDedupeKeyPure`؛ في حال وجود تطابق لـ `dedupeKey` مع قيد قائم (أو قيد معكوس دون `EXPLICIT_POLICY_OVERRIDE`)، يتم رفض الدفعة بالكامل ذرياً بنتيجة `CONFLICT` دون تسجيل جزئي.
- العكس Append-Only بالكامل عبر `reverseTaxLiabilityEntryTransactional` (لا حذف فعلي)، مع ربط `reversedByEntryId` و`reversalOfEntryId` وتحديث `remainingAmount` إلى `0` بعد إنشاء قيد العكس المقابل.

---

## 4. P0-10: تسوية التوريدات الضريبية والربط المالي (Tax Remittances & Financial Account Integration)

- تنفيذ `recordTaxRemittanceTransactional` و`reverseTaxRemittanceTransactional`:
  - اختيار قيود التزامات قابلة للتوريد فقط عبر `isRemittableTaxLiabilityCategory` (يمنع توريد `RECOVERABLE_INPUT_TAX` أو الرسوم التمريرية غير القابلة للتوريد أو التزامات مقفلة/معكوسة).
  - منع التوريد الزائد (`allocatedAmount > remainingAmount`) ومنع خلط العملات (`SAR` vs `MAD`).
  - خصم رصيد `FinancialAccount` المستهدف وتوليد `CashMovement` من نوع `TAX_REMITTANCE_OUT` (وعند العكس توليد `TAX_REMITTANCE_REVERSAL_IN` وإعادة الرصيد وفتح `remainingAmount` للالتزامات).
  - **عدم توليد أي سجل `ExpenseRecord` عند التوريد الضريبي** منعاً لازدواجية المصروفات أو تشويه حساب الأرباح والخسائر (P&L)، لأن التوريد يسوّي التزاماً مسجلاً مسبقاً.

---

## 5. P0-11: التسويات التجارية وشطب الديون (Commercial Adjustments & Debt Write-offs)

- تنفيذ `requestCommercialAdjustmentOrWriteOffTransactional` و`approveOrRejectCommercialAdjustmentTransactional`:
  - الحفاظ الصارم على **ثبات اللقطة الضريبية الأصلية للفاتورة** (`CustomerInvoice` / `SupplierInvoice`): أي تنازل تجاري أو شطب دين لا يُعدّل `taxTotal` أو `subtotalBeforeTax` في الفاتورة الأصلية من تلقاء نفسه، بل يُسجّل كقيمة تسوية غير نقدية (`nonCashSettledAmount`) ويحدّث رصيد الفاتورة المتبقي وحالتها عبر `deriveInvoiceStatusPure`.
  - دعم حالات التعديل الضريبي الصريح فقط عند توافق `validateCommercialAdjustmentTaxImpactPure` وإصدار تسوية موثقة مرتبطة بسجل الالتزام.
  - فرض **Dual Control** (`Creator !== Approver`) مع استثناء المالك الوحيد الموثق عندما لا يوجد أكثر من مستخدم نشط مفوض.

---

## 6. P0-12: المقاصة التجارية بين عميل ومورد (Client / Supplier Commercial Offsets)

- تنفيذ `upsertPartyCommercialRelationshipTransactional`، و`requestClientSupplierOffsetTransactional`، و`approveOrRejectClientSupplierOffsetTransactional`، و`reverseClientSupplierOffsetTransactional`:
  - لا يُسمح بالمقاصة إلا بوجود علاقة تجارية معتمدة (`status === 'APPROVED'`) بين العميل والمورد وبنفس العملة (`SAR` أو `MAD` فقط، ومنع المقاصة عبر عملتين).
  - التحقق الصارم من أن مبلغ المقاصة لا يتجاوز الرصيد القائم للمدين (`AR`) ولا الرصيد القائم للمورد (`AP`) ولا الرصيد المتبقي في الفواتير المختارة.
  - عند الاعتماد: تحديث أرصدة `Customer` و`Supplier` و`nonCashSettledAmount` للفواتير المختارة ذرياً في وحدة عمل واحدة، مع تراجع كامل عند أي خطأ، وتوفير عكس Append-Only يعيد الأرصدة كما كانت.
  - فرض Dual Control (`Creator !== Approver`) وصلاحيات `PARTY_OFFSET_REQUEST` / `PARTY_OFFSET_APPROVE` / `PARTY_OFFSET_REVERSE`.

---

## 7. P0-13: حوكمة ضريبة الاستقطاع من المنبع (Withholding Tax Governance)

- **معطلة افتراضياً:** `withholdingTaxConfigs: []` و`withholdingTaxRecords: []`، مع **صفر نسب قانونية مُضمّنة (Zero hardcoded statutory rates)**.
- لا يتم احتساب أي استقطاع ما لم يُعرّف المستخدم `WithholdingTaxConfig` فعالاً يدوياً مع نسبة صريحة وفترة صلاحية ونطاق عملة (`SAR` أو `MAD`).
- عند عدم وجود إعداد فعال أو عدم انطباقه، تُرجع `calculateWithholdingTaxPure` نتيجة عدم انطباق أو رمز خطأ واضح (`WITHHOLDING_CONFIG_NOT_FOUND` / `WITHHOLDING_CONFIG_INACTIVE`) دون اختراع أي نسبة.
- عند التفعيل والتسجيل عبر `recordWithholdingTaxTransactional`، يتم ربط الاستقطاع بمصدره وتوليد التزام استقطاع قابل للتوريد وعكسه عند الحاجة (`reverseWithholdingTaxTransactional`) وحركات توريده المالية (`WITHHOLDING_TAX_REMITTANCE_OUT` / `WITHHOLDING_TAX_REMITTANCE_REVERSAL_IN`).

---

## 8. P0-14: إقفال الفترات الضريبية ومنع التعديل بأثر رجعي (Tax Period Locks)

- تنفيذ `createTaxPeriodTransactional`، `lockTaxPeriodTransactional`، `reopenTaxPeriodTransactional`، و`previewTaxPeriodSummary`:
  - فرض تداخل نطاقات الفترات لنفس العملة (`doTaxPeriodCurrencyScopesOverlap`) مع عزل تام بين `SAR` و`MAD`.
  - احتساب معاينة الفترة الضريبية (`buildTaxPeriodPreviewSummaryPure`) من قيود `taxLiabilityEntries` والفواتير وحركات التسوية ضمن نافذة الفترة وعملتها.
  - **المنع بأثر رجعي عبر النظام بالكامل:** تطبيق `assertDateNotInLockedTaxPeriodPure` و`enforceTaxPeriodUnlockedOnDraft` على جميع العمليات الجديدة (`taxGovernanceEngine.ts`) وكذلك المسارات المالية القائمة في `irmEngine.ts` (فواتير العملاء والموردين، المدفوعات والاستردادات، المصروفات، وتعديلات/إلغاءات الحجوزات).
  - السماح بالتجاوز الاستثنائي فقط لمن يمتلك صلاحية `TAX_PERIOD_OVERRIDE_POST` مع إلزامية `periodOverrideReason` وتسجيله في `auditLogs`، وإلزام صلاحية `TAX_PERIOD_REOPEN` وسبب موثق لإعادة فتح فترة مقفلة.

---

## 9. الصلاحيات والتدقيق والذرية (RBAC, Audit Trail, Idempotency & Atomicity)

- **صلاحيات RBAC جديدة:** `TAX_LIABILITY_VIEW`, `TAX_LIABILITY_RECORD`, `TAX_LIABILITY_REVERSE`, `TAX_REMITTANCE_RECORD`, `TAX_REMITTANCE_REVERSE`, `COMMERCIAL_ADJUSTMENT_CREATE`, `DEBT_WRITEOFF_REQUEST`, `DEBT_WRITEOFF_APPROVE`, `PARTY_RELATIONSHIP_MANAGE`, `PARTY_OFFSET_REQUEST`, `PARTY_OFFSET_APPROVE`, `PARTY_OFFSET_REVERSE`, `WITHHOLDING_TAX_MANAGE`, `TAX_PERIOD_CREATE`, `TAX_PERIOD_LOCK`, `TAX_PERIOD_REOPEN`, `TAX_PERIOD_OVERRIDE_POST`.
- كل محاولة غير مصرح بها تُرفض وتُوثق في `auditLogs` قبل أي تعديل على الحالة.
- جميع العمليات المحاسبية تمر عبر `allocationLock.runAtomically` و`executeTransactionalUnitOfWork` مع `expectedVersion` (OCC) و`idempotencyKey` وإرجاع النتيجة المكررة بأمان (Idempotent Replay) أو رفض التعارض.

---

## 10. التكامل مع النسخ الاحتياطي والاستعادة (Backup, Restore & Migration Compatibility)

- تحديث `backupFormatEngine.ts`:
  - تطبيع المجموعات الثماني الجديدة في `normalizeSnapshotForTaxLifecycle`.
  - فحص النزاهة المرجعية والمالية في `validateTaxLifecycleSnapshotIntegrityPure`:
    - التحقق من تفرد `id` في جميع المجموعات الثماني.
    - التحقق من حدود `nonCashSettledAmount` مقابل إجمالي الفواتير.
    - التحقق من تطابق العملات والمراجع بين `TaxRemittanceRecord` و`TaxLiabilityEntry` و`FinancialAccount` و`CashMovement`.
    - التحقق من عدم وجود حركات نقدية يتيمة للتوريد الضريبي أو الاستقطاع، ومطابقة أرصدة `FinancialAccount` المتأثرة.
    - التحقق من العلاقات التجارية والمقاصات وسجلات الاستقطاع وفترات الضرائب غير المتداخلة.
  - إدراج المجموعات الجديدة في `computeCanonicalHash` بشكل مشروط (عند وجود بيانات) بما يحافظ على ثبات البصمة (Canonical Hash) للنسخ السابقة (V1/V2) الخالية من هذه المجموعات.
  - ضبط `tablesCount` ليعكس `39` جدولاً عند احتواء النسخة على بيانات الحوكمة الضريبية و`31` جدولاً للنسخ الأقدم/الخاصة بالعمولات حفاظاً على التوافق الكامل مع اختبارات `COMMAND 36.3`.

---

## 11. الاختبارات المضافة ونتائج التحقق الفعلية (Tests & Verified Results)

تم تشغيل جميع أوامر الفحص التالية **فعلياً بعد آخر تعديل برمجي** وكانت النتائج على النحو الآتي:

1. **التحقق من الأنواع (`npx --yes tsc --noEmit`):**
   - النتيجة: **VERIFIED / PASS** (رمز خروج `0`، صفر أخطاء).
2. **حزمة الاختبارات الكاملة (`npx --yes tsx --test src/services/*.test.ts`):**
   - النتيجة: **VERIFIED / PASS** — **`153 / 153` اختباراً ناجحاً، `0` فشل، `0` تخطي** (`duration_ms: 7934.11`).
   - تشمل الاختبارات الـ 7 الجديدة في `src/services/taxGovernanceAndSettlement.test.ts`:
     - `C37.3-P0-09`: تصنيفات الالتزامات، عزل الرسوم التمريرية، سياسات الاعتراف، `dedupeKey`، والعكس Append-Only وإعادة الاعتراف بـ `EXPLICIT_POLICY_OVERRIDE`.
     - `C37.3-P0-10`: التوريد الضريبي الجزئي والكامل والمتعدد، منع التوريد الزائد ومنع توريد ضريبة المدخلات، عدم توليد `ExpenseRecord`، وعكس التوريد.
     - `C37.3-P0-11`: التسويات التجارية وشطب الديون مع الحفاظ على لقطة الضريبة الأصلية للفاتورة، وفرض Dual Control وRBAC، ودعم الأثر الضريبي الصريح.
     - `C37.3-P0-12`: المقاصة بين عميل ومورد بشرط علاقة `APPROVED`، منع اختلاف العملة وتجاوز الرصيد، التحديث الذري للعميل والمورد والفواتير، والتراجع عند الفشل، والعكس النظيف.
     - `C37.3-P0-13`: تعطيل الاستقطاع افتراضياً دون نسب مدمجة، العمل بعد التكوين اليدوي الصريح، الربط بالتوريد، والعكس.
     - `C37.3-P0-14`: منع التعديل بأثر رجعي في المسارات القائمة والجديدة داخل الفترة المقفلة، عزل `SAR` عن `MAD`، التجاوز المصرح به لـ `TAX_PERIOD_OVERRIDE_POST`، وإعادة الفتح بالتوثيق.
     - `C37.3-BACKUP-RESTORE`: التصدير والاستعادة بصيغة `.irmbak V2`، الحفاظ على المجموعات الـ 8، مطابقة `FinancialReconciliationSummary` (`checks.length === 8` + `taxGovernanceSummaryByCurrency`)، واكتشاف التلاعب (Tampering Detection).
   - جميع الاختبارات السابقة (`1` إلى `146`) الخاصة بـ COMMAND 11..37.2 اجتازت بالكامل دون أي تراجع وظيفي (Zero Regressions).
3. **بناء التطبيق (`compile_applet`):**
   - النتيجة: **VERIFIED / PASS** (`Build succeeded - the applet is compiled`).
4. **مدقق الكود (`lint_applet`):**
   - النتيجة: **VERIFIED / PASS** (`$ tsc --noEmit` دون أي أخطاء).
5. **فحص عدم تعديل الواجهات (`.tsx`):**
   - تم التحقق من الطوابع الزمنية لجميع ملفات `src/*.tsx` و`src/components/*.tsx`؛ **لم يتم تعديل أي ملف `.tsx`**.

---

## 12. الإقرار الصريح بالمعمارية المحلية (Offline-First Declaration)

**السؤال المعماري الإلزامي:** *هل يتصل أي كود تم إنشاؤه أو تعديله بخادم خارجي؟*  
**الإجابة:** **لا — صفر اتصالات خارجية (100% Offline-First).**

تم التحقق بالأمر:
```bash
grep -rnE "fetch\(|axios|firebase|supabase|GEMINI_API_KEY|http://|https://" \
  src/types/irm.ts src/repositories/seedData.ts src/services/taxAndFeeEngine.ts \
  src/services/irmEngine.ts src/services/taxGovernanceEngine.ts \
  src/repositories/irmRepository.ts src/services/backupFormatEngine.ts
```
ولم يُظهر الفحص أي استدعاء شبكة أو قاعدة بيانات سحابية أو مفاتيح ذكاء اصطناعي خارجية؛ التطابقان الوحيدان في المستودع هما ثابت `oauthScope: 'https://www.googleapis.com/auth/drive.appdata'` الموجود مسبقاً في `seedData.ts` و`irmRepository.ts` الخاص بنسخ Google Drive الاحتياطي المملوك للمستخدم وفق المواصفة المعمارية المعتمدة.

**تأكيد حدود المرحلة:**
- لم يتم تعديل أي ملف واجهة `.tsx`.
- لم يتم البدء في `COMMAND 37.4`.
- المرحلة متوقفة هنا بانتظار مراجعة واعتماد المستخدم للانتقال إلى `COMMAND 37.4`.
