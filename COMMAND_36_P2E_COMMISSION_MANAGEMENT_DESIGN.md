# COMMAND 36 — P2-E: Commission Management — Business Rules & Implementation Design
# تصميم منظومة إدارة العمولات التجارية وقواعد العمل (المرحلة التحليلية والتصميمية)

**المشروع:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**المرحلة:** COMMAND 36 — P2-E (تحليل وتصميم فقط — **بدون تعديل أي ملف برمجي**)  
**المرجع المعماري:** الأوامر COMMAND 22–35 + ميثاق Offline-First الصارم (`RULE 1.1` و`RULE 0.1`)  
**تاريخ الإعداد:** 27/11/2026  

---

## ملخص تنفيذي وحالة التنفيذ

- **نطاق هذه المرحلة:** تحليل وتصميم معماري وتجاري ومحاسبي كامل لمنظومة إدارة العمولات التجارية، تمهيداً لتنفيذها في مرحلة مستقلة لاحقة بعد المراجعة والاعتماد.
- **التزام صارم:** لم يُعدَّل أي ملف برمجي أو نوع أو خدمة أو مستودع مالي، ولم يُنفَّذ أي ترحيل مالي أو مخزني في هذه المرحلة.
- **الالتزام المعماري:** التصميم يعمل **محلياً 100% (Offline-First)** ضمن بنية `IrmDatabaseSnapshot` و`sqliteEngine` و`.irmbak`، دون PostgreSQL أو Firebase أو Supabase أو أي خادم خارجي.

---

## 1. وصف الوضع الحالي الفعلي مع مراجع الملفات والدوال

بعد الفحص المباشر لكامل الشيفرة المصدرية (`src/types/irm.ts`، `src/repositories/seedData.ts`، `src/services/irmEngine.ts`، `src/repositories/irmRepository.ts`، `src/services/backupFormatEngine.ts`، `src/services/archiveEngine.ts`، `src/components/OperationsReportsAndSettingsView.tsx`، `src/components/CashBankAndExpensesPanel.tsx`)، **لا توجد حالياً أي منظومة عمولات تجارية في النظام** (لا قواعد، لا سجلات استحقاق، لا صرف عمولات، ولا تقارير عمولات). فيما يلي الجرد الدقيق لما هو موجود فعلياً وقابل لإعادة الاستخدام:

### 1.1 الأطراف والكيانات الموجودة حالياً
| الطرف المطلوب للعمولات | الوضع الفعلي في الكود | المرجع الدقيق في الشيفرة | ما ينقصه للعمولات |
|---|---|---|---|
| **موظف المبيعات / مسؤول الحجز** | موجود كحساب مستخدم محلي (`User`) بأدوار `ROLE-ADMIN` و`ROLE-BOOKING` و`ROLE-ACCOUNTANT` | `src/types/irm.ts:66-80`، `src/repositories/seedData.ts:173-213` | لا يوجد حقل مهيكل `salesOwnerUserId` أو `createdByUserId` على `CustomerReservation` (`src/types/irm.ts:470-527`)؛ يُذكر اسم المنفذ نصياً فقط في `statusHistory` و`auditLogs`، بعكس `SalesQuotation` (`src/types/irm.ts:2980-2981`) و`CustomerInvoice` (`src/types/irm.ts:2643-2644`) |
| **وكالة سفر (عميل B2B)** | موجودة ضمن `Customer` بتصنيف `CustomerType = 'TRAVEL_AGENCY'` (مع alias `TravelAgency`) | `src/types/irm.ts:31, 387-415` | لا توجد إعدادات اتفاقية عمولة أو خصم/عمولة مرتدة (Rebate/Commission) على ملف الوكالة، ولا تمييز بين الوكالة بصفتها «عميلاً مشترياً» وبصفتها «وسيطاً مُحيلاً» لعميل آخر |
| **مورد فندقي / مزود توريد** | موجود ككيان `Supplier` مرتبط بالفنادق والعقود وكشف حساب `SupplierAccountTransaction` | `src/types/irm.ts:206-228, 724-753` | لا يوجد تمثيل لعمولة مكتسبة من المورد (Supplier Rebate / Receivable Commission) أو عمولة مدفوعة لمورد/وسيط توريد |
| **شريك أو مسوّق أو وسيط خارجي مستقل** | **غير موجود إطلاقاً** | `src/repositories/seedData.ts:52-93` (لا توجد مجموعة `partners` أو `brokers`) | يحتاج إلى كيان خفيف ومستقل (`CommissionPartner` أو دليل مستفيدي العمولات) دون خلطه بالعملاء أو الموردين |

### 1.2 البنية المالية والربحية الحالية (المصدر المالي الوحيد المعتمد)
1. **معادلة الربح في الحجز (`src/services/irmEngine.ts:959-982` و`5307-5382`):**
   - `totalSellAmount = subtotalSellAmount + extraServicesAmount + taxesAndFeesAmount - discountAmount`
   - `expectedGrossProfit = totalSellAmount - totalSupplyCost`
   - `expectedNetProfit = expectedGrossProfit - otherExpensesAmount`
   - الدالة `calculateDetailedReservationProfitabilityPure` (`src/services/irmEngine.ts:5307`) تصنّف الربح إلى 4 حالات (`REALIZED`, `EXPECTED`, `UNCONFIRMED_SUPPLY_COST`, `PROVISIONAL`) وتستبعد الحجوزات `CANCELLED`/`NO_SHOW`/`REJECTED`/`EXPIRED` من الربح النشط (`summarizeProfitabilityByCurrencyPure` في `src/services/irmEngine.ts:5954-6009` و`filterReservationsForFinancialReportPure` في `src/services/irmEngine.ts:6025`).
2. **دفاتر الحسابات والصناديق والمصروفات:**
   - الصناديق والبنوك: `FinancialAccount` (`src/types/irm.ts:799-816`) + دفتر حركات وحيد `CashMovement` (`src/types/irm.ts:821-851`).
   - التحقق من الرصيد والسحب على المكشوف والتطابق الدفتري: `calculateFinancialAccountLedgerBalancePure` و`buildFinancialAccountStatementPure` (`src/services/irmEngine.ts:7340-7470`) مع حماية `allowOverdraft` وتطابق العملة الصارم (`SAR` مقابل `MAD`) داخل `recordExpenseTransactional` (`src/services/irmEngine.ts:8365-8395`).
   - المصروفات (`Expense` في `src/types/irm.ts:892-948`): لها نطاقان فقط (`OPERATIONAL` و`RESERVATION`)، وعند تسجيل مصروف حجز عبر `recordExpenseTransactional` (`src/services/irmEngine.ts:8503-8505`) يُضاف تلقائياً إلى `reservation.otherExpensesAmount` ويُنشئ حركة `EXPENSE_OUT` في `cashMovements` ويقبل العكس عبر `reverseExpenseTransactional` (`src/services/irmEngine.ts:8539`). **ولا توجد فئة عمولات لا في المصروفات ولا في `CashMovementType`.**
