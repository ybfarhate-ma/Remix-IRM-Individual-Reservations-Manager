# COMMAND 30 — P1-E: Cancellation, No-Show & Penalty Management Report
## IRM Pro — Individual Reservations & Hotel Brokerage Manager

- **التاريخ**: 26/11/2026
- **الحالة النهائية**: `VERIFIED` (74/74 اختبار آلي ناجح، 0 أخطاء بناء أو تدقيق، وتحقق بصري وتفاعلي حي في متصفح Chromium على سطح المكتب والجوال)
- **إجابة السؤال المعماري الإلزامي (SOUL.md & AGENTS.md)**:
  > **هل هذا الكود يتصل بأي خادم؟**
  > **لا (100% Offline-First).** جميع عمليات احتساب سياسات الإلغاء وعدم الحضور (No-Show)، والغرامات المالية، وقيود التسوية المحاسبية، واسترداد الأموال، وإطلاق المخزون الليلي، والنسخ الاحتياطي (`.irmbak`) تعمل محلياً بالكامل داخل المتصفح / الجهاز دون أي اتصال سحابي أو API خارجي.

---

## 1. ملخص الإنجاز المعماري والوظيفي

تم تنفيذ منظومة متكاملة لإدارة **الإلغاء (Cancellation)** و**عدم الحضور (No-Show)** و**الغرامات المالية (Financial Penalties)** تفصل بصرامة بين **حقوق والتزامات العميل (Customer Liability)** و**التزامات المورد (Supplier Liability)**، مع الحفاظ التام على سلامة الدفاتر المحاسبية الحالية دون إنشاء أي دفتر غرامات موازٍ:

1. **سياسات الإلغاء وعدم الحضور المهيكلة (`StructuredCancellationPolicy`)** — `VERIFIED`:
   - دعم نافذة الإلغاء المجاني (`freeCancellationDaysBeforeCheckIn` + `cutoffHourLocal`) مع حساب دقيق للموعد النهائي للإلغاء المجاني (`computePolicyCutoffDeadlineIsoPure`).
   - دعم 4 أنماط لاحتساب غرامة الإلغاء المتأخر وغرامة عدم الحضور لكل من العميل والمورد بشكل مستقل (`CancellationPolicyRuleTerm`):
     - `FREE` (مجاني بالكامل 0%).
     - `FIRST_NIGHT` (غرامة الليلة الأولى الفعلية شاملة الوجبات والضرائب أو التكلفة الليلية للمورد).
     - `PERCENTAGE_OF_STAY` (نسبة مئوية محددة بالـ Basis Points `percentageBps` من إجمالي الإقامة).
     - `FIXED_AMOUNT` (مبلغ مقطوع ثابت بالسنتات `fixedAmountCents`).
   - دعم السياسات غير القابلة للاسترداد (`isNonRefundable = true`).
   - دعم التخصيص الموسمي أو حسب نوع الغرفة (`applyScopedCancellationPolicyOverridesPure`) داخل فترات العقود (`ContractRateSeason.scopedCancellationPolicy`).
   - تجميد لقطة السياسة المطبقة داخل الحجز وقت الإنشاء أو التعديل (`ReservationCancellationPolicySnapshot` في `historicalSnapshot.cancellationPolicySnapshot`) لضمان عدم تأثر الحجوزات القائمة بتعديلات العقود اللاحقة.

2. **الفصل المحاسبي الصارم بين غرامة العميل والتزام المورد وعدم المساس بسندات القبض/الصرف التاريخية** — `VERIFIED`:
   - عند إلغاء الحجز أو تسجيل عدم الحضور (`executeReservationCancellationOrNoShowTransactional`):
     - يتم إصدار قيد `CREDIT_NOTE` في دفتر العميل (`customerTransactions`) بالفرق بين إجمالي البيع الأصلي وغرامة العميل النهائية (`originalSellTotalCents - customerPenaltyCents`)، بحيث يصبح صافي التزام العميل على الحجز مساوياً لغرامة العميل فقط.
     - يتم إصدار قيد تخفيض التزام المورد (`CREDIT_NOTE` في `supplierTransactions`) بالفرق بين تكلفة التوريد الأصلية والتزام المورد النهائي (`originalCostTotalCents - supplierPenaltyCents`).
     - **حماية السجلات التاريخية**: لا يتم حذف أو تصفير أي سند قبض (`RECEIPT`) أو سند صرف (`PAYMENT`) أو حركة صندوق/بنك (`cashMovements`) مسجلة سابقاً.
     - إذا كان المدفوع من العميل أكبر من الغرامة المحتجزة (`refundableToCustomerCents > 0`)، يمكن تنفيذ استرداد مالي فوري ضمن نفس المعاملة الذرية (`executeImmediateCustomerRefund = true`) عبر سند صرف/استرداد (`PAYMENT` + `REFUND_OUT`) مرتبط بصندوق أو حساب بنكي بنفس العملة مع التحقق من كفاية الرصيد، أو إبقاء الرصيد الدائن في حساب العميل لتسويته لاحقاً.

