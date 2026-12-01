import test from 'node:test';
import assert from 'node:assert/strict';
import { IrmRepository } from '../repositories/irmRepository';
import { createInitialSeedSnapshot, IrmDatabaseSnapshot } from '../repositories/seedData';
import { BackupFormatEngine } from './backupFormatEngine';
import { buildPartyStatementByCurrency } from './irmEngine';
import {
  validateDualRolePartnersSnapshotIntegrityPure,
  validateCustomerIdentityInputPure,
  validateSupplierIdentityInputPure,
} from './dualRolePartnerEngine';
import { PIN_KDF_ITERATIONS } from './securityService';
import type { CurrencyCode, Customer, CustomerType } from '../types/irm';

// ============================================================================
// COMMAND 43 — DUAL-ROLE BUSINESS PARTNERS: TRAVEL AGENCY CUSTOMER–SUPPLIER INTEGRATION
// Comprehensive 22-Case Automated Verification Suite (Node:test)
// ============================================================================

async function createLoggedInAdminRepo(seed?: IrmDatabaseSnapshot): Promise<IrmRepository> {
  const repo = new IrmRepository(seed ?? createInitialSeedSnapshot());
  const login = await repo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(login.success, true, 'Admin login should succeed');
  return repo;
}

function buildCustomerDraft(
  overrides: Partial<Omit<Customer, 'id' | 'createdAt'>> & { fullName: string; type?: CustomerType }
): Omit<Customer, 'id' | 'createdAt'> {
  const fullName = overrides.fullName;
  const preferredCurrency: CurrencyCode = overrides.preferredCurrency ?? 'SAR';
  const creditLimit = overrides.creditLimit ?? 0;
  return {
    code: overrides.code ?? `CST-T-${Math.floor(Math.random() * 9000 + 1000)}`,
    type: overrides.type ?? 'TRAVEL_AGENCY',
    fullName,
    tradeName: overrides.tradeName ?? fullName,
    legalName: overrides.legalName ?? fullName,
    contactPerson: overrides.contactPerson ?? fullName,
    phone: overrides.phone ?? '+212 661-900000',
    email: overrides.email ?? '',
    country: overrides.country ?? 'المملكة المغربية',
    city: overrides.city ?? 'الدار البيضاء',
    address: overrides.address ?? overrides.city ?? 'الدار البيضاء',
    registrationNumber: overrides.registrationNumber ?? '',
    taxId: overrides.taxId ?? '',
    website: overrides.website ?? '',
    idDocumentNumber: overrides.idDocumentNumber ?? '',
    preferredCurrency,
    paymentTerms: overrides.paymentTerms ?? 'سداد عند التأكيد',
    creditLimit,
    creditLimitsByCurrency: overrides.creditLimitsByCurrency ?? { [preferredCurrency]: creditLimit },
    notes: overrides.notes ?? '',
    isActive: overrides.isActive ?? true,
  };
}

test('C43-01: Normal travel agency creation (unchecked) creates ONLY Customer, no Supplier, no relationship', async () => {
  const repo = await createLoggedInAdminRepo();
  const before = repo.getSnapshot();
  const res = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-01-NORMAL',
    customer: buildCustomerDraft({
      fullName: 'وكالة الأطلس الذهبي للسياحة',
      legalName: 'شركة الأطلس الذهبي ش.م.م',
      contactPerson: 'رشيد الإدريسي',
      phone: '+212 661-900101',
      email: 'contact@atlasgold.ma',
      country: 'المملكة المغربية',
      city: 'مراكش',
      address: 'شارع محمد السادس',
      preferredCurrency: 'SAR',
      paymentTerms: 'سداد خلال 15 يوماً',
    }),
    alsoActAsSupplier: false,
  });

  assert.equal(res.success, true);
  assert.ok(res.customer);
  assert.equal(res.supplier ?? null, null);
  assert.equal(res.relationship ?? null, null);
  assert.equal(res.customer.linkedSupplierId ?? null, null);
  assert.equal(res.customer.partnerRelationshipId ?? null, null);

  const after = repo.getSnapshot();
  assert.equal(after.customers.length, before.customers.length + 1);
  assert.equal(after.suppliers.length, before.suppliers.length);
  assert.equal((after.partnerRelationships ?? []).length, (before.partnerRelationships ?? []).length);
});

test('C43-02: Dual-role travel agency creation (checked) creates independent Customer + Supplier + Relationship atomically', async () => {
  const repo = await createLoggedInAdminRepo();
  const before = repo.getSnapshot();

  const res = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-02-DUAL',
    customer: buildCustomerDraft({
      fullName: 'وكالة الحرمين المتحدة',
      legalName: 'مؤسسة الحرمين المتحدة للسياحة',
      registrationNumber: 'RC-998877',
      taxId: 'TAX-310998877',
      contactPerson: 'أحمد التازي',
      phone: '+212 661-900202',
      email: 'ops@haramain-united.ma',
      country: 'المملكة المغربية',
      city: 'الرباط',
      address: 'أكدال',
      website: 'https://haramain-united.ma',
      preferredCurrency: 'SAR',
      paymentTerms: 'سداد خلال 10 أيام',
      creditLimit: 50000,
    }),
    alsoActAsSupplier: true,
    supplierOverrides: {
      defaultCurrency: 'MAD',
      paymentTerms: 'دفعة 40% والباقي قبل الدخول',
    },
  });

  assert.equal(res.success, true);
  assert.ok(res.customer);
  assert.ok(res.supplier);
  assert.ok(res.relationship);
  assert.notEqual(res.customer.id, res.supplier.id, 'Customer and Supplier must have independent stable IDs');
  assert.equal(res.customer.linkedSupplierId, res.supplier.id);
  assert.equal(res.supplier.linkedCustomerId, res.customer.id);
  assert.equal(res.customer.partnerRelationshipId, res.relationship.id);
  assert.equal(res.supplier.partnerRelationshipId, res.relationship.id);
  assert.equal(res.relationship.status, 'ACTIVE');
  assert.equal(res.customer.preferredCurrency, 'SAR');
  assert.equal(res.supplier.defaultCurrency, 'MAD');

  const after = repo.getSnapshot();
  assert.equal(after.customers.length, before.customers.length + 1);
  assert.equal(after.suppliers.length, before.suppliers.length + 1);
  assert.equal((after.partnerRelationships ?? []).length, (before.partnerRelationships ?? []).length + 1);

  // Zero artificial balances or transactions created
  const custTxs = after.customerTransactions.filter((t) => t.customerId === res.customer!.id);
  const supTxs = after.supplierTransactions.filter((t) => t.supplierId === res.supplier!.id);
  assert.equal(custTxs.length, 0);
  assert.equal(supTxs.length, 0);

  // Audited
  assert.ok(
    after.auditLogs.some(
      (a) => a.entityName === 'DualRolePartnerRelationship' && a.entityId === res.relationship!.id
    )
  );
});