3. **الفواتير وتخصيص المدفوعات (COMMAND 31):**
   - `CustomerInvoice` و`SupplierInvoice` و`InvoicePaymentAllocationRecord` (`src/types/irm.ts:2615-2739`) تعمل كطبقة استحقاق فوق دفاتر `customerTransactions` و`supplierTransactions` و`payments` دون إنشاء دفتر مالي ثانٍ أو ازدواجية في القيد.
4. **الإلغاء وعدم الحضور (COMMAND 30):**
   - `ReservationCancellationOutcome` (`src/types/irm.ts:2287-2335`) يفصل بدقة بين `finalCustomerPenaltyAmount` و`supplierPenaltyAmount` و`refundableToCustomerAmount` و`netCancellationBrokerImpact` بالعملة الأصلية.
5. **المطابقة المالية (Reconciliation):**
   - `buildFinancialReconciliationSummary` (`src/services/irmEngine.ts:5665-5734`) يتحقق من 8 فحوصات نزاهة مالية ويجمع `totalRealizedProfitSAR` و`totalRealizedProfitMAD` منفصلَين.
6. **الحوكمة والأمان الجاهز لإعادة الاستخدام:**
   - نمط الوحدة الذرية `executeTransactionalUnitOfWork` + `allocationLock.runAtomically` + `verifyOptimisticConcurrencyVersion` (OCC) + `IdempotencyRecord` (`SensitiveOperationType` في `src/types/irm.ts:1180-1234`) + `AuditLog` (`src/types/irm.ts:91-119`).
   - نمط **فصل الصلاحيات (`Creator !== Approver`)** مُنفَّذ فعلياً في `approveCreditOverrideApprovalTransactional` و`approvePenaltyOverrideApprovalTransactional` (`src/services/irmEngine.ts:14476-14483`).
   - محرك الأرشفة (`src/services/archiveEngine.ts`) ومحرك النسخ الاحتياطي `.irmbak` (`BackupFormatEngine.computeCanonicalHash` في `src/services/backupFormatEngine.ts:150-220`) يدعمان التوسع الاختياري المتوافق عكسياً مع النسخ القديمة.

---

## 2. الفجوات التي تمنع إدارة العمولات تجارياً حالياً

| # | الفجوة | الأثر التجاري والمحاسبي المباشر |
|---|---|---|
| **G-01** | **غياب نسب الملكية التجارية على الحجز** (`CustomerReservation` لا يحتوي `salesOwnerUserId` ولا `commissionPartnerId`) | لا يمكن تحديد الموظف أو المسوّق المستحق للعمولة بدقة أو تتبع المبيعات حسب البائع |
| **G-02** | **غياب سجل الوسطاء/الشركاء الخارجيين** | لا يمكن صرف أو تتبع عمولة لشريك خارجي أو مسوّق مستقل دون اختلاق عميل أو مورد وهمي |
| **G-03** | **غياب محرك قواعد احتساب العمولات وحماية عدم الازدواج** | أي محاولة يدوية عبر «المصروفات» لا تمنع تكرار الصرف، ولا تربط العمولة بنسبة البيع/الليالي/العقد، ولا تحفظ لقطة القاعدة وقت الحجز |
| **G-04** | **غياب الفصل بين المتوقّع والمستحق والمدفوع** | المصروف الحالي (`Expense`) يُسجّل `PAID` فوراً بخروج نقدي؛ فلا توجد آلية لتتبع «عمولة متوقعة لم تستحق بعد» أو «عمولة مستحقة غير مدفوعة (Payable)» |
| **G-05** | **غياب الربط بأحداث دورة حياة الحجز** | تعديل الحجز (زيادة/نقصان السعر أو الليالي)، أو الإلغاء، أو No-Show، أو الاسترداد، أو تعديل تكلفة التوريد لا يولّد أي تسوية أو عكس للعمولة |
| **G-06** | **غياب فصل الصلاحيات لمنع الاعتماد الذاتي للعمولة** | الموظف ذو الصلاحية المالية قد يسجّل مصروفاً لنفسه دون حاجز `Beneficiary !== Approver` و`Creator !== Approver` |
| **G-07** | **خطر الخصم المزدوج من الربحية** | إذا سُجّلت العمولة كمصروف حجز (`otherExpensesAmount`) وأُدرجت أيضاً في تقرير عمولات منفصل، سيُخصم مبلغ العمولة مرتين من صافي الربح |
| **G-08** | **غياب التقارير الإدارية للعمولات والربحية الصافية بعدها** | `OperationsReportsAndSettingsView.tsx` يعرض `expectedNetProfit` قبل العمولات فقط دون كشف ذمم العمولات أو صافي الربح بعد العمولات بعملتَي `SAR` و`MAD` |

---

## 3. نموذج البيانات المقترح (Offline-First — امتداد محلي آمن)

يُضاف النموذج كامتداد اختياري داخل `IrmDatabaseSnapshot` (`src/repositories/seedData.ts`) ليُخزَّن محلياً عبر `sqliteEngine` ويُضمَّن شرطياً في `BackupFormatEngine.computeCanonicalHash` (تماماً مثل `archiveRecords` و`salesQuotations` لضمان توافق 100% مع النسخ الاحتياطية القديمة `.irmbak`). **لا يتم إنشاء دفتر نقدي أو بنكي ثانٍ؛ كل حركة صرف فعلية تُقيد في `cashMovements` الموحد.**

### 3.1 دليل الشركاء والوسطاء الخارجيين (`CommissionPartner`)
يُستخدم فقط للأطراف الخارجية التي ليست موظفاً (`User`) ولا عميلاً (`Customer`) ولا مورداً (`Supplier`):
```ts
export type CommissionBeneficiaryType =
  | 'EMPLOYEE'          // مرتبط بـ User.id (موظف المبيعات / مسؤول الحجز)
  | 'TRAVEL_AGENCY'     // مرتبط بـ Customer.id حيث Customer.type === 'TRAVEL_AGENCY'
  | 'EXTERNAL_PARTNER'  // مرتبط بـ CommissionPartner.id (مسوّق / وسيط / شريك خارجي)
  | 'SUPPLIER_PARTY';   // مرتبط بـ Supplier.id (فقط عند اتفاق عمولة تجارية مبررة مع مورد)

export type CommissionDirection =
  | 'PAYABLE_TO_BENEFICIARY'    // عمولة مستحقة للدفع من المؤسسة للمستفيد (الحالة الأساسية)
  | 'RECEIVABLE_FROM_SUPPLIER'; // (اختياري للمرحلة الثانية) عمولة/حافز مكتسب من مورد

export interface CommissionPartner {
  id: string;
  code: string;                  // e.g. PRT-2026-001
  fullName: string;
  tradeName?: string;
  partnerKind: 'EXTERNAL_BROKER' | 'MARKETER' | 'STRATEGIC_PARTNER';
  phone: string;
  email?: string;
  city?: string;
  country?: string;
  preferredCurrency: CurrencyCode; // 'SAR' | 'MAD'
  bankOrPayoutDetails?: string;
  linkedUserId?: string | null;  // اختياري إن كان له حساب محلي
  isActive: boolean;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  archivedAt?: string | null;
  archiveReason?: string | null;
  version: number;
}
```

