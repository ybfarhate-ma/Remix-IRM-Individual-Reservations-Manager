# تقرير التنفيذ والتحقق — COMMAND 25 (P0-C)
## إدارة الصناديق النقدية والحسابات البنكية + عمليات المصروفات
**النظام:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**المرجع الوظيفي:** `COMMAND_22_FUNCTIONAL_GAP_ANALYSIS.md`  
**الفجوات المعالَجة:** `E3` (إدارة الصناديق النقدية والحسابات البنكية) و`E4` (إدارة المصروفات التشغيلية ومصروفات الحجوزات)  
**الأولوية:** P0 — Critical Financial Operations  
**الحالة:** مُنفَّذ ومُتحقَّق منه في بيئة الويب/المتصفح الفعلي (Node + Vite + Chromium/IndexedDB)

---

## 1. الفجوات التي تمت معالجتها

1. **الفجوة E3 (إدارة الصناديق النقدية والحسابات البنكية):**
   - استكمال دورة الحياة الكاملة للصناديق النقدية (`CASH`) والحسابات البنكية (`BANK`) بعملة أساسية ثابتة (`SAR` أو `MAD`) مع اسم المسؤول/أمين الصندوق، سياسة السحب على المكشوف (`allowOverdraft` الافتراضي `false`)، التحكم بالتفعيل والتعطيل، ومنع التعديل المباشر للعملة أو الرصيد الافتتاحي/الحالي.
   - حماية سلامة السجل التاريخي بمنع حذف أي حساب يمتلك حركات مالية أو رصيداً غير صفري، مع الإبقاء على كامل الرصيد وكشف الحساب عند التعطيل، وحظر تنفيذ أي مصروف أو تحويل أو دفعة على حساب معطّل.
   - عدم إضافة أي حسابات افتراضية زائدة إلى البيانات التمهيدية (`seedData.ts` يحافظ على الحسابات الـ 3 الأساسية فقط بمطابقة 0.00).

2. **الفجوة E4 (المصروفات التشغيلية ومصروفات الحجوزات):**
   - بناء منظومة تسجيل المصروفات التشغيلية (9 تصنيفات: الإيجار، الرواتب والأجور، الكهرباء والمياه، الاتصالات والإنترنت، التسويق والإعلان، القرطاسية واللوازم، الصيانة والتشغيل، الرسوم البنكية، مصروفات إدارية أخرى) ومصروفات الحجوزات (5 تصنيفات: رسوم إضافية، نقل ومواصلات، خدمات فندقية إضافية، مصروفات تشغيلية للحجز، مصروفات أخرى موثقة).
   - الخصم الذري من الحساب المالي المختار مع توليد حركة مرتبطة (`EXPENSE_OUT`) داخل دفتر `cashMovements` الموحد، وتحديث `otherExpensesAmount` و`expectedNetProfit` في الحجز عند ربط المصروف بحجز — دون أي مساس بدفاتر العملاء (`customerTransactions`) أو الموردين (`supplierTransactions`) أو المدفوعات التاريخية (`payments`).
   - دعم عكس المصروف (`reverseExpenseTransactional`) وتصحيحه الذري (`correctExpenseTransactional`) دون حذف الحركة الأصلية مطلقاً (توليد حركة عكسية مرتبطة `EXPENSE_REVERSAL_IN` + تحديث الرصيد وصافي ربح الحجز + تسجيل السبب والمستخدم والطابع الزمني).

---

## 2. الملفات المنشأة والمعدّلة

