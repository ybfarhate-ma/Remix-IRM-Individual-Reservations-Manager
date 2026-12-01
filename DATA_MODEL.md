# IRM — DATA MODEL & ENTITY SPECIFICATION (DATA_MODEL.md)
**تطبيق مدير الحجوزات الفردية IRM (Individual Reservations Manager)**
**الإصدار:** 1.0.0 Production Data Architecture · **تاريخ الاعتماد:** نوفمبر 2026

---

## 1. الكيانات الأساسية (Core Entities)

### 1.1 الفندق (Hotel)
- `id`: المعرف الفريد (مثال: `HTL-MAKKAH-01`).
- `code`: الرمز الداخلي للفندق (مثال: `HTL-MKH-01`).
- `nameAr`: الاسم الرسمي بالعربية.
- `nameEn`: الاسم بالإنجليزية.
- `city`: المدينة (مكة المكرمة، المدينة المنورة، جدة، الرباط، مراكش...).
- `district`: الحي أو المنطقة.
- `stars`: تصنيف النجوم (1 إلى 5 نجوم).
- `address`: العنوان التفصيلي.
- `phone`: هاتف التواصل.
- `email`: البريد الإلكتروني.
- `roomTypes`: مصفوفة أنواع الغرف التابعة للفندق (`RoomType[]`).
- `isActive`: مؤشر التفعيل التشغيلي (Soft Delete / Deactivation).
- `dataSource`: مصدر البيانات (`'SEED' | 'PRODUCTION'`).

### 1.2 نوع الغرفة (RoomType)
- `id`: معرف نوع الغرفة (مثال: `RM-RT-DBL`).
- `hotelId`: المعرف الأجنبي للفندق.
- `code`: كود الغرفة (`DBL`, `TRP`, `QUAD`, `STE`).
- `nameAr`: الاسم بالعربية (غرفة ثنائية، غرفة ثلاثية، جناح تنفيذي...).
- `nameEn`: الاسم بالإنجليزية.
- `occupancy`: الطاقة الاستيعابية القياسية للنزلاء.

### 1.3 المورد الفندقي (Supplier)
- `id`: المعرف الفريد للمورد.
- `code`: كود المورد الداخلي (مثال: `SUP-MKH-01`).
- `tradeName`: الاسم التجاري للمورد.
- `legalName`: الاسم النظامي/الشرعي للمورد.
- `contactPerson`: اسم مسؤول التوريد أو ضابط الاتصال.
- `phone`: رقم الهاتف أو الواتساب.
- `email`: البريد الإلكتروني المعتمد لطلبات الحجز.
- `address`: العنوان الجغرافي.
- `country`: دولة المورد.
- `defaultCurrency`: العملة الافتراضية للتعامل (`'SAR' | 'MAD'`).
- `paymentTerms`: شروط السداد (مثال: سداد كامل قبل الدخول بـ 7 أيام).
- `cancellationPolicy`: سياسة الإلغاء القياسية.
- `requestMethod`: وسيلة إرسال الطلبات (`'PORTAL' | 'EMAIL' | 'WHATSAPP' | 'PHONE' | 'WHATSAPP_EMAIL'`).
- `hotelIds`: مصفوفة الفنادق التي يقدمها هذا المورد (`string[]`).
- `isActive`: مؤشر التفعيل التجاري.
- `dataSource`: مصدر البيانات (`'SEED' | 'PRODUCTION'`).

### 1.4 عقد المخزون الفندقي (Contract)
- `id`: المعرف الفريد للعقد (مثال: `CON-2026-01`).
- `contractNumber`: رقم العقد المرجعي (مثال: `CNT-MKH-2026-001`).
- `hotelId`: معرف الفندق المرتبط.
- `supplierId`: معرف المورد صاحب العقد.
- `startDate`: تاريخ بداية سريان العقد (شامل) `YYYY-MM-DD`.
- `endDate`: تاريخ نهاية سريان العقد (شامل) `YYYY-MM-DD`.
- `currency`: عملة العقد (`'SAR' | 'MAD'`).
- `allocations`: مصفوفة الغرف المتعاقد عليها وأسعار الشراء لليلة (`ContractAllocation[]`).
- `paymentTerms`: شروط الدفع التعاقدية.
- `cancellationPolicy`: سياسة الإلغاء والغرامات.
- `status`: حالة العقد (`'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED'`).
- `notes`: ملاحظات تعاقدية.
- `historicalSnapshot`: لقطة تاريخية مجمدة لبيانات الفندق والمورد وقت توقيع العقد.
- `dataSource`: مصدر البيانات (`'SEED' | 'PRODUCTION'`).