### 3.2 قواعد احتساب العمولات (`CommissionRule`)
```ts
export type CommissionCalculationBasis =
  | 'PERCENT_OF_SELL'           // نسبة مئوية من قيمة البيع (مع تحديد الصافي أو الإجمالي)
  | 'FIXED_PER_BOOKING'         // مبلغ ثابت لكل حجز
  | 'FIXED_PER_ROOM'            // مبلغ ثابت لكل غرفة
  | 'FIXED_PER_ROOM_NIGHT'      // مبلغ ثابت لكل غرفة/ليلة (roomsCount * nightsCount)
  | 'PERCENT_OF_GROSS_MARGIN'   // نسبة مئوية من هامش الربح الإجمالي (Sell - SupplyCost) — عند الاتفاق التجاري المستقل
  | 'CONTRACT_AGREEMENT_RATE'   // عمولة متفق عليها صراحةً على مستوى عقد محدد (Contract.id)
  | 'CUSTOM_MANUAL';            // عمولة خاصة مخصصة تتطلب تبريراً وموافقة

export type CommissionEligibilityTrigger =
  | 'ON_BOOKING_CONFIRMED'      // عند تأكيد الحجز (CONFIRMED)
  | 'ON_FULL_CUSTOMER_PAYMENT'  // عند سداد العميل الكامل (paymentStatus === 'PAID')
  | 'ON_CHECK_IN'               // عند تسجيل دخول النزيل (CHECKED_IN / IN_HOUSE)
  | 'ON_CHECK_OUT_COMPLETED'    // عند إتمام الإقامة (COMPLETED / CHECKED_OUT) — الأكثر تحفظاً
  | 'ON_INVOICE_PAID';          // عند سداد الفاتورة المرتبطة بالكامل

export type CommissionSellBaseMode =
  | 'NET_SELL_EXCLUDING_TAX'    // قيمة البيع بعد الخصم وقبل الضرائب والرسوم (الموصى به مهنياً)
  | 'GROSS_TOTAL_SELL';         // إجمالي قيمة البيع شاملة الضرائب والرسوم

export interface CommissionRule {
  id: string;
  code: string;                 // e.g. CMR-2026-001
  nameAr: string;
  isActive: boolean;
  priority: number;             // لحل أولوية القواعد دون جمع تلقائي أبداً
  direction: CommissionDirection;
  beneficiaryType: CommissionBeneficiaryType;
  specificBeneficiaryId?: string | null; // null = قاعدة عامة لهذا النوع
  scopeContractId?: string | null;       // لقاعدة CONTRACT_AGREEMENT_RATE
  scopeHotelId?: string | null;
  scopeCustomerType?: CustomerType | null;
  currency: CurrencyCode;                // فصل صارم SAR vs MAD
  calculationBasis: CommissionCalculationBasis;
  sellBaseMode?: CommissionSellBaseMode; // يُستخدم مع PERCENT_OF_SELL
  ratePercent?: number | null;           // للنسب المئوية (0..100)
  fixedAmount?: number | null;           // للمبالغ الثابتة بالعملة المحددة
  minCapAmount?: number | null;          // حد أدنى اختياري
  maxCapAmount?: number | null;          // سقف أقصى اختياري
  eligibilityTrigger: CommissionEligibilityTrigger;
  allowOnCancellationPenalty: boolean;   // هل تُحتسب عمولة على غرامة الإلغاء المحصلة؟ (الافتراضي: false)
  effectiveFrom: string;                 // YYYY-MM-DD
  effectiveTo?: string | null;           // YYYY-MM-DD
  notes?: string;
  createdByUserId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}
```

### 3.3 سجل العمولة ولقطة الاحتساب التاريخية (`CommissionRecord`)
```ts
export type CommissionRecordStatus =
  | 'PROJECTED'       // متوقعة (مسجلة عند إنشاء/تأكيد الحجز قبل تحقق شرط الاستحقاق)
  | 'ELIGIBLE'        // مستحقة الأهلية (تحقق شرط الاستحقاق وبانتظار الاعتماد الإداري)
  | 'APPROVED'        // معتمدة للصرف (التزام مستحق الدفع — Payable)
  | 'PARTIALLY_PAID'  // مدفوعة جزئياً (بوجود حركة نقدية/بنكية فعلية)
  | 'PAID'            // مدفوعة بالكامل (بوجود حركة/حركات نقدية/بنكية فعلية)
  | 'CANCELLED'       // ملغاة قبل الصرف (مثلاً إلغاء مجاني للحجز)
  | 'REVERSED'        // معكوسة محاسبياً بعد الاعتماد/الصرف بقيد عكسي موثق
  | 'CLAWBACK_DUE';   // عمولة مدفوعة مسبقاً ثم أُلغي الحجز/استُردت مبالغه فتولّد رصيد استرداد على المستفيد

export interface CommissionCalculationSnapshot {
  capturedAt: string;
  ruleId: string | null;
  ruleCode: string | null;
  ruleVersion: number | null;
  calculationBasis: CommissionCalculationBasis;
  sellBaseMode?: CommissionSellBaseMode;
  appliedRatePercent?: number | null;
  appliedFixedAmount?: number | null;
  reservationTotalSell: number;
  reservationNetSellExTax: number;
  reservationSupplyCost: number;
  reservationGrossMargin: number;
  roomsCount: number;
  nightsCount: number;
  roomNightsCount: number;
  computedBaseAmount: number;
  computedCommissionAmount: number;
  currency: CurrencyCode;
}

export interface CommissionAdjustmentEntry {
  id: string;
  timestamp: string;
  reasonType:
    | 'RESERVATION_AMENDMENT'
    | 'SUPPLY_COST_AMENDMENT'
    | 'CANCELLATION_ADJUSTMENT'
    | 'NO_SHOW_ADJUSTMENT'
    | 'REFUND_CLAWBACK'
    | 'MANUAL_CORRECTION'
    | 'REVERSAL';
  previousAmount: number;
  newAmount: number;
  deltaAmount: number; // موجب = زيادة، سالب = تخفيض
  linkedEventId?: string | null;
  reason: string;
  performedByUserId: string;
  performedBy: string;
}

export interface CommissionRecord {
  id: string;
  commissionNumber: string;       // e.g. COM-2026-0001
  reservationId: string;
  reservationNumber: string;
  contractId?: string | null;
  direction: CommissionDirection;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;          // User.id | Customer.id | CommissionPartner.id | Supplier.id
  beneficiaryName: string;
  /** لمنع تكرار إنشاء عمولة لنفس (الحجز + المستفيد + الدور) */
  dedupeKey: string;              // `${reservationId}::${beneficiaryType}::${beneficiaryId}`
  currency: CurrencyCode;         // يطابق عملة الحجز افتراضياً — فصل صارم SAR vs MAD
  originalCalculatedAmount: number;
  currentApprovedAmount: number;  // يتحدّث فقط عبر CommissionAdjustmentEntry (سجل غير قابل للطمس)
  paidAmount: number;
  remainingPayableAmount: number; // max(0, currentApprovedAmount - paidAmount)
  clawbackDueAmount: number;      // max(0, paidAmount - currentApprovedAmount) عند الإلغاء بعد الصرف
  status: CommissionRecordStatus;
  eligibilityTrigger: CommissionEligibilityTrigger;
  eligibleAt?: string | null;
  approvedByUserId?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvalNotes?: string | null;
  calculationSnapshot: CommissionCalculationSnapshot;
  adjustments: CommissionAdjustmentEntry[];
  createdByUserId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  idempotencyKey?: string;
  version: number;
  archivedAt?: string | null;
  archiveReason?: string | null;
}
```