| المسار | نوع التعديل | الملخص |
|---|---|---|
| `src/types/irm.ts` | تعديل | توسيع `AuditLog['actionType']` بـ `'EXPENSE'`، وإضافة حقول `custodianName` و`allowOverdraft` و`notes` لـ `FinancialAccount`، وأنواع حركات `EXPENSE_OUT` و`EXPENSE_REVERSAL_IN` و`ACCOUNT_ADJUSTMENT_*` لـ `CashMovement`، ونماذج `Expense` و`FinancialAccountStatement` و`ExpenseReportSummary` و`LiquidFundsSummary`. |
| `src/repositories/seedData.ts` | تعديل | إضافة مصفوفة `expenses?: Expense[]` إلى `IrmDatabaseSnapshot` وتهيئة `expenses: []` و`allowOverdraft: false` دون إضافة حسابات افتراضية غير ضرورية. |
| `src/services/backupFormatEngine.ts` | تعديل | تضمين `expenses` في حساب بصمة `SHA-256` المعيارية عند وجود مصروفات (مع الحفاظ على التوافق العكسي 100% مع أرشيفات `.irmbak` السابقة للأمر 25) وإضافتها إلى `recordsCount`. |
| `src/services/irmEngine.ts` | تعديل | إضافة محرك الأمر 25 الكامل داخل نفس المحرك الذري (`executeAtomicTransaction`) مع حماية الحسابات المعطّلة في الدفعات والتحويلات، وحسابات السنت الصحيح (`toCents`/`fromCents`)، ومطابقة كشوف الحسابات والسيولة وتقارير المصروفات. |
| `src/repositories/irmRepository.ts` | تعديل | إضافة واجهات المستودع المحمية بالقفل الذري `allocationLock` وصلاحيات RBAC الصارمة، وضمان تهيئة `expenses` و`allowOverdraft` في `commitState` بما يشمل استعادة النسخ القديمة. |
| `src/components/CashBankAndExpensesPanel.tsx` | جديد | واجهة متكاملة من 4 تبويبات (الصناديق والبنوك، المصروفات، التحويلات وحركات الخزينة، كشوف الحسابات وتقارير المصروفات) مع 5 نوافذ داخلية موحدة (`UnifiedModal`) ومعاينة الأثر المالي قبل الحفظ والطباعة وتصدير Excel. |
| `src/components/FinanceStatementsAndCashView.tsx` | تعديل | ربط وضع `CASH_BANKS` بالمكوّن الجديد `CashBankAndExpensesPanel`، وتقييد قوائم الحسابات في شاشة الدفعات بالحسابات النشطة فقط (`a.isActive`)، وإزالة الاستيرادات غير المستخدمة. |
| `src/services/irmEngine.test.ts` | تعديل | إضافة حزمة اختبارات Command 25 P0-C (3 اختبارات شاملة تغطي جميع السيناريوهات الـ 20 المطلوبة في القسم 10). |

---

## 3. الحسابات والوظائف التي تم إنشاؤها وإعادة استخدامها

### وظائف أُعيد استخدامها من المحرك والمستودع القائمين (دون دفتر موازٍ)
- `executeAtomicTransaction` في `src/services/irmEngine.ts` (آلية الذرية الكاملة + Rollback + Idempotency + Audit Trail).
- `transferBetweenAccountsTransactional` في `src/services/irmEngine.ts` (مع إضافة حارس منع الحسابات المعطّلة `!fromAccount.isActive || !toAccount.isActive`).
- `AtomicInventoryAllocationLock` (`allocationLock.runAtomically`) و`checkPermission` في `src/repositories/irmRepository.ts`.
- `toCents` / `fromCents` و`formatDate` (`DD/MM/YYYY`) و`formatMoney` و`UnifiedModal` و`FeedbackBanner` و`EmptyState` و`exportToExcelSpreadsheet` و`PrintableDocumentModal`.

### وظائف جديدة داخل المحرك الموحد
- **إدارة الحسابات:** `createFinancialAccountTransactional`، `updateFinancialAccountTransactional`، `toggleFinancialAccountActiveTransactional`، `deleteFinancialAccountTransactional`.
- **عمليات المصروفات:** `recordExpenseTransactional`، `reverseExpenseTransactional`، `correctExpenseTransactional`.
- **الاستعلام والمطابقة والتقارير:** `calculateFinancialAccountLedgerBalancePure`، `buildFinancialAccountStatementPure`، `buildLiquidFundsSummaryPure`، `buildExpenseReportPure`.
- **طرق المستودع (`irmRepository`):** `createFinancialAccount`، `updateFinancialAccount`، `toggleFinancialAccountActive`، `deleteFinancialAccount`، `recordExpense`، `reverseExpense`، `correctExpense`، `getFinancialAccountStatement`، `getExpenseReport`، `getLiquidFundsSummary`.

