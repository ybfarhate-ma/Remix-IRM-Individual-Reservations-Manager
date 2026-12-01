# COMMAND 19 — IRM PRO UNIFIED STORAGE & BACKUP IMPLEMENTATION BLUEPRINT
**التصميم التنفيذي الموحد لبنية التخزين والنسخ الاحتياطي والاستعادة وتشفير البيانات لمشروع IRM Pro**

---

## 1. المقدمة والأهداف والمعايير المعمارية الثابتة

تم إعداد هذا المستند بصفتك المعمار المعماري ورئيس مهندسي النظم وتطبيقات الأعمال متعددة المنصات لمشروع **IRM Pro**. يحدد هذا المخطط التنفيذي (Implementation Blueprint) البنية المعمارية الدقيقة وخطة العمل المرحلية لتوحيد طبقة التخزين المحلي، وتطوير صيغة النسخ الاحتياطي القياسية `.irmbak`، وتطبيق التشفير الشامل (AES-256-GCM)، وإدارة بروتوكولات الاستعادة الآمنة والجدولة التلقائية الدوريّة للحساب الشخصي على Google Drive.

### المبادئ المعمارية العشرة الثابتة (غير القابلة للتفاوض):
1. **العمل المحلي النقي (Strict Offline-First)**: التطبيق يعمل كلياً دون الحاجة لأي خادم سحابي أو اتصال بالإنترنت.
2. **استقلالية العمليات الميدانية والمالية**: كافة عمليات الحجز، المخزون، القيود المالية، وإصدار السندات تتم محلياً دون أي تأخير شبكي.
3. **التصفير السحابي للمطور (Zero Developer Cloud Hosting)**: لا توجد أي قاعدة بيانات مملوكة للمطور أو خادم وسيط على الإطلاق.
4. **تكامل اختياري مع Google Drive**: يُستخدم فقط للتخزين الشخصي المشفر التابع للمستخدم المباشر (`appDataFolder`).
5. **منع المزامنة التشغيلية الحية**: لا توجد مزامنة فورية أو متعددة الأطراف تخضع لخوادم سحابية.
6. **دعم المنصات الثلاث (Web/PWA, Android, iOS)**: محرك التخزين قد يختلف تقنياً حسب المنصة، ولكن تجربة المستخدم وسلوك التطبيق واستهلاك البيانات موحد 100%.
7. **المحافظة المطلقة على سلامة البيانات الحالية والعلاقات وسجل التدقيق (Audit Trail)**.
8. **منع إعادة التهيئة أو فقدان البيانات أثناء التحديثات والترحيل (Zero Data Erasure)**.
9. **الالتزام الإجباري بسياسة الاحتفاظ (10 أيام)** مع تفعيل قاعدة **`PERMANENT_LATEST`** (أحدث نسخة ناجحة لا تُحذف أبداً).
10. **بروتوكول الوقاية والاستعادة الآمنة (`BKP-SAFETY-TIMESTAMP`)**: عدم التضحية بالبيانات الحالية قبل التأكد من سلامة واستقرار البيانات المستعادة.

---

## 2. المحور الأول: توحيد طبقة التخزين (Unified Storage Layer Architecture)

### 2.1 النمط المعماري (Repository Pattern & Database Abstraction Layer)

تعتمد بنية IRM Pro على فصل كلي بين منطق الأعمال (Business Logic) وحسّاسات التخزين الفعلي (Storage Drivers) عبر واجهة مجردة موحدة `IUnifiedStorageEngine`:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   Business Logic & Repositories                        │
│      (Hotel, Contract, Inventory, Reservation, Finance, Audit)        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Unified Calls
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                     IUnifiedStorageEngine Interface                    │
├────────────────────────────────────────────────────────────────────────┤
│ + initialize(): Promise<void>                                          │
│ + read<T>(table: string, id: string): Promise<T | null>                │
│ + query<T>(table: string, filter?: FilterQuery): Promise<T[]>          │
│ + write<T>(table: string, record: T): Promise<void>                    │
│ + update<T>(table: string, id: string, patch: Partial<T>): Promise<void>│
│ + delete(table: string, id: string): Promise<void>                     │
│ + executeTransaction(ops: StorageOperation[]): Promise<TransactionRes> │
│ + migrate(targetSchemaVersion: number): Promise<void>                  │
│ + exportSnapshot(): Promise<IrmDatabaseSnapshot>                        │
│ + importSnapshot(snapshot: IrmDatabaseSnapshot): Promise<void>        │
│ + integrityCheck(): Promise<IntegrityCheckResult>                      │
└───────────────┬───────────────────┬───────────────────┬────────────────┘
                │                   │                   │
                ▼                   ▼                   ▼
    ┌───────────────────┐   ┌───────────────────┐   ┌───────────────────┐
    │   WebStorageDriver│   │AndroidSQLiteDriver│   │  iOSSQLiteDriver  │
    │    (IndexedDB)    │   │(Capacitor SQLite) │   │(Capacitor SQLite) │
    └───────────────────┘   └───────────────────┘   └───────────────────┘
