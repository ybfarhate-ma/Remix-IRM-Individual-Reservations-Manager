# COMMAND 23 — تقرير تنفيذ حزمة المعالجة P0-A
## معالجة السلامة الحرجة للبيانات، والأمن، والدقة المالية في IRM Pro

- **المرجع الأساسي:** `COMMAND_22_FUNCTIONAL_GAP_ANALYSIS.md`
- **نطاق التنفيذ:** البنود الحرجة من `A` إلى `G` ضمن حزمة **P0-A** (`G1`, `H2`, `A5`, `E7`, `G2`, `E1`, `I3` المحدود).
- **الحالة النهائية لنطاق P0-A في بيئة الويب واختبارات المحرك:** **مكتمل ومُتحقّق منه (VERIFIED)** مع توضيح صريح لما لم يُختبر على جهاز Android فعلي.

---

## 1. الملخص التنفيذي لحزمة P0-A

تم تنفيذ جميع إصلاحات حزمة **P0-A** فعلياً داخل الكود الإنتاجي للنظام دون إجراء أي تغييرات معمارية غير مصرّح بها ودون المساس بالوظائف السليمة سابقاً، مع الالتزام الكامل بمعمارية **Offline-First** وبضوابط `SOUL.md` (بما في ذلك إلغاء أي نوافذ متصفح منبثقة والاعتماد الكلي على مكونات التطبيق الموحدة):

1. إزالة التواريخ التشغيلية الثابتة (`2026-11-07` و`2026-11`) والأرباح التاريخية المصطنعة (`HISTORICAL_CLOSED_MONTHS_BASELINE`) واستبدالها بتاريخ الجهاز المحلي الموحد.
2. إغلاق ثغرة تصعيد الصلاحيات عند تبديل المستخدم (`switchActiveUser`) عبر فرض التحقق الفعلي من الرقم السري (`PIN`) بتشفير `PBKDF2-HMAC-SHA256` داخل المستودع، وتوثيق محاولات الدخول في سجل التدقيق (`AUTH`) دون تسريب أي بيانات سرية، عبر نافذة تطبيق داخلية (`UnifiedModal`).
3. تصحيح احتساب ضريبة العقود في التسعير الليلي بالهللات/السنتات الصحيحة (`integer cents`) بحيث يُحترم كل من `taxIncluded` و`taxPercent` الفعلي للعقد دون ازدواج ضريبي أو فرض نسبة `15%` ثابتة.
4. فصل عملتي `SAR` و`MAD` فصلاً صارماً في شاشة الربحية ونافذة تعديل التكلفة وتقارير الفنادق والموردين والعملاء والوكالات، مع إزالة كل مواضع طباعة `SAR` الثابتة على سجلات `MAD`.
5. استبعاد الحجوزات ذات الحالة `CANCELLED` و`REJECTED` و`EXPIRED` من إجماليات المبيعات والأرباح النشطة في لوحة القيادة والربحية والتقارير، مع إضافة فلاتر `CANCELLED` و`COMPLETED` و`REQUEST` وعرض تقرير مستقل للحجوزات الملغاة يُبقي مؤشرات المبيعات والأرباح الفعلية عند `0.00`.
6. توحيد طرق الدفع الصحيحة (`BANK_TRANSFER`, `CASH`, `DEPOSIT`, `CHEQUE`, `CARD`) وإزالة القيم غير الصالحة (`ONLINE_CARD`, `CHECK`) مع التحقق الصارم داخل المحرك والمستودع، وإلغاء معامل الصرف الثابت `0.3774` واستبداله بالاستعلام عن سعر الصرف الموثّق عبر `resolveDocumentedExchangeRatePure`.
7. تصحيح مصداقية ملف البيان (`manifest`) في النسخ الاحتياطي بحيث يُبلّغ بصدق عن `vacuumIntoVerified: false` وحالة `walModeVerified` الفعلية حسب المنصة، مع الحفاظ الكامل على توافق إنشاء وقراءة واستعادة أرشيفات `.irmbak`.