test('C43-03: Atomic rollback leaves zero partial Customer, Supplier, or Relationship when supplier creation fails', async () => {
  const repo = await createLoggedInAdminRepo();
  const before = repo.getSnapshot();

  const res = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-03-ROLLBACK',
    customer: buildCustomerDraft({
      fullName: 'وكالة فشل ذري تجريبية',
      phone: '+212 661-900303',
      country: 'المملكة المغربية',
      city: 'فاس',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
    simulateFailureStage: 'SUPPLIER_CREATION_FAILED',
  });

  assert.equal(res.success, false);
  assert.ok(res.errorCode);

  const after = repo.getSnapshot();
  assert.equal(after.customers.length, before.customers.length, 'Customer must be rolled back');
  assert.equal(after.suppliers.length, before.suppliers.length, 'Supplier must not be created');
  assert.equal((after.partnerRelationships ?? []).length, (before.partnerRelationships ?? []).length);
});

test('C43-04: Double-click / duplicate submission with same idempotencyKey returns replayed result with zero duplicates', async () => {
  const repo = await createLoggedInAdminRepo();
  const before = repo.getSnapshot();

  const input = {
    idempotencyKey: 'C43-04-IDEM-KEY',
    customer: buildCustomerDraft({
      fullName: 'وكالة المسار السريع',
      phone: '+212 661-900404',
      country: 'المملكة المغربية',
      city: 'طنجة',
      preferredCurrency: 'SAR' as const,
    }),
    alsoActAsSupplier: true,
  };

  const first = await repo.createTravelAgencyAtomic(input);
  const second = await repo.createTravelAgencyAtomic(input);

  assert.equal(first.success, true);
  assert.equal(second.success, true);
  assert.equal(second.replayed, true);
  assert.equal(second.customer?.id, first.customer?.id);
  assert.equal(second.supplier?.id, first.supplier?.id);
  assert.equal(second.relationship?.id, first.relationship?.id);

  const after = repo.getSnapshot();
  assert.equal(after.customers.length, before.customers.length + 1);
  assert.equal(after.suppliers.length, before.suppliers.length + 1);
  assert.equal((after.partnerRelationships ?? []).length, (before.partnerRelationships ?? []).length + 1);
});

test('C43-05: Activating supplier role for an existing unlinked TRAVEL_AGENCY preserves Customer ID and history', async () => {
  const repo = await createLoggedInAdminRepo();
  const created = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-05-INIT',
    customer: buildCustomerDraft({
      fullName: 'وكالة الصفوة القديمة',
      registrationNumber: 'RC-550505',
      phone: '+212 661-900505',
      country: 'المملكة المغربية',
      city: 'أكادير',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: false,
  });
  assert.equal(created.success, true);
  const originalCustomerId = created.customer!.id;

  const activated = await repo.activateSupplierRoleForExistingCustomer({
    customerId: originalCustomerId,
    supplierOverrides: {
      defaultCurrency: 'MAD',
      paymentTerms: 'سداد خلال 7 أيام',
    },
    idempotencyKey: 'C43-05-ACTIVATE',
  });

  assert.equal(activated.success, true);
  assert.equal(activated.customer?.id, originalCustomerId, 'Customer ID must never change');
  assert.ok(activated.supplier);
  assert.ok(activated.relationship);
  assert.equal(activated.customer?.linkedSupplierId, activated.supplier.id);
  assert.equal(activated.supplier.linkedCustomerId, originalCustomerId);
  assert.equal(activated.supplier.defaultCurrency, 'MAD');
});

test('C43-06: Linking an existing TRAVEL_AGENCY to an existing Supplier with explicit confirmation creates zero duplicate Suppliers', async () => {
  const repo = await createLoggedInAdminRepo();
  const existingSupplier = await repo.saveSupplier({
    code: 'SUP-LINK-06',
    tradeName: 'شركة الروضة للوساطة والتوريد',
    legalName: 'شركة الروضة للوساطة والتوريد ش.م',
    contactPerson: 'خالد المنصوري',
    phone: '+966 550006606',
    email: 'rawda@example.sa',
    address: 'الرياض',
    city: 'الرياض',
    country: 'المملكة العربية السعودية',
    registrationNumber: 'CR-660606',
    defaultCurrency: 'SAR',
    paymentTerms: 'تحويل بنكي',
    cancellationPolicy: 'قبل 5 أيام',
    requestMethod: 'WHATSAPP_EMAIL',
    notes: 'مورد معتمد قديم',
    hotelIds: [],
    isActive: true,
  });

  const existingCustomer = await repo.saveCustomer({
    code: 'CST-LINK-06',
    type: 'TRAVEL_AGENCY',
    fullName: 'وكالة الروضة للسياحة',
    tradeName: 'وكالة الروضة للسياحة',
    legalName: 'شركة الروضة للوساطة والتوريد ش.م',
    contactPerson: 'خالد المنصوري',
    phone: '+966 550006606',
    email: 'rawda@example.sa',
    country: 'المملكة العربية السعودية',
    city: 'الرياض',
    address: 'الرياض',
    registrationNumber: 'CR-660606',
    idDocumentNumber: '',
    preferredCurrency: 'SAR',
    paymentTerms: 'سداد عند التأكيد',
    creditLimit: 20000,
    notes: 'عميل قديم',
    isActive: true,
  });

  const suppliersBefore = repo.getSnapshot().suppliers.length;

  // Must reject without explicitConfirmation
  const rejectedWithoutConfirm = await repo.linkExistingSupplierToCustomer({
    customerId: existingCustomer.id,
    supplierId: existingSupplier.id,
    explicitConfirmation: false,
    idempotencyKey: 'C43-06-NO-CONFIRM',
  });
  assert.equal(rejectedWithoutConfirm.success, false);
  assert.ok(rejectedWithoutConfirm.errorCode);

  const linked = await repo.linkExistingSupplierToCustomer({
    customerId: existingCustomer.id,
    supplierId: existingSupplier.id,
    explicitConfirmation: true,
    idempotencyKey: 'C43-06-CONFIRM',
  });
  assert.equal(linked.success, true);
  assert.equal(linked.customer?.id, existingCustomer.id);
  assert.equal(linked.supplier?.id, existingSupplier.id);
  assert.equal(repo.getSnapshot().suppliers.length, suppliersBefore, 'Must NOT duplicate supplier');
});