```

### 2.2 محركات التخزين حسب المنصة
- **Web / PWA**: محرك **IndexedDB** محلي مخصص تحت الاسم `IRM_PRO_OFFLINE_DB` مع المفتاح الرئيسي `IRM_SQLITE_WAL_SNAPSHOT_V1`.
- **Android Native**: إضافة `@capacitor-community/sqlite` تعمل بنمط WAL mode داخل ذاكرة الجهاز المحمية.
- **iOS Native**: إضافة `@capacitor-community/sqlite` تعمل بنمط WAL mode داخل المجلد المستندي الخاص بالتطبيق (App Sandbox Documents).

### 2.3 إدارة العمليات المتزامنة والمعاملات الذرية (Concurrency & Atomic Transactions)
1. **القفل الذري (Atomic Execution Lock)**: يتم تنفيذ كافة عمليات الكتابة الحساسة عبر دالة `allocationLock.runAtomically(...)` لتجنب حالة التسابق (Race Conditions).
2. **الالتزام الذري (Commit Persistence)**: يتم تغليف أي عملية تعديل في معاملة تضمن إما تطبيق كافة السجلات (`ALL-OR-NOTHING`) أو التراجع الكلي.
3. **الوقاية من توقف التطبيق أو انقطاع الكهرباء**:
   - في IndexedDB: الاعتماد على `IDBTransaction` ذاتية التراجع عند وقوع خطأ غير محدد.
   - في SQLite: تفعيل `PRAGMA journal_mode=WAL;` و `PRAGMA synchronous=NORMAL;` للحفاظ على سلامة الملف عند الانقطاع المفاجئ.

---

## 3. المحور الثاني: تصميم صيغة `.irmbak` الموحدة (Standardized Backup File Specification)

تعتمد صيغة النسخ الاحتياطي `.irmbak` كصيغة قياسية موحدة، مستقلة عن منصة التشغيل ومحرك التخزين الفعلي، وقابلة للنقل الشامل بين Web و Android و iOS.

### 3.1 البنية الداخلية التجميعية الهيكلية (JSON Encapsulation Payload)

```json
{
  "formatVersion": "1.0",
  "appVersion": "1.0.0",
  "schemaVersion": 1,
  "backupId": "BKP-20261107-183000-A9F2",
  "createdAt": "2026-11-07T18:30:00.000Z",
  "sourcePlatform": "web",
  "databaseMetadata": {
    "totalTables": 25,
    "totalRecords": 1420,
    "walModeVerified": true,
    "vacuumVerified": true
  },
  "records": {
    "businessProfiles": [...],
    "users": [...],
    "roles": [...],
    "hotels": [...],
    "suppliers": [...],
    "contracts": [...],
    "inventoryLedger": [...],
    "customers": [...],
    "reservations": [...],
    "supplierRequests": [...],
    "payments": [...],
    "invoices": [...],
    "financialAccounts": [...],
    "cashMovements": [...],
    "exchangeRates": [...],
    "refunds": [...],
    "expenses": [...],
    "attachments": [...],
    "notifications": [...],
    "auditLogs": [...],
    "systemSettings": [...],
    "idempotencyRecords": [...]
  },
  "relationships": {
    "referentialIntegrityVerified": true,
    "foreignKeyGraphHash": "c89a74...e910"
  },
  "attachments": [
    {
      "id": "ATT-001",
      "fileName": "contract_supplier_a.pdf",
      "mimeType": "application/pdf",
      "sizeBytes": 45210,
      "base64Data": "JVBERi0xLj...=="
    }
  ],
  "manifest": {
    "recordCounts": {
      "hotels": 5,
      "contracts": 12,
      "reservations": 140,
      "payments": 230
    },
    "checksum": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  },
  "integrityMetadata": {
    "algorithm": "SHA-256",
    "hash": "a591a6d40bf420404a011733cfb7b190d62c65bf0bcda32b57b277d9ad9f146e"
  },
  "encryptionMetadata": {
    "isEncrypted": true,
    "algorithm": "AES-256-GCM",
    "kdf": "PBKDF2WithHmacSHA256",
    "iterations": 100000,
    "salt": "4f9a12b801...",
    "iv": "a12c4d90...",
    "authTag": "e91a4b..."
  }
}
```

### 3.2 فحص السلامة والتوافقية والاستبعاد الآمن:
1. **التحقق من العلاقات المرجعية (Referential Integrity Check)**: التأكد من أن كل `contractId` في الحجوزات يشير إلى عقد موجود، وكل `customerId` يشير إلى زبون معرف.
2. **التعامل مع النسخ القديمة وتحديث المخطط**: في حال استيراد نسخة تحتوي `schemaVersion: 1` والتطبيق في `schemaVersion: 2`، يتم تشغيل محرك الترقية التلقائي `migrateSnapshot(snapshot, fromVersion, toVersion)`.
3. **رفض النسخ غير المتوافقة دون المساس بالبيانات الحالية**: إذا فشل فحص البنية أو كلمة المرور أو السلامة، ترفض العملية فوراً ويُعرض تقرير بأسباب الرفض دون أي تعديل على قاعدة البيانات الحالية.

---

## 4. المحور الثالث: التشفير والأمن (Security & Encryption Architecture)

### 4.1 خوارزميات التشفير واشتقاق المفاتيح

```
[كلمة مرور المستخدم / Passphrase] ──► [PBKDF2: 100,000 Iterations + Unique Salt]
                                                      │
                                                      ▼
                                       [مفتاح التشفير 256-bit AES Key]
                                                      │
                                                      ▼
