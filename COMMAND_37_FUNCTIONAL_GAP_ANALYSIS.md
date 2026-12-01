# COMMAND 37 — P3 FUNCTIONAL GAP ANALYSIS
## التحليل الوظيفي لمنظومة الضرائب والرسوم والتسويات التجارية في IRM Pro
**التاريخ المرجعي للتحليل:** 2026-11-27  
**نطاق التحليل:** قراءة وفحص معمّق للبنية البرمجية والبيانات والواجهات والاختبارات القائمة (Read-Only Analysis — دون أي تعديل برمجي أو مخطط قاعدة بيانات).  
**المرجعية المعمارية:** التطبيق محلي بالكامل (Offline-First عبر `@capacitor-community/sqlite`) مع عزل صارم للعملات (`SAR` مقابل `MAD`) وغياب أي خوادم سحابية لبيانات العملاء.

---

## 1. الملخص التنفيذي

يتمتع نظام **IRM Pro** ببنية مالية ومحاسبية محلية متينة في مسارات الحجز الفردي، العقود الفندقية، دفاتر العملاء والموردين، الفوترة وإدارة أعمار الديون، الإلغاء وعدم الحضور، والعمولات التجارية (التي أُنجزت حتى `COMMAND 36.4`). كما يوفّر النظام منذ `COMMAND 26` نواة أولية لحساب ضريبة البيع والرسوم الإضافية عبر نموذج `ReservationTaxSummary` (`taxBreakdown`) على الحجز، ويدعم `Contract.taxIncluded` / `Contract.taxPercent` على عقود التوريد.

مع ذلك، يكشف الفحص المعمّق للكود الفعلي (`src/types/irm.ts`، `src/services/irmEngine.ts`، `src/services/commissionEngine.ts`، `src/repositories/irmRepository.ts`، وواجهات المستخدم) عن **خلل جوهري في الفصل المحاسبي للضرائب والرسوم العابرة (Pass-Through Taxes & Fees)** وعن غياب منظومة متكاملة للتسويات التجارية والضريبية:

1. **تضخم الأرباح بالضرائب والرسوم (خطر P0):** يُحتسب إجمالي البيع (`totalSellAmount`) شاملاً للضرائب المحسوبة والرسوم الإضافية، ثم يُطرح منه `totalSupplyCost` لحساب `expectedGrossProfit` و`expectedNetProfit` (`src/services/irmEngine.ts:9858-9859` و`5329-5330`). وبذلك تُحسب الضرائب الحكومية (TVA / VAT) ورسوم الإقامة البلدية/السياحية المحصّلة من العميل كأنها **أرباح صافية للوسيط**، ولا يوجد أي دفتر التزام ضريبي (`Tax Liability Ledger`) أو حساب مقاصة ضريبية للموردين أو الدولة.
2. **غياب استخراج الضريبة من الأسعار الشاملة (خطر P0):** عندما يكون `sellPricesIncludeTax === true`، يفرض المحرك `appliedSellTaxPercent = 0` و`computedSellTaxAmount = 0` (`src/services/irmEngine.ts:9832-9843`)، ما يجعل صافي البيع بدون ضريبة في محرك العمولات (`getReservationNetSellExTaxCents`) متطابقاً مع الإجمالي الشامل للضريبة ومشوّهاً لأساس عمولة `NET_SELL_EXCLUDING_TAX`.
3. **انفصال تعديلات الحجز وعروض الأسعار والفواتير عن تفصيل الضريبة (خطر P0):** دالة `amendCustomerReservationTransactional` تعدّل `taxesAndFeesAmount` كرقم مسطح فقط دون تحديث `taxBreakdown` أو إعادة حساب الضريبة النسبية عند تغيّر الليالي/الخصم؛ وتحويل عرض السعر (`convertSalesQuotationToReservationTransactional`) يُسقط ضريبة العرض ضمن `additionalFeesAmount` بنمط شامل الضريبة؛ وبنود الفواتير تعيد تقسيم الصافي على عدد الليالي مع تصفير `taxAmount` تماماً في فواتير الموردين (`buildInvoiceLineItemsFromReservationsPure`).
4. **محدودية التسويات التجارية (خطر P1):** توجد آلية إشعارات دائنة/تعديلات على الفواتير (`applyInvoiceCreditNoteOrAdjustmentTransactional`) وتصحيح سندات الدفع (`reverseOrCorrectFinancialOperationTransactional`) وتعديل تكلفة التوريد (`amendReservationSupplyCostPure`)، لكنها إما مربوطة بدفعة نقدية قائمة أو برقم إجمالي الفاتورة دون تحديث ضريبة البند أو دعم شطب الديون المعدومة وفروق البنوك والخصومات الممولة من المورد/الفندق أو تقارير الإقرار الضريبي.

**الخلاصة التنفيذية:** النظام في وضعه الحالي **`VERIFIED` لإدارة التدفق التجاري الأساسي للفردي والمخزون والدفعات والعمولات** مع تنبيه قانوني صريح داخل الكود (`irmEngine.ts:5744`) بأنه ليس نظاماً ضريبياً معتمداً، لكنه **غير جاهز تشغيلياً ومحاسبياً** لإدارة ملفات ضرائب الفنادق (TVA/VAT ورسوم الإقامة السياحية/البلدية)، أو توزيع أعباء الخصومات والتسويات التجارية بين الوسيط والفندق/المورد والوكالة، أو استخراج تقارير ضريبية مفصولة دون معالجة الفجوات `P0` و`P1` الموثقة أدناه.

---

## 2. تقييم الوضع الحالي الفعلي

تم فحص **المجالات الثلاثة عشر (13)** المطلوبة بالكامل عبر قراءة الكود المصدري والواجهات والاختبارات مباشرة:

### 2.1 العقود والتسعير (`Contract` / `ContractRate`)
- **ما هو موجود:** الحقلان `taxIncluded: boolean` و`taxPercent: number` على `Contract` (`src/types/irm.ts:299-300`)، وحقل `taxPercent: number` على الموسم `ContractRate` (`src/types/irm.ts:263`). دوال `applyContractTaxToNightlyRate` و`getContractNightBuyRate` (`src/services/irmEngine.ts:331-386`) تطبق النسبة على سعر الشراء الليلي فقط إذا كان `taxIncluded === false`.
- **القيود الفعلية:** نسبة ضريبة واحدة مسطحة لكل عقد/موسم، لا يوجد دعم لتعدد الضرائب/الرسوم (مثل: TVA 10% + رسم بلدي 2.5% أو VAT 15% + رسم بلدي 2.5%/5%)، ولا يوجد تمييز لضريبة الفطور/الخدمات الإضافية عن الإيواء، كما أن `createCustomerReservation` لا تقرأ `seasonalRates[].taxPercent` عند تحديد `contractTaxPercent` بل تقرأ `contract.taxPercent` فقط (`irmEngine.ts:9821`).

### 2.2 الحجوزات وتعديلاتها (`CustomerReservation` / `ReservationTaxSummary`)
- **ما هو موجود:** بنية `ReservationTaxSummary` (`src/types/irm.ts:461-469`) تحفظ `taxIncludedInContract`، `contractTaxPercent`، `sellPricesIncludeTax`، `appliedSellTaxPercent`، `computedSellTaxAmount`، `additionalFeesAmount`، و`totalTaxesAndFeesAmount`. محرك الإنشاء (`irmEngine.ts:9810-9883`) وواجهة الإنشاء (`CreateReservationWizardModal.tsx:1929-2069`) يتيحان تحديد سياسة ضريبة البيع وإدخال `additionalFeesAmount` و`extraServicesAmount` و`discountAmount`.
- **القيود الفعلية:**
  - `taxableBaseCents = subtotalSellCents + extraCents - discountCents`؛ وتُحسب الضريبة فقط عندما يكون `sellPricesIncludeTax === false` (`irmEngine.ts:9831-9843`).
  - `totalTaxesAndFeesAmount` تُجمع في `totalSellAmount` وتدخل مباشرة في `expectedGrossProfit` و`expectedNetProfit`!
  - عند التعديل عبر `amendCustomerReservationTransactional` (`irmEngine.ts:6530-7320`) و`AmendReservationModal.tsx:855-870`، يُقبل حقل مسطح وحيد `taxesAndFeesAmount`، ولا يُعاد حساب النسبة أو تحديث `res.taxBreakdown`.

### 2.3 عروض الأسعار (`SalesQuotation` / `SalesQuotationSnapshot`)
- **ما هو موجود:** حقول مسطحة `discountAmount` و`taxesAndFeesAmount` على مستوى العرض واللقطة المجمدة (`src/types/irm.ts:2945-3056`، `irmEngine.ts:19979-19988`، `SalesQuotationsPanel.tsx:717-738`).
- **القيود الفعلية:** لا توجد سياسة `sellPricesIncludeTax` أو نسبة ضريبة في إنشاء العرض، ويُحسب `estimatedGrossProfit = subtotal - estimatedSupplyCost` دون أي خصم أو ضريبة بينما `estimatedNetProfit` يطرح `discountAmount` فقط (`irmEngine.ts:19983-19984`). عند التحويل لحجز (`irmEngine.ts:20492-20493`)، تُمرر `taxesAndFeesAmount` كـ `additionalFeesAmount` وتُفرض `sellPricesIncludeTax = true` الضمنية (بالتالي `computedSellTaxAmount = 0`).

### 2.4 طلبات الموردين وتكاليف التوريد (`SupplierBookingRequest` / `CostAmendmentRecord`)
- **ما هو موجود:** يتم تتبع تكلفة التوريد المقدرة والفعلية (`totalSupplyCost`, `actualSupplyCost`) وتاريخ تعديلها عبر `CostAmendmentRecord` ودالة `amendReservationSupplyCostPure` (`irmEngine.ts:5400-5528`) التي تُحدّث `supplierTransactions` بقيد `ADJUSTMENT`.
- **القيود الفعلية:** لا يوجد تفصيل لضريبة المورد أو الرسوم الحكومية على التوريد (`supplySubtotal`, `supplyTaxAmount`, `supplyFeesAmount`) سواء في `SupplierBookingRequest` أو في `CostAmendmentRecord`.

