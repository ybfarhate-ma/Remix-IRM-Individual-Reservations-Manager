# تقرير تنفيذ COMMAND 24 — P0-B
# منظومة تعديل الحجوزات الآمن والذري (Safe Reservation Amendment & Modification Workflow)
**التطبيق:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**النطاق:** معالجة الفجوة الحرجة `C2` من تقرير `COMMAND_22_FUNCTIONAL_GAP_ANALYSIS.md`  
**البيئة المعمارية:** Offline-First محلي 100% — دون أي اتصال بخادم خارجي أو خدمة سحابية

---

## 1. الفجوة التي عولجت

- **معرّف الفجوة:** `C2` (`Safe Reservation Amendment & Modification Workflow`) المحددة كأولوية حرجة `P0` في `COMMAND_22_FUNCTIONAL_GAP_ANALYSIS.md`.
- **المشكلة السابقة:** لم تكن توجد دورة عمل تجارية لتعديل الحجز بعد إنشائه (تعديل التواريخ `[checkIn, checkOut)`، فئات الغرف، عدد الغرف، النزلاء، خطة الوجبات، السعر، الخصم، الخدمات الإضافية، الضرائب/الرسوم، رقم تأكيد المورد `HCN`، أو الملاحظات) بصورة ذرية وآمنة على المخزون والحسابات المالية وسجل التدقيق.
- **الحل المنفّذ:** بناء دورة عمل متكاملة من ثلاث طبقات (المحرك النقي والذري + المستودع المحمي بالصلاحيات والأقفال + واجهة مستخدم ثنائية الخطوات مع معاينة الفروقات قبل الحفظ) تعالج تعديل الحجز كعملية تجارية موثّقة وقابلة للتدقيق والتراجع الكامل.

---

## 2. الملفات المنشأة والمعدّلة

| الملف | النوع | الدور والملخص |
|---|---|---|
| `src/types/irm.ts` | معدّل | إضافة `'AMEND_RESERVATION'` إلى `SensitiveOperationType`، وتعريف أنواع `ReservationAmendmentRoomInput` و`ReservationAmendmentInput` و`ReservationAmendmentInventoryDeltaItem` و`ReservationAmendmentPreview`. |
| `src/services/irmEngine.ts` | معدّل | إضافة دالة المعاينة والتحقق النقية `previewCustomerReservationAmendmentPure` ودالة التنفيذ الذري المعاملاتي `amendCustomerReservationTransactional`. |
| `src/repositories/irmRepository.ts` | معدّل | إضافة `previewCustomerReservationAmendment(input)` و`amendCustomerReservation(input)` داخل قفل التخصيص الذري `allocationLock.runAtomically(...)` مع فرض صلاحية `MANAGE_RESERVATIONS`. |
| `src/components/AmendReservationModal.tsx` | جديد | نافذة تعديل الحجز الاحترافية ثنائية الخطوات (`EDIT` -> `CONFIRM`) المبنية على `UnifiedModal`، مع معاينة فورية للتعارض المخزني، جدول مقارنة القيم القديمة/الجديدة، بطاقة الأثر المخزني والمالي بالعملة الأصلية، بدون أي نوافذ متصفح منبثقة. |
| `src/components/ReservationsAndSupplierRequestsView.tsx` | معدّل | دمج زر **«تعديل الحجز»** (`data-testid="open-amend-reservation-btn"`) في شريط إجراءات تفاصيل الحجز وربطه بنافذة `AmendReservationModal` مع تعطيله تلقائياً على الحالات النهائية المغلقة (`CANCELLED` / `REJECTED` / `EXPIRED` / `COMPLETED`). |
| `src/services/irmEngine.test.ts` | معدّل | إضافة 4 حزم اختبارات شاملة (الاختبارات 45–48) تغطي جميع السيناريوهات الـ 15 المطلوبة في القسم 8 إضافةً لحظر تعديل الحالات المغلقة ورفض سعر الصرف المفقود واختبارات التراجع الكاملة. |

---

## 3. الوظائف المنشأة والوظائف المعاد استخدامها