---

## 2. جدول الإصلاحات المنفذة (مربوطاً بفجوات COMMAND 22)

| البند | معرف الفجوة (COMMAND 22) | السبب الجذري | الإصلاح المنفذ فعلياً | الملفات المعدلة | الحالة |
|---|---|---|---|---|---|
| **A** | `G1` | تثبيت التواريخ المرجعية (`2026-11-07` / `2026-11`) في التشغيل والافتراضيات وحقن أرباح مصطنعة (`HISTORICAL_CLOSED_MONTHS_BASELINE`) في اتجاهات الـ 6 أشهر. | إضافة دوال التاريخ المحلي الموحد (`getCurrentLocalIsoDate`, `getCurrentLocalMonthKey`, `addDaysToIsoDate`)، وإزالة `HISTORICAL_CLOSED_MONTHS_BASELINE` كلياً، واستبدال جميع التواريخ التشغيلية الثابتة في الواجهات والخدمات والمستودع بالتاريخ المحلي الفعلي مع الإبقاء على `referenceTodayIso` كمعامل اختياري للاختبارات الحتمية. | `src/utils/formatDate.ts`، `src/services/checkInMonitorService.ts`، `src/services/irmEngine.ts`، `src/repositories/irmRepository.ts`، `src/App.tsx`، `src/components/OperationsReportsAndSettingsView.tsx`، `src/components/ContractsAndInventoryView.tsx` | **VERIFIED** |
| **B** | `H2` | تبديل المستخدم النشط في `switchActiveUser` مباشرة عبر معرف المستخدم دون طلب أو التحقق من `PIN`، مما يسمح بتصعيد الصلاحيات إلى `SUPER_ADMIN` بنقرة واحدة. | تعديل `irmRepository.switchActiveUser(targetUserId, pin)` لإلزامية التحقق عبر `verifyPinHash` (`PBKDF2-HMAC-SHA256`)، الإبقاء على المستخدم النشط دون تغيير عند الفشل، تسجيل محاولات النجاح والفشل في سجل التدقيق (`AUTH`) دون تخزين `PIN` أو `pinHash` أو `pinSalt`، وإضافة نافذة `UnifiedModal` داخلية (`switch-user-pin-modal`) تمسح الحقل فور الإرسال أو الإغلاق. | `src/repositories/irmRepository.ts`، `src/components/OperationsReportsAndSettingsView.tsx` | **VERIFIED** |
| **C** | `A5` | تطبيق ضريبة ثابتة أو مضاعفة في تسعير العقود بغض النظر عن علم `taxIncluded` أو قيمة `taxPercent` المخصصة للعقد. | إنشاء دالة حتمية بالوحدات الصغرى (`applyContractTaxToNightlyRate`) وربطها داخل `getContractNightBuyRate` و`calculateContractStayNightlyRates` بحيث لا تُضاف ضريبة عندما يكون `taxIncluded: true` وتُحسب النسبة الفعلية `taxPercent` بدقة عند `taxIncluded: false`. | `src/services/irmEngine.ts` | **VERIFIED** |
| **D** | `E7`, `G2` | خلط مبالغ `SAR` و`MAD` في ملخصات الربحية والتقارير، وتثبيت رمز `SAR` برمجياً داخل نافذة تعديل تكلفة الحجز حتى لحجوزات `MAD`. | إضافة `summarizeProfitabilityByCurrencyPure` وفصل ملخصات `profitability-summary-SAR` و`profitability-summary-MAD` مع فلتر عملة (`ALL | SAR | MAD`)، استبدال جميع مواضع `'SAR'` الثابتة في `#amend-cost-form` بـ `amendTargetRes.currency`، وفصل صفوف تقارير `HOTELS_SUPPLIERS` و`CUSTOMERS_AGENCIES` حسب العملة الفعلية للحجز. | `src/services/irmEngine.ts`، `src/components/FinanceStatementsAndCashView.tsx`، `src/components/OperationsReportsAndSettingsView.tsx` | **VERIFIED** |
| **E** | `G2` | احتساب الحجوزات الملغاة أو المرفوضة أو المنتهية ضمن مؤشرات المبيعات والأرباح، وغياب خيار تصفية الحجوزات الملغاة في التقارير. | تقديم التحقق من حالات `CANCELLED`/`REJECTED`/`EXPIRED` قبل `isSupplyCostFinalized` في `calculateReservationProfitabilityPure`، واستبعادها من مؤشرات لوحة القيادة (`inHouseCount`, `netProfitSAR`, `netProfitMAD`) ومن التقارير عبر `filterReservationsForFinancialReportPure`، وإضافة `CANCELLED`/`COMPLETED`/`REQUEST` إلى `report-status-filter` مع شريط `cancelled-report-banner` يُبقي المبيعات والأرباح الفعلية عند `0.00`. | `src/services/irmEngine.ts`، `src/App.tsx`، `src/components/OperationsReportsAndSettingsView.tsx` | **VERIFIED** |
| **F** | `E1` | استخدام قيم طرق دفع غير معرّفة (`ONLINE_CARD`, `CHECK`) في القوائم المنسدلة دون تحقق في المحرك، والاعتماد على معامل صرف ثابت `0.3774` عند غياب السعر الموثق. | توحيد القيم في جميع القوائم المنسدلة (`BANK_TRANSFER`, `CASH`, `DEPOSIT`, `CHEQUE`, `CARD`) وتفعيل `VALID_PAYMENT_METHODS` و`isValidPaymentMethod` في المحرك والمستودع، واستبدال كل افتراضات `0.3774` بدالة `resolveDocumentedExchangeRatePure` التي ترفض التحويل عبر العملات برسالة واضحة إذا لم يتوفر سعر صرف موثّق. | `src/services/irmEngine.ts`، `src/repositories/irmRepository.ts`، `src/components/FinanceStatementsAndCashView.tsx`، `src/components/ReservationsAndSupplierRequestsView.tsx` | **VERIFIED** |
| **G** | `I3` (محدود) | إعلان `vacuumIntoVerified: true` و`walModeVerified: true` بشكل غير مطابق للواقع في بيان أرشيف `.irmbak` الذي يعبّئ حالياً لقطة JSON مضغوطة ومشفّرة. | تصحيح الحقول في `backupFormatEngine.ts` و`irmEngine.ts` و`irmRepository.ts` و`BackupSettingsSection.tsx` لتسجيل `vacuumIntoVerified: false` وحالة `walModeVerified` بدقة وفق المنصة، مع الحفاظ الكامل على دورة إنشاء وفك واستعادة `.irmbak`. | `src/services/backupFormatEngine.ts`، `src/services/irmEngine.ts`، `src/repositories/irmRepository.ts`، `src/components/BackupSettingsSection.tsx` | **VERIFIED** *(صدق البيان فقط؛ أما تنفيذ `VACUUM INTO` الثنائي الخام فخارج نطاق P0-A)* |

