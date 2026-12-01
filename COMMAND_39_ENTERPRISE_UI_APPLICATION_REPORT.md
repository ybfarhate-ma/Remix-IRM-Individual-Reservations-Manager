# COMMAND 39 — Enterprise UI Application Report
## Contracts, Inventory, Finance & Daily Operations

**تاريخ الإنجاز:** `28/11/2026`  
**المرحلة:** `COMMAND 39 — Enterprise UI Application: Contracts, Inventory, Finance & Daily Operations`  
**الحالة:** `VERIFIED / PASS`

---

## 1. قائمة الملفات والمكونات المعدّلة

| الملف | النطاق والمسؤولية في COMMAND 39 |
| :--- | :--- |
| `src/components/ContractsAndInventoryView.tsx` | تطبيق نظام التصميم المؤسسي (`EnterpriseFilterBar`, `EnterpriseKpiCard`, `CollapsibleSection`, `#E2E0D8` Hairline Borders, `density` tokens) على شاشات **العقود الفندقية (`CONTRACTS`)** و**مصفوفة المخزون والتوفر (`INVENTORY`)**. |
| `src/components/FinanceStatementsAndCashView.tsx` | تطبيق نظام التصميم المؤسسي على **الإدارة المالية وكشوف الحسابات المستقلة (`SAR` & `MAD`)**، وإضافة شريط التنقل المالي السريع لربط الكشوف والفواتير والصناديق والضرائب والعمولات، وتحويل مؤشرات كشف الحساب إلى `EnterpriseKpiCard`، وتطبيق الإفصاح التدريجي (`CollapsibleSection`) على سجل مفاتيح منع التكرار التقني (`Idempotency Registry`). |
| `src/components/CashBankAndExpensesPanel.tsx` | تحديث واجهة **الصناديق والحسابات البنكية والمصروفات والتحويلات** بفصل بصري ومحاسبي واضح بين سيولة `SAR` و`MAD`، وبطاقات حسابات معيارية بحدود `#E2E0D8` وتنسيق أرقام `tabular-nums`. |
| `src/components/InvoicesAndAgingPanel.tsx` | تحديث واجهة **الفواتير وتخصيص المدفوعات وأعمار الديون (`AR / AP Aging`)** بتبويبات مؤسسية مدمجة وبطاقات مؤشرات مفصولة حسب العملة (`SAR` / `MAD`) مع الحفاظ الكامل على جميع معرفات الاختبار (`data-testid`). |
| `src/components/OperationsReportsAndSettingsView.tsx` | تطوير شاشة **الحركة الفندقية اليومية وقوائم التسكين (`OPERATIONS`)** عبر تحويل شريط الملخص إلى 6 بطاقات `EnterpriseKpiCard` تفاعلية، وإضافة بحث فوري (`operations-search-input`)، وإضافة درج معاينة سياقي جانبي (`ContextualSideDrawer` — `ops-reservation-detail-drawer`) لمعاينة تفاصيل الحجز والغرف والتحصيل وسجل التدقيق دون مغادرة جدول العمليات. |
| `src/utils/irmUiHelpers.tsx` | تدعيم خصائص المكونات المشتركة المعتمدة في `COMMAND 38` (`EnterpriseFilterBar` لدعم `searchTestId`، و`EnterpriseKpiCard` لدعم `compact` و`slate`، و`UiDensityTokens` لدعم `filterBarPad`، و`StatusBadge` لدعم التمرير المباشر لـ `spec`). |
| `src/services/designSystemFoundation.test.ts` | إضافة اختبارات تحقق لوحدات الكثافة وحالات التشغيل اليومي (`COMMAND 39`). |

---

## 2. تحسينات العقود والمخزون (`Contracts & Inventory`)

1. **شريط البحث والفلاتر الموحد (`EnterpriseFilterBar`)**:
   - دمج البحث النصي (`contracts-search-input`) ومبدّل نمط العرض (`بطاقات مدمجة | جدول ذكي`) وشرائح الحالة وفلاتر الفندق والمورد والعملة في شريط `EnterpriseFilterBar` موحد مع زر إعادة ضبط تلقائي عند تفعيل أي فلتر.