### أ. الوظائف المنشأة حديثاً
1. `previewCustomerReservationAmendmentPure({ state, input, nowIso })` (`src/services/irmEngine.ts`):
   - تتحقق من قابلية الحجز للتعديل (الحالات المفتوحة فقط: `REQUEST` / `TENTATIVE` / `CONFIRMED`).
   - تتحقق من صحة التواريخ بصيغة ISO ومن منطق الفترة نصف المفتوحة `[checkIn, checkOut)` وتناسق الغرف والأسعار والضرائب والخصم والخدمات الإضافية.
   - تحسب الفروقات الليلية لكل نوع غرفة ولكل ليلة، وتتحقق من توفر المخزون التعاقدي عبر `validateContractInventoryForStay(..., excludeReservationId: res.id)` دون المساس بالحالة القائمة.
   - تعيد احتساب تكلفة الشراء التعاقدية الدقيقة ليلةً بليلة عند تغير التواريخ أو فئات/عدد الغرف، وتحسب الفروقات المالية بدقة السنت الصحيح مع الحفاظ على `paidAmount` والعملة الأصلية والمورد المختار.
   - تُنتج ملخصاً منظماً قبل الحفظ (`ReservationAmendmentPreview`) يوضح الحقول المعدّلة، والفروقات العددية والمالية والمخزنية، ونوع القيود المحاسبية المتوقعة (`ADJUSTMENT` / `CREDIT_NOTE` / `NONE`).
2. `amendCustomerReservationTransactional({ state, input, performedByUserId, performedBy, nowIso })` (`src/services/irmEngine.ts`):
   - تنفّذ التعديل داخل وحدة عمل معاملاتية ذرية محمية بـ `Idempotency` و`OCC` والتراجع الكامل عند الفشل.
3. `irmRepository.previewCustomerReservationAmendment(input)` و`irmRepository.amendCustomerReservation(input)` (`src/repositories/irmRepository.ts`):
   - بوابة المستودع الوحيدة للواجهة (تطبيقاً لقاعدة Repository Pattern) مع فرض قفل التزامن `AtomicInventoryAllocationLock` والتحقق من صلاحية RBAC (`MANAGE_RESERVATIONS`).
4. `<AmendReservationModal />` (`src/components/AmendReservationModal.tsx`):
   - واجهة إدخال ومراجعة وتأكيد نهائي متجاوبة (Desktop / Tablet / Mobile) تحمل القيم الحالية تلقائياً وتُولّد `idempotencyKey` ثابتاً لكل محاولة تأكيد لمنع النقر المزدوج.

### ب. الوظائف والآليات المعاد استخدامها (دون تكرار)
- `executeTransactionalUnitOfWork` (وحدة العمل الذرية، التراجع الكامل، منع تكرار التنفيذ `Idempotency` عبر بصمة الحمولة).
- `AtomicInventoryAllocationLock` (منع التعديل المتزامن المتضارب على نفس المخزون).
- `verifyOptimisticConcurrencyVersion` (التحقق من رقم الإصدار `version` لمنع الكتابة فوق تعديل أحدث `OCC`).
- `validateContractInventoryForStay` مع معامل `excludeReservationId` (فحص توفر المخزون الليلي دون خصم تخصيص الحجز نفسه مرتين).
- `calculateContractStayNightlyRates` (إعادة تسعير تكلفة العقد ليلةً بليلة مع احترام سياسة الضريبة `taxIncluded` و`taxPercent`).
- `calculatePaymentStatus` و`resolveDocumentedExchangeRatePure` (تحديث حالة الدفع دون المساس بالمدفوعات التاريخية، وتوثيق سعر الصرف دون أي قيمة افتراضية صلبة مثل `0.3774`).
- `captureReservationHistoricalSnapshot` (الحفاظ على اللقطة التاريخية الأصلية للحجز).
- `buildFinancialReconciliationReportPure` (التحقق من توازن جميع فحوص المطابقة المالية الثمانية `8/8` بعد التعديل).
- `UnifiedModal` و`formatDate` (`DD/MM/YYYY`) و`formatMoney`.

---

## 4. آلية ضمان ذرية تعديل المخزون وتخصيص المورد

1. **الفحص قبل أي تعديل (Validate-Before-Mutate):** لا يُحرَّر التخصيص القديم قبل التأكد الكامل من توفر المخزون الجديد للفترة الجديدة `[newCheckIn, newCheckOut)` وفئات الغرف الجديدة عبر `validateContractInventoryForStay(..., excludeReservationId: res.id)`. إذا ظهر أي عجز أو تعارض (Overbooking) في أي ليلة أو فئة غرفة، يُرفض التعديل فوراً ويبقى الحجز والمخزون كما هما بنسبة 100%.
2. **التنفيذ الذري داخل المعاملة (Atomic Release & Reallocation):** عند تغير التواريخ أو الغرف على حجز من مخزون عقد (`CONTRACT`)، يتم داخل `executeTransactionalUnitOfWork`:
   - تسجيل حركات تحرير للتخصيص السابق في `inventoryLedger` (`RELEASE_CANCEL`).
   - تسجيل حركات تخصيص للفترة والغرف الجديدة (`CONFIRM_SALE` للحجز المؤكد أو `RESERVE_TENTATIVE` للمبدئي).
   - تحديث سجل الحجز وزيادة `version` في نفس الالتزام الذري.