### 3.4 سجل صرف العمولات وتوزيعه (`CommissionPayout`)
يدعم صرف عمولة واحدة أو **دفعة صرف مجمّعة (Batch Payout)** لموظف/شريك واحد بنفس العملة وبحركة نقدية/بنكية حقيقية واحدة في `cashMovements`:
```ts
export interface CommissionPayoutAllocation {
  commissionRecordId: string;
  commissionNumber: string;
  reservationId: string;
  reservationNumber: string;
  allocatedAmount: number;
  remainingBefore: number;
  remainingAfter: number;
}

export interface CommissionPayout {
  id: string;
  payoutNumber: string;           // e.g. CPAY-2026-0001
  date: string;                   // YYYY-MM-DD (يُعرض دائماً بـ DD/MM/YYYY عبر formatDate)
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  beneficiaryName: string;
  currency: CurrencyCode;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  financialAccountId: string;
  financialAccountName: string;
  linkedCashMovementId: string;   // إلزامي — يستحيل وجود صرف بدون حركة في cashMovements
  reversalCashMovementId?: string | null;
  status: 'PAID' | 'REVERSED';
  allocations: CommissionPayoutAllocation[];
  referenceOrTransferNote?: string;
  notes?: string;
  paidByUserId: string;
  paidBy: string;
  approvedByUserId?: string | null;
  approvedBy?: string | null;
  createdAt: string;
  reversedAt?: string | null;
  reversedBy?: string | null;
  reversalReason?: string | null;
  idempotencyKey: string;
  version: number;
}
```

### 3.5 امتدادات اختيارية غير مكسرة للكيانات القائمة
- `CustomerReservation`: إضافة حقول اختيارية فقط: `salesOwnerUserId?: string | null`، `salesOwnerName?: string | null`، `referringPartnerId?: string | null`، `referringPartnerType?: CommissionBeneficiaryType | null`.
- `CashMovementType`: إضافة نوعين صريحين: `'COMMISSION_PAYOUT'` (تدفق خارج) و`'COMMISSION_REVERSAL_IN'` (تدفق داخل عند عكس صرف خاطئ أو استرداد Clawback نقدي).
- `CashMovement`: إضافة حقل اختياري `linkedCommissionPayoutId?: string | null`.
- `AuditLog['actionType']`: إضافة `'COMMISSION'`.
- `SensitiveOperationType`: إضافة `CREATE_COMMISSION_RULE`, `UPDATE_COMMISSION_RULE`, `CREATE_COMMISSION_RECORD`, `APPROVE_COMMISSION`, `ADJUST_COMMISSION`, `PAY_COMMISSION`, `REVERSE_COMMISSION_PAYOUT`, `SETTLE_COMMISSION_CLAWBACK`.
- `AttachmentEntityType`: إضافة `'COMMISSION_RECORD'` و`'COMMISSION_PAYOUT'` (لإرفاق إيصال التحويل أو اتفاقية العمولة عبر محرك COMMAND 34).
- `ArchiveEntityType`: إضافة `'COMMISSION_RECORD'` و`'COMMISSION_PARTNER'` مع منع أرشفة أي حجز أو شريك لديه عمولة مستحقة غير مدفوعة أو Clawback مفتوح.

---

## 4. قواعد احتساب العمولات ودورة حياتها

### 4.1 نماذج الاحتساب الستة وضوابط منع الازدواج
جميع العمليات الحسابية تُنفّذ بوحدة السنت الصحيحة (`toCents` / `fromCents` في `src/services/irmEngine.ts`) لمنع أخطاء الفاصلة العائمة:

| النموذج (`calculationBasis`) | المعادلة الحتمية | ضوابط الاستخدام ومنع الازدواج |
|---|---|---|
| **1. نسبة مئوية من قيمة البيع** (`PERCENT_OF_SELL`) | `roundCents(sellBaseCents * ratePercent / 100)` حيث `sellBase` إما صافي البيع بدون ضرائب (`subtotal - discount`) أو الإجمالي | يُحدد أساس البيع صراحةً في القاعدة؛ لا يُخلط مع هامش الربح |
| **2. مبلغ ثابت لكل حجز** (`FIXED_PER_BOOKING`) | `toCents(fixedAmount)` بالعملة المطابقة | مستقل عن عدد الغرف والليالي |
| **3. مبلغ لكل غرفة أو غرفة/ليلة** (`FIXED_PER_ROOM` / `FIXED_PER_ROOM_NIGHT`) | `fixedCents * totalRoomsCount` أو `fixedCents * sum(room.roomsCount * room.nightsCount)` | يُحسب من صفوف `reservation.rooms` الفعلية بعد أي تعديل |
| **4. نسبة من فرق الشراء والبيع** (`PERCENT_OF_GROSS_MARGIN`) | `max(0, roundCents((totalSell - totalSupplyCost) * ratePercent / 100))` | **قواعد صارمة:** (أ) هامش الوساطة نفسه هو ربح المؤسسة وليس عمولة مستحقة لأحد؛ لا تُنشأ عمولة على الهامش إلا إذا كان هناك مستفيد (موظف/شريك) متفق معه على نسبة من صافي الهامش؛ (ب) إذا كانت تكلفة التوريد غير مؤكدة (`UNCONFIRMED_SUPPLY_COST` في حجوزات `ON_REQUEST`) تُعلّق العمولة كـ `PROJECTED` ولا يُسمح بتحويلها إلى `ELIGIBLE`/`APPROVED` حتى تأكيد التكلفة |
| **5. عمولة متفق عليها لكل عقد** (`CONTRACT_AGREEMENT_RATE`) | تُربط بـ `scopeContractId` وتطبق معادلة العقد (نسبة أو مبلغ للغرفة/الليلة) | تتفوق بالأولوية (`priority`) على القاعدة العامة لنفس المستفيد ولا تُجمع معها |
| **6. عمولات خاصة قابلة للتخصيص** (`CUSTOM_MANUAL`) | مبلغ/نسبة يدوية موثقة لمرة واحدة على حجز محدد | تتطلب سبب توثيق إلزامي وموافقة إلزامية وفق `Creator !== Approver` |

