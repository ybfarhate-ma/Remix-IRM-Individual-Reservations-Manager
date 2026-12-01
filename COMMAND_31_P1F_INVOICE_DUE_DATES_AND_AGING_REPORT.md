# COMMAND 31 — P1-F: Invoice Management, Payment Allocation, Due Dates & Accounts Receivable/Payable Aging

**المشروع:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**المرحلة:** COMMAND 31 (P1-F)  
**المرجع:** `COMMAND_22_FUNCTIONAL_GAP_ANALYSIS.md` + `COMMANDS 23–30`  
**الحالة:** **VERIFIED & PASSED (100% Offline-First, 78/78 Unit & Integration Tests Passing, Real Chromium Browser Verification Passed)**

---

## 0. الإجابة الإلزامية على سؤال المعمارية المحلية (SOUL.md & Offline-First Directive)

> **سؤال المعمارية الإلزامي:** هل هذا الكود يتصل بأي خادم؟
>
> **الإجابة القاطعة:** **لا، هذا الكود لا يتصل بأي خادم خارجي ولا يستخدم أي قاعدة بيانات سحابية أو ذكاء اصطناعي خارجي على الإطلاق (100% Pure Offline-First).**
> جميع عمليات إصدار فواتير العملاء والوكالات (`CustomerInvoice` — AR)، وفواتير الموردين والفنادق (`SupplierInvoice` — AP)، وحساب تواريخ الاستحقاق وشروط الدفع (`IMMEDIATE`, `NET_7`, `NET_15`, `NET_30`, `NET_45`, `NET_60`, `CUSTOM`)، وتخصيص وتوزيع المدفوعات الجزئية والكلية (`InvoicePaymentAllocationRecord`)، وعكس التخصيص، ومعالجة الإشعارات الدائنة والاستردادات، وحساب تقارير أعمار ديون العملاء ومستحقات الموردين (`AR/AP Aging Reports`) تعمل محلياً بالكامل (100% Deterministic TypeScript) فوق قاعدة البيانات المحلية (`SQLite / Local Snapshot Engine`).

---

## 1. ملخص الفجوات التي تمت معالجتها في COMMAND 31

قبل تنفيذ COMMAND 31:
1. كانت الحجوزات تنشئ قيود `BOOKING_INVOICE` في `customerTransactions` و`SUPPLY_CHARGE` في `supplierTransactions`، كما كان النظام يدعم تسجيل المدفوعات وتوزيع دفعة جديدة على عدة حجوزات (`recordMultiInvoicePaymentTransactional`)، لكن **لم يكن هناك كيان فاتورة رسمي مستقل** (`CustomerInvoice` أو `SupplierInvoice`) يدعم:
   - شروط الدفع الصريحة (`Payment Terms`) وتواريخ الاستحقاق (`dueDate`).
   - دورة حياة الفاتورة (`DRAFT` -> `ISSUED` -> `PARTIALLY_PAID` / `PAID` / `OVERDUE` / `VOID`).
   - تجميع حجز واحد أو عدة حجوزات أو بنود مخصصة في فاتورة واحدة مع رقم مرجع فاتورة المورد (`supplierReferenceNumber`).
   - تخصيص دفعة مسجلة مسبقاً (`allocateExistingPaymentToInvoicesTransactional`) على فاتورة أو عدة فواتير **دون إنشاء قيد دفعة مكرر أو حركة صندوق مكررة**.
   - عكس تخصيص دفعة عن فاتورة (`reverseInvoicePaymentAllocationTransactional`) مع توثيق السبب في سجل المراجعة.
   - تقارير أعمار الديون الرسمية (`AR Aging` & `AP Aging`) المصنفة حسب شرائح التأخير (`NOT_DUE`, `DAYS_1_30`, `DAYS_31_60`, `DAYS_61_90`, `OVER_90_DAYS`) مع فصل صارم بين `SAR` و`MAD`.

---

## 2. نموذج البيانات المضاف (Data Model & Financial Invariants)