3. **التراجع الكامل عند الفشل (100% Rollback):** في حال حدوث أي خطأ أثناء تحديث السجل أو كتابة سجل التدقيق (`RECORD_UPDATE_FAILURE` أو `AUDIT_LOG_FAILURE`)، تُعيد `executeTransactionalUnitOfWork` الحالة الكاملة (الحجوزات، سجل حركات المخزون، الحسابات المالية، وسجل التدقيق) إلى صورتها الدقيقة قبل بدء التعديل، ولا يضيع التخصيص القديم ولا يتأثر أي حجز آخر على نفس الفندق أو العقد.
4. **حماية التزامن والنقر المزدوج:**
   - **قفل التزامن:** `this.allocationLock.runAtomically(...)` يمنع التداخل المتزامن.
   - **Idempotency:** تكرار إرسال نفس التعديل بنفس `idempotencyKey` يُعيد النتيجة المسجّلة دون مضاعفة حركات المخزون أو القيود المالية.
   - **OCC:** تمرير `expectedVersion` قديم يُرفض فوراً بخطأ تعارض إصدار.
5. **الحفاظ على المورد ومصدر التوريد:** لا يُفقد `supplyType` ولا `contractId` ولا `supplierId` ولا `selectedSupplierRequestId` عند التعديل.

---

## 5. آلية معالجة الأثر المالي والمحاسبي

- **حفظ السجلات التاريخية دون مساس:** لا يتم تعديل أو حذف أي سجل في `payments` أو `issuedReceipts`، وتبقى قيمة `res.paidAmount` كما هي تماماً دون أي تحوير، بينما يُعاد احتساب `remainingBalance = newTotalSell - paidAmount` وتُحدَّث `paymentStatus` تلقائياً (`PAID` / `PARTIAL` / `UNPAID` / `OVERPAID`).
- **القيود المحاسبية الموثّقة للفروقات فقط:**
  - عند زيادة إجمالي البيع (`sellDelta > 0`): يُقيّد `ADJUSTMENT` مدين على حساب العميل (`CustomerAccountTransaction`) بالعملة الأصلية للحجز.
  - عند نقصان إجمالي البيع (`sellDelta < 0`): يُقيّد إشعار دائن `CREDIT_NOTE` على حساب العميل بالعملة الأصلية للحجز.
  - عند تغيّر تكلفة التوريد (`supplyCostDelta !== 0` مع وجود مورد و`supplyCostConfirmed`): يُقيّد `ADJUSTMENT` أو `CREDIT_NOTE` مقابل حساب المورد (`SupplierAccountTransaction`) مع سجل `CostAmendmentRecord` في سجل تعديلات التكلفة، ويُوثّق الأثر في `FinancialCorrectionRecord`.
- **عزل العملات (`SAR` / `MAD`) وسعر الصرف الموثّق:**
  - تبقى جميع القيود والفروقات بالعملة الأصلية للحجز (`reservation.currency`) دون خلط `SAR` مع `MAD`.
  - عند وجود اختلاف بين عملة البيع وعملة التوريد في حجز عقدي، يُستخدم `resolveDocumentedExchangeRatePure` لفرض وجود سعر صرف موثّق ومنع أي قيمة افتراضية غير موثّقة مثل `0.3774`.
- **توازن المطابقة المالية:** ثبت اختبارياً بقاء تقرير المطابقة المالية الشامل (`buildFinancialReconciliationReportPure`) متوازناً بنسبة `8/8 PASS` (`totalDiscrepancies: 0`) بعد التعديلات بالزيادة والنقصان.

---

## 6. الحوكمة الأمنية وسجل التدقيق (RBAC & Audit Trail)

- **فرض الصلاحيات (RBAC):** دالة `irmRepository.amendCustomerReservation` محمية بـ `this.checkPermission(['MANAGE_RESERVATIONS'])`:
  - **مسموح:** مدير النظام (`USR-01`) وموظف الحجوزات (`USR-02`).
  - **مرفوض:** المحاسب (`USR-03`) — يُرفض الطلب قبل أي تعديل في الحالة أو المخزون أو القيود.
