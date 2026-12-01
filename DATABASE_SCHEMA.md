# IRM — LOCAL SQLITE DATABASE SCHEMA & TRANSACTION SPECIFICATION (DATABASE_SCHEMA.md)
**تطبيق مدير الحجوزات الفردية IRM (Individual Reservations Manager)**
**الإصدار:** 1.0.0 Database Schema · **تاريخ الاعتماد:** نوفمبر 2026

---

## 1. التهيئات العامة لمحرك SQLite (Database Engine Initialization)

```sql
-- تفعيل وضع الكتابة المسبقة للسجلات لضمان سرعة المعاملات وسلامة البيانات عند الانقطاع
PRAGMA journal_mode = WAL;

-- تفعيل فحص المفاتيح الأجنبية لضمان التكامل المرجعي الصارم
PRAGMA foreign_keys = ON;

-- تعيين المهلة الزمنية لانتظار أقفال التزامن قبل إرجاع الخطأ (5000 ميلي ثانية)
PRAGMA busy_timeout = 5000;

-- فرض ترميز المحارف العالمي الموحد UTF-8
PRAGMA encoding = "UTF-8";
```

---

## 2. جداول قاعدة البيانات ومفاتيحها وفهارسها (Tables, Keys & Indices)

### 2.1 جدول الفنادق (`hotels`)
```sql
CREATE TABLE IF NOT EXISTS hotels (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    city TEXT NOT NULL,
    district TEXT NOT NULL,
    stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
    address TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    data_source TEXT NOT NULL DEFAULT 'PRODUCTION' CHECK (data_source IN ('SEED', 'PRODUCTION')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hotels_city ON hotels(city);
CREATE INDEX IF NOT EXISTS idx_hotels_is_active ON hotels(is_active);
```

### 2.2 جدول فئات الغرف (`room_types`)
```sql
CREATE TABLE IF NOT EXISTS room_types (
    id TEXT PRIMARY KEY,
    hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE RESTRICT,
    code TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    name_en TEXT NOT NULL,
    occupancy INTEGER NOT NULL CHECK (occupancy >= 1),
    is_active INTEGER NOT NULL DEFAULT 1,
    UNIQUE(hotel_id, code)
);
CREATE INDEX IF NOT EXISTS idx_room_types_hotel_id ON room_types(hotel_id);
```

### 2.3 جدول الموردين الفندقيين (`suppliers`)
```sql
CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    trade_name TEXT NOT NULL,
    legal_name TEXT NOT NULL,
    contact_person TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    address TEXT NOT NULL,
    country TEXT NOT NULL,
    default_currency TEXT NOT NULL CHECK (default_currency IN ('SAR', 'MAD')),
    payment_terms TEXT NOT NULL,
    cancellation_policy TEXT NOT NULL,
    request_method TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    data_source TEXT NOT NULL DEFAULT 'PRODUCTION' CHECK (data_source IN ('SEED', 'PRODUCTION')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_suppliers_is_active ON suppliers(is_active);
```

### 2.4 جدول ربط الموردين بالفنادق (`supplier_hotels`)
```sql
CREATE TABLE IF NOT EXISTS supplier_hotels (
    supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE RESTRICT,
    PRIMARY KEY (supplier_id, hotel_id)
);
```

### 2.5 جدول عقود التوريد الفندقي (`contracts`)
```sql
CREATE TABLE IF NOT EXISTS contracts (
    id TEXT PRIMARY KEY,
    contract_number TEXT NOT NULL UNIQUE,
    hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE RESTRICT,
    supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    currency TEXT NOT NULL CHECK (currency IN ('SAR', 'MAD')),
    payment_terms TEXT NOT NULL,
    cancellation_policy TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('DRAFT', 'ACTIVE', 'EXPIRED', 'TERMINATED')),
    notes TEXT,
    historical_snapshot_json TEXT,
    data_source TEXT NOT NULL DEFAULT 'PRODUCTION' CHECK (data_source IN ('SEED', 'PRODUCTION')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contracts_supplier ON contracts(supplier_id);
CREATE INDEX IF NOT EXISTS idx_contracts_hotel ON contracts(hotel_id);
CREATE INDEX IF NOT EXISTS idx_contracts_dates ON contracts(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(status);
```

### 2.6 جدول مخصصات العقد لكل فئة غرفة (`contract_allocations`)
```sql
CREATE TABLE IF NOT EXISTS contract_allocations (
    id TEXT PRIMARY KEY,
    contract_id TEXT NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
    room_type_id TEXT NOT NULL REFERENCES room_types(id) ON DELETE RESTRICT,
    contracted_rooms_count INTEGER NOT NULL CHECK (contracted_rooms_count >= 0),
    buy_rate_per_night_cents INTEGER NOT NULL CHECK (buy_rate_per_night_cents >= 0),
    UNIQUE(contract_id, room_type_id)
);
CREATE INDEX IF NOT EXISTS idx_allocations_contract ON contract_allocations(contract_id);
```