### 1.5 حصة العقد (ContractAllocation)
- `id`: معرف الحصة.
- `roomTypeId`: معرف نوع الغرفة.
- `contractedRoomsCount`: عدد الغرف المحجوزة تعاقدياً لليلة الواحدة (Allotment).
- `buyRatePerNight`: سعر الشراء للغرفة في الليلة الواحدة.

### 1.6 العميل أو وكالة الأسفار (Customer)
- `id`: المعرف الفريد للعميل.
- `code`: كود العميل الداخلي (مثال: `CST-AGY-01`).
- `type`: نوع العميل (`'INDIVIDUAL' | 'TRAVEL_AGENCY'`).
- `fullName`: الاسم الكامل أو اسم الوكالة.
- `tradeName`: الاسم التجاري.
- `contactPerson`: ضابط الاتصال.
- `phone`: رقم الهاتف.
- `city`: المدينة.
- `preferredCurrency`: العملة المفضلة للفوترة (`'SAR' | 'MAD'`).
- `paymentTerms`: شروط السداد والائتمان.
- `creditLimit`: سقف الائتمان المالي المسموح.
- `isActive`: مؤشر التفعيل.
- `dataSource`: مصدر البيانات (`'SEED' | 'PRODUCTION'`).

### 1.7 حجز العميل (CustomerReservation)
- `id`: المعرف الفريد للحجز (مثال: `RES-2026-001`).
- `reservationNumber`: الرقم المرجعي الموحد (مثال: `IRM-2026-101`).
- `customerId`: معرف العميل صاحب الطلب.
- `hotelId`: معرف الفندق المطلوب.
- `supplyType`: نوع مصدر التوريد (`'CONTRACT' | 'ON_REQUEST'`).
- `contractId`: معرف العقد (في حال التوريد التعاقدي).
- `supplierId`: معرف المورد الفعلي لتنفيذ الحجز.
- `checkIn`: تاريخ الدخول `YYYY-MM-DD`.
- `checkOut`: تاريخ الخروج `YYYY-MM-DD`.
- `nightsCount`: عدد ليالي الإقامة الفعلي `[Check-in, Check-out)`.
- `leadGuestName`: اسم النزيل الرئيسي.
- `guestsCount`: إجمالي عدد النزلاء.
- `rooms`: مصفوفة تفاصيل الغرف المحجوزة (`ReservedRoom[]`).
- `currency`: عملة البيع والفوترة (`'SAR' | 'MAD'`).
- `exchangeRateToSAR`: سعر الصرف المعتمد وقت إنشاء الحجز.
- `totalSellAmount`: إجمالي سعر البيع للعميل.
- `totalSupplyCost`: إجمالي تكلفة التوريد من المورد.
- `paidAmount`: إجمالي المبالغ المسددة فعلياً من العميل.
- `remainingBalance`: الرصيد المتبقي على العميل.
- `status`: حالة دورة حياة الحجز (`CustomerReservationStatus`).
- `paymentStatus`: الحالة المالية المستقلة (`ReservationPaymentStatus`).
- `operationalStatus`: الحالة التشغيلية الفندقية (`OperationalStatus`).
- `supplierConfirmationNumber`: رقم تأكيد المورد الفندقي (HCN).
- `holdExpiresAt`: موعد انتهاء حجز المخزون المؤقت (للحالات `TENTATIVE`).
- `version`: رقم الإصدار للتحكم في التزامن المتفائل (OCC).
- `historicalSnapshot`: لقطة تاريخية مجمدة وقت تثبيت الحجز.
- `dataSource`: مصدر البيانات (`'SEED' | 'PRODUCTION'`).

### 1.8 طلب التوريد عند الطلب (SupplierBookingRequest)
- `id`: معرف محاولة التوريد (مثال: `SBR-2026-001`).
- `requestNumber`: رقم الطلب المرجعي (مثال: `SBR-MKH-01`).
- `reservationId`: معرف حجز العميل المرتبط (العلاقة 1 إلى N).
- `supplierId`: معرف المورد المستفسر منه.
- `hotelId`: معرف الفندق.
- `quotedBuyRatePerNight`: سعر الشراء المعروض للغرفة في الليلة.
- `quotedCurrency`: عملة عرض المورد (`'SAR' | 'MAD'`).
- `quotedTotalCost`: إجمالي تكلفة التوريد المعروضة.
- `paymentTerms`: شروط الدفع المحددة في العرض.
- `cancellationPolicy`: سياسة الإلغاء وغراماتها المحددة في العرض.
- `status`: حالة العرض (`'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED'`).
- `offerExpiresAt`: موعد انتهاء صلاحية العرض.
- `supplierConfirmationNumber`: رقم التأكيد الممنوح من المورد عند القبول.
- `dataSource`: مصدر البيانات (`'SEED' | 'PRODUCTION'`).

