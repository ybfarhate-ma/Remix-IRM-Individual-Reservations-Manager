# COMMAND 40 — ENTERPRISE UI APPLICATION REPORT
## Reservations, Supplier Requests & Master Data (Hotels, Suppliers, Customers & Agencies)

- **تاريخ الاعتماد:** `28/11/2026`
- **النطاق المنفذ:** `COMMAND 40` فقط (الحجوزات `RESERVATIONS`، طلبات الموردين `SUPPLIER_REQUESTS`، والبيانات الأساسية `HOTELS` / `SUPPLIERS` / `CUSTOMERS`).
- **الحالة النهائية:** `PASS / VERIFIED` (اختبارات الوحدات، فحص TypeScript، بناء الإنتاج، والتحقق البصري الفعلي عبر Playwright على سطح المكتب والجوال).

---

## 1. الملفات المعدلة

| الملف | نوع التعديل | الغرض |
| :--- | :--- | :--- |
| `/src/components/ReservationsAndSupplierRequestsView.tsx` | تحسين واجهات وتجربة استخدام (UI/UX) | تطبيق مكونات نظام التصميم المؤسسي (`EnterpriseKpiCard`، `EnterpriseFilterBar`، الحدود الشعرية `#E2E0D8`، رموز الكثافة `density`، والإفصاح التدريجي `Progressive Disclosure`) على شاشات الحجوزات (`RESERVATIONS`) وطلبات الموردين (`SUPPLIER_REQUESTS`). |
| `/src/components/HotelsSuppliersCustomersView.tsx` | تحسين واجهات وتجربة استخدام (UI/UX) | تطبيق شريط المؤشرات التنفيذي (`EnterpriseKpiCard`) وشريط البحث والفلاتر الموحد (`EnterpriseFilterBar`) والحدود المؤسسية `#E2E0D8` على شاشات الفنادق (`HOTELS`) والموردين (`SUPPLIERS`) والعملاء والوكالات (`CUSTOMERS`). |
| `/src/utils/irmUiHelpers.tsx` | توافق الخصائص المشتركة | دعم `borderHairline: '#E2E0D8'` في `IRM_DESIGN_TOKENS.colors`، ودعم `subtext` في `EnterpriseKpiCard` و`children` في `EnterpriseFilterBar` لتوحيد استدعاءات المكونات عبر جميع الشاشات. |
| `/src/services/designSystemFoundation.test.ts` | اختبارات آلية (`node:test`) | إضافة اختبار `COMMAND 40` للتحقق من رموز التصميم الموحدة، وكثافة البطاقات والجداول، وتسميات الحالات العربية للحجوزات وطلبات الموردين. |

---

## 2. الشاشات التي تم تحسينها والتغييرات البصرية والتنظيمية في كل شاشة

### أ) شاشة الحجوزات (`RESERVATIONS` — `/src/components/ReservationsAndSupplierRequestsView.tsx`)
1. **المحور البصري الأساسي (Focal Point):**
   - جعل جدول وقائمة الحجوزات مع لوحة التفاصيل في صدارة الشاشة فوق خط الطي (`Above the Fold`) عبر تحويل لوحة فحص التعارضات المخزنية (`booking-conflict-resolution-panel`) إلى شريط تنبيه مدمج ذي سطر واحد قابل للتوسيع الفوري عند الحاجة (`عرض تفاصيل التعارض وخيارات المعالجة`).
2. **شريط المؤشرات التنفيذي (`reservations-kpi-strip`):**
   - إضافة 4 بطاقات `EnterpriseKpiCard` مدمجة أعلى الفلاتر تعرض:
     - **الحجوزات المعروضة** (مقابل إجمالي الحجوزات المسجلة).
     - **مؤكدة ومكتملة** (`CONFIRMED` + `COMPLETED`).
     - **تحت المهلة / طلبات** (`TENTATIVE` + `REQUEST`).
     - **المتبقي للتحصيل (`SAR / MAD`)** بعرض مزدوج متوازن على سطر واحد (`value` + `secondaryValue`) مع فصل صارم للعملات.
3. **شريط البحث والفلاتر الموحد (`EnterpriseFilterBar`):**
   - دمج البحث النصي، وفلاتر نوع التوريد (`كل التوريد / من عقد / عند الطلب`)، وحالة الحجز، وحالة السداد، والفرز (`reservations-sort-select`)، ومبدّل نمط العرض (`قائمة مدمجة / جدول ذكي`) مع عداد الفلاتر النشطة وزر إعادة الضبط السريع.
