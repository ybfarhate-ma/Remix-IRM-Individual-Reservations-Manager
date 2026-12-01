# COMMAND 29 — P1-D: Flexible Guest Registration & Lead-Guest-Only Reservations
## التقرير الهندسي النهائي للتحقق والقبول (IRM Pro)

**المبدأ المعماري الأساسي المعتمد:**  
`عدد الغرف المحجوزة ≠ عدد أسماء النزلاء الإلزامية`  
الحجز المتعدد الغرف (1، 2، 4، 10+ غرف) يتطلب **نزيلاً رئيسياً بالغاً واحداً فقط (`Lead Guest`)**، بينما تبقى أسماء المرافقين وتوزيعهم على الغرف **اختيارية بالكامل** ويمكن إدخالها جزئياً أو استكمالها لاحقاً بعد إنشاء الحجز دون أي تأثير على المخزون أو الأسعار أو الحسابات المالية.

---

## 1. ملخص التصنيف والدليل (Evidence Classification)

| البند / المعيار | الحالة | الدليل الفعلي المُثبت |
|---|---|---|
| فحص المعمارية Offline-First | `VERIFIED` | لا توجد أي اتصالات بخوادم تطبيق أو قواعد سحابية (`firebase`, `supabase`, `GEMINI_API_KEY` غير موجودة؛ النداءات الشبكية الوحيدة في `src/` هي `googleDriveAuthService.ts` و`googleDriveService.ts` للنسخ الاحتياطي الشخصي على `appDataFolder`). |
| محرك التحقق المرن من النزلاء والإشغال (`validateReservationOccupancyAndGuestsPure`) | `VERIFIED` | اجتياز اختبارات الوحدة والتكامل `COMMAND 29 P1-D (1-10)` في `src/services/irmEngine.test.ts` (حجز 1، 2، 4، و10 غرف بنزيل رئيسي واحد، رفض غياب النزيل الرئيسي، رفض الطفل كـ Lead Guest، منع تجاوز سعة الغرف الفعلية عند الإدخال، ومنع الغرف ذات الأطفال فقط دون بالغ). |
| استكمال النزلاء الآمن بعد إنشاء الحجز (`updateReservationGuestsTransactional` + `irmRepository.updateReservationGuests`) | `VERIFIED` | اجتياز اختبارات `COMMAND 29 P1-D (11-20)`: حفظ جزئي وكامل، تحديث `version` (OCC)، رفض `USR-03` عبر RBAC، Idempotency Replay & Conflict، سجل تدقيق `AuditLog`، تراجع ذري 100% عند `RECORD_UPDATE_FAILURE` و`AUDIT_LOG_FAILURE`، وثبات `totalSellAmount`, `totalSupplyCost`, `paidAmount`, `remainingBalance`, `checkIn`, `checkOut`, و`inventoryLedger`. |
| التوافق مع تعديل الحجوزات (COMMAND 24) وRooming List الصادقة | `VERIFIED` | `previewCustomerReservationAmendmentPure`, `amendCustomerReservationTransactional`, و`buildRoomingListRowsPure` لا تنسخ اسم النزيل الرئيسي على أسطر الغرف الفارغة وتعرض حالة التسكين الحقيقية (`COMPLETE` / `PARTIAL` / `LEAD_GUEST_ONLY`). |
| التحقق البرمجي (`npm run lint` / `tsc --noEmit` + `npm run build`) | `VERIFIED` | `tsc --noEmit` (0 أخطاء) و`compile_applet` / Vite build نجحا بالكامل بعد آخر تعديل. |
| اختبارات المحرك والتكامل (`src/services/irmEngine.test.ts`) | `VERIFIED` | نجاح **68 / 68** اختباراً (`pass 68`, `fail 0`) بما فيها كافة اختبارات الانحدار للمراحل السابقة (COMMAND 23–28) + اختبارات COMMAND 29 (1–20). |
| الاختبار الحي على متصفح Chromium الحقيقي (Desktop `1440×900` + Mobile `390×844`) | `VERIFIED` | إنشاء حجز من 4 غرف (سطرين) بنزيل رئيسي واحد (`رشيد بنجلون`)، التحقق من عدم وجود خطأ مانع وظهور التنبيه غير المانع، فتح نافذة الاستكمال وإضافة مرافق بالغ + طفل (`سلمى بنجلون` و`آدم بنجلون`)، التحقق من Rooming List، والتحقق من عدم وجود أي تجاوز أفقي (`scrollWidth === 390 === clientWidth`) وأخطاء Runtime/Console صفرية (`pageErrors: []`, `appConsoleErrors: []`). |

---

## 2. الملفات المعدلة والمضافة