- **سجل التدقيق (`auditLogs`):** كل تعديل ناجح يُسجل عملية `UPDATE` على الكيان `CustomerReservation` تتضمن `userId` و`performedBy` و`timestamp` و`previousValue` و`newValue` و`reason` مع رقم الإصدار والفروقات، مع التحقق التلقائي من عدم تسريب أي `PIN` أو `pinHash` أو `pinSalt` أو أسرار أمنية.

---

## 7. نتائج الاختبارات والتحقق بالأرقام الفعلية

### أ. اختبارات الوحدة والتكامل والتراجع (`node:test` عبر `tsx`)
- **الأمر المنفّذ:** `npx --yes tsx --test src/services/irmEngine.test.ts`
- **النتيجة الفعلية:** **48/48 اختبار ناجح (`pass: 48`, `fail: 0`, `skipped: 0`)** خلال `1816.59ms`.
- **تغطية سيناريوهات Command 24 (الاختبارات 45–48):**
  1. تعديل تاريخ الدخول والخروج `[checkIn, checkOut)` وتحديث الليالي والسعر وتكلفة التوريد (`PASS`).
  2. تمديد الإقامة مع توفر المخزون (`PASS`).
  3. تقليص الإقامة وتحرير الليالي الفائضة (`PASS`).
  4. زيادة وتقليص عدد الغرف وتغيير فئة الغرفة (`PASS`).
  5. منع التعديل عند عدم توفر المخزون (Overbooking) وبقاء الحجز القديم والمخزون سليمين (`PASS`).
  6. التراجع الكامل (100% Rollback) عند فشل معاملة التعديل (`RECORD_UPDATE_FAILURE`) (`PASS`).
  7. حماية النقر المزدوج عبر `Idempotency` دون مضاعفة الحركات أو القيود (`PASS`).
  8. رفض التعديل المتضارب عبر `OCC` (`expectedVersion` قديم) (`PASS`).
  9. زيادة السعر وتوليد قيد `ADJUSTMENT` بالعملة الأصلية (`PASS`).
  10. تخفيض السعر وتوليد إشعار دائن `CREDIT_NOTE` وحماية المدفوعات التاريخية `payments` و`paidAmount` مع توازن المطابقة المالية `8/8` (`PASS`).
  11. التحقق من الحفاظ على المورد المختار (`selectedSupplierRequestId` و`supplierId`) في حجوزات `ON_REQUEST` وعزل `SAR`/`MAD` ورفض سعر الصرف المفقود (`PASS`).
  12. فرض RBAC (رفض `USR-03` المحاسب، والسماح لـ `USR-02` موظف الحجوزات)، وتوثيق سجل التدقيق دون أي `PIN`/`hash`/`salt` (`PASS`).
  13. حظر تعديل الحجوزات في الحالات النهائية (`CANCELLED` / `REJECTED` / `EXPIRED` / `COMPLETED`) (`PASS`).
  14. عزل الحجوزات الأخرى على نفس العقد والفندق (`PASS`) واجتياز جميع الاختبارات التراجعية السابقة (1–44) دون أي انحدار (`PASS`).

### ب. الفحص الساكن وبناء الإنتاج
- **التحقق من الأنواع (`tsc --noEmit` عبر `lint_applet`):** **ناجح — 0 أخطاء.**
- **بناء الإنتاج (`npm run build` عبر `compile_applet`):** **ناجح — 0 أخطاء.**

### ج. التحقق الفعلي في المتصفح الحقيقي (Chromium / Playwright على `http://localhost:3000`)
- **فتح التطبيق وتسجيل الدخول المحلي بـ PIN (`1234`):** نجح.
- **تحميل القيم الحالية لحجز `IRM-2026-101` (`2026-11-07` إلى `2026-11-11`):** نجح.
- **اختبار رفض البيع الزائد (99 غرفة):** ظهر تنبيه الخطأ الفوري (`errorBannerVisible: true`) وتعطّل زر المراجعة (`reviewDisabledOnOverbook: true`).
- **تعديل صالح (تمديد إلى `2026-11-12` + تعديل اسم النزيل + خصم `300 SAR` + ملاحظة + سبب موثّق):**
  - عرض ملخص ما قبل الحفظ (`amend-preview-summary`) متضمناً جدول المقارنة (`+1 ليلة`، `بدون تغيير` للغرف/النزلاء، `+2,250.00 SAR`، حفظ `6,500.00 SAR` مدفوعة)، وبطاقة الأثر المخزني، وبطاقة الأثر المالي (`SAR` و`ADJUSTMENT`).