---

## 4. طريقة احتساب الأرصدة والمطابقة المالية

- **مصدر حقيقة واحد (Single Ledger):** يُحتسب رصيد كل صندوق أو حساب بنكي من `openingBalance` زائداً مجموع التدفقات الداخلة (`PAYMENT_IN`، `TRANSFER_IN`، `EXPENSE_REVERSAL_IN`، `ACCOUNT_ADJUSTMENT_IN`) ناقصاً مجموع التدفقات الخارجة (`PAYMENT_OUT`، `REFUND_OUT`، `TRANSFER_OUT`، `EXPENSE_OUT`، `ACCOUNT_ADJUSTMENT_OUT`) بحسابات أعداد صحيحة بالسنت (`toCents`/`fromCents`) لمنع أي انحراف عشري.
- **مطابقة 0.00:** تتحقق الدالتان `calculateFinancialAccountLedgerBalancePure` و`buildFinancialAccountStatementPure` من أن الفرق (`variance`) بين الرصيد المحسوب من دفتر الحركات وبين `account.currentBalance` يساوي `0.00` بالضبط (`isReconciled: true`).
- **الفصل التام للعملات:** تُعرض وتُجمع الأرصدة والسيولة والمصروفات بشكل منفصل تماماً لـ `SAR` و`MAD` في `LiquidFundsSummary` و`ExpenseReportSummary` دون أي خلط أو تحويل ضمني.

---

## 5. طريقة تسجيل المصروفات وتصحيحها/عكسها

- **التسجيل (`recordExpenseTransactional`):**
  1. التحقق من الصلاحية (`MANAGE_FINANCE` أو `APPROVE_FINANCE`؛ محظور كلياً على مسؤول الحجوزات `USR-02`).
  2. التحقق من صحة المدخلات (مبلغ موجب، تاريخ ISO صالح، اسم مستفيد ووصف إلزاميان، حساب نشط ومطابق للعملة، وعدم تجاوز الرصيد عندما `allowOverdraft === false`).
  3. في مصروف الحجز: التحقق من وجود الحجز وعدم كونه في حالة مغلقة/ملغاة (`CANCELLED`/`REJECTED`/`EXPIRED`) وتطابق عملته مع عملة الحساب.
  4. الخصم من `account.currentBalance` (مع زيادة `account.version`) + إضافة حركة `EXPENSE_OUT` مرتبطة بـ `linkedExpenseId` + إضافة سجل `Expense` + تحديث `reservation.otherExpensesAmount` و`expectedNetProfit` (إن كان مرتبطاً بحجز) + تسجيل `AuditLog` — كل ذلك في معاملة ذرية واحدة محمية بـ `Idempotency` و`OCC`.
- **العكس والتصحيح (`reverseExpenseTransactional` / `correctExpenseTransactional`):**
  - يتطلب صلاحية `APPROVE_FINANCE` (محظور على المحاسب `USR-03` ومسؤول الحجوزات `USR-02` دون منح صلاحيات إضافية).
  - لا يتم حذف المصروف الأصلي أو حركته الأصلية (`EXPENSE_OUT`) مطلقاً؛ بل يُوسم المصروف الأصلي بحالة `REVERSED` وتُنشأ حركة `EXPENSE_REVERSAL_IN` مرتبطة بـ `linkedReversalOfMovementId` لإعادة الرصيد واستعادة صافي ربح الحجز، وفي حالة التصحيح يُسجل المصروف الجديد المصحح ذرياً ضمن نفس المعاملة.

---

## 6. طريقة التحويلات بين الحسابات