[بيانات النسخة الاحتياطية .irmbak] ──► [AES-256-GCM Encryption + Unique 12-byte IV]
                                                      │
                                                      ▼
                                    [ملف مشفر + Auth Tag (16-byte)]
```

- **تشفير المحتوى**: استخدام **AES-256-GCM** يضمن التشفير التام (Confidentiality) واكتشاف التلاعب بالبيانات (Authenticity Tag 128-bit) دون الحاجة إلى طبقة HMAC إضافية مستقلا، حيث إن خوارزمية AES-GCM توفر توقيعاً شاملاً عبر GHASH.
- **اشتقاق المفتاح (Key Derivation)**: خوارزمية **PBKDF2** مع `HMAC-SHA256` بـ **100,000 جولة (Iterations)** مع `Salt` عشوائي بحجم 16-byte لكل عملية نسخ احتياطي على حدة.
- **إدارة IV/Nonce**: اختيار `IV` عشوائي فريد بحجم 12-byte لكل ملف مشفر لتجنب هجمات Replay Attacks أو Key Reuse.

### 4.2 نموذج التهديد والحماية الأمني (Threat Model & Key Protection)
1. **النسخ التخزينية المحلية والأونلاين**: تُشفر النسخ الاحتياطية قبل رفعها إلى Google Drive بكلمة مرور مشتقة، مما يمنع حتى خوادم Google من الاطلاع على بيانات الزبائن.
2. **حماية الأسرار والرموز**: يمنع منعاً باتاً طباعة كلمات المرور أو المفاتيح أو الرموز المشفرة في سجلات النظام (Console Logs) أو تخزينها كمتغيرات نصية ثابتة في كود المصدر.

---

## 5. المحور الرابع: بروتوكول الاستعادة الآمنة (Secure Restore Protocol)

### 5.1 خطوات الاستعادة الـ 14 الإلزامية:

```
 [1. رفع/اختيار ملف .irmbak]
          │
          ▼
 [2. قراءة الترويسة وبنية الملف]
          │
          ▼
 [3. فحص هل الملف مشفر؟] ── (نعم) ──► [4. طلب كلمة المرور وفك تشفير AES-256-GCM]
          │                                           │
       (لا) ──────────────────────────────────────────┘
          │
          ▼
 [5. فحص تجزئة السلامة SHA-256 & Auth Tag]
          │
          ▼
 [6. التحقق من توافق المخطط Schema & App Version]
          │
          ▼
 [7. فحص اكتمال العلاقات المرجعية Referential Integrity Graph]
          │
          ▼
 [8. إنشاء لقطة أمان وقائية حقيقية من البيانات الحالية: BKP-SAFETY-TIMESTAMP]
          │
          ▼
 [9. تجهيز البيانات المستعادة في مساحة مؤقتة Staging Environment]
          │
          ▼
 [10. إيقاف المعاملات الحالية وتفريغ السجلات القديمة بحذر]
          │
          ▼
 [11. كتابة البيانات المستعادة داخل دالة معاملة ذرية All-or-Nothing]
          │
          ▼
 [12. إجراء فحص السلامة بعد الاستعادة Post-Restore Integrity Check]
          │
     ├── (فشل) ──► [14. تراجع تلقائي ROLLBACK وتطبيق لقطة BKP-SAFETY-TIMESTAMP]
     │
     └── (نجاح)
          │
          ▼
 [13. تسجيل العملية في سجل التدقيق Audit Log + حذف لقطة الأمان المؤقتة]