- **التجاوب وتخطيط الشاشات:**
  - **Desktop (`1440×900`):** `desktopOverflow: false` — تم فحص اللقطة بصرياً.
  - **Mobile (`390×844`):** `innerWidth: 390`, `scrollWidth: 390`, `mobileHorizontalOverflow: false` — تم فحص اللقطة بصرياً.
  - **إصلاح صقل بصري ناتج عن الفحص البصري:** تم رصد تلوين `0 غرفة / 0 نزيل` بلون تنبيهي عنابي في جدول المقارنة، وتم تعديله ليعرض `بدون تغيير` بلون رمادي محايد وأُعيد التحقق بالبناء والاختبارات ولقطات الشاشة النهائية.
- **حفظ التعديل وثبات البيانات بعد إعادة تحميل الصفحة (`page.reload()`):**
  - `guestUpdatedInUI: true`, `nightsUpdatedInUI: true`, `persistedAfterReload: true`.
- **التحقق من عزل العملة على حجز بالدرهم المغربي (`IRM-2026-103`):**
  - `madCurrencyShown: true`, `madHasHardcodedSAR: false`.
- **أخطاء التطبيق في الكونسول و`pageerror`:** **`0` أخطاء تطبيق** (`appErrors: []`؛ مع استبعاد 3 رسائل متوقعة من Vite HMR WebSocket لأن HMR معطّل في بيئة المعاينة).
- **نوافذ المتصفح المنبثقة (`window.alert` / `confirm` / `prompt`):** **0 استخدام.**

---

## 8. ما تم التحقق منه فعلياً مقابل ما لم يُختبر

- **تم التحقق منه فعلياً بأدلة مباشرة:**
  - منطق المحرك النقي والذري والمعاملاتي وجميع سيناريوهات المخزون والمالية وRBAC والتدقيق والتراجع (48/48 عبر `tsx --test`).
  - بناء الإنتاج (`npm run build`) وفحص TypeScript الصارم (`tsc --noEmit`).
  - التدفق الكامل في متصفح Chromium حقيقي على `http://localhost:3000` (Desktop وMobile) مع التحقق من الثبات بعد إعادة التحميل على محرك تخزين الويب المحلي (`IndexedDB`).
- **لم يُختبر في هذه البيئة (بصراحة تامة وفق `SOUL.md`):**
  - التشغيل الفعلي على جهاز **Android** حقيقي أو محاكي مع إضافة `@capacitor-community/sqlite` الأصلية (`PRAGMA journal_mode=WAL` و`VACUUM INTO`).
  - الرفع والاستعادة الفعليان مع حساب **Google Drive** حي على جهاز Android.

---

## 9. القيود المتبقية المعروفة

1. **الحالات المغلقة النهائية:** يُمنع تعديل الحجوزات في حالات `CANCELLED` أو `REJECTED` أو `EXPIRED` أو `COMPLETED` حفاظاً على سلامة الإقفال المالي والمخزني؛ وعند الحاجة لتجديد التعامل يُنشأ حجز جديد.
2. **ثبات عملة الحجز:** لا يُسمح بتغيير عملة حجز قائم (`SAR <-> MAD`) أثناء التعديل لضمان عدم كسر عزل العملات في الدفاتر والمدفوعات التاريخية المرتبطة به.
3. **حجوزات التوريد تحت الطلب (`ON_REQUEST`):** يحتفظ التعديل بالمورد المختار (`supplierId` / `selectedSupplierRequestId`) ويُقيّد الفروقات المالية بدقة، إلا أن إعادة تأكيد التوافر الفعلي للتواريخ الجديدة مع المورد الخارجي تبقى خطوة تشغيلية يوثقها الموظف عبر رقم تأكيد المورد (`HCN`) أو طلبات الموردين.

---

## 10. الإجابة الصريحة على سؤال العزل المعماري

> **هل أضافت التعديلات أي اتصال بخادم خارجي أو خدمة سحابية للعمليات الأساسية؟**

**لا.** جميع عمليات معاينة وتعديل الحجوزات، وفحص وتخصيص وتحرير المخزون، والقيود المحاسبية، وسجل التدقيق، وفحص الصلاحيات تعمل **محلياً بالكامل بنسبة 100% (Offline-First)** دون أي اتصال بخادم خارجي أو خدمة سحابية أو قاعدة بيانات عن بُعد أو واجهة ذكاء اصطناعي.