---

## 3. تفاصيل الحماية الأمنية لتبديل المستخدم (`H2`)

- **إغلاق مسار التجاوز من الطبقة الجذرية (`irmRepository.switchActiveUser`):**
  - لم يعد ممكناً استدعاء تبديل المستخدم بمعرف المستخدم وحده؛ أصبحت الدالة تتطلب تمرير `pin: string` وتتحقق من صحته تشفيرياً ضد `targetUser.pinHash` و`targetUser.pinSalt` عبر دالة `verifyPinHash` المبنية على `PBKDF2-HMAC-SHA256`.
  - في حال إدخال رقم سري خاطئ أو فارغ أو استهداف مستخدم غير نشط/غير موجود، يُرفض الطلب مع إبقاء `activeUserId` على المستخدم الحالي دون أي تغيير.
  - يتم تتبع المحاولات الفاشلة وتسجيل كل محاولة تبديل (ناجحة أو فاشلة) في سجل التدقيق ضمن فئة `AUTH` مع ذكر المستخدم الفاعل والمستخدم المستهدف والنتيجة فقط، مع ضمان عدم تخزين أو تمرير نص `PIN` أو `pinHash` أو `pinSalt` في أي سجل تدقيق أو حالة واجهة.
- **تجربة المستخدم داخل التطبيق (التزام كامل بقاعدة حظر النوافذ المنبثقة للمتصفح):**
  - تم استبدال النقر المباشر في شاشة إدارة المستخدمين (`AUDIT_USERS` داخل `OperationsReportsAndSettingsView.tsx`) بنافذة داخلية موحدة `UnifiedModal` (`data-testid="switch-user-pin-modal"`) تحتوي على حقل إدخال محمي (`type="password"`) ورسالة خطأ واضحة داخل النافذة (`switch-user-pin-error`)، مع تفريغ قيمة الحقل فور الإرسال أو الإغلاق.