### 2.5 الفواتير وإشعاراتها (`CustomerInvoice` / `SupplierInvoice` / `InvoiceLineItem`)
- **ما هو موجود:** نموذج فواتير مستقل (`COMMAND 31`) بسطور بنود (`subtotalAmount`, `taxAmount`, `discountAmount`, `totalAmount`)، سجل تعديلات (`InvoiceAdjustmentRecord`)، وتخصيص دفعات متعدد (`InvoicePaymentAllocationRecord`)، وواجهة لإصدار إشعار دائن/تسوية زيادة (`InvoicesAndAgingPanel.tsx:2651-2720`، `applyInvoiceCreditNoteOrAdjustmentTransactional` في `irmEngine.ts:19202-19439`).
- **القيود الفعلية:**
  - `buildInvoiceLineItemsFromReservationsPure` (`irmEngine.ts:16010-16063`) يستنتج `subtotalCents = effectiveTotalCents - taxCents + discCents` ثم يقسم على `nights` ما يخلق كسور سنتات أحياناً، ويدمج `extraServicesAmount` ضمن سعر الليلة، ويُثبّت `taxAmount: 0` و`discountAmount: 0` دائماً لفواتير الموردين.
  - `applyInvoiceCreditNoteOrAdjustmentTransactional` يعدّل `totalAmount` و`creditNotesAndAdjustmentsAmount` فقط دون تحديث `subtotalAmount` أو `taxAmount` أو `lineItems`، وبلا ربط بتعديل تكلفة الحجز أو استرداد ضريبة المبيعات.
  - `syncLinkedInvoicesForReservationInDraft` (`irmEngine.ts:16220-16340`) لا يحدّث `inv.taxAmount` ولا `inv.lineItems` عند تعديل الحجز، ويستخدم `r.totalSellAmount` الجديد بدلاً من `inv.originalTotalAmount` عند حساب فارق التعديلات.
  - لا توجد أرقام ضريبية للعميل/الوكالة أو المورد على الفاتورة (`BusinessProfile.taxNumber` فقط موجود)، ولا تمييز بين فاتورة ضريبية ومطالبة تجارية/إشعار تسوية.

### 2.6 الدفعات والاستردادات والدفاتر والتصحيحات (`Payment` / `Refund` / `FinancialCorrectionRecord`)
- **ما هو موجود:** حساب سنتات صحيح (`toCents`/`fromCents`)، دفتران منفصلان للعملاء والموردين، صندوق/بنك (`FinancialAccount` + `CashMovement`)، وسجل `FinancialCorrectionRecord` الذي يدعم عكس/تصحيح الدفعات (`reverseOrCorrectFinancialOperationTransactional` في `irmEngine.ts:3960-4200`) وتعديلات الإلغاء/التعديل.
- **القيود الفعلية:** `reverseOrCorrectFinancialOperationTransactional` مصمم حصراً لتصحيح أو عكس سند دفع موجود (`originalPaymentId`)، وليس لتسوية فروق بنكية، رسوم تحويل، شطب ديون معدومة، أو خصومات تجارية غير نقدية خارج نطاق الفواتير.

### 2.7 المصروفات (`Expense`)
- **ما هو موجود:** تصنيفان (`OPERATIONAL` مثل `BANK_FEES` و`RENT`، و`RESERVATION` مثل `EXTRA_FEES` و`HOTEL_SERVICES` و`TRANSPORT`) في `recordExpenseTransactional` (`irmEngine.ts:8255-8450`).
- **القيود الفعلية:** مبلغ مسطح واحد فقط (`amount`)؛ لا يوجد حقل لضريبة المدخلات القابلة للاسترداد (`inputVatAmount`) أو نسبة الضريبة على المصروف أو الرقم الضريبي للمستفيد، رغم وجود `receiptOrInvoiceRef`.

### 2.8 الإلغاء وعدم الحضور (`Cancellation & No-Show`)
- **ما هو موجود:** منظومة متقدمة (`COMMAND 30`) لاحتساب الغرامات (`computePartyPenaltyAmountCentsPure`, `previewReservationCancellationOrNoShowPure`, `executeReservationCancellationOrNoShowTransactional`, `waiveOrReduceCancellationPenaltyTransactional`).
- **القيود الفعلية:** عند احتساب غرامة بنسبة (`PERCENTAGE`) أو غير مستردة (`NON_REFUNDABLE`)، تُطبّق النسبة على `totalSellAmount` و`totalSupplyCost` **شاملةً للضرائب والرسوم العابرة** (`irmEngine.ts:13688-13715`)؛ بينما في قاعدة الليالي (`NIGHTS`) تُجمع أسعار الليالي من الغرف دون أي ضرائب أو رسوم (`irmEngine.ts:13730-13743`). وعند المزامنة مع الفواتير بعد الإلغاء (`irmEngine.ts:16026`) يُصفّر `taxCents = 0` مما لا يعكس أي ضريبة مطبقة على غرامات الإلغاء إذا تطلبها النظام المحلي.

### 2.9 العمولات (`commissionEngine.ts` / `commissionOperationsEngine.ts`)
- **ما هو موجود:** حساب حتمي ممتاز يقرأ `getReservationNetSellExTaxCents = totalSellAmount - taxesAndFeesAmount` (`src/services/commissionEngine.ts:137-144`) ويجمد لقطة الحساب (`CommissionCalculationSnapshot`) ويدعم استرداد العمولات والمقاصة غير النقدية.
- **القيود الفعلية:** يعتمد كلياً على دقة `taxesAndFeesAmount` في الحجز؛ وبسبب عدم فك الضريبة عند `sellPricesIncludeTax === true`، يرتفع صافي البيع المستبعد للضريبة (`NET_SELL_EXCLUDING_TAX`) وهامش الربح (`GROSS_MARGIN`) بقيمة الضريبة المضمنة في السعر. كما لا توجد ضريبة مستقطعة (`Withholding Tax`) أو ضريبة قيمة مضافة على عمولة المسوّق/الوكيل إن كان خاضعاً للضريبة.

### 2.10 التقارير المالية والربحية ومؤشرات الأداء (`App.tsx` / `FinanceStatementsAndCashView.tsx` / `OperationsReportsAndSettingsView.tsx`)
- **ما هو موجود:** فصل صارم لـ SAR وMAD، تمييز بين الربح المتوقع والمحقق وإيقاف الاعتراف بالربح قبل تأكيد التكلفة (`calculateDetailedReservationProfitabilityPure`)، و8 فحوص مطابقة مالية (`buildFinancialReconciliationReportPure`) تتضمن إقرار حوكمة صريح في `irmEngine.ts:5744` بأن التطبيق ليس نظاماً محاسبياً قانونياً أو ضريبياً معتمداً (TVA/IS/ZATCA).
- **القيود الفعلية:** إجماليات المبيعات (`totalSellAmount`) والربح المتوقع والمحقق في لوحة التحكم (`App.tsx:517-522`) وتقارير الربحية (`FinanceStatementsAndCashView.tsx:1962-2017`) وتقارير العملاء (`OperationsReportsAndSettingsView.tsx:1040,1172`) تتضمن جميعها `taxesAndFeesAmount` دون عزل صافي الإيراد من الضرائب والرسوم.

### 2.11 الوثائق والمرفقات والطباعة والتصدير (`Attachment` / `BusinessProfile` / `exportService.ts`)
- **ما هو موجود:** نظام مرفقات موحد مع Hash SHA-256 (`COMMAND 34`)، وحقل `BusinessProfile.taxNumber` يظهر في ترويسة التصدير (`exportService.ts:36-37`).
- **القيود الفعلية:** لا توجد حقول ضريبية على `Customer` (`src/types/irm.ts:388-414`) أو `Supplier` (`src/types/irm.ts:207-229`) أو `Hotel` (`src/types/irm.ts:179-205`)، ولا يظهر ملخص ضريبي مفصل أو بيانات ضريبية نظامية في مستندات الفاتورة/العرض المطبوعة.

### 2.12 الأرشفة والنسخ الاحتياطي والاستعادة (`archiveEngine.ts` / `backupFormatEngine.ts`)
- **ما هو موجود:** الأرشفة غير التدميرية تحفظ بيانات الحجز والفاتورة والمصروف، وصيغة `.irmbak` (`V2`) تحفظ اللقطة الكاملة `IrmDatabaseSnapshot` بما فيها `taxBreakdown`, `adjustments`, `financialCorrections`, `costAmendments` مع فحوص تكامل صارمة.
- **القيود الفعلية:** أي كيانات جديدة مستقبلية (مثل قواعد الضرائب، قيود التزامات الضريبة، التسويات التجارية المستقلة) ستتطلب تحديث قوائم الأرشفة وأهلية الإغلاق المالي (عدم أرشفة سجل عليه التزام ضريبي معلق غير مسوى إن تقرر ذلك) وتحديث فحوص التحقق في `backupFormatEngine.ts`.

### 2.13 الصلاحيات وسجل التدقيق والموافقات (`seedData.ts` / `AuditLog`)
- **ما هو موجود:** صلاحيات دقيقة للفواتير (`INVOICE_CREATE`, `INVOICE_VOID`, `INVOICE_SETTINGS_MANAGE`) والعمولات والأرشفة والمرفقات، وآلية `Creator !== Approver` في إعفاءات الغرامات والائتمان.
- **القيود الفعلية:** لا توجد صلاحيات مستقلة لاعتماد الخصومات الاستثنائية، تعديل إعدادات الضرائب، إصدار التسويات التجارية / شطب الديون، أو تجاوز الضريبة الافتراضية للعقد أثناء إنشاء الحجز (حيث يسمح المعالج حالياً بتغيير السياسة والنسبة بحرية دون حد أو موافقة!).

---

## 3. جدول الوظائف الموجودة والمكتملة والناقصة

