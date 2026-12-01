# تقرير إنجاز COMMAND 37.2 — P0 Core Tax & Finance Integration

**المشروع:** IRM Pro — مدير الحجوزات الفردية والوساطة الفندقية  
**المرحلة:** COMMAND 37.2 (التكامل المالي والمحاسبي لمنظومة الضرائب والرسوم: P0-04 حتى P0-08)  
**النطاق:** Domain Types / Pure Tax Engine / Transactional Financial Engine / Repository / Backup & Restore / Integration & Regression Tests فقط (دون أي تعديل على واجهات `.tsx` ودون الدخول في `COMMAND 37.3` أو `COMMAND 37.4`).

---

## 1. الإجابة الصريحة على سؤال العزل الشبكي (Offline-First)

> **هل يتصل أي كود تم إنشاؤه أو تعديله في هذه المرحلة بخادم خارجي؟**  
> **لا.** تم الفحص (`STATICALLY CONFIRMED`) على جميع الملفات المنشأة والمعدلة في COMMAND 37.2؛ لا توجد أي استدعاءات `fetch` أو `XMLHttpRequest` أو `WebSocket` أو مفاتيح ذكاء اصطناعي أو قواعد بيانات سحابية أو خوادم خارجية. جميع العمليات الحسابية والمالية والتخزينية والنسخ الاحتياطي `.irmbak` تعمل محلياً بالكامل (`Offline-First`) وبسنتات صحيحة (`toCents`/`fromCents`) مع فصل تام بين عملتي `SAR` و`MAD`. (المرجع الوحيد لعنوان URL في المستودع هو `oauthScope` الخاص بحساب Google Drive المملوك للمستخدم في ميزة النسخ الاحتياطي المسبقة في `irmRepository.ts:3380` ولم يُمس في هذه المرحلة).

---

## 2. مصفوفة التسليمات والأدلة (Evidence Matrix)

| البند | الوصف والتغطية | الحالة / التصنيف | المرجع البرمجي والاختباري |
|---|---|---|---|
| **P0-04** | تفكيك ضريبة العميل (`netTaxableRevenueAmount` / `brokerFeeRevenueAmount` / `passThroughTaxesAndFeesAmount` / `outputTaxAmount` / `taxSummarySnapshot`) + دقة الفوترة لليالٍ متعددة (`explicitSubtotalAmount`) + تصنيف استرداد ضريبة مدخلات المورد (`RECOVERABLE` / `NON_RECOVERABLE` / `PARTIAL` / `UNSPECIFIED`) + منع الازدواج الضريبي على حجوزات العقود شاملة الضريبة + إشعارات الدائن والمدين (`Credit/Debit Notes`) ومزامنة الفواتير عند التعديل | `VERIFIED` | `src/types/irm.ts`, `src/services/taxAndFeeEngine.ts`, `src/services/irmEngine.ts`, `src/services/taxAndFeeIntegration.test.ts` (`C37.2-P0-04`) |
| **P0-05** | توزيع الخصم النسبي على عدة بنود بسنتات صحيحة بطريقة هاملتون (`allocateDiscountProportionallyCentsPure`) مع حماية الرسوم الحكومية العابرة الثابتة (`allowDiscountReduction === false`) + تفكيك مكونات الدفع (`componentBreakdown`) والمبالغ المدفوعة على الفواتير + العكس النظيف للمكونات عند فك التخصيص أو الاسترداد (`reversedComponentBreakdown`) | `VERIFIED` | `src/services/taxAndFeeEngine.ts`, `src/services/irmEngine.ts`, `src/services/taxAndFeeIntegration.test.ts` (`C37.2-P0-05`) |
| **P0-06** | فصل الضرائب في الإلغاء و`No-Show` (`computeCancellationAndNoShowTaxAdjustmentPure`) دون اختراع ضريبة غير مهيأة على الغرامات + دعم `taxableOnPenalty` و`refundableOnCancellation: false` + توثيق `TaxAdjustmentRecord` وتحويل السجلات السابقة إلى `SUPERSEDED` عند إعفاء/تخفيض الغرامة | `VERIFIED` | `src/services/taxAndFeeEngine.ts`, `src/services/irmEngine.ts`, `src/services/taxAndFeeIntegration.test.ts` (`C37.2-P0-06`) |
| **P0-07** | ملخص التصنيف الضريبي المعزول بالعملة (`SAR` / `MAD`) عبر `summarizeTaxClassificationsByCurrencyPure` و`irmRepository.getTaxClassificationSummary()` (مع RBAC) + فحص التطابق `CHECK-09-TAX-FINANCE-INTEGRITY` في `buildFinancialReconciliationReportPure` مع الحفاظ على ثبات `checks.length === 8` ومنع الازدواج بين الحجوزات المفوترة وغير المفوترة | `VERIFIED` | `src/services/taxAndFeeEngine.ts`, `src/services/irmEngine.ts`, `src/repositories/irmRepository.ts`, `src/services/taxAndFeeIntegration.test.ts` (`C37.2-P0-07-08`) |
| **P0-08** | تكامل `ContractRate.taxPercent` الموسمي ليلةً بليلة عبر `resolveContractStayRateTaxSnapshotPure` وحساب المتوسط المرجح مع احترام `contract.taxIncluded` لمنع ازدواج الضريبة | `VERIFIED` | `src/services/taxAndFeeEngine.ts`, `src/services/irmEngine.ts`, `src/services/taxAndFeeIntegration.test.ts` (`C37.2-P0-07-08`) |
| **Backup & Restore** | تضمين `taxAdjustments` ولقطات الضريبة ومكونات الدفع في `.irmbak` والتجزئة القانونية (`canonicalHash`) + التطبيع والتحقق الصارم (`validateTaxLifecycleSnapshotIntegrityPure`) مع التوافق الخلفي لنسخ V1/V2 ورفض أي ملف مضغوط/مشوه ضريبياً | `VERIFIED` | `src/repositories/seedData.ts`, `src/services/backupFormatEngine.ts`, `src/services/restoreService.ts`, `src/services/taxAndFeeIntegration.test.ts` (`C37.2-E2E`) |
| **Atomicity, OCC, Idempotency & E2E** | التحقق من الارتداد الذري عند محاكاة الفشل (`LEDGER_WRITE_FAILURE`)، التزامن المتفائل (`OCC`)، منع التكرار (`Idempotency`)، ودورة حياة متكاملة من 8 خطوات | `VERIFIED` | `src/services/taxAndFeeIntegration.test.ts` (`C37.2-E2E`) |