---

## 4. تفاصيل الإصلاحات المالية والضريبية وتعدد العملات

1. **دقة ضريبة العقود (`A5`):**
   - تنفيذ `applyContractTaxToNightlyRate(baseRate, taxIncluded, taxPercent)` باستخدام الحساب بالوحدات الصغرى (`Math.round(rate * 100)`) لتفادي أخطاء الفاصلة العائمة.
   - عند `taxIncluded === true`: يُعاد السعر الأساسي كما هو دون إعادة فرض الضريبة.
   - عند `taxIncluded === false`: تُضاف النسبة الفعلية المحددة في العقد (`taxPercent`، سواء كانت `0%` أو `10%` أو `15%` أو أي نسبة أخرى) بدلاً من افتراض `15%`.
2. **فصل العملات الصارم (`SAR` مقابل `MAD`) (`E7`, `G2`):**
   - في تبويب الربحية (`FinanceStatementsAndCashView.tsx`): تم اعتماد `summarizeProfitabilityByCurrencyPure` لفصل الإجماليات داخل بطاقتين مستقلتين (`profitability-summary-SAR` و`profitability-summary-MAD`)، مع إضافة فلتر عملة (`ALL | SAR | MAD`) وعرض رمز عملة كل صف بوضوح.
   - في نافذة تعديل تكلفة الحجز (`#amend-cost-form`): تم استبدال جميع المواضع الأربع التي كانت تعرض `'SAR'` بشكل ثابت بعملة الحجز الفعلية `amendTargetRes.currency`.
   - في تقارير `HOTELS_SUPPLIERS` و`CUSTOMERS_AGENCIES` (`OperationsReportsAndSettingsView.tsx`): يتم تجميع الصفوف بمفتاح مركب يتضمن العملة الفعلية للحجز بحيث لا تُجمع مبالغ `SAR` مع `MAD` في صف واحد مطلقاً.
3. **استبعاد الحجوزات الملغاة والمرفوضة والمنتهية (`G2`):**
   - في `calculateReservationProfitabilityPure`: أُعطيت أولوية فحص حالات `CANCELLED` و`REJECTED` و`EXPIRED` قبل التحقق من `isSupplyCostFinalized` بحيث تُستبعد حتى الحجوزات الملغاة من نوع `ON_REQUEST`.
   - في `App.tsx`: استُبعدت الحالات غير الفعالة من مؤشرات النزلاء الحاليين وصافي الربح (`inHouseCount`, `netProfitSAR`, `netProfitMAD`).
   - في `OperationsReportsAndSettingsView.tsx`: أُضيفت `CANCELLED` و`COMPLETED` و`REQUEST` إلى فلتر حالة التقارير (`report-status-filter`)، وعند اختيار `CANCELLED` يظهر شريط توضيحي مستقل (`cancelled-report-banner`) بينما تبقى مؤشرات المبيعات والأرباح الفعلية عند `0.00`.
