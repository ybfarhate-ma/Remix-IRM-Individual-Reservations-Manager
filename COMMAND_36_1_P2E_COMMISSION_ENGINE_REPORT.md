# COMMAND 36.1 — P2-E.1: Commission Domain Model & Pure Calculation Engine Report
# تقرير تنفيذ المرحلة COMMAND 36.1 (P2-E.1): نموذج بيانات العمولات ومحرك الاحتساب النقي

**المشروع:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**المرحلة:** COMMAND 36.1 — P2-E.1 (المرحلة التنفيذية الأولى: نموذج البيانات والمحرك النقي فقط)  
**المرجع:** COMMAND 36 (القرارات التجارية المعتمدة الـ 5 + التصحيحات التصميمية الإلزامية)  
**تاريخ التحقق:** 27/11/2026  

---

## 1. الملفات المعدّلة والجديدة (Strict Scope Compliance)

### ملفات جديدة
1. `src/services/commissionEngine.ts` — محرك عمولات نقي وحتمي (`pure deterministic`) خالٍ تماماً من أي آثار جانبية أو عمليات I/O أو ترحيلات مالية/مخزنية.
2. `src/services/commissionEngine.test.ts` — حزمة اختبارات آلية (`node:test`) تغطي جميع النماذج السبعة والسيناريوهات الـ 17+ المطلوبة في COMMAND 36.1.
3. `COMMAND_36_1_P2E_COMMISSION_ENGINE_REPORT.md` — هذا التقرير.

### ملفات معدّلة (امتداد نقي فقط دون المساس بالأنواع القائمة)
1. `src/types/irm.ts` — إضافة قسم `COMMAND 36.1 (P2-E.1)` في نهاية الملف فقط (الأسطر `3452–3868`) دون تعديل أي نوع مالي أو مخزني أو تشغيلي قائم (`CustomerReservation`, `CashMovement`, `CashMovementType`, `Expense`, `AuditLog` لم تُمس إطلاقاً).

### ملفات لم تُمسّ التزاماً بحدود المرحلة (Section 6)
- لم يُعدَّل `src/repositories/irmRepository.ts`.
- لم يُعدَّل `src/repositories/seedData.ts`.
- لم يُعدَّل `src/services/irmEngine.ts` أو `src/services/archiveEngine.ts` أو `src/services/backupFormatEngine.ts`.
- لم تُعدَّل أي واجهة مستخدم أو تقرير مرئي أو صندوق أو حساب بنكي.

---

## 2. دوال المحرك المنفّذة (`src/services/commissionEngine.ts`)

| المجموعة الوظيفية | الدوال والثوابت المنفّذة | المسؤولية والضوابط المطبّقة |
|---|---|---|
| **القواعد الافتراضية المعتمدة** | `DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER` (`ON_CHECK_OUT_COMPLETED_AND_PAID`), `DEFAULT_COMMISSION_SELL_BASE_MODE` (`NET_SELL_EXCLUDING_TAX`), `DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY` (`false`), `DEFAULT_COMMISSION_SETTLEMENT_MODE` (`INDEPENDENT_PAYOUT`), `COMMISSION_CALCULATION_BASES` (7 نماذج موحدة) | تثبيت القرارات التجارية الخمسة المعتمدة وتوحيد النماذج السبعة |
| **حساب السنت الصحيح** | `toCommissionCents`, `fromCommissionCents`, `roundPercentageOfCents` | جميع العمليات المالية بوحدة السنت الصحيحة لمنع أخطاء الفاصلة العائمة |
| **مقاييس الحجز وتأكيد التكلفة** | `getReservationNetSellExTaxCents`, `getReservationGrossSellCents`, `getReservationRoomAndNightMetrics`, `isReservationSupplyCostFinalizedPure` | الفصل بين صافي البيع بدون ضرائب وإجمالي البيع، والتحقق من تأكيد تكلفة التوريد في `ON_REQUEST` |
| **منع الازدواج واختيار القاعدة** | `buildCommissionDedupeKey`, `validateCommissionBeneficiaryUniquenessPure`, `computeCommissionRuleSpecificityScore`, `selectApplicableCommissionRulePure` | اختيار قاعدة واحدة فقط بالأعلى تخصصاً ثم الأولوية مع تعطيل القواعد المتعارضة دون جمعها أبداً، والسماح بتعدد المستفيدين المختلفين |
| **الاحتساب وبناء اللقطة التاريخية** | `calculateCommissionAmountPure`, `createProjectedCommissionRecordPure` | تنفيذ النماذج الـ 7 (`PERCENT_OF_SELL`, `FIXED_PER_BOOKING`, `FIXED_PER_ROOM`, `FIXED_PER_ROOM_NIGHT`, `PERCENT_OF_GROSS_MARGIN`, `CONTRACT_AGREEMENT_RATE`, `CUSTOM_MANUAL`) مع تجميد `CommissionCalculationSnapshot` وفصل صارم لـ `SAR` و`MAD` |
| **الأهلية وآلة الحالات** | `evaluateCommissionEligibilityPure`, `validateCommissionStatusTransitionPure` | فحص الشرط الافتراضي والشروط المخصصة، تعليق عمولة الهامش عند عدم تأكيد التكلفة، ومنع الانتقالات غير المسموحة |
| **التعديلات والإلغاء وClawback والمقاصّة** | `previewCommissionAmendmentRecalculationPure`, `getCollectedCancellationPenaltyCents`, `previewCommissionCancellationOrNoShowImpactPure`, `calculateCommissionClawbackOffsetPure`, `classifyCommissionFinancialFlowPure` | إعادة الاحتساب من اللقطة المجمدة، الإلغاء المجاني والغرامة وNo-Show، التمييز بين `COMMISSION_REVERSAL_IN` و`COMMISSION_CLAWBACK_IN`، ومقاصّة Clawback غير النقدية (`createsCashMovement: false`) |
| **الحوكمة (Maker-Checker ووضع المستخدم الوحيد)** | `evaluateCommissionApprovalGovernancePure` | منع اعتماد المستفيد لعمولته الشخصية دائماً (حتى للمدير العام)، وقبول استثناء المستخدم الوحيد لـ `ROLE-ADMIN` فقط لمستفيد آخر عند انعدام معتمد ثانٍ نشط وبسبب موثق + تحذير تدقيق |
| **الربحية بعد العمولات** | `calculateProfitabilityAfterCommissionsPure` | `Net Profit After Commissions = Net Profit Before Commissions - Approved Commission Expense` بفصل `SAR` و`MAD` وعرض المتوقع والمدفوع والمتبقي والـ Clawback بصورة مستقلة دون خصم مزدوج |

