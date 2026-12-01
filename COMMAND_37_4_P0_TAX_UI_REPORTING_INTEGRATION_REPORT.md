# COMMAND 37.4 — P0 Tax UI, Reservation Integration & Reporting
## التقرير الختامي لتنفيذ واجهات الضرائب وتكامل الحجوزات والفواتير والحوكمة والتقارير في IRM Pro

---

## 1. الملخص التنفيذي والإجابة الصريحة على السؤال المعماري الإلزامي

### سؤال المراجعة المعمارية الإلزامي (`SOUL.md` & `AGENTS.md`)
> **هل هذا الكود يتصل بأي خادم؟**

**الإجابة القاطعة:** **لا (0% اتصال بأي خادم خارجي لبيانات التطبيق أو الضرائب أو الحجوزات أو الحسابات).**
- يعمل النظام بالكامل بنمط **Offline-First نقي 100%** على جهاز المستخدم عبر قاعدة البيانات المحلية `@capacitor-community/sqlite` وطبقة المستودع المحلي `irmRepository.ts` والمحركات الحتمية النقية (`taxAndFeeEngine.ts`، `taxGovernanceEngine.ts`، `irmEngine.ts`).
- لا يوجد أي اتصال بـ Firebase أو Firestore أو Supabase أو Cloud SQL أو WebSockets أو أي خادم سحابي أو واجهات ذكاء اصطناعي خارجية (`GEMINI_API_KEY`).
- الاستثناء الوحيد المسموح دستورياً في المشروع هو النسخ الاحتياطي المشفر المباشر إلى حساب المستخدم الشخصي على **Google Drive (`appDataFolder`)** بمبادرة المستخدم، دون أي استضافة لبيانات العملاء لدى المطور.
- تم الاستغناء كلياً (100%) عن جميع نوافذ المتصفح المنبثقة (`window.alert` / `window.confirm` / `window.prompt`) واستبدالها بنوافذ حوارية داخلية ضمن التطبيق (`UnifiedModal`).

---

## 2. الوحدات المنفذة في COMMAND 37.4 (`P0-15` إلى `P0-19`)

| الرمز | الوحدة الوظيفية | المكونات والملفات المرتبطة | الحالة الدليلية |
| :--- | :--- | :--- | :--- |
| **P0-15** | **Tax & Fee Rules Management UI** — إدارة قواعد الضرائب والرسوم (إنشاء، تعديل، تعطيل/تفعيل بنافذة تأكيد داخلية، ترتيب أولوية، تصفية حسب العملة والنطاق والتصنيف، ومنع تكرار الرمز) | `src/components/TaxRulesManagementPanel.tsx`<br>`src/components/TaxCenterView.tsx`<br>`src/repositories/irmRepository.ts` (`saveTaxAndFeeRule`, `toggleTaxAndFeeRuleActive`) | **VERIFIED** (Automated Tests + Playwright Chromium Desktop/Mobile) |
| **P0-16** | **Reservation, Quotation & Amendment Tax Integration** — دمج اختيار قواعد الضرائب والرسوم النشطة، خيار شامل/غير شامل للضريبة مع الاستخراج العكسي (`Reverse Tax Extraction`)، تصنيف الرسوم الإضافية (`BROKER_REVENUE` مقابل `Pass-Through`)، وعرض التفصيل الضريبي الحي في معالج الحجز وتعديل الحجز وعروض الأسعار وتفاصيل الحجز | `src/components/CreateReservationWizardModal.tsx`<br>`src/components/AmendReservationModal.tsx`<br>`src/components/SalesQuotationsPanel.tsx`<br>`src/components/ReservationsAndSupplierRequestsView.tsx` | **VERIFIED** (Automated Tests + Playwright Chromium) |
| **P0-17** | **Invoices, Credit/Debit Notes & Printable Documents (AR/EN/FR)** — عرض التفصيل الضريبي الكامل لفاتورة العميل (`CustomerInvoice`) وفاتورة المورد (`SupplierInvoice`)، نافذة الإشعارات الدائنة/المدينة مع توزيع نسبي أو صريح (`PROPORTIONAL` / `EXPLICIT`) مع حفظ اللقطة الضريبية الأصلية، ودعم جدول تفصيل الضرائب والرسوم في معاينة الطباعة الرسمية بثلاث لغات (`AR` RTL / `EN` LTR / `FR` LTR) | `src/components/InvoicesAndAgingPanel.tsx`<br>`src/components/PrintableDocumentModal.tsx` | **VERIFIED** (Automated Tests + Playwright Chromium) |
| **P0-18** | **Tax Liability Ledger, Remittances, Commercial Adjustments, Offsets, Withholding & Tax Periods UI** — دفتر الالتزامات الضريبية، تسجيل وعكس التوريدات الضريبية، إنشاء واعتماد وعكس التسويات الضريبية (`TaxAdjustmentRecord`)، مقاصات العميل/المورد غير النقدية مع الرقابة الثنائية، سجل الاستقطاع الضريبي (معطل/فارغ افتراضياً إلا عند التفعيل الصريح)، وإدارة الفترات الضريبية (فتح/إقفال/إعادة فتح مبررة) | `src/components/TaxLedgerAndRemittancesPanel.tsx`<br>`src/components/TaxAdjustmentsAndOffsetsPanel.tsx`<br>`src/components/TaxPeriodsAndWithholdingPanel.tsx`<br>`src/components/TaxCenterView.tsx` | **VERIFIED** (Automated Tests + Playwright Chromium) |
| **P0-19** | **Tax Analytics & Reconciliation Reports (10 Reports — SAR & MAD Isolated)** — التقارير الضريبية العشرة: ملخص الضرائب حسب العملة، ضريبة المخرجات، ضريبة المدخلات القابلة للاسترداد، ضريبة المدخلات غير القابلة للاسترداد، الضرائب والرسوم العابرة، الالتزامات المفتوحة، التوريدات المسددة، أثر الإشعارات الدائنة/المدينة، ملخص الفترات، والمطابقة الشاملة بين الحجوزات والفواتير والتسويات ودفتر الالتزامات والتوريدات مع Drilldown وتصدير Excel/CSV وطباعة PDF | `src/components/TaxAnalyticsReportsPanel.tsx`<br>`src/components/OperationsReportsAndSettingsView.tsx` (Tab 8)<br>`src/services/taxAndFeeEngine.ts` (`buildTaxAnalyticsReportPure`) | **VERIFIED** (Automated Tests + Playwright Chromium) |