test('C43-07: Ambiguous / similar supplier candidate detection pauses for explicit resolution and NEVER auto-merges', async () => {
  const repo = await createLoggedInAdminRepo();
  const existingSupplier = await repo.saveSupplier({
    code: 'SUP-DUP-07',
    tradeName: 'وكالة الكوثر للتوريد',
    legalName: 'شركة الكوثر الدولية',
    contactPerson: 'عمر بلحاج',
    phone: '+212 661-770707',
    email: 'kawthar@agency.ma',
    address: 'طنجة',
    city: 'طنجة',
    country: 'المملكة المغربية',
    registrationNumber: 'RC-770707',
    defaultCurrency: 'SAR',
    paymentTerms: 'تحويل',
    cancellationPolicy: 'قبل 7 أيام',
    requestMethod: 'DIRECT_EMAIL',
    notes: '',
    hotelIds: [],
    isActive: true,
  });

  const suppliersBefore = repo.getSnapshot().suppliers.length;
  const customersBefore = repo.getSnapshot().customers.length;

  const attempt = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-07-DETECT',
    customer: buildCustomerDraft({
      fullName: 'وكالة الكوثر للأسفار',
      registrationNumber: 'RC-770707',
      phone: '+212 661-770707',
      email: 'kawthar@agency.ma',
      country: 'المملكة المغربية',
      city: 'طنجة',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });

  assert.equal(attempt.success, false);
  assert.equal(attempt.requiresDuplicateResolution, true);
  assert.ok((attempt.duplicateCandidates?.length ?? 0) >= 1);
  assert.equal(attempt.duplicateCandidates![0].supplierId, existingSupplier.id);

  // Zero mutation occurred while waiting for user resolution
  assert.equal(repo.getSnapshot().customers.length, customersBefore);
  assert.equal(repo.getSnapshot().suppliers.length, suppliersBefore);

  // Now resolve explicitly by linking existing supplier
  const resolved = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-07-LINK',
    customer: buildCustomerDraft({
      fullName: 'وكالة الكوثر للأسفار',
      registrationNumber: 'RC-770707',
      phone: '+212 661-770707',
      email: 'kawthar@agency.ma',
      country: 'المملكة المغربية',
      city: 'طنجة',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
    linkExistingSupplierId: existingSupplier.id,
    confirmLinkExistingSupplier: true,
  });
  assert.equal(resolved.success, true);
  assert.equal(resolved.supplier?.id, existingSupplier.id);
  assert.equal(repo.getSnapshot().suppliers.length, suppliersBefore);
});