---

## 3. العلل التي اكتشفتها الاختبارات وتم إصلاحها أثناء التحقق

1. **خطأ طرح مزدوج في إشعار الدائن على الفواتير القديمة بدون `netTaxableRevenueAmount` (`irmEngine.ts`):** عند تطبيق `applyInvoiceCreditNoteOrAdjustmentTransactional` على فاتورة بذور قديمة (`INV-2026-103`)، كان يُعاد احتساب المكونات بعد تحديث `inv.totalAmount` مما تسبب في فشل اختبار `COMMAND 31 — Scenario 24–30` أثناء التحقق من النسخة الاحتياطية (`18000 !== 20000`). تم الإصلاح بالاحتفاظ بـ `customerTotalsBefore` و`supplierTotalsBefore` قبل تعديل `inv.totalAmount`. (`VERIFIED`)
2. **تحديث الخصم النسبي على مسودة الفاتورة عند إعادته إلى `0` دون تمرير `lineItems` (`irmEngine.ts`):** في `updateDraftInvoiceTransactional`، تم بناء بنود الأساس قبل الخصم من الحجوزات المرتبطة أو إعادة ضبط خصومات البنود وتوسيع `taxLines` قبل إعادة تطبيق `normalizeAndValidateInvoiceLineItemsPure`. (`VERIFIED`)
3. **توافق حقول `Contract.seasonalRates` (`taxAndFeeEngine.ts`):** استبدال الأسماء غير الدقيقة بالخصائص الفعلية في `src/types/irm.ts` (`seasonalRates`, `startDate`, `endDate`, `seasonName`). (`VERIFIED`)

---

## 4. نتائج التحقق والاختبارات النهائية (بعد آخر تعديل برمجي)

- **فحص الأنواع (`npx --yes tsc --noEmit`):** نجاح كامل (0 أخطاء) — `VERIFIED`.
- **البناء (`compile_applet`):** نجاح كامل (`Build succeeded - the applet is compiled`) — `VERIFIED`.
- **التدقيق الساكن (`lint_applet`):** نجاح كامل (`Linting completed successfully`) — `VERIFIED`.
- **الاختبارات التراجعية والتكاملية (`npx --yes tsx --test src/services/*.test.ts`):**
  - **الإجمالي:** `146 / 146` اختباراً ناجحاً (`0` فشل، `0` متخطى) عبر جميع ملفات الاختبار التسعة:
    1. `src/services/archiveEngine.test.ts` — `VERIFIED`
    2. `src/services/commissionDataLifecycle.test.ts` — `VERIFIED`
    3. `src/services/commissionEngine.test.ts` — `VERIFIED`
    4. `src/services/commissionOperations.test.ts` — `VERIFIED`
    5. `src/services/commissionUiWorkflows.test.ts` — `VERIFIED`
    6. `src/services/documentAttachmentEngine.test.ts` — `VERIFIED`
    7. `src/services/irmEngine.test.ts` — `VERIFIED`
    8. `src/services/taxAndFeeEngine.test.ts` — `VERIFIED`
    9. `src/services/taxAndFeeIntegration.test.ts` — `VERIFIED`
- **الالتزام بحدود النطاق:** لم يتم تعديل أي ملف `.tsx` ولم تُنفذ أي عناصر من `COMMAND 37.3` (`TaxLiabilityLedger`) أو `COMMAND 37.4` (`STATICALLY CONFIRMED`).