```

### 5.2 الاختلافات التقنية بين IndexedDB و SQLite Native:
- **في IndexedDB**: يتم إنشاء قاعدة بيانات مؤقتة `IRM_PRO_STAGING_DB` وتعبئتها واختبار سلامتها، ثم مبادلتها مع `IRM_PRO_OFFLINE_DB` بطريقة ذرية.
- **في SQLite Native**: يتم تنفيذ الاستعادة في ملف محلي مؤقت `staging.db` ثم استخدام `VACUUM INTO` أو استبدال الملف بعد إغلاق اتصال قاعدة البيانات الحالية لضمان استقرار الملف.

---

## 6. المحور الخامس: إدارة النسخ المحلية و Google Drive والجدولة الدورية

### 6.1 دورة حياة النسخ الاحتياطي السحابي عبر Google Drive
- **المصادقة المشفرة (OAuth 2.0 with PKCE)**: استخدام النمط المعزز أمنياً دون الحاجة لمكونات خادم واسطة.
- **المجلد المخصص التابع للتطبيق (`appDataFolder`)**: حفظ النسخ في مساحة التخزين الخاصة بالتطبيق `drive.appdata` لعدم التداخل مع ملفات المستخدم الأخرى في Google Drive.
- **معالجة انقطاع الشبكة**: السحابة خيار إضافي، وإذا انقطع الاتصال تظل النسخ المحلية مستمرة ومتاحة 100%.

### 6.2 الميزة الجديدة المضافة: جدولة النسخ الاحتياطي التلقائي الدوري (Background Periodic Auto-Backup)
بناءً على التوجيه الجديد في الطلب، يتم إضافة الخيار التالي في صفحة الإعدادات:

#### المواصفات الفنية للجدولة التلقائية الدوريّة:
1. **موقع الخيار**: صفحة الإعدادات -> قسم النسخ الاحتياطي والأمان -> "تفعيل الجدولة التلقائية الدوريّة للنسخ الاحتياطي" (Background Periodic Auto-Backup).
2. **شرط الإجراء للجلسة الواحدة**:
   - التطبيق يتتبع وجود تغييرات أو تعديلات على البيانات (Data Mutations Counter).
   - عند اكتشاف أي تعديل على قاعدة البيانات، وقبل إغلاق الجلسة أو دورياً كل ساعة، يقوم محرك الجدولة في الخلفية بإنشاء نسخة احتياطية مشفرة ورفعها إلى Google Drive تلقائياً دون إزعاج المستخدم.
   - ضمان إجراء نسخة احتياطية **واحدة على الأقل في الجلسة الواحدة** طالما تحققت شرط وجود تعديلات جديدة ووجود اتصال شبكي مصرح به.

```
 [بدء الجلسة / تغيير البيانات] ──► [تسجيل تعديل البيانات: DataMutations > 0]
                                                  │
                                                  ▼