3. **تكامل المخزون الليلي والحصص التعاقدية (`calculateNightlyInventoryCell`)** — `VERIFIED`:
   - **`CANCELLED`**: يحرر كامل الغرف المحجوزة لجميع ليالي الإقامة فوراً ويعيدها إلى الرصيد التعاقدي المتاح.
   - **`NO_SHOW`**: يدعم وضعين تشغيليين موثقين (`noShowInventoryReleaseMode`):
     - `HOLD_FIRST_NIGHT_RELEASE_REMAINING` (الافتراضي في الحجوزات متعددة الليالي): يحجز الليلة الأولى المستهلكة فعلياً (`checkInDate`) ويحرر باقي الليالي التالية فوراً.
     - `RELEASE_ALL_NIGHTS`: يحرر جميع ليالي الإقامة بالكامل.

4. **حوكمة الإعفاء وتخفيض الغرامات (`PenaltyOverrideApproval`) وربط الصلاحيات (RBAC)** — `VERIFIED`:
   - صلاحية `RESERVATION_CANCEL` مطلوبة لتنفيذ الإلغاء أو تسجيل عدم الحضور ضمن السياسة المعتمدة.
   - صلاحية `RESERVATION_PENALTY_WAIVE` (محصورة بـ `GENERAL_MANAGER` و`FINANCE_STAFF`) مطلوبة للإعفاء من الغرامة أو تخفيضها عن الحد التعاقدي أو إصدار موافقة استثنائية (`requestPenaltyOverrideApprovalTransactional` / `approvePenaltyOverrideApprovalTransactional` / `waiveOrReduceCancellationPenaltyTransactional`).
   - تسجيل بصمة تدقيق شاملة (`AuditEvent`) تحتوي على Snapshot قبل وبعد العملية وتفاصيل الغرامات والمبالغ المستردة.

5. **التكامل مع الرقابة الائتمانية للعملاء (COMMAND 28) والمطابقة المالية والتقارير** — `VERIFIED`:
   - `calculateCustomerCreditExposureForCurrencyPure`: عند تحول الحجز إلى `CANCELLED` أو `NO_SHOW`، ينخفض التزام الحجز القائم من إجمالي البيع الأصلي إلى غرامة العميل النهائية المحتسبة (`customerPenaltyAmountCents`)، مما يحرر السقف الائتماني للعميل فوراً بالجزء الملغى ويمنع التضخيم الوهمي للمديونية.
   - فصل الحجوزات الملغاة وحالات عدم الحضور عن مبيعات الحجوزات النشطة في `filterReservationsForFinancialReportPure`، مع إضافة تقرير مستقل ومفصل (`buildCancellationAndNoShowReportPure` + قسم `data-testid="cancellation-noshow-report-section"` في مركز التقارير) يفصل العملات (`SAR` / `MAD`) ويعرض: عدد الحالات، حجم الحجوزات الملغاة، غرامات العملاء، التزامات الموردين، المبالغ المحتجزة، المبالغ المستردة، وصافي أثر الإلغاء على الوسيط (`Net Broker Cancellation Impact`).
   - مطابقة مالية شاملة (`buildFinancialReconciliationReportPure` — `CHECK-01` إلى `CHECK-08`) بدون أي انحراف (`isHealthy = true`).

---

## 2. قائمة الملفات المعدلة والمضافة

