import type {
  CurrencyCode,
  Customer,
  DualRoleLinkOriginMode,
  DualRolePartnerRelationship,
  DualRolePartnerRelationshipStatus,
  PartnerDuplicateCandidate,
  PartnerDuplicateMatchReason,
  PartnerSharedIdentity,
  SharedPartnerIdentityField,
  Supplier,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';

/**
 * COMMAND 43 — Dual-Role Business Partners Pure Domain Engine
 * Strictly Offline-First, deterministic, pure TypeScript with zero network or UI coupling.
 */

export const SHARED_PARTNER_IDENTITY_FIELDS: readonly SharedPartnerIdentityField[] = [
  'legalName',
  'tradeName',
  'registrationNumber',
  'taxId',
  'phone',
  'email',
  'contactPerson',
  'country',
  'city',
  'address',
  'website',
] as const;

export const SHARED_PARTNER_IDENTITY_FIELD_LABELS_AR: Record<SharedPartnerIdentityField, string> = {
  legalName: 'الاسم القانوني',
  tradeName: 'الاسم التجاري',
  registrationNumber: 'رقم السجل التجاري / الترخيص',
  taxId: 'الرقم الضريبي',
  phone: 'رقم الهاتف',
  email: 'البريد الإلكتروني',
  contactPerson: 'الشخص المسؤول / جهة الاتصال',
  country: 'الدولة',
  city: 'المدينة',
  address: 'العنوان',
  website: 'الموقع الإلكتروني',
};

const FORBIDDEN_FABRICATED_EMAILS = new Set([
  'client@irm-partner.com',
  'supply@irm-partner.com',
  'placeholder@example.com',
  'fake@irm-partner.com',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
const WEBSITE_REGEX = /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i;
const FABRICATED_DOC_REGEX = /^DOC-\d{10,}$/;

export function sanitizeOptionalString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function isFabricatedPlaceholderEmail(email: string): boolean {
  const normalized = sanitizeOptionalString(email).toLowerCase();
  return normalized.length > 0 && FORBIDDEN_FABRICATED_EMAILS.has(normalized);
}

export function isFabricatedDocNumber(doc: string): boolean {
  return FABRICATED_DOC_REGEX.test(sanitizeOptionalString(doc));
}

export interface PartnerIdentityValidationResult {
  valid: boolean;
  errorCode?: string;
  messageAr?: string;
}

export function validateCustomerIdentityInputPure(
  input: Partial<Customer> & { fullName?: string; tradeName?: string }
): PartnerIdentityValidationResult {
  const displayName = sanitizeOptionalString(input.fullName) || sanitizeOptionalString(input.tradeName);
  if (!displayName) {
    return {
      valid: false,
      errorCode: 'INVALID_CUSTOMER_NAME',
      messageAr: 'يرجى إدخال اسم العميل أو الاسم التجاري لوكالة السفر.',
    };
  }

  const email = sanitizeOptionalString(input.email);
  if (email) {
    if (isFabricatedPlaceholderEmail(email)) {
      return {
        valid: false,
        errorCode: 'FABRICATED_EMAIL_REJECTED',
        messageAr: 'لا يُسمح بحفظ بريد إلكتروني وهمي أو افتراضي. أدخل بريداً حقيقياً أو اتركه فارغاً.',
      };
    }
    if (!EMAIL_REGEX.test(email)) {
      return {
        valid: false,
        errorCode: 'INVALID_EMAIL_FORMAT',
        messageAr: 'صيغة البريد الإلكتروني غير صحيحة.',
      };
    }
  }

  const website = sanitizeOptionalString(input.website);
  if (website && !WEBSITE_REGEX.test(website)) {
    return {
      valid: false,
      errorCode: 'INVALID_WEBSITE_FORMAT',
      messageAr: 'صيغة الموقع الإلكتروني غير صحيحة.',
    };
  }

  const docNum = sanitizeOptionalString(input.idDocumentNumber);
  if (docNum && isFabricatedDocNumber(docNum)) {
    return {
      valid: false,
      errorCode: 'FABRICATED_DOCUMENT_NUMBER_REJECTED',
      messageAr: 'لا يُسمح بتوليد رقم هوية/سجل وهمي تلقائياً. أدخل الرقم الرسمي أو اتركه فارغاً.',
    };
  }

  if (input.preferredCurrency && input.preferredCurrency !== 'SAR' && input.preferredCurrency !== 'MAD') {
    return {
      valid: false,
      errorCode: 'INVALID_CURRENCY',
      messageAr: 'العملة المفضلة غير مدعومة (يجب أن تكون SAR أو MAD).',
    };
  }

  if (typeof input.creditLimit === 'number' && (!Number.isFinite(input.creditLimit) || input.creditLimit < 0)) {
    return {
      valid: false,
      errorCode: 'INVALID_CREDIT_LIMIT',
      messageAr: 'السقف الائتماني يجب أن يكون صفراً أو قيمة موجبة.',
    };
  }

  return { valid: true };
}

export function validateSupplierIdentityInputPure(
  input: Partial<Supplier> & { tradeName?: string }
): PartnerIdentityValidationResult {
  const tradeName = sanitizeOptionalString(input.tradeName) || sanitizeOptionalString(input.legalName);
  if (!tradeName) {
    return {
      valid: false,
      errorCode: 'INVALID_SUPPLIER_NAME',
      messageAr: 'يرجى إدخال الاسم التجاري للمورد.',
    };
  }

  const email = sanitizeOptionalString(input.email);
  if (email) {
    if (isFabricatedPlaceholderEmail(email)) {
      return {
        valid: false,
        errorCode: 'FABRICATED_EMAIL_REJECTED',
        messageAr: 'لا يُسمح بحفظ بريد إلكتروني وهمي أو افتراضي للمورد. أدخل بريداً حقيقياً أو اتركه فارغاً.',
      };
    }
    if (!EMAIL_REGEX.test(email)) {
      return {
        valid: false,
        errorCode: 'INVALID_EMAIL_FORMAT',
        messageAr: 'صيغة البريد الإلكتروني للمورد غير صحيحة.',
      };
    }
  }

  const website = sanitizeOptionalString(input.website);
  if (website && !WEBSITE_REGEX.test(website)) {
    return {
      valid: false,
      errorCode: 'INVALID_WEBSITE_FORMAT',
      messageAr: 'صيغة الموقع الإلكتروني للمورد غير صحيحة.',
    };
  }

  if (input.defaultCurrency && input.defaultCurrency !== 'SAR' && input.defaultCurrency !== 'MAD') {
    return {
      valid: false,
      errorCode: 'INVALID_CURRENCY',
      messageAr: 'عملة التوريد الافتراضية غير مدعومة (يجب أن تكون SAR أو MAD).',
    };
  }

  return { valid: true };
}

export function extractSharedIdentityFromCustomerPure(customer: Partial<Customer>): PartnerSharedIdentity {
  const tradeName = sanitizeOptionalString(customer.tradeName) || sanitizeOptionalString(customer.fullName);
  const legalName = sanitizeOptionalString(customer.legalName) || tradeName;
  return {
    legalName,
    tradeName,
    registrationNumber: sanitizeOptionalString(customer.registrationNumber),
    taxId: sanitizeOptionalString(customer.taxId),
    phone: sanitizeOptionalString(customer.phone),
    email: sanitizeOptionalString(customer.email),
    contactPerson: sanitizeOptionalString(customer.contactPerson),
    country: sanitizeOptionalString(customer.country),
    city: sanitizeOptionalString(customer.city),
    address: sanitizeOptionalString(customer.address),
    website: sanitizeOptionalString(customer.website),
  };
}

export function extractSharedIdentityFromSupplierPure(supplier: Partial<Supplier>): PartnerSharedIdentity {
  const tradeName = sanitizeOptionalString(supplier.tradeName) || sanitizeOptionalString(supplier.legalName);
  const legalName = sanitizeOptionalString(supplier.legalName) || tradeName;
  return {
    legalName,
    tradeName,
    registrationNumber: sanitizeOptionalString(supplier.registrationNumber),
    taxId: sanitizeOptionalString(supplier.taxId),
    phone: sanitizeOptionalString(supplier.phone),
    email: sanitizeOptionalString(supplier.email),
    contactPerson: sanitizeOptionalString(supplier.contactPerson),
    country: sanitizeOptionalString(supplier.country),
    city: sanitizeOptionalString(supplier.city),
    address: sanitizeOptionalString(supplier.address),
    website: sanitizeOptionalString(supplier.website),
  };
}

export interface SharedIdentityFieldDiff {
  field: SharedPartnerIdentityField;
  before: string;
  after: string;
}

export function diffSharedIdentityPure(
  before: PartnerSharedIdentity,
  after: PartnerSharedIdentity
): SharedIdentityFieldDiff[] {
  const diffs: SharedIdentityFieldDiff[] = [];
  for (const field of SHARED_PARTNER_IDENTITY_FIELDS) {
    const prev = sanitizeOptionalString(before[field]);
    const next = sanitizeOptionalString(after[field]);
    if (prev !== next) {
      diffs.push({ field, before: prev, after: next });
    }
  }
  return diffs;
}

export function mergeSharedIdentitiesPure(
  customerIdentity: PartnerSharedIdentity,
  supplierIdentity: PartnerSharedIdentity,
  preference: 'CUSTOMER' | 'SUPPLIER' | 'MERGE_NON_EMPTY_PREFER_CUSTOMER' = 'MERGE_NON_EMPTY_PREFER_CUSTOMER'
): PartnerSharedIdentity {
  if (preference === 'CUSTOMER') {
    return { ...customerIdentity };
  }
  if (preference === 'SUPPLIER') {
    return { ...supplierIdentity };
  }
  const merged = {} as PartnerSharedIdentity;
  for (const field of SHARED_PARTNER_IDENTITY_FIELDS) {
    merged[field] = customerIdentity[field] || supplierIdentity[field] || '';
  }
  if (!merged.legalName && merged.tradeName) {
    merged.legalName = merged.tradeName;
  }
  if (!merged.tradeName && merged.legalName) {
    merged.tradeName = merged.legalName;
  }
  return merged;
}

/**
 * Applies ONLY whitelisted shared identity fields to a Customer record.
 * Strictly preserves all role-specific financial and commercial fields (creditLimit,
 * creditLimitsByCurrency, preferredCurrency, paymentTerms, idDocumentNumber, notes, isActive, archivedAt).
 */
export function applySharedIdentityToCustomerPure(
  customer: Customer,
  shared: PartnerSharedIdentity
): Customer {
  const prevTrade = sanitizeOptionalString(customer.tradeName);
  const prevLegal = sanitizeOptionalString(customer.legalName);
  const prevFull = sanitizeOptionalString(customer.fullName);
  const shouldSyncFullName =
    customer.type === 'TRAVEL_AGENCY' &&
    (!prevFull || prevFull === prevTrade || prevFull === prevLegal);

  return {
    ...customer,
    tradeName: shared.tradeName,
    legalName: shared.legalName || shared.tradeName,
    fullName: shouldSyncFullName ? shared.tradeName || shared.legalName || customer.fullName : customer.fullName,
    registrationNumber: shared.registrationNumber,
    taxId: shared.taxId,
    phone: shared.phone,
    email: shared.email,
    contactPerson: shared.contactPerson,
    country: shared.country,
    city: shared.city,
    address: shared.address,
    website: shared.website,
  };
}

/**
 * Applies ONLY whitelisted shared identity fields to a Supplier record.
 * Strictly preserves all role-specific procurement and financial fields (defaultCurrency,
 * paymentTerms, cancellationPolicy, requestMethod, hotelIds, notes, defaultCancellationPolicy, isActive, archivedAt).
 */
export function applySharedIdentityToSupplierPure(
  supplier: Supplier,
  shared: PartnerSharedIdentity
): Supplier {
  return {
    ...supplier,
    tradeName: shared.tradeName,
    legalName: shared.legalName || shared.tradeName,
    registrationNumber: shared.registrationNumber,
    taxId: shared.taxId,
    phone: shared.phone,
    email: shared.email,
    contactPerson: shared.contactPerson,
    country: shared.country,
    city: shared.city,
    address: shared.address,
    website: shared.website,
  };
}

function normalizeTextForComparison(raw: string): string {
  return sanitizeOptionalString(raw)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeIdentifier(raw: string): string {
  return sanitizeOptionalString(raw)
    .toLowerCase()
    .replace(/[\s\-_/.]/g, '');
}

function normalizePhoneDigits(raw: string): string {
  const digits = sanitizeOptionalString(raw).replace(/\D/g, '');
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  return digits;
}

function computeTokenSimilarity(a: string, b: string): number {
  const normA = normalizeTextForComparison(a);
  const normB = normalizeTextForComparison(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (normA.length >= 4 && normB.length >= 4 && (normA.includes(normB) || normB.includes(normA))) {
    return 0.78;
  }
  const tokensA = new Set(normA.split(' ').filter((t) => t.length >= 2));
  const tokensB = new Set(normB.split(' ').filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap += 1;
  }
  return (2 * overlap) / (tokensA.size + tokensB.size);
}

const MATCH_REASON_LABELS_AR: Record<PartnerDuplicateMatchReason, string> = {
  REGISTRATION_NUMBER: 'تطابق رقم السجل التجاري / الترخيص',
  TAX_ID: 'تطابق الرقم الضريبي',
  EMAIL: 'تطابق البريد الإلكتروني',
  PHONE: 'تطابق رقم الهاتف',
  EXACT_TRADE_OR_LEGAL_NAME: 'تطابق تام في الاسم التجاري أو القانوني',
  SIMILAR_NAME: 'تشابه في اسم الوكالة / المورد',
};

/**
 * Pure duplicate & candidate detection across existing Suppliers.
 * NEVER auto-merges; returns ranked candidates with explicit match reasons so users can confirm linking
 * or explicitly choose to create a separate supplier.
 */
export function findPotentialMatchingSuppliersPure(
  candidateIdentity: PartnerSharedIdentity,
  suppliers: Supplier[],
  relationships: DualRolePartnerRelationship[] = [],
  excludeCustomerId?: string
): PartnerDuplicateCandidate[] {
  const targetReg = normalizeIdentifier(candidateIdentity.registrationNumber);
  const targetTax = normalizeIdentifier(candidateIdentity.taxId);
  const targetEmail = sanitizeOptionalString(candidateIdentity.email).toLowerCase();
  const targetPhone = normalizePhoneDigits(candidateIdentity.phone);
  const targetTrade = normalizeTextForComparison(candidateIdentity.tradeName);
  const targetLegal = normalizeTextForComparison(candidateIdentity.legalName);

  const relBySupplier = new Map<string, DualRolePartnerRelationship>();
  for (const rel of relationships) {
    relBySupplier.set(rel.supplierId, rel);
  }

  const results: PartnerDuplicateCandidate[] = [];

  for (const sup of suppliers) {
    const existingRel = relBySupplier.get(sup.id);
    if (excludeCustomerId && existingRel?.customerId === excludeCustomerId) {
      continue;
    }

    const reasons: PartnerDuplicateMatchReason[] = [];
    let score = 0;

    const supReg = normalizeIdentifier(sup.registrationNumber || '');
    if (targetReg && supReg && targetReg === supReg) {
      reasons.push('REGISTRATION_NUMBER');
      score += 100;
    }

    const supTax = normalizeIdentifier(sup.taxId || '');
    if (targetTax && supTax && targetTax === supTax) {
      reasons.push('TAX_ID');
      score += 100;
    }

    const supEmail = sanitizeOptionalString(sup.email).toLowerCase();
    if (targetEmail && supEmail && !isFabricatedPlaceholderEmail(supEmail) && targetEmail === supEmail) {
      reasons.push('EMAIL');
      score += 90;
    }

    const supPhone = normalizePhoneDigits(sup.phone);
    if (
      targetPhone.length >= 7 &&
      supPhone.length >= 7 &&
      (targetPhone === supPhone ||
        targetPhone.slice(-8) === supPhone.slice(-8))
    ) {
      reasons.push('PHONE');
      score += 85;
    }

    const supTrade = normalizeTextForComparison(sup.tradeName);
    const supLegal = normalizeTextForComparison(sup.legalName);
    const exactNameMatch =
      (targetTrade && (targetTrade === supTrade || targetTrade === supLegal)) ||
      (targetLegal && (targetLegal === supTrade || targetLegal === supLegal));

    if (exactNameMatch) {
      reasons.push('EXACT_TRADE_OR_LEGAL_NAME');
      score += 80;
    } else {
      const sim = Math.max(
        computeTokenSimilarity(candidateIdentity.tradeName, sup.tradeName),
        computeTokenSimilarity(candidateIdentity.tradeName, sup.legalName),
        computeTokenSimilarity(candidateIdentity.legalName, sup.tradeName),
        computeTokenSimilarity(candidateIdentity.legalName, sup.legalName)
      );
      if (sim >= 0.6) {
        reasons.push('SIMILAR_NAME');
        score += Math.round(sim * 55);
      }
    }

    if (reasons.length > 0) {
      results.push({
        supplierId: sup.id,
        supplierCode: sup.code,
        tradeName: sup.tradeName,
        legalName: sup.legalName,
        phone: sup.phone,
        email: sup.email,
        country: sup.country,
        city: sup.city || '',
        registrationNumber: sup.registrationNumber || '',
        taxId: sup.taxId || '',
        isActive: sup.isActive,
        isArchived: Boolean(sup.archivedAt),
        alreadyLinkedToCustomerId: existingRel?.customerId || sup.linkedCustomerId || null,
        matchScore: score,
        matchReasons: reasons,
        matchReasonsAr: reasons.map((r) => MATCH_REASON_LABELS_AR[r]),
      });
    }
  }

  return results.sort((a, b) => b.matchScore - a.matchScore);
}

export function resolveRelationshipStatusPure(
  customer: Pick<Customer, 'archivedAt'> | undefined | null,
  supplier: Pick<Supplier, 'archivedAt'> | undefined | null
): DualRolePartnerRelationshipStatus {
  const custArchived = Boolean(customer?.archivedAt);
  const supArchived = Boolean(supplier?.archivedAt);
  if (custArchived && supArchived) return 'BOTH_ARCHIVED';
  if (custArchived) return 'CUSTOMER_ARCHIVED';
  if (supArchived) return 'SUPPLIER_ARCHIVED';
  return 'ACTIVE';
}

export function generateNextSupplierCodePure(suppliers: Supplier[]): string {
  let maxNum = suppliers.length;
  for (const s of suppliers) {
    const match = /^SUP-(\d+)$/i.exec(s.code || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `SUP-${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateNextCustomerCodePure(customers: Customer[]): string {
  let maxNum = customers.length;
  for (const c of customers) {
    const match = /^CUS-(\d+)$/i.exec(c.code || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `CUS-${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Builds a fresh, financially independent Supplier record derived from a Travel Agency's shared identity.
 * Creates ZERO financial balances, ZERO invoices, ZERO transactions, and ZERO fabricated identity data.
 */
export function buildIndependentSupplierFromTravelAgencyPure(params: {
  customer: Customer;
  existingSuppliers: Supplier[];
  relationshipId: string;
  overrides?: {
    defaultCurrency?: CurrencyCode;
    paymentTerms?: string;
    cancellationPolicy?: string;
    requestMethod?: Supplier['requestMethod'];
    notes?: string;
    hotelIds?: string[];
  };
  nowIso: string;
}): Supplier {
  const shared = extractSharedIdentityFromCustomerPure(params.customer);
  const supplierId = `SUP-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
  const code = generateNextSupplierCodePure(params.existingSuppliers);
  const defaultCurrency: CurrencyCode =
    params.overrides?.defaultCurrency ?? params.customer.preferredCurrency ?? 'SAR';

  return {
    id: supplierId,
    code,
    tradeName: shared.tradeName,
    legalName: shared.legalName || shared.tradeName,
    contactPerson: shared.contactPerson,
    phone: shared.phone,
    email: shared.email,
    address: shared.address,
    country: shared.country,
    city: shared.city,
    registrationNumber: shared.registrationNumber,
    taxId: shared.taxId,
    website: shared.website,
    defaultCurrency,
    paymentTerms: sanitizeOptionalString(params.overrides?.paymentTerms),
    cancellationPolicy: sanitizeOptionalString(params.overrides?.cancellationPolicy),
    requestMethod: params.overrides?.requestMethod ?? 'WHATSAPP_EMAIL',
    notes: sanitizeOptionalString(params.overrides?.notes),
    hotelIds: Array.isArray(params.overrides?.hotelIds) ? [...params.overrides!.hotelIds] : [],
    isActive: true,
    createdAt: params.nowIso.slice(0, 10),
    updatedAt: params.nowIso,
    version: 1,
    partnerRelationshipId: params.relationshipId,
    linkedCustomerId: params.customer.id,
    dataSource: 'PRODUCTION',
  };
}

export function createDualRolePartnerRelationshipPure(params: {
  relationshipId?: string;
  customer: Customer;
  supplier: Supplier;
  sharedIdentity: PartnerSharedIdentity;
  linkedMode: DualRoleLinkOriginMode;
  actorUserId: string;
  actorName: string;
  nowIso: string;
  idempotencyKey?: string;
}): DualRolePartnerRelationship {
  return {
    id: params.relationshipId || `PRL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    customerId: params.customer.id,
    supplierId: params.supplier.id,
    partnerType: 'TRAVEL_AGENCY',
    status: resolveRelationshipStatusPure(params.customer, params.supplier),
    linkedMode: params.linkedMode,
    sharedIdentity: { ...params.sharedIdentity },
    createdByUserId: params.actorUserId,
    createdBy: params.actorName,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
    updatedByUserId: params.actorUserId,
    updatedBy: params.actorName,
    idempotencyKey: params.idempotencyKey,
    version: 1,
  };
}

export function getDualRoleRelationshipForCustomerPure(
  snapshot: Pick<IrmDatabaseSnapshot, 'partnerRelationships'>,
  customerId: string
): DualRolePartnerRelationship | null {
  return (snapshot.partnerRelationships || []).find((r) => r.customerId === customerId) ?? null;
}

export function getDualRoleRelationshipForSupplierPure(
  snapshot: Pick<IrmDatabaseSnapshot, 'partnerRelationships'>,
  supplierId: string
): DualRolePartnerRelationship | null {
  return (snapshot.partnerRelationships || []).find((r) => r.supplierId === supplierId) ?? null;
}

/**
 * Updates relationship archival status when ONE side (Customer or Supplier) is archived or restored.
 * Strictly preserves the other side's active/archived state untouched.
 */
export function syncPartnerRelationshipStatusOnArchiveChangePure(
  draft: IrmDatabaseSnapshot,
  entityType: 'CUSTOMER' | 'SUPPLIER',
  entityId: string,
  actor: { userId: string; userName: string },
  nowIso: string
): { updatedRelationship: DualRolePartnerRelationship | null; previousStatus: DualRolePartnerRelationshipStatus | null } {
  if (!Array.isArray(draft.partnerRelationships)) {
    draft.partnerRelationships = [];
  }
  const rel = draft.partnerRelationships.find((r) =>
    entityType === 'CUSTOMER' ? r.customerId === entityId : r.supplierId === entityId
  );
  if (!rel) {
    return { updatedRelationship: null, previousStatus: null };
  }

  const customer = (draft.customers || []).find((c) => c.id === rel.customerId);
  const supplier = (draft.suppliers || []).find((s) => s.id === rel.supplierId);
  const previousStatus = rel.status;
  const nextStatus = resolveRelationshipStatusPure(customer, supplier);

  if (nextStatus !== previousStatus) {
    rel.status = nextStatus;
    rel.updatedAt = nowIso;
    rel.updatedByUserId = actor.userId;
    rel.updatedBy = actor.userName;
    rel.version = (rel.version || 1) + 1;
  }

  return { updatedRelationship: rel, previousStatus };
}

/**
 * Non-destructive normalization for snapshots upgrading from pre-COMMAND-43 schemas or backups.
 * NEVER auto-links unrelated customers and suppliers by name similarity.
 * NEVER overwrites historical fields or reintroduces demo data.
 */
export function normalizeSnapshotForDualRolePartners(snapshot: IrmDatabaseSnapshot): IrmDatabaseSnapshot {
  if (!Array.isArray(snapshot.partnerRelationships)) {
    snapshot.partnerRelationships = [];
  }

  const customerMap = new Map((snapshot.customers || []).map((c) => [c.id, c]));
  const supplierMap = new Map((snapshot.suppliers || []).map((s) => [s.id, s]));

  for (const rel of snapshot.partnerRelationships) {
    const cust = customerMap.get(rel.customerId);
    const sup = supplierMap.get(rel.supplierId);
    if (cust && sup) {
      if (!cust.partnerRelationshipId) cust.partnerRelationshipId = rel.id;
      if (!cust.linkedSupplierId) cust.linkedSupplierId = sup.id;
      if (!sup.partnerRelationshipId) sup.partnerRelationshipId = rel.id;
      if (!sup.linkedCustomerId) sup.linkedCustomerId = cust.id;
      rel.status = resolveRelationshipStatusPure(cust, sup);
      rel.version = rel.version ?? 1;
    }
  }

  return snapshot;
}

/**
 * Strict integrity validator executed during backup creation and restore verification.
 * Rejects orphan links, duplicate IDs, non-TRAVEL_AGENCY links, or conflicting 1:N relationships.
 */
export function validateDualRolePartnersSnapshotIntegrityPure(snapshot: IrmDatabaseSnapshot): void {
  const relationships = snapshot.partnerRelationships || [];
  const customerMap = new Map((snapshot.customers || []).map((c) => [c.id, c]));
  const supplierMap = new Map((snapshot.suppliers || []).map((s) => [s.id, s]));

  const seenRelIds = new Set<string>();
  const seenCustomerIds = new Set<string>();
  const seenSupplierIds = new Set<string>();

  for (const rel of relationships) {
    if (!rel.id) {
      throw new Error('خلل سلامة بيانات الشركاء المزدوجين: يوجد سجل ارتباط بدون معرّف صالح.');
    }
    if (seenRelIds.has(rel.id)) {
      throw new Error(`خلل سلامة بيانات الشركاء المزدوجين: معرّف الارتباط (${rel.id}) مكرر.`);
    }
    seenRelIds.add(rel.id);

    const cust = customerMap.get(rel.customerId);
    if (!cust) {
      throw new Error(`خلل مرجعي في ارتباط الشريك المزدوج (${rel.id}): العميل (${rel.customerId}) غير موجود.`);
    }
    if (cust.type !== 'TRAVEL_AGENCY') {
      throw new Error(
        `خلل قواعد أعمال في ارتباط الشريك المزدوج (${rel.id}): العميل (${cust.code}) ليس من نوع وكالة سفر (TRAVEL_AGENCY).`
      );
    }

    const sup = supplierMap.get(rel.supplierId);
    if (!sup) {
      throw new Error(`خلل مرجعي في ارتباط الشريك المزدوج (${rel.id}): المورد (${rel.supplierId}) غير موجود.`);
    }

    if (seenCustomerIds.has(rel.customerId)) {
      throw new Error(
        `تعارض ارتباط شريك مزدوج: العميل (${cust.code}) مرتبط بأكثر من مورد واحد.`
      );
    }
    seenCustomerIds.add(rel.customerId);

    if (seenSupplierIds.has(rel.supplierId)) {
      throw new Error(
        `تعارض ارتباط شريك مزدوج: المورد (${sup.code}) مرتبط بأكثر من عميل واحد.`
      );
    }
    seenSupplierIds.add(rel.supplierId);

    if (cust.partnerRelationshipId && cust.partnerRelationshipId !== rel.id) {
      throw new Error(
        `عدم اتساق مرجعي في العميل (${cust.code}): معرّف العلاقة المسجل لا يطابق (${rel.id}).`
      );
    }
    if (sup.partnerRelationshipId && sup.partnerRelationshipId !== rel.id) {
      throw new Error(
        `عدم اتساق مرجعي في المورد (${sup.code}): معرّف العلاقة المسجل لا يطابق (${rel.id}).`
      );
    }
  }
}