- عبر `transferBetweenAccountsTransactional` داخل نفس دفتر `cashMovements`:
  - يُسجل زوج حركات مترابط (`TRANSFER_OUT` من المصدر و`TRANSFER_IN` إلى الوجهة) بمبلغ متساوٍ داخل معاملة ذرية واحدة.
  - يُرفض التحويل من الحساب إلى نفسه، أو بين عملتين مختلفتين (`SAR` ↔ `MAD`)، أو على حساب معطّل، أو عند عدم كفاية الرصيد، أو عند تكرار مفتاح `Idempotency`.
  - لا يُسجَّل التحويل مطلقاً كإيراد أو مصروف، وبالتالي لا يؤثر على إجماليات تقارير المصروفات أو الربحية.

---

## 7. نتائج الاختبارات والتحقق الفعلي

### أ. اختبارات الوحدة والتكامل والانحدار (`npx --yes tsx --test src/services/irmEngine.test.ts`)
- **الإجمالي:** **51 اختباراً** — **51 ناجحاً (PASS)**، **0 فاشل**، **0 متجاوز** (المدة: `2.51s`).
- **تغطية الأمر 25 (الاختبارات 49–51):**
  - إنشاء صندوق نقدي وحساب بنكي، منع تكرار الرمز، تعديل البيانات التعريفية مع OCC، حظر تعديل العملة/الرصيد مباشرة، تعطيل الحساب مع حفظ الرصيد ومنع العمليات عليه، حظر حذف الحساب ذي الحركات/الرصيد غير الصفري، والسماح بحذف حساب جديد فارغ بـ 0 حركات.
  - تسجيل مصروف تشغيلي ومصروف مرتبط بحجز، رفض المدخلات غير الصالحة والسحب على المكشوف وتعارض العملات، حماية `Idempotency` (`ALREADY_PROCESSED` و`CONFLICT`)، والرجوع الكامل `Rollback` عند فشل تحديث السجل أو سجل التدقيق (`RECORD_UPDATE_FAILURE` / `AUDIT_LOG_FAILURE`).
  - العكس والتصحيح الذري دون حذف الحركة الأصلية، التحويل بنفس العملة ورفض التحويل بين عملتين أو لنفس الحساب، الفصل التام بين `SAR` و`MAD`، وعدم المساس بدفاتر العملاء والموردين والمدفوعات التاريخية.
  - اختبار RBAC الصارم عبر `irmRepository` (`USR-02` محظور كلياً، `USR-03` مسموح له بتسجيل المصروفات والتحويل ومحظور من إدارة الحسابات وعكس/تصحيح المصروفات، `USR-01` كامل الصلاحية)، وخلو `auditLogs` من أي `PIN`/`pinHash`/`pinSalt`.
  - دورة النسخ الاحتياطي والاستعادة المشفرة `.irmbak` (AES-256-GCM + SHA-256) مع حفظ واستعادة المصروفات والحسابات الجديدة.
- **الاختبارات التراجعية (1–48):** جميع اختبارات FIFO وOCC وOrder 05 Reconciliation وCommand 23 وCommand 24 نجحت بالكامل دون أي تراجع (`48/48 PASS`).

### ب. فحص TypeScript والبناء الإنتاجي
- `npm run lint` (`tsc --noEmit`): **PASS (0 أخطاء)**.
- `npm run build` (`vite build` عبر `compile_applet`): **PASS** (اكتمل البناء الإنتاجي دون أخطاء).
- فحص المطابقة مع سياسة Offline-First وغياب نوافذ المتصفح المنبثقة (`window.alert`/`confirm`/`prompt`): **0 مخالفات**.

