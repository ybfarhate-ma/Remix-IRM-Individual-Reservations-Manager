# COMMAND 41 — Remaining UI Coverage & Dashboard Refinement Report
**Date:** 28/11/2026  
**Project:** IRM Pro — Maroc (Offline-First Individual Reservations & Hotel Contracting ERP)  
**Phase:** COMMAND 41 — Remaining UI Coverage & Dashboard Refinement (Completing COMMAND 38, 39, 40)

---

## 1. الملفات التي تم تعديلها (Modified Files)

1. **`/src/App.tsx`**
   - تحسين لوحة القيادة (`DASHBOARD`) عبر تطوير الترويسة التنفيذية (`dashboard-banner`) وإضافة زر سريع لتخصيص مساحة العمل (`dashboard-banner-customize-btn`) مع الحفاظ الكامل على خدمة `PersonalizedWorkspaceService`.
   - إضافة شريط العمليات العاجلة التي تتطلب متابعة فورية (`dashboard-action-required-strip`) في المستوى الثاني (`Level 2: Daily Follow-up`) لإبراز الحجوزات المؤقتة (`TENTATIVE`)، طلبات الموردين المعلقة، الحجوزات ذات الذمم غير المحصلة، والتنبيهات غير المقروءة.
   - توحيد حدود البطاقات والجداول ومخططات المستوى الثالث (`Level 3: Historical Analytics`) باستخدام الحدود المؤسسية الدقيقة (`border-[#E2E0D8]` و`divide-[#E2E0D8]`).

2. **`/src/components/OperationsReportsAndSettingsView.tsx`**
   - **مركز التقارير والتحليلات (`REPORTS`):** استبدال صناديق الملخصات الخام بشريط بطاقات المؤشرات الموحد (`EnterpriseKpiCard` — `reports-kpi-strip`) مع فصل صارم بين `SAR` و`MAD`، ووضع تفاصيل تسويات الإلغاء وعدم الحضور والغرامات داخل قسم قابل للطي (`CollapsibleSection` — `reports-cancellation-collapsible`) مع إبقائها مفتوحة افتراضياً للحفاظ على سهولة الوصول وعدم إخفاء أي بيانات، وتوحيد حدود جدول التقرير والفلاتر بـ `#E2E0D8`.
   - **مركز المستندات والوثائق (`DOCUMENTS`):** إضافة شريط مؤشرات مؤسسي (`EnterpriseKpiCard` — `documents-kpi-strip`) يلخص المرفقات الموثقة بـ `SHA-256`، قوالب الطباعة المعتمدة (`7 قوالب`)، مرفقات العقود والحجوزات، ومرفقات الفواتير والسندات المالية، مع توحيد أزرار المعاينة السريعة والحدود بـ `#E2E0D8`.
   - **مركز الإشعارات والتنبيهات (`NOTIFICATIONS`):** إضافة شريط مؤشرات مؤسسي (`EnterpriseKpiCard` — `notifications-kpi-strip`) يبرز التنبيهات الحرجة (`CRITICAL`)، الإشعارات غير المقروءة، تذكيرات الدخول المجدولة (`Check-in`)، وحالة محرك المراقبة الخلفية الآلي (`ACTIVE / PAUSED`)، مع ربط النقر بالتصفية الفورية وتوحيد حدود البطاقات بـ `#E2E0D8`.
   - **الإعدادات والهوية المهنية (`SETTINGS`):** إضافة شريط مؤشرات ملخص (`EnterpriseKpiCard` — `settings-kpi-strip`) يعرض الهوية المهنية المعتمدة، عدد قوالب الطباعة المخصصة، حالة حماية الدخول ومفتاح الطوارئ (`PBKDF2`)، وحالة بيئة التشغيل (`Production vs Seed`)، مع الحفاظ الكامل على `State Preservation` بين التبويبات الأربعة.
   - **سجل التدقيق والمستخدمون والصلاحيات (`AUDIT_USERS`):** إضافة شريط مؤشرات مؤسسي (`EnterpriseKpiCard` — `audit-users-kpi-strip`) يعرض إجمالي سجلات التدقيق غير القابلة للتعديل، عدد المستخدمين والأدوار الوظيفية، الجلسة الأمنية النشطة حالياً، ومصفوفة التتبع الهندسية، مع توحيد حدود الجداول ومصفوفة الصلاحيات بـ `#E2E0D8`.

3. **`/src/components/TaxCenterView.tsx`**
   - إضافة شريط مؤشرات الحوكمة والالتزامات الضريبية (`EnterpriseKpiCard` — `tax-center-kpi-strip`) الذي يفصل صارماً بين المركز الضريبي بالريال السعودي (`SAR`) والدرهم المغربي (`MAD`)، ويوضح ضرائب المخرجات (`Output Tax`) مقابل الضرائب والرسوم العابرة (`Pass-Through`)، وبنود الالتزامات المفتوحة للتوريد، والتسويات/الفترات الضريبية التي تتطلب مراجعة أو اعتماداً ثنائياً.
   - الحفاظ الكامل على أشرطة الملخص الحية (`tax-summary-strip-SAR` و`tax-summary-strip-MAD`) وكافة التبويبات الخمسة وتوحيد الحدود بـ `#E2E0D8`.