4. **بطاقات القائمة المدمجة والجدول الذكي ولوحة تفاصيل الحجز:**
   - توحيد الحدود الشعرية `#E2E0D8` والمسافات التكيفية (`density.listCardPadding`، `density.cardPadding`، `density.tableCellPy`) مع الحفاظ الكامل على أزرار الإجراءات اليومية الفورية (`+ إضافة دفعة`، `تعديل الحجز`، `استكمال النزلاء`، `تأكيد نهائي سريع`، `إلغاء / تسوية غرامة`، `تسجيل عدم حضور No-Show`، `قسيمة Voucher`، `معاينة سياقية Drawer`).

### ب) شاشة طلبات الموردين ومقارنة العروض (`SUPPLIER_REQUESTS` — `/src/components/ReservationsAndSupplierRequestsView.tsx`)
1. **المحور البصري الأساسي (Focal Point):**
   - إبراز شاشة المقارنة العادلة لعروض الموردين (`supplier-comparison-table`) المرتبطة بحجز العميل المختار مع شريط اختيار الحجز السريع.
2. **شريط مؤشرات التوريد التنفيذي (`supplier-requests-kpi-strip`):**
   - إضافة 4 بطاقات `EnterpriseKpiCard` مدمجة ومتوازنة الارتفاع تعرض:
     - **عروض الموردين للحجز** (عدد محاولات التوريد المرتبطة بالحجز).
     - **سعر بيع العميل (ثابت)** مع التكلفة المستهدفة.
     - **أفضل عرض توريد متاح** (أقل تكلفة معادلة بعملة الحجز).
     - **العرض المعتمد / HCN** (رقم مرجع المورد المعتمد واسم المورد وحالة التوفر).
3. **مصفوفة المقارنة وسجل الطلبات ونموذج رد المورد:**
   - تطبيق الحدود المؤسسية `#E2E0D8` وتنسيق الأرقام الجدولية (`font-mono tabular-nums`) مع الحفاظ على التبديل بين العرض التشغيلي المركز (7 أعمدة) والعرض التفصيلي الكامل (13 عموداً).

### ج) شاشات البيانات الأساسية (`HOTELS`, `SUPPLIERS`, `CUSTOMERS` — `/src/components/HotelsSuppliersCustomersView.tsx`)
1. **العملاء ووكالات الأسفار (`CUSTOMERS` — `data-testid="customers-module"`):**
   - إضافة شريط مؤشرات تنفيذي (`customers-kpi-strip`) يعرض: إجمالي العملاء والوكالات، توزيع وكالات الأسفار مقابل الأفراد، إجمالي الحجوزات المرتبطة، والأرصدة المدينة المستحقة للتحصيل (`SAR` و`MAD` معزولين).
   - ترقية شريط البحث والتصفية إلى `EnterpriseFilterBar`، وتوحيد حدود بطاقات العملاء ومؤشر الرقابة الائتمانية (`customer-credit-box-*`) والجدول الذكي والدرج الجانبي (`customer-details-drawer`).
2. **الموردون الفندقيون (`SUPPLIERS` — `data-testid="suppliers-module"`):**
   - إضافة شريط مؤشرات تنفيذي (`suppliers-kpi-strip`) يعرض: الموردين المعروضين، العقود الفندقية المبرمة، طلبات وعروض التوريد، وصافي الالتزامات المستحقة للموردين (`SAR` و`MAD`).
   - ترقية شريط البحث والتصفية إلى `EnterpriseFilterBar` وتوحيد البطاقات والجدول الذكي والدرج الجانبي (`supplier-details-drawer`).
3. **قاعدة بيانات الفنادق (`HOTELS` — `data-testid="hotels-module"`):**
   - إضافة شريط مؤشرات تنفيذي (`hotels-kpi-strip`) يعرض: الفنادق المعروضة، الفنادق النشطة، فئات وأنواع الغرف، والعقود المرتبطة.
   - ترقية شريط البحث والتصفية إلى `EnterpriseFilterBar` وتوحيد بطاقات الفنادق والجدول الذكي والدرج الجانبي (`hotel-details-drawer`).