4. **صحة طرق الدفع وأسعار الصرف الموثّقة (`E1`):**
   - تصحيح جميع قوائم طرق الدفع في الواجهات (`multi-payment-method-select`, `single-payment-method-select`, وقائمة الدفع المضمنة في الحجوزات) لتتطابق تماماً مع النوع `PaymentMethod` (`BANK_TRANSFER`, `CASH`, `DEPOSIT`, `CHEQUE`, `CARD`)، مع رفض أي طريقة دفع غير صالحة في `irmEngine.ts` و`irmRepository.ts`.
   - استبدال جميع قيم `0.3774` الثابتة في المدفوعات وتوزيع الدفعات وتعديل التكلفة وعروض الموردين بدالة `resolveDocumentedExchangeRatePure` التي تبحث عن أحدث سعر صرف موثّق في سجل `exchangeRates` وتعرضه مع تاريخه، وترفض التنفيذ برسالة واضحة إذا طُلب تحويل بين عملتين دون سعر صرف موثّق.

---

## 5. نتائج الاختبارات الفعلية المنفذة (الأدلة الرقمية)

تم تشغيل جميع بوابات التحقق التالية بعد آخر تعديل برمجي:

### أ. اختبارات الوحدة والتكامل والاختبارات التراجعية (`node:test`)
- **الأمر المنفذ:** `npx --yes tsx --test src/services/irmEngine.test.ts`
- **النتيجة الفعلية:** **44 اختبار ناجح (44 PASS) | 0 فشل (0 FAIL) | 0 متجاوز (0 SKIPPED)** (زمن التنفيذ: ~2.08 ثانية).
- **ما غطته الاختبارات:**
  - جميع معايير قبول `COMMAND 23 P0-A` (التاريخ المحلي وغياب الأرباح المصطنعة، رفض تبديل المستخدم بـ `PIN` خاطئ ونجاحه بـ `PIN` صحيح وسجل `AUTH` دون تسريب أسرار، ضريبة العقود لـ `taxIncluded: true/false` وبنسب مخصصة مثل `10%`، فصل `SAR`/`MAD` واستبعاد الملغاة من الربحية والتقارير، رفض طرق الدفع غير الصالحة وقبول `CARD`/`CHEQUE`/`DEPOSIT`، استعلام سعر الصرف الموثّق ورفض التحويل دون سعر موثّق، وصدق بيان `.irmbak`).
  - الاختبارات التراجعية الكاملة للنظام (Idempotency، قفل التزامن التفاؤلي `OCC`، توزيع `FIFO`، فحوصات المطابقة المحاسبية الثمانية `Financial Reconciliation`، تعارض المخزون، واستعادة النسخة الاحتياطية).

### ب. بناء الإنتاج وفحص الأنواع الصارم
- **بناء التطبيق (`compile_applet` / `npm run build`):** **ناجح (PASS)** دون أخطاء.
- **فحص TypeScript الصارم (`lint_applet` / `tsc --noEmit`):** **ناجح (PASS) — 0 أخطاء**.

