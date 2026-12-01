# COMMAND 38 — IRM Pro Premium Enterprise Design System Foundation Report
## تقرير المرحلة الأولى: تأسيس نظام التصميم الموحد ومعالجة أسباب الازدحام البصري

---

## 1. قائمة الملفات المعدلة والجديدة (Modified & New Files)

| الملف | الحالة | الدور المعماري في COMMAND 38 |
| :--- | :--- | :--- |
| `src/index.css` | **معدّل** | تأسيس نظام **Design Tokens** المركزي عبر متغيرات CSS (`--irm-*`) للألوان الملكية والمؤسسية، التدرج الطباعي، الأرقام الجدولية (`tabular-nums`)، الحدود الهادئة (`#E2E0D8`)، وقواعد التحجيم الديناميكي لأنماط الكثافة الثلاثة (`[data-density="COMFORTABLE" \| "STANDARD" \| "COMPACT"]`). |
| `src/utils/irmUiHelpers.tsx` | **معدّل** | ترقية وتوحيد مكتبة المكونات المشتركة لنظام التصميم المؤسسي (`IRM_DESIGN_TOKENS`، `EnterpriseKpiCard`، `EnterpriseSectionCard`، `EnterpriseFilterBar`، `EnterpriseTabs`، `ContextualActionBar`، `StatusBadge`، `CollapsibleSection`، `ContextualSideDrawer`، `UnifiedModal` مع دعم `variant="modal" \| "drawer"`، `EnterpriseFormField`، `EmptyState`، `FeedbackBanner`، `ToastContainer`). |
| `src/App.tsx` | **معدّل** | تطبيق نظام التصميم الموحد على الغلاف العام (**App Shell**: القائمة الجانبية القابلة للطي، الشريط العلوي مع مسار التنقل Breadcrumb، مبدل الكثافة، وشريط المؤشرات السريعة باستخدام `EnterpriseKpiCard`) دون أي مساس بمنطق الأعمال أو الحسابات أو البيانات. |
| `src/services/designSystemFoundation.test.ts` | **جديد** | اختبارات وحدات آلية (`node:test`) للتحقق من ثوابت نظام التصميم `IRM_DESIGN_TOKENS`، وفروق أوضاع الكثافة الثلاثة `getDensityTokens`، وحافلة الحالة `densityBus`، وشارات الحالات الدلالية المعربة. |

---

## 2. شرح نظام Design Tokens الجديد

تم بناء نظام **Design Tokens** مركزي ثنائي الطبقة (متغيرات CSS قياسية في `src/index.css` + ثوابت TypeScript المهيكلة `IRM_DESIGN_TOKENS` و`getDensityTokens` في `src/utils/irmUiHelpers.tsx`):

1. **نظام الألوان والأسطح (Royal Enterprise Palette):**
   - **Royal Navy (`--irm-navy: #0F1D3A`)**: للعناصر الهيكلية، القائمة الجانبية، ترويسات النوافذ، والعناوين الرئيسية.
   - **Burgundy (`--irm-burgundy: #6E1423`)**: للإجراءات الأساسية المحدودة (`+ حجز جديد`، العنصر النشط في القائمة الجانبية، والتنبيهات الحرجة).
   - **Hotel Gold (`--irm-gold: #C9A84C`)**: لإبراز العناصر عالية الأهمية فقط (الحدود الجانبية للعنصر النشط، الشارات الذهبية، وأيقونات التمييز).
   - **Emerald (`--irm-emerald: #0D684E`)**: لحالات النجاح، التحصيل، المؤشرات الإيجابية، وصافي الربحية.
   - **Warm Ivory (`--irm-ivory: #FAF8F5`)**: للأسطح الداخلية الهادئة وترويسات البطاقات وحقول الإدخال.
   - **Soft Background (`--irm-bg-canvas: #F1EFEA`)**: لخلفية مساحة العمل الرئيسية لتقليل الإجهاد البصري وإبراز البطاقات البيضاء (`#FFFFFF`) بحدود ناعمة (`--irm-border: #E2E0D8`).
2. **التدرج الطباعي والأرقام الجدولية (`Typography & Tabular Numerals`):**
   - اعتماد خط `Cairo` و`Plus Jakarta Sans` للنصوص العربية والإنجليزية/الفرنسية، مع فرض `IBM Plex Mono` و`font-variant-numeric: tabular-nums` على جميع المبالغ المالية (`SAR` / `MAD`)، النسب، التواريخ (`DD/MM/YYYY`)، وأرقام المراجع (`IRM-...`, `CNT-...`, `HCN-...`).
3. **الزوايا والظلال (`Radii & Shadows`):**
   - توحيد أنصاف الأقطار (`--irm-radius-sm: 8px`، `--irm-radius-md: 12px`، `--irm-radius-lg: 14px`) وظلال البطاقات الهادئة (`--irm-shadow-card`) مقابل ظلال النوافذ المنبثقة (`--irm-shadow-modal`).