| المجال / النطاق | الوظيفة / الميزة | الحالة التصنيفية | الملاحظات والأدلة من الكود المصدري |
|---|---|---|---|
| **أ. الضرائب** | ضريبة عقد التوريد الأساسية (`taxIncluded`, `taxPercent`) | `PARTIALLY VERIFIED` | موجودة في `Contract` و`applyContractTaxToNightlyRate` (`irmEngine.ts:331-386`)، لكنها تقبل نسبة واحدة فقط وتُهمل في حالة `taxIncluded=true`. |
| **أ. الضرائب** | ضريبة الموسم على العقد (`ContractRate.taxPercent`) | `PARTIALLY VERIFIED` | مستخدمة في `getContractNightBuyRate` و`compareHotelSupplierContractsPure`، لكن `createCustomerReservation` تتجاهلها وتقرأ `contract.taxPercent` فقط (`irmEngine.ts:9821`). |
| **أ. الضرائب** | ملخص ضريبة البيع بالحجز (`ReservationTaxSummary`) | `PARTIALLY VERIFIED` | موجود ومختبر (`irmEngine.test.ts:6208-6586`)، لكنه يعطل الحساب عند `sellPricesIncludeTax=true` ويُدمج في الربح ويفشل في مزامنة تعديل الحجز. |
| **أ. الضرائب** | محرك ضرائب متعدد الشرائح (VAT + رسم سياحي/بلدي + ضريبة خدمات) | `NOT VERIFIED` | غير موجود؛ لا يوجد كيان `TaxRule` أو مصفوفة بنود ضريبية للحجز أو الفاتورة. |
| **أ. الضرائب** | فك الضريبة المضمنة (Back-calculation لـ Tax Inclusive) | `NOT VERIFIED` | عند `sellPricesIncludeTax=true` تُجبر `computedSellTaxAmount = 0` (`irmEngine.ts:9832-9833`). |
| **أ. الضرائب** | ضريبة الهامش (Margin Scheme) مقابل الضريبة على كامل المبلغ | `NOT VERIFIED` | غير موجود نهائياً؛ لا يوجد تمييز لنموذج الوساطة (الوكيل المفوض vs الشراء وإعادة البيع). |
| **أ. الضرائب** | عزل الضريبة عن الربح + دفتر التزامات ضريبية (`Tax Payable / Recoverable`) | `NOT VERIFIED` | غير موجود؛ الضرائب والرسوم تزيد `expectedGrossProfit` و`realizedProfit` مباشرة. |
| **أ. الضرائب** | الرقم الضريبي والتسجيل القانوني للعميل والمورد والفندق (`ICE/IF/VAT`) | `NOT VERIFIED` | موجود فقط `BusinessProfile.taxNumber` (`src/types/irm.ts:158`)؛ غير موجود في `Customer` أو `Supplier` أو `Hotel`. |
| **أ. الضرائب** | ضريبة المدخلات على المصروفات (`Expense VAT`) | `NOT VERIFIED` | غير موجود في `Expense` أو `recordExpenseTransactional` (`irmEngine.ts:8255`). |
| **أ. الضرائب** | تقارير الإقرار الضريبي الدورية (TVA / VAT Output vs Input) | `NOT VERIFIED` | غير موجود في التقارير المالية أو الصناديق. |
| **ب. الرسوم** | حقل الرسوم الإضافية على الحجز (`additionalFeesAmount`) والخدمات الإضافية | `VERIFIED` | موجود في `createCustomerReservation` و`CreateReservationWizardModal`، لكن كرقم إجمالي واحد دون تصنيف أو ربط بالليالي/الأفراد. |
| **ب. الرسوم** | رسوم الإقامة السياحية/البلدية (لكل شخص/ليلة/غرفة أو شرائح نجوم الفندق) | `NOT VERIFIED` | غير موجود؛ `additionalFeesAmount` يدوي وبسيط ولا يحسب تلقائياً حسب `nightsCount` × `totalGuestsCount`. |
| **ب. الرسوم** | التفرقة بين رسم الوسيط (إيراد) ورسم الفندق/الدولة (التزام عابر) | `NOT VERIFIED` | جميع الرسوم تُضاف لـ `totalSellAmount` وتُحسب كربح للوسيط. |
| **ب. الرسوم** | رسوم التحويلات البنكية/بوابات الدفع المرتبطة بالتحصيل | `PARTIALLY VERIFIED` | يوجد فقط تصنيف مصروف تشغيلي عام `BANK_FEES` (`types/irm.ts:913`) دون ربط بسند دفع معين أو استقطاع من تحصيل عميل. |
| **ج. الخصومات والتعديلات** | خصم مسطح على الحجز وعرض السعر والفاتورة (`discountAmount`) | `VERIFIED` | موجود ومختبر؛ يطرح من `taxableBase` في الإنشاء ومن الإجمالي في العرض والفاتورة. |
| **ج. الخصومات والتعديلات** | خصم نسبي (%) أو خصم لليلة/لغرفة أو حسب نوع العميل | `NOT VERIFIED` | غير موجود؛ الإدخال رقمي مسطح فقط. |
| **ج. الخصومات والتعديلات** | تحديد الطرف المتحمل للخصم (وسيط vs مورد/فندق vs عمولة وكالة) | `NOT VERIFIED` | غير موجود؛ أي خصم يخفض `totalSellAmount` فقط فيتحمله الوسيط بالكامل 100%. |
| **ج. الخصومات والتعديلات** | حدود صلاحيات وموافقات الخصم وتعديل الضريبة (`RBAC & Caps`) | `NOT VERIFIED` | لا توجد سقوف خصم أو موافقة مدير للخصم الكبير أو لتغيير سياسة ضريبة العقد. |
| **د. التسويات التجارية** | تعديل تكلفة التوريد للحجز (`amendReservationSupplyCostPure`) | `VERIFIED` | موجود ويعمل مع `CostAmendmentRecord` و`supplierTransactions` (`irmEngine.ts:5400-5528`). |
| **د. التسويات التجارية** | إشعار دائن / تسوية زيادة على فاتورة مصدرة (`applyInvoiceCreditNoteOrAdjustmentTransactional`) | `PARTIALLY VERIFIED` | يعمل ويحدث الرصيد والدفتر (`irmEngine.ts:19202`)، لكنه لا يعدل `taxAmount`/`subtotalAmount`/`lineItems` وتنقصه اختبارات التزامن الضريبي. |
| **د. التسويات التجارية** | عكس/تصحيح سند دفع (`reverseOrCorrectFinancialOperationTransactional`) | `VERIFIED` | يعمل ومربوط بالدفعة والصندوق والدفتر (`irmEngine.ts:3960-4200`). |
| **د. التسويات التجارية** | تسوية تعديل الحجز (`amendCustomerReservationTransactional`) | `PARTIALLY VERIFIED` | يحدّث دفاتر العميل والمورد عند تغيير الإجماليات، لكنه لا يعيد احتساب الضرائب ولا يحدّث `taxBreakdown` ولا بنود الفاتورة. |
| **د. التسويات التجارية** | التسوية التجارية المستقلة (خصومات ما بعد الفوترة، شطب ديون، فروق بنكية، تسوية غير نقدية بين حسابات) | `NOT VERIFIED` | غير موجود؛ غير مدعوم خارج إطار تعديل الحجز أو فاتورة بعينها أو مقاصة العمولات (`COMMAND 36.2`). |
| **د. التكامل والحفظ** | حفظ لقطات الضرائب والتسويات الحالية في الأرشيف و`.irmbak` | `VERIFIED` | `archiveEngine.ts` و`backupFormatEngine.ts` يحفظان `IrmDatabaseSnapshot` كاملة، كما يُختبر الحفاظ على `taxBreakdown` في `irmEngine.test.ts:6500+`. |
| **د. الصلاحيات** | صلاحيات تعديل الفاتورة وإصدار الإشعار الدائن | `PARTIALLY VERIFIED` | يستخدم `INVOICE_VOID` أو `INVOICE_SETTINGS_MANAGE` (`irmRepository.ts:5569`) ولا توجد صلاحية مستقلة للتسويات التجارية/الضريبية. |

---

## 4. الفجوات التجارية والمالية المكتشفة (مصنفة حسب الخطورة)

### الأولوية الحرجة `P0` (تشويه جوهري للأرقام المالية والربحية والضرائب)

