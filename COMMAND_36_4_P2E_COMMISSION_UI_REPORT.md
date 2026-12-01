# تقرير إنجاز المرحلة COMMAND 36.4 — P2-E.4
## واجهات إدارة العمولات التجارية، سير العمل التشغيلي، والتقارير المالية (Commission Management UI, Workflows & Financial Reporting)

---

## 1. الملخص التنفيذي والالتزام المعماري

تم استكمال بناء وربط منظومة الواجهات وسير العمل والتقارير لمنظومة العمولات التجارية (**CRM / Commission Management Center**) في **IRM Pro** فوق المحرك الحسابي والعملياتي المنجز في المراحل **COMMAND 36.1 – 36.3**، دون أي مساس بالقواعد المالية أو المخزنية المعتمدة سابقاً ودون إضافة أي اعتماديات خارجية.

### إجابة إلزامية (SOUL.md / RULE 1.1):
> **هل هذا الكود يتصل بأي خادم؟**  
> **لا.** جميع شاشات العمولات، الحسابات الصافية، التقارير التسعة، التحقق من الصلاحيات، والحفظ المحلي تعمل محلياً بالكامل بنمط **100% Offline-First** عبر `IrmRepository` وقاعدة SQLite/التخزين المحلي، ولا يوجد أي اتصال بخادم خارجي أو قاعدة بيانات سحابية أو ذكاء اصطناعي خارجي.

---

## 2. الملفات المنشأة والمعدّلة

### أ. ملفات جديدة:
1. `src/services/commissionReportingEngine.ts`  
   طبقة احتساب وتجميع نقية (Pure TypeScript) مخصصة للواجهة والتقارير:
   - توصيف الحالات التسع مع تمييز واضح لـ `requiresReapproval` (`getCommissionRecordStatusDisplayPure`).
   - محدد قدرات الواجهة المشتق من `activeUserId` وصلاحيات دوره في `Role` (`getCommissionUserCapabilitiesPure`).
   - الفلترة وحساب مؤشرات محفظة العمولات المفصولة بالكامل بين **SAR** و**MAD** (`filterCommissionRecordsPure`, `computeCommissionCenterMetricsPure`).
   - تجميع أرصدة الشركاء والمستفيدين المفصولة بالعملتين (`computePartnerSummaryRowsPure`).
   - كشف تعارض القواعد وتحذير تعدد القواعد دون جمعها (`detectCommissionRuleConflictsPure`).
   - بناء حزمة التقارير التسعة كاملة (`buildCommissionReportsSuitePure`).
2. `src/components/CommissionsCenterView.tsx`  
   المركز الرئيسي لوحدة `COMMISSIONS` ويتضمن:
   - شريط التبويبات السبعة (`RECORDS`، `APPROVALS`، `PAYOUTS`، `CLAWBACKS`، `PARTNERS`، `RULES`، `REPORTS`).
   - لوحة مؤشرات منفصلة تماماً بين `SAR` و`MAD` (متوقع، مؤهل، المصروف المعتمد Accrual، المدفوع نقداً Cash Out، المتبقي المستحق، إعادة الاعتماد، Clawback المفتوح، الملغاة/المعكوسة).
   - شريط الفلاتر الشامل (بحث، حالة، نوع مستفيد، اسم مستفيد، عملة، فترة زمنية، تضمين المؤرشف، ترتيب).
   - الجدول المركزي لسجلات العمولات مع بطاقة التفاصيل الشاملة (`Calculation Snapshot` المجمدة + تاريخ التعديلات + سندات الصرف المرتبطة + سجل التدقيق المرتبط + الانتقال المباشر للحجز).
   - نوافذ إنشاء سجل عمولة (تلقائي / قاعدة محددة / تجاوز يدوي موثق)، وتعديل مبلغ العمولة، وأرشفة السجل.
3. `src/components/CommissionsPartnersPanel.tsx`  
   شاشة إدارة الشركاء والمستفيدين (إنشاء/تعديل/تفعيل/تعطيل/أرشفة، حجب التعطيل عند وجود التزام مفتوح، تبويبات الفئات الأربع: موظفو المبيعات، وكالات السفر، الشركاء الخارجيون، أطراف الموردين، مع كشف أرصدة SAR وMAD منفصلتين).
4. `src/components/CommissionsRulesPanel.tsx`  
   شاشة إدارة قواعد العمولات (دعم نماذج الاحتساب السبعة كاملة، كشف التعارضات مع تنبيه عدم الجمع، معاينة فورية باستخدام `calculateCommissionAmountPure`، توضيح الأثر المستقبلي فقط على الحجوزات الجديدة عند التعديل، وأرشفة القواعد).
