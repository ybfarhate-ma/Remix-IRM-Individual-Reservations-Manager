# IRM Pro — COMMAND 27 P1-B Report
## Complete Contract Lifecycle, Seasonal Rates & Inventory Rules

**التاريخ المرجعي للتنفيذ:** `26/11/2026` (`2026-11-26`)
**الحالة:** مكتمل ومُتحقق منه على بيئة الويب والاختبارات الآلية (مع التوقف عند حدود COMMAND 27 P1-B حسب التوجيه).

---

## 1. الإجابة المعمارية الإلزامية (Offline-First Check)

**هل هذا الكود يتصل بأي خادم؟**
**لا.** جميع التعديلات المنفذة في المحرك (`src/services/irmEngine.ts`)، والمستودع (`src/repositories/irmRepository.ts`)، والنماذج (`src/types/irm.ts`)، والواجهات (`src/components/ContractsAndInventoryView.tsx`، `src/components/HotelsSuppliersCustomersView.tsx`، `src/components/CreateReservationWizardModal.tsx`) تعمل محلياً بنسبة **100% (Offline-First)** دون أي اتصال بأي خادم خارجي أو قاعدة بيانات سحابية أو واجهة ذكاء اصطناعي. (يقتصر أي اتصال خارجي اختياري في التطبيق أصلاً على Google Sign-In / Google Drive `appDataFolder` فقط عند تفعيل النسخ الاحتياطي السحابي طوعاً من المستخدم).

---

## 2. ملخص الملفات المعدّلة

1. **`/src/types/irm.ts`**
   - توسيع نموذج `Contract` بحقول دورة الحياة والقيود: `enforceReleaseCutoff?`، `statusReason?`، `statusChangedAt?`، `statusChangedBy?`، `updatedAt?`.
   - توسيع `SensitiveOperationType` بـ `'SAVE_CONTRACT' | 'TRANSITION_CONTRACT_STATUS' | 'LINK_HOTEL_SUPPLIER'`.
   - إضافة الواجهات الصارمة: `ContractAllocationInput`، `ContractSeasonalRateInput`، `ContractDateRuleInput`، `ContractBlackoutDateInput`، `ContractSaveInput`، `ContractRoomQuotaSummary`، `ContractInventorySummaryReport`، `HotelSupplierContractComparisonRow`.
2. **`/src/services/irmEngine.ts`**
   - ترقية `getContractNightBuyRate` و`calculateContractStayNightlyRates` لدعم مطابقة خطة الوجبات (`mealPlan`) مع الأسعار الموسمية وتاريخ البداية/النهاية وعطلة نهاية الأسبوع، وتطبيق الضريبة بدقة (`taxIncluded` دون ازدواجية ضريبية).
   - ترقية `calculateNightlyInventoryCell` و`validateContractInventoryForStay` لفرض: حالة العقد (`ACTIVE` فقط؛ رفض صريح ومفصل لحالات `DRAFT` / `SUSPENDED` / `EXPIRED`)، `closedToArrival`، `minStayNights` (على مستوى الغرفة و`ContractDateRule`)، فترات إيقاف البيع (`blackoutDates` على مستوى الغرفة أو كامل الفندق)، و`releaseDaysBeforeArrival` عند تفعيل `enforceReleaseCutoff`.
   - إضافة: `validateContractSeasonalRatesOverlapPure`، `validateContractDateRulesAndBlackoutsPure`، `validateContractQuotaEditPure`، `saveContractTransactional` (مع توليد معرفات غير متصادمة)، `transitionContractStatusTransactional`، `linkHotelSuppliersTransactional`، `buildContractInventorySummaryPure`، `compareHotelSupplierContractsPure`.
3. **`/src/repositories/irmRepository.ts`**
   - إضافة العمليات الذرية المحمية بـ `allocationLock` وRBAC (`MANAGE_CONTRACTS` / `MANAGE_SETTINGS`) وOCC وIdempotency: `saveContractTransactional`، تحديث `saveContract` ليمر عبر المعاملة الذرية مع تمرير `expectedVersion`، `transitionContractStatus`، `linkHotelSuppliers`، ودوال القراءة `getContractInventorySummary` و`compareHotelSupplierContracts`.
4. **`/src/components/CreateReservationWizardModal.tsx`**
   - تحديث `refreshContractRoomBuyRates` وتمرير `mealPlan` عند تعديل التواريخ أو نوع الغرفة أو الوجبة لاسترجاع سعر الشراء الموسمي الفعلي مباشرة.
   - ربط `validateCurrentStep(1)` بفحص حالة العقد النشط وصلاحية التواريخ وقيد `closedToArrival`، وربط `validateCurrentStep(2)` بـ `validateContractInventoryForStay` لفرض `blackoutDates` و`minStayNights` والحصص المتاحة و`releaseDaysBeforeArrival`.