**قواعد حظر الجمع التلقائي والاحتساب المزدوج (Anti-Double-Counting Invariants):**
1. **قاعدة لكل `(حجز + مستفيد)`:** لا يُسمح بتطبيق أكثر من قاعدة واحدة على نفس المستفيد لنفس الحجز؛ عند تطابق أكثر من قاعدة يختار المحرك القاعدة الأعلى تخصصاً ثم الأعلى أولوية (`Contract > Hotel > Specific Beneficiary > General Rule`) ويعرض للمستخدم القاعدة المختارة وسبب اختيارها.
2. **تعدد المستفيدين المقصود فقط:** يُسمح بوجود مستفيدين مختلفين على نفس الحجز فقط إذا اختلفا صراحةً (مثلاً: عمولة موظف مبيعات + عمولة شريك إحالة خارجي)، على أن يظهر **إجمالي العمولات المجمع للحجز** والتحذير الحتمي إذا تجاوز إجمالي العمولات `expectedGrossProfit` (صافي ربح سلبي يتطلب اعتماد المدير العام).
3. **بصمة تفرد (`dedupeKey`) + `idempotencyKey`:** يمنع النظام إنشاء سجل عمولة ثانٍ لنفس `(reservationId, beneficiaryType, beneficiaryId)`، ولا تُولّد الفواتير أو الدفعات أي سجل عمولة جديد أبداً.

### 4.2 دورة حياة العمولة (State Machine)

```text
[1] إنشاء/تأكيد الحجز
      │
      ▼
  PROJECTED (متوقعة — لا التزام صرف بعد، لا حركة نقدية)
      │  ← عند تحقق شرط الاستحقاق (مثلاً: تأكيد + سداد كامل / إتمام الإقامة)
      ▼
  ELIGIBLE (مؤهلة للاستحقاق — بانتظار المراجعة والاعتماد)
      │  ← اعتماد من مخوّل (Approver !== Creator && Approver !== Beneficiary)
      ▼
  APPROVED (معتمدة للصرف — التزام مستحق Payable في تقارير ذمم العمولات)
      │
      ├──► PARTIALLY_PAID (صرف جزئي مرتبط بحركة COMMISSION_PAYOUT في cashMovements)
      │         │
      │         ▼
      └──► PAID (مدفوعة بالكامل — مجموع التخصيصات = currentApprovedAmount)
                │
                └──► [إذا أُلغي الحجز/استُرد لاحقاً بعد الصرف] ──► CLAWBACK_DUE (استرداد مستحق)
                     [إذا عُكس الصرف لخطأ صرف] ──────────────► REVERSED (مع حركة COMMISSION_REVERSAL_IN)

* من PROJECTED أو ELIGIBLE أو APPROVED (قبل أي صرف):
  عند إلغاء الحجز بدون استحقاق عمولة ──► CANCELLED (صفر التزام، مع حفظ التاريخ الكامل).
```

---

## 5. سيناريوهات التعديل والإلغاء والاسترداد وعدم الحضور

| السيناريو التشغيلي | الحالة قبل الحدث | الأثر الحتمي على العمولة |
|---|---|---|
| **1. تعديل الحجز (زيادة أو تخفيض السعر/الغرف/الليالي عبر `amendReservation`)** | `PROJECTED` أو `ELIGIBLE` | يُعاد احتساب العمولة تلقائياً من لقطة القاعدة المحفوظة، ويُضاف قيد في `adjustments[]` (`RESERVATION_AMENDMENT`) مع تحديث `currentApprovedAmount` دون حذف المبلغ الأصلي |
| **2. تعديل الحجز بعد الاعتماد وقبل الصرف** | `APPROVED` | إذا **انخفضت** العمولة يُخفض `currentApprovedAmount` فوراً ويوثَّق في `adjustments[]`؛ وإذا **ارتفعت** العمولة يعود الفرق للمراجعة (`ELIGIBLE` أو يتطلب إعادة اعتماد للزيادة فقط) منعاً لزيادة الالتزام دون موافقة |
| **3. تعديل الحجز أو تعديل تكلفة التوريد (`amendReservationSupplyCostPure`) بعد الصرف** | `PAID` / `PARTIALLY_PAID` | لا يُمسّ قيد الصرف التاريخي (`CommissionPayout`) إطلاقاً؛ إذا زاد الاستحقاق يصبح `remainingPayableAmount > 0` (`PARTIALLY_PAID`)، وإذا نقص عن المدفوع يصبح `clawbackDueAmount > 0` (`CLAWBACK_DUE`) ليُسوّى لاحقاً إما بخصمه من دفعة عمولة قادمة أو بتحصيل استرداد نقدي |
| **4. إلغاء مجاني قبل الموعد النهائي (`CANCELLED` بغرامة 0)** | قبل الصرف (`PROJECTED`/`ELIGIBLE`/`APPROVED`) | تتحول العمولة إلى `CANCELLED` ويصبح `currentApprovedAmount = 0` مع توثيق السبب |
| **5. إلغاء بغرامة عميل أو No-Show (COMMAND 30)** | قبل الصرف | **القاعدة الافتراضية المحافظة (`allowOnCancellationPenalty = false`):** تُلغى العمولة (`CANCELLED`, `0`). وإذا فُعّلت في القاعدة (`true`): تُعاد الحسبة على `finalCustomerPenaltyAmount` المحصَّل فعلياً (أو `netCancellationBrokerImpact` إن كان نموذج هامش) ولا تُحتسب أبداً على السعر الأصلي الملغى |
| **6. إلغاء أو No-Show أو استرداد كامل للعميل بعد صرف العمولة** | `PAID` أو `PARTIALLY_PAID` | يُحفظ سجل الصرف الأصلي كما هو، وتتحول حالة العمولة إلى `CLAWBACK_DUE` بالمبلغ الواجب استرداده (`paidAmount - entitledAfterCancel`)، مع إشعار إداري وخيارَين موثقَين: (أ) مقاصّة من دفعة عمولات قادمة لنفس المستفيد وبنفس العملة؛ (ب) تحصيل نقدي/بنكي بقيد `COMMISSION_REVERSAL_IN` |
| **7. إصدار فاتورة عميل/مورد أو تخصيص دفعة أو إلغاء فاتورة (COMMAND 31)** | أي حالة | **لا ينشئ أي سجل عمولة جديد إطلاقاً** (منع الازدواج). دوره الوحيد هو تقييم شرط الاستحقاق (مثلاً: عند انتقال الحجز/الفاتورة إلى `PAID` تتحول العمولة القائمة من `PROJECTED` إلى `ELIGIBLE` تلقائياً) |
| **8. خطأ صرف في حساب بنكي أو مبلغ** | `CommissionPayout` بحالة `PAID` | لا يُحذف الصرف أبداً؛ يُعكس عبر `reverseCommissionPayout` بصلاحية `COMMISSION_REVERSE` فتُنشأ حركة عكسية `COMMISSION_REVERSAL_IN` في نفس الصندوق/البنك وبنفس العملة وتعود `CommissionRecord` إلى `APPROVED` أو `PARTIALLY_PAID` |

---

## 6. التكامل المالي مع الصناديق والبنوك والفواتير وكشوف الحساب والربحية