5. `src/components/CommissionsOperationsPanel.tsx`  
   شاشة العمليات المالية والتنفيذية الموحدة بثلاثة أنماط:
   - **الاعتماد والمراجعة (`APPROVALS`)**: فحص حوكمة الاعتماد الثنائي (`Maker-Checker`)، دعم `SINGLE_OWNER_EXCEPTION` للمدير العام عند الحاجة مع سبب موثق، منع `SELF_BENEFICIARY_FORBIDDEN` حتى للمدير العام، الرفض، والإلغاء.
   - **الصرف (`PAYOUTS`)**: صرف فردي أو مجمع لعدة عمولات متطابقة المستفيد والعملة، جزئي أو كلي، تحديث الخزينة بحركة `COMMISSION_PAYOUT` فقط دون إنشاء أي `Expense` مكرر، وطباعة سند الصرف.
   - **الاسترداد والعكس (`CLAWBACKS`)**: ثلاثة تبويبات مستقلة ومحاسبياً مفصولة:
     1. تحصيل الاسترداد النقدي (`CASH_CLAWBACK` ← `COMMISSION_CLAWBACK_IN`).
     2. المقاصة غير النقدية (`NON_CASH_OFFSET` ← `COMMISSION_CLAWBACK_OFFSET_NON_CASH` بدون أي `CashMovement`).
     3. عكس الصرف الخاطئ (`REVERSAL` ← `COMMISSION_REVERSAL_IN` مع حفظ السند الأصلي ومنع العكس المزدوج).
6. `src/components/CommissionsReportsPanel.tsx`  
   مركز التقارير التسعة والربحية مع أزرار الطباعة (`PrintableDocumentModal`) وتصدير Excel (`exportToExcelSpreadsheet`).
7. `src/components/ReservationCommissionCard.tsx`  
   بطاقة العمولات المدمجة داخل تفاصيل الحجز (`ReservationsAndSupplierRequestsView`) مع رابط مباشر للانتقال إلى `COMMISSIONS`.
8. `src/services/commissionUiWorkflows.test.ts`  
   حزمة اختبارات تكاملية شاملة لـ RBAC، دورة الشركاء، القواعد السبعة والتعارض، الاعتماد الثنائي وحجب اعتماد المستفيد لنفسه، الصرف الجزئي والكلي، العكس، التحصيل، المقاصة غير النقدية، والتقارير التسعة والربحية.

### ب. ملفات معدّلة:
1. `src/types/irm.ts`: إضافة `'COMMISSIONS'` إلى `NavigationModuleId`.
2. `src/App.tsx`: ربط `'COMMISSIONS'` في `NAV_ITEMS`، البحث الشامل، التنقل السريع، وعرض `CommissionsCenterView`.
3. `src/components/CommandPaletteModal.tsx`: إضافة `'COMMISSIONS'` إلى لوحة الأوامر السريعة.
4. `src/components/ArchiveCenterView.tsx`: دعم أنواع الأرشيف `'COMMISSION_RECORD'` و`'COMMISSION_PARTNER'` و`'COMMISSION_RULE'` وربطها بوحدة `'COMMISSIONS'`.
5. `src/components/OperationsReportsAndSettingsView.tsx`: إضافة مجموعة صلاحيات العمولات العشر (`COMMISSION_*`) في شاشة المستخدمين والصلاحيات (`AUDIT_USERS`) واختصار تقارير العمولات في تبويب التقارير (`REPORTS`).
6. `src/components/ReservationsAndSupplierRequestsView.tsx`: تضمين `ReservationCommissionCard` داخل لوحة تفاصيل الحجز.
7. `src/repositories/irmRepository.ts`: معالجة فجوة ربط مكتشفة أثناء الاختبار؛ ضمان استدعاء `syncReservationCommissionsInDraftPure` عند انتقال الحجز عبر المسار المبكر لـ `CONFIRMED` و`CANCELLED` داخل `transitionCustomerReservationStatus`.
8. `vite.config.ts`: رفع حد `workbox.maximumFileSizeToCacheInBytes` من `5 MiB` إلى `10 MiB` لاستيعاب حزمة التحقق غير المضغوطة أثناء `vite build` مع الحفاظ على التخزين المسبق الكامل لـ PWA دون اتصال.

---

## 3. التقارير التسعة المتكاملة وربط الطباعة وExcel

1. عمولات حسب الفترة (`BY_PERIOD`).
2. عمولات حسب المستفيد (`BY_BENEFICIARY`).
3. عمولات حسب الحجز (`BY_RESERVATION`).
4. عمولات حسب الحالة (`BY_STATUS`).
5. مطابقة المعتمد والمدفوع والمتبقي (`RECONCILIATION`).
6. تقرير الاستردادات والمقاصة والعكس (`CLAWBACK_REVERSAL`).
7. تقرير عمولات الموظفين (`EMPLOYEES`).
8. تقرير عمولات الوكالات والشركاء (`AGENCIES_PARTNERS`).
9. تقرير الربحية قبل وبعد العمولات (`PROFITABILITY`).