test('C43-08: Conflicting link prevention rejects linking an already-linked Supplier or Customer', async () => {
  const repo = await createLoggedInAdminRepo();
  const dualA = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-08-A',
    customer: buildCustomerDraft({
      fullName: 'وكالة أ الأولى',
      phone: '+212 661-800801',
      country: 'المملكة المغربية',
      city: 'وجدة',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(dualA.success, true);

  const custB = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-08-B',
    customer: buildCustomerDraft({
      fullName: 'وكالة ب الثانية',
      phone: '+212 661-800802',
      country: 'المملكة المغربية',
      city: 'تطوان',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: false,
  });
  assert.equal(custB.success, true);

  // Attempt to link Supplier A to Customer B -> must fail
  const conflictSupplier = await repo.linkExistingSupplierToCustomer({
    customerId: custB.customer!.id,
    supplierId: dualA.supplier!.id,
    explicitConfirmation: true,
    idempotencyKey: 'C43-08-CONFLICT-SUP',
  });
  assert.equal(conflictSupplier.success, false);
  assert.equal(conflictSupplier.errorCode, 'SUPPLIER_ALREADY_LINKED');

  // Attempt to activate supplier role again on Customer A -> must fail
  const conflictCustomer = await repo.activateSupplierRoleForExistingCustomer({
    customerId: dualA.customer!.id,
    idempotencyKey: 'C43-08-CONFLICT-CUST',
  });
  assert.equal(conflictCustomer.success, false);
  assert.equal(conflictCustomer.errorCode, 'CUSTOMER_ALREADY_LINKED');
});

test('C43-09: Shared identity update from Customer propagates whitelisted fields to linked Supplier and audits diffs', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-09-CREATE',
    customer: buildCustomerDraft({
      fullName: 'وكالة الهداية',
      phone: '+212 661-900901',
      email: 'old@hidaya.ma',
      country: 'المملكة المغربية',
      city: 'فاس',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(dual.success, true);

  await repo.saveCustomer({
    ...dual.customer!,
    fullName: 'وكالة الهداية الدولية',
    tradeName: 'وكالة الهداية الدولية',
    phone: '+212 661-999999',
    email: 'new@hidaya.ma',
    city: 'الرباط',
    registrationNumber: 'RC-909090',
    taxId: 'TAX-909090',
    website: 'https://hidaya.ma',
  });

  const snap = repo.getSnapshot();
  const updatedSup = snap.suppliers.find((s) => s.id === dual.supplier!.id)!;
  assert.equal(updatedSup.tradeName, 'وكالة الهداية الدولية');
  assert.equal(updatedSup.phone, '+212 661-999999');
  assert.equal(updatedSup.email, 'new@hidaya.ma');
  assert.equal(updatedSup.city, 'الرباط');
  assert.equal(updatedSup.registrationNumber, 'RC-909090');
  assert.equal(updatedSup.taxId, 'TAX-909090');
  assert.equal(updatedSup.website, 'https://hidaya.ma');

  assert.ok(
    snap.auditLogs.some(
      (a) =>
        a.entityName === 'DualRolePartnerRelationship' &&
        a.entityId === dual.relationship!.id &&
        a.actionType === 'UPDATE'
    )
  );
});

test('C43-10: Shared identity update from Supplier propagates whitelisted fields to linked Customer and audits diffs', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-10-CREATE',
    customer: buildCustomerDraft({
      fullName: 'وكالة الأفق',
      phone: '+212 661-101010',
      country: 'المملكة المغربية',
      city: 'مكناس',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(dual.success, true);

  await repo.saveSupplier({
    ...dual.supplier!,
    tradeName: 'مجموعة الأفق للضيافة',
    contactPerson: 'سعيد العلمي',
    phone: '+212 661-202020',
    email: 'info@ofoq-group.ma',
    city: 'الدار البيضاء',
  });

  const snap = repo.getSnapshot();
  const updatedCust = snap.customers.find((c) => c.id === dual.customer!.id)!;
  assert.equal(updatedCust.tradeName, 'مجموعة الأفق للضيافة');
  assert.equal(updatedCust.fullName, 'مجموعة الأفق للضيافة');
  assert.equal(updatedCust.contactPerson, 'سعيد العلمي');
  assert.equal(updatedCust.phone, '+212 661-202020');
  assert.equal(updatedCust.email, 'info@ofoq-group.ma');
  assert.equal(updatedCust.city, 'الدار البيضاء');
});

test('C43-11: Role-specific commercial & financial fields remain strictly independent on updates', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-11-CREATE',
    customer: buildCustomerDraft({
      fullName: 'وكالة الاستقلال المالي',
      phone: '+212 661-111111',
      country: 'المملكة المغربية',
      city: 'الدار البيضاء',
      preferredCurrency: 'SAR',
      paymentTerms: 'شروط عميل 15 يوماً',
      creditLimit: 30000,
    }),
    alsoActAsSupplier: true,
    supplierOverrides: {
      defaultCurrency: 'MAD',
      paymentTerms: 'شروط مورد 50% مقدم',
    },
  });
  assert.equal(dual.success, true);

  // Mutate Customer role-specific fields only
  await repo.saveCustomer({
    ...dual.customer!,
    preferredCurrency: 'MAD',
    paymentTerms: 'شروط عميل 45 يوماً',
    creditLimit: 90000,
    notes: 'ملاحظة خاصة بدور العميل فقط',
  });

  let snap = repo.getSnapshot();
  let sup = snap.suppliers.find((s) => s.id === dual.supplier!.id)!;
  assert.equal(sup.defaultCurrency, 'MAD');
  assert.equal(sup.paymentTerms, 'شروط مورد 50% مقدم');
  assert.notEqual(sup.notes, 'ملاحظة خاصة بدور العميل فقط');

  // Mutate Supplier role-specific fields only
  await repo.saveSupplier({
    ...sup,
    defaultCurrency: 'SAR',
    paymentTerms: 'شروط مورد نقداً قبل الدخول',
    cancellationPolicy: 'غير قابل للاسترداد قبل 14 يوماً',
    notes: 'ملاحظة خاصة بدور المورد فقط',
  });

  snap = repo.getSnapshot();
  const cust = snap.customers.find((c) => c.id === dual.customer!.id)!;
  assert.equal(cust.preferredCurrency, 'MAD');
  assert.equal(cust.paymentTerms, 'شروط عميل 45 يوماً');
  assert.equal(cust.creditLimit, 90000);
  assert.equal(cust.notes, 'ملاحظة خاصة بدور العميل فقط');
});

test('C43-12: Financial independence (AR vs AP) — 25,000 SAR Customer AR and 10,000 SAR Supplier AP NEVER auto-net', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-12-FIN',
    customer: buildCustomerDraft({
      fullName: 'وكالة الميزان المستقل',
      phone: '+212 661-121212',
      country: 'المملكة المغربية',
      city: 'الدار البيضاء',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
    supplierOverrides: { defaultCurrency: 'SAR' },
  });
  assert.equal(dual.success, true);

  const snap = structuredClone(repo.getSnapshot());
  snap.customerTransactions.push({
    id: 'CTX-C43-12',
    customerId: dual.customer!.id,
    reservationId: 'RES-C43-12-AR',
    date: '2026-05-01',
    type: 'BOOKING_INVOICE',
    referenceNumber: 'RES-C43-12-AR',
    description: 'حجز عميل مستقل',
    currency: 'SAR',
    exchangeRateToSAR: 1,
    debit: 25000,
    credit: 0,
  });
  snap.supplierTransactions.push({
    id: 'STX-C43-12',
    supplierId: dual.supplier!.id,
    reservationId: 'SUP-C43-12-AP',
    date: '2026-05-01',
    type: 'SUPPLY_CHARGE',
    referenceNumber: 'SUP-C43-12-AP',
    description: 'توريد فندقي مستقل',
    currency: 'SAR',
    exchangeRateToSAR: 1,
    debit: 0,
    credit: 10000,
  });
  await repo.applyRestoredSnapshot(snap);
  await repo.verifyPinAndLogin('1234', 'USR-01');

  const verified = repo.getSnapshot();
  const custStmt = buildPartyStatementByCurrency(
    verified.customerTransactions.filter((t) => t.customerId === dual.customer!.id),
    'SAR'
  );
  const supStmt = buildPartyStatementByCurrency(
    verified.supplierTransactions.filter((t) => t.supplierId === dual.supplier!.id),
    'SAR'
  );

  // Strictly NO automatic netting (must NOT become 15,000 SAR!)
  assert.equal(custStmt.closingBalance, 25000, 'Customer AR must remain 25,000 SAR independently');
  const supplierPayable = supStmt.totalCredit - supStmt.totalDebit;
  assert.equal(supplierPayable, 10000, 'Supplier AP must remain 10,000 SAR independently');
});

