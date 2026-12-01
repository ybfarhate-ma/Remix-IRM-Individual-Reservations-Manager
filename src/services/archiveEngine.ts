import type {
  ArchivableCandidateItem,
  ArchivableEntityType,
  ArchiveEligibilityEvaluation,
  ArchiveFilterCriteria,
  ArchivePermissionAction,
  ArchiveRecord,
  BulkArchivePreview,
  BulkArchiveTarget,
  CommissionPartner,
  CommissionRecord,
  CommissionRule,
  Customer,
  CustomerInvoice,
  CustomerReservation,
  Expense,
  Hotel,
  Role,
  SalesQuotation,
  Supplier,
  SupplierBookingRequest,
  SupplierInvoice,
  User,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';

const EPSILON = 0.01;

export const ARCHIVABLE_ENTITY_LABELS_AR: Record<ArchivableEntityType, string> = {
  RESERVATION: 'حجز عميل',
  CONTRACT: 'عقد توريد فندقي',
  SALES_QUOTATION: 'عرض سعر',
  SUPPLIER_REQUEST: 'طلب مورد',
  CUSTOMER_INVOICE: 'فاتورة عميل',
  SUPPLIER_INVOICE: 'فاتورة مورد',
  EXPENSE: 'مصروف',
  CUSTOMER: 'عميل / وكالة',
  SUPPLIER: 'مورد فندقي',
  HOTEL: 'فندق',
  COMMISSION_RECORD: 'سجل عمولة',
  COMMISSION_PARTNER: 'شريك عمولة',
  COMMISSION_RULE: 'قاعدة عمولة',
};

export const ARCHIVE_PERMISSION_CODES: Record<ArchivePermissionAction, string> = {
  VIEW: 'ARCHIVE_VIEW',
  ARCHIVE: 'ARCHIVE_RECORD',
  BULK_ARCHIVE: 'ARCHIVE_BULK',
  RESTORE: 'ARCHIVE_RESTORE',
  MANAGE_RETENTION: 'ARCHIVE_RETENTION_MANAGE',
};

const ACTIVE_RESERVATION_STATUSES = new Set(['REQUEST', 'TENTATIVE', 'CONFIRMED']);
const TERMINAL_RESERVATION_STATUSES = new Set(['COMPLETED', 'CANCELLED', 'NO_SHOW', 'REJECTED', 'EXPIRED']);

export function getArchiveEntityLabelAr(entityType: ArchivableEntityType): string {
  return ARCHIVABLE_ENTITY_LABELS_AR[entityType] || entityType;
}

/**
 * Pure granular RBAC evaluator for Archive Center & archive mutations.
 * Strictly checks explicit ARCHIVE_* permissions or ALL_MODULES.
 */
export function evaluateArchivePermissionPure(params: {
  user: User | undefined;
  roles: Role[];
  action: ArchivePermissionAction;
}): { allowed: boolean; reasonAr: string } {
  const { user, roles, action } = params;
  if (!user || !user.isActive) {
    return {
      allowed: false,
      reasonAr: 'المستخدم الحالي غير نشط أو غير مصرح له بالوصول إلى نظام الأرشفة.',
    };
  }
  const role = roles.find((r) => r.id === user.roleId);
  const perms = new Set(role?.permissions || []);
  const requiredCode = ARCHIVE_PERMISSION_CODES[action];

  if (perms.has('ALL_MODULES') || perms.has(requiredCode)) {
    return { allowed: true, reasonAr: 'مصرح بالعملية.' };
  }

  const actionNamesAr: Record<ArchivePermissionAction, string> = {
    VIEW: 'عرض الأرشيف والسجلات التاريخية',
    ARCHIVE: 'أرشفة السجلات',
    BULK_ARCHIVE: 'الأرشفة الجماعية للسجلات',
    RESTORE: 'استعادة السجلات المؤرشفة',
    MANAGE_RETENTION: 'إدارة سياسات الاحتفاظ بالأرشيف',
  };

  return {
    allowed: false,
    reasonAr: `لا تملك صلاحية «${actionNamesAr[action]}» (${requiredCode}). يرجى مراجعة المدير العام.`,
  };
}

/**
 * Checks whether an entity currently has an active (non-restored) archive record
 * or an active `archivedAt` marker.
 */
export function isEntityCurrentlyArchivedPure(
  snapshot: IrmDatabaseSnapshot,
  entityType: ArchivableEntityType,
  entityId: string
): boolean {
  const hasActiveArchiveRec = (snapshot.archiveRecords || []).some(
    (rec) => rec.entityType === entityType && rec.entityId === entityId && rec.archiveStatus === 'ARCHIVED'
  );
  if (hasActiveArchiveRec) return true;

  switch (entityType) {
    case 'RESERVATION':
      return Boolean((snapshot.reservations || []).find((r) => r.id === entityId)?.archivedAt);
    case 'CONTRACT':
      return Boolean((snapshot.contracts || []).find((c) => c.id === entityId)?.archivedAt);
    case 'SALES_QUOTATION':
      return Boolean((snapshot.salesQuotations || []).find((q) => q.id === entityId)?.archivedAt);
    case 'SUPPLIER_REQUEST':
      return Boolean((snapshot.supplierRequests || []).find((sr) => sr.id === entityId)?.archivedAt);
    case 'CUSTOMER_INVOICE':
      return Boolean((snapshot.customerInvoices || []).find((inv) => inv.id === entityId)?.archivedAt);
    case 'SUPPLIER_INVOICE':
      return Boolean((snapshot.supplierInvoices || []).find((inv) => inv.id === entityId)?.archivedAt);
    case 'EXPENSE':
      return Boolean((snapshot.expenses || []).find((ex) => ex.id === entityId)?.archivedAt);
    case 'CUSTOMER':
      return Boolean((snapshot.customers || []).find((c) => c.id === entityId)?.archivedAt);
    case 'SUPPLIER':
      return Boolean((snapshot.suppliers || []).find((s) => s.id === entityId)?.archivedAt);
    case 'HOTEL':
      return Boolean((snapshot.hotels || []).find((h) => h.id === entityId)?.archivedAt);
    case 'COMMISSION_RECORD':
      return Boolean((snapshot.commissionRecords || []).find((r) => r.id === entityId)?.archivedAt);
    case 'COMMISSION_PARTNER':
      return Boolean((snapshot.commissionPartners || []).find((p) => p.id === entityId)?.archivedAt);
    case 'COMMISSION_RULE':
      return Boolean((snapshot.commissionRules || []).find((r) => r.id === entityId)?.archivedAt);
    default:
      return false;
  }
}

function computeCustomerLedgerBalanceForEntity(
  snapshot: IrmDatabaseSnapshot,
  customerId: string
): number {
  let balance = 0;
  for (const tx of snapshot.customerTransactions || []) {
    if (tx.customerId !== customerId) continue;
    balance += (tx.debit || 0) - (tx.credit || 0);
  }
  return Math.round(balance * 100) / 100;
}

function computeSupplierLedgerBalanceForEntity(
  snapshot: IrmDatabaseSnapshot,
  supplierId: string
): number {
  let balance = 0;
  for (const tx of snapshot.supplierTransactions || []) {
    if (tx.supplierId !== supplierId) continue;
    balance += (tx.credit || 0) - (tx.debit || 0);
  }
  return Math.round(balance * 100) / 100;
}

function computeReservationCustomerLedgerNet(
  snapshot: IrmDatabaseSnapshot,
  reservationId: string
): number {
  let net = 0;
  for (const tx of snapshot.customerTransactions || []) {
    if (tx.reservationId !== reservationId) continue;
    net += (tx.debit || 0) - (tx.credit || 0);
  }
  return Math.round(net * 100) / 100;
}

/**
 * Pure deterministic archive eligibility evaluator covering all 10 business entities.
 * Never modifies state; returns exact Arabic blocking reason & required action when ineligible.
 */
export function evaluateArchiveEligibilityPure(
  snapshot: IrmDatabaseSnapshot,
  entityType: ArchivableEntityType,
  entityId: string,
  referenceTodayIso?: string
): ArchiveEligibilityEvaluation {
  const todayIso = (referenceTodayIso || new Date().toISOString()).slice(0, 10);

  if (entityType === 'RESERVATION') {
    const res: CustomerReservation | undefined = (snapshot.reservations || []).find((r) => r.id === entityId);
    if (!res) {
      return {
        eligible: false,
        entityType,
        entityId,
        originalReference: entityId,
        displayTitleAr: 'حجز غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'سجل الحجز غير موجود في قاعدة البيانات المحلية.',
        requiredActionAr: 'تأكد من صحة معرّف الحجز.',
      };
    }

    const customer = (snapshot.customers || []).find((c) => c.id === res.customerId);
    const hotel = (snapshot.hotels || []).find((h) => h.id === res.hotelId);
    const relatedParty = [customer?.fullName, hotel?.nameAr].filter(Boolean).join(' — ');
    const base = {
      entityType,
      entityId: res.id,
      originalReference: res.reservationNumber,
      displayTitleAr: `${res.reservationNumber} — ${res.leadGuestName}`,
      relatedPartyLabelAr: relatedParty,
      currentStatus: res.status,
      entityVersion: res.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'RESERVATION', res.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `الحجز (${res.reservationNumber}) مؤرشف بالفعل في سجل الأرشيف التاريخي.`,
        requiredActionAr: 'لا يلزم إعادة الأرشفة؛ يمكنك معاينته أو استعادته من مركز الأرشيف.',
      };
    }

    if (!TERMINAL_RESERVATION_STATUSES.has(res.status)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_STATUS',
        reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لأن حالته الحالية ما زالت نشطة (${res.status}).`,
        requiredActionAr: 'يجب إكمال الحجز (COMPLETED) أو إلغاؤه (CANCELLED) أو توثيق عدم الحضور (NO_SHOW) أولاً.',
      };
    }

    // Operational check: completed booking cannot still be expected/in-house
    if (
      res.status === 'COMPLETED' &&
      (res.operationalStatus === 'EXPECTED_ARRIVAL' ||
        res.operationalStatus === 'CHECKED_IN' ||
        res.operationalStatus === 'IN_HOUSE')
    ) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'UNRESOLVED_OPERATIONAL_ACTION',
        reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لوجود حالة تشغيلية غير مغلقة (${res.operationalStatus}).`,
        requiredActionAr: 'أكمل تسجيل المغادرة (CHECKED_OUT) في الحركة الفندقية اليومية قبل الأرشفة.',
      };
    }

    // Customer remaining balance check
    if (Math.abs(res.remainingBalance || 0) > EPSILON) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'UNRESOLVED_FINANCIAL_BALANCE',
        reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لوجود رصيد مالي غير مسوّى على العميل بقيمة ${res.remainingBalance.toFixed(2)} ${res.currency}.`,
        requiredActionAr: 'قم بتحصيل الرصيد المتبقي أو تسوية الإشعار الدائن/الاسترداد عبر وحدة المالية أولاً.',
      };
    }

    // Pending customer refund check (for cancelled/no-show reservations)
    if (res.cancellationOutcome && (res.cancellationOutcome.refundableToCustomerAmount || 0) > EPSILON) {
      const refundedTotal = (snapshot.refunds || [])
        .filter((rf) => rf.reservationId === res.id && rf.partyType === 'CUSTOMER')
        .reduce((sum, rf) => sum + (rf.amount || 0), 0);
      const pendingRefund =
        Math.round((res.cancellationOutcome.refundableToCustomerAmount - refundedTotal) * 100) / 100;
      if (pendingRefund > EPSILON) {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'PENDING_REFUND',
          reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لوجود استرداد معلق مستحق للعميل بقيمة ${pendingRefund.toFixed(2)} ${res.currency}.`,
          requiredActionAr: 'قم بصرف الاسترداد المعلق وتوثيقه في الصندوق/البنك قبل الأرشفة.',
        };
      }
    }

    // Customer ledger open balance for this reservation
    const ledgerNet = computeReservationCustomerLedgerNet(snapshot, res.id);
    if (ledgerNet > EPSILON && res.paymentStatus !== 'PAID' && res.paymentStatus !== 'REFUNDED') {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'UNRESOLVED_FINANCIAL_BALANCE',
        reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لوجود رصيد مفتوح في دفتر العميل بقيمة ${ledgerNet.toFixed(2)} ${res.currency}.`,
        requiredActionAr: 'قم بتسوية الرصيد المفتوح في كشف حساب العميل قبل الأرشفة.',
      };
    }

    // Linked Customer or Supplier Invoices with outstanding balances
    const openCustInv = (snapshot.customerInvoices || []).find(
      (inv) =>
        inv.status !== 'VOID' &&
        inv.status !== 'PAID' &&
        (inv.linkedReservationIds || []).includes(res.id) &&
        Math.abs(inv.outstandingBalance || 0) > EPSILON
    );
    if (openCustInv) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'UNRESOLVED_FINANCIAL_BALANCE',
        reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لوجود فاتورة عميل مفتوحة مرتبطة به (${openCustInv.invoiceNumber}) برصيد متبقٍ ${openCustInv.outstandingBalance.toFixed(2)} ${openCustInv.currency}.`,
        requiredActionAr: `أكمل تحصيل أو تسوية الفاتورة (${openCustInv.invoiceNumber}) قبل الأرشفة.`,
      };
    }

    const openSupInv = (snapshot.supplierInvoices || []).find(
      (inv) =>
        inv.status !== 'VOID' &&
        inv.status !== 'PAID' &&
        (inv.linkedReservationIds || []).includes(res.id) &&
        Math.abs(inv.outstandingBalance || 0) > EPSILON
    );
    if (openSupInv) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_SUPPLIER_OBLIGATION',
        reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لوجود فاتورة مورد غير مسددة (${openSupInv.invoiceNumber}) برصيد ${openSupInv.outstandingBalance.toFixed(2)} ${openSupInv.currency}.`,
        requiredActionAr: `سدّد التزام المورد في الفاتورة (${openSupInv.invoiceNumber}) قبل الأرشفة.`,
      };
    }

    // Active pending supplier requests
    const pendingReq = (snapshot.supplierRequests || []).find(
      (sr) => sr.customerReservationId === res.id && (sr.status === 'REQUEST' || sr.status === 'TENTATIVE')
    );
    if (pendingReq) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_SUPPLIER_OBLIGATION',
        reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لوجود طلب مورد ما زال مفتوحاً (${pendingReq.requestNumber} — ${pendingReq.status}).`,
        requiredActionAr: `أغلق أو ألغِ طلب المورد (${pendingReq.requestNumber}) قبل الأرشفة.`,
      };
    }

    // Supplier cost obligation check on COMPLETED bookings
    if (res.status === 'COMPLETED' && res.totalSupplyCost > EPSILON) {
      const supplierPaid = res.supplierPaidAmount ?? 0;
      const supplierDue = Math.round((res.totalSupplyCost - supplierPaid) * 100) / 100;
      if (supplierDue > EPSILON) {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'ACTIVE_SUPPLIER_OBLIGATION',
          reasonAr: `لا يمكن أرشفة الحجز (${res.reservationNumber}) لوجود التزام مالي غير مسدد للمورد بقيمة ${supplierDue.toFixed(2)} ${res.currency}.`,
          requiredActionAr: 'قم بسداد مستحقات المورد المرتبطة بالحجز قبل الأرشفة.',
        };
      }
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'الحجز مكتمل أو منتهٍ ومسوى مالياً وتشغيلياً بالكامل — مؤهل للأرشفة الآمنة.',
    };
  }

  if (entityType === 'CONTRACT') {
    const contract = (snapshot.contracts || []).find((c) => c.id === entityId);
    if (!contract) {
      return {
        eligible: false,
        entityType,
        entityId,
        originalReference: entityId,
        displayTitleAr: 'عقد غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'العقد غير موجود في قاعدة البيانات المحلية.',
        requiredActionAr: 'تأكد من صحة معرّف العقد.',
      };
    }
    const hotel = (snapshot.hotels || []).find((h) => h.id === contract.hotelId);
    const supplier = (snapshot.suppliers || []).find((s) => s.id === contract.supplierId);
    const relatedParty = [hotel?.nameAr, supplier?.tradeName].filter(Boolean).join(' — ');
    const base = {
      entityType,
      entityId: contract.id,
      originalReference: contract.contractNumber,
      displayTitleAr: `${contract.contractNumber} — ${hotel?.nameAr || contract.hotelId}`,
      relatedPartyLabelAr: relatedParty,
      currentStatus: contract.status,
      entityVersion: contract.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'CONTRACT', contract.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `العقد (${contract.contractNumber}) مؤرشف بالفعل.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف.',
      };
    }

    const isEndedByDate = Boolean(contract.endDate && contract.endDate < todayIso);
    const isTerminalStatus = contract.status === 'EXPIRED' || contract.status === 'SUSPENDED';

    if (!isTerminalStatus && !(contract.status === 'ACTIVE' && isEndedByDate)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_STATUS',
        reasonAr: `لا يمكن أرشفة العقد (${contract.contractNumber}) لأن حالته الحالية (${contract.status}) ما زالت سارية أو مسودة.`,
        requiredActionAr: 'يجب انتهاء صلاحية العقد (EXPIRED) أو تعليقه (SUSPENDED) بعد تسوية التزاماته أولاً.',
      };
    }

    const activeResList = (snapshot.reservations || []).filter(
      (r) => r.contractId === contract.id && ACTIVE_RESERVATION_STATUSES.has(r.status)
    );
    if (activeResList.length > 0) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_RESERVATIONS_LINKED',
        reasonAr: `لا يمكن أرشفة العقد (${contract.contractNumber}) لوجود ${activeResList.length} حجز نشط مرتبط به (مثل: ${activeResList[0].reservationNumber}).`,
        requiredActionAr: 'أكمل أو ألغِ جميع الحجوزات النشطة المرتبطة بهذا العقد قبل الأرشفة.',
      };
    }

    // Check unresolved net inventory commitments for non-terminal reservations
    const activeResIds = new Set(
      (snapshot.reservations || [])
        .filter((r) => r.contractId === contract.id && ACTIVE_RESERVATION_STATUSES.has(r.status))
        .map((r) => r.id)
    );
    const netActiveCommitment = (snapshot.inventoryLedger || [])
      .filter((l) => l.contractId === contract.id && l.referenceReservationId && activeResIds.has(l.referenceReservationId))
      .reduce((acc, l) => acc + l.quantityDelta, 0);
    if (netActiveCommitment < 0) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'UNRESOLVED_INVENTORY_COMMITMENTS',
        reasonAr: `لا يمكن أرشفة العقد (${contract.contractNumber}) لوجود التزامات مخزون غير محررة في سجل الغرف.`,
        requiredActionAr: 'أغلق الحجوزات المرتبطة أو حرر الحصص المعلقة في المخزون أولاً.',
      };
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'العقد منتهٍ أو غير نشط وخالٍ من الحجوزات والالتزامات المفتوحة — مؤهل للأرشفة الآمنة.',
    };
  }

  if (entityType === 'SALES_QUOTATION') {
    const quo: SalesQuotation | undefined = (snapshot.salesQuotations || []).find((q) => q.id === entityId);
    if (!quo) {
      return {
        eligible: false,
        entityType,
        entityId,
        originalReference: entityId,
        displayTitleAr: 'عرض سعر غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'عرض السعر غير موجود في قاعدة البيانات المحلية.',
        requiredActionAr: 'تأكد من معرّف عرض السعر.',
      };
    }
    const base = {
      entityType,
      entityId: quo.id,
      originalReference: quo.quotationNumber,
      displayTitleAr: `${quo.quotationNumber} — ${quo.customerName}`,
      relatedPartyLabelAr: `${quo.customerName} — ${quo.hotelNameAr}`,
      currentStatus: quo.convertedReservationId ? 'CONVERTED' : quo.status,
      entityVersion: quo.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'SALES_QUOTATION', quo.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `عرض السعر (${quo.quotationNumber}) مؤرشف بالفعل.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف.',
      };
    }

    const isTerminalQuotation =
      quo.status === 'REJECTED' ||
      quo.status === 'EXPIRED' ||
      quo.status === 'CANCELLED' ||
      (quo.status === 'ACCEPTED' && Boolean(quo.convertedReservationId));

    if (!isTerminalQuotation) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'AWAITING_ACCEPTANCE_OR_CONVERSION',
        reasonAr: `لا يمكن أرشفة عرض السعر (${quo.quotationNumber}) لأنه ما زال قيد الانتظار أو القبول أو التحويل (${quo.status}).`,
        requiredActionAr:
          quo.status === 'ACCEPTED'
            ? 'حوّل العرض المقبول إلى حجز أو قم بإلغائه قبل الأرشفة.'
            : 'انتظر قرار العميل (رفض/إلغاء/انتهاء صلاحية/تحويل إلى حجز) قبل الأرشفة.',
      };
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'عرض السعر مغلق (مرفوض أو منتهٍ أو ملغى أو محوّل إلى حجز) — مؤهل للأرشفة.',
    };
  }

  if (entityType === 'SUPPLIER_REQUEST') {
    const req: SupplierBookingRequest | undefined = (snapshot.supplierRequests || []).find((r) => r.id === entityId);
    if (!req) {
      return {
        eligible: false,
        entityType,
        entityId,
        originalReference: entityId,
        displayTitleAr: 'طلب مورد غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'طلب المورد غير موجود.',
        requiredActionAr: 'تأكد من معرّف طلب المورد.',
      };
    }
    const supplier = (snapshot.suppliers || []).find((s) => s.id === req.supplierId);
    const hotel = (snapshot.hotels || []).find((h) => h.id === req.hotelId);
    const base = {
      entityType,
      entityId: req.id,
      originalReference: req.requestNumber,
      displayTitleAr: `${req.requestNumber} — ${supplier?.tradeName || req.supplierId}`,
      relatedPartyLabelAr: [supplier?.tradeName, hotel?.nameAr].filter(Boolean).join(' — '),
      currentStatus: req.status,
      entityVersion: req.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'SUPPLIER_REQUEST', req.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `طلب المورد (${req.requestNumber}) مؤرشف بالفعل.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف.',
      };
    }

    if (req.status === 'REQUEST' || req.status === 'TENTATIVE') {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_STATUS',
        reasonAr: `لا يمكن أرشفة طلب المورد (${req.requestNumber}) لأنه ما زال مفتوحاً (${req.status}).`,
        requiredActionAr: 'أنهِ الطلب (تأكيد واكتمال الحجز، أو رفض/إلغاء/انتهاء) قبل الأرشفة.',
      };
    }

    if (req.status === 'CONFIRMED') {
      const parentRes = (snapshot.reservations || []).find((r) => r.id === req.customerReservationId);
      if (parentRes && ACTIVE_RESERVATION_STATUSES.has(parentRes.status)) {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'ACTIVE_RESERVATIONS_LINKED',
          reasonAr: `لا يمكن أرشفة طلب المورد المؤكد (${req.requestNumber}) لأن الحجز المرتبط به (${parentRes.reservationNumber}) ما زال نشطاً.`,
          requiredActionAr: 'أكمل أو أغلق الحجز المرتبط قبل أرشفة طلب المورد.',
        };
      }
      if (req.requiresPrepayment && !req.isPrepaymentPaid) {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'ACTIVE_SUPPLIER_OBLIGATION',
          reasonAr: `لا يمكن أرشفة طلب المورد (${req.requestNumber}) لوجود دفعة مقدمة مشروطة لم تُسدد بعد.`,
          requiredActionAr: 'وثّق سداد الدفعة المقدمة أو إلغاء الطلب قبل الأرشفة.',
        };
      }
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'طلب المورد مكتمل أو مغلق دون التزامات معلقة — مؤهل للأرشفة.',
    };
  }

  if (entityType === 'CUSTOMER_INVOICE' || entityType === 'SUPPLIER_INVOICE') {
    const isCustomer = entityType === 'CUSTOMER_INVOICE';
    const inv: CustomerInvoice | SupplierInvoice | undefined = isCustomer
      ? (snapshot.customerInvoices || []).find((i) => i.id === entityId)
      : (snapshot.supplierInvoices || []).find((i) => i.id === entityId);

    if (!inv) {
      return {
        eligible: false,
        entityType,
        entityId,
        originalReference: entityId,
        displayTitleAr: 'فاتورة غير موجودة',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'الفاتورة غير موجودة في قاعدة البيانات المحلية.',
        requiredActionAr: 'تأكد من صحة رقم الفاتورة.',
      };
    }

    const partyName = isCustomer ? (inv as CustomerInvoice).customerName : (inv as SupplierInvoice).supplierName;
    const base = {
      entityType,
      entityId: inv.id,
      originalReference: inv.invoiceNumber,
      displayTitleAr: `${inv.invoiceNumber} — ${partyName}`,
      relatedPartyLabelAr: partyName,
      currentStatus: inv.status,
      entityVersion: inv.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, entityType, inv.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `الفاتورة (${inv.invoiceNumber}) مؤرشفة بالفعل.`,
        requiredActionAr: 'يمكنك معاينتها أو استعادتها من مركز الأرشيف.',
      };
    }

    if (inv.status !== 'PAID' && inv.status !== 'VOID') {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'OUTSTANDING_INVOICE_BALANCE',
        reasonAr: `لا يمكن أرشفة الفاتورة (${inv.invoiceNumber}) لأن حالتها الحالية (${inv.status}) غير مغلقة مالياً.`,
        requiredActionAr: 'يجب سداد الفاتورة بالكامل (PAID) أو إلغاؤها رسمياً (VOID) قبل الأرشفة.',
      };
    }

    if (Math.abs(inv.outstandingBalance || 0) > EPSILON) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'OUTSTANDING_INVOICE_BALANCE',
        reasonAr: `لا يمكن أرشفة الفاتورة (${inv.invoiceNumber}) لوجود رصيد متبقٍ غير مسدد بقيمة ${inv.outstandingBalance.toFixed(2)} ${inv.currency}.`,
        requiredActionAr: 'أكمل تخصيص الدفعات لتصفير الرصيد المتبقي قبل الأرشفة.',
      };
    }

    // Verify no unresolved allocation mismatch on PAID invoice
    if (inv.status === 'PAID') {
      const netExpected = Math.max(0, Math.round((inv.totalAmount - (inv.creditNotesAndAdjustmentsAmount || 0)) * 100) / 100);
      if (netExpected > EPSILON && Math.abs((inv.paidAmount || 0) - netExpected) > EPSILON && (inv.paidAmount || 0) < netExpected - EPSILON) {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'UNRESOLVED_ALLOCATION',
          reasonAr: `لا يمكن أرشفة الفاتورة (${inv.invoiceNumber}) لعدم تطابق المبلغ المخصص (${inv.paidAmount.toFixed(2)}) مع صافي قيمة الفاتورة (${netExpected.toFixed(2)}).`,
          requiredActionAr: 'راجع تخصيصات الدفع على الفاتورة قبل الأرشفة.',
        };
      }
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'الفاتورة مسددة بالكامل أو ملغاة رسمياً (VOID) دون رصيد مفتوح — مؤهلة للأرشفة مع حفظ قيودها المحاسبية.',
    };
  }

  if (entityType === 'EXPENSE') {
    const exp: Expense | undefined = (snapshot.expenses || []).find((e) => e.id === entityId);
    if (!exp) {
      return {
        eligible: false,
        entityType,
        entityId,
        originalReference: entityId,
        displayTitleAr: 'مصروف غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'سجل المصروف غير موجود.',
        requiredActionAr: 'تأكد من معرّف المصروف.',
      };
    }
    const base = {
      entityType,
      entityId: exp.id,
      originalReference: exp.referenceNumber,
      displayTitleAr: `${exp.referenceNumber} — ${exp.description}`,
      relatedPartyLabelAr: `${exp.beneficiaryName} (${exp.accountName})`,
      currentStatus: exp.status,
      entityVersion: exp.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'EXPENSE', exp.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `المصروف (${exp.referenceNumber}) مؤرشف بالفعل.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف.',
      };
    }

    if (exp.scope === 'RESERVATION' && exp.reservationId) {
      const res = (snapshot.reservations || []).find((r) => r.id === exp.reservationId);
      if (res && ACTIVE_RESERVATION_STATUSES.has(res.status)) {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'ACTIVE_RESERVATIONS_LINKED',
          reasonAr: `لا يمكن أرشفة مصروف الحجز (${exp.referenceNumber}) بينما الحجز المرتبط (${res.reservationNumber}) ما زال نشطاً.`,
          requiredActionAr: 'أكمل أو أغلق الحجز المرتبط قبل أرشفة مصاريفه.',
        };
      }
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'المصروف مسوّى وموثّق في حركة الصندوق/البنك — مؤهل للأرشفة التاريخية.',
    };
  }

  if (entityType === 'CUSTOMER') {
    const cust: Customer | undefined = (snapshot.customers || []).find((c) => c.id === entityId);
    if (!cust) {
      return {
        eligible: false,
        entityType,
        entityId,
        originalReference: entityId,
        displayTitleAr: 'عميل غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'سجل العميل غير موجود.',
        requiredActionAr: 'تأكد من معرّف العميل.',
      };
    }
    const base = {
      entityType,
      entityId: cust.id,
      originalReference: cust.code,
      displayTitleAr: `${cust.code} — ${cust.fullName}`,
      relatedPartyLabelAr: cust.tradeName || cust.fullName,
      currentStatus: cust.isActive ? 'ACTIVE' : 'INACTIVE',
      entityVersion: cust.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'CUSTOMER', cust.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `العميل (${cust.fullName}) مؤرشف بالفعل.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف مع بقاء كشوف حسابه محفوظة.',
      };
    }

    if (cust.isActive) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ENTITY_STILL_ACTIVE',
        reasonAr: `لا يمكن أرشفة العميل (${cust.fullName}) وهو في حالة «نشط». الأرشفة متاحة للعملاء غير النشطين فقط دون حذف بياناتهم.`,
        requiredActionAr: 'أوقف تفعيل العميل (INACTIVE) بعد التأكد من تصفير التزاماته أولاً.',
      };
    }

    const activeRes = (snapshot.reservations || []).find(
      (r) => r.customerId === cust.id && ACTIVE_RESERVATION_STATUSES.has(r.status)
    );
    if (activeRes) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_RESERVATIONS_LINKED',
        reasonAr: `لا يمكن أرشفة العميل (${cust.fullName}) لوجود حجز نشط مرتبط به (${activeRes.reservationNumber}).`,
        requiredActionAr: 'أغلق جميع الحجوزات النشطة للعميل قبل الأرشفة.',
      };
    }

    const openInv = (snapshot.customerInvoices || []).find(
      (i) => i.customerId === cust.id && i.status !== 'VOID' && i.status !== 'PAID' && Math.abs(i.outstandingBalance) > EPSILON
    );
    if (openInv) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'OUTSTANDING_INVOICE_BALANCE',
        reasonAr: `لا يمكن أرشفة العميل (${cust.fullName}) لوجود فاتورة مفتوحة (${openInv.invoiceNumber}) برصيد ${openInv.outstandingBalance.toFixed(2)} ${openInv.currency}.`,
        requiredActionAr: 'أغلق جميع الفواتير المفتوحة للعميل قبل الأرشفة.',
      };
    }

    const netBal = computeCustomerLedgerBalanceForEntity(snapshot, cust.id);
    if (Math.abs(netBal) > EPSILON) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'UNRESOLVED_FINANCIAL_BALANCE',
        reasonAr: `لا يمكن أرشفة العميل (${cust.fullName}) لوجود رصيد مالي غير صفري في دفتر الحسابات (${netBal.toFixed(2)}).`,
        requiredActionAr: 'قم بتسوية رصيد العميل في كشف الحساب قبل الأرشفة.',
      };
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'العميل غير نشط وخالٍ من الحجوزات أو الأرصدة المفتوحة — مؤهل للأرشفة مع حفظ جميع علاقاته التاريخية.',
    };
  }

  if (entityType === 'SUPPLIER') {
    const sup: Supplier | undefined = (snapshot.suppliers || []).find((s) => s.id === entityId);
    if (!sup) {
      return {
        eligible: false,
        entityType,
        entityId,
        originalReference: entityId,
        displayTitleAr: 'مورد غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'سجل المورد غير موجود.',
        requiredActionAr: 'تأكد من معرّف المورد.',
      };
    }
    const base = {
      entityType,
      entityId: sup.id,
      originalReference: sup.code,
      displayTitleAr: `${sup.code} — ${sup.tradeName}`,
      relatedPartyLabelAr: sup.legalName || sup.tradeName,
      currentStatus: sup.isActive ? 'ACTIVE' : 'INACTIVE',
      entityVersion: 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'SUPPLIER', sup.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `المورد (${sup.tradeName}) مؤرشف بالفعل.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف.',
      };
    }

    if (sup.isActive) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ENTITY_STILL_ACTIVE',
        reasonAr: `لا يمكن أرشفة المورد (${sup.tradeName}) وهو في حالة «نشط».`,
        requiredActionAr: 'أوقف تفعيل المورد بعد تسوية عقوده وأرصدته أولاً.',
      };
    }

    const activeContract = (snapshot.contracts || []).find((c) => c.supplierId === sup.id && c.status === 'ACTIVE');
    if (activeContract) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_CONTRACTS_LINKED',
        reasonAr: `لا يمكن أرشفة المورد (${sup.tradeName}) لوجود عقد توريد نشط مرتبط به (${activeContract.contractNumber}).`,
        requiredActionAr: 'أنهِ أو علّق العقود النشطة للمورد قبل الأرشفة.',
      };
    }

    const activeRes = (snapshot.reservations || []).find(
      (r) => r.supplierId === sup.id && ACTIVE_RESERVATION_STATUSES.has(r.status)
    );
    if (activeRes) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_RESERVATIONS_LINKED',
        reasonAr: `لا يمكن أرشفة المورد (${sup.tradeName}) لوجود حجز نشط مرتبط به (${activeRes.reservationNumber}).`,
        requiredActionAr: 'أغلق الحجوزات النشطة المرتبطة بالمورد أولاً.',
      };
    }

    const openInv = (snapshot.supplierInvoices || []).find(
      (i) => i.supplierId === sup.id && i.status !== 'VOID' && i.status !== 'PAID' && Math.abs(i.outstandingBalance) > EPSILON
    );
    if (openInv) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'OUTSTANDING_INVOICE_BALANCE',
        reasonAr: `لا يمكن أرشفة المورد (${sup.tradeName}) لوجود فاتورة مورد مفتوحة (${openInv.invoiceNumber}) برصيد ${openInv.outstandingBalance.toFixed(2)} ${openInv.currency}.`,
        requiredActionAr: 'سدّد جميع فواتير المورد المفتوحة قبل الأرشفة.',
      };
    }

    const netBal = computeSupplierLedgerBalanceForEntity(snapshot, sup.id);
    if (Math.abs(netBal) > EPSILON) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'UNRESOLVED_FINANCIAL_BALANCE',
        reasonAr: `لا يمكن أرشفة المورد (${sup.tradeName}) لوجود رصيد مفتوح في دفتر المورد (${netBal.toFixed(2)}).`,
        requiredActionAr: 'قم بتسوية رصيد المورد في كشف الحساب قبل الأرشفة.',
      };
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'المورد غير نشط وخالٍ من العقود والالتزامات المفتوحة — مؤهل للأرشفة مع حفظ كشوف حسابه التاريخية.',
    };
  }

  if (entityType === 'HOTEL') {
    const hotel: Hotel | undefined = (snapshot.hotels || []).find((h) => h.id === entityId);
    if (!hotel) {
      return {
        eligible: false,
        entityType: 'HOTEL',
        entityId,
        originalReference: entityId,
        displayTitleAr: 'فندق غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'سجل الفندق غير موجود.',
        requiredActionAr: 'تأكد من معرّف الفندق.',
      };
    }
    const baseHotel = {
      entityType: 'HOTEL' as const,
      entityId: hotel.id,
      originalReference: hotel.code,
      displayTitleAr: `${hotel.code} — ${hotel.nameAr}`,
      relatedPartyLabelAr: `${hotel.city} — ${hotel.country}`,
      currentStatus: hotel.isActive ? 'ACTIVE' : 'INACTIVE',
      entityVersion: 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'HOTEL', hotel.id)) {
      return {
        ...baseHotel,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `الفندق (${hotel.nameAr}) مؤرشف بالفعل.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف.',
      };
    }

    if (hotel.isActive) {
      return {
        ...baseHotel,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ENTITY_STILL_ACTIVE',
        reasonAr: `لا يمكن أرشفة الفندق (${hotel.nameAr}) وهو في حالة «نشط».`,
        requiredActionAr: 'أوقف تفعيل الفندق بعد التأكد من عدم وجود عقود أو حجوزات نشطة.',
      };
    }

    const activeHotelContract = (snapshot.contracts || []).find((c) => c.hotelId === hotel.id && c.status === 'ACTIVE');
    if (activeHotelContract) {
      return {
        ...baseHotel,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_CONTRACTS_LINKED',
        reasonAr: `لا يمكن أرشفة الفندق (${hotel.nameAr}) لوجود عقد توريد نشط مرتبط به (${activeHotelContract.contractNumber}).`,
        requiredActionAr: 'أنهِ أو علّق العقود النشطة للفندق قبل الأرشفة.',
      };
    }

    const activeHotelRes = (snapshot.reservations || []).find(
      (r) => r.hotelId === hotel.id && ACTIVE_RESERVATION_STATUSES.has(r.status)
    );
    if (activeHotelRes) {
      return {
        ...baseHotel,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_RESERVATIONS_LINKED',
        reasonAr: `لا يمكن أرشفة الفندق (${hotel.nameAr}) لوجود حجز نشط مرتبط به (${activeHotelRes.reservationNumber}).`,
        requiredActionAr: 'أغلق الحجوزات النشطة المرتبطة بالفندق أولاً.',
      };
    }

    return {
      ...baseHotel,
      eligible: true,
      alreadyArchived: false,
      reasonAr: 'الفندق غير نشط وخالٍ من العقود والحجوزات النشطة — مؤهل للأرشفة التاريخية.',
    };
  }

  // ============================================================================
  // COMMAND 36.3 (P2-E.3) — COMMISSION ARCHIVING ELIGIBILITY RULES
  // ============================================================================

  if (entityType === 'COMMISSION_RECORD') {
    const rec: CommissionRecord | undefined = (snapshot.commissionRecords || []).find(
      (r) => r.id === entityId
    );
    if (!rec) {
      return {
        eligible: false,
        entityType: 'COMMISSION_RECORD',
        entityId,
        originalReference: entityId,
        displayTitleAr: 'سجل عمولة غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'سجل العمولة غير موجود في قاعدة البيانات المحلية.',
        requiredActionAr: 'تأكد من صحة معرّف سجل العمولة.',
      };
    }

    const base = {
      entityType: 'COMMISSION_RECORD' as const,
      entityId: rec.id,
      originalReference: rec.commissionNumber,
      displayTitleAr: `${rec.commissionNumber} — ${rec.beneficiaryName}`,
      relatedPartyLabelAr: `${rec.reservationNumber} — ${rec.beneficiaryName} (${rec.currency})`,
      currentStatus: rec.status,
      entityVersion: rec.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'COMMISSION_RECORD', rec.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `سجل العمولة (${rec.commissionNumber}) مؤرشف بالفعل في الأرشيف التاريخي.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف دون تعديل حركاته المالية.',
      };
    }

    // 1. Strict Clawback Guard — even if status === 'PAID', open clawback ALWAYS blocks archiving!
    const clawbackDue = Math.round((rec.clawbackDueAmount || 0) * 100) / 100;
    const computedOverpaidUnsettled =
      Math.round(
        Math.max(
          0,
          (rec.paidAmount || 0) -
            (rec.currentApprovedAmount || 0) -
            (rec.clawbackSettledAmount || 0)
        ) * 100
      ) / 100;
    if (
      rec.status === 'CLAWBACK_DUE' ||
      clawbackDue > EPSILON ||
      computedOverpaidUnsettled > EPSILON
    ) {
      const effectiveClawback = Math.max(clawbackDue, computedOverpaidUnsettled);
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'COMMISSION_OPEN_CLAWBACK',
        reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لوجود التزام استرداد (Clawback) مستحق لم يُحصّل ولم تتم مقاصته بالكامل بقيمة ${effectiveClawback.toFixed(2)} ${rec.currency}.`,
        requiredActionAr:
          'قم بتحصيل مبلغ الاسترداد نقدياً أو إجراء مقاصة غير نقدية كاملة قبل الأرشفة.',
      };
    }

    // 2. Strict Unpaid Payable Balance Guard
    const remainingPayable = Math.round((rec.remainingPayableAmount || 0) * 100) / 100;
    const offsetApplied = Math.round((rec.clawbackOffsetAppliedAmount || 0) * 100) / 100;
    const computedUnpaid =
      rec.status === 'CANCELLED' || rec.status === 'REVERSED'
        ? 0
        : Math.round(
            Math.max(0, (rec.currentApprovedAmount || 0) - (rec.paidAmount || 0) - offsetApplied) *
              100
          ) / 100;

    if (remainingPayable > EPSILON || computedUnpaid > EPSILON) {
      const unpaid = Math.max(remainingPayable, computedUnpaid);
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'COMMISSION_UNPAID_BALANCE',
        reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لوجود مبلغ مستحق غير مصروف بقيمة ${unpaid.toFixed(2)} ${rec.currency}.`,
        requiredActionAr: 'أكمل صرف العمولة المستحقة أو ألغها رسمياً قبل الأرشفة.',
      };
    }

    // 3. Requires Re-approval or Non-Terminal Lifecycle Status Guard
    const terminalCommissionStatuses = new Set(['PAID', 'CANCELLED', 'REVERSED']);
    if (rec.requiresReapproval) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
        reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لأنه يتطلب إعادة اعتماد إدارية بعد تعديل الحجز.`,
        requiredActionAr: 'أكمل دورة إعادة الاعتماد والتسوية المالية أولاً.',
      };
    }
    if (!terminalCommissionStatuses.has(rec.status)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode:
          rec.status === 'APPROVED' || rec.status === 'PARTIALLY_PAID'
            ? 'COMMISSION_UNPAID_BALANCE'
            : 'ACTIVE_STATUS',
        reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لأن حالته الحالية (${rec.status}) لم تكتمل مالياً بعد.`,
        requiredActionAr:
          'لا تُؤرشف العمولات إلا بعد إتمام الصرف بالكامل (PAID) أو الإلغاء (CANCELLED) أو العكس الكامل (REVERSED) دون أي رصيد مفتوح.',
      };
    }

    // 4. Linked Settlement Completeness Guard (Payouts, Reversals, Clawback Collections & Offsets)
    const cashMovementMap = new Map(
      (snapshot.cashMovements || []).map((m) => [m.id, m])
    );
    const linkedPayouts = (snapshot.commissionPayouts || []).filter((p) =>
      (p.allocations || []).some((a) => a.commissionRecordId === rec.id)
    );

    let activeAllocatedSum = 0;
    for (const payout of linkedPayouts) {
      const origMov = cashMovementMap.get(payout.cashMovementId);
      if (!origMov || origMov.movementType !== 'COMMISSION_PAYOUT') {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
          reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لأن عملية الصرف المرتبطة (${payout.payoutNumber}) تفتقد حركة الخزينة الموثّقة (${payout.cashMovementId}).`,
          requiredActionAr: 'تحقق من سلامة حركة الصرف في الصندوق/البنك قبل الأرشفة.',
        };
      }
      if (payout.status === 'REVERSED') {
        const revMov = payout.reversalCashMovementId
          ? cashMovementMap.get(payout.reversalCashMovementId)
          : undefined;
        if (!revMov || revMov.movementType !== 'COMMISSION_REVERSAL_IN') {
          return {
            ...base,
            eligible: false,
            alreadyArchived: false,
            blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
            reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لأن عملية عكس الصرف (${payout.payoutNumber}) غير مكتملة الحركة المالية.`,
            requiredActionAr: 'تحقق من اكتمال حركة العكس (COMMISSION_REVERSAL_IN) أولاً.',
          };
        }
      } else if (payout.status === 'PAID') {
        for (const alloc of payout.allocations || []) {
          if (alloc.commissionRecordId === rec.id) {
            activeAllocatedSum = Math.round((activeAllocatedSum + alloc.allocatedAmount) * 100) / 100;
          }
        }
      } else {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
          reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لوجود عملية صرف بحالة غير مكتملة (${payout.status}).`,
          requiredActionAr: 'أكمل تسوية عملية الصرف المرتبطة قبل الأرشفة.',
        };
      }
    }

    if (Math.abs(activeAllocatedSum - (rec.paidAmount || 0)) > EPSILON) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
        reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لعدم تطابق مجموع مخصصات الصرف الفعلية (${activeAllocatedSum.toFixed(2)}) مع المبلغ المدفوع المسجل (${(rec.paidAmount || 0).toFixed(2)}).`,
        requiredActionAr: 'راجع سجل عمليات الصرف المرتبطة بهذه العمولة قبل الأرشفة.',
      };
    }

    const linkedCollections = (snapshot.commissionClawbackCollections || []).filter(
      (c) => c.commissionRecordId === rec.id
    );
    let collectedSum = 0;
    for (const col of linkedCollections) {
      const colMov = cashMovementMap.get(col.cashMovementId);
      if (!colMov || colMov.movementType !== 'COMMISSION_CLAWBACK_IN') {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
          reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لأن عملية تحصيل الاسترداد (${col.collectionNumber}) تفتقد حركة الخزينة الموثقة.`,
          requiredActionAr: 'تحقق من اكتمال حركة تحصيل الاسترداد (COMMISSION_CLAWBACK_IN) أولاً.',
        };
      }
      collectedSum = Math.round((collectedSum + col.amount) * 100) / 100;
    }
    if (Math.abs(collectedSum - (rec.clawbackCollectedAmount || 0)) > EPSILON) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
        reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لعدم تطابق تحصيلات الاسترداد (${collectedSum.toFixed(2)}) مع الرصيد المحصل المسجل (${(rec.clawbackCollectedAmount || 0).toFixed(2)}).`,
        requiredActionAr: 'راجع سجلات تحصيل الاسترداد المرتبطة قبل الأرشفة.',
      };
    }

    const offsetsAsSource = (snapshot.commissionClawbackOffsets || []).filter(
      (o) => o.sourceClawbackRecordId === rec.id
    );
    let offsetSettledSum = 0;
    for (const off of offsetsAsSource) {
      const targetExists = (snapshot.commissionRecords || []).some(
        (r) => r.id === off.targetCommissionRecordId
      );
      if (!targetExists) {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
          reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لأن سجل المقاصة (${off.id}) يشير إلى عمولة هدف مفقودة.`,
          requiredActionAr: 'تحقق من سلامة روابط المقاصة قبل الأرشفة.',
        };
      }
      offsetSettledSum = Math.round((offsetSettledSum + off.offsetAmount) * 100) / 100;
    }
    if (Math.abs(offsetSettledSum - (rec.clawbackOffsetSettledAmount || 0)) > EPSILON) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
        reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لعدم تطابق مقاصة الاسترداد (${offsetSettledSum.toFixed(2)}) مع المسجل (${(rec.clawbackOffsetSettledAmount || 0).toFixed(2)}).`,
        requiredActionAr: 'راجع روابط المقاصة غير النقدية قبل الأرشفة.',
      };
    }

    const offsetsAsTarget = (snapshot.commissionClawbackOffsets || []).filter(
      (o) => o.targetCommissionRecordId === rec.id
    );
    let offsetAppliedSum = 0;
    for (const off of offsetsAsTarget) {
      const sourceExists = (snapshot.commissionRecords || []).some(
        (r) => r.id === off.sourceClawbackRecordId
      );
      if (!sourceExists) {
        return {
          ...base,
          eligible: false,
          alreadyArchived: false,
          blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
          reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لأن سجل المقاصة (${off.id}) يشير إلى عمولة مصدر مفقودة.`,
          requiredActionAr: 'تحقق من سلامة روابط المقاصة قبل الأرشفة.',
        };
      }
      offsetAppliedSum = Math.round((offsetAppliedSum + off.offsetAmount) * 100) / 100;
    }
    if (Math.abs(offsetAppliedSum - offsetApplied) > EPSILON) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'COMMISSION_INCOMPLETE_SETTLEMENT',
        reasonAr: `لا يمكن أرشفة سجل العمولة (${rec.commissionNumber}) لعدم تطابق مبالغ المقاصة المطبّقة (${offsetAppliedSum.toFixed(2)}) مع المسجل (${offsetApplied.toFixed(2)}).`,
        requiredActionAr: 'راجع روابط المقاصة قبل الأرشفة.',
      };
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr:
        'سجل العمولة مكتمل ومسوى مالياً بالكامل دون رصيد مستحق أو Clawback مفتوح — مؤهل للأرشفة مع حفظ جميع روابط الصرف وحركات الخزينة.',
    };
  }

  if (entityType === 'COMMISSION_PARTNER') {
    const partner: CommissionPartner | undefined = (snapshot.commissionPartners || []).find(
      (p) => p.id === entityId
    );
    if (!partner) {
      return {
        eligible: false,
        entityType: 'COMMISSION_PARTNER',
        entityId,
        originalReference: entityId,
        displayTitleAr: 'شريك عمولة غير موجود',
        currentStatus: 'UNKNOWN',
        alreadyArchived: false,
        blockingCode: 'NOT_FOUND',
        reasonAr: 'سجل شريك العمولة غير موجود في قاعدة البيانات المحلية.',
        requiredActionAr: 'تأكد من صحة معرّف الشريك.',
      };
    }

    const base = {
      entityType: 'COMMISSION_PARTNER' as const,
      entityId: partner.id,
      originalReference: partner.code,
      displayTitleAr: `${partner.code} — ${partner.fullName}`,
      relatedPartyLabelAr: `${partner.tradeName || partner.fullName} (${partner.preferredCurrency})`,
      currentStatus: partner.isActive ? 'ACTIVE' : 'INACTIVE',
      entityVersion: partner.version ?? 1,
    };

    if (isEntityCurrentlyArchivedPure(snapshot, 'COMMISSION_PARTNER', partner.id)) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: true,
        blockingCode: 'ALREADY_ARCHIVED',
        reasonAr: `شريك العمولة (${partner.fullName}) مؤرشف بالفعل.`,
        requiredActionAr: 'يمكنك معاينته أو استعادته من مركز الأرشيف.',
      };
    }

    if (partner.isActive) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ENTITY_STILL_ACTIVE',
        reasonAr: `لا يمكن أرشفة شريك العمولة (${partner.fullName}) وهو في حالة «نشط».`,
        requiredActionAr: 'أوقف تفعيل الشريك أولاً بعد التأكد من إغلاق جميع عمولاته والتزاماته.',
      };
    }

    const partnerCommissions = (snapshot.commissionRecords || []).filter(
      (rec) => rec.beneficiaryType === 'EXTERNAL_PARTNER' && rec.beneficiaryId === partner.id
    );
    const openComm = partnerCommissions.find(
      (rec) =>
        (rec.remainingPayableAmount || 0) > EPSILON ||
        (rec.clawbackDueAmount || 0) > EPSILON ||
        rec.requiresReapproval ||
        !new Set(['PAID', 'CANCELLED', 'REVERSED']).has(rec.status)
    );
    if (openComm) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'COMMISSION_OPEN_PARTNER_OBLIGATIONS',
        reasonAr: `لا يمكن أرشفة شريك العمولة (${partner.fullName}) لوجود عمولة أو التزام مالي مفتوح (${openComm.commissionNumber} — الحالة: ${openComm.status}).`,
        requiredActionAr:
          'أكمل تسوية جميع العمولات المستحقة ومبالغ الاسترداد (Clawback) الخاصة بهذا الشريك قبل الأرشفة.',
      };
    }

    const activeRefRes = (snapshot.reservations || []).find(
      (r) =>
        r.referringPartnerId === partner.id && ACTIVE_RESERVATION_STATUSES.has(r.status)
    );
    if (activeRefRes) {
      return {
        ...base,
        eligible: false,
        alreadyArchived: false,
        blockingCode: 'ACTIVE_RESERVATIONS_LINKED',
        reasonAr: `لا يمكن أرشفة شريك العمولة (${partner.fullName}) لوجود حجز نشط مرتبط به (${activeRefRes.reservationNumber}).`,
        requiredActionAr: 'أغلق الحجوزات النشطة المرتبطة بهذا الشريك قبل الأرشفة.',
      };
    }

    return {
      ...base,
      eligible: true,
      alreadyArchived: false,
      reasonAr:
        'شريك العمولة غير نشط وخالٍ من العمولات أو الالتزامات المالية المفتوحة — مؤهل للأرشفة التاريخية.',
    };
  }

  // COMMISSION_RULE
  const rule: CommissionRule | undefined = (snapshot.commissionRules || []).find(
    (r) => r.id === entityId
  );
  if (!rule) {
    return {
      eligible: false,
      entityType: 'COMMISSION_RULE',
      entityId,
      originalReference: entityId,
      displayTitleAr: 'قاعدة عمولة غير موجودة',
      currentStatus: 'UNKNOWN',
      alreadyArchived: false,
      blockingCode: 'NOT_FOUND',
      reasonAr: 'قاعدة العمولة غير موجودة في قاعدة البيانات المحلية.',
      requiredActionAr: 'تأكد من صحة معرّف قاعدة العمولة.',
    };
  }

  const baseRule = {
    entityType: 'COMMISSION_RULE' as const,
    entityId: rule.id,
    originalReference: rule.code,
    displayTitleAr: `${rule.code} — ${rule.nameAr}`,
    relatedPartyLabelAr: `${rule.beneficiaryType} (${rule.currency})`,
    currentStatus: rule.isActive ? 'ACTIVE' : 'INACTIVE',
    entityVersion: rule.version ?? 1,
  };

  if (isEntityCurrentlyArchivedPure(snapshot, 'COMMISSION_RULE', rule.id)) {
    return {
      ...baseRule,
      eligible: false,
      alreadyArchived: true,
      blockingCode: 'ALREADY_ARCHIVED',
      reasonAr: `قاعدة العمولة (${rule.code}) مؤرشفة بالفعل.`,
      requiredActionAr: 'يمكنك معاينتها أو استعادتها من مركز الأرشيف.',
    };
  }

  if (rule.isActive) {
    return {
      ...baseRule,
      eligible: false,
      alreadyArchived: false,
      blockingCode: 'COMMISSION_RULE_ACTIVE_OR_LINKED',
      reasonAr: `لا يمكن أرشفة قاعدة العمولة (${rule.code}) لأنها ما زالت نشطة ومستخدمة في العمليات المستقبلية.`,
      requiredActionAr: 'أوقف تفعيل القاعدة (isActive = false) وحدّد تاريخ انتهائها قبل الأرشفة.',
    };
  }

  // Future effective window guard (if effectiveTo is still in the future and no explicit expiry passed)
  const linkedRuleRecords = (snapshot.commissionRecords || []).filter(
    (rec) => rec.calculationSnapshot?.ruleId === rule.id
  );
  const openRuleRec = linkedRuleRecords.find((rec) => {
    const isTerminal =
      new Set(['PAID', 'CANCELLED', 'REVERSED']).has(rec.status) &&
      (rec.remainingPayableAmount || 0) <= EPSILON &&
      (rec.clawbackDueAmount || 0) <= EPSILON &&
      !rec.requiresReapproval;
    if (!isTerminal) return true;
    const parentRes = (snapshot.reservations || []).find((r) => r.id === rec.reservationId);
    if (parentRes && ACTIVE_RESERVATION_STATUSES.has(parentRes.status)) {
      return true;
    }
    return false;
  });

  if (openRuleRec) {
    return {
      ...baseRule,
      eligible: false,
      alreadyArchived: false,
      blockingCode: 'COMMISSION_RULE_ACTIVE_OR_LINKED',
      reasonAr: `لا يمكن أرشفة قاعدة العمولة (${rule.code}) لأنها ما زالت مرتبطة بسجل عمولة نشط أو غير مكتمل التسوية (${openRuleRec.commissionNumber} — ${openRuleRec.status}).`,
      requiredActionAr:
        'أكمل تسوية وإغلاق جميع سجلات العمولات والحجوزات النشطة المرتبطة بهذه القاعدة قبل الأرشفة.',
    };
  }

  if (rule.effectiveTo && rule.effectiveTo > todayIso) {
    return {
      ...baseRule,
      eligible: false,
      alreadyArchived: false,
      blockingCode: 'COMMISSION_RULE_ACTIVE_OR_LINKED',
      reasonAr: `لا يمكن أرشفة قاعدة العمولة (${rule.code}) لأن فترة سريانها تمتد حتى تاريخ مستقبلي (${rule.effectiveTo}).`,
      requiredActionAr: 'أنهِ تاريخ سريان القاعدة قبل أرشفتها لضمان عدم استخدامها في عمليات مستقبلية.',
    };
  }

  return {
    ...baseRule,
    eligible: true,
    alreadyArchived: false,
    reasonAr:
      'قاعدة العمولة غير نشطة ومنتهية السريان ولا ترتبط بأي سجلات عمولات نشطة — مؤهلة للأرشفة مع حفظ اللقطات التاريخية.',
  };
}

/**
 * Pure bulk archive eligibility preview. Deduplicates target keys and never mutates state.
 */
export function previewBulkArchivePure(
  snapshot: IrmDatabaseSnapshot,
  targets: BulkArchiveTarget[],
  referenceTodayIso?: string
): BulkArchivePreview {
  const seen = new Set<string>();
  const eligibleItems: ArchiveEligibilityEvaluation[] = [];
  const ineligibleItems: ArchiveEligibilityEvaluation[] = [];

  for (const t of targets) {
    const key = `${t.entityType}::${t.entityId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const evalRes = evaluateArchiveEligibilityPure(snapshot, t.entityType, t.entityId, referenceTodayIso);
    if (evalRes.eligible) {
      eligibleItems.push(evalRes);
    } else {
      ineligibleItems.push(evalRes);
    }
  }

  return {
    totalRequested: eligibleItems.length + ineligibleItems.length,
    eligibleCount: eligibleItems.length,
    ineligibleCount: ineligibleItems.length,
    eligibleItems,
    ineligibleItems,
  };
}

/**
 * Pure restore eligibility evaluator.
 */
export function evaluateRestoreEligibilityPure(
  snapshot: IrmDatabaseSnapshot,
  archiveRecordId: string
): {
  eligible: boolean;
  reasonAr: string;
  archiveRecord?: ArchiveRecord;
} {
  const record = (snapshot.archiveRecords || []).find((r) => r.id === archiveRecordId);
  if (!record) {
    return {
      eligible: false,
      reasonAr: 'سجل الأرشفة غير موجود في النظام.',
    };
  }
  if (record.archiveStatus !== 'ARCHIVED') {
    return {
      eligible: false,
      reasonAr: `السجل (${record.originalReference}) تمت استعادته مسبقاً بتاريخ ${record.restoredAt || 'غير محدد'}.`,
      archiveRecord: record,
    };
  }

  // Ensure underlying entity still exists (and check for duplicate ID collisions)
  const exists = checkEntityExistsPure(snapshot, record.entityType, record.entityId);
  if (!exists) {
    return {
      eligible: false,
      reasonAr: `السجل الأصلي (${record.originalReference}) غير موجود في جداول النظام ولا يمكن استعادته.`,
      archiveRecord: record,
    };
  }

  // Conflict & duplication guards (prevent ID collisions or duplicate active obligations on restore)
  if (record.entityType === 'COMMISSION_RECORD') {
    const matches = (snapshot.commissionRecords || []).filter((r) => r.id === record.entityId);
    if (matches.length !== 1) {
      return {
        eligible: false,
        reasonAr: `رفض الاستعادة: يوجد تضارب أو تكرار في معرّف سجل العمولة (${record.entityId}).`,
        archiveRecord: record,
      };
    }
    const targetRec = matches[0];
    const parentResExists = (snapshot.reservations || []).some(
      (r) => r.id === targetRec.reservationId
    );
    if (!parentResExists) {
      return {
        eligible: false,
        reasonAr: `رفض الاستعادة: الحجز المرتبط بسجل العمولة (${targetRec.reservationNumber}) غير موجود.`,
        archiveRecord: record,
      };
    }
    // Block restoring if another non-archived, non-cancelled, non-reversed commission record already occupies the same dedupeKey
    const isTargetTerminalCancelled =
      targetRec.status === 'CANCELLED' || targetRec.status === 'REVERSED';
    if (!isTargetTerminalCancelled) {
      const duplicateObligation = (snapshot.commissionRecords || []).find(
        (other) =>
          other.id !== targetRec.id &&
          !other.archivedAt &&
          other.dedupeKey === targetRec.dedupeKey &&
          other.status !== 'CANCELLED' &&
          other.status !== 'REVERSED'
      );
      if (duplicateObligation) {
        return {
          eligible: false,
          reasonAr: `رفض الاستعادة: استعادة سجل العمولة (${targetRec.commissionNumber}) ستؤدي إلى ازدواج التزام عمولة مع السجل النشط (${duplicateObligation.commissionNumber}) لنفس الحجز والمستفيد.`,
          archiveRecord: record,
        };
      }
    }
  } else if (record.entityType === 'COMMISSION_PARTNER') {
    const matches = (snapshot.commissionPartners || []).filter((p) => p.id === record.entityId);
    if (matches.length !== 1) {
      return {
        eligible: false,
        reasonAr: `رفض الاستعادة: يوجد تضارب في معرّف شريك العمولة (${record.entityId}).`,
        archiveRecord: record,
      };
    }
    const targetPartner = matches[0];
    const codeConflict = (snapshot.commissionPartners || []).find(
      (other) =>
        other.id !== targetPartner.id &&
        !other.archivedAt &&
        other.code.trim().toLowerCase() === targetPartner.code.trim().toLowerCase()
    );
    if (codeConflict) {
      return {
        eligible: false,
        reasonAr: `رفض الاستعادة: رمز الشريك (${targetPartner.code}) مستخدم بالفعل من قِبل شريك نشط آخر (${codeConflict.fullName}).`,
        archiveRecord: record,
      };
    }
  } else if (record.entityType === 'COMMISSION_RULE') {
    const matches = (snapshot.commissionRules || []).filter((r) => r.id === record.entityId);
    if (matches.length !== 1) {
      return {
        eligible: false,
        reasonAr: `رفض الاستعادة: يوجد تضارب في معرّف قاعدة العمولة (${record.entityId}).`,
        archiveRecord: record,
      };
    }
    const targetRule = matches[0];
    const codeConflict = (snapshot.commissionRules || []).find(
      (other) =>
        other.id !== targetRule.id &&
        !other.archivedAt &&
        other.code.trim().toLowerCase() === targetRule.code.trim().toLowerCase()
    );
    if (codeConflict) {
      return {
        eligible: false,
        reasonAr: `رفض الاستعادة: رمز قاعدة العمولة (${targetRule.code}) مستخدم بالفعل من قِبل قاعدة نشطة أخرى (${codeConflict.nameAr}).`,
        archiveRecord: record,
      };
    }
  }

  return {
    eligible: true,
    reasonAr: 'السجل مؤهل للاستعادة الآمنة دون إنشاء أو تكرار أي قيود مالية أو حركات مخزون.',
    archiveRecord: record,
  };
}

export function checkEntityExistsPure(
  snapshot: IrmDatabaseSnapshot,
  entityType: ArchivableEntityType,
  entityId: string
): boolean {
  switch (entityType) {
    case 'RESERVATION':
      return (snapshot.reservations || []).some((r) => r.id === entityId);
    case 'CONTRACT':
      return (snapshot.contracts || []).some((c) => c.id === entityId);
    case 'SALES_QUOTATION':
      return (snapshot.salesQuotations || []).some((q) => q.id === entityId);
    case 'SUPPLIER_REQUEST':
      return (snapshot.supplierRequests || []).some((sr) => sr.id === entityId);
    case 'CUSTOMER_INVOICE':
      return (snapshot.customerInvoices || []).some((i) => i.id === entityId);
    case 'SUPPLIER_INVOICE':
      return (snapshot.supplierInvoices || []).some((i) => i.id === entityId);
    case 'EXPENSE':
      return (snapshot.expenses || []).some((e) => e.id === entityId);
    case 'CUSTOMER':
      return (snapshot.customers || []).some((c) => c.id === entityId);
    case 'SUPPLIER':
      return (snapshot.suppliers || []).some((s) => s.id === entityId);
    case 'HOTEL':
      return (snapshot.hotels || []).some((h) => h.id === entityId);
    case 'COMMISSION_RECORD':
      return (snapshot.commissionRecords || []).some((r) => r.id === entityId);
    case 'COMMISSION_PARTNER':
      return (snapshot.commissionPartners || []).some((p) => p.id === entityId);
    case 'COMMISSION_RULE':
      return (snapshot.commissionRules || []).some((r) => r.id === entityId);
    default:
      return false;
  }
}

/**
 * Pure search & filter across historical ArchiveRecord entries.
 */
export function filterArchiveRecordsPure(
  archiveRecords: ArchiveRecord[],
  filters: ArchiveFilterCriteria
): ArchiveRecord[] {
  const q = (filters.searchQuery || '').trim().toLowerCase();

  return (archiveRecords || [])
    .filter((rec) => {
      if (filters.entityType && filters.entityType !== 'ALL' && rec.entityType !== filters.entityType) {
        return false;
      }
      if (filters.archiveStatus && filters.archiveStatus !== 'ALL' && rec.archiveStatus !== filters.archiveStatus) {
        return false;
      }
      if (filters.userId && filters.userId !== 'ALL' && rec.archivedByUserId !== filters.userId) {
        return false;
      }
      const datePart = (rec.archivedAt || '').slice(0, 10);
      if (filters.dateFrom && datePart < filters.dateFrom) {
        return false;
      }
      if (filters.dateTo && datePart > filters.dateTo) {
        return false;
      }
      if (q) {
        const haystack = [
          rec.id,
          rec.originalReference,
          rec.displayTitleAr,
          rec.relatedPartyLabelAr || '',
          rec.archiveReason,
          rec.archivedByUserName,
          rec.previousStatus,
          rec.retentionPolicyRef || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.archivedAt || '').localeCompare(a.archivedAt || ''));
}

/**
 * Lists all non-archived candidate records across supported entities (or a filtered entityType)
 * with live eligibility evaluation for the Archive Center Eligibility & Bulk Archive workspace.
 */
export function listArchivableCandidatesPure(
  snapshot: IrmDatabaseSnapshot,
  entityTypeFilter?: ArchivableEntityType | 'ALL',
  referenceTodayIso?: string
): ArchivableCandidateItem[] {
  const items: ArchivableCandidateItem[] = [];
  const include = (t: ArchivableEntityType) => !entityTypeFilter || entityTypeFilter === 'ALL' || entityTypeFilter === t;

  if (include('RESERVATION')) {
    for (const r of snapshot.reservations || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'RESERVATION', r.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'RESERVATION', r.id, referenceTodayIso);
      items.push({
        entityType: 'RESERVATION',
        entityId: r.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (r.checkOut || r.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('CONTRACT')) {
    for (const c of snapshot.contracts || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'CONTRACT', c.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'CONTRACT', c.id, referenceTodayIso);
      items.push({
        entityType: 'CONTRACT',
        entityId: c.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (c.endDate || c.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('SALES_QUOTATION')) {
    for (const q of snapshot.salesQuotations || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'SALES_QUOTATION', q.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'SALES_QUOTATION', q.id, referenceTodayIso);
      items.push({
        entityType: 'SALES_QUOTATION',
        entityId: q.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (q.issueDate || q.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('SUPPLIER_REQUEST')) {
    for (const sr of snapshot.supplierRequests || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'SUPPLIER_REQUEST', sr.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'SUPPLIER_REQUEST', sr.id, referenceTodayIso);
      items.push({
        entityType: 'SUPPLIER_REQUEST',
        entityId: sr.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (sr.sentAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('CUSTOMER_INVOICE')) {
    for (const inv of snapshot.customerInvoices || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'CUSTOMER_INVOICE', inv.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'CUSTOMER_INVOICE', inv.id, referenceTodayIso);
      items.push({
        entityType: 'CUSTOMER_INVOICE',
        entityId: inv.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (inv.issueDate || inv.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('SUPPLIER_INVOICE')) {
    for (const inv of snapshot.supplierInvoices || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'SUPPLIER_INVOICE', inv.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'SUPPLIER_INVOICE', inv.id, referenceTodayIso);
      items.push({
        entityType: 'SUPPLIER_INVOICE',
        entityId: inv.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (inv.issueDate || inv.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('EXPENSE')) {
    for (const ex of snapshot.expenses || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'EXPENSE', ex.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'EXPENSE', ex.id, referenceTodayIso);
      items.push({
        entityType: 'EXPENSE',
        entityId: ex.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (ex.date || ex.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('CUSTOMER')) {
    for (const c of snapshot.customers || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'CUSTOMER', c.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'CUSTOMER', c.id, referenceTodayIso);
      items.push({
        entityType: 'CUSTOMER',
        entityId: c.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (c.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('SUPPLIER')) {
    for (const s of snapshot.suppliers || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'SUPPLIER', s.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'SUPPLIER', s.id, referenceTodayIso);
      items.push({
        entityType: 'SUPPLIER',
        entityId: s.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (s.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('HOTEL')) {
    for (const h of snapshot.hotels || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'HOTEL', h.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(snapshot, 'HOTEL', h.id, referenceTodayIso);
      items.push({
        entityType: 'HOTEL',
        entityId: h.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (h.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('COMMISSION_RECORD')) {
    for (const rec of snapshot.commissionRecords || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'COMMISSION_RECORD', rec.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(
        snapshot,
        'COMMISSION_RECORD',
        rec.id,
        referenceTodayIso
      );
      items.push({
        entityType: 'COMMISSION_RECORD',
        entityId: rec.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (rec.updatedAt || rec.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('COMMISSION_PARTNER')) {
    for (const partner of snapshot.commissionPartners || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'COMMISSION_PARTNER', partner.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(
        snapshot,
        'COMMISSION_PARTNER',
        partner.id,
        referenceTodayIso
      );
      items.push({
        entityType: 'COMMISSION_PARTNER',
        entityId: partner.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (partner.updatedAt || partner.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  if (include('COMMISSION_RULE')) {
    for (const rule of snapshot.commissionRules || []) {
      const isArchived = isEntityCurrentlyArchivedPure(snapshot, 'COMMISSION_RULE', rule.id);
      if (isArchived) continue;
      const eligibility = evaluateArchiveEligibilityPure(
        snapshot,
        'COMMISSION_RULE',
        rule.id,
        referenceTodayIso
      );
      items.push({
        entityType: 'COMMISSION_RULE',
        entityId: rule.id,
        originalReference: eligibility.originalReference,
        displayTitleAr: eligibility.displayTitleAr,
        relatedPartyLabelAr: eligibility.relatedPartyLabelAr || '',
        currentStatus: eligibility.currentStatus,
        recordDate: (rule.effectiveTo || rule.updatedAt || rule.createdAt || '').slice(0, 10),
        isArchived,
        eligibility,
      });
    }
  }

  // Sort eligible items first, then newest date first
  return items.sort((a, b) => {
    if (a.eligibility.eligible !== b.eligibility.eligible) {
      return a.eligibility.eligible ? -1 : 1;
    }
    return (b.recordDate || '').localeCompare(a.recordDate || '');
  });
}
