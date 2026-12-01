# IRM — MASTER ARCHITECTURE & SYSTEM DESIGN DIRECTIVE (ARCHITECTURE.md)
**تطبيق مدير الحجوزات الفردية IRM (Individual Reservations Manager)**
**الإصدار:** 1.0.0 Production Architecture · **تاريخ الاعتماد:** نوفمبر 2026

---

## 1. الرؤية المعمارية والمبادئ الأساسية (Core Architecture Principles)

تطبيق **IRM** هو نظام برمجي متخصص مستقل لإدارة نشاط الوساطة التجارية في شراء المخزون الفندقي وإعادة بيعه للأفراد ووكالات الأسفار. يعمل التطبيق وفق نموذج **Strictly Offline-First** نقي 100% مع ضمان سيادة البيانات وحمايتها محلياً على جهاز المستخدم.

### المبادئ المعمارية الحاكمة:
1. **السيادة المطلقة للبيانات المحلية (Zero Cloud Database Policy - RULE 1.1):**
   - يُحظر حظراً باتاً استخدام أي خوادم تخزين سحابية للعملاء (Firebase Firestore، Supabase، Cloud SQL، MongoDB Atlas، أو أي Realtime Databases).
   - جميع سجلات الحجوزات، العقود، العملاء، الموردين، الحركات المخزنية، والقيود المحاسبية مخزنة محلياً في جهاز المستخدم فقط.
2. **محرك قاعدة البيانات المحلي (SQLite Engine - RULE 2.1 & 2.2):**
   - المحرك المعتمد حصراً هو `@capacitor-community/sqlite` مع واجهة ويب محلية متوافقة بالكامل للبيئة التجريبية والمتصفح.
   - تفعيل وضع الكتابة المسبقة للسجلات `PRAGMA journal_mode=WAL;` فور فتح الاتصال لضمان الأمان والسرعة.
3. **نمط المستودعات الصارم (Repository Pattern - RULE 2.3):**
   - يُعزل الوصول لقاعدة البيانات داخل طبقة مستودعات موحدة (`src/repositories/irmRepository.ts`) وطبقة محرك العمليات البحتة (`src/services/irmEngine.ts`).
   - يُمنع كلياً تنفيذ استعلامات SQL أو معالجة طفرات البيانات المباشرة داخل مكونات React UI.
4. **حماية المعاملات والذرية (Atomic Transaction Integrity & Idempotency - Orders 03 & 06):**
   - تنفيذ العمليات الحساسة (إنشاء حجز، تخصيص مخزون، تأكيد حجز، تسجيل دفعة، تحصيل، إيصال) ضمن معاملات ذرية (Unit of Work) مع دعم التراجع الكامل (Rollback) عند حدوث أي خطأ، ومفاتيح عدم التكرار (Idempotency Keys).
5. **التحكم في التزامن المتفائل (Optimistic Concurrency Control - OCC):**
   - كل كيان حساس يحتوي على حقل `version` يتزايد مع كل تعديل لمنع الكتابة المتزامنة الضائعة (Lost Updates).
6. **محرك النسخ الاحتياطي الخام (Raw SQLite Backup Engine - RULE 3.1 - 3.7):**
   - يتم النسخ الاحتياطي عبر أمر `VACUUM INTO 'backup.db';` وتوليد بصمة `SHA-256` وملف `manifest.json`.
   - التخزين السحابي الوحيد المسموح به هو الرفع المباشر بواسطة حساب Google Drive الخاص بالمستخدم (`appDataFolder`) دون مرور البيانات بأي خادم وسيط.

---

## 2. خريطة الطبقات البرمجية (Layered Software Architecture)