test('C43-13: Strict SAR/MAD financial isolation on a dual-role partner', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-13-ISO',
    customer: buildCustomerDraft({
      fullName: 'وكالة العملات المعزولة',
      phone: '+212 661-131313',
      country: 'المملكة المغربية',
      city: 'الرباط',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
    supplierOverrides: { defaultCurrency: 'MAD' },
  });
  assert.equal(dual.success, true);

  const snap = structuredClone(repo.getSnapshot());
  snap.customerTransactions.push(
    {
      id: 'CTX-C43-13-SAR',
      customerId: dual.customer!.id,
      reservationId: 'RES-SAR-13',
      date: '2026-05-02',
      type: 'BOOKING_INVOICE',
      referenceNumber: 'RES-SAR-13',
      description: 'حجز بالريال',
      currency: 'SAR',
      exchangeRateToSAR: 1,
      debit: 18000,
      credit: 0,
    },
    {
      id: 'CTX-C43-13-MAD',
      customerId: dual.customer!.id,
      reservationId: 'RES-MAD-13',
      date: '2026-05-02',
      type: 'BOOKING_INVOICE',
      referenceNumber: 'RES-MAD-13',
      description: 'خدمة بالدرهم',
      currency: 'MAD',
      exchangeRateToSAR: 0.375,
      debit: 42000,
      credit: 0,
    }
  );
  snap.supplierTransactions.push(
    {
      id: 'STX-C43-13-SAR',
      supplierId: dual.supplier!.id,
      reservationId: 'SUP-SAR-13',
      date: '2026-05-02',
      type: 'SUPPLY_CHARGE',
      referenceNumber: 'SUP-SAR-13',
      description: 'توريد بالريال',
      currency: 'SAR',
      exchangeRateToSAR: 1,
      debit: 0,
      credit: 9500,
    },
    {
      id: 'STX-C43-13-MAD',
      supplierId: dual.supplier!.id,
      reservationId: 'SUP-MAD-13',
      date: '2026-05-02',
      type: 'SUPPLY_CHARGE',
      referenceNumber: 'SUP-MAD-13',
      description: 'توريد بالدرهم',
      currency: 'MAD',
      exchangeRateToSAR: 0.375,
      debit: 0,
      credit: 15000,
    }
  );
  await repo.applyRestoredSnapshot(snap);
  await repo.verifyPinAndLogin('1234', 'USR-01');

  const verified = repo.getSnapshot();
  const cSar = buildPartyStatementByCurrency(
    verified.customerTransactions.filter((t) => t.customerId === dual.customer!.id),
    'SAR'
  );
  const cMad = buildPartyStatementByCurrency(
    verified.customerTransactions.filter((t) => t.customerId === dual.customer!.id),
    'MAD'
  );
  const sSar = buildPartyStatementByCurrency(
    verified.supplierTransactions.filter((t) => t.supplierId === dual.supplier!.id),
    'SAR'
  );
  const sMad = buildPartyStatementByCurrency(
    verified.supplierTransactions.filter((t) => t.supplierId === dual.supplier!.id),
    'MAD'
  );

  assert.equal(cSar.closingBalance, 18000);
  assert.equal(cMad.closingBalance, 42000);
  assert.equal(sSar.totalCredit - sSar.totalDebit, 9500);
  assert.equal(sMad.totalCredit - sMad.totalDebit, 15000);
});