جميع التقارير مرتبطة مباشرةً بمحرك الطباعة الرسمي (`PrintableDocumentModal` بوثيقة `OPERATIONAL_REPORT`) وبمحرك التصدير (`exportToExcelSpreadsheet`)، وتفصل فصلاً تاماً بين **SAR** و**MAD** وتعرض كافة التواريخ بصيغة `DD/MM/YYYY` عبر `formatDate`.

---

## 4. الضمانات المعمارية والمحاسبية المحققة

- **منع الخصم المزدوج في الربحية**: `صافي الربح بعد العمولات = صافي الربح قبل العمولات − مصروف العمولات المعتمدة` فقط؛ المدفوع نقداً يُعرض استرشادياً ولا يُخصم ثانية، والعمولات `PROJECTED` / `ELIGIBLE` غير المعتمدة لا تُخصم من الربح.
- **عدم إنشاء مصروف عند الصرف**: الصرف ينشئ `CommissionPayout` + `CashMovement (COMMISSION_PAYOUT)` فقط مع بقاء جدول `expenses[]` دون تغيير.
- **المقاصة غير النقدية بدون قيود خزينة**: تنفيذ `applyCommissionClawbackOffset` ينشئ `CommissionClawbackOffsetAllocation` فقط مع **صفر** قيود في `cashMovements[]`.
- **حوكمة الاعتماد والصلاحيات (RBAC + Dual Control)**:
  - `ROLE-ADMIN` (`USR-01`): يمتلك جميع الصلاحيات مع السماح الموثق بـ `SINGLE_OWNER_EXCEPTION` عند وجود عائق مستخدم وحيد، واستمرار المنع الصارم `SELF_BENEFICIARY_FORBIDDEN` إذا كان المستفيد هو نفسه المعتمد.
  - `ROLE-BOOKING` (`USR-02`): عرض العمولات وإنشاء السجلات فقط (`COMMISSION_VIEW`, `COMMISSION_RECORD_CREATE`) وحجب الاعتماد والصرف والعكس وإدارة القواعد والشركاء.
  - `ROLE-ACCOUNTANT` (`USR-03`): الصرف والتحصيل والمقاصة (`COMMISSION_PAYOUT`, `COMMISSION_CLAWBACK_MANAGE`, `COMMISSION_CLAWBACK_OFFSET`) مع حجب الاعتماد والعكس وإدارة القواعد.

---

## 5. نتائج الاختبارات والتحقق الفعلي (بعد آخر تعديل برمجي)

1. **التحقق من الأنواع (`npx tsc --noEmit` / `npm run lint`)**: ناجح (0 أخطاء).
2. **حزم الاختبارات التلقائية (`npx --yes tsx --test` عبر 7 ملفات اختبار)**:
   - `commissionUiWorkflows.test.ts`
   - `commissionEngine.test.ts`
   - `commissionOperations.test.ts`
   - `commissionDataLifecycle.test.ts`
   - `archiveEngine.test.ts`
   - `documentAttachmentEngine.test.ts`
   - `irmEngine.test.ts`
   - **النتيجة**: **136 / 136 اختبار ناجح (0 فاشل)**.
3. **بناء الإنتاج (`npm run build` / Vite + PWA)**: ناجح.
4. **التحقق التفاعلي والبصري في المتصفح الحقيقي (Headless Chromium via `playwright-cli`)**:
   - سطح المكتب (`1440×900`): تسجيل الدخول بـ PIN، فتح وحدة `COMMISSIONS`، إنشاء الشريك `PRT-LIVE-01`، إنشاء القاعدة `CRUL-LIVE-01` والتحقق من المعاينة الحسابية (`450.00 SAR`)، تسجيل العمولة `COM-2026-001` (`1,050.00 SAR`) ومعاينة `Calculation Snapshot`، الاعتماد، الصرف النقدي `CMP-2026-001`، فحص تبويبات الاسترداد والعكس الثلاثة، فحص تقرير الربحية (خصم `SAR 1,050.00` من ربح SAR دون أي مساس بمحفظة MAD)، والتحقق من ظهور `ReservationCommissionCard` داخل الحجز `IRM-2026-101`.
   - الهاتف المحمول (`390×844`): التحقق من تجاوب الواجهة في مركز العمولات (`scrollWidth === 390`, `clientWidth === 390` — صفر تمرير أفقي) وصفر أخطاء في Console أو Page Errors (باستثناء تنبيهات WebSocket HMR المتوقعة لكون HMR معطلاً في البيئة).
5. **ما لم يُختبر عملياً في هذه الجلسة (إقرار صريح)**:
   - البناء والتشغيل الأصلي لملف Android APK على جهاز فعلي عبر `@capacitor-community/sqlite`.
   - الرفع/الاستعادة التفاعلية المباشرة عبر حساب Google Drive OAuth فعلي على الإنترنت (تمت تغطية تكامل النسخ الاحتياطي `.irmbak` والاستعادة في اختبارات `commissionDataLifecycle.test.ts`).