### 6.1 فصل المراحل المالية الثلاث بدقة
1. **عمولة متوقعة (`PROJECTED` / `ELIGIBLE`):** مؤشر تشغيلي غير مؤثر على رصيد الصناديق أو الذمم النهائية؛ يُعرض كالتزام محتمل (Contingent / Expected Commission).
2. **عمولة مستحقة معتمدة (`APPROVED` / `remainingPayableAmount > 0`):** التزام مستحق الدفع (Commission Payable) يظهر في تقرير ذمم العمولات وصافي الربحية بعد العمولات، **دون التأثير على رصيد الصناديق والبنوك**.
3. **عمولة مدفوعة (`PAID` / `PARTIALLY_PAID` عبر `CommissionPayout`):** **يُحظر قطعاً** تغيير حالة عمولة إلى مدفوعة دون إنشاء `CommissionPayout` مرتبط بحركة `CashMovement` حقيقية (`movementType: 'COMMISSION_PAYOUT'`) تخصم من `FinancialAccount` نشط ومطابق للعملة مع فحص `allowOverdraft`.

### 6.2 فصل العملات الصارم (`SAR` و`MAD`)
- عملة سجل العمولة تطابق عملة الحجز افتراضياً (`SAR` أو `MAD`).
- **يُمنع منعاً باتاً** تحويل `SAR` إلى `MAD` أو العكس ضمنياً عند صرف العمولة أو عند تجميع التقارير.
- عند صرف دفعة عمولات مجمّعة (Batch Payout)، يُلزم المحرك أن تكون جميع سجلات العمولات المختارة والحساب المالي (صندوق/بنك) من **نفس العملة** تماماً.

### 6.3 العلاقة مع المصروفات (`expenses`) وكشوف الحساب (`customerTransactions` / `supplierTransactions`)
- **عدم الازدواج مع `expenses` و`otherExpensesAmount`:** العمولات **لا تُنسخ** إلى `expenses[]` ولا تُضاف إلى `reservation.otherExpensesAmount`، بل تبقى في سجلها المستقل `commissionRecords[]` و`commissionPayouts[]` وتصرف مباشرة بحركة `COMMISSION_PAYOUT` في `cashMovements[]`. بهذا نضمن:
  - عدم تكرار خروج النقد من الصندوق/البنك.
  - عدم خصم العمولة مرتين من الربح.
  - بقاء `calculateFinancialAccountLedgerBalancePure` و`buildFinancialReconciliationSummary` متوازنين بنسبة 100% بعد إضافة `COMMISSION_PAYOUT` (تدفق خارج) و`COMMISSION_REVERSAL_IN` (تدفق داخل) إلى `isCashMovementInflow` (`src/services/irmEngine.ts:7340`).
- **العلاقة مع كشف حساب العميل/الوكالة والمورد:**
  - عمولات الموظفين والشركاء الخارجيين لا تدخل في `customerTransactions` أو `supplierTransactions` لأنها ليست مبيعات غرف ولا توريد فندقي.
  - عمولة وكالة سفر (`TRAVEL_AGENCY`): تُسوى افتراضياً عبر `CommissionPayout` مستقل (خروج نقدي/بنكي) لعدم تشويه كشف فواتير الإقامة. وإذا رغبت الإدارة بدعم «مقاصّة عمولة وكالة كإشعار دائن في كشف حسابها»، يُنفَّذ فقط كخيار صريح موثق (`CREDIT_NOTE` في `customerTransactions` مرتبط بـ `commissionRecordId` مع إغلاق العمولة كـ `SETTLED_BY_CREDIT_NOTE` دون حركة نقدية، ومنع الصرف النقدي المزدوج).
- **معادلة الربحية الصافية بعد العمولات (بفصل `SAR` و`MAD`):**
  - `Gross Margin = totalSellAmount - totalSupplyCost`
  - `Net Profit Before Commissions = Gross Margin - otherExpensesAmount` (المعادلة الحالية المعتمدة دون تغيير)
  - `Net Profit After Commissions = Net Profit Before Commissions - ApprovedAndPaidPayableCommissions` (ويُعرض منفصلاً «الأثر المتوقع للعمولات غير المعتمدة بعد» حتى لا تتضخم الأرقام ولا تُخلط المراحل).

---

## 7. التقارير العملية المقترحة (Reports Center Extension)

تُضاف لوحة تقارير العمولات ضمن مركز التقارير (`OperationsReportsAndSettingsView.tsx`) وقابلة للطباعة والتصدير عبر `exportService.ts` مع فصل تام بين `SAR` و`MAD` وتنسيق تاريخ `DD/MM/YYYY` عبر `formatDate`:

1. **تقرير العمولات حسب الموظف / الطرف المستفيد:** جدول تلخيصي لكل مستفيد (موظف، وكالة، شريك خارجي، مورد) يبيّن: عدد الحجوزات، المتوقع (`PROJECTED/ELIGIBLE`)، المستحق غير المدفوع (`APPROVED/Remaining`)، المدفوع (`PAID`)، والـ `CLAWBACK_DUE` لكل عملة على حدة.
2. **تقرير العمولات المستحقة وغير المدفوعة (Commission Payables):** قائمة الذمم المعتمدة الجاهزة للصرف مع عمر الاستحقاق منذ تاريخ الاعتماد وزر مباشر لإنشاء دفعة صرف مجمّعة (Batch Payout).
3. **تقرير العمولات المدفوعة (Paid Commissions Ledger):** جميع سندات `CommissionPayout` مع رقم السند، التاريخ (`DD/MM/YYYY`)، المستفيد، الصندوق/البنك، طريقة الدفع، رقم حركة `CashMovement`، والحجوزات المشمولة.
4. **تقرير العمولات حسب الحجز والفترة والعملة:** تحليل تفصيلي لكل حجز يظهر قيمة البيع، التكلفة، القاعدة المطبقة، نسبة/مبلغ العمولة، والحالة الحالية مع فلاتر الفترة والعملة ونوع المستفيد.
5. **تقرير العمولات الملغاة والمعكوسة والمستردة (`CANCELLED` / `REVERSED` / `CLAWBACK_DUE`):** لتدقيق الأثر المالي للإلغاءات والاستردادات وتعديلات الأسعار.
6. **تقرير الربحية قبل وبعد العمولات (Net Profitability After Commissions):** مقارنة مباشرة لكل حجز ولكل فترة ولكل عملة (`SAR` / `MAD`):
   `المبيعات | تكلفة التوريد | مصروفات الحجز | صافي الربح قبل العمولات | إجمالي العمولات المعتمدة/المدفوعة | صافي الربح النهائي بعد العمولات | هامش الربح الصافي %`.

---

## 8. الحوكمة والصلاحيات والتدقيق والسلامة التقنية