---

## 3. مصفوفة الصلاحيات والرقابة الثنائية (RBAC & Dual Control)

تم ربط جميع الواجهات والعمليات في `irmRepository.ts` و`taxGovernanceEngine.ts` بمصفوفة الصلاحيات الفعلية:

| الدور | المستخدم التجريبي | عرض مركز الضرائب والتقارير | إنشاء/تعديل قواعد الضرائب وتسجيل مسودات التسوية | اعتماد التسويات الضريبية، التوريد النقدي، المقاصة، وإقفال/إعادة فتح الفترات |
| :--- | :--- | :--- | :--- | :--- |
| **مدير النظام (`ROLE-ADMIN`)** | `USR-01` (يوسف بن فرحات) | مسموح (`canViewTaxReports = true`) | مسموح (`canManageTaxRules = true`) | مسموح (`canApproveTaxSettlements = true`، مع استثناء المالك الوحيد الموثق في سجل التدقيق) |
| **موظف الحجوزات (`ROLE-BOOKING`)** | `USR-02` (سارة المنصوري) | **ممنوع** (`tax-center-rbac-denied` + Audit Log) | **ممنوع** (يرفض في الواجهة وفي `irmRepository` مع تسجيل `SECURITY_PERMISSION_DENIED`) | **ممنوع** |
| **المحاسب المالي (`ROLE-ACCOUNTANT`)** | `USR-03` (خالد العتيبي) | مسموح (`canViewTaxReports = true`) | مسموح (`canManageTaxRules = true`, `canCreateTaxAdjustments = true`) | **ممنوع من الاعتماد النهائي وإقفال الفترات** (`canApproveTaxSettlements = false`, `canManageTaxPeriods = false`)؛ يخضع لقاعدة فصل المنشئ عن المعتمد (`Dual Control`) |

---

## 4. إصلاح الخلل الحسابي المكتشف أثناء التحقق (`Root-Cause Fix`)

أثناء كتابة وتشغيل اختبارات المطابقة الضريبية الشاملة (`P0-19`)، تم اكتشاف خلل حقيقي في دالة `buildTaxAnalyticsReportPure` داخل `src/services/taxAndFeeEngine.ts`:
- **السبب الجذري (Root Cause):** عند إصدار إشعار دائن أو مدين على فاتورة عبر `applyInvoiceCreditNoteOrAdjustmentTransactional`، يتم تحديث حقول الفاتورة (`inv.outputTaxAmount`, `inv.inputTaxAmount`, `inv.passThroughTaxesAndFeesAmount`) لتعكس القيم الصافية بعد التعديل، مع حفظ اللقطة الضريبية الأصلية داخل `inv.adjustments[].originalTaxSnapshot` وإنشاء سجل في `state.taxAdjustments`. كانت دالة `buildTaxAnalyticsReportPure` تقرأ `inv.outputTaxAmount` (المعدلة) على أنها "الضريبة الأصلية" ثم تضيف إليها `taxAdjustments` مرة أخرى، مما كان يؤدي إلى احتساب أثر الإشعار الدائن مرتين في التقرير.
- **الإصلاح المنفذ:** تعديل `buildTaxAnalyticsReportPure` (الأسطر 4006–4048 في `src/services/taxAndFeeEngine.ts`) لاستعادة القيم الأصلية قبل التعديل من أقدم لقطة `originalTaxSnapshot` محفوظة في `inv.adjustments` لكل من فواتير العملاء وفواتير الموردين، بحيث تتطابق معادلة:
  $$\text{Gross Original Tax} + \text{Tax Adjustments Delta} = \text{Net Post-Adjustment Tax}$$
  بفارق `0.00` في كل من `SAR` و`MAD`.