| الملف | نوع التعديل | الوصف التفصيلي | الحالة |
| :--- | :--- | :--- | :--- |
| `/src/types/irm.ts` | تعديل وتوسعة | إضافة أنواع `StructuredCancellationPolicy`، `CancellationPolicyRuleTerm`، `ReservationCancellationPolicySnapshot`، `ReservationCancellationOutcome`، `CancellationOrNoShowPreview`، `PenaltyOverrideApproval`، و`CancellationAndNoShowReportSummary`، وتوسعة `SimulatedFailureMode` بـ `LEDGER_WRITE_FAILURE`. | `VERIFIED` |
| `/src/services/irmEngine.ts` | تعديل وتوسعة | بناء دوال احتساب السياسات والمواعيد النهائية، معاينة الإلغاء/No-Show، التنفيذ الذري للإلغاء وعدم الحضور مع القيود المحاسبية والاسترداد الفوري، الإعفاء اللاحق من الغرامة، تحديث المخزون الليلي، تحديث الانكشاف الائتماني، وبناء تقرير الإلغاء وعدم الحضور. | `VERIFIED` |
| `/src/repositories/irmRepository.ts` | تعديل وتوسعة | إضافة واجهات المستودع المحمية بـ RBAC (`previewReservationCancellationOrNoShow`، `requestPenaltyOverrideApproval`، `approvePenaltyOverrideApproval`، `executeReservationCancellationOrNoShow`، `waiveOrReduceCancellationPenalty`، `getCancellationAndNoShowReport`). | `VERIFIED` |
| `/src/repositories/seedData.ts` | تعديل وتوسعة | تزويد العقود (`CON-2026-01` و`CON-2026-02`) وعروض الموردين (`SREQ-2026-01`) بسياسات إلغاء وعدم حضور مهيكلة، وتمرير `supplierRequests` إلى `captureReservationHistoricalSnapshot`. | `VERIFIED` |
| `/src/services/backupFormatEngine.ts` | تعديل وتوسعة | دعم حفظ واستعادة `penaltyOverrideApprovals` ولقطات ونتائج تسويات الإلغاء وعدم الحضور داخل ملفات النسخ الاحتياطي المشفرة `.irmbak` مع التحقق من `SHA-256`. | `VERIFIED` |
| `/src/components/CancellationAndNoShowModal.tsx` | ملف جديد | نافذة موحدة (`UnifiedModal`) بـ 3 أوضاع (`CANCELLATION`، `NO_SHOW`، `WAIVE_PENALTY`) مع معاينة حية للغرامة والالتزام والاسترداد وخيار طلب/تطبيق موافقة الإعفاء وتنفيذ الاسترداد النقدي/البنكي الفوري. | `VERIFIED` |
| `/src/components/ContractsAndInventoryView.tsx` | تعديل وتوسعة | إضافة محرر سياسة الإلغاء وعدم الحضور المهيكلة داخل نافذة إنشاء/تعديل العقد الفندقي. | `VERIFIED` |
| `/src/components/ReservationsAndSupplierRequestsView.tsx` | تعديل وتوسعة | إضافة أزرار تسوية الإلغاء، تسجيل عدم الحضور، وإعفاء/تخفيض الغرامة، مع بطاقة عرض سياسة الإلغاء المجمدة ونتيجة التسوية المالية في تفاصيل الحجز. | `VERIFIED` |
| `/src/components/OperationsReportsAndSettingsView.tsx` | تعديل وتوسعة | إضافة قسم ملخص الإلغاء وعدم الحضور والغرامات والمبالغ المستردة (`SAR` / `MAD`) المفصول عن مبيعات الحجوزات النشطة في مركز التقارير. | `VERIFIED` |
| `/src/services/irmEngine.test.ts` | تعديل وتوسعة | إضافة 6 مجموعات اختبارات شاملة تغطي جميع السيناريوهات الـ 22 المطلوبة في COMMAND 30 (الاختبارات 69 إلى 74). | `VERIFIED` |

---

## 3. نتائج الاختبارات الآلية (22 سيناريو في COMMAND 30 — إجمالي 74/74 اختبار ناجح)

تم تشغيل حزمة الاختبارات الكاملة عبر الأمر:
`npx --yes tsx --test src/services/irmEngine.test.ts`

- **النتيجة الإجمالية**: `74 tests | 74 pass | 0 fail` (`VERIFIED`)