#### فجوة P0-01: احتساب الضرائب والرسوم العابرة ضمن أرباح الوسيط
- **الوصف:** في حساب الحجز (`irmEngine.ts:9854-9859`) وفي محرك الربحية (`irmEngine.ts:5325-5330`) وفي مؤشرات لوحة التحكم (`App.tsx:517-522`) وتقارير المبيعات (`FinanceStatementsAndCashView.tsx:1962-2017`)، يُجمع مبلغ الضرائب والرسوم (`taxesAndFeesAmount`) في `totalSellAmount`، ثم تُحسب الأرباح بالمعادلة: `expectedGrossProfit = totalSellAmount - totalSupplyCost`.
- **السيناريو التشغيلي المتأثر:** حجز سعر بيعه الصافي 1,000 MAD، تكلفة التوريد شاملة الضريبة 900 MAD (الربح الفعلي 100 MAD أو أقل بعد ضريبة الهامش/البيع)، وعند تفعيل ضريبة بيع 20% + رسم بلدي 50 MAD يصبح `totalSellAmount = 1,250` ويسجل النظام ربحاً قدره **350 MAD** (تضخيم +250% وهمياً!).
- **الأثر التجاري/المالي/القانوني:** قرارات تسعير وعمولات ومصروفات مبنية على أرباح وهمية؛ خطر عجز نقدي عند مطالبة مصلحة الضرائب أو الفندق بتحويل الضرائب والرسوم المحصّلة؛ وعدم إمكانية مطابقة الإقرار الضريبي.
- **الحل المقترح:** فصل نموذج الحجز والفاتورة إلى مكونات صريحة: `netSellAmount` (إيراد الوسيط/البيع الصافي)، `passThroughTaxAmount`، `brokerFeeAmount` (إيراد رسوم خدمة الوسيط)، `passThroughFeeAmount` (رسوم سياحية/بلدية/فندقية)، مع إعادة صياغة معادلة `expectedGrossProfit` و`realizedProfit` لتعزل المبالغ العابرة حسب النموذج الضريبي المعتمد.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/services/commissionEngine.ts`, `src/App.tsx`, `src/components/FinanceStatementsAndCashView.tsx`, `src/components/OperationsReportsAndSettingsView.tsx`.
- **الاختبارات المطلوبة:** اختبارات وحدة تؤكد عدم تغير الربح الصافي عند إضافة رسم عابر أو ضريبة محصّلة للغير، وفصل التزام الضريبة في التقارير والدفاتر.

#### فجوة P0-02: تصفير الضريبة عند تفعيل خيار «سعر البيع شامل الضريبة» (`sellPricesIncludeTax = true`)
- **الوصف:** عندما يكون `sellPricesIncludeTax === true`، يفرض المحرك (`irmEngine.ts:9831-9843`) `appliedSellTaxPercent = 0` و`computedSellTaxAmount = 0`. بالتالي يصبح `taxesAndFeesAmount` يساوي فقط `additionalFeesAmount`.
- **السيناريو التشغيلي المتأثر:** حجز بسعر شامل الضريبة 1,150 SAR (شامل 15% VAT بقيمة 150 SAR). يُخزن النظام `computedSellTaxAmount = 0`، وعند احتساب عمولة مبيعات بقاعدة `NET_SELL_EXCLUDING_TAX` (`commissionEngine.ts:137`) يطرح النظام `0` ويحسب العمولة على 1,150 SAR بدلاً من 1,000 SAR! كما تصدر الفاتورة بضريبة = `0`.
- **الأثر التجاري/المالي/القانوني:** دفع عمولات مبيعات على ضريبة القيمة المضافة؛ عدم إمكانية إظهار قيمة الضريبة في الفاتورة الشاملة رغم إلزامية ذلك نظامياً؛ وتضارب مع حقل `appliedSellTaxPercent` الذي يظل مخفياً أو صفراً.
- **الحل المقترح:** دعم استخراج الضريبة من السعر الشامل (`taxCents = grossCents - Math.round(grossCents / (1 + rate/100))` أو عبر `taxFactor`) مع حفظ `appliedSellTaxPercent` الحقيقي حتى عندما يكون `sellPricesIncludeTax === true`، وتمييز الضريبة المستخرجة في `taxBreakdown` والفاتورة.
- **الملفات المتأثرة:** `src/services/irmEngine.ts`, `src/types/irm.ts`, `src/components/CreateReservationWizardModal.tsx`, `src/services/commissionEngine.ts`.
- **الاختبارات المطلوبة:** اختبار حساب الحجز والعمولة والفاتورة لسعر شامل 1,150 (15%) مقابل سعر غير شامل 1,000 (+15%) والتحقق من تطابق صافي البيع والضريبة المستخرجة (`150`) في الحالتين.

#### فجوة P0-03: كسر `taxBreakdown` وعدم إعادة احتساب الضرائب عند تعديل الحجز (`AmendReservation`)
- **الوصف:** دالة `amendCustomerReservationTransactional` و`previewCustomerReservationAmendmentPure` (`irmEngine.ts:6530-7320`) تقبل فقط `taxesAndFeesAmount` كرقم مسطح دون `sellPricesIncludeTax` أو `appliedSellTaxPercent` أو `additionalFeesAmount`، ولا تقوم بتحديث `res.taxBreakdown` إطلاقاً.
- **السيناريو التشغيلي المتأثر:** إنشاء حجز بليلتين وضريبة 10% (ضريبة = 200، `taxBreakdown.totalTaxesAndFeesAmount = 200`)، ثم تعديله إلى 4 ليالٍ أو تطبيق خصم 500 عبر `AmendReservationModal`. إما أن تبقى الضريبة 200 خطأً أو يعدلها المستخدم يدوياً فتصبح `res.taxesAndFeesAmount = 400` بينما `res.taxBreakdown.totalTaxesAndFeesAmount = 200`.
- **الأثر التجاري/المالي/القانوني:** تناقض البيانات الداخلية على سجل الحجز نفسه، أخطاء متكررة في احتساب الضرائب بعد تعديل التواريخ أو الغرف أو الخصومات، وعدم تطابق بنود الفاتورة المحدثة.
- **الحل المقترح:** تمرير هيكل الضريبة الكامل في `ReservationAmendmentInput` وإعادة تشغيل محرك احتساب الضرائب والرسوم الموحد تلقائياً عند أي تعديل على الغرف/الليالي/الخصم/الخدمات مع تحديث `res.taxBreakdown` و`FinancialCorrectionRecord` وتوثيق الفارق الضريبي.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/components/AmendReservationModal.tsx`.
- **الاختبارات المطلوبة:** اختبار تعديل حجز بزيادة الليالي وتعديل الخصم والتأكد من تحديث `computedSellTaxAmount` و`taxBreakdown` وتطابقهما مع `taxesAndFeesAmount` ومع الفواتير المرتبطة.

#### فجوة P0-04: خلل مزامنة وبناء ضرائب وخصومات الفواتير وإشعارات الفوترة
- **الوصف:** ثلاث نقاط مترابطة:
  1. `buildInvoiceLineItemsFromReservationsPure` (`irmEngine.ts:16010-16063`) يستخرج `subtotal` عكسياً ثم يقسمه على `nights` ما ينتج عنه فروق تقريب ويُخفي `extraServicesAmount` داخل سعر الليلة، ويصفّر `taxAmount` و`discountAmount` دائماً في فواتير الموردين (`SUPPLIER`).
  2. `syncLinkedInvoicesForReservationInDraft` (`irmEngine.ts:16220-16340`) عند تعديل الحجز يغيّر `inv.totalAmount` و`creditNotesAndAdjustmentsAmount` دون تحديث `inv.subtotalAmount` أو `inv.taxAmount` أو `inv.discountAmount` أو `inv.lineItems`، بل ويحسب `creditNotesAndAdjustmentsAmount` استناداً إلى `r.totalSellAmount` الجديد بدلاً من `originalTotalAmount` للحجوزات النشطة.
  3. `applyInvoiceCreditNoteOrAdjustmentTransactional` (`irmEngine.ts:19202-19439`) يغير إجمالي الفاتورة بدون أثر على وعاء الضريبة (`taxAmount`) أو إشعار ضريبي مرتبط (`Debit/Credit Note Tax Breakdown`).
- **السيناريو التشغيلي المتأثر:** إصدار فاتورة عميل لحجز بمبلغ 1,000 + ضريبة 150 + خدمة إضافية 100، ثم تعديل الحجز أو إصدار إشعار دائن بمبلغ 230. تبقى خانة `taxAmount` في الفاتورة 150 دون تغيير، ويبقى جدول البنود القديم كما هو، ما يفسد مطابقة الإقرار الضريبي وطباعة الفاتورة.
- **الأثر التجاري/المالي/القانوني:** عدم تطابق مجموع أسطر الفاتورة (`subtotal + tax - discount`) مع `totalAmount`؛ وإصدار فواتير/إشعارات دائنة غير متزنة ضريبياً.
- **الحل المقترح:** بناء بنود الفاتورة بصراحة (سطر إقامة، سطر خدمات إضافية، تفصيل ضرائب/رسوم)، فصل `taxAmount` و`discountAmount` للموردين أيضاً، وإلزام دالتي `syncLinkedInvoices` و`applyInvoiceCreditNoteOrAdjustmentTransactional` بتحديث/إصدار تفصيل الضريبة في الإشعار وحفظ اتزان المعادلة: `subtotal + tax - discount - adjustments = totalAmount`.
- **الملفات المتأثرة:** `src/services/irmEngine.ts`, `src/types/irm.ts`, `src/components/InvoicesAndAgingPanel.tsx`.
- **الاختبارات المطلوبة:** اختبار مطابقة بنود الفاتورة للخدمات والضرائب قبل وبعد تعديل الحجز وبعد تطبيق إشعار دائن/مدين، واختبار فواتير الموردين الخاضعة للضريبة.

---

### الأولوية العالية `P1` (ضرورية للعمليات التجارية اليومية والمحاسبة السليمة)

#### فجوة P1-01: غياب محرك الضرائب متعدد الطبقات والرسوم المهيكلة (TVA/VAT + رسوم سياحية/بلدية)
- **الوصف:** النظام يدعم نسبة ضريبة واحدة فقط (`appliedSellTaxPercent`) ومبلغاً يدوياً وحيداً (`additionalFeesAmount`). في القطاع الفندقي المغربي والسعودي قد تتعايش عدة ضرائب ورسوم في الحجز نفسه (مثل ضريبة قيمة مضافة بنسبة مئوية + رسم بلدي/إقامة سياحية محسوب بالليلة/الشخص/الفرد، أو ضريبة مختلفة على الوجبات مقارنة بالغرف).
- **السيناريو التشغيلي المتأثر:** فندق في مراكش أو مكة/المدينة تتضمن فاتورته ضريبة مبيعات نسبية + رسم بلدي/سياحي ثابت لكل شخص في الليلة + رسم خدمة. يضطر الموظف الآن لحسابها خارج التطبيق بالآلة الحاسبة وجمعها في رقم واحد يدوي في `additionalFeesAmount`!
- **الأثر التجاري/المالي/القانوني:** أخطاء بشرية متكررة، ضياع إمكانية تحليل مكونات السعر أمام العميل في عرض السعر والفاتورة، واستحالة فرض سياسات ضريبية تلقائية حسب الدولة/المدينة/تصنيف الفندق.
- **الحل المقترح:** تصميم جدول قواعد ضرائب ورسوم مرنة (`TaxAndFeeRule`) مع خيار الحساب التلقائي لكل حجز (`PERCENTAGE_OF_BASE`, `PERCENTAGE_INCLUSIVE`, `PER_NIGHT`, `PER_ROOM_NIGHT`, `PER_PERSON_NIGHT`, `FIXED`) وتخزين تفصيل البنود (`taxAndFeeLines[]`) في الحجز والعرض والفاتورة.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/components/CreateReservationWizardModal.tsx`, `src/components/SalesQuotationsPanel.tsx`, `src/components/ContractsAndInventoryView.tsx`.
- **الاختبارات المطلوبة:** اختبارات حساب مركبة لعدة ضرائب ورسوم متتالية أو متوازية مع التحقق من التدوير لأقرب سنت (`toCents`/`fromCents`).

#### فجوة P1-02: غياب ضرائب التوريد والمقاصة الضريبية (Input vs Output Tax) وتجاهل `ContractRate.taxPercent`
- **الوصف:** لا يحتوي الحجز على `supplyTaxBreakdown` ولا فواتير الموردين على `taxAmount` فعلي. كما أن `createCustomerReservation` (`irmEngine.ts:9821`) يقرأ `contract.taxPercent` متجاهلاً `seasonalRates[].taxPercent`.
- **السيناريو التشغيلي المتأثر:** استلام فاتورة مورد فندقي بأسعار صافية تضاف عليها ضريبة مختلفة في موسم الذروة أو تخضع فيها تكلفة التوريد لضريبة مدخلات قابلة للاسترداد؛ لا يتمكن المحاسب من تسجيل مبلغ الضريبة في فاتورة المورد أو التحقق من مطابقته للعقد.
- **الأثر التجاري/المالي/القانوني:** عدم توفر بيانات ضريبة المدخلات مقابل المخرجات، ومخاطر قبول فواتير موردين بفروق ضريبية غير مكتشفة.
- **الحل المقترح:** إضافة تفصيل ضريبي صريح على التوريد (`supplyTaxBreakdown`) في الحجز وطلب المورد وفاتورة المورد، وقراءة `ContractRate.taxPercent` فعلياً عند تسعير كل ليلة في المعالج ومحرك الإنشاء.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/components/CreateReservationWizardModal.tsx`, `src/components/InvoicesAndAgingPanel.tsx`.
- **الاختبارات المطلوبة:** اختبار تسعير ليلة موسمية بنسبة ضريبة مختلفة عن العقد الرئيسي، واختبار إنشاء فاتورة مورد بتفصيل ضريبة التوريد.