---

## 3. المكونات المشتركة التي أعيد استخدامها من `COMMAND 38` و`COMMAND 39`

- `EnterpriseKpiCard` (شريط المؤشرات التنفيذي المدمج مع دعم `value` و`secondaryValue` و`subtext`).
- `EnterpriseFilterBar` (شريط البحث والفلاتر الموحد مع عداد الفلاتر النشطة وإعادة الضبط).
- `ContextualSideDrawer` (الأدراج الجانبية السياقية لملفات الفنادق والموردين والعملاء ومعاينة الحجز).
- `UnifiedModal` (النوافذ الموحدة داخل التطبيق لإضافة/تعديل الفنادق والموردين والعملاء ومحاولات التوريد).
- `EmptyState` (حالات الفراغ الموحدة مع الإجراءات السريعة).
- `useUiDensity` و`IRM_DESIGN_TOKENS` (رموز الكثافة `COMFORTABLE` / `STANDARD` / `COMPACT` والحدود الشعرية `#E2E0D8`).

---

## 4. إثبات عدم حذف أي بيانات أو وظائف أو قواعد تجارية

- **صفر تغييرات في المنطق التجاري والمحاسبي:** لم يتم المساس بمنطق إنشاء أو تعديل أو إلغاء الحجوزات، أو قواعد التوريد متعدد الموردين، أو حسابات الأسعار والضرائب والعمولات، أو حركات المخزون والدفاتر المالية، أو `Idempotency` و`Atomic Transactions` و`RBAC`.
- **الحفاظ الكامل على البيانات والمعرفات الاختبارية (`data-testid`):** جميع الحقول والأعمدة والأزرار والمعرفات الاختبارية في الحجوزات وطلبات الموردين والفنادق والموردين والعملاء محفوظة بالكامل وتعمل بنفس السلوك الحتمي.

---

## 5. نتائج الاختبارات والبناء والتحقق البصري

1. **اختبارات الوحدات (`node:test`):**
   - `npx --yes tsx --test src/services/designSystemFoundation.test.ts src/services/taxUiIntegration.test.ts` -> **`6/6 PASS`** (0 فشل).
2. **فحص TypeScript (`lint_applet` / `tsc --noEmit`):**
   - **`PASS`** (0 أخطاء).
3. **بناء الإنتاج (`compile_applet` / `npm run build`):**
   - **`PASS`** (تم بناء حزمة الإنتاج بنجاح).
4. **التحقق البصري الفعلي عبر المتصفح (`playwright-cli`):**
   - تم فحص الشاشات الخمس (`RESERVATIONS` بوضعي البطاقات والجدول الذكي، `SUPPLIER_REQUESTS`، `CUSTOMERS`، `SUPPLIERS`، و`HOTELS`) على دقة سطح المكتب (`1440x900`) والجوال (`390x844`):
     - `.playwright-cli/c40-reservations-desktop.png`
     - `.playwright-cli/c40-reservations-table-desktop.png`
     - `.playwright-cli/c40-supplier-requests-desktop.png`
     - `.playwright-cli/c40-customers-desktop.png`
     - `.playwright-cli/c40-suppliers-desktop.png`
     - `.playwright-cli/c40-hotels-desktop.png`
     - `.playwright-cli/c40-hotels-mobile.png`
   - **فحص التجاوز الأفقي (`Horizontal Overflow`):** `desktopOverflow: false`، `mobileOverflow: false`.
   - **أخطاء وقت التشغيل في المتصفح (`Runtime Console/Page Errors`):** `0` أخطاء تطبيقية.

---

## 6. الإجابة الإلزامية وفق `SOUL.md` و`AGENTS.md`

**سؤال التدقيق الإلزامي:** *هل هذا الكود يتصل بأي خادم خارجي أو خدمة سحابية أو API جديد؟*

**الإجابة:** **لا، مطلقاً (0% اتصال خارجي).** جميع التعديلات المنفذة في `COMMAND 40` هي تحسينات واجهات وتجربة استخدام محلية بحتة (`Pure Local React/TypeScript UI Components`) تعمل بنسبة 100% بنمط `Offline-First` فوق قاعدة البيانات المحلية، دون إضافة أي خادم خارجي أو خدمة سحابية أو اتصال شبكي أو نوافذ متصفح منبثقة.