---

## 3. شرح المكونات المشتركة التي تم توحيدها (Unified Shared Components)

1. **`EnterpriseKpiCard`**: بطاقة مؤشرات أداء موحدة بارتفاع مدمج، شريط دلالي جانبي (`border-s-[3px]`) بحسب النغمة (`navy` | `emerald` | `burgundy` | `amber` | `gold`)، قيمة رئيسية بارزة بأرقام جدولية (`tabular-nums`)، قيمة ثانوية اختيارية (لفصل `SAR` و`MAD` بوضوح)، وعنوان فرعي هادئ.
2. **`EnterpriseSectionCard`**: بطاقة قسم موحدة بترويسة هادئة (`bg-[#FAF8F5]/70`)، عنوان واضح، شارة اختيارية، أزرار إجراءات، ودعم الطيّ والتوسيع (`collapsible`).
3. **`EnterpriseFilterBar`**: شريط بحث وفلاتر موحد يعرض البحث السريع والفلاتر الأساسية في صف مضغوط، مع زر **`فلاتر متقدمة`** قابل للطيّ (`Progressive Disclosure`) وعداد الفلاتر النشطة وزر **`إعادة ضبط`** الفوري.
4. **`EnterpriseTabs`**: شريط تبويبات مؤسسي موحد الارتفاع مع مؤشر حالة نشطة واضح وعداد سجلات جدولي (`tabular-nums`).
5. **`ContextualActionBar`**: مكون إجراءات سياقية يبرز الإجراء الأساسي، ويجمع الإجراءات الثانوية داخل قائمة منسدلة (`MoreHorizontal`) لمنع تكدس الأزرار في الصفوف.
6. **`StatusBadge`**: شارة حالة موحدة تدعم النغمات الدلالية (`success`, `warning`, `danger`, `info`, `neutral`, `navy`, `gold`) أو كائنات `StatusBadgeSpec` المعربة بالكامل دون كشف أي كود Enum إنجليزي خام.
7. **`CollapsibleSection` & `ContextualSideDrawer`**: مكونات الإفصاح التدريجي لعرض التفاصيل الثانوية أو اللوحات الجانبية المتجاوبة (Full-Screen على الجوال، لوحة جانبية على الحاسوب) دون فقدان سياق الشاشة.
8. **`UnifiedModal` & `EnterpriseFormField`**: نافذة حوارية ملكية موحدة (`variant="modal" | "drawer"`) مع دعم `Escape`، ترويسة وتذييل ثابتين، ومكون حقول النماذج المنظمة مع تمييز الحقول الإلزامية ورسائل التحقق المدمجة.

---

## 4. كيف تم تطبيق Progressive Disclosure (الإفصاح التدريجي)

- **المستوى الأول (الظاهر دائماً):** المؤشرات الحرجة السريعة (`EnterpriseKpiCard`)، البحث الشامل، الإجراء الأساسي (`+ حجز جديد`)، وأهم الأعمدة في الجداول.
- **المستوى الثاني (عند الطلب / قابل للطيّ):** التحليلات التاريخية والرسوم البيانية لآخر 6 أشهر محفوظة داخل `CollapsibleSection` مع ملخص تنفيذي مقروء وهي مطوية؛ والفلاتر المتقدمة مطوية داخل `EnterpriseFilterBar`؛ والإجراءات الثانوية مجمعة في `ContextualActionBar`.
- **المستوى الثالث (داخل `UnifiedModal` أو `ContextualSideDrawer`):** تخصيص مساحة العمل، اختصارات لوحة المفاتيح، لوحة الأوامر (`Ctrl+K`)، ومعاينة المستندات القابلة للطباعة.

---

## 5. كيف يعمل نظام الكثافة (`Comfortable` / `Standard` / `Compact`)

- يتم تخزين التفضيل محلياً في `localStorage` (`irm_ui_density_mode`) وبثه فورياً عبر `densityBus` وخطاف `useUiDensity()`.
- يتم تطبيق السمة `data-density="COMFORTABLE" | "STANDARD" | "COMPACT"` على الحاوية الجذرية للغلاف العام (`App Shell`) وعلى `document.documentElement`.
- يتغير تلقائياً كل من:
  - حشوة خلايا الجداول (`--irm-table-cell-px` و`--irm-table-cell-py`) وحجم خط الجداول (`--irm-table-font-size`).
  - حشوة البطاقات (`--irm-card-pad`) وبطاقات المؤشرات (`--irm-kpi-pad-x/y`) وحجم خط الأرقام (`kpiValueSize`).
  - ارتفاع عناصر التحكم والأزرار (`--irm-control-height`: من `40px` في المريح إلى `36px` في القياسي إلى `30px` في المدمج).
  - المسافات الفاصلة بين الشبكات والأقسام (`sectionGap` و`gridGap`).

---

## 6. كيف تم الحفاظ على جميع الوظائف والبيانات الحالية