2. **بطاقات العقود ومساحة العمل التفصيلية**:
   - تنظيم بطاقات العقود والجدول الذكي بحدود `#E2E0D8` وألوان الهوية المعتمدة (`Royal Navy #0F1D3A`, `Burgundy #6E1423`, `Hotel Gold #C9A84C`, `Emerald #0D684E`).
   - تحويل ملخص الحصة المتعاقد عليها (`contract-quota-summary-card`) إلى 5 بطاقات `EnterpriseKpiCard` مدمجة (`المتعاقد عليه`, `المستخدم`, `المؤكد`, `المؤقت`, `المتبقي المتاح`).
   - تطبيق **الإفصاح التدريجي (`CollapsibleSection`)** على قائمة الحجوزات المرتبطة بالعقد (`contract-linked-reservations-collapsible`) لإبقاء جدول مخصصات الغرف وأسعار المواسم في بؤرة التركيز الأولى.
3. **مصفوفة المخزون والتوفر (`INVENTORY`)**:
   - ضغط شريط الفلاتر العلوي وتحويل المؤشرات السبعة إلى شريط `EnterpriseKpiCard` مدمج بدون أي اقتطاع نصي (`...`) لمنح الأولوية البصرية لمصفوفة التوفر اليومية (`InventoryCalendar`) وجدول المخزون اليومي الكامل (`Full-Width Daily Inventory Table`).
   - ربط النقر على خلايا المصفوفة بشريط الخلية النشطة ودرج الفحص والتعديل السياقي (`ContextualSideDrawer`) دون حجب المصفوفة.

---

## 3. تحسينات المالية وكشوف الحساب والفواتير والصناديق (`Finance, Invoices & Cash/Banks`)

1. **الترابط المالي السريع وفصل العملات (`SAR` vs `MAD`)**:
   - إضافة أزرار تنقل سياقية سريعة في ترويسة المالية (`الصندوق والبنوك`, `الضرائب والالتزامات`, `العمولات والشركاء`) للانتقال الفوري بين أركان المنظومة المالية.
   - تعزيز الفصل البصري والمحاسبي الصارم بين `SAR — الريال السعودي` و`MAD — الدرهم المغربي` في شريط الملخص المالي وكشوف الحساب والفواتير والصناديق، مع إبقاء تنبيه الحدود الضريبية وسجل أسعار الصرف مطويين افتراضياً عبر `CollapsibleSection`.
2. **كشوف الحسابات (`Statements of Account`)**:
   - تحويل ملخص كشف الحساب (الرصيد الافتتاحي، إجمالي المدين، إجمالي الدائن، الرصيد الختامي المتحرك) إلى 4 بطاقات `EnterpriseKpiCard` واضحة بخط `IBM Plex Mono` (`tabular-nums`).
3. **سجل المدفوعات والإفصاح التدريجي (`Payments & Idempotency`)**:
   - طيّ جدول سجل مفاتيح عدم التكرار التقني (`Idempotency & Replay Protection Registry`) داخل `CollapsibleSection` (`collapsible-idempotency-registry`) مطوي افتراضياً لإعطاء الأولوية لسجل السندات والمدفوعات الفعلي.
4. **الفواتير وأعمار الديون (`Invoices & Aging`) والصناديق والبنوك (`Cash & Banks`)**:
   - توحيد التبويبات الفرعية وبطاقات مؤشرات `AR / AP` وبطاقات الحسابات النقدية والبنكية ضمن حدود `#E2E0D8` وتباعد متوافق مع أنماط الكثافة الثلاثة (`Comfortable`, `Standard`, `Compact`).

---

## 4. تحسينات العمليات والحركة الفندقية اليومية (`Daily Hotel Operations`)

1. **شريط مؤشرات الحركة اليومية (`6 Interactive Enterprise KPI Cards`)**:
   - تحويل ملخص العمليات اليومية إلى 6 بطاقات `EnterpriseKpiCard` مدمجة وتفاعلية (`دخول اليوم Check-in`, `مغادرة اليوم Check-out`, `المقيمون حالياً In-House`, `تحتاج تأكيد فندق / HCN`, `إجمالي الغرف في العرض`, `الغرف × الليالي Room-Nights`).
2. **شريط البحث والفلترة والتبويبات التشغيلية**:
   - إضافة حقل بحث فوري (`operations-search-input`) يصفّي جدول العمليات وقائمة التسكين (`Rooming List`) حسب رقم الحجز أو اسم النزيل أو العميل أو الفندق أو رقم التأكيد الفندقي `HCN`.
   - تنظيم التبويبات التشغيلية التسعة (`In-House`, `Check-in`, `Check-out`, `Arrivals`, `Departures`, `Needs Confirmation`, `Delayed Issues`, `No-Show`, `Rooming List`) وأزرار التاريخ السريعة وفلتر الفندق في شريط موحد هادئ بصرياً.