1. `/src/types/irm.ts`:
   - إضافة `'UPDATE_RESERVATION_GUESTS'` إلى `SensitiveOperationType`.
   - إضافة `roomLineId?: string` إلى `CreateReservationGuestInput`.
   - تعريف `GuestListCompletenessStatus`, `UpdateReservationGuestsRoomOccupancyPatch`, و`UpdateReservationGuestsInput`.
   - توسيع `RoomingListRow` و`RoomingListSummary` بمؤشرات الاكتمال الصادقة (`namedGuestsCount`, `roomingStatus`, `totalNamedGuestsCount`, `completeRoomLinesCount`, `partialRoomLinesCount`, `pendingRoomLinesCount`, `leadGuestOnlyReservationsCount`).
2. `/src/services/irmEngine.ts`:
   - إزالة القيد الوهمي `lineTotalGuests < rm.roomsCount` من `validateReservationOccupancyAndGuestsPure` والسماح بالإشغال المؤجّل (`adults >= 0` عند `children === 0`) مع إبقاء الصرامة ضد: غياب النزيل الرئيسي، جعل الطفل نزيلاً رئيسياً، الغرف التي فيها أطفال دون بالغ، وتجاوز سعة الفندق الفعلية.
   - إصدار تنبيه غير مانع (`warningsAr`) عند عدم اكتمال أسماء النزلاء مقارنة بعدد الغرف أو الإشغال المتوقع.
   - إضافة الدالة الذرية `updateReservationGuestsTransactional` (تحديث بيانات النزلاء فقط + OCC + Idempotency + Audit Trail + محاكاة فشل وتراجع كامل دون لمس المخزون أو الأسعار أو الدفتر المالي).
   - إزالة نسخ `leadGuestName` الوهمي في `amendCustomerReservationTransactional` و`buildRoomingListRowsPure` واستبداله بعبارة واضحة (`بانتظار استكمال أسماء النزلاء`) لأسطر الغرف غير المعين لها نزلاء.
3. `/src/repositories/irmRepository.ts`:
   - إضافة `updateReservationGuests(input: UpdateReservationGuestsInput)` محمية بـ `MANAGE_RESERVATIONS` RBAC وقفل التزامن `this.allocationLock.runAtomically(...)`.
4. `/src/components/CreateReservationWizardModal.tsx`:
   - تحديث الخطوتين 2 و4 لدعم إنشاء الحجوزات متعددة الغرف بنزيل رئيسي واحد فقط (`min={0}` للبالغين، عداد `النزلاء المسمون` مقابل `الغرف`، وإشعار غير مانع `wizard-step2-incomplete-info` بدلاً من حظر المتابعة).
5. `/src/components/AmendReservationModal.tsx`:
   - منع نسخ اسم النزيل الرئيسي تلقائياً عند إضافة سطر غرفة جديد (`guestNamesText: ''`) والسماح بـ `min={0}` للبالغين عند التعديل.
6. `/src/components/UpdateReservationGuestsModal.tsx` *(جديد)*:
   - نافذة مخصصة داخل التطبيق (`UnifiedModal`) لاستكمال وتعديل أسماء النزلاء وتوزيعهم على الغرف بعد إنشاء الحجز مع معاينة فورية لـ `validateReservationOccupancyAndGuestsPure` وشارة توضيحية بعدم المساس بالمخزون أو الفوترة.
7. `/src/components/ReservationsAndSupplierRequestsView.tsx`:
   - إضافة شارة حالة قائمة النزلاء (`reservation-guest-completeness-badge`)، وأزرار `استكمال النزلاء` / `إدارة / استكمال النزلاء`، وعرض `بانتظار تعيين أسماء النزلاء` على الغرف غير المسمّاة دون أي تضليل بصري.
8. `/src/components/OperationsReportsAndSettingsView.tsx`:
   - تحديث تبويب وطباعة `Rooming List الشاملة` لعرض الحجوزات الفعلية (`reservationsCount`)، إجمالي الغرف، إجمالي النزلاء المسمين، الأسطر المعلقة، وحالة كل سطر غرفة بصدق تام.
9. `/src/services/irmEngine.test.ts`:
   - تحديث الاختبار `5C` بما يتوافق مع إلغاء قاعدة الغرف الوهمية في COMMAND 29، وإضافة 3 مجموعات اختبار متكاملة تغطي السيناريوهات `1–20`.

---

## 3. نتائج التحقق والتدقيق (Test & E2E Evidence)