### 8.1 مصفوفة الصلاحيات التفصيلية المقترحة (RBAC)
| الصلاحية | الوصف | `ROLE-ADMIN` | `ROLE-ACCOUNTANT` | `ROLE-BOOKING` |
|---|---|---|---|---|
| `COMMISSION_VIEW` | عرض العمولات وتقاريرها (مع خيار قصر الموظف على عمولاته الخاصة فقط) | نعم | نعم | نعم (عمولاته فقط) |
| `COMMISSION_RULES_MANAGE` | إنشاء/تعديل/تعطيل قواعد العمولات ودليل الشركاء الخارجيين | نعم | لا | لا |
| `COMMISSION_RECORD_CREATE` | تسجيل عمولة متوقعة أو اقتراح عمولة خاصة (`CUSTOM_MANUAL`) | نعم | نعم | اقتراح فقط |
| `COMMISSION_APPROVE` | اعتماد استحقاق العمولة (`ELIGIBLE -> APPROVED`) أو اعتماد تعديلها | نعم | لا (أو بقرار إداري) | لا |
| `COMMISSION_PAYOUT` | تنفيذ صرف عمولة معتمدة من صندوق/بنك | نعم | نعم | لا |
| `COMMISSION_REVERSE` | عكس صرف عمولة أو تسوية/إعفاء `CLAWBACK_DUE` | نعم | لا | لا |

### 8.2 ضوابط الحوكمة الصارمة
1. **منع الاعتماد الذاتي المزدوج (Dual Maker-Checker):**
   - `ApproverUserId !== CreatorUserId` (تماماً مثل `approvePenaltyOverrideApprovalTransactional` في `src/services/irmEngine.ts:14476`).
   - **إضافة جوهرية للعمولات:** `ApproverUserId !== BeneficiaryUserId` عندما يكون المستفيد موظفاً (`EMPLOYEE`)؛ فلا يجوز أبداً لأي مستخدم — مهما كانت صلاحيته — اعتماد عمولة تعود لنفسه إذا وُجد مستخدم مخوّل آخر، مع توثيق استثناء المالك الوحيد فقط إن كان النظام يعمل بمستخدم نشط واحد (انظر القسم 10 للقرار الصريح).
2. **المعاملات الذرية وOCC وIdempotency:**
   - جميع عمليات الإنشاء والاعتماد والتعديل والصرف والعكس تعمل داخل `allocationLock.runAtomically` و`executeTransactionalUnitOfWork`.
   - فحص `expectedVersion` (OCC) على `CommissionRecord` و`FinancialAccount` و`CommissionPayout`.
   - `idempotencyKey` إلزامي لمنع صرف العمولة مرتين عند النقر المزدوج أو إعادة المحاولة.
3. **سجل التدقيق الكامل (`auditLogs`):**
   - تسجيل كل إنشاء قاعدة، تعديل قاعدة، توليد عمولة، تعديل مبلغ، اعتماد، رفض اعتماد، صرف، عكس صرف، محاولة صلاحية مرفوضة، أو محاولة اعتماد ذاتي مرفوضة.
4. **حماية السجلات التاريخية والأرشفة والنسخ الاحتياطي:**
   - لا يُحذف أي سجل عمولة أو صرف فيزيائياً أبداً (فقط `CANCELLED` أو `REVERSED` أو أرشفة تاريخية غير مدمّرة بعد تمام الإغلاق عبر COMMAND 35).
   - تحديث `archiveEngine.ts` بحيث يُمنع أرشفة أي حجز أو عميل أو شريك لديه عمولة بحالة `APPROVED` / `PARTIALLY_PAID` / `CLAWBACK_DUE`.
   - تضمين `commissionPartners`, `commissionRules`, `commissionRecords`, `commissionPayouts` شرطياً في `BackupFormatEngine.computeCanonicalHash` لضمان استعادة كاملة عبر `.irmbak` وتوافق 100% مع النسخ القديمة.

---

## 9. خطة التنفيذ المرحلية واختبارات القبول (عند الاعتماد)

### 9.1 مراحل التنفيذ المقترحة (بعد موافقة المالك)
- **المرحلة 1 (`P2-E.1` — الأنواع والمحرك النقي):** إضافة الأنواع إلى `src/types/irm.ts` وبناء محرك حتمي نقي مستقل `src/services/commissionEngine.ts` (احتساب النماذج الـ 6، اختيار الأولوية بدون جمع تلقائي، آلة الحالات، معالجة التعديل والإلغاء وClawback، التحقق من Maker-Checker، وتقارير الربحية بعد العمولات).
- **المرحلة 2 (`P2-E.2` — المستودع والربط التشغيلي والتخزين):** إضافة المجموعات الاختيارية في `seedData.ts` و`backupFormatEngine.ts` و`archiveEngine.ts`، وإضافة `COMMISSION_PAYOUT`/`COMMISSION_REVERSAL_IN` في `irmEngine.ts`، وبناء دوال المستودع الذرية في `irmRepository.ts` مع ربطها السلس بأحداث إنشاء/تعديل/إلغاء/No-Show الحجز وتأكيد الدفعات.
- **المرحلة 3 (`P2-E.3` — واجهات الإدارة والتقارير):** إنشاء شاشة «إدارة العمولات التجارية» (`CommissionManagementView.tsx`) المتجاوبة لـ Desktop وMobile (القواعد، الشركاء الخارجيين، سجل العمولات والاعتماد، صرف فردي ومجمّع من الصندوق/البنك عبر `UnifiedModal` فقط)، وإضافة تبويب تقارير العمولات والربحية الصافية بعدها في مركز التقارير، وإظهار ملخص العمولات داخل بطاقة الحجز.
- **المرحلة 4 (`P2-E.4` — الاختبارات الآلية والتحقق في Chromium):** بناء حزمة `src/services/commissionEngine.test.ts` (24 سيناريو قبول) + تشغيل جميع الاختبارات التراجعية (`109+` اختبار) + `tsc --noEmit` + `vite build` + تحقق فعلي في Chromium على Desktop (`1440×900`) وMobile (`390×844`).