تمت توسعة `/src/types/irm.ts` بالكيانات والأنواع الصارمة التالية دون المساس بأي دفتر مالي قائم:

1. **شروط الدفع وحالات الفاتورة وشرائح أعمار الديون:**
   - `InvoicePaymentTermCode`: `'IMMEDIATE' | 'NET_7' | 'NET_15' | 'NET_30' | 'NET_45' | 'NET_60' | 'CUSTOM'`
   - `InvoiceStatus`: `'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOID'`
   - `AgingBucketKey`: `'NOT_DUE' | 'DAYS_1_30' | 'DAYS_31_60' | 'DAYS_61_90' | 'OVER_90_DAYS'`
2. **فاتورة العميل / الوكالة (`CustomerInvoice` — Accounts Receivable):**
   - تشمل `id`, `invoiceNumber`, `partyType: 'CUSTOMER'`, `customerId`, `customerName`, `linkedReservationIds`, `linkedReservationNumbers`, `issueDate`, `dueDate`, `paymentTermCode`, `currency` (`SAR` | `MAD`), `lineItems`, `subtotalAmount`, `taxAmount`, `discountAmount`, `creditNotesAndAdjustmentsAmount`, `totalAmount`, `paidAmount`, `outstandingBalance`, `status`, `linkedTransactionIds`, `adjustments`, `auditHistory`, `version`.
3. **فاتورة المورد / الفندق (`SupplierInvoice` — Accounts Payable):**
   - تشمل نفس البنية المحاسبية مع `partyType: 'SUPPLIER'`, `supplierId`, `supplierName`, `supplierReferenceNumber`.
4. **سجل تخصيص الدفعات على الفواتير (`InvoicePaymentAllocationRecord`):**
   - يربط `paymentId` بـ `invoiceId` مع `allocatedAmount`, `currency`, `allocationDate`, `status` (`'ACTIVE' | 'REVERSED'`), `reversedAt`, `reversedBy`, `reversalReason`, `idempotencyKey`.

---

## 3. ضمان عدم ازدواجية القيود المالية (Zero Double-Counting Guarantee)

تم تصميم وتنفيذ محرك الفواتير في `/src/services/irmEngine.ts` بقاعدة صارمة تمنع تضخيم أرصدة العملاء أو الموردين:

1. **عند إصدار فاتورة عميل (`CustomerInvoice`) مرتبطة بحجز قائم:**
   - يفحص المحرك ما إذا كان الحجز يملك قيد `BOOKING_INVOICE` قائماً في `customerTransactions`.
   - إذا كان القيد موجوداً، ترتبط الفاتورة بمعرف القيد (`linkedTransactionIds`) **ولا تنشئ قيد مديونية مكرراً**.
   - إذا كانت الفاتورة لبنود مستقلة غير مسجلة مسبقاً في الدفتر، يتم قيد `BOOKING_INVOICE` واحد فقط عند انتقال الفاتورة من `DRAFT` إلى `ISSUED`.
2. **عند إصدار فاتورة مورد (`SupplierInvoice`) مرتبطة بحجز قائم:**
   - ترتبط الفاتورة بقيد `SUPPLY_CHARGE` القائم في `supplierTransactions` **دون إنشاء التزام مالي مكرر**.
3. **عند تخصيص دفعة مسجلة مسبقاً (`allocateExistingPaymentToInvoicesTransactional`):**
   - يتم التحقق من الرصيد غير المخصص للدفعة عبر `getPaymentAvailableUnallocatedAmountPure`.
   - يتم إنشاء سجلات `InvoicePaymentAllocationRecord` وتحديث `paidAmount` و`outstandingBalance` و`status` للفواتير المستهدفة **دون إضافة أي سجل `Payment` جديد أو `customerTransactions` أو `supplierTransactions` أو `cashMovements`**.