5. **`/src/components/ContractsAndInventoryView.tsx`**
   - إضافة فلاتر متعددة المعايير (الحالة: الكل/النشطة/المعلقة/المنتهية/المسودات، الفندق، المورد، العملة `SAR`/`MAD`).
   - ترقية تفاصيل العقد بملخص الحصص الليلي (`contract-quota-summary-card`) مع إثبات عدم خصم حجوزات `ON_REQUEST` من حصة العقد (`contract-onrequest-non-deduction-badge`)، وجدول الأسعار الموسمية، وقواعد التواريخ، وفترات إيقاف البيع.
   - إضافة أزرار وإجراءات دورة الحياة داخل نوافذ التطبيق (`UnifiedModal` — دون أي `alert`/`confirm`/`prompt`): إنشاء/تعديل العقد، التعديل مع التحذير المباشر لتداخل الأسعار الموسمية (`seasonal-overlap-warning`)، التعليق/التفعيل/الإنهاء والأرشفة مع سبب تدقيقي، ونافذة مقارنة عقود الموردين للفندق (`hotel-supplier-comparison-modal`).
6. **`/src/components/HotelsSuppliersCustomersView.tsx`**
   - ترقية تبويب العقود داخل ملف الفندق بإدارة ربط الموردين المتعددين (`toggle-hotel-supplier-*` المرتبط بـ `irmRepository.linkHotelSuppliers`) وعرض مقارنة العقود للقراءة فقط.
7. **`/src/services/irmEngine.test.ts`**
   - إضافة 4 حزم اختبارية تغطي 20 سيناريو لـ COMMAND 27 P1-B بالإضافة إلى الحفاظ على كافة اختبارات المراحل السابقة (61 اختباراً إجمالياً).

---

## 3. مصفوفة التحقق والأدلة الفعلية (Audit Verification Matrix)

| المعيار / المسار | التصنيف | الدليل الفعلي المنفذ |
|---|---|---|
| اختبارات الوحدة والتكامل (61 اختباراً: Command 1–26 + Command 27 P1-B السيناريوهات 1–20) | `VERIFIED` | تنفيذ `npx --yes tsx --test src/services/irmEngine.test.ts` بعد آخر تعديل: **61/61 ناجح (`pass: 61, fail: 0`)**. شمل: الإنشاء والتعديل، تداخل الأسعار الموسمية، `mealPlan`، `taxIncluded`/`taxPercent`، `blackoutDates`، `minStayNights`، `closedToArrival`، `releaseDaysBeforeArrival`، حماية خفض الحصص/تغيير العملة/تقليص المدة، ثبات التكلفة التاريخية، `DRAFT`/`SUSPENDED`/`ACTIVE`/`EXPIRED`، عدم خصم `ON_REQUEST`، الربط المتعدد ومقارنة الموردين، RBAC (`USR-03`)، OCC، Idempotency، Atomic Rollback (`RECORD_UPDATE_FAILURE`)، وتكامل `.irmbak`. |
| التحقق من البناء والتصريف والأنواع (Build & Typecheck) | `VERIFIED` | تنفيذ `compile_applet` (`npm run build`) و`lint_applet` (`tsc --noEmit`) بعد آخر تعديل: نجاح كامل دون أخطاء (`exit code 0`). |
| اختبار المتصفح التفاعلي Desktop (`1440×900`) via `playwright-cli` | `VERIFIED` | فتح التطبيق، فك القفل بـ PIN `1234`، التحقق من ملخص الحصص وشارة عدم خصم `ON_REQUEST` وجدول المواسم والشروط، إنشاء عقد `CNT-E2E-2026-99` مع تفعيل تحذير تداخل المواسم وحلّه وإضافة قاعدة `CTA/minStay` و`Blackout`، التعديل إلى `v2`، التعليق (`معلّق مؤقتاً`) وإعادة التفعيل (`v4`)، فتح نافذة مقارنة عقود الفندق، التحقق من تبويب العقود والربط المتعدد بملف الفندق، والتحقق داخل معالج الحجز من رفض `CTA` (الخطوة 1) ورفض `Blackout` (الخطوة 2) واحتساب السعر الموسمي `900.00 SAR/ليلة` (`1,800.00 SAR` إجمالي مع `taxIncluded: true`) في الخطوة 3. |
| التجاوب على الجوال (`390×844`) وصفر نوافذ متصفح منبثقة | `VERIFIED` | فحص `scrollWidth === clientWidth` (`390 === 390`) على صفحة العقود بالجوال، تنسيق جميع التواريخ بصيغة `DD/MM/YYYY`، صفر حوارات `alert`/`confirm`/`prompt`، وصفر أخطاء برمجية غير معالجة في المتصفح. |
| قاعدة البيانات الأصلية على جهاز Android (`@capacitor-community/sqlite`) | `NOT TESTED` | لم تُبنَ حزمة Android APK ولم تُختبر على محاكي أو جهاز Android فعلي في هذه البيئة السحابية (تم الاختبار على محرك المتصفح + اختبارات Node لـ `.irmbak`). |