```
┌────────────────────────────────────────────────────────────────────────┐
│                      طبقة العرض وتجربة المستخدم                       │
│   React 19 + TypeScript + Tailwind CSS (Royal Velvet Design System)   │
│   TopBar (Status & Seed/Live Indicator) + MainNav + Responsive Tabs   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼────────────────────────────────────┐
│                  طبقة العرض والتحكم (UI View Components)               │
│ - HotelsSuppliersCustomersView   - ContractsAndInventoryView           │
│ - ReservationsAndSupplierRequests- FinanceStatementsAndCashView        │
│ - OperationsReportsAndSettings   - ConflictResolutionModal             │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼────────────────────────────────────┐
│           طبقة منطق الأعمال والمعاملات البحتة (IRM Pure Engine)        │
│                    src/services/irmEngine.ts                           │
│ - Inventory Ledger Allocation    - Idempotency & OCC Verification      │
│ - Booking Lifecycle State Machine- Multi-Supplier Sourcing Matrix      │
│ - Multi-Currency Arithmetic (Cents)- Profitability & Financial Checks  │
│ - Check-In Background Monitor    - Historical Snapshot Freezing        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼────────────────────────────────────┐
│           طبقة المستودعات والبيانات (Repository & Data Access)         │
│                 src/repositories/irmRepository.ts                      │
│ - SQLite Connection & WAL Init   - Seed vs Production Separation       │
│ - Atomic State Persistence       - VACUUM INTO Raw Backup Generator    │
│ - In-Memory / Capacitor SQLite   - Audit Log Append-Only Engine        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼────────────────────────────────────┐
│                    طبقة التخزين المحلي والأجهزة                        │
│ - Local SQLite Database File (irm_master_v1.db)                        │
│ - Google Drive appDataFolder (Direct Encrypted User Backup)            │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. مسار التكامل الشامل (The 20-Step Integrated Pipeline - Order 06)

يعمل التطبيق كنظام موحد عالي الترابط يربط جميع الوحدات التشغيلية والمالية:
`الفنادق ← الموردون ← العقود ← المخزون ← حجوزات العملاء ← طلبات الموردين ← التأكيد ← الدفعات ← الحسابات ← التقارير`

### مراحل السيناريو المتكامل:
1. **إضافة الفندق (Hotel Creation):** تسجيل الفندق، فئته، المدينة، والغرف المتاحة.
2. **ربط الموردين (Supplier Attachment):** إضافة موردين معتمدين لكل فندق مع شروط الدفع والعملة الافتراضية.
3. **تأسيس العقد (Contract Definition):** إنشاء عقد مشتريات سنوي/موسمي مع المورد الأول.
4. **تخصيص المخزون والأسعار (Room Types & Allocation):** إدخال عدد الغرف اليومية المتعاقد عليها وأسعار الشراء لليلة.
5. **استقبال حجز العميل (Reservation Ingestion):** تسجيل طلب الحجز للنزيل الرئيسي وفترة الإقامة `[Check-in, Check-out)`.
6. **فحص المخزون التعاقدي (Contract Availability Check):** التحقق من كفاية الغرف المتاحة لجميع ليالي الإقامة.
7. **تخصيص المخزون وحجزه (Inventory Hold Allocation):** حجز الغرف مبدئياً وتوليد سجل تدقيقي.
8. **إرسال طلبات التوريد عند الحاجة (Multi-Supplier Sourcing):** إرسال استفسارات لموردي الفندق ومقارنة العروض في مصفوفة عادلة ذات 15 حقلاً.
9. **تسجيل موافقة المورد (Quote Acceptance):** تثبيت العرض الأفضل مع حماية سعر البيع للعميل وعدم تغييره.
10. **تحويل الحالة إلى Tentative:** قفل المخزون مؤقتاً مع مهلة زمنية تنتهي تلقائياً عند عدم السداد.
11. **تسجيل الدفعة المالية (Payment Recording):** إيداع المبلغ في الصندوق أو البنك، وإصدار إيصال سداد رسمي 1:1.
12. **استكمال شروط التأكيد (Confirmation Prerequisites):** التحقق من اكتمال الدفعة والحصول على رقم تأكيد المورد (HCN).
13. **تحويل الحالة إلى Confirmed:** تثبيت الحجز ذرياً، ورفع الإصدار (Version increment).
14. **تحديث دفتر المخزون (Inventory Ledger Update):** تسجيل حركة `CONFIRM_SALE` بخصم الغرف المؤكدة لجميع ليالي الإقامة.
15. **تحديث حساب العميل (Customer Ledger Update):** تقييد فاتورة الحجز كمدين، وتسجيل التحصيل كدائن، وتحديث الرصيد التراكمي.
16. **تحديث حساب المورد (Supplier Ledger Update):** تقييد حركة `SUPPLY_CHARGE` كدائن للمورد لإنشاء الالتزام المستحق.
17. **احتساب الربحية وتجميد التكلفة (Profitability Calculation):** حساب الربح الإجمالي، التكاليف، والربح المحقق (`REALIZED`).
18. **إصدار وثيقة التأكيد التاريخية (Voucher Generation):** تجميد لقطة تاريخية غير قابلة للتعديل لبيانات الحجز والفندق والأسعار.
19. **انعكاس العملية في التقارير (Operational Reporting):** ظهور الحجز في تقارير النزلاء والوصول والمغادرة ومخطط الإشغال.
20. **انعكاس العملية في كشوف الحسابات (Statement of Account):** ظهور الحركات في كشف حساب العميل والمورد مع عزل عملتي SAR وMAD تماماً.

---

## 4. سياسة التمييز بين البيانات التجريبية والتشغيلية (Seed vs Live Data - Order 06)

- يتم وسم كل سجل في النظام بحقل `dataSource`:
  - `'SEED'`: بيانات أولية نموذجية للأغراض التجريبية والتدريب.
  - `'PRODUCTION'`: بيانات تشغيلية حقيقية مدخلة بواسطة المستخدم.
- يوفر النظام أدوات واضحة في الإعدادات:
  - زر **بدء التشغيل الحقيقي:** مسح وتفريغ السجلات النموذجية مع الاحتفاظ التام بكافة البيانات المدخلة الحقيقية.
  - زر **استعادة البيانات النموذجية:** لإعادة تحميل بيانات العرض عند الحاجة.