| رقم السيناريو | الوصف | الاختبار المقابل في `irmEngine.test.ts` | النتيجة |
| :---: | :--- | :--- | :---: |
| 1 | إلغاء مجاني داخل المهلة المسموحة (0 غرامة عميل، 0 التزام مورد) | Test 69 — Scenario 1 | `VERIFIED` |
| 2 | إلغاء متأخر بغرامة ليلة واحدة (احتساب الليلة الأولى للعميل والمورد) | Test 69 — Scenario 2 | `VERIFIED` |
| 3 | إلغاء متأخر بغرامة نسبة مئوية (`PERCENTAGE_OF_STAY`) | Test 69 — Scenario 3 | `VERIFIED` |
| 4 | إلغاء متأخر بغرامة مبلغ ثابت (`FIXED_AMOUNT`) | Test 69 — Scenario 4 | `VERIFIED` |
| 5 | إلغاء حجز غير قابل للاسترداد (`Non-Refundable` = 100%) | Test 69 — Scenario 5 | `VERIFIED` |
| 6 | تسجيل `NO_SHOW` مع احتساب الغرامة المقررة | Test 70 — Scenario 6 | `VERIFIED` |
| 7 | اختلاف غرامة العميل عن غرامة المورد وحساب صافي أثر الوسيط (`Net Broker Impact`) | Test 70 — Scenario 7 | `VERIFIED` |
| 8 | إلغاء حجز غير مدفوع مع بقاء الغرامة مستحقة على العميل في كشف الحساب | Test 70 — Scenario 8 | `VERIFIED` |
| 9 | إلغاء حجز مدفوع بالكامل مع احتجاز الغرامة واسترداد الباقي فوراً من الصندوق/البنك | Test 71 — Scenario 9 | `VERIFIED` |
| 10 | إلغاء حجز مدفوع جزئياً مع غرامة أقل من المدفوع (رصيد مستحق للاسترداد) | Test 71 — Scenario 10 | `VERIFIED` |
| 11 | إلغاء حجز مدفوع جزئياً مع غرامة أكبر من المدفوع (بقاء الفرق مستحقاً على العميل) | Test 71 — Scenario 11 | `VERIFIED` |
| 12 | منع الاسترداد النقدي/البنكي من حساب غير كافٍ الرصيد (`INSUFFICIENT_ACCOUNT_BALANCE`) | Test 71 — Scenario 12 | `VERIFIED` |
| 13 | منع خلط العملات (`SAR` vs `MAD`) في الغرامات أو الاستردادات (`CURRENCY_MISMATCH`) | Test 71 — Scenario 13 | `VERIFIED` |
| 14 | تحرير المخزون التعاقدي عند الإلغاء وحجز الليلة الأولى فقط عند `NO_SHOW` | Test 72 — Scenario 14 | `VERIFIED` |
| 15 | تحديث الانكشاف الائتماني للعميل (COMMAND 28) بعد الإلغاء بتخفيض الالتزام إلى الغرامة فقط | Test 72 — Scenario 15 | `VERIFIED` |
| 16 | منع موظف الحجوزات (`RESERVATIONS_STAFF`) من الإعفاء من الغرامة دون صلاحية `RESERVATION_PENALTY_WAIVE` | Test 73 — Scenario 16 | `VERIFIED` |
| 17 | نجاح الإعفاء/تخفيض الغرامة بموافقة المدير العام أو المالية مع تسجيل `AuditEvent` | Test 73 — Scenario 17 | `VERIFIED` |
| 18 | حماية Idempotency ومنع تكرار قيود الغرامة أو الاسترداد عند إعادة الإرسال بنفس المفتاح | Test 73 — Scenario 18 | `VERIFIED` |
| 19 | حماية OCC (`expectedVersion`) عند محاولة إلغاء أو تعديل غرامة حجز بنسخة قديمة | Test 73 — Scenario 19 | `VERIFIED` |
| 20 | Rollback ذري كامل عند فشل كتابة القيد المحاسبي (`LEDGER_WRITE_FAILURE`) أثناء الإلغاء | Test 73 — Scenario 20 | `VERIFIED` |
| 21 | صحة تقارير الإلغاء وعدم الحضور والمطابقة المالية (`CHECK-01`..`CHECK-08`) | Test 74 — Scenario 21 | `VERIFIED` |
| 22 | حفظ واستعادة سياسات ونتائج الإلغاء وموافقات الإعفاء في النسخ الاحتياطي `.irmbak` | Test 74 — Scenario 22 | `VERIFIED` |

---

## 4. التحقق البصري والتفاعلي الحي في المتصفح (Playwright Chromium E2E)

تم تشغيل التطبيق فعلياً على `http://localhost:3000` والتحقق منه عبر `playwright-cli`:

1. **نافذة تسوية الإلغاء والغرامات (`CancellationAndNoShowModal`) — سطح المكتب (`1440×900`)** — `VERIFIED`:
   - فتح الحجز `IRM-2026-101` (`CONFIRMED` — إجمالي البيع `10,500.00 SAR`، المدفوع `6,500.00 SAR`) والنقر على زر `إلغاء الحجز وتسوية الغرامة`.
   - تحققت النافذة من عرض: السياسة المرجعية المجمدة (`CNT-MKH-2026-01`)، آخر موعد للإلغاء المجاني (`31/10/2026 (16:00)`)، غرامة العميل التعاقدية (`2,550.00 SAR`)، التزام المورد (`1,950.00 SAR`)، صافي أثر الوسيط (`+600.00 SAR`)، المحتجز من دفعات العميل (`2,550.00 SAR`)، والمستحق للاسترداد للعميل (`3,950.00 SAR`).
2. **تنفيذ الإلغاء والاسترداد المالي الفوري وتحديث بطاقة الحجز** — `VERIFIED`:
   - إدخال سبب الإلغاء وتحديد خيار الاسترداد الفوري والنقر على `تأكيد إلغاء الحجز وتسوية الغرامة`.
   - تحول الحجز فوراً إلى حالة `ملغى` + `مسترد جزئياً` مع رصيد متبقٍ على العميل `0.00 SAR`، وظهور بطاقة **سياسة الإلغاء وعدم الحضور والغرامات المطبقة على الحجز (`تمت تسوية الإلغاء`)** مع بقاء سند القبض الأصلي (`RCV-2026-901` بمبلغ `6,500.00 SAR`) محفوظاً في السجل التاريخي.
3. **مركز التقارير (`Reports Center`) — سطح المكتب (`1440×900`) والجوال (`390×844`)** — `VERIFIED`:
   - التحقق من قسم **ملخص الإلغاء وعدم الحضور والغرامات والمبالغ المستردة** المفصول عن مبيعات الحجوزات النشطة وبفصل صارم للعملات (`SAR` / `MAD`):
     - محفظة `SAR`: `ملغى: 1 | No-Show: 0`، حجم الملغى `10,500.00 SAR`، غرامات العملاء `2,550.00 SAR`، غرامات الموردين `1,950.00 SAR`، المسترد للعملاء `3,950.00 SAR`، المحتجز من المدفوع `2,550.00 SAR`، صافي أثر الإلغاء `600.00 SAR`.
     - استبعاد الحجز الملغى `IRM-2026-101` من إجمالي المبيعات الفعلية النشطة (`4,800.00 SAR` للحجز النشط `IRM-2026-102`).
   - التحقق على عرض الجوال (`390×844`) من سلامة تخطيط RTL وعدم وجود أي تداخل أو انزياح أفقي، مع 0 أخطاء Runtime في Console.

---

## 5. تقرير عدم التراجع (Regression Verification Report — RULE 0.2)

تم التحقق من عدم تأثر أي من الوظائف والمعماريات السابقة:

- **COMMAND 23 (P0-A — Data Integrity, RBAC, Financial Accuracy & Reconciliation)**: `VERIFIED` (جميع فحوصات `CHECK-01`..`CHECK-08` تمر بنجاح 100%).
- **COMMAND 24 (P0-B — Safe Reservation Amendment Workflow)**: `VERIFIED` (تعديل الحجوزات يحدث لقطة سياسة الإلغاء المجمدة بأمان ويحافظ على المخزون والدفاتر).
- **COMMAND 25 (P0-C — Cash & Bank Accounts + Expense Operations)**: `VERIFIED` (حركات الاسترداد `REFUND_OUT` تتكامل مباشرة مع أرصدة الصناديق والبنوك دون أي دفتر موازٍ).
- **COMMAND 26 (P1-A — Multi-Room, Multi-Guest & Accurate Reservation Pricing)**: `VERIFIED` (احتساب غرامة الليلة الأولى يعتمد بدقة على تسعير الليلة الأولى الفعلي لكل الغرف والوجبات والضرائب).
- **COMMAND 27 (P1-B — Complete Contract Lifecycle, Seasonal Rates & Inventory Rules)**: `VERIFIED` (تحرير المخزون التعاقدي في `CANCELLED` وحجز الليلة الأولى في `NO_SHOW` يعملان بتوافق كامل مع محرك التوفر التعاقدي).
- **COMMAND 28 (P1-C — Customer Credit Limit & Outstanding Exposure Control)**: `VERIFIED` (تخفيض الانكشاف الائتماني للعميل بعد الإلغاء إلى مبلغ الغرامة المحتجزة غير المسددة فقط).
- **COMMAND 29 (P1-D — Flexible Guest Registration & Lead-Guest-Only Reservations)**: `VERIFIED` (لا يوجد أي تراجع في الحجوزات بنزيل رئيسي فقط أو قوائم التسكين `Rooming List`).