### 2.7 جدول العملاء ووكالات الأسفار (`customers`)
```sql
CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL CHECK (type IN ('INDIVIDUAL', 'TRAVEL_AGENCY')),
    full_name TEXT NOT NULL,
    trade_name TEXT NOT NULL,
    contact_person TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    country TEXT NOT NULL,
    city TEXT NOT NULL,
    preferred_currency TEXT NOT NULL CHECK (preferred_currency IN ('SAR', 'MAD')),
    payment_terms TEXT NOT NULL,
    credit_limit_cents INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    data_source TEXT NOT NULL DEFAULT 'PRODUCTION' CHECK (data_source IN ('SEED', 'PRODUCTION')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_customers_type ON customers(type);
CREATE INDEX IF NOT EXISTS idx_customers_is_active ON customers(is_active);
```

### 2.8 جدول حجوزات العملاء (`customer_reservations`)
```sql
CREATE TABLE IF NOT EXISTS customer_reservations (
    id TEXT PRIMARY KEY,
    reservation_number TEXT NOT NULL UNIQUE,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE RESTRICT,
    supply_type TEXT NOT NULL CHECK (supply_type IN ('CONTRACT', 'ON_REQUEST')),
    contract_id TEXT REFERENCES contracts(id) ON DELETE RESTRICT,
    supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    check_in TEXT NOT NULL,
    check_out TEXT NOT NULL,
    nights_count INTEGER NOT NULL CHECK (nights_count >= 1),
    lead_guest_name TEXT NOT NULL,
    guests_count INTEGER NOT NULL CHECK (guests_count >= 1),
    currency TEXT NOT NULL CHECK (currency IN ('SAR', 'MAD')),
    exchange_rate_to_sar REAL NOT NULL DEFAULT 1.0,
    total_sell_amount_cents INTEGER NOT NULL CHECK (total_sell_amount_cents >= 0),
    total_supply_cost_cents INTEGER NOT NULL CHECK (total_supply_cost_cents >= 0),
    paid_amount_cents INTEGER NOT NULL DEFAULT 0,
    remaining_balance_cents INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('DRAFT', 'REQUEST', 'TENTATIVE', 'CONFIRMED', 'CANCELLED', 'REJECTED', 'MODIFIED')),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERPAID', 'REFUNDED')),
    operational_status TEXT NOT NULL CHECK (operational_status IN ('PENDING_CHECK_IN', 'IN_HOUSE', 'CHECKED_OUT', 'NO_SHOW')),
    supplier_confirmation_number TEXT NOT NULL DEFAULT '',
    hold_expires_at TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    historical_snapshot_json TEXT,
    data_source TEXT NOT NULL DEFAULT 'PRODUCTION' CHECK (data_source IN ('SEED', 'PRODUCTION')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_res_customer ON customer_reservations(customer_id);
CREATE INDEX IF NOT EXISTS idx_res_hotel ON customer_reservations(hotel_id);
CREATE INDEX IF NOT EXISTS idx_res_dates ON customer_reservations(check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_res_status ON customer_reservations(status);
CREATE INDEX IF NOT EXISTS idx_res_payment_status ON customer_reservations(payment_status);
CREATE INDEX IF NOT EXISTS idx_res_operational_status ON customer_reservations(operational_status);
```

### 2.9 جدول محاولات وعروض التوريد عند الطلب (`supplier_booking_requests`)
```sql
CREATE TABLE IF NOT EXISTS supplier_booking_requests (
    id TEXT PRIMARY KEY,
    request_number TEXT NOT NULL UNIQUE,
    reservation_id TEXT NOT NULL REFERENCES customer_reservations(id) ON DELETE CASCADE,
    supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE RESTRICT,
    quoted_buy_rate_cents INTEGER NOT NULL CHECK (quoted_buy_rate_cents >= 0),
    quoted_currency TEXT NOT NULL CHECK (quoted_currency IN ('SAR', 'MAD')),
    quoted_total_cost_cents INTEGER NOT NULL CHECK (quoted_total_cost_cents >= 0),
    payment_terms TEXT NOT NULL,
    cancellation_policy TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED')),
    offer_expires_at TEXT NOT NULL,
    supplier_confirmation_number TEXT,
    data_source TEXT NOT NULL DEFAULT 'PRODUCTION' CHECK (data_source IN ('SEED', 'PRODUCTION')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sbr_reservation ON supplier_booking_requests(reservation_id);
CREATE INDEX IF NOT EXISTS idx_sbr_supplier ON supplier_booking_requests(supplier_id);
CREATE INDEX IF NOT EXISTS idx_sbr_status ON supplier_booking_requests(status);
```