### ج. الاختبار الفعلي في متصفح Chromium حقيقي (`playwright-cli` على `http://localhost:3000`)
- **سطح المكتب (1440×900):**
  - إنشاء صندوق نقدي جديد (`CSH-E2E-MAD` بـ `5,000.00 MAD`) -> ارتفعت سيولة `MAD` إلى `95,000.00 MAD` وبقيت `SAR` معزولة تماماً (`61,300.00 SAR`).
  - التحقق من حظر السحب على المكشوف في نافذة تسجيل المصروف (`999,999 SAR` عطّل زر المتابعة فوراً)، ثم تسجيل مصروف إيجار (`500.00 SAR` من `ACC-CASH-SAR`) بعد معاينة الأثر على الرصيد (`12,000 -> 11,500 SAR`).
  - عكس المصروف عبر النافذة الداخلية الموحدة -> تحول إلى حالة `معكوس` دون حذفه وعاد رصيد الصندوق إلى `12,000.00 SAR`.
  - تنفيذ تحويل مزدوج (`1,000.00 SAR` من `ACC-BANK-SAR` إلى `ACC-CASH-SAR`) -> أصبحت الصناديق `13,000.00 SAR` والبنوك `48,300.00 SAR` بإجمالي ثابت `61,300.00 SAR`.
  - مراجعة كشف حساب `ACC-CASH-SAR` -> أظهر `مطابق` بفارق `0.00` وتضمن الحركة الأصلية `EXPENSE_OUT` وحركة العكس `EXPENSE_REVERSAL_IN` وحركة التحويل `TRANSFER_IN`.
  - **ثبات البيانات بعد إعادة التحميل (`page.reload()`):** بقيت الحسابات والأرصدة والمصروفات محفوظة في IndexedDB بالكامل بعد إعادة الفتح.
  - **أخطاء الكونسول ونوافذ المتصفح:** `0` أخطاء تطبيق، `0` نوافذ متصفح منبثقة (`dialogs: []`).
- **الجوال (390×844):**
  - استجابة كاملة للبطاقات والتبويبات دون تمرير أفقي غير مرغوب (`mobileOverflow: false`).

---

## 8. نتائج المطابقة المالية

- **تقرير المطابقة المالية الشامل (`buildFinancialReconciliationReportPure`):** `8/8 PASS` (`isBalanced: true`).
- **مطابقة أرصدة الصناديق والبنوك مع دفتر الحركات (`calculateFinancialAccountLedgerBalancePure` و`buildFinancialAccountStatementPure`):** فارق `0.00` على جميع الحسابات (`SAR` و`MAD`).

---

## 9. ما تم التحقق منه فعلياً مقابل ما لم يُختبر

- **تم التحقق منه فعلياً:**
  - المنطق التجاري والمحاسبي والذرية والـ Rollback وIdempotency وOCC وRBAC والتشفير `.irmbak` عبر Node (`tsx --test` — 51/51).
  - التحقق الثابت من الأنواع (`tsc --noEmit`) والبناء الإنتاجي (`vite build`).
  - التشغيل التفاعلي الكامل والثبات بعد إعادة التحميل على IndexedDB في Chromium حقيقي (Desktop `1440×900` وMobile `390×844`).
- **لم يُختبر في هذه البيئة:**
  - التشغيل الفعلي على جهاز Android حقيقي باستخدام إضافة `@capacitor-community/sqlite` الأصلية (`WAL` و`VACUUM INTO`) أو الرفع الفعلي إلى حساب Google Drive حي (غير متاحين داخل بيئة حاوية الويب الحالية).

---

## 10. القيود المتبقية (خارج نطاق P0-C)

1. **تحويل العملات الأجنبية (FX) بين حساب بعملة `SAR` وحساب بعملة `MAD`:** مرفوض صراحةً حالياً لحماية الدقة المحاسبية، ومؤجل لتنفيذه ضمن حزمة العملات والتحويلات متعددة العملات (الفجوة `E5`).
2. **المصروفات غير المدفوعة / الذمم الدائنة للمصروفات:** لم تُنفّذ عن قصد لتجنب إنشاء التزامات وهمية غير مغطاة بدفتر ذمم مصروفات مستقل؛ كل مصروف مسجّل في هذه المرحلة هو مصروف مدفوع ومخصوم فعلياً من صندوق أو بنك نشط.

---

## 11. الإفصاح المعماري (Offline-First)

- **هل أُضيف أي اتصال بأي خادم خارجي أو قاعدة بيانات سحابية أو API بنكي/دفع أو خدمة ذكاء اصطناعي في هذا الكود؟**
  **لا.** جميع العمليات والبيانات وكشوف الحسابات والتقارير والتصدير والطباعة محلية 100% (`Offline-First`) بدون أي اتصال شبكي أو خادم خارجي.