[التحقق من تفعيل الجدولة الدوريّة في الإعدادات + الاتصال بـ Google Drive]
                                                  │
                                                  ▼
 [إنشاء نسخة مشفرة .irmbak رفيعة الكفاءة ──► رفعها إلى appDataFolder]
                                                  │
                                                  ▼
                   [تحديث سجل الجدولة: LastAutoBackupAt = ISO_TIMESTAMP]
```

### 6.3 سياسة الاحتفاظ الإلزامية (Retention Policy):
- **النافذة الزمنية**: الاحتفاظ بالنسخ لآخر 10 أيام فقط.
- **قاعدة الحماية المطلقة (`PERMANENT_LATEST`)**: أحدث نسخة ناجحة لا تُحذف أبداً حتى تتوفر نسخة أحدث تم إنشاء رفعها واختبار سلامتها بنجاح.
- **تطبيق الحذف الإيجابي**: لا يتم حذف النسخ القديمة إلا بعد اكتمال رفع وفحص النسخة الجديدة كلياً.

---

## 7. المحور السادس: جرد بيانات IRM Pro الشامل وتوليد العلاقات

تم استخراج جرد السجلات والكيانات الفعلية الـ 25 المعتمدة في كود مشروع IRM Pro (`src/types/irm.ts`) لضمان عدم استثناء أي عنصر أثناء النسخ والاستعادة:

| الكيان / Table | الحقول الرئيسية والتفاصيل | العلاقات المرجعية والتبعية |
| :--- | :--- | :--- |
| **BusinessProfile** | tradeNameAr, logoDataUrl, defaultCurrency, taxNumber | الملف التعريفي الرئيسي للمؤسسة |
| **User** | username, roleId, pinHash, pinSalt, isActive | ترتبط بـ Role عبر `roleId` |
| **Role & Permission** | nameAr, permissions[] | صلاحيات الوصول والنظام |
| **Hotel** | code, nameAr, roomTypes[], defaultCheckInTime | ترتبط بـ RoomTypes و Supplier |
| **Supplier** | tradeName, defaultCurrency, paymentTerms | ترتبط بـ Hotels عبر `SupplierHotel` |
| **Contract** | contractNumber, allocations[], seasonalRates[], dateRules[] | ترتبط بـ Hotel & Supplier |
| **InventoryLedger** | contractId, roomTypeId, nightDate, quantityDelta | حركات المخزون والمصادقات |
| **Customer** | code, type (INDIVIDUAL/TRAVEL_AGENCY), creditLimit | الزبائن ووكالات السفر |
| **CustomerReservation** | reservationNumber, checkIn, checkOut, rooms[], status | حجز الزبون وعلاقات الغرف والمالية |
| **SupplierBookingRequest** | requestNumber, customerReservationId, supplierQuotedTotal | طلبات الحجز الموجهة للموردين |
| **Payment** | referenceNumber, amount, direction, financialAccountId | ترتبط بـ Reservation / Invoice / Account |
| **Invoice** | invoiceNumber, issueDate, totalAmount, status | فواتير الحجوزات |
| **SupplierAccountTransaction** | supplierId, debit, credit, reservationId | كشف حساب المورد |
| **CustomerAccountTransaction** | customerId, debit, credit, reservationId | كشف حساب الزبون |
| **FinancialAccount** | nameAr, accountType (CASH/BANK), currentBalance | الخزائن والحسابات البنكية |
| **CashMovement** | referenceNumber, movementType, accountId | حركات المقبوضات والمصروفات |
| **ExchangeRate** | fromCurrency, toCurrency, rate, effectiveDate | أسعار الصرف التاريخية |
| **Refund** | referenceNumber, amount, reservationId, partyId | استرداد المبالغ والمالية |
| **Expense** | category, description, amount, accountId | المصروفات الإدارية والتشغيلية |
| **Attachment** | fileName, mimeType, sizeBytes, base64Data | المستندات والمرفقات الرسمية |
| **NotificationItem** | type, severity, messageAr, isRead | الإشعارات والتنبيهات المجدولة |
| **AuditLog** | actionType, entityName, entityId, previousValue, newValue | سجل التغيرات والتدقيق الجنائي |
| **SystemSetting** | key, value, updatedAt | إعدادات النظام وتفضيلات النسخ |
| **IdempotencyRecord** | idempotencyKey, operationType, outcomeStatus | سجل التكرار والأمان المالي |
| **HistoricalSnapshots** | HistoricalContractSnapshot, HistoricalReservationSnapshot | اللقطات التاريخية الثابتة لعقود وحجوزات الماضي |

---

## 8. المحور السابع: خطة التنفيذ المرحلية (Phase Implementation Plan)

تم تقسيم التنفيذ إلى 9 مراحل مستقلة متسلسلة، تضمن عدم توقف أي ميزة أو فقدان أي بيانات:

```
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase A: Data Inventory & Storage Path Mapping Documentation           │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase B: Unified Storage Layer Abstraction Implementation               │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase C: Standard `.irmbak` Format & Encapsulation Engine Implementation │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase D: Encryption (AES-256-GCM / PBKDF2) & Key Management            │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase E: Secure 14-Step Restore Protocol & Safety Snapshots             │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase F: Local Backup Management & Retention Engine (10-Day Policy)     │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase G: Google Drive Integration & Periodic Auto-Backup Background Engine│
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase H: Settings UI Component Upgrade (Periodic Backup Toggle)         │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase I: Cross-Platform Comprehensive Acceptance & Regression Testing   │
└─────────────────────────────────────────────────────────────────────────┘
```

### تفاصيل كل مرحلة:

#### المرحلة A: توثيق جرد البيانات وتحديد مسارات التخزين
- **الملفات المتأثرة**: `DATA_MODEL.md` و وثائق المعمارية.
- **الاعتماديات**: لا يوجد.
- **شروط الانتقال**: مراجعة شاملة لجميع الكيانات الـ 25.

#### المرحلة B: تنفيذ طبقة التخزين الموحدة (Unified Storage Layer)
- **الملفات المتأثرة**: `src/database/unifiedStorageEngine.ts`, `src/database/drivers/*`.
- **التغييرات**: إنشاء واجهة مجردة وتكييف المحركات المحلية دون كسر أي واجهة سابقة.
- **الاختبارات**: اختبار الكتابة والقراءة والمعاملات الذرية.

#### المرحلة C: تنفيذ محرك صيغة `.irmbak` الموحدة
- **الملفات المتأثرة**: `src/services/backupFormatEngine.ts`.
- **التغييرات**: تحويل السجلات والمرفقات إلى صيغة قياسية موحدة.
- **الاختبارات**: التصدير والاستيراد التجريبي بين المتصفح والصيغ القياسية.

#### المرحلة D: التشفير وإدارة المفاتيح (AES-256-GCM)
- **الملفات المتأثرة**: `src/utils/cryptoUtils.ts`.
- **التغييرات**: إضافة دعم تشفير PBKDF2 و AES-256-GCM باستخدام Web Crypto API المتوافقة عبر جميع المنصات.
- **الاختبارات**: التشفير وفك التشفير والتأكد من رفض كلمة المرور الخاطئة.

#### المرحلة E: تنفيذ بروتوكول الاستعادة الآمنة الـ 14
- **الملفات المتأثرة**: `src/services/restoreService.ts`.
- **التغييرات**: بناء آلية الاستعادة مع إنشاء لقطة الأمان الوقائية `BKP-SAFETY-TIMESTAMP`.
- **الاختبارات**: اختبار محاكاة خطأ أثناء الاستعادة والتأكد من التراجع التلقائي (Rollback).

#### المرحلة F: إدارة النسخ المحلية وسياسة الاحتفاظ (10 أيام)
- **الملفات المتأثرة**: `src/services/retentionService.ts`.
- **التغييرات**: خوارزمية الحذف المبرمج مع حماية `PERMANENT_LATEST`.
- **الاختبارات**: محاكاة نسخ قديمة والتأكد من عدم حذف النسخة الأخيرة.

#### المرحلة G: تكامل Google Drive ومحرك الجدولة التلقائية الدوريّة
- **الملفات المتأثرة**: `src/services/googleDriveService.ts`, `src/services/autoBackupScheduler.ts`.
- **التغييرات**: دمج PKCE OAuth وتطوير محرك التتبع الدوري في الخلفية بـ Data Mutations Counter.
- **الاختبارات**: اختبار الجدولة في الخلفية عند التعديل والتأكد من رفع نسخة واحدة على الأقل بالجلسة.

#### المرحلة H: تحديث واجهة الإعدادات (Settings UI)
- **الملفات المتأثرة**: `src/components/settings/BackupSettingsSection.tsx`.
- **التغييرات**: إضافة خيار التبديل للجدولة التلقائية الدوريّة وتوضيح حالة الاتصال وسجل النسخ.
- **الاختبارات**: اختبار استجابة UI للتفعيل والإيقاف.

#### المرحلة I: اختبارات القبول الشاملة وتأكيد الأمان الفردي
- **الملفات المتأثرة**: تقارير الاختبار والاختبارات التراجعية.
- **التغييرات**: عدم تعديل الكود، إجراء اختبارات عملية مكثفة.

---

## 9. المحور الثامن: مصفوفة اختبارات القبول الإلزامية (Mandatory Acceptance Test Matrix)

| رقم الاختبار | اسم الاختبار | الوصف والخطوات | النتيجة المتوقعة |
| :--- | :--- | :--- | :--- |
| **TEST-01** | استمرار البيانات عند إعادة تشغيل التطبيق (Web) | حفظ حجز جديد وإغلاق المتصفح وإعادة فتحه | استرجاع كافة حقول الحجز بنسبة 100% |
| **TEST-02** | استمرار البيانات على أندرويد النيتف | حفظ قيود مالية وإعادة تشغيل التطبيق في البيئة النيتف | بقاء البيانات واستقرار قاعدة SQLite |
| **TEST-03** | إنتاج ملف `.irmbak` قياسي | تصدير نسخة احتياطية من التطبيق | إنتاج ملف يحتوي الترويسة و المانيفست المشفر |
| **TEST-04** | التشفير بكلمة المرور وحمايتها | تشفير نسخة بكلمة مرور ومحاولة فتحها بكلمة خاطئة | رفض الفتح فوراً مع ظهور تنبيه أمان واضح |
| **TEST-05** | بروتوكول الاستعادة الآمن وتراجع الأخطاء | محاكاة انقطاع أثناء الاستعادة | التراجع التلقائي إلى `BKP-SAFETY-TIMESTAMP` دون فقدان بيانات |
| **TEST-06** | تطبيق سياسة الاحتفاظ (10 أيام) | إنشاء 12 نسخة قديمة وتشغيل محرك التنظيف | الاحتفاظ بآخر 10 أيام + حماية `PERMANENT_LATEST` |
| **TEST-07** | الجدولة التلقائية الدوريّة لـ Google Drive | تفعيل الجدولة في الإعدادات وإجراء تعديل | إنشاء ورفع نسخة احتياطية مشفرة تلقائياً للجلسة |
| **TEST-08** | الفحص الأمني السلوكي (`SOUL.md`) | فحص أي اتصالات خارجية غير مصرح بها | النتيجة: ZERO Cloud Servers ، العمل 100% محلي |

---

## الإجابة الملزمة قانونياً ومعمارياً وفق دستور `SOUL.md`:

> **هل هذا الكود يتصل بأي خادم؟**  
> **الجواب القطعي: لا.**  
> بنية IRM Pro المصممة في هذا المخطط تنفذ نمط **Offline-First النقي بنسبة 100%**. لا توجد أي اتصالات بخوادم سحابية أو قواعد بيانات مملوكة للمطور، والاتصال الخارجي الوحيد المسموح به هو التكامل الاختياري المشفر الذي يفعّله المستخدم بنفسه لحسابه الشخصي في Google Drive.

---
**تاريخ الإصدار والاعتماد:** 2026-11-07  
**فريق الهندسة المعمارية للنظم:** Senior Systems Architect & Lead Software Engineer for IRM Pro