#### فجوة P1-03: عدم معالجة الضرائب والرسوم في الغرامات وإلغاء الحجوزات (`Cancellation & No-Show`)
- **الوصف:** دالة `computePartyPenaltyAmountCentsPure` (`irmEngine.ts:13675-13749`) تطبق `PERCENTAGE` و`NON_REFUNDABLE` على `totalSellAmount` (الشامل للضرائب والرسوم الحكومية)، بينما `NIGHTS` تحسب أسعار الغرف الصافية فقط دون ضرائب أو رسوم، وتُصفّر المزامنة الفاتورية الضريبة تماماً عند الإلغاء (`irmEngine.ts:16026`).
- **السيناريو التشغيلي المتأثر:** إلغاء حجز غير مسترد بقيمة 1,000 + رسم إقامة سياحي 100 MAD؛ يُلزم النظام العميل بدفع الرسم السياحي عن ليالٍ لم يقم فيها النزيل بالفعل، بينما في سياسة غرامة «ليلة واحدة» لا يحتسب أي ضريبة على الغرامة رغم أن الغرامة قد تتطلب أو لا تتطلب ضريبة حسب قانون البلد.
- **الأثر التجاري/المالي/القانوني:** نزاعات مع العملاء والوكالات على تحصيل رسوم إقامة لليالٍ غير مستهلكة، وتشوه الإيراد الناتج عن الغرامات.
- **الحل المقترح:** فصل وعاء احتساب الغرامة (`Room Base` vs `Gross Sell`) واستبعاد الرسوم العابرة غير المستحقة عند الإلغاء مع إضافة إعداد صريح في سياسة الضرائب حول خضوع غرامة الإلغاء/No-Show للضريبة من عدمه.
- **الملفات المتأثرة:** `src/services/irmEngine.ts`, `src/types/irm.ts`, `src/components/CancellationAndNoShowModal.tsx`.
- **الاختبارات المطلوبة:** اختبارات إلغاء وNo-Show لسياسات `NIGHTS` و`PERCENTAGE` و`NON_REFUNDABLE` مع وجود رسوم إقامة وضرائب، للتحقق من عدم تحميل رسوم إقامة غير مستهلكة.

#### فجوة P1-04: فقدان تفصيل الضريبة والخصم في عروض الأسعار (`SalesQuotation`) وتشوه تحويلها لحجز
- **الوصف:** إنشاء عرض السعر (`irmEngine.ts:19979-19988`) يقبل `taxesAndFeesAmount` و`discountAmount` كرقمين مسطحين فقط دون نسبة ضريبة أو شمولية، وعند التحويل لحجز (`irmEngine.ts:20492-20493`) يوضع المبلغ بالكامل في `additionalFeesAmount` وتُضيع معلومة الضريبة النسبية. كما يُقدّر سعر الشراء افتراضياً بنسبة `0.8` عند غيابه في العرض (`irmEngine.ts:19956`) ويُحفظ سعر صرف ثابت افتراضي `0.37` في لقطة العرض (`irmEngine.ts:20005`).
- **السيناريو التشغيلي المتأثر:** إرسال عرض سعر مفصل لوكالة سفر يظهر ضريبة 10% + رسوم بلدية، وعند تحويله لحجز مؤكد يتحول البند الضريبي إلى رسم ثابت مسطح بدون نسبة ولا يتحدث مع تعديل الليالي!
- **الأثر التجاري/المالي/القانوني:** عدم تطابق مستند عرض السعر مع الفاتورة والحجز المحوّل، وخطأ حساب الضريبة والعمولة بعد التحويل.
- **الحل المقترح:** نقل نفس بنية `taxBreakdown` وبنود الضرائب والرسوم والخصومات إلى `SalesQuotation` و`SalesQuotationSnapshot` وتمريرها بحالتها الدقيقة عند التحويل لحجز.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/components/SalesQuotationsPanel.tsx`.
- **الاختبارات المطلوبة:** اختبار دورة حياة عرض سعر (إنشاء بنسبة ضريبة + رسم + خصم -> إصدار -> قبول -> تحويل لحجز) والتحقق من تطابق القيم والضرائب 100%.

#### فجوة P1-05: غياب تحديد «الطرف المتحمل للخصم» وآلية الخصم النسبي/التجاري ومنظومة الموافقات
- **الوصف:** كل خصم يُدخل على الحجز أو العرض يخفض `totalSellAmount` فقط دون المساس بـ `totalSupplyCost` (يتحمله الوسيط بالكامل)، ولا يوجد خصم نسبي (%) ولا سقف صلاحية في RBAC يمنع الموظف من منح خصم يسبب خسارة (تحت `totalSupplyCost`) أو من تصفير ضريبة العقد في `CreateReservationWizardModal`.
- **السيناريو التشغيلي المتأثر:** منح خصم ترويجي متفق عليه مع الفندق بنسبة 10% (المفترض أن يخفض تكلفة التوريد أيضاً)، أو قيام موظف حجوزات بتعديل خصم إلى 50% أو تغيير خيار «سعر البيع شامل الضريبة» دون مراجعة أو موافقة.
- **الأثر التجاري/المالي/القانوني:** تآكل هامش الربح دون رقابة، وصعوبة تسوية الخصومات المشتركة مع الموردين في كشف الحساب.
- **الحل المقترح:** إضافة نوع تمويل الخصم (`BROKER_ABSORBED` / `SUPPLIER_REBATE` / `SHARED`)، دعم الخصم النسبي والثابت، ووضع عتبات موافقة (`Discount/Tax Override Approval` بقاعدة `Creator !== Approver`) وصلاحيات RBAC مخصصة.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/repositories/irmRepository.ts`, `src/repositories/seedData.ts`, `src/components/CreateReservationWizardModal.tsx`, `src/components/AmendReservationModal.tsx`.
- **الاختبارات المطلوبة:** اختبارات رفض الخصم/تجاوز الضريبة فوق السقف المسموح للموظف دون موافقة معتمد ثانٍ، واختبار أثر `SUPPLIER_REBATE` على حساب المورد والربحية.

#### فجوة P1-06: غياب التسويات التجارية والمالية المستقلة (شطب الديون، فروق التحصيل البنكي، الخصومات الجماعية، مقاصة العميل-المورد)
- **الوصف:** التسويات غير النقدية الحالية مقتصرة على تعديل الحجز، إشعارات دائن الفواتير، تعديل تكلفة التوريد، ومقاصة استرداد العمولات. لا يوجد سجل موحد للتسويات التجارية والمالية (`CommercialAdjustment` / `SettlementAdjustment`) لشطب رصيد هالك (`Bad Debt Write-Off`)، أو تسوية فروق تحويلات بنكية/عمولات بطاقات صغيرة (`Small Balance / Bank Variance Write-off`)، أو منح خصم حجم مبيعات نهاية موسم (`Volume Rebate`) غير مربوط بفاتورة واحدة.
- **السيناريو التشغيلي المتأثر:** عميل حوّل مبلغ 9,985 SAR لسداد فاتورة قيمتها 10,000 SAR بسبب رسوم حوالة بنكية 15 SAR مقتطعة في الوسط، فيبقى الحجز والفاتورة معلقين بـ `PARTIALLY_PAID (15 SAR)` للأبد أو يضطر المحاسب لإصدار إشعار دائن عام دون فصل أثره المحاسبي كمصروف/رسوم تحويل أو فرق تسوية.
- **الأثر التجاري/المالي/القانوني:** تراكم أرصدة معلقة تمنع أرشفة الحجوزات والفواتير (بسبب شروط الأرشفة الصارمة في `archiveEngine.ts`)، وعدم إمكانية تحليل تكلفة شطب الديون ورسوم التحصيل في حساب الأرباح والخسائر.
- **الحل المقترح:** بناء سجل وأداة معاملة `CommercialAndFinancialAdjustmentTransactional` بأنواع موثقة (`BANK_FEE_VARIANCE`, `SMALL_BALANCE_WRITE_OFF`, `BAD_DEBT_WRITE_OFF`, `SUPPLIER_VOLUME_REBATE`, `COMMERCIAL_GOODWILL_CREDIT`, `DISPUTE_SETTLEMENT`) مرتبطة اختيارياً بالحجز/الفاتورة/الطرف والدفتر والصلاحية.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/repositories/irmRepository.ts`, `src/components/FinanceStatementsAndCashView.tsx`, `src/components/InvoicesAndAgingPanel.tsx`.
- **الاختبارات المطلوبة:** اختبارات تسوية فرق 15 SAR وإغلاق الفاتورة بالكامل مع عكس الأثر على قائمة الدخل وكشف الحساب ودون مساس برصيد الخزينة، مع التحقق من أهلية الأرشفة بعد التسوية.

---

### الأولوية المتوسطة `P2` (البيانات الضريبية للأطراف والمصروفات والطباعة والتقارير)

#### فجوة P2-01: غياب الهوية الضريبية والقانونية للأطراف (`Customer`, `Supplier`, `Hotel`) وضعف الترويسة الضريبية في الفواتير
- **الوصف:** يقتصر التسجيل الضريبي حالياً على `BusinessProfile.taxNumber` (`src/types/irm.ts:158`). ولا يوجد في `Customer` أو `Supplier` أو `Hotel` حقول الرقم الضريبي (`taxRegistrationNumber` / `VAT ID`) أو المعرّف الموحد للمقاولة (`ICE` / `IF` للمغرب) أو حالة الخضوع/الإعفاء الضريبي.
- **السيناريو التشغيلي المتأثر:** التعامل مع وكالات سفر شركات أو فنادق مصنفة تتطلب إثبات الرقم الضريبي للطرفين على الفاتورة المطبوعة ومستخرج الإقرار الضريبي (B2B).
- **الأثر التجاري/المالي/القانوني:** نقص بيانات الفاتورة النظامية B2B وصعوبة إعداد كشوف المشتريات والمبيعات المفصلة لخبير المحاسبة.
- **الحل المقترح:** إضافة حقول اختيارية في `Customer`, `Supplier`, `Hotel`: `taxNumber`, `commercialRegNumber`, `fiscalIdentifier` (مرن للمغرب/السعودية)، `taxExemptionStatus`، وعرضها في ترويسة الفواتير المطبوعة/المصدرة.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/components/MasterDataViews` / نماذج العملاء والموردين، `src/components/InvoicesAndAgingPanel.tsx`, `src/services/exportService.ts`.
- **الاختبارات المطلوبة:** اختبارات حفظ/استعادة البيانات الضريبية للأطراف وظهورها في مستندات الفاتورة والتصدير.