test('C43-14: RBAC — Customer-only user can create normal Customer, CANNOT create dual-role, CANNOT activate/link, CANNOT mutate linked shared identity (audited)', async () => {
  const repo = await createLoggedInAdminRepo();

  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-14-ADMIN-DUAL',
    customer: buildCustomerDraft({
      fullName: 'وكالة محمية بصلاحيات مزدوجة',
      phone: '+212 661-141414',
      country: 'المملكة المغربية',
      city: 'طنجة',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(dual.success, true);

  const roleRes = await repo.createRole({
    nameAr: 'موظف عملاء فقط',
    nameEn: 'Customer Only Role',
    descriptionAr: 'عرض وإنشاء وتعديل العملاء فقط بدون أي صلاحيات موردين',
    permissions: ['VIEW_DASHBOARD', 'CUSTOMERS_VIEW', 'CUSTOMERS_CREATE', 'CUSTOMERS_EDIT'],
  });
  assert.equal(roleRes.success, true);

  const userRes = await repo.createUser({
    username: 'custonly14',
    fullName: 'موظف عملاء مقيد',
    jobTitle: 'مسؤول عملاء',
    roleId: roleRes.role!.id,
    initialPin: '5678',
  });
  assert.equal(userRes.success, true);

  await repo.logout();
  const loginCustOnly = await repo.verifyPinAndLogin('5678', userRes.user!.id);
  assert.equal(loginCustOnly.success, true);

  // 1) CAN create normal single-role customer
  const normalRes = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-14-CUST-ONLY-NORMAL',
    customer: buildCustomerDraft({
      fullName: 'وكالة عميل فقط مسموح',
      phone: '+212 661-141415',
      country: 'المملكة المغربية',
      city: 'مراكش',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: false,
  });
  assert.equal(normalRes.success, true);

  // 2) CANNOT create dual-role supplier
  const dualAttempt = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-14-CUST-ONLY-DUAL',
    customer: buildCustomerDraft({
      fullName: 'وكالة محاولة مزدوجة مرفوضة',
      phone: '+212 661-141416',
      country: 'المملكة المغربية',
      city: 'مراكش',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(dualAttempt.success, false);
  assert.ok(dualAttempt.errorCode?.includes('PERMISSION_DENIED'));

  // 3) CANNOT activate supplier role on existing agency
  const actAttempt = await repo.activateSupplierRoleForExistingCustomer({
    customerId: normalRes.customer!.id,
    idempotencyKey: 'C43-14-ACT-DENY',
  });
  assert.equal(actAttempt.success, false);
  assert.ok(actAttempt.errorCode?.includes('PERMISSION_DENIED'));

  // 4) CANNOT mutate shared identity on a linked dual-role customer
  await assert.rejects(
    async () => {
      await repo.saveCustomer({
        ...dual.customer!,
        phone: '+212 600-000000',
      });
    },
    /صلاحية|مصرح|رفض/
  );

  // Verify audit log recorded rejected attempts
  await repo.logout();
  await repo.verifyPinAndLogin('1234', 'USR-01');
  const rejectedAudits = repo
    .getSnapshot()
    .auditLogs.filter((a) => a.actionType === 'AUTH' && a.newValue.startsWith('REJECTED:'));
  assert.ok(rejectedAudits.length >= 2, 'Rejected unauthorized partner actions must be logged in auditLogs');
});

test('C43-15: RBAC restricted data scoping — customer-only user sees ZERO supplier details/IDs; supplier-only user sees ZERO customer details/IDs', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-15-DUAL',
    customer: buildCustomerDraft({
      fullName: 'وكالة العزل الأمني',
      phone: '+212 661-151515',
      country: 'المملكة المغربية',
      city: 'طنجة',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(dual.success, true);

  const custRole = await repo.createRole({
    nameAr: 'قارئ عملاء فقط',
    nameEn: 'Customer Reader',
    descriptionAr: 'قراءة العملاء فقط',
    permissions: ['VIEW_DASHBOARD', 'CUSTOMERS_VIEW'],
  });
  const supRole = await repo.createRole({
    nameAr: 'قارئ موردين فقط',
    nameEn: 'Supplier Reader',
    descriptionAr: 'قراءة الموردين فقط',
    permissions: ['VIEW_DASHBOARD', 'SUPPLIERS_VIEW'],
  });
  const custUser = await repo.createUser({
    username: 'creader15',
    fullName: 'مستخدم عملاء فقط',
    jobTitle: 'عملاء',
    roleId: custRole.role!.id,
    initialPin: '2468',
  });
  const supUser = await repo.createUser({
    username: 'sreader15',
    fullName: 'مستخدم موردين فقط',
    jobTitle: 'موردين',
    roleId: supRole.role!.id,
    initialPin: '1357',
  });

  // Customer-only user checks
  await repo.logout();
  await repo.verifyPinAndLogin('2468', custUser.user!.id);
  const custSnap = repo.getSnapshot();
  assert.equal(custSnap.suppliers.length, 0, 'Customer-only user must not receive suppliers array');
  assert.equal((custSnap.partnerRelationships ?? []).length, 0);
  const visibleCust = custSnap.customers.find((c) => c.id === dual.customer!.id)!;
  assert.equal(visibleCust.linkedSupplierId ?? null, null, 'linkedSupplierId must be redacted');
  assert.equal(visibleCust.partnerRelationshipId ?? null, null, 'partnerRelationshipId must be redacted');
  assert.equal(repo.getLinkedPartnerSummaryForCustomer(dual.customer!.id), null);
  const restrictedMatchLookup = repo.findMatchingSuppliersForCustomerIdentity({
    tradeName: 'وكالة العزل الأمني',
    legalName: 'وكالة العزل الأمني',
    registrationNumber: '',
    taxId: '',
    phone: '',
    email: '',
    contactPerson: '',
    country: '',
    city: '',
    address: '',
    website: '',
  });
  assert.equal(restrictedMatchLookup.allowed, false);
  assert.equal(restrictedMatchLookup.candidates.length, 0);

  // Supplier-only user checks
  await repo.logout();
  await repo.verifyPinAndLogin('1357', supUser.user!.id);
  const supSnap = repo.getSnapshot();
  assert.equal(supSnap.customers.length, 0, 'Supplier-only user must not receive customers array');
  assert.equal((supSnap.partnerRelationships ?? []).length, 0);
  const visibleSup = supSnap.suppliers.find((s) => s.id === dual.supplier!.id)!;
  assert.equal(visibleSup.linkedCustomerId ?? null, null, 'linkedCustomerId must be redacted');
  assert.equal(visibleSup.partnerRelationshipId ?? null, null, 'partnerRelationshipId must be redacted');
  assert.equal(repo.getLinkedPartnerSummaryForSupplier(dual.supplier!.id), null);
});

test('C43-16: Non-agency guard — INDIVIDUAL customer cannot be created, activated, or linked as a dual-role supplier', async () => {
  const repo = await createLoggedInAdminRepo();

  const createAttempt = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-16-INDIV-DUAL',
    customer: buildCustomerDraft({
      type: 'INDIVIDUAL',
      fullName: 'عبدالله فردي',
      phone: '+212 661-161616',
      country: 'المملكة المغربية',
      city: 'الرباط',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(createAttempt.success, false);
  assert.equal(createAttempt.errorCode, 'DUAL_ROLE_ONLY_FOR_TRAVEL_AGENCY');

  const indiv = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-16-INDIV-OK',
    customer: buildCustomerDraft({
      type: 'INDIVIDUAL',
      fullName: 'عبدالله فردي',
      phone: '+212 661-161616',
      country: 'المملكة المغربية',
      city: 'الرباط',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: false,
  });
  assert.equal(indiv.success, true);

  const actAttempt = await repo.activateSupplierRoleForExistingCustomer({
    customerId: indiv.customer!.id,
    idempotencyKey: 'C43-16-ACT',
  });
  assert.equal(actAttempt.success, false);
  assert.equal(actAttempt.errorCode, 'DUAL_ROLE_ONLY_FOR_TRAVEL_AGENCY');
});

test('C43-17: Archiving independence — Archiving Customer sets relationship to CUSTOMER_ARCHIVED while Supplier stays ACTIVE; restoring returns ACTIVE', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-17-ARCH-CUST',
    customer: buildCustomerDraft({
      fullName: 'وكالة أرشفة العميل المستقلة',
      phone: '+212 661-171717',
      country: 'المملكة المغربية',
      city: 'فاس',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(dual.success, true);

  await repo.saveCustomer({ ...dual.customer!, isActive: false });
  const archiveRes = await repo.archiveSingleRecord({
    entityType: 'CUSTOMER',
    entityId: dual.customer!.id,
    reason: 'إيقاف التعامل كعميل مع استمرار التوريد',
    idempotencyKey: 'C43-17-ARCHIVE-RUN',
  });
  assert.equal(archiveRes.success, true);

  let snap = repo.getSnapshot();
  let rel = (snap.partnerRelationships ?? []).find((r) => r.id === dual.relationship!.id)!;
  let sup = snap.suppliers.find((s) => s.id === dual.supplier!.id)!;
  assert.equal(rel.status, 'CUSTOMER_ARCHIVED');
  assert.equal(sup.isActive, true, 'Supplier must remain active');
  assert.equal(sup.archivedAt ?? null, null, 'Supplier must NOT be archived');

  const restoreRes = await repo.restoreArchivedRecord({
    archiveRecordId: archiveRes.archiveRecord!.id,
    reason: 'إعادة تفعيل دور العميل',
    idempotencyKey: 'C43-17-RESTORE-RUN',
  });
  assert.equal(restoreRes.success, true);
  snap = repo.getSnapshot();
  rel = (snap.partnerRelationships ?? []).find((r) => r.id === dual.relationship!.id)!;
  assert.equal(rel.status, 'ACTIVE');
});

test('C43-18: Archiving independence — Archiving Supplier sets relationship to SUPPLIER_ARCHIVED while Customer stays ACTIVE', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-18-ARCH-SUP',
    customer: buildCustomerDraft({
      fullName: 'وكالة أرشفة المورد المستقلة',
      phone: '+212 661-181818',
      country: 'المملكة المغربية',
      city: 'مراكش',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
  });
  assert.equal(dual.success, true);

  await repo.saveSupplier({ ...dual.supplier!, isActive: false });
  const archiveRes = await repo.archiveSingleRecord({
    entityType: 'SUPPLIER',
    entityId: dual.supplier!.id,
    reason: 'إيقاف التوريد مع استمرار الوكالة كعميل',
    idempotencyKey: 'C43-18-ARCHIVE-RUN',
  });
  assert.equal(archiveRes.success, true);

  const snap = repo.getSnapshot();
  const rel = (snap.partnerRelationships ?? []).find((r) => r.id === dual.relationship!.id)!;
  const cust = snap.customers.find((c) => c.id === dual.customer!.id)!;
  assert.equal(rel.status, 'SUPPLIER_ARCHIVED');
  assert.equal(cust.isActive, true, 'Customer must remain active');
  assert.equal(cust.archivedAt ?? null, null, 'Customer must NOT be archived');
});

test('C43-19: .irmbak Backup & Restore roundtrip preserves dual-role relationships, IDs, shared identity, and rejects corrupt links', async () => {
  const repo = await createLoggedInAdminRepo();
  const dual = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-19-BAK',
    customer: buildCustomerDraft({
      fullName: 'وكالة النسخ الاحتياطي الموثق',
      registrationNumber: 'RC-191919',
      phone: '+212 661-191919',
      email: 'backup@agency.ma',
      country: 'المملكة المغربية',
      city: 'الدار البيضاء',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
    supplierOverrides: { defaultCurrency: 'MAD' },
  });
  assert.equal(dual.success, true);

  const exported = await BackupFormatEngine.createIrmbakArchive({
    snapshot: repo.getSnapshot(),
    platform: 'web',
  });
  assert.ok(exported.binaryBuffer.byteLength > 32);
  assert.ok(exported.canonicalHash.length >= 64);

  const parsed = await BackupFormatEngine.parseIrmbakArchive(exported.binaryBuffer);
  assert.equal(parsed.canonicalHash, exported.canonicalHash);
  assert.equal(
    (parsed.snapshot.partnerRelationships ?? []).some((r) => r.id === dual.relationship!.id),
    true
  );

  // Restore into a fresh authenticated repository and verify exact preservation
  const restoredRepo = await createLoggedInAdminRepo();
  await restoredRepo.applyRestoredSnapshot(parsed.snapshot);
  await restoredRepo.verifyPinAndLogin('1234', 'USR-01');
  const restoredSnap = restoredRepo.getSnapshot();
  const rCust = restoredSnap.customers.find((c) => c.id === dual.customer!.id)!;
  const rSup = restoredSnap.suppliers.find((s) => s.id === dual.supplier!.id)!;
  const rRel = (restoredSnap.partnerRelationships ?? []).find((r) => r.id === dual.relationship!.id)!;
  assert.equal(rCust.linkedSupplierId, rSup.id);
  assert.equal(rSup.linkedCustomerId, rCust.id);
  assert.equal(rRel.sharedIdentity.registrationNumber, 'RC-191919');

  // Corrupt relationship (pointing to non-existent supplier) must be rejected by integrity validator
  const corrupt = structuredClone(restoredSnap);
  corrupt.partnerRelationships![0].supplierId = 'SUP-DOES-NOT-EXIST';
  assert.throws(() => validateDualRolePartnersSnapshotIntegrityPure(corrupt), /غير موجود|متضرر|تالف/);
});

test('C43-20: Pre-COMMAND-43 snapshot migration initializes partnerRelationships without auto-linking same-name entities and stays idempotent', async () => {
  const legacy = createInitialSeedSnapshot();
  delete (legacy as Partial<IrmDatabaseSnapshot>).partnerRelationships;
  if (legacy.systemMigrationMetadata) {
    delete legacy.systemMigrationMetadata.dualRolePartnersMigratedVersion;
    legacy.systemMigrationMetadata.appliedMigrations = (
      legacy.systemMigrationMetadata.appliedMigrations || []
    ).filter((m) => m !== 'MIGRATION_43_DUAL_ROLE_PARTNERS_V1');
  }

  legacy.customers.push({
    id: 'CST-LEG-20',
    code: 'CST-LEG-20',
    type: 'TRAVEL_AGENCY',
    fullName: 'وكالة الاسم المتطابق القديمة',
    tradeName: 'وكالة الاسم المتطابق القديمة',
    legalName: 'وكالة الاسم المتطابق القديمة',
    contactPerson: 'أمين',
    phone: '+212 661-202020',
    email: '',
    country: 'المملكة المغربية',
    city: 'فاس',
    address: 'فاس',
    idDocumentNumber: '',
    preferredCurrency: 'SAR',
    paymentTerms: 'سداد فوري',
    creditLimit: 0,
    notes: '',
    isActive: true,
    createdAt: '2025-01-01T00:00:00Z',
  });
  legacy.suppliers.push({
    id: 'SUP-LEG-20',
    code: 'SUP-LEG-20',
    tradeName: 'وكالة الاسم المتطابق القديمة',
    legalName: 'وكالة الاسم المتطابق القديمة',
    contactPerson: 'أمين',
    phone: '+212 661-202020',
    email: '',
    address: 'فاس',
    country: 'المملكة المغربية',
    defaultCurrency: 'SAR',
    paymentTerms: 'تحويل',
    cancellationPolicy: 'قبل 7 أيام',
    requestMethod: 'WHATSAPP_EMAIL',
    notes: '',
    hotelIds: [],
    isActive: true,
    createdAt: '2025-01-01T00:00:00Z',
  });

  const repo = await createLoggedInAdminRepo(legacy);
  const snap = repo.getSnapshot();
  assert.ok(Array.isArray(snap.partnerRelationships));
  assert.equal(snap.partnerRelationships!.length, 0, 'Migration must NEVER auto-link existing partners by name');
  assert.equal(snap.systemMigrationMetadata?.dualRolePartnersMigratedVersion, 1);
  assert.ok(
    snap.systemMigrationMetadata?.appliedMigrations.includes('MIGRATION_43_DUAL_ROLE_PARTNERS_V1')
  );
  assert.ok(snap.customers.some((c) => c.id === 'CST-LEG-20'));
  assert.ok(snap.suppliers.some((s) => s.id === 'SUP-LEG-20'));
});

test('C43-21: Country/Currency independence & elimination of fabricated identity defaults', async () => {
  const repo = await createLoggedInAdminRepo();

  const res = await repo.createTravelAgencyAtomic({
    idempotencyKey: 'C43-21-CLEAN',
    customer: buildCustomerDraft({
      fullName: 'وكالة طنجة للعمرة بالريال',
      phone: '+212 661-212121',
      email: '',
      country: 'المملكة المغربية',
      city: 'طنجة',
      idDocumentNumber: '',
      preferredCurrency: 'SAR',
    }),
    alsoActAsSupplier: true,
    supplierOverrides: { defaultCurrency: 'SAR' },
  });
  assert.equal(res.success, true);
  assert.equal(res.customer!.country, 'المملكة المغربية', 'Country must NOT be inferred from SAR currency');
  assert.equal(res.customer!.preferredCurrency, 'SAR');
  assert.equal(res.customer!.email, '', 'Blank email must stay empty — never fabricated');
  assert.equal(res.customer!.idDocumentNumber, '', 'Blank idDocumentNumber must stay empty — never DOC-timestamp');
  assert.equal(res.supplier!.country, 'المملكة المغربية');
  assert.equal(res.supplier!.email, '');

  const badCustEmail = validateCustomerIdentityInputPure({
    fullName: 'وكالة اختبار',
    email: 'client@irm-partner.com',
  });
  assert.equal(badCustEmail.valid, false);

  const badCustDoc = validateCustomerIdentityInputPure({
    fullName: 'وكالة اختبار',
    idDocumentNumber: 'DOC-1700000000000',
  });
  assert.equal(badCustDoc.valid, false);

  const badSupEmail = validateSupplierIdentityInputPure({
    tradeName: 'مورد اختبار',
    email: 'supply@irm-partner.com',
  });
  assert.equal(badSupEmail.valid, false);
});

test('C43-22: COMMAND 42 authentication, PBKDF2-600K, credential redaction, and Tax/Offset separation remain intact', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());

  assert.equal(repo.hasValidAuthenticatedSession(), false);
  const unauthSnap = repo.getSnapshot();
  for (const u of unauthSnap.users) {
    assert.equal(u.pinHash, '');
    assert.equal(u.pinSalt, '');
  }

  const badLogin = await repo.verifyPinAndLogin('9999', 'USR-01');
  assert.equal(badLogin.success, false);
  assert.equal(repo.hasValidAuthenticatedSession(), false);

  const okLogin = await repo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(okLogin.success, true);
  const meta = repo.getCredentialSecurityMetadata('USR-01');
  assert.equal(meta?.iterations, PIN_KDF_ITERATIONS);

  const snap = repo.getSnapshot();
  assert.ok(Array.isArray(snap.partnerRelationships));
  assert.notEqual(
    snap.partnerRelationships as unknown,
    snap.partyCommercialRelationships as unknown
  );
});