### 2.10 جدول دفتر حركات المخزون الذري (`inventory_ledger`)
```sql
CREATE TABLE IF NOT EXISTS inventory_ledger (
    id TEXT PRIMARY KEY,
    contract_id TEXT NOT NULL REFERENCES contracts(id) ON DELETE RESTRICT,
    hotel_id TEXT NOT NULL REFERENCES hotels(id) ON DELETE RESTRICT,
    room_type_id TEXT NOT NULL REFERENCES room_types(id) ON DELETE RESTRICT,
    night_date TEXT NOT NULL,
    movement_type TEXT NOT NULL CHECK (movement_type IN (
        'CONTRACT_ALLOCATE', 'HOLD_RESERVE', 'CONFIRM_SALE', 'CANCEL_RELEASE', 
        'EXPIRE_RELEASE', 'MANUAL_BLOCK', 'MANUAL_RELEASE', 'CONTRACT_QTY_ADJUST', 'APPROVED_ERROR_CORRECTION'
    )),
    quantity_delta INTEGER NOT NULL,
    reference_reservation_id TEXT,
    reason TEXT NOT NULL,
    performed_by TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inv_ledger_cell ON inventory_ledger(contract_id, room_type_id, night_date);
CREATE INDEX IF NOT EXISTS idx_inv_ledger_res ON inventory_ledger(reference_reservation_id);
```

### 2.11 جدول المدفوعات وإيصالات السداد 1:1 (`payments` & `payment_receipts`)
```sql
CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    reference_number TEXT NOT NULL UNIQUE,
    reservation_id TEXT NOT NULL REFERENCES customer_reservations(id) ON DELETE RESTRICT,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    account_id TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    currency TEXT NOT NULL CHECK (currency IN ('SAR', 'MAD')),
    payment_method TEXT NOT NULL,
    receipt_id TEXT UNIQUE,
    idempotency_key TEXT UNIQUE,
    data_source TEXT NOT NULL DEFAULT 'PRODUCTION' CHECK (data_source IN ('SEED', 'PRODUCTION')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_receipts (
    id TEXT PRIMARY KEY,
    receipt_number TEXT NOT NULL UNIQUE,
    payment_id TEXT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE RESTRICT,
    issued_at TEXT NOT NULL,
    issued_by TEXT NOT NULL,
    notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_payments_res ON payments(reservation_id);
CREATE INDEX IF NOT EXISTS idx_payments_cust ON payments(customer_id);
```

### 2.12 جداول الحسابات والقيود المالية (`customer_transactions` & `supplier_transactions`)
```sql
CREATE TABLE IF NOT EXISTS customer_transactions (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    date TEXT NOT NULL,
    reference_number TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('BOOKING_INVOICE', 'COLLECTION', 'REFUND', 'ADJUSTMENT')),
    description TEXT NOT NULL,
    debit_cents INTEGER NOT NULL DEFAULT 0,
    credit_cents INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL CHECK (currency IN ('SAR', 'MAD')),
    exchange_rate_to_sar REAL NOT NULL DEFAULT 1.0,
    reservation_id TEXT REFERENCES customer_reservations(id)
);
CREATE INDEX IF NOT EXISTS idx_ctx_cust ON customer_transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_ctx_date ON customer_transactions(date);

CREATE TABLE IF NOT EXISTS supplier_transactions (
    id TEXT PRIMARY KEY,
    supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    date TEXT NOT NULL,
    reference_number TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('SUPPLY_CHARGE', 'DISBURSEMENT', 'REFUND_REVERSAL', 'ADJUSTMENT')),
    description TEXT NOT NULL,
    debit_cents INTEGER NOT NULL DEFAULT 0,
    credit_cents INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL CHECK (currency IN ('SAR', 'MAD')),
    exchange_rate_to_sar REAL NOT NULL DEFAULT 1.0,
    reservation_id TEXT REFERENCES customer_reservations(id)
);
CREATE INDEX IF NOT EXISTS idx_stx_sup ON supplier_transactions(supplier_id);
CREATE INDEX IF NOT EXISTS idx_stx_date ON supplier_transactions(date);
```

### 2.13 جدول منع التكرار وسجل التدقيق الإلحاقي (`idempotency_records` & `audit_log`)
```sql
CREATE TABLE IF NOT EXISTS idempotency_records (
    key TEXT PRIMARY KEY,
    operation_type TEXT NOT NULL,
    payload_fingerprint TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PROCESSING', 'COMPLETED', 'FAILED')),
    response_payload_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    user_name TEXT NOT NULL,
    action_type TEXT NOT NULL,
    entity_name TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    previous_value TEXT,
    new_value TEXT,
    reason TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity_name, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log(timestamp);
```

---

## 3. محرك النسخ الاحتياطي الخام (Raw VACUUM INTO Backup Specification)

1. يتم أخذ لقطة فورية من قاعدة البيانات باستخدام أمر:
   ```sql
   VACUUM INTO 'backup.db';
   ```
2. يتم قراءة الملف الثنائي الناتج وحساب بصمة التشفير:
   ```ts
   const sha256 = crypto.subtle.digest('SHA-256', buffer);
   ```
3. يتم إنشاء بيان النسخ الاحتياطي `manifest.json`:
   ```json
   {
     "backupId": "BKP-20261107-133000",
     "createdAt": "2026-11-07T13:30:00Z",
     "databaseFileName": "backup.db",
     "sizeBytes": 204800,
     "sha256Checksum": "a1b2c3d4...",
     "version": "1.0.0",
     "journalMode": "WAL"
   }
   ```
4. يُرفع الملفان مباشرة دون وسيط إلى مجلد `appDataFolder` الخاص بالمستخدم على Google Drive.