4. **استبعاد `DRAFT` و`VOID`:**
   - الفواتير في حالة المسودة (`DRAFT`) أو الملغاة (`VOID`) لا تدخل إطلاقاً في أرصدة الدفاتر أو تقارير أعمار الديون (`AR/AP Aging`) أو حساب الالتزام الائتماني.

---

## 4. التكامل مع الرقابة الائتمانية (COMMAND 28) والإلغاء والاسترداد (COMMAND 30)

1. **التكامل مع الرقابة الائتمانية (COMMAND 28):**
   - الدالة `buildCustomerInvoiceCreditOverviewPure` تعتمد على `calculateCustomerCreditExposureForCurrencyPure` كمصدر وحيد للالتزام الائتماني المعتمد (`authoritativeTotalExposure`)، مع عرض تفصيل الفواتير المفتوحة (`openInvoicesOutstanding`) والفواتير المتأخرة (`overdueInvoicesAmount` و`overdueInvoicesCount`) دون جمع التزام الحجز مع الفاتورة المرتبطة به مرتين.
2. **التكامل التلقائي مع الإلغاء وعدم الحضور وتخفيض الغرامات واسترداد الدفعات (COMMAND 30):**
   - `syncLinkedInvoicesForReservationInDraft`: يعمل تلقائياً داخل `executeReservationCancellationOrNoShowTransactional` و`waiveOrReduceCancellationPenaltyTransactional` و`amendCustomerReservationTransactional` لتحديث الفواتير المرتبطة بالحجز عند صدور إشعار دائن أو تعديل قيمة الحجز أو الغرامة.
   - `syncInvoicesAfterPaymentRefundInDraft`: يعمل تلقائياً داخل `refundPaymentTransactional` لتخفيض أو عكس التخصيصات (`REVERSED`) عندما يتم استرداد دفعة مخصصة لفاتورة، وإعادة حساب `paidAmount` و`outstandingBalance` و`status` للفاتورة بدقة.

---

## 5. نتائج الاختبارات الآلية (30 COMMAND 31 Scenarios + Full Regression Suite)

تمت إضافة **30 سيناريو اختبار آلي شامل** في `/src/services/irmEngine.test.ts` (ضمن الاختبارات 75، 76، 77، 78) وتشغيل حزمة الاختبارات الكاملة:

- **الأمر المنفذ:** `npx --yes tsx --test src/services/irmEngine.test.ts`
- **النتيجة الفعلية:** `78 tests | 78 pass | 0 fail` (مدة التنفيذ ~3.7 ثانية).

| رقم السيناريو | الوصف | النتيجة |
|---|---|---|
| 1–5 | حساب `dueDate` لكافة شروط الدفع (`IMMEDIATE`, `NET_7..60`, `CUSTOM`)، إنشاء وإصدار فواتير العملاء والموردين، وضمان عدم تكرار قيود الدفتر (`Zero Double-Counting`) | **PASS** |
| 6–15 | التخصيص الجزئي والكلي، توزيع دفعة على عدة فواتير، تخصيص عدة دفعات لفاتورة واحدة، تسجيل دفعة جديدة وتخصيصها ذرياً، منع التخصيص الزائد (`Over-Allocation`)، منع خلط العملات (`SAR`/`MAD`)، منع تكرار التنفيذ (`Idempotency`)، والتراجع الذري الكامل عند الفشل (`Atomic Rollback`) | **PASS** |
| 16–23 | التحول التلقائي إلى `OVERDUE`، تصنيف شرائح أعمار الديون للعملاء (`AR Aging`) والموردين (`AP Aging`)، اختبار الأيام الحدية (`0, 1, 30, 31, 60, 61, 90, 91`)، استبعاد `DRAFT` و`VOID`، الفصل الصارم بين `SAR` و`MAD`، وتطابق أرصدة الفواتير مع كشوف الحسابات | **PASS** |
| 24–30 | تكامل الرقابة الائتمانية (`COMMAND 28`)، مزامنة الإلغاء والغرامة والاسترداد (`COMMAND 30`)، عكس التخصيص (`Allocation Reversal`)، فرض صلاحيات `RBAC`، توثيق `Audit Trail`، وتوافق النسخ الاحتياطي `.irmbak` مع النسخ القديمة والجديدة | **PASS** |