### 1.9 الدفعة المالية وإيصال السداد (Payment & PaymentReceipt)
- `Payment`:
  - `id`: معرف الدفعة.
  - `referenceNumber`: رقم مرجع السداد.
  - `reservationId`: الحجز المرتبط.
  - `customerId`: العميل القائم بالسداد.
  - `accountId`: الحساب المالي المودع به (صندوق نقدي أو بنك).
  - `amount`: المبلغ المدفوع بالعملة الأصلية.
  - `currency`: العملة (`'SAR' | 'MAD'`).
  - `paymentMethod`: طريقة الدفع (`'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD' | 'CHEQUE'`).
  - `receiptId`: معرف الإيصال الرسمي 1:1 المرتبط بالدفعة.
- `PaymentReceipt`:
  - `id`: معرف الإيصال (مثال: `RCPT-2026-001`).
  - `receiptNumber`: رقم الإيصال المتسلسل الرسمي.
  - `paymentId`: معرف الدفعة المقترنة فريداً (علاقة 1:1 صارمة).
  - `issuedAt`: تاريخ ووقت الإصدار.
  - `issuedBy`: الموظف أو المدير المصدر للإيصال.

### 1.10 حركة دفتر المخزون (InventoryLedgerEntry)
- `id`: المعرف الفريد للحركة.
- `contractId`: العقد المرتبط.
- `hotelId`: الفندق.
- `roomTypeId`: نوع الغرفة.
- `nightDate`: تاريخ الليلة الفردية `YYYY-MM-DD`.
- `movementType`: نوع الحركة (`'CONTRACT_ALLOCATE' | 'HOLD_RESERVE' | 'CONFIRM_SALE' | 'CANCEL_RELEASE' | 'EXPIRE_RELEASE' | 'MANUAL_BLOCK' | 'MANUAL_RELEASE' | 'CONTRACT_QTY_ADJUST' | 'APPROVED_ERROR_CORRECTION'`).
- `quantityDelta`: التغير في عدد الغرف المتاحة (سالب عند الخصم، موجب عند التحرير).
- `referenceReservationId`: الحجز المرتبط بالحركة.

---

## 2. آلات الحالات المعمارية (State Machines)

### 2.1 آلة حالات حجز العميل (Reservation Lifecycle State Machine)
```
  ┌─────────┐
  │  DRAFT  │ (مسودة طلب قيد الإعداد)
  └────┬────┘
       │
       ▼
  ┌─────────┐       موافقة مبدئية / توفر مخزون
  │ REQUEST │ ──────────────────────────────────────┐
  └────┬────┘                                       │
       │                                            │
       ▼                                            ▼
 ┌───────────┐   استكمال الدفعة + رقم تأكيد HCN   ┌───────────┐
 │ TENTATIVE │ ─────────────────────────────────► │ CONFIRMED │ (مؤكد ونهائي)
 └─────┬─────┘                                    └─────┬─────┘
       │                                                │
       │ انتهاء المهلة دون سداد                        │ طلب إلغاء معتمد
       ▼                                                ▼
 ┌───────────┐                                    ┌───────────┐
 │ EXPIRED   │                                    │ CANCELLED │
 └───────────┘                                    └───────────┘
```

### 2.2 آلة الحالة المالية المنفصلة تماماً (Financial Payment Status)
- `UNPAID`: الحجز غير مسدد (المبلغ المدفوع = 0.00).
- `PARTIALLY_PAID`: تم سداد جزء من قيمة الحجز (المبلغ المدفوع < إجمالي البيع).
- `PAID`: تم سداد قيمة الحجز بالكامل (المبلغ المدفوع = إجمالي البيع، المتبقي = 0.00).
- `OVERPAID`: تم سداد مبالغ تزيد عن قيمة الحجز (يُقيد الفائض كرصيد دائن للعميل).
- `REFUNDED`: تم رد المبالغ المسددة للعميل بموجب معاملة استرداد ذرية معتمدة.

### 2.3 آلة الحالة التشغيلية الفندقية (Operational Hotel Status)
- `PENDING_CHECK_IN`: الحجز مؤكد وفي انتظار تاريخ الوصول.
- `IN_HOUSE`: النزيل وصل واستلم الغرف وسجل دخوله الفعلي.
- `CHECKED_OUT`: النزيل أنهى إقامته وسجل خروجه رسمياً.
- `NO_SHOW`: النزيل لم يحضر في موعد الوصول المحدد دون إخطار إلغاء مسبق.
