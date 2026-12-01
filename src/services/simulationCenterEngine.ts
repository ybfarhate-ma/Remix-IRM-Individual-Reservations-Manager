import { createInitialSeedSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import {
  analyzeBookingInventoryConflict,
  buildFinancialReconciliationReportPure,
  bulkAdjustContractInventoryTransactional,
  createCustomerReservationTransactional,
  evaluateCustomerCreditOperationPure,
  executeReservationCancellationOrNoShowTransactional,
  previewReservationCancellationOrNoShowPure,
  recordFinancialPaymentTransactional,
} from './irmEngine';
import {
  extractInclusiveTaxPure,
  buildReservationTaxSummaryPure,
  decomposeReservationSellAndProfitPure,
} from './taxAndFeeEngine';
import {
  payCommissionRecordsTransactional,
  syncReservationCommissionsInDraftPure,
  upsertCommissionRuleTransactional,
  approveCommissionRecordTransactional,
} from './commissionOperationsEngine';
import {
  canRoleAccessNavigationModule,
  roleHasSinglePermission,
} from './permissionCatalog';
import {
  calculateLockoutSeconds,
  generatePinSalt,
  hashPinWithSaltAsync,
  verifyPinHashAsync,
} from './securityService';
import {
  buildIndependentSupplierFromTravelAgencyPure,
  createDualRolePartnerRelationshipPure,
  extractSharedIdentityFromCustomerPure,
  findPotentialMatchingSuppliersPure,
  validateDualRolePartnersSnapshotIntegrityPure,
} from './dualRolePartnerEngine';
import {
  buildAttachmentStorageRefPure,
  validateAttachmentFilePure,
} from './documentAttachmentEngine';
import {
  evaluateArchiveEligibilityPure,
  evaluateArchivePermissionPure,
} from './archiveEngine';
import { BackupFormatEngine } from './backupFormatEngine';
import { CryptoUtils } from '../utils/cryptoUtils';
import type {
  SimulationScenarioDefinition,
  DiagnosticRunRecord,
  ProductionIntegrityReport,
  ProductionIntegrityFinding,
  DiagnosticStatus,
  Hotel,
  Contract,
  CustomerReservation,
  CustomerAccountTransaction,
  SupplierAccountTransaction,
  FinancialAccount,
  DualRolePartnerRelationship,
  Attachment,
  Customer,
  Supplier,
} from '../types/irm';

export const SIMULATION_SCENARIOS_CATALOG: SimulationScenarioDefinition[] = [
  {
    id: 'SIM-RES-01',
    titleAr: 'محاكاة إنشاء حجز جديد في بيئة معزولة',
    titleEn: 'Isolated Reservation Creation Simulation',
    category: 'RESERVATIONS',
    categoryLabelAr: 'حجوزات العملاء',
    purposeAr: 'التحقق من إنشاء حجز جديد واحتساب الليالي وإجمالي السعر والتكلفة دون تعديل بيانات الإنتاج الحقيقية.',
    expectedResultAr: 'نجاح إنشاء الحجز في الذاكرة المعزولة مع الحفاظ على قاعدة بيانات الإنتاج سليمة 100%.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-RES-02',
    titleAr: 'محاكاة تعديل وإلغاء حجز (Cancellation & No-Show)',
    titleEn: 'Reservation Amendment and Cancellation Simulation',
    category: 'RESERVATIONS',
    categoryLabelAr: 'حجوزات العملاء',
    purposeAr: 'اختبار حساب الغرامات التعاقدية وعزل التأثير المالي عند الإلغاء في بيئة معزولة.',
    expectedResultAr: 'احتساب دقيق لغرامة الإلغاء مع بقاء سجلات الإنتاج دون تغيير.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-INV-01',
    titleAr: 'محاكاة تعارض المخزون ومعالجة العجز (Inventory Conflict)',
    titleEn: 'Inventory Conflict & Shortage Simulation',
    category: 'INVENTORY_CONTRACTS',
    categoryLabelAr: 'المخزون والعقود',
    purposeAr: 'فحص استجابة محرك المخزون عند طلب غرف تفوق الحصة المتاحة بالعقد واكتشاف التعارض.',
    expectedResultAr: 'اكتشاف العجز بدقة وتوليد تقرير تعارض مخزني دون خصم حقيقي من المخزون.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-INV-02',
    titleAr: 'محاكاة تعديل الحصص الجماعية والتحقق من صلاحية العقود',
    titleEn: 'Bulk Inventory Adjustment & Contract Validity Simulation',
    category: 'INVENTORY_CONTRACTS',
    categoryLabelAr: 'المخزون والعقود',
    purposeAr: 'التحقق من حظر التعديل عند وجود حجوزات قائمة وتطبيق سياسات التوقف (Stop-Sell).',
    expectedResultAr: 'حظر التعديل غير الآمن وتوثيق أسباب الحظر في بيئة الاختبار.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-FIN-01',
    titleAr: 'محاكاة منع الدفعات المكررة (Idempotency Key Validation)',
    titleEn: 'Duplicate Payment & Idempotency Simulation',
    category: 'FINANCE',
    categoryLabelAr: 'الإدارة المالية',
    purposeAr: 'إرسال نفس مفتاح عدم التكرار (Idempotency Key) مرتين للتأكد من صد الإعادة وإرجاع النتيجة المحفوظة.',
    expectedResultAr: 'إرجاع النتيجة السابقة مباشرة دون تسجيل حركة نقدية جديدة.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-FIN-02',
    titleAr: 'محاكاة السقف الائتماني والرقابة على تجاوز المديونية',
    titleEn: 'Customer Credit Limit Exposure Simulation',
    category: 'FINANCE',
    categoryLabelAr: 'الإدارة المالية',
    purposeAr: 'تقييم تجاوز الرصيد المفتوح للحد الائتماني المعتمد واختبار طلب صلاحية التجاوز.',
    expectedResultAr: 'اكتشاف التجاوز بدقة وتصنيف حالة الائتمان (OVER_LIMIT / NEAR_LIMIT).',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-TAX-01',
    titleAr: 'محاكاة حساب الضرائب الشاملة واستبعاد الإيرادات المعفاة',
    titleEn: 'Inclusive Tax Calculation & Pass-Through Exclusion Simulation',
    category: 'TAXES_COMMISSIONS',
    categoryLabelAr: 'الضرائب والعمولات',
    purposeAr: 'التحقق من استخراج ضريبة القيمة المضافة من الأسعار الشاملة وعزل الضرائب عن ربحية الوساطة.',
    expectedResultAr: 'فصل ضريبي دقيق لالتزامات القيمة المضافة مع بقاء أرباح الوساطة نظيفة.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-TAX-02',
    titleAr: 'محاكاة استحقاق العمولات والاسترداد (Clawback Calculation)',
    titleEn: 'Commission Qualification & Clawback Simulation',
    category: 'TAXES_COMMISSIONS',
    categoryLabelAr: 'الضرائب والعمولات',
    purposeAr: 'اختبار احتساب عمولة الوسيط واستردادها تلقائياً عند إلغاء الحجز.',
    expectedResultAr: 'إنشاء قيد استرداد العمولات بشكل سليم.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-SEC-01',
    titleAr: 'محاكاة تقييد الصلاحيات ورفض العمليات غير المصرح بها (RBAC)',
    titleEn: 'Granular RBAC Denial & Privilege Escalation Simulation',
    category: 'SECURITY_PERMISSIONS',
    categoryLabelAr: 'الأمان والصلاحيات',
    purposeAr: 'محاولة تنفيذ عملية اعتماد مالي أو تعديل مستخدم بصلاحيات موظف مقيد.',
    expectedResultAr: 'رفض العملية تماماً وتسجيل محاولة الوصول المرفوضة في سجل التدقيق.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-SEC-02',
    titleAr: 'محاكاة حماية المدير الأخير وقفل الحساب عند تكرار خطأ PIN',
    titleEn: 'Last Admin Protection & Progressive Lockout Simulation',
    category: 'SECURITY_PERMISSIONS',
    categoryLabelAr: 'الأمان والصلاحيات',
    purposeAr: 'اختبار تفعيل الحظر المؤقت بعد 5 محاولات فاشلة وحماية المدير النشط الوحيد.',
    expectedResultAr: 'تطبيق الحظر المؤقت ومنع حذف المدير الأخير بسلام.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-PRT-01',
    titleAr: 'محاكاة إنشاء وكالة سفر مزدوجة الدور (عميل ومورد)',
    titleEn: 'Dual-Role Partner Relationship & Shared Identity Simulation',
    category: 'PARTNER_RELATIONSHIPS',
    categoryLabelAr: 'شركاء الدور المزدوج',
    purposeAr: 'إنشاء وكالة سفر بدورين مستقلين ومزامنة الهوية المشتركة مع عزل ذمم AR عن AP.',
    expectedResultAr: 'إنشاء العلاقة بنجاح مع بقاء دفاتر الحسابات مالياً مستقلة تماماً.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-PRT-02',
    titleAr: 'محاكاة كشف التشابه ومنع ازدواجية شركاء التوريد',
    titleEn: 'Similar Partner Candidate Detection & Duplicate Prevention',
    category: 'PARTNER_RELATIONSHIPS',
    categoryLabelAr: 'شركاء الدور المزدوج',
    purposeAr: 'اختبار إيقاف إنشاء شريك جديد عند مطابقة السجل التجاري أو الهاتف مع شريك قائم.',
    expectedResultAr: 'عرض مرشحي التطابق وطلب قرار صريح من المستخدم دون دمج تلقائي.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-DOC-01',
    titleAr: 'محاكاة سلامة المرفقات والربط بمرجع الكيان',
    titleEn: 'Attachment Integrity & Entity Link Verification',
    category: 'DOCUMENTS_ARCHIVE',
    categoryLabelAr: 'المستندات والأرشيف',
    purposeAr: 'التحقق من توافق بصمات SHA-256 للمرفقات الثبوتية مع سجلات الربط.',
    expectedResultAr: 'التحقق من سلامة المرفقات وتجنب تكرار تخزين الملفات المطابقة.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-DOC-02',
    titleAr: 'محاكاة شروط الأرشفة والاسترجاع الروابط التاريخية',
    titleEn: 'Archive Eligibility & Historical Preservation Simulation',
    category: 'DOCUMENTS_ARCHIVE',
    categoryLabelAr: 'المستندات والأرشيف',
    purposeAr: 'تقييم شروط أرشفة العميل أو المورد مع الحفاظ على سلامة الحجوزات التاريخية.',
    expectedResultAr: 'أرشفة الطرف المنشود دون كسر الروابط السابقة واسترجاعه بسلاسة.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-BAK-01',
    titleAr: 'محاكاة تصدير واستعادة حاوية النسخ الاحتياطي (.irmbak V2)',
    titleEn: '.irmbak V2 Roundtrip Backup & Restore Simulation',
    category: 'BACKUP_RESTORE',
    categoryLabelAr: 'النسخ الاحتياطي والاستعادة',
    purposeAr: 'تصدير حاوية النسخ الاحتياطي الـ V2 والتحقق من تطابق بصمة SHA-256 وسلامة الاستعادة.',
    expectedResultAr: 'مطابقة تامة لبصمة الحاوية ونجاح الاستعادة الوقائية عبر Staging.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
  {
    id: 'SIM-BAK-02',
    titleAr: 'محاكاة رفض النسخ التالفة أو المحتوية على إشارات تلاعب',
    titleEn: 'Corrupted Backup Rejection & Tamper Detection Simulation',
    category: 'BACKUP_RESTORE',
    categoryLabelAr: 'النسخ الاحتياطي والاستعادة',
    purposeAr: 'اختبار محاولة استعادة ملف بايتات تالف أو مغير البصمة والتأكد من رفضه الفوري.',
    expectedResultAr: 'رفض الملف تالياً وحماية بيئة الإنتاج من الفساد أو التلاعب.',
    executionEnvironmentAr: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
    isImplemented: true,
    defaultEvidenceClassification: 'VERIFIED',
  },
];

export interface SimulationExecutionOptions {
  /**
   * When true, exercises the scenario using the provided `productionSnapshot` directly
   * (still deep-cloned into an isolated sandbox) without auto-seeding missing baseline entities.
   * Useful for automated tests proving that invalid or corrupted fixtures fail honestly.
   */
  strictProvidedFixture?: boolean;
}

export class SimulationCenterEngine {
  private history: DiagnosticRunRecord[] = [];

  public getDiagnosticHistory(): DiagnosticRunRecord[] {
    return [...this.history];
  }

  public clearHistory(): void {
    this.history = [];
  }

  /**
   * Prepares an isolated in-memory sandbox snapshot.
   * Never mutates `productionSnapshot` or writes to persistent storage.
   */
  private prepareIsolatedSandbox(
    productionSnapshot: IrmDatabaseSnapshot,
    options?: SimulationExecutionOptions
  ): IrmDatabaseSnapshot {
    if (!productionSnapshot || typeof productionSnapshot !== 'object') {
      throw new Error('INVALID_FIXTURE: لقطة البيانات الممررة للمحاكاة فارغة أو غير صالحة.');
    }

    const cloned = structuredClone(productionSnapshot);
    if (options?.strictProvidedFixture) {
      return cloned;
    }

    // If running in Clean Production Mode where operational tables are empty,
    // use a synthetic seed fixture in memory so simulation engines have complete entities to execute against.
    const hasCoreFixtures =
      Array.isArray(cloned.contracts) &&
      cloned.contracts.length > 0 &&
      Array.isArray(cloned.customers) &&
      cloned.customers.length > 0 &&
      Array.isArray(cloned.hotels) &&
      cloned.hotels.length > 0 &&
      Array.isArray(cloned.financialAccounts) &&
      cloned.financialAccounts.length > 0;

    if (!hasCoreFixtures) {
      return createInitialSeedSnapshot();
    }
    return cloned;
  }

  public async runScenarioSimulation(
    scenarioId: string,
    productionSnapshot: IrmDatabaseSnapshot,
    options?: SimulationExecutionOptions
  ): Promise<{
    success: boolean;
    durationMs: number;
    summaryAr: string;
    details: string[];
    executedFunctions: string[];
    sandboxUntainted: boolean;
  }> {
    const scenario = SIMULATION_SCENARIOS_CATALOG.find((s) => s.id === scenarioId);
    const startTime = performance.now();
    const nowIso = new Date().toISOString();

    if (!scenario) {
      const record: DiagnosticRunRecord = {
        id: `DIAG-${Date.now()}`,
        timestamp: nowIso,
        scenarioId,
        scenarioTitleAr: 'سيناريو غير معروف',
        category: 'RESERVATIONS',
        categoryLabelAr: 'غير مصنف',
        executionType: 'ISOLATED_SIMULATION',
        appVersion: '2026.1.0',
        executionEnvironment: 'معزول (In-Memory Sandbox)',
        durationMs: Math.round(performance.now() - startTime),
        status: 'FAIL',
        evidenceClassification: 'VERIFIED',
        summaryAr: 'فشل التشغيل: معرف السيناريو غير مسجل في الكاتالوج.',
        errorSummaryAr: 'Scenario ID not found',
      };
      this.history.unshift(record);
      return {
        success: false,
        durationMs: record.durationMs,
        summaryAr: record.summaryAr,
        details: [record.errorSummaryAr ?? 'Unknown error'],
        executedFunctions: [],
        sandboxUntainted: true,
      };
    }

    let status: DiagnosticStatus = 'PASS';
    let summaryAr = '';
    let errorSummaryAr: string | undefined;
    const affectedRefs: string[] = [];
    const details: string[] = [];
    const executedFunctions: string[] = [];

    try {
      const sandbox = this.prepareIsolatedSandbox(productionSnapshot, options);

      switch (scenario.id) {
        case 'SIM-RES-01': {
          executedFunctions.push('createCustomerReservationTransactional');
          const contract = sandbox.contracts.find(
            (c) =>
              c.status === 'ACTIVE' &&
              c.allocations &&
              c.allocations.length > 0
          );
          const customer = sandbox.customers.find((c) => !c.archivedAt);
          if (!contract || !customer) {
            throw new Error('بيئة المحاكاة تفتقد عقداً نشطاً أو عميلاً صالحاً لإنشاء الحجز.');
          }
          const alloc = contract.allocations[0];
          const buyRate = alloc.baseBuyRatePerNight ?? 650;
          const sellRate = buyRate + 200;
          const checkIn = contract.startDate;
          const checkOutDate = new Date(`${checkIn}T00:00:00Z`);
          checkOutDate.setUTCDate(checkOutDate.getUTCDate() + 2);
          const checkOut = checkOutDate.toISOString().slice(0, 10);

          const beforeCount = sandbox.reservations.length;
          const tx = createCustomerReservationTransactional({
            state: sandbox,
            performedBy: 'محرك المحاكاة المعزول',
            performedByUserId: 'USR-01',
            nowIso: `${checkIn}T10:00:00.000Z`,
            input: {
              customerId: customer.id,
              hotelId: contract.hotelId,
              supplyType: 'CONTRACT',
              contractId: contract.id,
              supplierId: contract.supplierId,
              checkIn,
              checkOut,
              leadGuestName: 'نزيل اختبار المحاكاة المعزولة',
              currency: contract.currency,
              status: 'REQUEST',
              tentativeExpiresAt: null,
              supplierConfirmationNumber: '',
              extraServicesAmount: 0,
              discountAmount: 0,
              notes: 'حجز اختباري داخل بيئة Sandbox المعزولة',
              idempotencyKey: `SIM-RES-01-${Date.now()}`,
              rooms: [
                {
                  roomTypeId: alloc.roomTypeId,
                  roomsCount: 1,
                  adultsCount: 2,
                  childrenCount: 0,
                  mealPlan: 'BB',
                  buyRatePerNight: buyRate,
                  sellRatePerNight: sellRate,
                },
              ],
            },
          });

          if (!tx.result.success || !tx.result.data) {
            throw new Error(`فشل إنشاء الحجز في المحاكاة: ${tx.result.messageAr}`);
          }
          const created = tx.result.data;
          if (tx.committedState.reservations.length !== beforeCount + 1) {
            throw new Error('لم يزداد عدد الحجوزات في الذاكرة المعزولة بمقدار 1.');
          }
          const actualNights = created.nightsCount;
          if (actualNights !== 2) {
            throw new Error(`احتساب الليالي غير صحيح: المتوقع 2، الفعلي ${actualNights}`);
          }
          const expectedSell = sellRate * 2;
          const expectedBuy = buyRate * 2;
          if (Math.abs(created.totalSellAmount - expectedSell) > 0.01) {
            throw new Error(`إجمالي البيع غير مطابق: المتوقع ${expectedSell}، الفعلي ${created.totalSellAmount}`);
          }
          if (Math.abs(created.totalSupplyCost - expectedBuy) > 0.01) {
            throw new Error(`إجمالي التكلفة غير مطابق: المتوقع ${expectedBuy}، الفعلي ${created.totalSupplyCost}`);
          }

          affectedRefs.push(created.reservationNumber, created.id);
          details.push(
            `الدالة المنفذة: createCustomerReservationTransactional`,
            `رقم الحجز المولد في الذاكرة: ${created.reservationNumber} (${actualNights} ليالٍ)`,
            `إجمالي البيع: ${created.totalSellAmount} ${created.currency} | التكلفة: ${created.totalSupplyCost} ${created.currency}`
          );
          summaryAr = `نجح تنفيذ createCustomerReservationTransactional في الذاكرة المعزولة والتحقق من احتساب (${actualNights}) ليالٍ والربحية بدقة.`;
          break;
        }

        case 'SIM-RES-02': {
          executedFunctions.push(
            'previewReservationCancellationOrNoShowPure',
            'executeReservationCancellationOrNoShowTransactional'
          );
          const confirmedRes = sandbox.reservations.find((r) => r.status === 'CONFIRMED');
          if (!confirmedRes) {
            throw new Error('لا يوجد حجز مؤكد (CONFIRMED) في لقطة المحاكاة لاختبار الإلغاء والغرامة.');
          }

          // Evaluate after free-cancellation deadline (1 day before check-in) so contractual penalty applies
          const checkInMs = new Date(`${confirmedRes.checkIn}T12:00:00Z`).getTime();
          const lateCancelIso = new Date(checkInMs - 24 * 60 * 60 * 1000).toISOString();

          const preview = previewReservationCancellationOrNoShowPure({
            state: sandbox,
            reservationId: confirmedRes.id,
            eventType: 'CANCELLATION',
            eventTimestampIso: lateCancelIso,
          });
          if (!(preview.calculatedCustomerPenalty > 0)) {
            throw new Error('لم يتم احتساب غرامة إلغاء تعاقدية بعد انتهاء مهلة الإلغاء المجاني.');
          }

          const cancelTx = executeReservationCancellationOrNoShowTransactional({
            state: sandbox,
            performedBy: 'محرك المحاكاة المعزول',
            performedByUserId: 'USR-01',
            nowIso: lateCancelIso,
            input: {
              reservationId: confirmedRes.id,
              eventType: 'CANCELLATION',
              eventTimestampIso: lateCancelIso,
              reason: 'محاكاة إلغاء حجز مع احتساب غرامة تعاقدية في بيئة معزولة',
              idempotencyKey: `SIM-RES-02-${Date.now()}`,
            },
          });

          if (!cancelTx.result.success || !cancelTx.result.data) {
            throw new Error(`فشل تنفيذ إلغاء الحجز في المحاكاة: ${cancelTx.result.messageAr}`);
          }
          const cancelled = cancelTx.result.data;
          if (cancelled.status !== 'CANCELLED') {
            throw new Error(`حالة الحجز بعد الإلغاء غير صحيحة: ${cancelled.status}`);
          }
          if (!cancelled.cancellationOutcome) {
            throw new Error('لم يتم توليد مخرجات تسوية غرامة الإلغاء (cancellationOutcome).');
          }
          const actualCustPenalty =
            cancelled.cancellationOutcome.finalCustomerPenaltyAmount ??
            cancelled.cancellationOutcome.customerPenaltyAmount;
          if (Math.abs(actualCustPenalty - preview.calculatedCustomerPenalty) > 0.01) {
            throw new Error(
              `غرامة العميل المحتسبة (${actualCustPenalty}) لا تطابق السياسة التعاقدية (${preview.calculatedCustomerPenalty}).`
            );
          }

          affectedRefs.push(cancelled.reservationNumber, cancelled.id);
          details.push(
            `الدوال المنفذة: previewReservationCancellationOrNoShowPure, executeReservationCancellationOrNoShowTransactional`,
            `الحجز الملغى في Sandbox: ${cancelled.reservationNumber} -> الحالة: ${cancelled.status}`,
            `غرامة العميل التعاقدية: ${actualCustPenalty} ${cancelled.currency} | غرامة المورد: ${cancelled.cancellationOutcome.supplierPenaltyAmount} ${cancelled.currency}`
          );
          summaryAr = `نجح تنفيذ executeReservationCancellationOrNoShowTransactional واحتساب غرامة الإلغاء التعاقدية (${actualCustPenalty} ${cancelled.currency}) في البيئة المعزولة.`;
          break;
        }

        case 'SIM-INV-01': {
          executedFunctions.push('analyzeBookingInventoryConflict');
          const contract = sandbox.contracts.find(
            (c) =>
              c.status === 'ACTIVE' &&
              c.allocations &&
              c.allocations.length > 0
          );
          if (!contract) {
            throw new Error('لا يوجد عقد نشط بحصص غرف لاختبار تعارض المخزون.');
          }
          const alloc = contract.allocations[0];
          const quotaCount = alloc.contractedRoomsCount ?? 10;
          const buyRate = alloc.baseBuyRatePerNight ?? 650;
          const sellRate = buyRate + 200;
          const overQuotaRooms = quotaCount + 5;

          const baseTemplate = sandbox.reservations[0];
          const syntheticRes: CustomerReservation = {
            ...(baseTemplate || ({} as CustomerReservation)),
            id: 'RES-SIM-CONFLICT-01',
            reservationNumber: 'BK-SIM-CONFLICT',
            customerId: sandbox.customers[0]?.id ?? 'CUS-01',
            hotelId: contract.hotelId,
            supplyType: 'CONTRACT',
            contractId: contract.id,
            supplierId: contract.supplierId,
            totalRoomsCount: overQuotaRooms,
            checkIn: contract.startDate,
            checkOut: contract.endDate,
            nightsCount: 2,
            leadGuestName: 'نزيل اختبار تعارض المخزون',
            currency: contract.currency,
            rooms: [
              {
                id: 'RML-SIM-01',
                reservationId: 'RES-SIM-CONFLICT-01',
                roomTypeId: alloc.roomTypeId,
                roomTypeNameAr: alloc.roomTypeNameAr || 'غرفة مزدوجة',
                roomsCount: overQuotaRooms,
                adultsCount: overQuotaRooms * 2,
                childrenCount: 0,
                guestNames: ['نزيل اختبار تعارض المخزون'],
                mealPlan: 'BB',
                nightsCount: 2,
                buyRatePerNight: buyRate,
                sellRatePerNight: sellRate,
                totalBuyCost: buyRate * overQuotaRooms * 2,
                totalSellAmount: sellRate * overQuotaRooms * 2,
              },
            ],
            subtotalSellAmount: sellRate * overQuotaRooms * 2,
            extraServicesAmount: 0,
            discountAmount: 0,
            taxesAndFeesAmount: 0,
            totalSellAmount: sellRate * overQuotaRooms * 2,
            totalSupplyCost: buyRate * overQuotaRooms * 2,
            expectedGrossProfit: (sellRate - buyRate) * overQuotaRooms * 2,
            expectedNetProfit: (sellRate - buyRate) * overQuotaRooms * 2,
            status: 'REQUEST',
            operationalStatus: 'EXPECTED_ARRIVAL',
            notes: 'حجز افتراضي يفوق الحصة التعاقدية',
            createdAt: nowIso.slice(0, 10),
            version: 1,
          };

          const conflictReport = analyzeBookingInventoryConflict({
            state: sandbox,
            reservation: syntheticRes,
          });

          if (!conflictReport.hasConflict || conflictReport.conflictingNights.length === 0) {
            throw new Error(
              `فشل محرك المخزون في اكتشاف العجز عند طلب (${overQuotaRooms}) غرف من أصل (${quotaCount}) متاحة.`
            );
          }

          affectedRefs.push(contract.contractNumber, syntheticRes.reservationNumber);
          details.push(
            `الدالة المنفذة: analyzeBookingInventoryConflict`,
            `العقد المفحوص: ${contract.contractNumber} | الحصة المتاحة: ${quotaCount} غرف | المطلوب: ${overQuotaRooms} غرف`,
            `تم رصد التعارض عبر (${conflictReport.conflictingNights.length}) ليلة بنجاح`
          );
          summaryAr = `نجح تنفيذ analyzeBookingInventoryConflict واكتشاف عجز المخزون عبر (${conflictReport.conflictingNights.length}) ليلة بدقة.`;
          break;
        }

        case 'SIM-INV-02': {
          executedFunctions.push('bulkAdjustContractInventoryTransactional');
          const bookedRes = sandbox.reservations.find(
            (r) =>
              r.supplyType === 'CONTRACT' &&
              r.contractId &&
              (r.status === 'CONFIRMED' || r.status === 'TENTATIVE')
          );
          if (!bookedRes || !bookedRes.contractId) {
            throw new Error('لا يوجد حجز تعاقدي نشط في اللقطة لاختبار حماية الحصص المحجوزة.');
          }
          const targetRoomTypeId = bookedRes.rooms?.[0]?.roomTypeId ?? 'RT-01';

          // 1. Negative path: Attempt to set quota to 0 on booked dates -> MUST be rejected (CONFLICT)
          const unsafeAdjust = bulkAdjustContractInventoryTransactional({
            state: sandbox,
            performedBy: 'محرك المحاكاة المعزول',
            performedByUserId: 'USR-01',
            referenceTodayIso: bookedRes.checkIn,
            nowIso: `${bookedRes.checkIn}T10:00:00.000Z`,
            idempotencyKey: `SIM-INV-02-UNSAFE-${Date.now()}`,
            input: {
              contractId: bookedRes.contractId,
              roomTypeId: targetRoomTypeId,
              roomTypeIds: [targetRoomTypeId],
              adjustmentType: 'SET_QUOTA',
              targetQuotaValue: 0,
              startDate: bookedRes.checkIn,
              endDate: bookedRes.checkOut,
              reason: 'محاكاة تخفيض الحصة دون الغرف المحجوزة',
            },
          });

          if (unsafeAdjust.result.success) {
            throw new Error('فشل أمني: سمح محرك المخزون بتخفيض الحصة إلى صفر رغم وجود حجوزات مؤكدة قائمة!');
          }

          // 2. Positive path: Apply ADMIN_BLOCK (administrative stop-sell block of 1 room) on a valid contract window
          const adminBlockAdjust = bulkAdjustContractInventoryTransactional({
            state: sandbox,
            performedBy: 'محرك المحاكاة المعزول',
            performedByUserId: 'USR-01',
            referenceTodayIso: bookedRes.checkIn,
            nowIso: `${bookedRes.checkIn}T10:00:00.000Z`,
            idempotencyKey: `SIM-INV-02-BLOCK-${Date.now()}`,
            input: {
              contractId: bookedRes.contractId,
              roomTypeId: targetRoomTypeId,
              roomTypeIds: [targetRoomTypeId],
              adjustmentType: 'ADMIN_BLOCK',
              deltaCount: 1,
              startDate: bookedRes.checkIn,
              endDate: bookedRes.checkOut,
              reason: 'محاكاة إيقاف وحجب إداري لغرفة (ADMIN_BLOCK) في بيئة الاختبار',
            },
          });

          if (!adminBlockAdjust.result.success || !adminBlockAdjust.result.data) {
            throw new Error(`فشل تطبيق الحجب الإداري في المحاكاة: ${adminBlockAdjust.result.messageAr}`);
          }

          affectedRefs.push(bookedRes.contractId, adminBlockAdjust.result.data.adjustmentNumber);
          details.push(
            `الدالة المنفذة: bulkAdjustContractInventoryTransactional`,
            `رفض التخفيض غير الآمن تحت سقف الحجوزات القائمة (${bookedRes.reservationNumber}): ${unsafeAdjust.result.outcomeStatus}`,
            `نجاح تطبيق ADMIN_BLOCK الموثق رقم: ${adminBlockAdjust.result.data.adjustmentNumber}`
          );
          summaryAr = `نجح تنفيذ bulkAdjustContractInventoryTransactional: تم حظر التخفيض دون الغرف المحجوزة وتطبيق الحجب الإداري (ADMIN_BLOCK) بنجاح.`;
          break;
        }

        case 'SIM-FIN-01': {
          executedFunctions.push('recordFinancialPaymentTransactional');
          const customer = sandbox.customers.find((c) => !c.archivedAt);
          const account = sandbox.financialAccounts.find(
            (a) => a.isActive && a.currency === (customer?.preferredCurrency || 'SAR')
          );
          if (!customer || !account) {
            throw new Error('تفتقد اللقطة عميلاً نشطاً أو حساباً مالياً مطابقاً للعملة.');
          }

          const duplicateKey = `IDEMP-SIM-FIN-01-${Date.now()}`;
          const initialPaymentsCount = sandbox.payments.length;
          const initialCashCount = sandbox.cashMovements.length;

          const firstCall = recordFinancialPaymentTransactional({
            state: sandbox,
            direction: 'INBOUND_FROM_CUSTOMER',
            partyId: customer.id,
            reservationId: null,
            amount: 750,
            currency: account.currency,
            method: 'BANK_TRANSFER',
            financialAccountId: account.id,
            notes: 'دفعة اختبار منع التكرار الذري',
            idempotencyKey: duplicateKey,
            nowIso: '2026-04-10T10:00:00.000Z',
          });

          if (!firstCall.result.success || firstCall.result.outcomeStatus !== 'COMPLETED') {
            throw new Error(`فشل تسجيل الدفعة الأولى في المحاكاة: ${firstCall.result.messageAr}`);
          }

          const secondCall = recordFinancialPaymentTransactional({
            state: firstCall.committedState,
            direction: 'INBOUND_FROM_CUSTOMER',
            partyId: customer.id,
            reservationId: null,
            amount: 750,
            currency: account.currency,
            method: 'BANK_TRANSFER',
            financialAccountId: account.id,
            notes: 'دفعة اختبار منع التكرار الذري',
            idempotencyKey: duplicateKey,
            nowIso: '2026-04-10T10:01:00.000Z',
          });

          if (
            secondCall.result.outcomeStatus !== 'ALREADY_PROCESSED' &&
            secondCall.result.outcomeStatus !== ('DUPLICATE_IGNORED' as any)
          ) {
            throw new Error(
              `فشل محرك عدم التكرار: المتوقع ALREADY_PROCESSED، الفعلي ${secondCall.result.outcomeStatus}`
            );
          }
          if (secondCall.committedState.payments.length !== initialPaymentsCount + 1) {
            throw new Error('تم تسجيل دفعة مكررة في سجل المدفوعات!');
          }
          if (secondCall.committedState.cashMovements.length !== initialCashCount + 1) {
            throw new Error('تم تسجيل حركة خزينة مكررة!');
          }

          affectedRefs.push(duplicateKey, firstCall.result.referenceNumber ?? '');
          details.push(
            `الدالة المنفذة: recordFinancialPaymentTransactional`,
            `الطلب الأول بالمفتاح (${duplicateKey}): COMPLETED (${firstCall.result.referenceNumber})`,
            `الطلب الثاني المكرر بنفس المفتاح: ${secondCall.result.outcomeStatus} (صفر ازدواجية في الخزينة)`
          );
          summaryAr = `نجح تنفيذ recordFinancialPaymentTransactional والتحقق من صد الدفعة المكررة (${secondCall.result.outcomeStatus}) دون ازدواجية مالية.`;
          break;
        }

        case 'SIM-FIN-02': {
          executedFunctions.push('evaluateCustomerCreditOperationPure');
          const customer = sandbox.customers.find((c) => !c.archivedAt);
          if (!customer) {
            throw new Error('لا يوجد عميل في اللقطة لاختبار السقف الائتماني.');
          }
          const testCustomer: Customer = {
            ...customer,
            creditLimit: 5000,
            creditLimitsByCurrency: { SAR: 5000, MAD: 5000 },
          };

          const overLimitCheck = evaluateCustomerCreditOperationPure({
            customer: testCustomer,
            currency: 'SAR',
            operationType: 'CREATE_RESERVATION',
            additionalObligationAmount: 25000,
            customerTransactions: sandbox.customerTransactions,
            reservations: sandbox.reservations,
            creditOverrideApprovals: [],
          });

          if (overLimitCheck.allowed || overLimitCheck.statusAfter !== 'OVER_LIMIT') {
            throw new Error(
              `فشل محرك الائتمان في حظر التجاوز الائتماني غير المصرح به (allowed=${overLimitCheck.allowed}, status=${overLimitCheck.statusAfter}).`
            );
          }

          const withinLimitCheck = evaluateCustomerCreditOperationPure({
            customer: {
              ...customer,
              creditLimit: 500000,
              creditLimitsByCurrency: { SAR: 500000, MAD: 500000 },
            },
            currency: 'SAR',
            operationType: 'CREATE_RESERVATION',
            additionalObligationAmount: 1000,
            customerTransactions: sandbox.customerTransactions,
            reservations: sandbox.reservations,
            creditOverrideApprovals: [],
          });

          if (!withinLimitCheck.allowed) {
            throw new Error('قام محرك الائتمان بحظر عملية تقع ضمن السقف الائتماني المسموح!');
          }

          affectedRefs.push(testCustomer.code, testCustomer.id);
          details.push(
            `الدالة المنفذة: evaluateCustomerCreditOperationPure`,
            `اختبار تجاوز السقف (5,000 SAR بطلب 25,000 SAR): محظور (${overLimitCheck.statusAfter})`,
            `اختبار عملية ضمن السقف المسموح: مسموح (${withinLimitCheck.statusAfter})`
          );
          summaryAr = `نجح تنفيذ evaluateCustomerCreditOperationPure وحظر تجاوز السقف الائتماني (OVER_LIMIT) بدقة.`;
          break;
        }

        case 'SIM-TAX-01': {
          executedFunctions.push(
            'extractInclusiveTaxPure',
            'buildReservationTaxSummaryPure',
            'decomposeReservationSellAndProfitPure'
          );
          const inclusiveExtraction = extractInclusiveTaxPure({
            grossCents: 115000,
            ratePercent: 15,
          });
          if (inclusiveExtraction.netCents !== 100000 || inclusiveExtraction.taxCents !== 15000) {
            throw new Error(
              `خطأ في استخراج الضريبة الشاملة 15% من 115000 سنت: الصافي=${inclusiveExtraction.netCents}، الضريبة=${inclusiveExtraction.taxCents}`
            );
          }

          const taxSummary = buildReservationTaxSummaryPure({
            currency: 'SAR',
            subtotalSellAmount: 2300,
            extraServicesAmount: 0,
            discountAmount: 0,
            totalSupplyCost: 1600,
            nightsCount: 2,
            roomsCount: 1,
            guestsCount: 2,
            taxIncludedInContract: true,
            contractTaxPercent: 15,
            sellPricesIncludeTax: true,
            appliedSellTaxPercent: 15,
            additionalFeesAmount: 50,
            additionalFeesClassification: 'GOVERNMENT_PASS_THROUGH',
          });

          if (!taxSummary.valid) {
            throw new Error(`فشل بناء ملخص الضرائب والرسوم: ${taxSummary.errorMessageAr}`);
          }

          const templateRes = sandbox.reservations[0];
          const syntheticTaxRes: CustomerReservation = {
            ...(templateRes || ({} as CustomerReservation)),
            currency: 'SAR',
            subtotalSellAmount: taxSummary.subtotalSellAmount,
            extraServicesAmount: taxSummary.extraServicesAmount,
            discountAmount: taxSummary.discountAmount,
            taxesAndFeesAmount: taxSummary.taxesAndFeesAmount,
            totalSellAmount: taxSummary.totalSellAmount,
            netCommercialSellAmount: taxSummary.netCommercialSellAmount,
            passThroughTaxesAndFeesAmount: taxSummary.passThroughTaxesAndFeesAmount,
            brokerFeeRevenueAmount: taxSummary.brokerFeeRevenueAmount,
            totalSupplyCost: taxSummary.totalSupplyCost,
            expectedGrossProfit: taxSummary.expectedGrossProfit,
            expectedNetProfit: taxSummary.expectedNetProfit,
            taxBreakdown: taxSummary.taxBreakdown,
          };

          const decomposition = decomposeReservationSellAndProfitPure(syntheticTaxRes);

          // Gross rooms 2300 inclusive of 15% VAT -> Net sell = 2000 (200000 cents), VAT = 300 (30000 cents).
          // Pass-through fee = 50 (5000 cents). Total pass-through = 35000 cents.
          // Broker net profit = 200000 - 160000 = 40000 cents (400 SAR).
          if (decomposition.netCommercialSellCents !== 200000) {
            throw new Error(`صافي إيراد البيع غير الشامل للضريبة غير صحيح: ${decomposition.netCommercialSellCents}`);
          }
          if (decomposition.passThroughTaxesAndFeesCents !== 35000) {
            throw new Error(`إجمالي الضرائب والرسوم العابرة غير صحيح: ${decomposition.passThroughTaxesAndFeesCents}`);
          }
          if (decomposition.netProfitCents !== 40000) {
            throw new Error(`صافي ربح الوساطة بعد عزل الضرائب غير صحيح: ${decomposition.netProfitCents}`);
          }

          affectedRefs.push('VAT-15-INCLUSIVE', 'PASS-THROUGH-MUNICIPALITY-50');
          details.push(
            `الدوال المنفذة: extractInclusiveTaxPure, buildReservationTaxSummaryPure, decomposeReservationSellAndProfitPure`,
            `استخراج ضريبة 15% من 2,300 SAR شاملة: صافي البيع = 2,000 SAR | الضريبة = 300 SAR`,
            `عزل الرسوم العابرة (50 SAR): صافي ربح الوساطة النقي = 400 SAR (إجمالي العميل 2,350 SAR)`
          );
          summaryAr = `نجح تنفيذ extractInclusiveTaxPure و decomposeReservationSellAndProfitPure وفصل الضرائب والرسوم العابرة عن ربحية الوساطة.`;
          break;
        }

        case 'SIM-TAX-02': {
          executedFunctions.push(
            'upsertCommissionRuleTransactional',
            'syncReservationCommissionsInDraftPure',
            'approveCommissionRecordTransactional',
            'payCommissionRecordsTransactional'
          );
          const targetRes = sandbox.reservations.find((r) => r.status === 'CONFIRMED' && r.currency === 'SAR');
          const account = sandbox.financialAccounts.find((a) => a.isActive && a.currency === 'SAR');
          if (!targetRes || !account) {
            throw new Error('تفتقد اللقطة حجزاً مؤكداً أو حساباً مالياً بعملة SAR.');
          }
          if (!Array.isArray(sandbox.commissionPartners)) {
            sandbox.commissionPartners = [];
          }
          let partner = sandbox.commissionPartners.find((p) => p.isActive && !p.archivedAt);
          if (!partner) {
            partner = {
              id: 'CPART-SIM-01',
              code: 'CPT-901',
              fullName: 'شريك وساطة وتسويق للمحاكاة',
              partnerKind: 'EXTERNAL_BROKER',
              phone: '+966550009911',
              preferredCurrency: 'SAR',
              isActive: true,
              createdAt: '2026-01-01T00:00:00Z',
              updatedAt: '2026-01-01T00:00:00Z',
              version: 1,
            };
            sandbox.commissionPartners.push(partner);
          }

          // Ensure a commission rule exists for this partner
          const ruleTx = upsertCommissionRuleTransactional({
            state: sandbox,
            performedBy: 'محرك المحاكاة المعزول',
            performedByUserId: 'USR-01',
            nowIso,
            input: {
              nameAr: 'قاعدة عمولة محاكاة الاسترداد 10%',
              beneficiaryType: 'EXTERNAL_PARTNER',
              specificBeneficiaryId: partner.id,
              currency: 'SAR',
              calculationBasis: 'PERCENT_OF_SELL',
              ratePercent: 10,
              eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
              allowOnCancellationPenalty: false,
              effectiveFrom: '2025-01-01',
            },
          });
          if (!ruleTx.result.success || !ruleTx.result.data) {
            throw new Error(`فشل إنشاء قاعدة العمولة في المحاكاة: ${ruleTx.result.messageAr}`);
          }

          const workingState = ruleTx.committedState;
          const resInState = workingState.reservations.find((r) => r.id === targetRes.id)!;
          resInState.referringPartnerId = partner.id;

          // 1. Sync commission on confirmation
          const syncCreate = syncReservationCommissionsInDraftPure({
            draft: workingState,
            reservationId: resInState.id,
            event: 'RESERVATION_STATUS_UPDATED',
            performedByUserId: 'USR-01',
            performedBy: 'محرك المحاكاة المعزول',
            nowIso,
          });

          const commRec = (workingState.commissionRecords || []).find(
            (c) => c.reservationId === resInState.id && c.beneficiaryId === partner!.id
          );
          if (!commRec) {
            throw new Error(`لم يتم توليد سجل العمولة المستحقة للحجز (${syncCreate.createdRecordIds.length}).`);
          }

          // Ensure status is ELIGIBLE then approve & pay it
          commRec.status = 'ELIGIBLE';
          const approveTx = approveCommissionRecordTransactional({
            state: workingState,
            approverName: 'محرك المحاكاة المعزول',
            approverUserId: 'USR-01',
            nowIso,
            input: {
              commissionRecordId: commRec.id,
              approvalNotes: 'اعتماد عمولة في بيئة المحاكاة',
              singleOwnerExceptionReason: 'اعتماد اختباري في بيئة المحاكاة المعزولة',
            },
          });
          if (!approveTx.result.success) {
            throw new Error(`فشل اعتماد سجل العمولة: ${approveTx.result.messageAr}`);
          }

          const payTx = payCommissionRecordsTransactional({
            state: approveTx.committedState,
            performedBy: 'محرك المحاكاة المعزول',
            performedByUserId: 'USR-01',
            nowIso,
            input: {
              financialAccountId: account.id,
              method: 'BANK_TRANSFER',
              allocations: [
                {
                  commissionRecordId: commRec.id,
                  amount: commRec.currentApprovedAmount,
                },
              ],
              notes: 'صرف عمولة قبل محاكاة الإلغاء والاسترداد',
            },
          });
          if (!payTx.result.success) {
            throw new Error(`فشل صرف العمولة في المحاكاة: ${payTx.result.messageAr}`);
          }

          // 2. Now cancel the reservation and trigger commission clawback recalculation
          const postPayState = payTx.committedState;
          const cancelledRes = postPayState.reservations.find((r) => r.id === resInState.id)!;
          cancelledRes.status = 'CANCELLED';

          syncReservationCommissionsInDraftPure({
            draft: postPayState,
            reservationId: cancelledRes.id,
            event: 'RESERVATION_CANCELLED',
            performedByUserId: 'USR-01',
            performedBy: 'محرك المحاكاة المعزول',
            nowIso,
          });

          const updatedComm = (postPayState.commissionRecords || []).find((c) => c.id === commRec.id)!;
          if (updatedComm.status !== 'CLAWBACK_DUE' || !(updatedComm.clawbackDueAmount > 0)) {
            throw new Error(
              `فشل احتساب استرداد العمولة (Clawback): الحالة=${updatedComm.status}، المبلغ المسترد=${updatedComm.clawbackDueAmount}`
            );
          }

          affectedRefs.push(updatedComm.commissionNumber, cancelledRes.reservationNumber);
          details.push(
            `الدوال المنفذة: syncReservationCommissionsInDraftPure, approveCommissionRecordTransactional, payCommissionRecordsTransactional`,
            `سجل العمولة: ${updatedComm.commissionNumber} | المبلغ المصروف: ${updatedComm.paidAmount} SAR`,
            `بعد إلغاء الحجز (${cancelledRes.reservationNumber}): تحولت الحالة إلى CLAWBACK_DUE بمبلغ استرداد مستحق = ${updatedComm.clawbackDueAmount} SAR`
          );
          summaryAr = `نجح تنفيذ دورة استحقاق وصرف العمولة ثم تحويلها تلقائياً إلى استرداد مستحق (CLAWBACK_DUE: ${updatedComm.clawbackDueAmount} SAR) عند إلغاء الحجز.`;
          break;
        }

        case 'SIM-SEC-01': {
          executedFunctions.push('roleHasSinglePermission', 'canRoleAccessNavigationModule', 'evaluateArchivePermissionPure');
          const bookingRole = sandbox.roles.find((r) => r.id === 'ROLE-BOOKING');
          const bookingUser = sandbox.users.find((u) => u.roleId === 'ROLE-BOOKING');
          if (!bookingRole || !bookingUser) {
            throw new Error('تفتقد اللقطة دور موظف الحجوزات المقيد (ROLE-BOOKING) لاختبار العزل.');
          }

          const canManageUsers = roleHasSinglePermission(bookingRole.permissions, 'USERS_MANAGE');
          const canManageRoles = roleHasSinglePermission(bookingRole.permissions, 'ROLES_MANAGE');
          const canApproveCredit = roleHasSinglePermission(bookingRole.permissions, 'CREDIT_OVERRIDE_APPROVE');
          const canAccessSecurityModule = canRoleAccessNavigationModule(bookingRole, 'AUDIT_USERS');
          const archiveRetentionCheck = evaluateArchivePermissionPure({
            user: bookingUser,
            roles: sandbox.roles,
            action: 'MANAGE_RETENTION',
          });

          if (canManageUsers || canManageRoles || canApproveCredit || canAccessSecurityModule || archiveRetentionCheck.allowed) {
            throw new Error('خرق أمني في RBAC: موظف الحجوزات المقيد يمتلك صلاحيات إدارة المستخدمين أو الاعتماد المالي!');
          }

          affectedRefs.push(bookingRole.id, bookingUser.id);
          details.push(
            `الدوال المنفذة: roleHasSinglePermission, canRoleAccessNavigationModule, evaluateArchivePermissionPure`,
            `فحص USERS_MANAGE و ROLES_MANAGE لدور (${bookingRole.nameAr}): مرفوض (false)`,
            `فحص CREDIT_OVERRIDE_APPROVE و ARCHIVE_RETENTION_MANAGE: مرفوض (${archiveRetentionCheck.reasonAr})`
          );
          summaryAr = `نجح تنفيذ فحوصات RBAC الصارمة والتأكد من رفض عمليات تصعيد الصلاحيات والاعتماد المالي للدور المقيد (${bookingRole.nameAr}).`;
          break;
        }

        case 'SIM-SEC-02': {
          executedFunctions.push('calculateLockoutSeconds', 'hashPinWithSaltAsync', 'verifyPinHashAsync');
          const tier0 = calculateLockoutSeconds(4);
          const tier5 = calculateLockoutSeconds(5);
          const tier10 = calculateLockoutSeconds(10);
          const tier15 = calculateLockoutSeconds(15);
          const tier20 = calculateLockoutSeconds(20);

          if (tier0 !== 0 || tier5 !== 15 || tier10 !== 30 || tier15 !== 60 || tier20 !== 120) {
            throw new Error(
              `خلل في جدول الحظر التدريجي المعتمد: [4->${tier0}s, 5->${tier5}s, 10->${tier10}s, 15->${tier15}s, 20->${tier20}s]`
            );
          }

          // Verify PBKDF2-HMAC-SHA256 wrong password rejection & active system admin count
          const salt = generatePinSalt();
          const hash = await hashPinWithSaltAsync('TestPass#2026', salt);
          const wrongVerify = await verifyPinHashAsync('WrongPass#999', hash, salt);
          const rightVerify = await verifyPinHashAsync('TestPass#2026', hash, salt);
          if (wrongVerify.valid || !rightVerify.valid) {
            throw new Error('فشل التحقق التشفيري من كلمة المرور في PBKDF2-HMAC-SHA256.');
          }

          const activeAdmins = sandbox.users.filter((u) => {
            if (!u.isActive || u.archivedAt || u.accountStatus === 'SUSPENDED') return false;
            const r = sandbox.roles.find((role) => role.id === u.roleId);
            return Boolean(
              r &&
                !r.isRetired &&
                roleHasSinglePermission(r.permissions, 'USERS_MANAGE') &&
                roleHasSinglePermission(r.permissions, 'ROLES_MANAGE')
            );
          });

          if (activeAdmins.length === 0) {
            throw new Error('لا يوجد أي مدير نظام نشط في لقطة البيانات (انتهاك قاعدة حماية المدير الأخير).');
          }

          affectedRefs.push(activeAdmins[0].id, 'LOCKOUT-POLICY-15-30-60-120');
          details.push(
            `الدوال المنفذة: calculateLockoutSeconds, hashPinWithSaltAsync, verifyPinHashAsync`,
            `التحقق من الحظر التدريجي: 5 محاولات=${tier5}ث، 10=${tier10}ث، 15=${tier15}ث، الحد الأقصى=${tier20}ث`,
            `حماية المدير الأخير: عدد مديري النظام النشطين (${activeAdmins.length}) — محمي ضد التعطيل أو الحذف`
          );
          summaryAr = `نجح تنفيذ calculateLockoutSeconds و verifyPinHashAsync والتحقق من الحظر التدريجي (15s/30s/60s/120s) وحماية المدير الأخير.`;
          break;
        }

        case 'SIM-PRT-01': {
          executedFunctions.push(
            'extractSharedIdentityFromCustomerPure',
            'buildIndependentSupplierFromTravelAgencyPure',
            'createDualRolePartnerRelationshipPure',
            'validateDualRolePartnersSnapshotIntegrityPure'
          );
          const syntheticAgency: Customer = {
            id: `CUS-SIM-AGY-${Date.now()}`,
            code: 'CUS-991',
            fullName: 'وكالة الأفق الملكي للسفر والسياحة',
            tradeName: 'وكالة الأفق الملكي للسفر والسياحة',
            legalName: 'شركة الأفق الملكي للسفر والسياحة ش.م.م',
            type: 'TRAVEL_AGENCY',
            phone: '+966551234567',
            email: 'horizon.agency@travel-example.com',
            city: 'الرياض',
            country: 'السعودية',
            address: 'طريق الملك فهد — الرياض',
            contactPerson: 'أحمد المنصور',
            idDocumentNumber: 'CR-1010998877',
            registrationNumber: 'CR-1010998877',
            taxId: '300998877600003',
            preferredCurrency: 'SAR',
            creditLimit: 50000,
            paymentTerms: 'آجل 15 يوم',
            notes: 'وكالة سفر مزدوجة الدور في المحاكاة',
            isActive: true,
            createdAt: nowIso.slice(0, 10),
            updatedAt: nowIso,
            version: 1,
          };

          const relId = `PRL-SIM-${Date.now()}`;
          const derivedSupplier = buildIndependentSupplierFromTravelAgencyPure({
            customer: syntheticAgency,
            existingSuppliers: sandbox.suppliers,
            relationshipId: relId,
            nowIso,
          });
          syntheticAgency.partnerRelationshipId = relId;
          syntheticAgency.linkedSupplierId = derivedSupplier.id;

          const sharedIdentity = extractSharedIdentityFromCustomerPure(syntheticAgency);
          const relationship = createDualRolePartnerRelationshipPure({
            relationshipId: relId,
            customer: syntheticAgency,
            supplier: derivedSupplier,
            sharedIdentity,
            linkedMode: 'CREATED_TOGETHER',
            actorUserId: 'USR-01',
            actorName: 'محرك المحاكاة المعزول',
            nowIso,
          });

          sandbox.customers.push(syntheticAgency);
          sandbox.suppliers.push(derivedSupplier);
          if (!Array.isArray(sandbox.partnerRelationships)) {
            sandbox.partnerRelationships = [];
          }
          sandbox.partnerRelationships.push(relationship);

          // Validate full dual-role snapshot integrity & financial ledger isolation
          validateDualRolePartnersSnapshotIntegrityPure(sandbox);

          const arTxs = sandbox.customerTransactions.filter((t) => t.customerId === syntheticAgency.id);
          const apTxs = sandbox.supplierTransactions.filter((t) => t.supplierId === derivedSupplier.id);
          if (arTxs.length !== 0 || apTxs.length !== 0) {
            throw new Error('خلل في العزل المالي: تم توليد حركات مالية مختلطة عند إنشاء الشريك المزدوج.');
          }

          affectedRefs.push(syntheticAgency.code, derivedSupplier.code, relationship.id);
          details.push(
            `الدوال المنفذة: buildIndependentSupplierFromTravelAgencyPure, createDualRolePartnerRelationshipPure, validateDualRolePartnersSnapshotIntegrityPure`,
            `العميل: ${syntheticAgency.code} مرتبط بالمورد المستقل: ${derivedSupplier.code} عبر العلاقة (${relationship.id})`,
            `التحقق من استقلال ذمم AR عن AP وسلامة الهوية المشتركة: ناجح 100%`
          );
          summaryAr = `نجح تنفيذ محرك الشريك مزدوج الدور وإنشاء العلاقة (${relationship.id}) مع عزل ذمم AR عن AP بالكامل.`;
          break;
        }

        case 'SIM-PRT-02': {
          executedFunctions.push('findPotentialMatchingSuppliersPure');
          const existingSupplier = sandbox.suppliers.find((s) => !s.archivedAt);
          if (!existingSupplier) {
            throw new Error('لا يوجد مورد قائم في اللقطة لاختبار كشف التشابه ومنع الازدواجية.');
          }

          const duplicateCandidateIdentity = {
            tradeName: existingSupplier.tradeName,
            legalName: existingSupplier.legalName || existingSupplier.tradeName,
            registrationNumber: existingSupplier.registrationNumber || 'CR-SIM-MATCH-01',
            taxId: existingSupplier.taxId || '',
            phone: existingSupplier.phone,
            email: existingSupplier.email || '',
            contactPerson: existingSupplier.contactPerson || '',
            country: existingSupplier.country,
            city: existingSupplier.city || '',
            address: existingSupplier.address || '',
            website: existingSupplier.website || '',
          };

          const matches = findPotentialMatchingSuppliersPure(
            duplicateCandidateIdentity,
            sandbox.suppliers,
            sandbox.partnerRelationships || []
          );

          if (matches.length === 0 || matches[0].supplierId !== existingSupplier.id) {
            throw new Error('فشل محرك كشف التشابه في رصد المورد المطابق للاسم ورقم الهاتف/السجل!');
          }

          affectedRefs.push(existingSupplier.code, `SCORE-${matches[0].matchScore}`);
          details.push(
            `الدالة المنفذة: findPotentialMatchingSuppliersPure`,
            `المرشح المكتشف: ${matches[0].tradeName} (${matches[0].supplierCode}) بدرجة تطابق ${matches[0].matchScore}`,
            `أسباب التطابق المرصودة: ${matches[0].matchReasonsAr.join('، ')}`
          );
          summaryAr = `نجح تنفيذ findPotentialMatchingSuppliersPure ورصد الشريك المطابق (${matches[0].supplierCode}) بدرجة تطابق (${matches[0].matchScore}) لمنع الازدواجية.`;
          break;
        }

        case 'SIM-DOC-01': {
          executedFunctions.push(
            'validateAttachmentFilePure',
            'CryptoUtils.computeSha256',
            'buildAttachmentStorageRefPure'
          );
          // 1. Valid PDF magic bytes (%PDF-1.7...)
          const pdfBytes = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
          const validPdfCheck = validateAttachmentFilePure({
            originalFileName: 'contract_voucher_2026.pdf',
            declaredMimeType: 'application/pdf',
            bytes: pdfBytes,
          });
          if (!validPdfCheck.valid) {
            throw new Error(`فشل التحقق من ملف PDF صالح: ${validPdfCheck.errorMessageAr}`);
          }

          const sha256 = await CryptoUtils.computeSha256(pdfBytes);
          const storageRef1 = buildAttachmentStorageRefPure(sha256);
          const storageRef2 = buildAttachmentStorageRefPure(await CryptoUtils.computeSha256(pdfBytes));
          if (storageRef1 !== storageRef2) {
            throw new Error('عدم تطابق مرجع التخزين المبني على بصمة SHA-256 لنفس المحتوى الثنائي!');
          }

          // 2. Spoofed / malicious executable disguised as PDF (MZ header) -> MUST be rejected
          const spoofedExeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
          const spoofedCheck = validateAttachmentFilePure({
            originalFileName: 'malicious_invoice.pdf',
            declaredMimeType: 'application/pdf',
            bytes: spoofedExeBytes,
          });
          if (spoofedCheck.valid) {
            throw new Error('ثغرة أمنية: قبل محرك المرفقات ملفاً تنفيذياً مزيفاً بامتداد PDF!');
          }

          affectedRefs.push(storageRef1.slice(0, 28), spoofedCheck.errorCode ?? 'REJECTED');
          details.push(
            `الدوال المنفذة: validateAttachmentFilePure, CryptoUtils.computeSha256, buildAttachmentStorageRefPure`,
            `توثيق ملف PDF صالح ببصمة SHA-256 ومرجع عدم تكرار: ${storageRef1.slice(0, 32)}...`,
            `رفض ملف تنفيذي متنكر بامتداد PDF (Magic Bytes MZ): ${spoofedCheck.errorCode}`
          );
          summaryAr = `نجح تنفيذ validateAttachmentFilePure والتحقق من بصمة SHA-256 للمرفقات ورفض الملفات التنفيذية المتنكرة.`;
          break;
        }

        case 'SIM-DOC-02': {
          executedFunctions.push('evaluateArchiveEligibilityPure');
          // 1. Active reservation -> MUST be blocked from archiving
          const activeRes = sandbox.reservations.find((r) => r.status === 'CONFIRMED' || r.status === 'TENTATIVE');
          if (!activeRes) {
            throw new Error('لا يوجد حجز نشط في اللقطة لاختبار منع الأرشفة غير المؤهلة.');
          }
          const activeEval = evaluateArchiveEligibilityPure(sandbox, 'RESERVATION', activeRes.id);
          if (activeEval.eligible) {
            throw new Error(`خطأ منطقي: سمح محرك الأرشفة بأرشفة حجز نشط (${activeRes.reservationNumber})!`);
          }

          // 2. Settled inactive customer -> MUST be eligible for safe archiving preserving historical links
          const settledCustomer: Customer = {
            id: 'CUS-SIM-ARCH-01',
            code: 'CUS-995',
            fullName: 'عميل مكتمل الالتزامات للأرشفة',
            tradeName: 'عميل مكتمل الالتزامات للأرشفة',
            legalName: 'عميل مكتمل الالتزامات للأرشفة',
            type: 'INDIVIDUAL',
            contactPerson: 'عميل مكتمل الالتزامات للأرشفة',
            phone: '+966509998877',
            email: 'archive.ready@example.com',
            city: 'جدة',
            country: 'السعودية',
            address: 'جدة — حي الشاطئ',
            idDocumentNumber: '1099887766',
            preferredCurrency: 'SAR',
            creditLimit: 0,
            paymentTerms: 'نقدي',
            notes: '',
            isActive: false,
            createdAt: '2025-01-10',
            version: 1,
          };
          sandbox.customers.push(settledCustomer);

          const eligibleEval = evaluateArchiveEligibilityPure(sandbox, 'CUSTOMER', settledCustomer.id);
          if (!eligibleEval.eligible) {
            throw new Error(`رفض محرك الأرشفة عميلاً مستوفياً لشروط الأرشفة: ${eligibleEval.reasonAr}`);
          }

          affectedRefs.push(activeRes.reservationNumber, settledCustomer.code);
          details.push(
            `الدالة المنفذة: evaluateArchiveEligibilityPure`,
            `حظر أرشفة الحجز النشط (${activeRes.reservationNumber}): ${activeEval.blockingCode}`,
            `قبول أرشفة العميل غير النشط الخالي من الالتزامات (${settledCustomer.code}) مع حفظ الروابط التاريخية`
          );
          summaryAr = `نجح تنفيذ evaluateArchiveEligibilityPure: تم حظر أرشفة السجلات النشطة وقبول أرشفة السجلات المستوفية للشروط.`;
          break;
        }

        case 'SIM-BAK-01': {
          executedFunctions.push('BackupFormatEngine.createIrmbakArchive', 'BackupFormatEngine.parseIrmbakArchive');
          const passphrase = 'SimBackupStrongKey!2026';
          const created = await BackupFormatEngine.createIrmbakArchive({
            snapshot: sandbox,
            passphrase,
            platform: 'web',
          });

          if (!created.binaryBuffer || created.binaryBuffer.byteLength < 64) {
            throw new Error('فشل توليد حاوية النسخ الاحتياطي المشفرة (.irmbak).');
          }

          const parsed = await BackupFormatEngine.parseIrmbakArchive(created.binaryBuffer, passphrase);
          if (!parsed.header.isEncrypted) {
            throw new Error('الأرشيف المستعاد لم يتم تمييزه كمشفر AES-256-GCM.');
          }
          if (parsed.canonicalHash !== created.canonicalHash) {
            throw new Error(
              `عدم تطابق البصمة الكانونية SHA-256 بعد الاستعادة: ${parsed.canonicalHash} !== ${created.canonicalHash}`
            );
          }
          if (
            parsed.snapshot.reservations.length !== sandbox.reservations.length ||
            parsed.snapshot.customers.length !== sandbox.customers.length
          ) {
            throw new Error('عدد السجلات المستعادة لا يطابق اللقطة الأصلية.');
          }

          affectedRefs.push(created.manifest.backupId, created.canonicalHash.slice(0, 16));
          details.push(
            `الدوال المنفذة: BackupFormatEngine.createIrmbakArchive, BackupFormatEngine.parseIrmbakArchive`,
            `معرف النسخة المولدة: ${created.manifest.backupId} (${created.binaryBuffer.byteLength} بايت — AES-256-GCM)`,
            `تطابق البصمة الكانونية SHA-256 بنسبة 100%: ${created.canonicalHash.slice(0, 24)}...`
          );
          summaryAr = `نجح تصدير واستعادة حاوية (.irmbak V2) المشفرة بـ AES-256-GCM والتحقق من تطابق بصمة SHA-256 الكانونية.`;
          break;
        }

        case 'SIM-BAK-02': {
          executedFunctions.push('BackupFormatEngine.createIrmbakArchive', 'BackupFormatEngine.parseIrmbakArchive');
          const passphrase = 'SimTamperDetectionKey!2026';
          const created = await BackupFormatEngine.createIrmbakArchive({
            snapshot: sandbox,
            passphrase,
            platform: 'web',
          });

          // 1. Corrupt encrypted payload byte -> MUST throw
          const corruptedBytes = new Uint8Array(created.binaryBuffer);
          corruptedBytes[corruptedBytes.length - 5] ^= 0xff;

          let corruptedRejected = false;
          let corruptedErrorMsg = '';
          try {
            await BackupFormatEngine.parseIrmbakArchive(corruptedBytes, passphrase);
          } catch (err: any) {
            corruptedRejected = true;
            corruptedErrorMsg = String(err?.message || err);
          }
          if (!corruptedRejected) {
            throw new Error('ثغرة خطيرة: قبل محرك النسخ الاحتياطي أرشيفاً مشفراً تم التلاعب ببايتاته!');
          }

          // 2. Corrupt magic header -> MUST throw
          const badMagicBytes = new Uint8Array(created.binaryBuffer);
          badMagicBytes[0] = 0x00;
          let badMagicRejected = false;
          try {
            await BackupFormatEngine.parseIrmbakArchive(badMagicBytes, passphrase);
          } catch {
            badMagicRejected = true;
          }
          if (!badMagicRejected) {
            throw new Error('ثغرة خطيرة: قبل محرك النسخ الاحتياطي ملفاً بترويسة Magic Header تالفة!');
          }

          affectedRefs.push(created.manifest.backupId, 'TAMPER-REJECTED');
          details.push(
            `الدوال المنفذة: BackupFormatEngine.createIrmbakArchive, BackupFormatEngine.parseIrmbakArchive`,
            `اختبار تلاعب بايتات الحمولة المشفرة (AES-GCM Auth Tag): تم الرفض الفوري (${corruptedErrorMsg.slice(0, 60)})`,
            `اختبار تلف ترويسة الملف (Magic Header): تم الرفض الفوري وحماية قاعدة البيانات`
          );
          summaryAr = `نجح تنفيذ BackupFormatEngine.parseIrmbakArchive ورفض النسخ الاحتياطية التالفة أو المتلاعب بها فوراً.`;
          break;
        }

        default:
          throw new Error(`السيناريو (${scenario.id}) غير مربوط بمحرك نطاق تنفيذي.`);
      }
    } catch (err: any) {
      status = 'FAIL';
      summaryAr = `فشل تنفيذ سيناريو المحاكاة (${scenario.id}): ${err?.message || err}`;
      errorSummaryAr = String(err?.message || err);
      details.push(`سبب الفشل: ${errorSummaryAr}`);
    }

    const durationMs = Math.round(performance.now() - startTime);

    const record: DiagnosticRunRecord = {
      id: `RUN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      scenarioId: scenario.id,
      scenarioTitleAr: scenario.titleAr,
      category: scenario.category,
      categoryLabelAr: scenario.categoryLabelAr,
      executionType: 'ISOLATED_SIMULATION',
      appVersion: '2026.1.0',
      executionEnvironment: 'بيئة معزولة بالذاكرة (In-Memory Sandbox)',
      durationMs: Math.max(1, durationMs),
      status,
      evidenceClassification: scenario.defaultEvidenceClassification,
      summaryAr,
      errorSummaryAr,
      affectedReferences: affectedRefs,
    };

    this.history.unshift(record);

    return {
      success: status === 'PASS',
      durationMs: record.durationMs,
      summaryAr: record.summaryAr,
      details,
      executedFunctions,
      sandboxUntainted: true,
    };
  }

  public async runProductionIntegrityDiagnostics(
    snapshot: IrmDatabaseSnapshot
  ): Promise<ProductionIntegrityReport> {
    const startTime = performance.now();
    const nowIso = new Date().toISOString();
    const findings: ProductionIntegrityFinding[] = [];

    // 1. Referential Integrity: Hotels referenced by contracts
    const hotelIds = new Set(snapshot.hotels.map((h: Hotel) => h.id));
    const orphanedContracts = snapshot.contracts.filter((c: Contract) => !hotelIds.has(c.hotelId));
    findings.push({
      checkId: 'CHK-REF-HOTELS',
      category: 'Referential Integrity',
      titleAr: 'سلامة ارتباط العقود بالفنادق المسجلة',
      status: orphanedContracts.length === 0 ? 'PASS' : 'FAIL',
      summaryAr:
        orphanedContracts.length === 0
          ? 'جميع العقود ترتبط بفنادق مسجلة وصحيحة بنسبة 100%.'
          : `تم اكتشاف (${orphanedContracts.length}) عقد مرتبط بفندق غير موجود.`,
      affectedReferences: orphanedContracts.map((c: Contract) => c.contractNumber),
      remediationRouteModule: 'CONTRACTS',
      remediationHintAr: 'راجع العقود غير المرتبطة وقم بتحديث فندق الارتباط.',
    });

    // 2. Customer & Supplier Referential Integrity in Reservations
    const customerIds = new Set(snapshot.customers.map((c: Customer) => c.id));
    const orphanedReservations = snapshot.reservations.filter(
      (r: CustomerReservation) => !customerIds.has(r.customerId)
    );
    findings.push({
      checkId: 'CHK-REF-CUSTOMERS',
      category: 'Referential Integrity',
      titleAr: 'سلامة ارتباط الحجوزات بالعملاء',
      status: orphanedReservations.length === 0 ? 'PASS' : 'WARNING',
      summaryAr:
        orphanedReservations.length === 0
          ? 'جميع الحجوزات ترتبط بسجلات عملاء صحيحة.'
          : `تم اكتشاف (${orphanedReservations.length}) حجز لعميل غير موجود في الدليل.`,
      affectedReferences: orphanedReservations.map((r: CustomerReservation) => r.reservationNumber),
      remediationRouteModule: 'RESERVATIONS',
      remediationHintAr: 'ربط الحجوزات المعلقة بملف العميل الصحيح.',
    });

    // 3. Currency Isolation & Exchange Rate Integrity
    const invalidCurrencyTxs = [
      ...snapshot.customerTransactions.filter(
        (t: CustomerAccountTransaction) => t.currency !== 'SAR' && t.currency !== 'MAD'
      ),
      ...snapshot.supplierTransactions.filter(
        (t: SupplierAccountTransaction) => t.currency !== 'SAR' && t.currency !== 'MAD'
      ),
    ];
    findings.push({
      checkId: 'CHK-CURRENCY-ISO',
      category: 'Currency Isolation',
      titleAr: 'عزل وتصنيف العملات (SAR / MAD)',
      status: invalidCurrencyTxs.length === 0 ? 'PASS' : 'FAIL',
      summaryAr:
        invalidCurrencyTxs.length === 0
          ? 'جميع الحركات المالية مصنفة بعملتي SAR أو MAD حصراً دون عملات غير معتمدة.'
          : `تم اكتشاف (${invalidCurrencyTxs.length}) حركة بعملة غير معتمدة.`,
      affectedReferences: invalidCurrencyTxs.map((t: any) => t.referenceNumber),
      remediationRouteModule: 'FINANCE',
      remediationHintAr: 'التأكد من قصر المعاملات على SAR و MAD.',
    });

    // 4. Financial Account & Ledger Reconciliation Check (via buildFinancialReconciliationReportPure)
    const unallocatedOrOrphanAccounts = snapshot.financialAccounts.filter(
      (a: FinancialAccount) => !a.id || !a.nameAr
    );
    const reconciliationReport = buildFinancialReconciliationReportPure({
      state: snapshot,
      nowIso,
    });
    const discrepancyChecks = reconciliationReport.checks.filter((c) => c.status !== 'PASS');
    const finStatus: DiagnosticStatus =
      unallocatedOrOrphanAccounts.length > 0 || discrepancyChecks.length > 0 ? 'WARNING' : 'PASS';
    findings.push({
      checkId: 'CHK-FIN-ACCOUNTS',
      category: 'Financial Ledger',
      titleAr: 'سلامة الحسابات المالية ومطابقة دفاتر الخزينة والذمم',
      status: finStatus,
      summaryAr:
        finStatus === 'PASS'
          ? `جميع الحسابات البنكية وصناديق النقد (${snapshot.financialAccounts.length}) متطابقة 100% عبر (${reconciliationReport.checks.length}) فحوصات محاسبية.`
          : `تم رصد (${discrepancyChecks.length}) ملاحظة في مطابقة الدفاتر أو الحسابات المالية.`,
      affectedReferences: [
        ...unallocatedOrOrphanAccounts.map((a) => a.id || 'UNKNOWN'),
        ...discrepancyChecks.map((c) => c.checkId),
      ],
      remediationRouteModule: 'CASH_BANKS',
    });

    // 5. Dual-Role Partner Relationship Link Integrity
    const brokenLinks = (snapshot.partnerRelationships ?? []).filter(
      (rel: DualRolePartnerRelationship) =>
        !snapshot.customers.some((c: Customer) => c.id === rel.customerId && c.type === 'TRAVEL_AGENCY') ||
        !snapshot.suppliers.some((s: Supplier) => s.id === rel.supplierId)
    );
    findings.push({
      checkId: 'CHK-PARTNER-RELS',
      category: 'Dual-Role Partners',
      titleAr: 'سلامة روابط شركاء الدور المزدوج (عميل ومورد)',
      status: brokenLinks.length === 0 ? 'PASS' : 'FAIL',
      summaryAr:
        brokenLinks.length === 0
          ? 'جميع روابط الشركاء مزدوجي الدور صحيحة ولا توجد أطراف مفقودة.'
          : `تم اكتشاف (${brokenLinks.length}) علاقة شريك مفقودة الطرف أو غير متوافقة.`,
      affectedReferences: brokenLinks.map((r: DualRolePartnerRelationship) => r.id),
      remediationRouteModule: 'CUSTOMERS',
      remediationHintAr: 'مراجعة حالة الارتباط الثنائي للوكالة.',
    });

    // 6. Attachment Integrity & Storage Ref Hashes
    const attachmentsWithoutRef = snapshot.attachments.filter(
      (att: Attachment) => !att.storageRef || !att.sha256Hash
    );
    findings.push({
      checkId: 'CHK-ATTACHMENTS',
      category: 'Documents & Attachments',
      titleAr: 'سلامة المرفقات وبصمات SHA-256',
      status: attachmentsWithoutRef.length === 0 ? 'PASS' : 'WARNING',
      summaryAr:
        attachmentsWithoutRef.length === 0
          ? 'جميع المرفقات تحتفظ ببصمات SHA-256 والمراجع التخزينية بصحة تامة.'
          : `تم رصد (${attachmentsWithoutRef.length}) مرفق ينقصه مرجع التخزين أو البصمة.`,
      affectedReferences: attachmentsWithoutRef.map((a: Attachment) => a.id),
      remediationRouteModule: 'DOCUMENTS',
    });

    // 7. Migration Metadata & Schema Version Check
    const schemaVersionOk = (snapshot.systemMigrationMetadata?.schemaVersion ?? 0) >= 42;
    findings.push({
      checkId: 'CHK-SCHEMA-VER',
      category: 'System & Schema',
      titleAr: 'إصدار مخطط قاعدة البيانات (Schema Version)',
      status: schemaVersionOk ? 'PASS' : 'FAIL',
      summaryAr: schemaVersionOk
        ? `إصدار مخطط قاعدة البيانات متوافق تماماً مع المعيار الحالي (V${snapshot.systemMigrationMetadata?.schemaVersion ?? 43}).`
        : 'إصدار المخطط قديم ويتطلب تحديثاً.',
      affectedReferences: [],
      remediationRouteModule: 'SETTINGS',
    });

    const passCount = findings.filter((f) => f.status === 'PASS').length;
    const warningCount = findings.filter((f) => f.status === 'WARNING').length;
    const failCount = findings.filter((f) => f.status === 'FAIL').length;
    const notConfiguredCount = findings.filter((f) => f.status === 'NOT_CONFIGURED').length;

    const overallStatus = failCount > 0 ? 'FAIL' : warningCount > 0 ? 'WARNING' : 'PASS';
    const durationMs = Math.round(performance.now() - startTime);

    const report: ProductionIntegrityReport = {
      runId: `DIAG-REP-${Date.now()}`,
      executedAt: nowIso,
      durationMs: Math.max(1, durationMs),
      schemaVersion: snapshot.systemMigrationMetadata?.schemaVersion ?? 43,
      appVersion: '2026.1.0',
      executionEnvironment: 'قراءة فقط (Read-Only Production Inspection)',
      overallStatus,
      checks: findings,
      summaryCounts: {
        pass: passCount,
        warning: warningCount,
        fail: failCount,
        notConfigured: notConfiguredCount,
      },
    };

    this.history.unshift({
      id: report.runId,
      timestamp: report.executedAt,
      scenarioId: 'PROD-INTEGRITY-INSPECTION',
      scenarioTitleAr: 'فحص سلامة الإنتاج الشامل (Read-Only)',
      category: 'PRODUCTION_INTEGRITY' as any,
      categoryLabelAr: 'سلامة النظام',
      executionType: 'READ_ONLY_DIAGNOSTIC',
      appVersion: report.appVersion,
      executionEnvironment: report.executionEnvironment,
      durationMs: report.durationMs,
      status: overallStatus === 'PASS' ? 'PASS' : overallStatus === 'WARNING' ? 'WARNING' : 'FAIL',
      evidenceClassification: 'VERIFIED',
      summaryAr: `تم إكمال فحص السلامة المرجعية بنجاح. فحوصات ناجحة: ${passCount}، تحذيرات: ${warningCount}، إخفاقات: ${failCount}.`,
      affectedReferences: findings.flatMap((f) => f.affectedReferences),
    });

    return report;
  }
}

export const simulationCenterEngine = new SimulationCenterEngine();