### 9.2 قائمة اختبارات القبول الإلزامية (`commissionEngine.test.ts`)
1. احتساب كل نموذج من النماذج الستة بدقة السنت (`PERCENT_OF_SELL` صافي/إجمالي، ثابت للحجز، لكل غرفة، لكل غرفة/ليلة، نسبة من الهامش، قاعدة عقد، مخصصة).
2. منع الجمع التلقائي عند تطابق أكثر من قاعدة لنفس المستفيد (أولوية حتمية واحدة فقط).
3. منع إنشاء عمولة مكررة لنفس `(الحجز + المستفيد)` عبر `dedupeKey` و`idempotencyKey`.
4. تعليق تحويل عمولة الهامش إلى `ELIGIBLE` ما دامت تكلفة التوريد غير مؤكدة (`ON_REQUEST`).
5. انتقال الحالة وفق شرط الاستحقاق (`PROJECTED -> ELIGIBLE -> APPROVED -> PARTIALLY_PAID -> PAID`).
6. رفض أي صرف عمولة دون حركة فعلية في `cashMovements` أو بحساب مالي بعملة مخالفة أو رصيد غير كافٍ (منع Overdraft).
7. صرف مجمّع (Batch Payout) لعدة حجوزات بنفس العملة مع حركة نقدية واحدة، ورفض خلط `SAR` و`MAD` في دفعة واحدة.
8. تعديل الحجز (زيادة ونقصان) وتحديث العمولة قبل الاعتماد وبعد الاعتماد وبعد الصرف مع حفظ سجل التعديلات.
9. إلغاء مجاني للحجز قبل الصرف (`CANCELLED`, `0`)، وإلغاء بغرامة / `No-Show` وفق إعداد القاعدة.
10. إلغاء حجز بعد صرف العمولة وتحوّلها إلى `CLAWBACK_DUE` دون طمس الصرف التاريخي، ثم تسوية الـ Clawback.
11. عكس صرف خاطئ (`reverseCommissionPayout`) وإنشاء حركة `COMMISSION_REVERSAL_IN` وتطابق رصيد الصندوق 100%.
12. إصدار فاتورة وتخصيص دفعة وتعديل فاتورة لا يُنتج أي عمولة مزدوجة.
13. التحقق من معادلة الربحية قبل العمولات وبعد العمولات بعملتَي `SAR` و`MAD` دون خصم مزدوج مع `otherExpensesAmount`.
14. إنفاذ RBAC التفصيلي ومنع الاعتماد الذاتي (`Approver !== Creator` و`Approver !== Beneficiary`) وتسجيل كل حدث ومحاولة مرفوضة في `auditLogs`.
15. حماية OCC وتزامن `allocationLock` وrollback ذري كامل عند الفشل المحاكى (`simulatedFailure`).
16. منع أرشفة حجز/شريك لديه عمولة مستحقة أو `CLAWBACK_DUE`، وتوافق `.irmbak` ذهاباً وإياباً مع النسخ القديمة.

---

## 10. فصل القرارات: المعتمد مهنياً مقابل ما يتطلب موافقة صريحة

### 10.1 قرارات هندسية ومحاسبية يمكن اعتمادها مهنياً دون الحاجة لسؤال
1. **عدم إنشاء دفتر مالي ثانٍ:** جميع الصرفيات والعكوسات تمر حصراً عبر `cashMovements` و`financialAccounts` بنوعَي `COMMISSION_PAYOUT` و`COMMISSION_REVERSAL_IN`، مع فصلها عن `otherExpensesAmount` منعاً للخصم المزدوج.
2. **فصل العملات الصارم (`SAR` و`MAD`):** لا تحويل تلقائي ضمني أبداً في العمولات أو الصرف المجمّع أو التقارير.
3. **حظر الحذف الفيزيائي:** سجل العمولات والصرف غير قابل للحذف (فقط `CANCELLED` / `REVERSED` / أرشفة تاريخية غير مدمّرة).
4. **حفظ لقطة القاعدة (`calculationSnapshot`) وقت الحساب:** تعديل نسبة القاعدة لاحقاً لا يغيّر العمولات التاريخية المعتمدة أو المدفوعة.
5. **الاعتماد على حساب السنت الصحيح (`toCents`/`fromCents`) وتاريخ موحد (`DD/MM/YYYY` عبر `formatDate`) ونوافذ داخلية (`UnifiedModal` فقط).**
6. **توافق 100% مع `.irmbak` والنسخ القديمة + تخزين محلي Offline-First بالكامل.**

### 10.2 قرارات تجارية جوهرية تتطلب موافقتك الصريحة قبل بدء التنفيذ

يرجى تحديد اختيارك في النقاط الخمس التالية قبل إصدار أمر التنفيذ:

1. **شرط استحقاق العمولة الافتراضي (`Default Eligibility Trigger`):**
   - **الخيار أ (الأكثر تحفظاً مالياً — موصى به):** لا تستحق العمولة (`ELIGIBLE`) إلا بعد **سداد العميل الكامل وإتمام الإقامة (`ON_CHECK_OUT_COMPLETED` + `PAID`)**.
   - **الخيار ب:** تستحق بمجرد **سداد العميل الكامل (`ON_FULL_CUSTOMER_PAYMENT`)** حتى قبل المغادرة.
   - **الخيار ج:** تستحق بمجرد **تأكيد الحجز (`ON_BOOKING_CONFIRMED`)**. *(مع إمكانية تخصيص الشرط لكل قاعدة على حدة).*

2. **أساس احتساب النسبة المئوية من البيع (`PERCENT_OF_SELL`):**
   - **الخيار أ (موصى به محاسبياً):** على **صافي قيمة البيع بعد الخصم وقبل الضرائب والرسوم** (`NET_SELL_EXCLUDING_TAX`).
   - **الخيار ب:** على **إجمالي فاتورة البيع شاملة الضرائب والرسوم** (`GROSS_TOTAL_SELL`).

3. **سياسة العمولة عند إلغاء الحجز بغرامة أو `No-Show`:**
   - **الخيار أ (موصى به):** تُلغى العمولة بالكامل (`0`) افتراضياً، مع إتاحة خيار اختياري في القاعدة لحسابها على الغرامة المحصلة فعلياً.
   - **الخيار ب:** تُحتسب تلقائياً على صافي الغرامة المحصّلة من العميل (`finalCustomerPenaltyAmount`).

4. **تسوية عمولة وكالات السفر (`TRAVEL_AGENCY`):**
   - **الخيار أ (موصى به كبداية نظيفة):** صرف مستقل عبر `CommissionPayout` من الصندوق/البنك فقط (فصل تام عن فواتير الحجوزات).
   - **الخيار ب:** دعم الطريقتين: صرف نقدي/بنكي **أو** مقاصّة كإشعار دائن (`CREDIT_NOTE`) في كشف حساب الوكالة.

5. **سياسة الاعتماد الذاتي في حالة «المستخدم الوحيد / المالك العام» (`Single-Owner Mode`):**
   - القاعدة الصارمة هي منع `Approver === Beneficiary` و`Approver === Creator` دائماً للموظفين.
   - **السؤال:** إذا كان «المدير العام / المالك» (`ROLE-ADMIN`) هو المستخدم الوحيد الفعلي على الجهاز وأراد اعتماد عمولة أنشأها بنفسه لموظف آخر (ليست عمولته الشخصية)، هل نسمح له بتجاوز قيد `Creator !== Approver` مع تسجيل تحذير في `AuditLog` عندما لا يوجد مستخدم معتمد ثانٍ، أم نفرض دائماً مستخدماً ثانياً لكل اعتماد؟ *(ملاحظة: عمولة الموظف لنفسه `Approver === Beneficiary` تبقى ممنوعة في جميع الأحوال).*

---

## الإفصاح المعماري الإلزامي

**هل يتصل هذا التصميم أو المرحلة COMMAND 36 بأي خادم خارجي؟**  
**لا.** لم يُعدَّل أي ملف برمجي في هذه المرحلة، والتصميم المقترح يعمل محلياً بالكامل بنسبة 100% بنمط **Offline-First** على التخزين المحلي وأرشيف `.irmbak` دون PostgreSQL أو قاعدة بيانات سحابية أو أي خادم خارجي.