### ج. اختبار المتصفح الحقيقي E2E (`playwright-cli` على `http://localhost:3000` بدقة `1440x900`)
- **أخطاء وحدة التحكم والصفحة (`consoleErrorsCount`):** **0 أخطاء**.
- **النتائج المُتحقّق منها فعلياً داخل الواجهة الحية:**
  - رفض تبديل المستخدم بـ `PIN` خاطئ داخل `switch-user-pin-modal` وظهور الرسالة: `"فشل المصادقة: الرقم السري (PIN) الخاص بالمستخدم المستهدف غير صحيح — لم يتم تغيير المستخدم النشط."`.
  - نجاح التبديل إلى `USR-02` ثم العودة إلى `USR-01` بعد إدخال الـ `PIN` الصحيح (`switchedToUsr02: true`, `switchedBackToAdmin: true`).
  - فصل ملخصات الربحية بوضوح بين `SAR` (`SAR 15,300.00`) و`MAD` (`MAD 22,000.00`) مع فحص اللقطة البصرية `.playwright-cli/p0a_profitability_currency.png` و`.playwright-cli/p0a_pin_switch_modal.png`.
  - التحقق من نافذة تعديل تكلفة حجز `MAD`: تعرض `MAD` فقط ولا تحتوي على `SAR` (`amendMadModalHasMAD: true`, `amendMadModalHasSAR: false`).
  - التحقق من خيارات طرق الدفع الفعلية في DOM: `["BANK_TRANSFER", "CASH", "DEPOSIT", "CHEQUE", "CARD"]`.
  - التحقق من خيارات فلتر حالة التقارير: `["ALL", "CONFIRMED", "TENTATIVE", "REQUEST", "COMPLETED", "CANCELLED"]` وظهور `cancelled-report-banner` عند اختيار `CANCELLED` (`cancelledBannerVisible: true`).

---

## 6. ما تم التحقق منه مقابل ما لم يُتحقق منه (التزاماً بـ SOUL.md)

| النطاق | الحالة | التفاصيل الدقيقة |
|---|---|---|
| منطق الأعمال والمحاسبة والأمن في المحرك والمستودع (Node.js / `tsx`) | **تم التحقق منه فعلياً** | 44/44 اختبار ناجح دون تجاوز أو تعديل شكلي للمعايير. |
| فحص الأنواع (`tsc --noEmit`) وبناء الحزمة (`npm run build`) | **تم التحقق منه فعلياً** | 0 أخطاء في الفحص والبناء. |
| واجهة المستخدم وسيناريوهات P0-A في متصفح حقيقي (`Chromium` على `localhost:3000` عبر `IndexedDB`) | **تم التحقق منه فعلياً** | 0 أخطاء Console، مع تحقق DOM وفحص بصري للقطات الشاشة. |
| التنفيذ الفعلي على جهاز Android بقاعدة `@capacitor-community/sqlite` الأصلية و`WAL` و`Android Keystore` | **لم يُتحقق منه في هذه البيئة** | بيئة التشغيل الحالية هي Linux/Node/Chromium؛ لم يُختبر البناء أو التشغيل على جهاز/محاكي Android فعلي. |
| الرفع والاستعادة الفعليان عبر OAuth مع حساب Google Drive حي | **لم يُتحقق منه في هذه البيئة** | لم يتم تنفيذ اختبار اتصال حي بحساب Google Drive خارجي؛ يظل بحاجة لاختبار ميداني عند تفعيل اعتمادات المستخدم. |
| تحويل محرك النسخ الاحتياطي إلى ملف SQLite خام عبر `VACUUM INTO 'backup.db'` | **خارج نطاق P0-A (مؤجل لحزمته المخصصة)** | تم في P0-A تصحيح صدق البيان (`vacuumIntoVerified: false`) فقط كما هو محدد في النطاق المحدود لبند `G` (`I3`). |

---

## 7. الإجابة الصريحة على سؤال العزل السحابي (Offline-First)

**السؤال:** هل أضافت هذه التعديلات أي اتصال بخادم خارجي أو خدمة سحابية للعمليات الأساسية؟

**الإجابة:** **لا.** لم تُضف أي اتصالات بخوادم خارجية أو قواعد بيانات سحابية أو واجهات برمجة تطبيقات خارجية أو مكتبات سحابية أو خدمات ذكاء اصطناعي؛ جميع عمليات المصادقة المحلية، واحتساب الضرائب، وفصل العملات، وتقييم أسعار الصرف الموثقة، والتقارير، والنسخ الاحتياطي المحلي تعمل محلياً 100% بنمط **Offline-First**.