- لم يتم حذف أو تعطيل أي وحدة من وحدات التنقل العشرين (`NAV_ITEMS`)، ولا أي إجراء سريع (`QuickAction`)، ولا أي بطاقة أو جدول أو رسم بياني.
- لم يتم المساس بأي محرك حسابي (`irmEngine.ts`, `taxAndFeeEngine.ts`, `taxGovernanceEngine.ts`, `commissionEngine.ts`) ولا بمستودع البيانات (`irmRepository.ts`) ولا بملفات النسخ الاحتياطي (`.irmbak`).
- جميع معرفات الاختبار (`data-testid`) واختصارات لوحة المفاتيح (`Ctrl+K`, `Escape`) ونظام القفل (`PIN Lock`) والتنبيه الاستباقي للدخول خلال 24 ساعة تعمل بكامل طاقتها.

---

## 7. نتائج الاختبارات والبناء (Tests & Build Verification)

- **فحص الأنواع (`lint_applet` / `tsc --noEmit`)**: نجح بدون أي خطأ (`0 errors`).
- **بناء الإنتاج (`compile_applet` / `npm run build`)**: نجح بالكامل (`Build succeeded`).
- **اختبارات الوحدات والانحدار (`npx tsx --test src/services/*.test.ts`)**:
  - إجمالي الاختبارات: **160 اختباراً** (156 اختباراً سابقاً + 4 اختبارات جديدة لـ `COMMAND 38`).
  - النتيجة: **160 Passed, 0 Failed**.

---

## 8. مقارنة الصور قبل وبعد التنفيذ (Before / After Visual Verification)

تم التقاط وفحص لقطات شاشة حقيقية عبر `playwright-cli` قبل التعديل وبعده عبر مختلف المقاسات وأنماط الكثافة:

| الحالة / المقاس | لقطة قبل التنفيذ (Before) | لقطة بعد التنفيذ (After) | التحسينات البصرية المرصودة |
| :--- | :--- | :--- | :--- |
| **Desktop (`1440×900`) — الوضع القياسي (`Standard`)** | `.playwright-cli/c38-before-desktop-standard.png` | `.playwright-cli/c38-after-desktop-standard.png` | خلفية مساحة العمل الهادئة (`#F1EFEA`) تبرز البطاقات البيضاء بحدود موحدة (`#E2E0D8`)، شريط علوي يتضمن مسار القسم (`القيادة والعمليات / لوحة التحكم`)، بطاقات `EnterpriseKpiCard` بشريط دلالي جانبي وأرقام جدولية واضحة، وعنوان فرعي سليم الاتجاه (`IRM Pro · Enterprise`) في القائمة الجانبية. |
| **Desktop (`1440×900`) — الوضع المدمج (`Compact`)** | — | `.playwright-cli/c38-after-desktop-compact.png` | تقليص حشوة الجداول والبطاقات وارتفاع عناصر التحكم لعرض كثافة بيانات أعلى على نفس الشاشة دون قص أو تداخل. |
| **Desktop (`1440×900`) — الوضع المريح (`Comfortable`)** | — | `.playwright-cli/c38-after-desktop-comfortable.png` | تباعد أوسع وأرقام أكبر للقراءة التنفيذية المريحة. |
| **Desktop (`1440×900`) — النافذة الموحدة (`UnifiedModal`)** | — | `.playwright-cli/c38-after-modal-desktop.png` | ترويسة ملكية موحدة مع حد ذهبي سفلي ناعم وتذييل واضح مع بقاء سياق الشاشة الخلفية محفوظاً. |
| **Tablet (`1024×768`)** | `.playwright-cli/c38-before-tablet.png` | `.playwright-cli/c38-after-tablet.png` | طيّ القائمة الجانبية تلقائياً إلى درج جانبي، وتوزع بطاقات المؤشرات في شبكة ثلاثية/ثنائية متوازنة مع تصغير نافذة التنبيه الاستباقي تلقائياً. |
| **Mobile (`390×844`)** | `.playwright-cli/c38-before-mobile.png` | `.playwright-cli/c38-after-mobile.png` | شريط تنقل سفلي ثابت، شبكة بطاقات متجاوبة من عمودين/عمود واحد، وانعدام تام لأي فيضان أفقي (`scrollWidth <= innerWidth`). |

---

## 9. الإجابة الإلزامية حول الاتصال بالخوادم الخارجية

**سؤال المراجعة المعمارية الإلزامي:** هل تم إضافة أي اتصال بخادم خارجي أو خدمة سحابية أو ذكاء اصطناعي في هذا الكود؟
- **الإجابة:** **لا، مطلقاً.** الكود يعمل بنمط **Offline-First نقي 100%** على الجهاز المحلي، ولم يُضف أي اتصال بأي خادم خارجي أو واجهة برمجية سحابية أو مكتبة خارجية، مع التزام كامل بدستور `SOUL.md` وقواعد `AGENTS.md`.