#### فجوة P2-02: غياب ضريبة المدخلات القابلة للاسترداد في المصروفات (`Expense`)
- **الوصف:** شاشة ومحرك المصروفات (`recordExpenseTransactional` في `irmEngine.ts:8255`) يسجلان `amount` فقط دون تفصيل `netAmount` و`taxAmount` و`isTaxRecoverable`.
- **السيناريو التشغيلي المتأثر:** دفع إيجار مكتب أو خدمات أو رسوم تشغيلية بفاتورة ضريبية؛ يتحمل حساب الأرباح كامل المبلغ بما فيه ضريبة القيمة المضافة ولا تُدرج في تقارير ضريبة المدخلات.
- **الأثر التجاري/المالي/القانوني:** تضخيم المصروفات التشغيلية وفقدان تتبع الضريبة القابلة للاسترداد في التقارير الدورية.
- **الحل المقترح:** إضافة حقول اختيارية للمصروف (`taxPercent`, `taxAmount`, `netAmount`, `isTaxRecoverable`, `supplierTaxNumber`) مع إبقائها متوافقة رجعياً مع المصروفات القديمة.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/components/FinanceStatementsAndCashView.tsx`.
- **الاختبارات المطلوبة:** اختبار مصروف شامل للضريبة وآخر معفى والتأكد من دقة حركة الخزينة (المبلغ الإجمالي) مقابل أثر المصروف الصافي والضريبة القابلة للاسترداد.

#### فجوة P2-03: تقارير تحليلية مفقودة للضرائب والرسوم والخصومات والتسويات (مفصولة SAR/MAD)
- **الوصف:** لا توجد شاشة أو تقارير مخصصة لمقارنة: (1) صافي المبيعات مقابل الضرائب المحصلة مقابل الرسوم العابرة، (2) ضرائب المشتريات مقابل المبيعات، (3) تقرير الخصومات الممنوحة وأثرها على الهامش، (4) تقرير التسويات التجارية والإشعارات الدائنة.
- **السيناريو التشغيلي المتأثر:** في نهاية الشهر/الربع، يطلب المدير أو المحاسب الخارجي كشفاً جاهزاً بالضرائب والرسوم والخصومات حسب العملة والفترة؛ لا يستطيع النظام استخراجه مباشرة.
- **الأثر التجاري/المالي/القانوني:** عمل يدوي مكثف في Excel عرضة للأخطاء عند إعداد الملفات للخبير المحاسبي.
- **الحل المقترح:** إضافة محركات تقارير نقية (`buildTaxAndFeesReportPure`, `buildAdjustmentsAndDiscountsReportPure`) مع عزل SAR عن MAD وربط تصدير Excel/PDF المحلي (`exportService.ts`).
- **الملفات المتأثرة:** `src/services/irmEngine.ts`, `src/components/OperationsReportsAndSettingsView.tsx`, `src/components/FinanceStatementsAndCashView.tsx`.
- **الاختبارات المطلوبة:** اختبارات تجميع التقارير حسب الفترة والعملة والحالة (مع استبعاد الملغى/المسودات حسب القاعدة المعتمدة).

---

### الأولوية التحسينية `P3` (مرونة مستقبلية ومتطلبات متقدمة)

#### فجوة P3-01: تسويات نهاية الفترة وحجب التعديل على الفترات الضريبية المغلقة (`Tax Period Lock`)
- **الوصف:** لا يوجد مفهوم «إغلاق فترة مالية/ضريبية» يمنع تعديل الحجوزات أو المصروفات أو الفواتير بأثر رجعي في شهر أو ربع تم التصريح به مسبقاً.
- **السيناريو التشغيلي المتأثر:** موظف يعدّل تاريخ أو قيمة مصروف أو فاتورة في شهر قديم بعد تسليم كشوفه للمحاسب القانوني، مما يكسر الأرصدة التاريخية دون تنبيه.
- **الأثر التجاري/المالي/القانوني:** اختلاف الأرقام المستخرجة عن الفترة نفسها لاحقاً، وفقدان الثقة في الكشوف المسلّمة.
- **الحل المقترح:** إضافة كيان `FiscalPeriodLock` اختياري يمنع التعديل المباشر في الفترات المغلقة ويفرض إصدار قيد تسوية/إشعار في الفترة المفتوحة الحالية بدلاً من المساس بالماضي.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/irmEngine.ts`, `src/repositories/irmRepository.ts`.
- **الاختبارات المطلوبة:** اختبار رفض تعديل فاتورة/مصروف ضمن فترة مقفلة، وقبول إصدار إشعار تسوية بتاريخ الفترة المفتوحة.

#### فجوة P3-02: الاستقطاع من المنبع (`Withholding Tax`) على عمولات الوسطاء الخارجيين والموردين غير المقيمين
- **الوصف:** لا يدعم محرك العمولات (`COMMAND 36`) أي خصم ضريبي من المنبع عند صرف عمولة لمسوّق خارجي أو شركة أجنبية، ولا توجد خانة تسوية ضريبية في `CommissionPayout`.
- **السيناريو التشغيلي المتأثر:** عمولة مستحقة لوسيط خارجي تتطلب استقطاع نسبة قانونية وتوريد الصافي فقط مع بقاء المبلغ المستقطع أمانة/ضريبة واجبة السداد.
- **الأثر التجاري/المالي/القانوني:** محدود عند الإطلاق إذا كان العمل محلياً بين شركات مقيمة، لكنه يصبح لازماً في العقود العابرة للحدود أو التعاقدات الفردية الخاضعة للاستقطاع.
- **الحل المقترح:** حقل اختياري `withholdingTaxPercent` / `withholdingTaxAmount` في `CommissionPayout` عند تفعيلها من الإدارة فقط.
- **الملفات المتأثرة:** `src/types/irm.ts`, `src/services/commissionOperationsEngine.ts`.
- **الاختبارات المطلوبة:** اختبار صرف عمولة مع استقطاع من المنبع وتوازن الصندوق وحساب الضريبة المستحقة.

---

## 5. تحليل المخاطر المحاسبية

1. **خطر تضخيم الإيرادات والأرباح (`Revenue & Profit Inflation`):** احتساب `taxesAndFeesAmount` ضمن `totalSellAmount` ثم ضمن `expectedGrossProfit` (`irmEngine.ts:9858` و`5329`) يخلط بين **إيراد النشاط الفعلي للوسيط** و**الأموال المحصّلة لصالح الغير (الدولة/الفندق)**. أي نسبة هامش (`marginPercent`) تُحسب حالياً ترتفع اصطناعياً كلما زادت نسبة الضريبة!
2. **خطر الازدواج الضريبي أو إسقاط الضريبة في السعر الشامل:** اعتبار `sellPricesIncludeTax=true` مساوياً لصفر ضريبة (`irmEngine.ts:9832`) يؤدي إما لإهدار حق استخراج الضريبة في الفاتورة، أو لحساب عمولات المبيعات (`NET_SELL_EXCLUDING_TAX`) على مبلغ يتضمن الضريبة، أو لعدم إظهار ضريبة التوريد عندما تكون فاتورة المورد شاملة للضريبة.
3. **خطر عدم اتزان الفواتير بعد التعديل والإشعارات الدائنة:** اختلاف مجموع سطور الفاتورة عن `totalAmount` عند تعديل الحجز (`syncLinkedInvoicesForReservationInDraft`) أو تطبيق `applyInvoiceCreditNoteOrAdjustmentTransactional` يسبب كسوراً في المراجعة الحسابية بين سجل الفواتير (`CustomerInvoice`/`SupplierInvoice`) ودفتر الأستاذ التفصيلي (`CustomerTransaction`/`SupplierTransaction`).
4. **خطر الأثر العكسي على العمولات المحسوبة والمصروفة:** تغيير ضرائب الحجز أو خصوماته بعد إنشاء/اعتماد/صرف سجل العمولة يغيّر وعاء `NET_SELL_EXCLUDING_TAX` و`GROSS_MARGIN`. يتطلب الأمر ربط تسويات الضرائب والخصومات اللاحقة بآلية `syncReservationCommissionsInDraftPure` / `CLAWBACK` القائمة في `COMMAND 36.2` دون المساس بالعمولات المقفلة عشوائياً.
5. **خطر خلط العملات عند التسويات والتقارير:** أي تسوية أو ضريبة أو خصم يربط بين عملية بعملة `SAR` وعملية بعملة `MAD` (مثل خصم عمولة بعملة مقابل حجز بعملة أخرى أو تحصيل ضرائب مختلطة) سيكسر قاعدة الفصل الصارم الحالية ما لم تُحصر كل ضريبة وتسوية في عملة المستند الأصلية مع إثبات سعر الصرف التاريخي الموثق فقط عند التحويل الصريح.
6. **خطر الخلط بين الإلغاء المحاسبي والتسوية النقدية:** استخدام تعديل يدوي على رصيد الحساب المالي أو إشعارات دائن عامة لمعالجة فروق البنوك أو الديون المعدومة يشوّه معدل التحصيل الحقيقي وربحية الفنادق.

---

## 6. خريطة التكامل مع الأنظمة الحالية

يوضّح الجدول التالي نقاط الربط المباشر المطلوبة لضمان عدم وجود أي أنظمة متوازية والحفاظ على قواعد `irmEngine.ts` و`commissionEngine.ts`:

| النظام الحالي | نقطة التكامل مع منظومة الضرائب والرسوم والتسويات (P3) | ضوابط عدم الانحدار (No Regression) |
|---|---|---|
| **العقود والتسعير** | قراءة `ContractRate.taxPercent` + ربط قالب قواعد الضرائب/الرسوم بالعقد دون كسر حقلي `taxIncluded`/`taxPercent` الحاليين. | بقاء العقود القديمة صالحة عبر التوافق الرجعي (`fallback`). |
| **الحجوزات وتعديلاتها** | توحيد دالة تسعير وضرائب واحدة Pure تُستدعى في كل من `CreateReservation` و`AmendReservation` وتُخرج `taxBreakdown` المحدّث وتفصيل البنود الضريبية والرسوم العابرة مقابل رسوم الوسيط. | عدم المساس بدورات حياة المخزون والغرف (`InventoryLedger`). |
| **عروض الأسعار** | مشاركة نفس هيكل التسعير والضرائب والخصومات مع الحجز ونقلها حرفياً عند `convertSalesQuotationToReservationTransactional`. | الحفاظ على تجميد اللقطة (`pricingSnapshot`) عند الإصدار. |
| **الفواتير وإشعاراتها** | تحديث `InvoiceLineItem` و`CustomerInvoice`/`SupplierInvoice` لتعكس صافي البند + ضريبة البند + رسوم عابرة + خصم + إشعار دائن/مدين مع ضبط ضريبة التعديل. | إبقاء معادلة `InvoicePaymentAllocationRecord` و`Aging` سليمة بالسنتات. |
| **الدفاتر والصناديق** | إضافة قيود/حركات واضحة للتسويات التجارية والضرائب دون خلط الخزينة النقدية بالتسويات غير النقدية (`createsCashMovement: false` للتسويات الدفترية). | بقاء فحوص `CHECK-01` إلى `CHECK-08` في `buildFinancialReconciliationReportPure` خضراء مع إضافة فحص اتزان الضرائب. |
| **العمولات (`COMMAND 36`)** | تغذية `commissionEngine` بصافي البيع الخالي فعلياً من الضرائب المضمنة والرسوم العابرة، ومزامنة تسويات الخصم والضرائب مع حالة الاستحقاق/Clawback. | الحفاظ على لقطات العمولات التاريخية المعتمدة (`CommissionCalculationSnapshot`) وعدم إعادة حسابها بأثر رجعي إلا عبر مسار المزامنة الموثق. |
| **الأرشفة والنسخ الاحتياطي** | إدراج الجداول/المصفوفات الجديدة في `IrmDatabaseSnapshot`، واشتراط عدم أرشفة الفاتورة أو التسوية المعلقة في `archiveEngine.ts`، وإضافة فحوص تكاملها في `backupFormatEngine.ts`. | دعم استيراد النسخ القديمة (`V1` و`V2`) تلقائياً (Backward Compatibility). |
| **الأمان والصلاحيات (`RBAC`)** | فصل صلاحيات: إدارة قواعد الضرائب، تجاوز ضريبة العقد، اعتماد الخصومات فوق السقف، وإصدار التسويات التجارية وشطب الديون، مع إلزام `AuditLog` و`Idempotency`. | عدم تعطل صلاحيات `ROLE-ADMIN` و`ROLE-ACCOUNTANT` و`ROLE-BOOKING` القائمة. |

---

## 7. قائمة المتطلبات المقترحة حسب الأولوية

1. **`[P0]`** فصل الإيراد الصافي للوسيط عن الضرائب والرسوم العابرة في `CustomerReservation` و`Profitability` ولوحة التحكم وتقارير المبيعات.
2. **`[P0]`** دعم استخراج الضريبة العكسي (Back-calculation) عندما يكون `sellPricesIncludeTax === true` وحفظ النسبة الفعلية دون تصفيرها.
3. **`[P0]`** توحيد محرك حساب الضرائب والرسوم وإلزام `amendCustomerReservationTransactional` بإعادة حساب الضرائب وتحديث `taxBreakdown`.
4. **`[P0]`** إصلاح بناء بنود الفواتير (`Customer` و`Supplier`) وتحديث الضرائب والسطور عند تعديل الحجز أو إصدار `Credit/Debit Note`.
5. **`[P1]`** محرك ضرائب ورسوم متعدد الطبقات (`TaxAndFeeRule`) يدعم النسب المئوية والرسوم الثابتة والرسوم per-night / per-room-night / per-guest-night وتصنيف الجهة المستفيدة (وسيط vs مورد/فندق/دولة).
6. **`[P1]`** دعم تفصيل الضرائب والرسوم على التوريد (`supplyTaxBreakdown`) وقراءة `ContractRate.taxPercent` في الحجوزات وتعديل تكلفة التوريد.
7. **`[P1]`** إصلاح معالجة الضرائب والرسوم العابرة في غرامات الإلغاء وNo-Show واستبعاد رسوم الإقامة غير المستهلكة.
8. **`[P1]`** ترقية عروض الأسعار (`SalesQuotation`) لدعم نفس هيكل الضرائب والرسوم والخصومات ونقله بالكامل عند التحويل لحجز.
9. **`[P1]`** منظومة الخصومات الممولة (وسيط vs مورد/فندق vs مشترك) مع نسب مئوية وسقوف وموافقات (`RBAC` + `Creator !== Approver`).
10. **`[P1]`** وحدة التسويات التجارية والمالية المستقلة (فروق التحويل البنكي، شطب الأرصدة الصغيرة والديون المعدومة، حوافز/خصومات الموردين المجمعة).
11. **`[P2]`** حقول التسجيل الضريبي والتجاري للأطراف (`Customer`, `Supplier`, `Hotel`) وإظهار الملخص الضريبي على نماذج الطباعة والتصدير.
12. **`[P2]`** دعم ضريبة المدخلات القابلة للاسترداد في المصروفات (`Expense`).
13. **`[P2]`** تقارير ضريبية وتجارية مخصصة (تقرير ضرائب المبيعات والمشتريات، تقرير الرسوم العابرة، تقرير الخصومات والتسويات) مفصولة `SAR` عن `MAD`.
14. **`[P3]`** إقفال الفترات المالية/الضريبية (`FiscalPeriodLock`) والاستقطاع من المنبع على العمولات (`Withholding Tax`) عند الحاجة.

---

## 8. القرارات التجارية والقانونية غير المحسومة

وفق قواعد المنهجية الصارمة، لا يجوز افتراض قواعد تجارية خاصة بسياسة الشركة ولا افتراض نسب أو التزامات ضريبية قانونية دون اعتماد صريح:

### أ. قرارات تجارية تعود لمالك المشروع والإدارة المالية
1. **نموذج العمل التجاري الافتراضي للوساطة:** هل يعمل الوسيط في الحجوزات بنموذج «الشراء وإعادة البيع» (Buy-Sell Principal حيث تصدر فاتورة كاملة للعميل) أم «الوساطة بالعمولة» (Agency Commission حيث الضريبة على عمولة الوساطة فقط) أم يدعم النظام كلا الوضعين حسب العقد/العميل؟
2. **معالجة عمولة المبيعات مع الخصومات والرسوم:** هل تُحسب عمولة المندوب/الوكالة بعد خصم حصة الوسيط من الخصم فقط أم بعد كامل الخصم؟ وهل تدخل «رسوم الخدمة الإضافية للوسيط» (`brokerServiceFee`) في وعاء العمولة أم تُستثنى مثل الرسوم الحكومية؟
3. **أولوية تعديل الأسعار الشاملة عند تغير الضريبة:** إذا تم الاتفاق مع العميل على «سعر إجمالي ثابت شامل الضريبة»، هل يظل الإجمالي ثابتاً ويتغير صافي الوسيط عند تعديل نسبة الضريبة، أم يُضاف الفارق على العميل؟
4. **سقوف الصلاحيات والاعتمادات:** ما هي حدود الخصم المسموح بها لمسؤول الحجوزات قبل اشتراط موافقة المحاسب أو المدير العام؟ وهل يُمنع الحجز إذا هبط الهامش عن حد معين بعد الخصم؟
5. **تعريف شطب الفروق البنكية الصغيرة:** ما هو الحد الأقصى لفروق التحويل أو التدوير المسموح شطبه مباشرة كفروق تسوية بدون موافقة ثنائية؟

### ب. مسائل قانونية وضريبية تتطلب استشارة محاسب قانوني / خبير ضرائب معتمد محلياً (المغرب / السعودية)
> **تنبيه مهني:** لا يضع هذا التقرير أي نسب ضريبية أو قواعد امتثال قانوني من تلقاء نفسه، ويجب عرض النقاط التالية على خبير محاسبي معتمد (`Expert-Comptable` في المغرب و/أو مستشار ضريبي معتمد `ZATCA` في السعودية):
1. **المعاملة الضريبية لوساطة الفنادق (`TVA / VAT`):** تحديد الوعاء الضريبي القانوني لأنشطة الوساطة الفندقية في كل من المغرب والسعودية (هل تخضع للضريبة على إجمالي الفاتورة مع خصم ضريبة المدخلات من الفندق، أم على هامش الربح/العمولة فقط، خاصة لعملاء B2B وB2C والحجوزات العابرة للحدود بين البلدين؟).
2. **ضرائب ورسوم الإقامة الفندقية المحلية:** القواعد القانونية الدقيقة لاحتساب وإظهار رسوم الإقامة السياحية/البلدية (مثل `Taxe de séjour` / `Taxe de promotion touristique` بالمغرب، أو رسوم الإيواء البلدية بالسعودية) — هل تُدرج خارج وعاء ضريبة القيمة المضافة أم ضمنه، ومن الملزم بتحصيلها وتوريدها (الفندق مباشرة أم الوسيط)؟
3. **الضريبة على غرامات الإلغاء وعدم الحضور (`Cancellation & No-Show Penalties`):** هل تخضع غرامات الإلغاء أو عدم الحضور المحصلة من العميل لضريبة القيمة المضافة أم تُعد تعويضاً خارج نطاق الضريبة وفق التشريعين المغربي والسعودي؟
4. **متطلبات الفوترة النظامية والإشعارات الدائنة (`Credit/Debit Notes`):** شروط الفاتورة الإلكترونية/الضريبية النظامية وبياناتها الإلزامية (`ICE`, `IF`, الرقم الضريبي، تسلسل الترقيم، رمز الاستجابة السريعة QR عند الحاجة لاحقاً) وحدود استخدام إشعارات التخفيض والزيادة بعد إصدار الفاتورة.
5. **نطاق الاعتماد القانوني للنظام:** تحديد ما إذا كان المطلوب من IRM Pro أن يظل أداة إدارة تجارية وتشغيلية تصدر كشوفاً دقيقة تُصدّر إلى نظام المحاسبة القانوني المعتمد (كما هو موثق في `irmEngine.ts:5744`)، أم التوسع نحو الامتثال الكامل للفوترة الإلكترونية مستقبلاً.