---

## 6. التحقق الفعلي في المتصفح الحقيقي (Real Browser Verification via Playwright CLI)

تم تشغيل التطبيق وبناؤه والتحقق منه فعلياً في متصفح Chromium عبر `playwright-cli` على مقاس سطح المكتب (`1440×900`) والجوال (`390×844`):
1. فتح قسم **المالية (`الحسابات وكشوف الحسابات`)** ثم تبويب **`الفواتير والاستحقاق وأعمار الديون (AR/AP)`** (`[data-testid="tab-invoices-and-aging"]`).
2. إنشاء وإصدار فاتورة عميل جديدة (`INV-2026-104`) للمهندس طارق بن عبدالعزيز السديري (`CUST-IND-02`) مرتبطة بالحجز `IRM-2026-102` بقيمة `4,800 SAR` عبر النافذة الموحدة (`UnifiedModal`) والتحقق من ظهورها فوراً وتحديث إجمالي ذمم فواتير العملاء (`AR — SAR`).
3. الانتقال إلى تبويب **`تخصيص وتوزيع المدفوعات على الفواتير`** (`subtab-payment-allocation`)، اختيار العميل `CUST-IND-02` والدفعة المسجلة مسبقاً `RCV-2026-902` (`4,800 SAR`)، الضغط على **`توزيع تلقائي بالأقدم استحقاقاً (FIFO)`** ثم **`اعتماد وتوثيق التخصيص`**، والتحقق من تحول الفاتورة `INV-2026-104` إلى `PAID` وتسجيل التخصيص في جدول التخصيصات دون تكرار قيد الدفعة.
4. فحص **`تقرير أعمار ديون العملاء (AR Aging)`** و**`تقرير أعمار مستحقات الموردين (AP Aging)`** والتحقق من الشرائح الخمس (`غير مستحقة`, `1-30`, `31-60`, `61-90`, `+90`) مع الفصل التام بين محافظ `SAR` و`MAD`.
5. التحقق من التجاوب على شاشة الجوال (`390×844`): `document.documentElement.scrollWidth <= window.innerWidth === true` (صفر تجاوز أفقي)، وصفر أخطاء وقت تشغيل في المتصفح.

---

## 7. تقرير عدم التراجع (RULE 0.2 — Regression Report)

- **الميزات المتأثرة مباشرة:**
  - `/src/types/irm.ts`
  - `/src/services/irmEngine.ts`
  - `/src/repositories/seedData.ts`
  - `/src/services/backupFormatEngine.ts`
  - `/src/repositories/irmRepository.ts`
  - `/src/components/InvoicesAndAgingPanel.tsx`
  - `/src/components/FinanceStatementsAndCashView.tsx`
  - `/src/services/irmEngine.test.ts`
- **الميزات المحتمل تأثرها والتي تم التحقق من سلامتها:**
  - إنشاء الحجوزات وتعديلها (`COMMANDS 24, 26, 29`): تعمل بكامل طاقتها (اجتازت جميع اختبارات الانحدار).
  - الصناديق والبنوك والمصروفات (`COMMAND 25`): تعمل دون أي تعارض أو ازدواج في `cashMovements`.
  - العقود والمواسم (`COMMAND 27`): تعمل دون أي تأثر.
  - الرقابة الائتمانية (`COMMAND 28`): متكاملة مع الفواتير دون ازدواج في حساب الالتزام.
  - الإلغاء وعدم الحضور والغرامات والاسترداد (`COMMAND 30`): متكاملة تلقائياً مع الفواتير المرتبطة.
  - النسخ الاحتياطي المشفر `.irmbak`: يدعم الكيانات الجديدة ويحافظ على توافق استرجاع النسخ الاحتياطية القديمة.