---

## 5. قائمة الملفات المضافة والمعدلة

### ملفات جديدة تم إنشاؤها:
1. `src/components/TaxCenterView.tsx` — الحاوية الرئيسية لمركز الضرائب والرسوم والحوكمة المالية مع شريط الملخص الحي المعزول لـ `SAR` و`MAD` وفحص صلاحيات RBAC.
2. `src/components/TaxRulesManagementPanel.tsx` — واجهة إدارة قواعد الضرائب والرسوم (`P0-15`).
3. `src/components/TaxLedgerAndRemittancesPanel.tsx` — واجهة دفتر الالتزامات الضريبية والتوريدات النقدية وعكسها (`P0-18`).
4. `src/components/TaxAdjustmentsAndOffsetsPanel.tsx` — واجهة التسويات الضريبية (`Credit/Debit Notes`) والمقاصات غير النقدية بين العميل والمورد (`P0-18`).
5. `src/components/TaxPeriodsAndWithholdingPanel.tsx` — واجهة إدارة الفترات الضريبية وإعدادات وسجل الاستقطاع الضريبي المعطل افتراضياً (`P0-18`).
6. `src/components/TaxAnalyticsReportsPanel.tsx` — واجهة التقارير الضريبية العشرة والمطابقة الشاملة مع نافذة Drilldown والتصدير والطباعة (`P0-19`).
7. `src/services/taxUiAndReportingIntegration.test.ts` — حزمة اختبارات التكامل الآلية الشاملة لـ COMMAND 37.4.

### ملفات قائمة تم تحديثها جراحياً:
1. `src/types/irm.ts` — إضافة `'TAX_CENTER'` إلى `NavigationModuleId` وإضافة `PrintableTaxBreakdownLine` و`taxBreakdownLines` إلى `PrintableDocumentPayload`.
2. `src/repositories/irmRepository.ts` — إضافة دوال `saveTaxAndFeeRule` و`toggleTaxAndFeeRuleActive` مع حماية RBAC، التحقق من عدم تكرار الكود، منع القيم السالبة، وتسجيل `AuditLog`.
3. `src/services/taxAndFeeEngine.ts` — إصلاح استعادة اللقطة الأصلية قبل الإشعارات الدائنة/المدينة في `buildTaxAnalyticsReportPure`.
4. `src/components/CreateReservationWizardModal.tsx` — ربط اختيار قواعد الضرائب النشطة والاستخراج العكسي وتفصيل البنود الضريبية في الخطوة 3 (`P0-16`).
5. `src/components/AmendReservationModal.tsx` — ربط سياسة الضرائب وتصنيف الرسوم الإضافية ومعاينة الفروقات الضريبية قبل اعتماد التعديل (`P0-16`).
6. `src/components/SalesQuotationsPanel.tsx` — ربط محرك الضرائب في عروض الأسعار واستبدال `window.prompt` بنافذة إلغاء داخلية (`UnifiedModal`) (`P0-16`).
7. `src/components/ReservationsAndSupplierRequestsView.tsx` — عرض تفصيل مكونات سعر الحجز واللقطة الضريبية المحفوظة في نافذة تفاصيل الحجز (`P0-16`).
8. `src/components/InvoicesAndAgingPanel.tsx` — عرض التفصيل الضريبي والمالي لفواتير العملاء والموردين، دعم توزيع الإشعارات الدائنة/المدينة، وتمرير جدول تفصيل الضرائب لمعاينة الطباعة (`P0-17`).
9. `src/components/PrintableDocumentModal.tsx` — دعم عرض جدول تفصيل الضرائب والرسوم بثلاث لغات (`AR` RTL / `EN` LTR / `FR` LTR) (`P0-17`).
10. `src/components/OperationsReportsAndSettingsView.tsx` — إضافة التبويب الثامن للتقارير الضريبية والمطابقة في مركز التقارير (`P0-19`).
11. `src/App.tsx` — إضافة عنصر التنقل `"مركز الضرائب والحوكمة"` (`TAX_CENTER`) وربطه بـ `TaxCenterView`.