4. **`/src/components/CommissionsCenterView.tsx`**
   - إضافة شريط مؤشرات الحوكمة والعمليات للعمولات (`EnterpriseKpiCard` — `commissions-action-kpi-strip`) لإبراز العمولات المؤهلة بانتظار المراجعة أو الاعتماد الثنائي، إجمالي المصروف المعتمد (`Accrual Expense`) مفصولاً حسب `SAR` و`MAD`، إجمالي المتبقي مستحق الصرف للشركاء، واستردادات العمولات المفتوحة (`Clawbacks`).
   - توحيد حدود محافظ العمولات (`commissions-kpi-portfolio-SAR` و`commissions-kpi-portfolio-MAD`) وجدول السجلات والفلاتر بـ `#E2E0D8`.

5. **`/src/components/PrintableDocumentModal.tsx`**
   - تحسين شريط التحكم العلوي لمعاينة الطباعة (`printable-modal-control-bar`) بهوية الكحلي الملكي `#0F1D3A` والذهبي `#C9A84C` وتنظيم أزرار تبديل اللغة (`العربية RTL` / `English LTR` / `Français LTR`) والتصدير إلى `Excel` والطباعة `PDF`، مع توحيد حدود الجداول والتفصيل الضريبي بـ `#E2E0D8`.

6. **`/src/services/designSystemFoundation.test.ts`**
   - إضافة اختبار الوحدة السابع (`COMMAND 41`) للتحقق الآلي من تطبيق مكونات نظام التصميم المؤسسي والحدود الدقيقة `#E2E0D8` وخلو جميع الملفات من أي نوافذ متصفح منبثقة (`window.alert` / `window.confirm` / `window.prompt`).

---

## 2. الشاشات التي لم تحتج إلى إعادة تنفيذ ولماذا (Screens Not Requiring Re-Implementation)

1. **العقود والمخزون (`ContractsAndInventoryView.tsx`)، المالية وكشوف الحسابات والخزينة (`FinanceStatementsAndCashView.tsx`, `CashBankAndExpensesPanel.tsx`, `InvoicesAndAgingPanel.tsx`)، والحركة الفندقية اليومية (`OPERATIONS` في `OperationsReportsAndSettingsView.tsx`):**
   - تم استكمال تطبيق نظام التصميم المؤسسي عليها واعتمادها في **`COMMAND 39`** ولم يُعد فتحها منعاً للتكرار وحفاظاً على استقرارها.
2. **الحجوزات وطلبات الموردين (`ReservationsAndSupplierRequestsView.tsx`) والبيانات الأساسية للفنادق والموردين والعملاء (`HotelsSuppliersCustomersView.tsx`):**
   - تم استكمال تطبيق نظام التصميم المؤسسي عليها واعتمادها في **`COMMAND 40`**.
3. **مركز الأرشيف (`ArchiveCenterView.tsx`) وعروض الأسعار (`SalesQuotationsView.tsx`):**
   - تتبع بالفعل هيكلة البطاقات الموحدة واللقطات الضريبية وأدراج المعاينة ونوافذ `UnifiedModal` المعتمدة في المراحل السابقة.

---

## 3. نتائج الاختبارات والبناء والتحقق البصري (Verification Results)

1. **اختبارات الوحدة والتكامل (`node:test` via `tsx`):**
   - `src/services/designSystemFoundation.test.ts`: **7 / 7 PASS** (شاملة اختبارات `COMMAND 38`, `39`, `40`, `41`).
   - `src/services/taxUiAndReportingIntegration.test.ts`: **3 / 3 PASS** (`C37.4-P0-15`, `P0-16`, `P0-17/18/19`).
   - `src/services/commissionUiWorkflows.test.ts`: **4 / 4 PASS** (`COMMAND 36.4` RBAC, Partners, 7 Rule Models, Dual Control & 9 Reports).
   - **الإجمالي:** **14 / 14 PASS (0 Failures)**.

2. **فحص الأنواع والبناء الإنتاجي (`compile_applet` & `lint_applet`):**
   - `lint_applet` (`tsc --noEmit`): **PASS (0 TypeScript errors)**.
   - `compile_applet` (Production Build): **PASS (Build succeeded)**.

3. **التحقق البصري الفعلي عبر المتصفح (`playwright-cli` Desktop `1440x900` & Mobile `390x844`):**
   - تم فتح التطبيق، تخطي بوابة القفل المحلية، والتنقل الفعلي عبر الشاشات الثماني (`DASHBOARD`, `REPORTS`, `TAX_CENTER`, `COMMISSIONS`, `DOCUMENTS`, `NOTIFICATIONS`, `SETTINGS`, `AUDIT_USERS`) والتقاط صور الشاشة وفحص الـ DOM:
     - `dashOverflow: false`
     - `rptOverflow: false`
     - `taxOverflow: false`
     - `commOverflow: false`
     - `auditOverflow: false`
     - `mobileAuditOverflow: false`
   - صفر أخطاء وقت تشغيل في المتصفح (`0 runtime console errors`).

---

## 4. الإجابة الإلزامية وفق دستور SOUL.md وقواعد المعمارية (AGENTS.md)

**سؤال المراجعة المعمارية الإلزامي:** *هل هذا الكود يتصل بأي خادم؟*

**الإجابة:** **لا، هذا الكود لا يتصل بأي خادم خارجي ولا بأي قاعدة بيانات سحابية ولا بأي واجهة ذكاء اصطناعي خارجية على الإطلاق (0% اتصالات خادم أو سحابة).**  
جميع الواجهات، المؤشرات، الفلاتر، التقارير، الضرائب، العمولات، قوالب الطباعة، الإشعارات، وسجلات التدقيق تعمل محلياً بالكامل بنسبة 100% (`Offline-First`) فوق قاعدة البيانات المحلية `SQLite` (`@capacitor-community/sqlite`) داخل جهاز المستخدم حصراً.