---

## 9. خطة تنفيذ مرحلية مقترحة بأوامر COMMAND مستقلة

مع الالتزام الكامل بهيكلية المشروع المحلية (`Offline-First`، `@capacitor-community/sqlite`، عزل `SAR/MAD`، حسابات السنتات الصحيحة، وعدم وجود أي انحدار للوظائف القائمة):

### المرحلة الأولى — `COMMAND 37.1`: نموذج الضرائب والرسوم الموحد وتصحيح الربحية والعمولات (Core Domain & Pure Engine)
- **النطاق:**
  - بناء نموذج `TaxAndFeeRule`، `TaxAndFeeLineItem`، وتحديث `ReservationTaxSummary` لتتضمن الضريبة المستخرجة (`inclusive` vs `exclusive`)، وعزل `netBrokerRevenue` عن `passThroughTaxesAndFees`.
  - دعم تعدد الضرائب والرسوم (نسبة مئوية، لكل ليلة، لكل شخص/ليلة، ثابت) وتصنيف المستفيد (`GOVERNMENT_PASS_THROUGH`, `SUPPLIER_PASS_THROUGH`, `BROKER_FEE`).
  - إصلاح `calculateDetailedReservationProfitabilityPure` و`summarizeProfitabilityByCurrencyPure` لعدم تضخيم الربح بالضرائب والرسوم العابرة.
  - تغذية `commissionEngine.ts` بوعاء صافي بيع حقيقي خالٍ من الضريبة المضمنة والرسوم العابرة.
  - تطبيق الحساب الموحد في كل من الإنشاء والتعديل وعروض الأسعار (Backend/Pure only).
- **الهدف من الفصل:** استقرار الرياضيات المالية بالوحدات النقية (`node:test`) قبل أي مساس بسجل العمليات أو الواجهات.

### المرحلة الثانية — `COMMAND 37.2`: التكامل التشغيلي مع الفواتير والإلغاء والتوريد والمستودع (Repository & Atomic Transactions)
- **النطاق:**
  - تحديث `buildInvoiceLineItemsFromReservationsPure` و`syncLinkedInvoicesForReservationInDraft` و`applyInvoiceCreditNoteOrAdjustmentTransactional` لحفظ اتزان الضريبة والخصومات في الفواتير (عملاء وموردين) وإشعارات الدائن/المدين.
  - إضافة تفصيل ضرائب التوريد (`supplyTaxBreakdown`) وقراءة `ContractRate.taxPercent` فعلياً عند تسعير الليالي وتعديل تكلفة التوريد.
  - ضبط حساب ضرائب ورسوم الإلغاء و`No-Show` باستبعاد رسوم الإقامة العابرة غير المستهلكة وفق القاعدة المعتمدة.
  - نقل نفس النموذج لعروض الأسعار ومسار تحويلها لحجز.
  - دعم الهوية الضريبية للأطراف (`Customer`, `Supplier`, `Hotel`) وضريبة المدخلات في المصروفات (`Expense`).

### المرحلة الثالثة — `COMMAND 37.3`: منظومة الخصومات الممولة والتسويات التجارية المستقلة والرقابة (Discounts, Commercial Adjustments & Governance)
- **النطاق:**
  - إضافة الخصم النسبي والممول (`BROKER_ABSORBED`, `SUPPLIER_REBATE`, `SHARED`) مع سقوف RBAC وموافقات `Creator !== Approver`.
  - بناء `CommercialAndFinancialAdjustmentTransactional` (فروق بنكية، شطب أرصدة صغيرة/ديون معدومة، حوافز موردين، تسوية نزاعات غير نقدية) بحماية `OCC` و`Idempotency` و`AuditLog`.
  - إضافة `TaxLiabilityLedger` / فحص اتزان ضريبي ضمن `buildFinancialReconciliationReportPure`، وضمان التكامل مع `archiveEngine.ts` و`backupFormatEngine.ts` (مع التوافق الرجعي الكامل لبيانات ونسخ ما قبل `COMMAND 37`).

### المرحلة الرابعة — `COMMAND 37.4`: واجهات المستخدم والتقارير الضريبية والتسويات والطباعة (UI, Reports & Print)
- **النطاق:**
  - تحديث شاشات الحجز والتعديل والعروض والفواتير والمصروفات لإظهار تفصيل الضرائب والرسوم وصافي الإيراد والربح الحقيقي بوضوح.
  - بناء شاشة إعداد قواعد الضرائب والرسوم وشاشة التسويات التجارية المستقلة وموافقات الخصومات.
  - إضافة تقارير الضرائب (المخرجات والمدخلات والرسوم العابرة)، وتقرير الخصومات والتسويات، وتحديث قوالب الطباعة والتصدير مع إظهار الأرقام الضريبية للأطراف.
  - اختبارات تحقق شاملة عبر المتصفح الحقيقي (`Playwright` Desktop + Mobile).

---

## 10. اختبارات القبول المقترحة لكل مرحلة

### اختبارات قبول `COMMAND 37.1`
1. تطابق صافي البيع والضريبة المستخرجة تماماً بين سعر 1,000 + 15% غير شامل (`1,150`) وسعر `1,150` شامل الضريبة (`sellPricesIncludeTax=true`) في الحجز وفي عمولة `NET_SELL_EXCLUDING_TAX`.
2. ثبات الربح الصافي للوسيط (`expectedGrossProfit` / `realizedProfit`) عند إضافة رسم سياحي عابر أو ضريبة مبيعات عابرة.
3. دقة تجميع الضرائب والرسوم متعددة الطبقات (مثل: ضريبة 10% على أساس الغرف + رسم بلدي `PER_PERSON_NIGHT`) بالسنتات دون أخطاء تقريب.
4. إعادة حساب `taxBreakdown` كاملة وتطابقها مع `taxesAndFeesAmount` بعد تشغيل `amendCustomerReservationTransactional`.

### اختبارات قبول `COMMAND 37.2`
1. توازن معادلة كل فاتورة (`subtotal + tax + passThroughFees - discount - creditNotes = totalAmount`) بعد الإنشاء، بعد تعديل الحجز، وبعد تطبيق إشعار دائن/مدين.
2. قراءة `ContractRate.taxPercent` للموسم عند إنشاء حجز في موسم خاص يختلف عن الضريبة العامة للعقد.
3. عدم احتساب رسوم الإقامة السياحية على الليالي الملغاة عند إلغاء الحجز أو تعديل تواريخه، وتحديث رصيد العميل والمورد والفواتير بتناسق تام.
4. تطابق 100% بين عرض السعر المحتوي على ضرائب ورسوم وخصم وبين الحجز الناتج عن `convertQuotationToReservation`.
5. تسجيل مصروف بضريبة مدخلات والتحقق من خصم الإجمالي من الصندوق مع إظهار صافي المصروف والضريبة القابلة للاسترداد منفصلين.

### اختبارات قبول `COMMAND 37.3`
1. خصم ممول من المورد (`SUPPLIER_REBATE`) يخفض رصيد استحقاق المورد والعميل دون تشويه ربح الوسيط؛ وخصم ممول من الوسيط لا يمس رصيد المورد.
2. رفض خصم أو تجاوز ضريبي يتعدى سقف الموظف، وقبوله فقط بموافقة مستخدم ثانٍ (`Creator !== Approver`) مع تسجيل الحدث في `AuditLog`.
3. تسوية فرق تحصيل بنكي (`15 SAR`) يغلق الفاتورة (`PAID`) ويسوي دفتر العميل دون تعديل الخزينة النقدية، ويسمح بأرشفة الحجز والفاتورة بعدها في `archiveEngine.ts`.
4. نجاح النسخ الاحتياطي `.irmbak` واستعادة البيانات الجديدة والبيانات القديمة الموروثة (Backward Compatibility) مع مرور جميع فحوص السلامة.

### اختبارات قبول `COMMAND 37.4`
1. التحقق عبر الواجهة (`Desktop 1440px` و`Mobile 390px`) من وضوح فصل «صافي البيع»، «الضرائب والرسوم العابرة»، و«الربح الصافي الحقيقي» في معالج الحجز ولوحة التحكم وتقارير الربحية دون أي نوافذ متصفح خارجية.
2. إصدار تقرير ضريبي وتقرير تسويات لفترة محددة مع فصل صارم لـ `SAR` و`MAD` وتصديره بنجاح إلى Excel/Print.
3. التحقق من عمل كافة رحلات المستخدم القائمة (العقود، المخزون، الحجوزات، الإلغاء، الفواتير، الأرشفة، العمولات) دون أي انحدار (`Regression 0`).

---

## 11. التقييم النهائي لمدى جاهزية IRM Pro في هذا المجال

- **الجاهزية التشغيلية الحالية للوساطة الأساسية:** **عالية (`VERIFIED`)** في إدارة العقود والمخزون والدفعات والعمولات والفوترة التجارية الأساسية وبنية التخزين المحلي والمراجعة (`Offline-First`، `OCC`، `Idempotency`، `Cents`).
- **الجاهزية لمنظومة الضرائب والرسوم والتسويات التجارية (`P3`):** **منخفضة إلى متوسطة مبكرة (`35%` تقريباً)**؛ حيث توجد اللبنات الأساسية (`Contract.taxIncluded/taxPercent`، `ReservationTaxSummary`، `InvoiceLineItem`، `applyInvoiceCreditNoteOrAdjustmentTransactional`، `amendReservationSupplyCostPure`، `FinancialCorrectionRecord`)، إلا أنها تعاني من فجوات معمارية حرجة (`P0`) أبرزها **عدم عزل الضرائب والرسوم العابرة عن الربح**، و**عدم فك الضريبة المضمنة**، و**انقطاع التزامن الضريبي بين تعديلات الحجز والعروض والفواتير**.
- **التوصية الحاسمة:** يُوصى **بعدم الاعتماد على أرقام الربح الحالية في وجود ضرائب أو رسوم غير عابرة قبل تنفيذ المرحلة `COMMAND 37.1` على الأقل**، وبعد حسم القرارات التجارية والقانونية المذكورة في القسم (8) مع المالك ومستشار ضريبي معتمد محلياً في المغرب والسعودية، ثم المضي قدماً عبر المراحل الأربعة المحددة (`37.1` حتى `37.4`) لضمان انتقال منضبط وخالٍ من الانحدار.