---

## 6. نتائج الاختبارات الآلية وفحوصات البناء والانحدار (`Automated & Regression Tests`)

تم تشغيل جميع حزم الاختبارات الآلية في المشروع (بما فيها اختبارات المراحل السابقة واختبارات COMMAND 37.4 الجديدة):

```text
✔ COMMAND 37.4 — P0-15: Tax & Fee Rules Management (CRUD, Toggle, Duplicate Guard, RBAC & Snapshot Immutability)
✔ COMMAND 37.4 — P0-16 & P0-17: Reverse Tax Extraction, Compound Rules, Quotation -> Reservation -> Invoices -> Credit Note
✔ COMMAND 37.4 — P0-18, P0-19, RBAC & Backup Roundtrip: Remittance, Offset, Period Lock, Withholding Disabled Default, SAR/MAD Isolation & .irmbak Restore

ℹ tests 156
ℹ suites 0
ℹ pass 156
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
```

- **`compile_applet` (Vite Production Build):** `Build succeeded - the applet is compiled` (`0 errors`).
- **`lint_applet` (`tsc --noEmit`):** `0 errors`.
- **فحص خلو الكود من نوافذ المتصفح (`grep -rnE "window\.(alert|confirm|prompt)\b" src/`):** `0 usages`.
- **فحص العزل المحلي (`Offline-First Audit`):** `0 external server/cloud database connections`.

---

## 7. نتائج التحقق البصري والتفاعلي في المتصفح الحقيقي (`Playwright Chromium E2E`)

تم فتح التطبيق في متصفح Chromium حقيقي (`http://localhost:3000/?autostart=1`) على مقاس سطح المكتب (`1440×900`) ومقاس الجوال (`390×844`) والتحقق من المسارات التالية:
1. **مركز الضرائب والحوكمة (`P0-15` & `P0-18` & `P0-19`):**
   - إنشاء قاعدة ضريبية جديدة، التحقق من رفض تكرار الكود، بقاء القاعدة بعد إعادة التحميل، وفتح نافذة تأكيد التعطيل/التفعيل الداخلية (`UnifiedModal`).
   - استعراض دفتر الالتزامات والتوريدات، التسويات والمقاصات، والفترات الضريبية مع إشعار تعطيل الاستقطاع الضريبي افتراضياً.
   - استعراض بطاقتي التقارير الضريبية المنفصلتين `tax-report-card-SAR` و`tax-report-card-MAD` ونافذة التفاصيل (`Drilldown Modal`).
2. **الفواتير والإشعارات الدائنة ومعاينة الطباعة ثلاثية اللغات (`P0-17`):**
   - فتح تفاصيل فاتورة العميل `INV-2026-101` والتحقق من بطاقة التفصيل الضريبي `customer-invoice-tax-decomposition`.
   - فتح نافذة الإشعار الدائن/المدين (`btn-open-credit-note-modal`) والتأكد من عملها كنافذة داخلية مع خيارات التوزيع النسبي/الصريح.
   - فتح معاينة الطباعة الرسمية للفاتورة والتبديل بين `English (LTR)` (`dir="ltr"`), `Français (LTR)` (`dir="ltr"`), و`العربية (RTL)` (`dir="rtl"`) مع ظهور جدول `printable-tax-breakdown-section`.
3. **معالج الحجز وعروض الأسعار (`P0-16`):**
   - فتح نافذة إلغاء عرض السعر الداخلية (`input-cancel-quotation-reason`) والتأكد من اختفاء `window.prompt`.
   - الانتقال في معالج الحجز عبر الخطوات 1 → 2 → 3، إدخال نسبة الضريبة `15%` والتبديل بين **سعر البيع شامل الضريبة (استخراج عكسي)** (`صافي الخدمة: 1,413.91 SAR`، `الضرائب: 212.09 SAR`، `الإجمالي: 1,626.00 SAR`) وبين **إضافة ضريبة بيع منفصلة** (`صافي الخدمة: 1,626.00 SAR`، `الضرائب: 243.90 SAR`).
4. **التجاوب وعدم وجود فيض أفقي (`Viewport Overflow Check`):**
   - سطح المكتب (`1440×900`): `scrollWidth = 1440 <= innerWidth = 1440` (`0px overflow`).
   - الجوال (`390×844`): `scrollWidth = 390 <= innerWidth = 390` (`0px overflow`).
   - سجل أخطاء المتصفح (`Console Errors`): `0 runtime/application errors` (فقط رسائل WebSocket الخاصة بـ Vite HMR المعطلة بيئياً).