- **اختبارات `node:test` (`npx --yes tsx --test src/services/irmEngine.test.ts`)**:  
  - النتيجة: **`68 / 68` ناجح (`fail 0`)** خلال `3608ms`.
  - تغطي الاختبارات الجديدة `COMMAND 29 P1-D` الحالات 1–20 كاملةً بما في ذلك: الحجز لغرفة واحدة، غرفتين، 4 غرف، 10 غرف بنزيل رئيسي واحد، الإضافة الجزئية والكلية للنزلاء المرافقين، حفظ الحقول الاختيارية (الجنسية، رقم الجواز، تاريخ الميلاد)، توافق COMMAND 24، أمان Rooming List، صلاحيات RBAC (`USR-03` مرفوض)، سجل التدقيق `AuditLog`، Idempotency replay/conflict، OCC version conflict، التراجع الذري، ودورة `.irmbak` Backup/Restore.
- **الفحص الساكن والبناء (`tsc --noEmit` + `compile_applet`)**:
  - `lint_applet` (`$ tsc --noEmit`): خروج `0` بدون أخطاء.
  - `compile_applet` (Vite build): `Build succeeded - the applet is compiled`.
- **الاختبار الحي في Chromium (`http://localhost:3000`)**:
  - Desktop `1440×900`:
    - تسجيل الدخول بـ PIN `1234` -> فتح معالج الحجز -> اختيار `ON_REQUEST` -> سطرين بإجمالي **4 غرف** (`2` بالغ في السطر 1 و`0` في السطر 2) ونزيل رئيسي واحد (`رشيد بنجلون`) -> `blockingCount: 0`, `infoVisible: true` -> إكمال الإنشاء بقيمة بيع `6,400.00 SAR`.
    - ظهور شارة `نزيل رئيسي فقط — بانتظار استكمال الأسماء` وعبارة `بانتظار تعيين أسماء النزلاء` على السطر الثاني.
    - فتح `UpdateReservationGuestsModal` -> إضافة المرافقين (`سلمى بنجلون` بالغ + `آدم بنجلون` طفل) على السطر الثاني -> الحفظ -> تحوّلت الشارة إلى `قائمة نزلاء جزئية` وظهرت الأسماء الثلاثة مع بقاء السعر `6,400.00 SAR` ثابتاً.
    - الانتقال إلى `الحركة الفندقية اليومية` -> `Rooming List الشاملة`: `عدد الحجوزات الفعلية: 4`, `إجمالي الغرف: 10`, `النزلاء المسمّون: 9 / الإشغال: 17 (15 بالغ + 2 طفل)`, `بانتظار استكمال الأسماء: 4 سطر`.
  - Mobile `390×844`:
    - شاشة الحجوزات: `scrollWidth: 390, clientWidth: 390, hasOverflow: false`.
    - شاشة Rooming List: `scrollWidth: 390, clientWidth: 390, hasOverflow: false`.
  - الأخطاء البرمجية في المتصفح: `pageErrors: []`, `appConsoleErrors: []`.

---

## 4. تقرير الانحدار (Regression Check — RULE 0.2)

- **الوحدات المتأثرة والمُختبرة**: إنشاء الحجوزات (`createCustomerReservationTransactional`, `CreateReservationWizardModal`), تعديل الحجوزات (`amendCustomerReservationTransactional`, `AmendReservationModal`), Rooming List (`buildRoomingListRowsPure`, `OperationsReportsAndSettingsView`), والنسخ الاحتياطي `.irmbak`.
- **نتيجة الانحدار**: جميع اختبارات المراحل السابقة (COMMAND 23 P0-A, COMMAND 24 P0-B, COMMAND 25 P0-C, COMMAND 26 P1-A, COMMAND 27 P1-B, COMMAND 28 P1-C) البالغة 65 اختباراً بقيت ناجحة بنسبة **100%** دون أي تراجع وظيفي أو مالي أو أمني.

---

## 5. الإجابة الإلزامية على السؤال المعماري

**س: هل هذا الكود يتصل بأي خادم؟**  
**ج: لا.** التطبيق يعمل بنمط **Offline-First محلي بالكامل بنسبة 100%** على قاعدة SQLite / التخزين المحلي المشفر داخل الجهاز. جميع عمليات إنشاء الحجوزات متعددة الغرف، والتحقق من النزلاء، وتحديث قائمة النزلاء بعد الإنشاء، وRooming List، وتعديل الحجوزات تتم محلياً بالكامل ولا تتصل بأي خادم تطبيق خارجي أو قاعدة بيانات سحابية أو واجهة ذكاء اصطناعي (مع اقتصار التكامل السحابي الاختياري الموجود مسبقاً على النسخ الاحتياطي المشفر لحساب المستخدم الشخصي في Google Drive `appDataFolder` فقط).