---

## 3. نتائج الاختبارات الفعلية (Verified Automated Tests)

### 3.1 حزمة اختبارات COMMAND 36.1 (`src/services/commissionEngine.test.ts`) — **VERIFIED (7/7 PASS)**
الأمر المنفذ:
```bash
npx --yes tsx --test src/services/commissionEngine.test.ts
```
النتيجة الفعلية: `tests 7 | pass 7 | fail 0` (المدة: `495.45ms`):
1. `C36.1-01: All 7 calculation models, Net vs Gross sell base, cent rounding precision & currency guard` — **PASS** (`4.21ms`)
2. `C36.1-02: Select most specific rule without stacking; prevent duplicate beneficiary; allow distinct beneficiaries` — **PASS** (`1.68ms`)
3. `C36.1-03: Suspend margin commission when ON_REQUEST supply cost unconfirmed & protect historical snapshot from rule edits` — **PASS** (`1.46ms`)
4. `C36.1-04: Default & custom eligibility triggers and state machine transition enforcement` — **PASS** (`0.90ms`)
5. `C36.1-05: Free cancellation, penalty cancellation, No-Show, amendments (up/down), Clawback & non-cash offset` — **PASS** (`1.64ms`)
6. `C36.1-06: Enforce Maker-Checker, allow documented Single-Owner exception for other beneficiary, ALWAYS forbid self-beneficiary` — **PASS** (`0.93ms`)
7. `C36.1-07: Profitability after commissions with strict SAR/MAD isolation and zero double-deduction` — **PASS** (`0.88ms`)

### 3.2 الاختبارات التراجعية الكاملة للمشروع — **VERIFIED (116/116 PASS)**
الأمر المنفذ:
```bash
npx --yes tsx --test src/services/commissionEngine.test.ts src/services/archiveEngine.test.ts src/services/documentAttachmentEngine.test.ts src/services/irmEngine.test.ts
```
النتيجة الفعلية: `tests 116 | pass 116 | fail 0` (المدة: `4659.43ms`) — **صفر تراجعات** في جميع الحسابات المالية والمخزنية والفواتير والعروض والأرشفة والمرفقات القائمة (COMMAND 23–35).

---

## 4. نتائج الفحص الساكن والبناء الإنتاجي (Typecheck & Build) — **VERIFIED**

- **`tsc --noEmit` (`npm run lint`):** نجاح تام — **0 errors** (Exit code 0).
- **`vite build` (`compile_applet`):** نجاح تام — **Build succeeded**.

---

## 5. القيود المؤجلة عمداً للمراحل اللاحقة (Out-of-Scope by Design)

التزاماً بالقسم السادس من COMMAND 36.1، لم تُنفّذ العناصر التالية في هذه المرحلة وتُرحّل للمرحلة `COMMAND 36.2 (P2-E.2)` وما بعدها:
1. التخزين الدائم داخل `IrmDatabaseSnapshot` و`irmRepository.ts` (مع `allocationLock` وOCC وIdempotency و`auditLogs`).
2. ربط توليد وتحديث العمولات تلقائياً بأحداث إنشاء/تعديل/إلغاء/No-Show الحجوزات وتأكيد الدفعات.
3. إضافة `COMMISSION_PAYOUT` و`COMMISSION_REVERSAL_IN` و`COMMISSION_CLAWBACK_IN` إلى `CashMovementType` وتنفيذ صرف العمولات الفعلي (`CommissionPayout`) من الصناديق والبنوك.
4. تحديث `archiveEngine.ts` (لمنع أرشفة سجل ذي عمولة مفتوحة) و`backupFormatEngine.ts` (لشمول مجموعات العمولات في `.irmbak`).
5. واجهات إدارة العمولات وتقاريرها المرئية في مركز التقارير.

---

## 6. تأكيدات السلامة المالية والمعمارية الإلزامية

1. **تأكيد عدم إنشاء أي حركة مالية أو مخزنية:** هذه المرحلة تضمّنت تعريفات TypeScript ومحركاً حسابياً نقياً واختبارات وحدة فقط؛ لم تُنشأ أو تُعدّل أي حركة في `cashMovements` أو `payments` أو `customerTransactions` أو `supplierTransactions` أو `expenses` أو `inventoryLedger`، ولم يتغيّر أي منطق مالي قائم.
2. **الإجابة الصريحة: هل يتصل هذا الكود بأي خادم خارجي؟**  
   **لا.** جميع أنواع ووظائف واختبارات COMMAND 36.1 تعمل محلياً 100% بنمط **Offline-First** (حسابات TypeScript حتمية نقية دون أي اتصال شبكي أو خادم خارجي أو قاعدة بيانات سحابية أو ذكاء اصطناعي).