3. **درج المعاينة التشغيلية السياقي (`ContextualSideDrawer` — `ops-reservation-detail-drawer`)**:
   - إضافة زر **`معاينة`** (`ops-inspect-drawer-btn-*`) في كل صف بجدول العمليات اليومية وقائمة التسكين يفتح درجاً جانبياً يعرض:
     - شارات الحالة الموحدة (`StatusBadge`) للحجز والإقامة والسداد ورقم `HCN`.
     - بيانات النزيل الرئيسي والعميل/الوكالة وتواريخ الإقامة بصيغة `DD/MM/YYYY` وإجمالي الغرف × الليالي.
     - تفصيل الغرف والوجبات وسعر الليلة.
     - ملخص التحصيل المالي (`إجمالي البيع`, `المدفوع`, `المتبقي للتحصيل`) مع زر تحصيل فوري وزر فتح ملف الحجز الكامل.
     - سجل الحركات والتعديلات الأخيرة (`Audit Trail`) الخاصة بالحجز.

---

## 5. كيف تم تقليل الازدحام دون حذف أي وظيفة أو معلومة

- **الإفصاح التدريجي (`Progressive Disclosure`)**: نقل الجداول والسجلات الثانوية أو التقنية (مثل الحجوزات المرتبطة بالعقد، وسجل مفاتيح `Idempotency` في المدفوعات، وإعدادات مراقب الدخول الآلي في العمليات، والتنبيهات النظامية وسجل أسعار الصرف) إلى أقسام `CollapsibleSection` مطوية افتراضياً مع ملخص واضح في الترويسة.
- **المعاينة السياقية الجانبية (`ContextualSideDrawer`)**: استبدال الحاجة للتنقل الكامل خارج شاشة العمليات أو المصفوفة بدرج معاينة جانبي يعرض التفاصيل الكاملة عند الطلب فقط.
- **توحيد الكثافة والحدود (`Calm Surfaces & Adaptive Density`)**: اعتماد حدود `#E2E0D8` الدقيقة وخلفيات `#FAF8F5` / `#F1EFEA` مع استجابة كاملة لمبدّل الكثافة (`مريح | قياسي | مدمج`).

---

## 6. نتائج الاختبارات والبناء والتحقق البصري

1. **فحص الأنواع (`TypeScript Lint`)**:
   - `npm run lint` (`tsc --noEmit`): **PASS** (0 أخطاء).
2. **بناء الإنتاج (`Production Build`)**:
   - `compile_applet` (`npm run build`): **PASS** (اكتمل بنجاح).
3. **اختبارات الوحدات المستهدفة (`Targeted Unit Tests`)**:
   - `npx tsx --test src/services/designSystemFoundation.test.ts`: **PASS (5/5)**.
4. **التحقق البصري والتجاوب عبر المتصفح الحقيقي (`Playwright CLI`)**:
   - تم فحص الشاشات على سطح المكتب (`1440×900`) في الوضعين القياسي (`Standard`) والمدمج (`Compact`) وعلى الجوال (`390×844`):
     - العقود (`CONTRACTS`): `.playwright-cli/c39-contracts-desktop.png` — **PASS**.
     - المخزون (`INVENTORY` — Standard & Compact): `.playwright-cli/c39-inventory-desktop.png`, `.playwright-cli/c39-inventory-compact.png` — **PASS**.
     - المالية وكشوف الحساب (`FINANCE`): `.playwright-cli/c39-finance-desktop.png` — **PASS**.
     - الصناديق والبنوك (`CASH_BANKS`): `.playwright-cli/c39-cashbanks-desktop.png` — **PASS**.
     - الحركة اليومية + درج المعاينة السياقي (`OPERATIONS` Desktop & Mobile `390×844`): `.playwright-cli/c39-operations-drawer-desktop.png`, `.playwright-cli/c39-operations-mobile.png` — **PASS** (`scrollWidth: 390 === innerWidth: 390`، صفر تمرير أفقي غير مقصود).

---

## 7. الإجابة الإلزامية وفق دستور `SOUL.md` وقواعد `AGENTS.md`

**سؤال المراجعة المعمارية الإلزامي:** *هل هذا الكود يتصل بأي خادم خارجي أو قاعدة بيانات سحابية أو خدمة ذكاء اصطناعي خارجية؟*

**الإجابة:** **لا، مطلقاً (0%).**  
جميع التعديلات المنفذة في `COMMAND 39` محصورة بالكامل في طبقة واجهة المستخدم المحلية (`React + TypeScript + Tailwind CSS`) وتعمل بنمط **Offline-First نقي 100%** على البيانات المحلية فقط، دون إضافة أي اتصال شبكي أو خادم خارجي أو سحابي أو `window.alert` / `window.confirm` / `window.prompt`.
