import type {
  Attachment,
  AttachmentActionType,
  AttachmentCategory,
  AttachmentDownloadOutcome,
  AttachmentEntityLink,
  AttachmentEntityType,
  AuditLog,
  BackupManifest,
  BookingInventoryConflictReport,
  BookingStatus,
  BusinessProfile,
  ImportAttachmentInput,
  ImportAttachmentOutcome,
  LinkAttachmentInput,
  PhysicalDeleteAttachmentInput,
  UnlinkAttachmentInput,
  UpdateAttachmentMetadataInput,
  CancellationAndNoShowReportSummary,
  CancellationEventType,
  CancellationOrNoShowPreview,
  CashMovement,
  CommissionClawbackCollectionRecord,
  CommissionClawbackOffsetAllocation,
  CommissionPartner,
  CommissionPayout,
  CommissionPermissionCode,
  CommissionRecord,
  CommissionRule,
  ConflictManualResolutionAction,
  Contract,
  ContractInventorySummaryReport,
  ContractSaveInput,
  CreateReservationInput,
  CreditOperationCheckResult,
  CreditOverrideApproval,
  CreditOverrideOperationType,
  CurrencyCode,
  Customer,
  CustomerCreditSummary,
  CustomerCurrencyCreditExposure,
  CustomerReservation,
  CustomerReservationRoom,
  DocumentFieldVisibility,
  DocumentType,
  CostAmendmentRecord,
  Expense,
  ExpenseCategory,
  ExpenseReportSummary,
  ExpenseScope,
  FinancialAccount,
  FinancialAccountStatement,
  FinancialCorrectionRecord,
  FinancialCorrectionType,
  FinancialReconciliationSummary,
  Hotel,
  HotelSupplierContractComparisonRow,
  IssuedReceipt,
  LiquidFundsSummary,
  MultiInvoicePaymentAllocationRequest,
  OperationalStatus,
  Payment,
  PaymentMethod,
  PenaltyOverrideApproval,
  PenaltyOverrideOperationType,
  ProfitabilityAfterCommissionsReport,
  ProtectedEntityType,
  Refund,
  ReservationAmendmentInput,
  ReservationAmendmentPreview,
  ReservationCancellationOutcome,
  ReservationCreationPreview,
  ReservationProfitabilityDetail,
  Role,
  SensitiveOperationType,
  SimulatedFailureMode,
  Supplier,
  SupplierBookingRequest,
  SupplierBookingStatus,
  TransactionOutcomeLabelAr,
  TransactionOutcomeStatus,
  TransactionResult,
  UpdateReservationGuestsInput,
  User,
  AccountsAgingReportSummary,
  AgingBucketKey,
  CustomerInvoice,
  CustomerInvoiceCreditOverview,
  InvoiceAdjustmentType,
  InvoiceAllocationItemInput,
  InvoiceLineItemInput,
  InvoicePartyType,
  InvoicePaymentAllocationRecord,
  InvoicePaymentTermCode,
  InvoiceStatus,
  InputTaxRecoverabilityClassification,
  SupplierInvoice,
  TaxClassificationCurrencySummary,
  SalesQuotation,
  CreateSalesQuotationInput,
  BulkInventoryAdjustmentInput,
  BulkInventoryAdjustmentPreview,
  InventoryAdjustmentRecord,
  ArchivableCandidateItem,
  ArchivableEntityType,
  ArchiveEligibilityEvaluation,
  ArchiveFilterCriteria,
  ArchivePermissionAction,
  ArchiveRecord,
  ArchiveSingleRecordInput,
  ArchiveSingleRecordOutcome,
  BulkArchiveInput,
  BulkArchiveItemResult,
  BulkArchiveOutcome,
  BulkArchivePreview,
  BulkArchiveTarget,
  RestoreArchivedRecordInput,
  RestoreArchivedRecordOutcome,
  BulkRestoreArchivedRecordsInput,
  BulkRestoreItemResult,
  BulkRestoreOutcome,
  TaxLiabilityEntry,
  TaxLiabilityRecognitionPolicy,
  TaxLiabilitySourceType,
  TaxRemittanceRecord,
  CommercialAdjustmentCategory,
  CommercialAdjustmentRecord,
  PartyCommercialRelationship,
  ClientSupplierOffsetRecord,
  WithholdingTaxBearerParty,
  WithholdingTaxCalculationBase,
  WithholdingTaxCalculationMode,
  WithholdingTaxConfig,
  WithholdingTaxRecord,
  WithholdingTaxSourceType,
  TaxPeriodRecord,
  TaxPeriodSummarySnapshot,
  TaxGovernanceCurrencySummary,
  TaxGovernanceUserCapabilities,
  TaxAnalyticsReportResult,
  TaxAndFeeRule,
  TaxAndFeeKind,
  TaxAndFeeCalculationMethod,
  TaxAndFeeBeneficiaryClassification,
  TaxAndFeeCalculationBase,
  TaxAndFeeApplicableScope,
  UserAccountStatus,
  UserSession,
  SystemMigrationMetadata,
  NavigationModuleId,
  DualRolePartnerRelationship,
  PartnerSharedIdentity,
  PartnerDuplicateCandidate,
  DualRoleAgencyCreationInput,
  DualRoleAgencyCreationResult,
  ActivateSupplierRoleInput,
  ActivateSupplierRoleResult,
  LinkExistingSupplierInput,
  LinkExistingSupplierResult,
  LinkedPartnerSummary,
} from '../types/irm';
import {
  applySharedIdentityToCustomerPure,
  applySharedIdentityToSupplierPure,
  buildIndependentSupplierFromTravelAgencyPure,
  createDualRolePartnerRelationshipPure,
  diffSharedIdentityPure,
  extractSharedIdentityFromCustomerPure,
  extractSharedIdentityFromSupplierPure,
  findPotentialMatchingSuppliersPure,
  generateNextCustomerCodePure,
  generateNextSupplierCodePure,
  getDualRoleRelationshipForCustomerPure,
  getDualRoleRelationshipForSupplierPure,
  mergeSharedIdentitiesPure,
  normalizeSnapshotForDualRolePartners,
  sanitizeOptionalString,
  SHARED_PARTNER_IDENTITY_FIELD_LABELS_AR,
  syncPartnerRelationshipStatusOnArchiveChangePure,
  validateCustomerIdentityInputPure,
  validateSupplierIdentityInputPure,
} from '../services/dualRolePartnerEngine';
import {
  evaluateArchiveEligibilityPure,
  evaluateArchivePermissionPure,
  evaluateRestoreEligibilityPure,
  filterArchiveRecordsPure,
  getArchiveEntityLabelAr,
  listArchivableCandidatesPure,
  previewBulkArchivePure,
} from '../services/archiveEngine';
import { sqliteEngine } from '../database/sqliteEngine';
import { googleDriveAuthService } from '../services/googleDriveAuthService';
import { googleDriveService } from '../services/googleDriveService';
import { BackupFormatEngine, type IrmbakManifest } from '../services/backupFormatEngine';
import { restoreService } from '../services/restoreService';
import {
  createCleanProductionSnapshot,
  createInitialSeedSnapshot,
  IrmDatabaseSnapshot,
} from './seedData';
import {
  amendCustomerReservationTransactional,
  amendReservationSupplyCostPure,
  analyzeBookingInventoryConflict,
  approveCreditOverrideTransactional,
  approvePenaltyOverrideApprovalTransactional,
  attemptDestructiveDeleteOrSafeArchivePure,
  AtomicInventoryAllocationLock,
  buildCancellationAndNoShowReportPure,
  buildContractInventorySummaryPure,
  buildExpenseReportPure,
  buildFinancialAccountStatementPure,
  buildFinancialReconciliationReportPure,
  buildLiquidFundsSummaryPure,
  buildTaxClassificationSummaryPure,
  calculateCustomerCreditExposureForCurrencyPure,
  calculateCustomerCreditSummaryPure,
  calculateDetailedReservationProfitabilityPure,
  calculateReservationFinancials,
  cancelConfirmedReservationPreservingHistoryTransactional,
  canTransitionCustomerStatus,
  canTransitionSupplierStatus,
  captureContractHistoricalSnapshot,
  captureReservationHistoricalSnapshot,
  compareHotelSupplierContractsPure,
  computeOperationFingerprint,
  confirmReservationFromContractTransactional,
  convertAmountWithDocumentedRate,
  correctExpenseTransactional,
  createCustomerReservationTransactional,
  createFinancialAccountTransactional,
  deleteFinancialAccountTransactional,
  deselectSupplierOfferPure,
  evaluateCustomerCreditOperationPure,
  evaluateScheduledCheckInNotifications,
  executeReservationCancellationOrNoShowTransactional,
  type ExecuteCancellationOrNoShowInput,
  executeTransactionalUnitOfWork,
  issuePaymentReceiptTransactional,
  isValidPaymentMethod,
  linkHotelSuppliersTransactional,
  modifySupplierOrContractRatesWithoutRetroactiveDistortionPure,
  previewCustomerReservationAmendmentPure,
  previewCustomerReservationCreationPure,
  previewReservationCancellationOrNoShowPure,
  processBackupLifecyclePure,
  recordExpenseTransactional,
  recordFinancialPaymentTransactional,
  recordMultiInvoicePaymentTransactional,
  refundPaymentTransactional,
  rejectCreditOverrideTransactional,
  releaseExpiredTentativeHolds,
  requestCreditOverrideTransactional,
  requestPenaltyOverrideApprovalTransactional,
  resolveBookingInventoryConflictPure,
  resolveDocumentedExchangeRatePure,
  resolveReservationCancellationPolicySnapshotPure,
  reverseExpenseTransactional,
  reverseOrCorrectFinancialOperationTransactional,
  saveContractTransactional,
  selectSupplierOfferPure,
  getSalesQuotations,
  getSalesQuotationById,
  createSalesQuotationTransactional,
  issueSalesQuotationTransactional,
  acceptOrRejectSalesQuotationTransactional,
  cancelSalesQuotationTransactional,
  convertQuotationToReservationTransactional,
  getInventoryAdjustments,
  previewBulkInventoryAdjustmentPure,
  bulkAdjustContractInventoryTransactional,
  toggleFinancialAccountActiveTransactional,
  transferBetweenAccountsTransactional,
  transitionContractStatusTransactional,
  updateCustomerCreditLimitTransactional,
  updateFinancialAccountTransactional,
  updateReservationGuestsTransactional,
  validateContractInventoryForStay,
  verifyOptimisticConcurrencyVersion,
  waiveOrReduceCancellationPenaltyTransactional,
  allocateExistingPaymentToInvoicesTransactional,
  applyInvoiceCreditNoteOrAdjustmentTransactional,
  buildAccountsAgingReportPure,
  buildCustomerInvoiceCreditOverviewPure,
  classifyAgingBucketPure,
  computeInvoiceDueDatePure,
  createCustomerInvoiceTransactional,
  createSupplierInvoiceTransactional,
  deriveInvoiceStatusPure,
  getPaymentAvailableUnallocatedAmountPure,
  issueCustomerInvoiceTransactional,
  issueSupplierInvoiceTransactional,
  recordPaymentAndAllocateToInvoicesTransactional,
  reverseInvoicePaymentAllocationTransactional,
  updateDraftInvoiceTransactional,
  updateInvoiceDueDateTransactional,
  voidInvoiceTransactional,
} from '../services/irmEngine';
import {
  hashPinWithSalt,
  hashPinWithSaltAsync,
  verifyPinHash,
  verifyPinHashAsync,
  isLegacyPinHash,
  generatePinSalt,
  generateSecureSessionId,
  parsePinHashMetadata,
  PIN_KDF_ITERATIONS,
  calculateLockoutSeconds,
  generateUniqueRecoveryKey,
  hashRecoveryKey,
  hashRecoveryKeyAsync,
  verifyRecoveryPhrase,
  verifyRecoveryPhraseAsync,
} from '../services/securityService';
import {
  CENTRALIZED_PERMISSION_CATALOG,
  BUILT_IN_ROLE_DEFAULT_PERMISSIONS,
  canRoleAccessNavigationModule,
  roleHasAnyPermission,
  roleHasSinglePermission,
} from '../services/permissionCatalog';
import { RecentItemsService } from '../services/recentItemsService';
import { PersonalizedWorkspaceService } from '../services/personalizedWorkspaceService';
import { enumerateStayNights, fromCents, getCurrentLocalIsoDate, getNightsBetween, toCents } from '../utils/formatDate';
import { autoBackupScheduler } from '../services/autoBackupScheduler';

const DB_STORAGE_KEY = 'IRM_SQLITE_WAL_SNAPSHOT_V1';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

import {
  ATTACHMENT_LIMITS,
  buildAttachmentStorageRefPure,
  canUserPerformAttachmentActionPure,
  defaultCategoryForEntityPure,
  getAttachmentEntityLabelArPure,
  getNormalizedAttachmentLinksPure,
  isAttachmentLinkedToEntityPure,
  normalizeTagsPure,
  validateAttachmentFilePure,
} from '../services/documentAttachmentEngine';
import {
  calculateProfitabilityAfterCommissionsPure,
  evaluateCommissionEligibilityPure,
} from '../services/commissionEngine';
import {
  adjustCommissionRecordTransactional,
  applyCommissionClawbackOffsetTransactional,
  approveCommissionRecordTransactional,
  cancelCommissionRecordTransactional,
  collectCommissionClawbackTransactional,
  createCommissionRecordTransactional,
  ensureCommissionCollectionsInDraft,
  payCommissionRecordsTransactional,
  rejectCommissionRecordTransactional,
  reverseCommissionPayoutTransactional,
  syncReservationCommissionsInDraftPure,
  upsertCommissionPartnerTransactional,
  upsertCommissionRuleTransactional,
  type AdjustCommissionRecordInput,
  type ApplyCommissionClawbackOffsetInput,
  type ApproveCommissionRecordInput,
  type CancelCommissionRecordInput,
  type CollectCommissionClawbackInput,
  type CreateCommissionRecordInput,
  type PayCommissionRecordsInput,
  type RejectCommissionRecordInput,
  type ReverseCommissionPayoutInput,
  type UpsertCommissionPartnerInput,
  type UpsertCommissionRuleInput,
} from '../services/commissionOperationsEngine';
import {
  buildTaxAnalyticsReportPure,
  buildTaxGovernanceCurrencySummaryPure,
  buildTaxPeriodPreviewSummaryPure,
  getTaxGovernanceUserCapabilitiesPure,
} from '../services/taxAndFeeEngine';
import {
  approveOrRejectClientSupplierOffsetTransactional,
  approveOrRejectCommercialAdjustmentTransactional,
  createTaxPeriodTransactional,
  ensureTaxGovernanceCollectionsInDraft,
  lockTaxPeriodTransactional,
  recordTaxLiabilityEntriesFromSourceTransactional,
  recordTaxRemittanceTransactional,
  recordWithholdingTaxTransactional,
  reopenTaxPeriodTransactional,
  requestClientSupplierOffsetTransactional,
  requestCommercialAdjustmentOrWriteOffTransactional,
  reverseClientSupplierOffsetTransactional,
  reverseTaxLiabilityEntryTransactional,
  reverseTaxRemittanceTransactional,
  reverseWithholdingTaxTransactional,
  toggleTaxAndFeeRuleStatusTransactional,
  upsertPartyCommercialRelationshipTransactional,
  upsertTaxAndFeeRuleTransactional,
  upsertWithholdingTaxConfigTransactional,
} from '../services/taxGovernanceEngine';

/**
 * RULE 2.3 — REPOSITORY PATTERN & RBAC ENFORCEMENT
 * All database access, RBAC permission verification, and state mutations are isolated through this deterministic repository.
 * UI components never issue direct SQL or mutate state outside repository transactions.
 */
export interface LoginCandidateSummary {
  id: string;
  fullName: string;
  username: string;
  jobTitle?: string;
  roleId: string;
  roleNameAr: string;
  accountStatus: UserAccountStatus;
  isLocked: boolean;
  lockedUntil: string | null;
  lockedRemainingSeconds: number;
  hasRecoveryKey: boolean;
  boundGoogleEmail: string | null;
  isDefaultCredential: boolean;
  mustChangePin: boolean;
  lastLoginAt: string | null;
}

export interface UserCredentialSecurityMetadata {
  userId: string;
  algorithm: 'PBKDF2-HMAC-SHA256' | 'LEGACY_SHA256' | 'UNKNOWN';
  iterations: number;
  meetsMinimumWorkFactor: boolean;
  hasRecoveryKey: boolean;
  boundGoogleEmail: string | null;
  isDefaultCredential: boolean;
  mustChangePin: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  lastPinChangedAt: string | null;
}

export interface PreAuthAccountStatusSummary {
  isLocked: boolean;
  lockedUntil: string | null;
  lockedRemainingSeconds: number;
  hasRecoveryKey: boolean;
  hasBoundGoogleEmail: boolean;
  maskedBoundGoogleEmail: string | null;
}

export type AuthBootstrapState =
  | 'LOADING'
  | 'SETUP_REQUIRED'
  | 'LOGIN_REQUIRED'
  | 'RECOVERY_REQUIRED'
  | 'STORAGE_ERROR';

export interface AuthBootstrapSummary {
  state: AuthBootstrapState;
  errorMessageAr?: string;
}

export class IrmRepository {
  private state: IrmDatabaseSnapshot;
  private activeSession: UserSession | null = null;
  private initialized = false;
  private hasExplicitInitialSnapshot = false;
  private initErrorMessage: string | null = null;
  private initInFlightPromise: Promise<void> | null = null;
  private firstRunSetupQueue: Promise<unknown> = Promise.resolve();
  private listeners: Array<() => void> = [];
  private allocationLock = new AtomicInventoryAllocationLock();

  constructor(initialSnapshot?: IrmDatabaseSnapshot) {
    this.hasExplicitInitialSnapshot = Boolean(initialSnapshot);
    this.state = initialSnapshot ? structuredClone(initialSnapshot) : createCleanProductionSnapshot();
    this.activeSession = null;
    this.runIdempotentSchemaMigrations(this.state);
  }

  private redactUserRecord(user: User): User {
    return {
      ...structuredClone(user),
      pinHash: '',
      pinSalt: '',
      recoveryKeyHash: undefined,
      recoveryKeySalt: undefined,
    };
  }

  private isUserEffectivelyActive(user: User | undefined | null): boolean {
    if (!user) return false;
    const status = user.accountStatus ?? (user.isActive ? 'ACTIVE' : 'SUSPENDED');
    return Boolean(user.isActive && status === 'ACTIVE' && !user.archivedAt);
  }

  private isRoleSystemAdmin(role: Role | undefined | null): boolean {
    if (!role || role.isRetired) return false;
    return (
      roleHasSinglePermission(role.permissions, 'USERS_MANAGE') &&
      roleHasSinglePermission(role.permissions, 'ROLES_MANAGE')
    );
  }

  private countActiveSystemAdmins(users: User[], roles: Role[]): number {
    return users.filter((u) => {
      if (!this.isUserEffectivelyActive(u)) return false;
      const role = roles.find((r) => r.id === u.roleId);
      return this.isRoleSystemAdmin(role);
    }).length;
  }

  private userHasHistoricalReferences(draft: IrmDatabaseSnapshot, userId: string): boolean {
    const user = draft.users.find((u) => u.id === userId);
    const fullName = user?.fullName ?? '';
    if (draft.auditLogs.some((a) => a.userId === userId)) return true;
    if (draft.statusHistory.some((s) => s.changedBy === userId || (fullName && s.changedBy === fullName))) return true;
    if (draft.payments.some((p) => p.createdBy === userId || (fullName && p.createdBy === fullName))) return true;
    if ((draft.expenses ?? []).some((e) => e.recordedByUserId === userId)) return true;
    if (draft.attachments.some((a) => a.uploadedByUserId === userId)) return true;
    if ((draft.archiveRecords ?? []).some((a) => a.archivedByUserId === userId || a.restoredByUserId === userId)) return true;
    if ((draft.inventoryAdjustments ?? []).some((a) => a.performedByUserId === userId)) return true;
    if ((draft.salesQuotations ?? []).some((q) => q.createdByUserId === userId)) return true;
    if ((draft.customerInvoices ?? []).some((inv) => inv.createdByUserId === userId || (fullName && inv.issuedBy === fullName))) return true;
    if ((draft.supplierInvoices ?? []).some((inv) => inv.createdByUserId === userId || (fullName && inv.issuedBy === fullName))) return true;
    if ((draft.commissionRecords ?? []).some((c) => c.createdByUserId === userId || c.approvedByUserId === userId)) return true;
    if ((draft.commissionPayouts ?? []).some((p) => p.performedByUserId === userId)) return true;
    if ((draft.taxLiabilityEntries ?? []).some((t) => t.createdByUserId === userId)) return true;
    if ((draft.taxRemittances ?? []).some((r) => r.performedByUserId === userId)) return true;
    return false;
  }

  /**
   * COMMAND 42 (Section 6) — Versioned, Idempotent Schema Migrations.
   * Replaces destructive `ensureDefaultUsersAndRoles` that previously ran on every commitState
   * and overwrote customized roles, recreated deleted seed users, and forced activeUserId='USR-01'.
   */
  private runIdempotentSchemaMigrations(draft: IrmDatabaseSnapshot): void {
    const nowIso = new Date().toISOString();
    const isFreshMetadata = !draft.systemMigrationMetadata;
    const meta: SystemMigrationMetadata = draft.systemMigrationMetadata ?? {
      schemaVersion: 0,
      usersAndRolesSeededVersion: 0,
      permissionCatalogMigratedVersion: 0,
      demoOperationalDataCleanedVersion: 0,
      isCleanProductionMode: false,
      firstRunAdminCompleted: Array.isArray(draft.users) && draft.users.length > 0,
      appliedMigrations: [],
      lastMigratedAt: nowIso,
    };

    if (!Array.isArray(meta.appliedMigrations)) {
      meta.appliedMigrations = [];
    }

    // Structural collection initialization ONLY (never inserts demo rows)
    if (!Array.isArray(draft.roles)) draft.roles = [];
    if (!Array.isArray(draft.users)) draft.users = [];
    if (!Array.isArray(draft.sessions)) draft.sessions = [];
    if (!Array.isArray(draft.customerInvoices)) draft.customerInvoices = [];
    if (!Array.isArray(draft.supplierInvoices)) draft.supplierInvoices = [];
    if (!Array.isArray(draft.invoicePaymentAllocations)) draft.invoicePaymentAllocations = [];
    if (!Array.isArray(draft.expenses)) draft.expenses = [];
    if (!Array.isArray(draft.financialCorrections)) draft.financialCorrections = [];
    if (!Array.isArray(draft.creditOverrideApprovals)) draft.creditOverrideApprovals = [];
    if (!Array.isArray(draft.penaltyOverrideApprovals)) draft.penaltyOverrideApprovals = [];
    if (!Array.isArray(draft.inventoryAdjustments)) draft.inventoryAdjustments = [];
    if (!Array.isArray(draft.salesQuotations)) draft.salesQuotations = [];
    if (!Array.isArray(draft.archiveRecords)) draft.archiveRecords = [];
    if (!Array.isArray(draft.issuedReceipts)) draft.issuedReceipts = [];
    if (!Array.isArray(draft.refunds)) draft.refunds = [];
    if (!Array.isArray(draft.idempotencyRegistry)) draft.idempotencyRegistry = [];
    if (!Array.isArray(draft.auditLogs)) draft.auditLogs = [];
    if (!Array.isArray(draft.partnerRelationships)) draft.partnerRelationships = [];
    ensureCommissionCollectionsInDraft(draft);
    ensureTaxGovernanceCollectionsInDraft(draft);

    // One-time Migration V1: Seed baseline role catalog definitions only if none exist at all.
    // FINAL-04: NEVER inject demo users or default passwords into clean or existing databases.
    if (meta.usersAndRolesSeededVersion < 1) {
      if (draft.roles.length === 0) {
        const seed = createInitialSeedSnapshot();
        draft.roles = structuredClone(seed.roles);
      }
      meta.usersAndRolesSeededVersion = 1;
      if (!meta.appliedMigrations.includes('MIGRATION_V1_INITIAL_ROLES_USERS')) {
        meta.appliedMigrations.push('MIGRATION_V1_INITIAL_ROLES_USERS');
      }
    }

    // One-time Migration V2: Tag built-in roles & normalize user accountStatus without overwriting customized permissions
    if (meta.permissionCatalogMigratedVersion < 1) {
      const builtInRoleIds = new Set(['ROLE-ADMIN', 'ROLE-BOOKING', 'ROLE-ACCOUNTANT']);
      for (const role of draft.roles) {
        if (builtInRoleIds.has(role.id) && role.isBuiltIn === undefined) {
          role.isBuiltIn = true;
        }
        if (role.isRetired === undefined) {
          role.isRetired = false;
        }
        // Only for pre-COMMAND-42 snapshots upgrading for the FIRST time: backfill newly introduced catalog codes
        // for built-in roles. Because `permissionCatalogMigratedVersion` becomes 1 afterward, future admin edits
        // to built-in roles are NEVER overwritten on subsequent commits or app restarts.
        if (builtInRoleIds.has(role.id) && !meta.appliedMigrations.includes('MIGRATION_42_AUTH_RBAC_V1')) {
          const explicitDefaults = BUILT_IN_ROLE_DEFAULT_PERMISSIONS[role.id] ?? [];
          for (const perm of explicitDefaults) {
            if (!role.permissions.includes(perm)) {
              role.permissions.push(perm);
            }
          }
        }
      }
      for (const user of draft.users) {
        if (!user.accountStatus) {
          user.accountStatus = user.archivedAt
            ? 'ARCHIVED'
            : user.isActive
            ? 'ACTIVE'
            : 'SUSPENDED';
        }
      }
      meta.permissionCatalogMigratedVersion = 1;
      if (!meta.appliedMigrations.includes('MIGRATION_42_AUTH_RBAC_V1')) {
        meta.appliedMigrations.push('MIGRATION_42_AUTH_RBAC_V1');
      }
    }

    if (meta.firstRunAdminCompleted === undefined) {
      meta.firstRunAdminCompleted = Array.isArray(draft.users) && draft.users.length > 0;
    } else if (Array.isArray(draft.users) && draft.users.length > 0 && !meta.firstRunAdminCompleted) {
      meta.firstRunAdminCompleted = true;
    }

    // One-time Migration V43: Dual-Role Travel Agency Customer–Supplier Partner Integration
    // Strictly non-destructive: initializes partnerRelationships collection, normalizes existing links,
    // backfills newly introduced granular permission codes on built-in roles once without overwriting
    // post-migration admin customizations, and NEVER auto-links unrelated customers/suppliers by name.
    if ((meta.dualRolePartnersMigratedVersion ?? 0) < 1) {
      normalizeSnapshotForDualRolePartners(draft);
      if (!meta.appliedMigrations.includes('MIGRATION_43_DUAL_ROLE_PARTNERS_V1')) {
        const granularByBuiltInRole: Record<string, string[]> = {
          'ROLE-ADMIN': [
            'CUSTOMERS_VIEW',
            'CUSTOMERS_CREATE',
            'CUSTOMERS_EDIT',
            'SUPPLIERS_VIEW',
            'SUPPLIERS_CREATE',
            'SUPPLIERS_EDIT',
            'PARTNER_RELATIONSHIPS_VIEW',
            'PARTNER_RELATIONSHIPS_MANAGE',
          ],
          'ROLE-BOOKING': [
            'CUSTOMERS_VIEW',
            'CUSTOMERS_CREATE',
            'CUSTOMERS_EDIT',
            'SUPPLIERS_VIEW',
            'SUPPLIERS_CREATE',
            'SUPPLIERS_EDIT',
            'PARTNER_RELATIONSHIPS_VIEW',
            'PARTNER_RELATIONSHIPS_MANAGE',
          ],
          'ROLE-ACCOUNTANT': [
            'CUSTOMERS_VIEW',
            'SUPPLIERS_VIEW',
            'PARTNER_RELATIONSHIPS_VIEW',
          ],
          'ROLE-VIEWER': [
            'CUSTOMERS_VIEW',
            'SUPPLIERS_VIEW',
            'PARTNER_RELATIONSHIPS_VIEW',
          ],
        };
        for (const role of draft.roles) {
          const additions = granularByBuiltInRole[role.id];
          if (additions) {
            for (const perm of additions) {
              if (!role.permissions.includes(perm)) {
                role.permissions.push(perm);
              }
            }
          }
        }
        meta.appliedMigrations.push('MIGRATION_43_DUAL_ROLE_PARTNERS_V1');
      }
      meta.dualRolePartnersMigratedVersion = 1;
    }

    if (meta.schemaVersion < 43) {
      meta.schemaVersion = 43;
      meta.lastMigratedAt = nowIso;
    }

    draft.systemMigrationMetadata = meta;
  }

  public async init(forceRetry: boolean = false): Promise<void> {
    if (this.initialized && !forceRetry) return;
    if (this.initInFlightPromise) return this.initInFlightPromise;

    this.initErrorMessage = null;
    if (!this.initialized) {
      this.notify();
    }

    this.initInFlightPromise = (async () => {
      try {
        await sqliteEngine.initialize();
        const loaded = await sqliteEngine.loadPrimarySnapshot<IrmDatabaseSnapshot>(DB_STORAGE_KEY);
        if (loaded) {
          this.state = loaded;
          this.runIdempotentSchemaMigrations(this.state);

          // Non-destructive metadata normalization for existing records ONLY (zero demo reinsertion!)
          if (this.state.googleDriveConfig?.connectionStatus === 'CONNECTED' && !googleDriveAuthService.getActiveToken()) {
            this.state.googleDriveConfig.connectionStatus = 'DISCONNECTED';
            this.state.googleDriveConfig.lastBackupStatusAr =
              'انتهت جلسة Google OAuth أو أعيد تشغيل التطبيق (النسخ محلي فقط حتى إعادة الربط).';
          }
          for (const c of this.state.contracts) {
            c.version = c.version ?? 1;
            if (!c.historicalSnapshot) {
              const h = this.state.hotels.find((item) => item.id === c.hotelId);
              const s = this.state.suppliers.find((item) => item.id === c.supplierId);
              c.historicalSnapshot = captureContractHistoricalSnapshot({
                contract: c,
                hotel: h,
                supplier: s,
                capturedAt: `${c.createdAt}T09:00:00Z`,
              });
            }
          }
          for (const r of this.state.reservations) {
            r.version = r.version ?? 1;
            const h = this.state.hotels.find((item) => item.id === r.hotelId);
            const s = this.state.suppliers.find((item) => item.id === r.supplierId);
            const cu = this.state.customers.find((item) => item.id === r.customerId);
            const co = r.contractId ? this.state.contracts.find((item) => item.id === r.contractId) : null;
            const selReq = r.selectedSupplierRequestId
              ? this.state.supplierRequests.find((sr) => sr.id === r.selectedSupplierRequestId)
              : null;
            if (!r.cancellationPolicySnapshot) {
              r.cancellationPolicySnapshot = resolveReservationCancellationPolicySnapshotPure({
                reservation: r,
                contract: co,
                selectedSupplierRequest: selReq,
                hotel: h,
                supplier: s,
                capturedAt: `${r.createdAt}T10:00:00Z`,
              });
            }
            if (!r.historicalSnapshot) {
              r.historicalSnapshot = captureReservationHistoricalSnapshot({
                reservation: r,
                hotel: h,
                supplier: s,
                customer: cu,
                contract: co,
                selectedSupplierRequest: selReq,
                capturedAt: `${r.createdAt}T10:00:00Z`,
              });
            }
          }
          for (const a of this.state.financialAccounts) {
            a.version = a.version ?? 1;
            a.allowOverdraft = a.allowOverdraft ?? false;
          }
          for (const p of this.state.payments) {
            p.version = p.version ?? 1;
            p.refundedAmount = p.refundedAmount ?? 0;
            p.status = p.status ?? 'CONFIRMED';
          }
          // Always require fresh explicit PIN authentication after app bootstrap/reload
          this.activeSession = null;
          this.state.activeUserId = undefined;
          RecentItemsService.setActiveUserContext(null);
          PersonalizedWorkspaceService.setActiveUserContext(null);

          this.refreshScheduledNotificationsInDraft(this.state);
          await sqliteEngine.savePrimarySnapshot(DB_STORAGE_KEY, this.state);
        } else {
          this.activeSession = null;
          this.state.activeUserId = undefined;
          this.refreshScheduledNotificationsInDraft(this.state);
          await sqliteEngine.savePrimarySnapshot(DB_STORAGE_KEY, this.state);
        }

        // AUTH-02: Never expose global snapshot inspection or commit hooks on window
        if (typeof window !== 'undefined') {
          delete (window as any).__IRM_GET_SNAPSHOT__;
          delete (window as any).__IRM_COMMIT_STATE__;
        }
        this.initialized = true;
        this.initErrorMessage = null;
        this.notify();
      } catch (err) {
        const msg = `تعذر الوصول إلى قاعدة البيانات المحلية أو تهيئتها: ${(err as Error).message || 'خطأ غير معروف'}`;
        this.initialized = false;
        this.initErrorMessage = msg;
        this.notify();
        throw new Error(msg);
      } finally {
        this.initInFlightPromise = null;
      }
    })();

    return this.initInFlightPromise;
  }

  public async applyRestoredSnapshot(restoredSnapshot: IrmDatabaseSnapshot): Promise<void> {
    const auth = this.checkPermission(['MANAGE_SETTINGS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }
    const cleanSnapshot = structuredClone(restoredSnapshot);
    this.runIdempotentSchemaMigrations(cleanSnapshot);
    // Preserve current session if user still exists and is active in restored snapshot, else force re-login
    if (this.activeSession) {
      const stillValid = cleanSnapshot.users.find(
        (u) => u.id === this.activeSession!.userId && this.isUserEffectivelyActive(u)
      );
      if (!stillValid) {
        this.activeSession = null;
        cleanSnapshot.activeUserId = undefined;
      } else {
        cleanSnapshot.activeUserId = stillValid.id;
      }
    }
    await this.commitState(cleanSnapshot);
  }

  /**
   * Narrow authorized recovery path exclusively when an initialized database exists
   * with zero active system administrators (RECOVERY_REQUIRED).
   * - Unconditionally rejects unencrypted, tampered, or non-authenticated archives.
   * - Requires real AES-256-GCM cryptographic verification AND trusted recovery authorization
   *   bound to the existing installation or owner (never trusting an arbitrary encrypted archive
   *   and caller-selected passphrase alone).
   * - Safely suspends pre-authentication recovery if no trusted recovery authorization can be
   *   established on the existing installation, preserving 100% of existing data.
   */
  public async restoreBackupDuringRecovery(params: {
    archiveBuffer: Uint8Array;
    passphrase?: string;
    recoveryKey?: string;
    ownerIdentifier?: string;
    useBoundGoogleAuth?: boolean;
  }): Promise<{
    success: boolean;
    messageAr: string;
    code?:
      | 'INVALID_RECOVERY_STATE'
      | 'INVALID_ARCHIVE'
      | 'UNENCRYPTED_ARCHIVE_REJECTED'
      | 'ENCRYPTION_PASSPHRASE_REQUIRED'
      | 'ARCHIVE_VERIFICATION_FAILED'
      | 'RECOVERY_SUSPENDED'
      | 'RECOVERY_AUTHORIZATION_REQUIRED'
      | 'RECOVERY_AUTHORIZATION_FAILED'
      | 'RESTORE_FAILED';
  }> {
    const bootstrap = this.getAuthBootstrapStatus();
    if (bootstrap.state !== 'RECOVERY_REQUIRED') {
      return {
        success: false,
        code: 'INVALID_RECOVERY_STATE',
        messageAr: 'هذا المسار مخصص حصراً لاستعادة قاعدة بيانات مهيأة تفتقد لمدير نظام نشط.',
      };
    }
    if (!params.archiveBuffer || params.archiveBuffer.byteLength < 64) {
      return {
        success: false,
        code: 'INVALID_ARCHIVE',
        messageAr: 'يرجى اختيار ملف نسخة احتياطية (.irmbak) مشفر وصالح.',
      };
    }

    // Read primary container flags to reject unencrypted archives immediately regardless of passphrase
    const primaryView = new DataView(
      params.archiveBuffer.buffer,
      params.archiveBuffer.byteOffset,
      32
    );
    const magicText = new TextDecoder('ascii')
      .decode(params.archiveBuffer.subarray(0, 16))
      .replace(/\0/g, '');
    if (!magicText.startsWith('IRMBAK')) {
      return {
        success: false,
        code: 'INVALID_ARCHIVE',
        messageAr: 'صيغة الملف غير مدعومة — يتطلب الاسترداد ملف نسخة احتياطية معتمد (.irmbak).',
      };
    }
    const flagsBits = primaryView.getUint16(22, false);
    const isEncryptedFlag = (flagsBits & 0x0002) !== 0;
    if (!isEncryptedFlag) {
      return {
        success: false,
        code: 'UNENCRYPTED_ARCHIVE_REJECTED',
        messageAr:
          'رفض الاسترداد: لا يُسمح باستعادة نسخ احتياطية غير مشفرة قبل تسجيل الدخول. يجب استخدام نسخة مشفرة بتشفير AES-256-GCM موثّق.',
      };
    }

    const cleanPassphrase = params.passphrase?.trim() ?? '';
    if (!cleanPassphrase) {
      return {
        success: false,
        code: 'ENCRYPTION_PASSPHRASE_REQUIRED',
        messageAr: 'يرجى إدخال كلمة مرور تشفير النسخة الاحتياطية (AES-256-GCM).',
      };
    }

    // Verify full AES-256-GCM authentication tag, AAD, SHA-256 container integrity, and snapshot structure BEFORE trusting contents
    let verifiedArchive: Awaited<ReturnType<typeof BackupFormatEngine.validateEncryptedArchiveForCloudUpload>>;
    try {
      verifiedArchive = await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
        binaryBuffer: params.archiveBuffer,
        passphrase: cleanPassphrase,
      });
    } catch (err: any) {
      return {
        success: false,
        code: 'ARCHIVE_VERIFICATION_FAILED',
        messageAr:
          err?.message ||
          'فشل التحقق التشفيري من الأرشيف المشفر (كلمة المرور غير صحيحة أو الملف تالف/معدل).',
      };
    }

    // Establish trusted recovery authorization bound strictly to the EXISTING installation or existing owner
    const existingUsers = Array.isArray(this.state.users) ? this.state.users : [];
    const existingRoles = Array.isArray(this.state.roles) ? this.state.roles : [];
    const existingAdminAccounts = existingUsers.filter((u) => {
      if (u.archivedAt) return false;
      const role = existingRoles.find((r) => r.id === u.roleId);
      return this.isRoleSystemAdmin(role);
    });

    const adminsWithRecoveryKey = existingAdminAccounts.filter(
      (u) => Boolean(u.recoveryKeyHash && u.recoveryKeySalt)
    );
    const adminsWithBoundGoogle = existingAdminAccounts.filter(
      (u) => Boolean(u.boundGoogleEmail && u.boundGoogleEmail.trim())
    );
    const installedDriveEmail = this.state.googleDriveConfig?.connectedEmail?.trim().toLowerCase() || '';
    const verifiedInstalledManifests = (this.state.backupManifests ?? []).filter(
      (m) => m.verificationStatus === 'VERIFIED' && Boolean(m.sha256Checksum && m.sha256Checksum.trim())
    );

    const hasAnyTrustAnchor =
      adminsWithRecoveryKey.length > 0 ||
      adminsWithBoundGoogle.length > 0 ||
      Boolean(installedDriveEmail) ||
      verifiedInstalledManifests.length > 0;

    if (!hasAnyTrustAnchor) {
      return {
        success: false,
        code: 'RECOVERY_SUSPENDED',
        messageAr:
          'تم تعليق الاستعادة قبل الدخول لحماية قاعدة البيانات الحالية: لا يتوفر تفويض استرداد موثّق مرتبط بالمالك أو التثبيت الحالي (مفتاح استرداد مدير، أو حساب Google مرتبط، أو سجل نسخة احتياطية مشفرة موثّقة).',
      };
    }

    let trustedAuthorizationMethod:
      | 'OWNER_RECOVERY_KEY'
      | 'BOUND_GOOGLE_OAUTH'
      | 'INSTALLATION_VERIFIED_MANIFEST'
      | null = null;
    let consumedRecoveryKeyUserId: string | null = null;
    let consumedRecoveryKeyHash: string | null = null;

    // Anchor 1: Existing system administrator One-Time Recovery Key
    const suppliedRecoveryKey = params.recoveryKey?.trim();
    if (suppliedRecoveryKey) {
      const ownerQuery = params.ownerIdentifier?.trim().toLowerCase();
      const candidateAdmins = ownerQuery
        ? adminsWithRecoveryKey.filter(
            (u) => u.id.toLowerCase() === ownerQuery || u.username.toLowerCase() === ownerQuery
          )
        : adminsWithRecoveryKey;

      for (const admin of candidateAdmins) {
        const keyValid = await verifyRecoveryPhraseAsync(
          suppliedRecoveryKey,
          admin.recoveryKeyHash!,
          admin.recoveryKeySalt!
        );
        if (keyValid) {
          trustedAuthorizationMethod = 'OWNER_RECOVERY_KEY';
          consumedRecoveryKeyUserId = admin.id;
          consumedRecoveryKeyHash = admin.recoveryKeyHash!;
          break;
        }
      }

      if (!trustedAuthorizationMethod) {
        return {
          success: false,
          code: 'RECOVERY_AUTHORIZATION_FAILED',
          messageAr: 'رفض الاسترداد: مفتاح الاسترداد غير صالح أو لا يخص مدير النظام المسجّل على هذا الجهاز.',
        };
      }
    }

    // Anchor 2: Live verified Google OAuth bound to existing system administrator or connected installation Drive account
    if (!trustedAuthorizationMethod && params.useBoundGoogleAuth) {
      const activeToken = googleDriveAuthService.getActiveToken();
      let oauthEmail: string | null = null;
      if (activeToken && googleDriveAuthService.isValidOAuthToken(activeToken)) {
        oauthEmail = googleDriveAuthService.getUserProfile()?.email?.trim().toLowerCase() || null;
        if (!oauthEmail) {
          try {
            const profile = await googleDriveAuthService.fetchUserProfile(activeToken);
            oauthEmail = profile.email?.trim().toLowerCase() || null;
          } catch {
            oauthEmail = null;
          }
        }
      } else {
        try {
          const authRes = await googleDriveAuthService.requestAccessToken();
          if (googleDriveAuthService.isValidOAuthToken(authRes.accessToken) && authRes.profile?.email) {
            oauthEmail = authRes.profile.email.trim().toLowerCase();
          }
        } catch {
          oauthEmail = null;
        }
      }

      if (!oauthEmail) {
        return {
          success: false,
          code: 'RECOVERY_AUTHORIZATION_FAILED',
          messageAr: 'تعذر التحقق من جلسة Google OAuth المرتبطة بالمالك.',
        };
      }

      const ownerQuery = params.ownerIdentifier?.trim().toLowerCase();
      const allowedEmails = new Set<string>();
      for (const admin of adminsWithBoundGoogle) {
        if (
          !ownerQuery ||
          admin.id.toLowerCase() === ownerQuery ||
          admin.username.toLowerCase() === ownerQuery
        ) {
          allowedEmails.add(admin.boundGoogleEmail!.trim().toLowerCase());
        }
      }
      if (!ownerQuery && installedDriveEmail) {
        allowedEmails.add(installedDriveEmail);
      }

      if (!allowedEmails.has(oauthEmail)) {
        return {
          success: false,
          code: 'RECOVERY_AUTHORIZATION_FAILED',
          messageAr: 'رفض الاسترداد: حساب Google المستخدم لا يطابق بريد المالك المرتبط بهذا التثبيت.',
        };
      }
      trustedAuthorizationMethod = 'BOUND_GOOGLE_OAUTH';
    }

    // Anchor 3: Exact archive SHA-256 + backupId registered as VERIFIED in this installation's manifest ledger
    if (!trustedAuthorizationMethod) {
      const matchingManifest = verifiedInstalledManifests.find(
        (m) =>
          m.backupId === verifiedArchive.backupId &&
          m.sha256Checksum.trim().toLowerCase() === verifiedArchive.actualSha256.toLowerCase()
      );
      if (matchingManifest) {
        trustedAuthorizationMethod = 'INSTALLATION_VERIFIED_MANIFEST';
      }
    }

    if (!trustedAuthorizationMethod) {
      return {
        success: false,
        code: 'RECOVERY_AUTHORIZATION_REQUIRED',
        messageAr:
          'رفض الاسترداد: مجرد امتلاك أرشيف مشفر وكلمة مروره لا يكفي لإثبات الملكية. يرجى تقديم مفتاح الاسترداد لمدير النظام، أو المصادقة بحساب Google المرتبط، أو استخدام نسخة مسجّلة وموثّقة من هذا التثبيت.',
      };
    }

    try {
      const outcome = await restoreService.executeRestore({
        archiveBuffer: params.archiveBuffer,
        passphrase: cleanPassphrase,
        activeSnapshot: this.state,
        performedByUserId: 'SYSTEM_RECOVERY',
        performedByUserName: `استعادة موثقة (${trustedAuthorizationMethod})`,
        commitStateCallback: async (nextSnapshot) => {
          const cleanSnapshot = structuredClone(nextSnapshot);
          this.runIdempotentSchemaMigrations(cleanSnapshot);
          const restoredAdmins = this.countActiveSystemAdmins(cleanSnapshot.users, cleanSnapshot.roles);
          if (restoredAdmins === 0) {
            throw new Error('النسخة الاحتياطية المختارة لا تحتوي على أي مدير نظام نشط.');
          }
          // Prevent one-time recovery key replay if restored snapshot carries the consumed key hash
          if (
            trustedAuthorizationMethod === 'OWNER_RECOVERY_KEY' &&
            consumedRecoveryKeyUserId &&
            consumedRecoveryKeyHash
          ) {
            const matchedRestoredUser = cleanSnapshot.users.find(
              (u) =>
                u.id === consumedRecoveryKeyUserId &&
                u.recoveryKeyHash === consumedRecoveryKeyHash
            );
            if (matchedRestoredUser) {
              matchedRestoredUser.recoveryKeyHash = undefined;
              matchedRestoredUser.recoveryKeySalt = undefined;
            }
          }
          this.activeSession = null;
          cleanSnapshot.activeUserId = undefined;
          RecentItemsService.setActiveUserContext(null);
          PersonalizedWorkspaceService.setActiveUserContext(null);
          await this.commitState(cleanSnapshot);
        },
      });
      return {
        success: true,
        messageAr: `${outcome.messageAr} يرجى تسجيل الدخول الآن ببيانات مدير النظام المستعاد.`,
      };
    } catch (err: any) {
      return {
        success: false,
        code: 'RESTORE_FAILED',
        messageAr: err?.message || 'تعذر التحقق من ملف النسخة الاحتياطية أثناء الاسترداد.',
      };
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  /**
   * Non-sensitive trade branding summary for the pre-auth lock screen without exposing any commercial or account data.
   */
  public getPublicBrandingSummary(): { businessName: string; professionalName: string } {
    return {
      businessName: this.state.businessProfile?.tradeNameAr || 'IRM Pro Enterprise',
      professionalName: this.state.businessProfile?.professionalName || '',
    };
  }

  /**
   * COMMAND 42 (AUTH-02), COMMAND 43 (RBAC Data Scoping) & Section 5 Authorization Boundary:
   * - Unauthenticated callers receive a strictly redacted empty shell (zero users, roles, customers,
   *   suppliers, hotels, contracts, reservations, invoices, payments, audit logs, or Drive credentials).
   * - Authenticated callers receive an independent defensive clone scoped by their permissions.
   */
  public getSnapshot(): IrmDatabaseSnapshot {
    if (!this.hasValidAuthenticatedSession(this.state)) {
      const safeShell = createCleanProductionSnapshot();
      safeShell.roles = [];
      safeShell.users = [];
      safeShell.documentTemplates = [];
      safeShell.exchangeRates = [];
      safeShell.traceabilityMatrix = [];
      safeShell.googleDriveConfig = undefined;
      safeShell.businessProfile = {
        ...safeShell.businessProfile,
        tradeNameAr: this.state.businessProfile?.tradeNameAr || safeShell.businessProfile.tradeNameAr,
        tradeNameEn: this.state.businessProfile?.tradeNameEn || safeShell.businessProfile.tradeNameEn,
        professionalName: this.state.businessProfile?.professionalName || safeShell.businessProfile.professionalName,
        defaultCurrency: this.state.businessProfile?.defaultCurrency || safeShell.businessProfile.defaultCurrency,
        taxNumber: '',
        licenseNumber: '',
        phone: '',
        secondaryPhone: '',
        email: '',
        website: '',
        address: '',
        stampSignatureText: '',
      };
      safeShell.systemMigrationMetadata = this.state.systemMigrationMetadata
        ? structuredClone(this.state.systemMigrationMetadata)
        : safeShell.systemMigrationMetadata;
      return safeShell;
    }

    const clone = structuredClone(this.state);
    clone.users = (clone.users ?? []).map((u) => this.redactUserRecord(u));
    if (!Array.isArray(clone.partnerRelationships)) {
      clone.partnerRelationships = [];
    }

    const canViewSuppliers = this.hasPermission(['SUPPLIERS_VIEW']);
    const canViewCustomers = this.hasPermission(['CUSTOMERS_VIEW']);

    if (!canViewSuppliers) {
      clone.suppliers = [];
      clone.partnerRelationships = [];
      clone.customers = (clone.customers ?? []).map((c) => ({
        ...c,
        linkedSupplierId: null,
        partnerRelationshipId: null,
      }));
    }

    if (!canViewCustomers) {
      clone.customers = [];
      clone.partnerRelationships = [];
      clone.suppliers = (clone.suppliers ?? []).map((s) => ({
        ...s,
        linkedCustomerId: null,
        partnerRelationshipId: null,
      }));
    }

    return clone;
  }

  /**
   * Non-sensitive credential security metadata for authenticated security panels & tests
   * without ever exposing pinHash, pinSalt, recoveryKeyHash, or recoveryKeySalt.
   */
  public getCredentialSecurityMetadata(userId?: string): UserCredentialSecurityMetadata | null {
    const targetId = userId || this.activeSession?.userId;
    if (!targetId) return null;
    const user = this.state.users.find((u) => u.id === targetId);
    if (!user) return null;
    const meta = parsePinHashMetadata(user.pinHash);
    return {
      userId: user.id,
      algorithm: meta.algorithm,
      iterations: meta.iterations,
      meetsMinimumWorkFactor: meta.meetsMinimumWorkFactor,
      hasRecoveryKey: Boolean(user.recoveryKeyHash && user.recoveryKeySalt),
      boundGoogleEmail: user.boundGoogleEmail ?? null,
      isDefaultCredential: Boolean(user.isDefaultCredential),
      mustChangePin: Boolean(user.mustChangePin),
      failedAttempts: user.failedAttempts ?? 0,
      lockedUntil: user.lockedUntil ?? null,
      lastPinChangedAt: user.lastPinChangedAt ?? null,
    };
  }

  /**
   * Narrow pre-auth status check for an explicitly typed username/id (lockout timer & masked recovery options only).
   * Never enumerates accounts, roles, admin identities, or full names prior to authentication.
   */
  public lookupPreAuthAccountStatus(identifier: string): PreAuthAccountStatusSummary | null {
    const q = identifier.trim().toLowerCase();
    if (!q) return null;
    const user = this.state.users.find(
      (u) =>
        (u.accountStatus ?? (u.isActive ? 'ACTIVE' : 'SUSPENDED')) !== 'ARCHIVED' &&
        (u.username.toLowerCase() === q || u.id.toLowerCase() === q)
    );
    if (!user) return null;
    const now = Date.now();
    const lockMs = user.lockedUntil ? new Date(user.lockedUntil).getTime() : 0;
    const remaining = lockMs > now ? Math.ceil((lockMs - now) / 1000) : 0;
    let maskedEmail: string | null = null;
    if (user.boundGoogleEmail) {
      const [local, domain] = user.boundGoogleEmail.split('@');
      maskedEmail =
        local && domain ? `${local.slice(0, Math.min(2, local.length))}***@${domain}` : '***';
    }
    return {
      isLocked: remaining > 0,
      lockedUntil: remaining > 0 ? user.lockedUntil ?? null : null,
      lockedRemainingSeconds: remaining,
      hasRecoveryKey: Boolean(user.recoveryKeyHash && user.recoveryKeySalt),
      hasBoundGoogleEmail: Boolean(user.boundGoogleEmail),
      maskedBoundGoogleEmail: maskedEmail,
    };
  }

  /**
   * Authenticated-only active users list for the topbar Switch User modal.
   * Section 5: Strictly rejects unauthenticated enumeration by returning [] prior to authentication.
   */
  public getLoginCandidates(): LoginCandidateSummary[] {
    if (!this.hasValidAuthenticatedSession(this.state)) {
      return [];
    }
    const now = Date.now();
    return this.state.users
      .filter((u) => {
        const status = u.accountStatus ?? (u.isActive ? 'ACTIVE' : 'SUSPENDED');
        return status !== 'ARCHIVED';
      })
      .map((u) => {
        const role = this.state.roles.find((r) => r.id === u.roleId);
        const lockMs = u.lockedUntil ? new Date(u.lockedUntil).getTime() : 0;
        const remaining = lockMs > now ? Math.ceil((lockMs - now) / 1000) : 0;
        return {
          id: u.id,
          fullName: u.fullName,
          username: u.username,
          jobTitle: u.jobTitle,
          roleId: u.roleId,
          roleNameAr: role?.nameAr ?? u.roleId,
          accountStatus: u.accountStatus ?? (u.isActive ? 'ACTIVE' : 'SUSPENDED'),
          isLocked: remaining > 0,
          lockedUntil: remaining > 0 ? u.lockedUntil : null,
          lockedRemainingSeconds: remaining,
          hasRecoveryKey: Boolean(u.recoveryKeyHash && u.recoveryKeySalt),
          boundGoogleEmail: u.boundGoogleEmail ?? null,
          isDefaultCredential: Boolean(u.isDefaultCredential),
          mustChangePin: Boolean(u.mustChangePin),
          lastLoginAt: u.lastLoginAt ?? null,
        };
      });
  }

  /**
   * Authoritative pre-auth bootstrap state derived strictly from the initialized
   * persistent database (this.state), never from the redacted getSnapshot() UI shell.
   * Exposes only the minimum state tag needed to choose the auth screen without
   * leaking usernames, user lists, credentials, hashes, roles, or commercial records.
   */
  public getAuthBootstrapStatus(): AuthBootstrapSummary {
    if (this.initErrorMessage) {
      return { state: 'STORAGE_ERROR', errorMessageAr: this.initErrorMessage };
    }
    if (!this.initialized && !this.hasExplicitInitialSnapshot) {
      return { state: 'LOADING' };
    }

    const users = Array.isArray(this.state.users) ? this.state.users : [];
    const roles = Array.isArray(this.state.roles) ? this.state.roles : [];
    const activeAdmins = this.countActiveSystemAdmins(users, roles);

    if (activeAdmins > 0) {
      return { state: 'LOGIN_REQUIRED' };
    }

    const setupPreviouslyCompleted = Boolean(this.state.systemMigrationMetadata?.firstRunAdminCompleted);
    if (users.length === 0 && !setupPreviouslyCompleted) {
      return { state: 'SETUP_REQUIRED' };
    }

    return { state: 'RECOVERY_REQUIRED' };
  }

  public needsFirstRunAdminSetup(): boolean {
    return this.getAuthBootstrapStatus().state === 'SETUP_REQUIRED';
  }

  public async completeFirstRunAdminSetup(params: {
    fullName: string;
    username: string;
    pin: string;
    confirmPin: string;
    jobTitle?: string;
    emailOrPhone?: string;
  }): Promise<{
    success: boolean;
    messageAr: string;
    code?: 'ADMIN_ALREADY_EXISTS' | 'RECOVERY_REQUIRED' | 'STORAGE_ERROR' | 'VALIDATION_ERROR';
    activeUser?: User;
    session?: UserSession;
  }> {
    const runTask = async (): Promise<{
      success: boolean;
      messageAr: string;
      code?: 'ADMIN_ALREADY_EXISTS' | 'RECOVERY_REQUIRED' | 'STORAGE_ERROR' | 'VALIDATION_ERROR';
      activeUser?: User;
      session?: UserSession;
    }> => {
      if (!this.initialized && !this.hasExplicitInitialSnapshot) {
        try {
          await this.init();
        } catch (err) {
          return {
            success: false,
            code: 'STORAGE_ERROR',
            messageAr: (err as Error).message || 'تعذر الوصول إلى قاعدة البيانات المحلية.',
          };
        }
      }

      const bootstrap = this.getAuthBootstrapStatus();
      if (bootstrap.state === 'LOGIN_REQUIRED') {
        return {
          success: false,
          code: 'ADMIN_ALREADY_EXISTS',
          messageAr: 'يوجد بالفعل مدير نظام نشط في قاعدة البيانات — لا يمكن تنفيذ الإعداد الأولي مرة أخرى.',
        };
      }
      if (bootstrap.state === 'RECOVERY_REQUIRED') {
        return {
          success: false,
          code: 'RECOVERY_REQUIRED',
          messageAr:
            'توجد قاعدة بيانات مهيأة مسبقاً دون حساب مدير نظام نشط — الإعداد الأولي غير متاح لحماية البيانات.',
        };
      }
      if (bootstrap.state !== 'SETUP_REQUIRED') {
        return {
          success: false,
          code: 'STORAGE_ERROR',
          messageAr: bootstrap.errorMessageAr || 'تعذر التحقق من جاهزية قاعدة البيانات المحلية.',
        };
      }

      const cleanFullName = params.fullName.trim();
      const cleanUsername = params.username.trim().toLowerCase();
      const cleanPin = params.pin.trim();
      if (cleanFullName.length < 3) {
        return {
          success: false,
          code: 'VALIDATION_ERROR',
          messageAr: 'يرجى إدخال الاسم الكامل لمدير النظام (3 أحرف على الأقل).',
        };
      }
      if (!/^[a-z0-9._-]{3,32}$/i.test(cleanUsername)) {
        return {
          success: false,
          code: 'VALIDATION_ERROR',
          messageAr: 'اسم المستخدم يجب أن يتكون من 3 إلى 32 حرفاً (أحرف إنجليزية وأرقام فقط).',
        };
      }
      if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 32) {
        return {
          success: false,
          code: 'VALIDATION_ERROR',
          messageAr: 'يجب أن تكون كلمة المرور أو رمز PIN من 4 إلى 32 حرفاً أو رقماً.',
        };
      }
      if (cleanPin === '1234' || cleanPin === '0000' || cleanPin === '1111') {
        return {
          success: false,
          code: 'VALIDATION_ERROR',
          messageAr: 'لا يسمح باستخدام رمز PIN افتراضي أو ضعيف (مثل 1234 أو 0000) لمدير النظام.',
        };
      }
      if (cleanPin !== params.confirmPin.trim()) {
        return {
          success: false,
          code: 'VALIDATION_ERROR',
          messageAr: 'رمز PIN وتأكيده غير متطابقين.',
        };
      }

      const draft = structuredClone(this.state);
      this.runIdempotentSchemaMigrations(draft);
      let adminRole = draft.roles.find((r) => r.id === 'ROLE-ADMIN');
      if (!adminRole) {
        adminRole = {
          id: 'ROLE-ADMIN',
          code: 'ADMIN',
          nameAr: 'المدير العام والمالك التجاري',
          nameEn: 'Principal Managing Director',
          descriptionAr: 'صلاحيات الإدارة العليا الكاملة واعتماد السياسات والعمليات المالية والتدقيق.',
          permissions: [...BUILT_IN_ROLE_DEFAULT_PERMISSIONS['ROLE-ADMIN']],
          isBuiltIn: true,
          isRetired: false,
          createdAt: new Date().toISOString(),
        };
        draft.roles.unshift(adminRole);
      }

      const salt = generatePinSalt();
      const pinHash = await hashPinWithSaltAsync(cleanPin, salt, PIN_KDF_ITERATIONS);
      const nowIso = new Date().toISOString();
      const newAdmin: User = {
        id: `USR-ADMIN-${Date.now().toString(36).toUpperCase()}`,
        fullName: cleanFullName,
        username: cleanUsername,
        jobTitle: params.jobTitle?.trim() || 'المدير العام للنظام',
        emailOrPhone: params.emailOrPhone?.trim() || '',
        roleId: adminRole.id,
        pinHash,
        pinSalt: salt,
        isActive: true,
        accountStatus: 'ACTIVE',
        mustChangePin: false,
        isDefaultCredential: false,
        isSeedAccount: false,
        failedAttempts: 0,
        lockedUntil: null,
        lastLoginAt: nowIso,
        lastPinChangedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      draft.users.unshift(newAdmin);
      const session: UserSession = {
        id: generateSecureSessionId(),
        userId: newAdmin.id,
        roleId: newAdmin.roleId,
        startedAt: nowIso,
        lastActivityAt: nowIso,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
        deviceInfo: this.getLocalDeviceLabel(),
        isActive: true,
      };
      draft.sessions = [session, ...(draft.sessions ?? [])].slice(0, 50);
      draft.activeUserId = newAdmin.id;
      if (draft.systemMigrationMetadata) {
        draft.systemMigrationMetadata.firstRunAdminCompleted = true;
      }

      draft.auditLogs.unshift({
        id: `AUD-INIT-ADMIN-${Date.now()}`,
        userId: newAdmin.id,
        userName: newAdmin.fullName,
        actionType: 'AUTH',
        entityName: 'SystemAdministratorSetup',
        entityId: newAdmin.id,
        previousValue: 'NO_ADMIN',
        newValue: `${newAdmin.fullName} (${newAdmin.username})`,
        reason: 'إتمام الإعداد الأولي لمدير النظام وإنشاء أول جلسة مصادق عليها ببصمة PBKDF2-600K',
        timestamp: nowIso,
      });

      this.activeSession = structuredClone(session);
      RecentItemsService.setActiveUserContext(newAdmin.id);
      PersonalizedWorkspaceService.setActiveUserContext(newAdmin.id);
      await this.commitState(draft);

      return {
        success: true,
        messageAr: `تم إنشاء حساب مدير النظام (${newAdmin.fullName}) وتسجيل الدخول بنجاح.`,
        activeUser: this.redactUserRecord(newAdmin),
        session: structuredClone(session),
      };
    };

    const nextQueued = this.firstRunSetupQueue.then(runTask, runTask);
    this.firstRunSetupQueue = nextQueued.catch(() => undefined);
    return nextQueued;
  }

  private getLocalDeviceLabel(): string {
    if (typeof navigator !== 'undefined' && navigator.userAgent) {
      const ua = navigator.userAgent;
      if (/Android/i.test(ua)) return 'Android Local Device';
      if (/iPhone|iPad/i.test(ua)) return 'iOS Local Device';
      return 'Desktop Local Browser';
    }
    return 'Local Runtime';
  }

  // ============================================================================
  // COMMAND 42 (AUTH-02) — AUTHENTICATED SESSION & RBAC ENFORCEMENT
  // ============================================================================

  public hasValidAuthenticatedSession(sourceState: IrmDatabaseSnapshot = this.state): boolean {
    if (!this.activeSession || !this.activeSession.isActive) {
      return false;
    }
    const expiresAtMs = new Date(this.activeSession.expiresAt).getTime();
    if (!Number.isFinite(expiresAtMs) || Date.now() >= expiresAtMs) {
      this.activeSession = null;
      RecentItemsService.setActiveUserContext(null);
      PersonalizedWorkspaceService.setActiveUserContext(null);
      return false;
    }
    const user = sourceState.users.find((u) => u.id === this.activeSession!.userId);
    if (!this.isUserEffectivelyActive(user)) {
      this.activeSession = null;
      RecentItemsService.setActiveUserContext(null);
      PersonalizedWorkspaceService.setActiveUserContext(null);
      return false;
    }
    const role = sourceState.roles.find((r) => r.id === user!.roleId);
    if (!role || role.isRetired) {
      this.activeSession = null;
      RecentItemsService.setActiveUserContext(null);
      PersonalizedWorkspaceService.setActiveUserContext(null);
      return false;
    }
    return true;
  }

  public getActiveSession(): UserSession | null {
    if (!this.hasValidAuthenticatedSession(this.state)) {
      return null;
    }
    return this.activeSession ? structuredClone(this.activeSession) : null;
  }

  public async logout(reason: string = 'تسجيل خروج يدوي من الجلسة'): Promise<{ success: boolean; messageAr: string }> {
    const draft = structuredClone(this.state);
    const nowIso = new Date().toISOString();
    const prevSession = this.activeSession;
    const prevUser = prevSession ? draft.users.find((u) => u.id === prevSession.userId) : null;

    if (prevSession && Array.isArray(draft.sessions)) {
      for (const s of draft.sessions) {
        if (s.id === prevSession.id) {
          s.isActive = false;
          s.invalidatedReason = reason;
        }
      }
    }

    if (prevUser) {
      draft.auditLogs.unshift({
        id: `AUD-LOGOUT-${Date.now()}`,
        userId: prevUser.id,
        userName: prevUser.fullName,
        actionType: 'AUTH',
        entityName: 'UserSession',
        entityId: prevSession?.id ?? prevUser.id,
        previousValue: 'AUTHENTICATED',
        newValue: 'LOGGED_OUT',
        reason,
        timestamp: nowIso,
      });
    }

    this.activeSession = null;
    draft.activeUserId = undefined;
    RecentItemsService.setActiveUserContext(null);
    PersonalizedWorkspaceService.setActiveUserContext(null);
    await this.commitState(draft);
    return { success: true, messageAr: 'تم تسجيل الخروج وإنهاء الجلسة الأمنية بنجاح.' };
  }

  private invalidateUserSessionsInDraft(draft: IrmDatabaseSnapshot, userId: string, reason: string): void {
    if (Array.isArray(draft.sessions)) {
      for (const s of draft.sessions) {
        if (s.userId === userId && s.isActive) {
          s.isActive = false;
          s.invalidatedReason = reason;
        }
      }
    }
    if (this.activeSession && this.activeSession.userId === userId) {
      this.activeSession = null;
      draft.activeUserId = undefined;
      RecentItemsService.setActiveUserContext(null);
      PersonalizedWorkspaceService.setActiveUserContext(null);
    }
  }

  public async revokeSessionById(
    sessionId: string,
    reason: string = 'إنهاء جلسة نشطة من لوحة الأمان'
  ): Promise<{ success: boolean; messageAr: string }> {
    const currentUser = this.getActiveUser(this.state);
    if (!currentUser) {
      return { success: false, messageAr: 'رفض المصادقة: لا توجد جلسة نشطة.' };
    }
    const draft = structuredClone(this.state);
    const targetSession = (draft.sessions ?? []).find((s) => s.id === sessionId);
    if (!targetSession) {
      return { success: false, messageAr: 'الجلسة المطلوبة غير موجودة.' };
    }
    if (targetSession.userId !== currentUser.id) {
      const auth = this.checkPermission(['USERS_MANAGE', 'MANAGE_SETTINGS']);
      if (!auth.allowed) {
        return { success: false, messageAr: auth.messageAr };
      }
    }

    targetSession.isActive = false;
    targetSession.invalidatedReason = reason;
    if (this.activeSession?.id === sessionId) {
      this.activeSession = null;
      draft.activeUserId = undefined;
      RecentItemsService.setActiveUserContext(null);
      PersonalizedWorkspaceService.setActiveUserContext(null);
    }

    draft.auditLogs.unshift({
      id: `AUD-SESS-REV-${Date.now()}`,
      userId: currentUser.id,
      userName: currentUser.fullName,
      actionType: 'AUTH',
      entityName: 'UserSession',
      entityId: sessionId,
      previousValue: 'ACTIVE',
      newValue: 'REVOKED',
      reason,
      timestamp: new Date().toISOString(),
    });
    await this.commitState(draft);
    return { success: true, messageAr: 'تم إنهاء الجلسة المحددة بنجاح.' };
  }

  /**
   * Strictly returns the authenticated active user ONLY when a valid active session exists.
   * Never falls back to users[0] or any persisted activeUserId without an authenticated session.
   */
  public getActiveUser(sourceState: IrmDatabaseSnapshot = this.state): User | null {
    if (!this.hasValidAuthenticatedSession(sourceState)) {
      return null;
    }
    const found = sourceState.users.find((u) => u.id === this.activeSession!.userId);
    if (!this.isUserEffectivelyActive(found)) {
      return null;
    }
    return this.redactUserRecord(found!);
  }

  private requireAuthenticatedUser(sourceState: IrmDatabaseSnapshot = this.state): User {
    const user = this.getActiveUser(sourceState);
    if (!user) {
      throw new Error('رفض المصادقة (AUTH-02): لا توجد جلسة مستخدم مصادق عليها حالياً لتنفيذ العملية.');
    }
    return user;
  }

  public getActiveRole(sourceState: IrmDatabaseSnapshot = this.state): Role | undefined {
    const user = this.getActiveUser(sourceState);
    if (!user) return undefined;
    const role = sourceState.roles.find((r) => r.id === user.roleId);
    if (!role || role.isRetired) return undefined;
    return structuredClone(role);
  }

  public hasPermission(
    requiredAnyOf: string | string[],
    sourceState: IrmDatabaseSnapshot = this.state
  ): boolean {
    const user = this.getActiveUser(sourceState);
    if (!user) return false;
    const role = sourceState.roles.find((r) => r.id === user.roleId);
    if (!role || role.isRetired) return false;
    return roleHasAnyPermission(role.permissions, requiredAnyOf);
  }

  public canAccessModule(moduleId: NavigationModuleId, sourceState: IrmDatabaseSnapshot = this.state): boolean {
    const role = this.getActiveRole(sourceState);
    return canRoleAccessNavigationModule(role, moduleId);
  }

  public checkPermission(
    requiredAnyOf: string | string[],
    sourceState: IrmDatabaseSnapshot = this.state
  ): { allowed: boolean; messageAr: string; user: User | null; role?: Role } {
    const list = Array.isArray(requiredAnyOf) ? requiredAnyOf : [requiredAnyOf];
    const user = this.getActiveUser(sourceState);
    const role = this.getActiveRole(sourceState);
    if (!user || !role) {
      return {
        allowed: false,
        messageAr: 'رفض المصادقة والصلاحية (AUTH-02/RBAC): يجب تسجيل الدخول بجلسة مستخدم مصادق عليها ونشطة لتنفيذ هذه العملية.',
        user: null,
        role: undefined,
      };
    }
    if (!this.hasPermission(list, sourceState)) {
      return {
        allowed: false,
        messageAr: `رفض الصلاحية (RBAC): المستخدم الحالي (${user.fullName} — ${role.nameAr}) لا يملك الصلاحية المطلوبة (${list.join(' / ')}) لتنفيذ هذه العملية.`,
        user,
        role,
      };
    }
    return { allowed: true, messageAr: 'مصرح به.', user, role };
  }

  /**
   * Unified PIN authentication & lockout enforcement used by BOTH `verifyPinAndLogin` and `switchActiveUser` (AUTH-03 & AUTH-04).
   * - Checks account active/suspended/archived state and `lockedUntil` BEFORE verifying PIN.
   * - Uses async WebCrypto PBKDF2-HMAC-SHA256 (600,000 iterations) without blocking the UI thread.
   * - Enforces progressive lockout on repeated failed attempts for BOTH initial login and user switching.
   * - Automatically upgrades legacy/lower-iteration hashes to 600,000-iteration PBKDF2-HMAC-SHA256 with a fresh 16-byte random salt.
   */
  private async authenticateWithPinUnified(params: {
    targetIdentifier?: string;
    pin: string;
    mode: 'LOGIN' | 'SWITCH';
  }): Promise<{
    success: boolean;
    messageAr: string;
    activeUser?: User;
    session?: UserSession;
    lockedSeconds?: number;
    upgradedHash?: boolean;
    requiresPinChange?: boolean;
    isDefaultCredential?: boolean;
  }> {
    const draft = structuredClone(this.state);
    const prevUser = this.getActiveUser(draft);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    let targetUser: User | undefined;
    const rawId = params.targetIdentifier?.trim();
    if (rawId) {
      const lowered = rawId.toLowerCase();
      targetUser = draft.users.find(
        (u) => u.id === rawId || u.username.toLowerCase() === lowered
      );
    } else if (params.mode === 'LOGIN') {
      // If omitted in legacy callers/tests, resolve explicitly to first active non-archived user only for PIN verification (never bypassing PIN)
      targetUser = draft.users.find((u) => this.isUserEffectivelyActive(u));
    }

    if (!targetUser) {
      return { success: false, messageAr: 'لم يتم العثور على حساب المستخدم المحدد.' };
    }

    const status = targetUser.accountStatus ?? (targetUser.isActive ? 'ACTIVE' : 'SUSPENDED');
    if (!targetUser.isActive || status === 'SUSPENDED' || status === 'ARCHIVED' || targetUser.archivedAt) {
      return {
        success: false,
        messageAr: `حساب المستخدم (${targetUser.fullName}) موقوف أو مؤرشف حالياً ولا يمكن تسجيل الدخول إليه.`,
      };
    }

    const targetRole = draft.roles.find((r) => r.id === targetUser!.roleId);
    if (!targetRole || targetRole.isRetired) {
      return {
        success: false,
        messageAr: `مجموعة الصلاحيات المرتبطة بالمستخدم (${targetUser.fullName}) متقاعدة أو غير صالحة.`,
      };
    }

    // AUTH-04: Enforce lockout uniformly for BOTH login and user switching
    if (targetUser.lockedUntil) {
      const lockTime = new Date(targetUser.lockedUntil).getTime();
      if (lockTime > now) {
        const remaining = Math.ceil((lockTime - now) / 1000);
        draft.auditLogs.unshift({
          id: `AUD-LOCKED-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          userId: prevUser?.id ?? targetUser.id,
          userName: prevUser?.fullName ?? targetUser.fullName,
          actionType: 'AUTH',
          entityName: params.mode === 'SWITCH' ? 'ActiveUserSession' : 'UserSession',
          entityId: targetUser.id,
          previousValue: `LOCKED_UNTIL=${targetUser.lockedUntil}`,
          newValue: `DENIED_LOCKED (${params.mode})`,
          reason: `رفض محاولة ${params.mode === 'SWITCH' ? 'تبديل المستخدم' : 'تسجيل الدخول'} إلى (${targetUser.fullName}) لأن الحساب مقفل أمنياً لمدة ${remaining} ثانية متبقية.`,
          timestamp: nowIso,
        });
        await this.commitState(draft);
        return {
          success: false,
          messageAr: `الحساب (${targetUser.fullName}) مقفل مؤقتاً بسبب تكرار المحاولات الخاطئة. يرجى الانتظار ${remaining} ثانية.`,
          lockedSeconds: remaining,
        };
      }
      targetUser.lockedUntil = null;
    }

    const trimmedPin = typeof params.pin === 'string' ? params.pin.trim() : '';
    if (!trimmedPin) {
      draft.auditLogs.unshift({
        id: `AUD-MISSING-PIN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        userId: prevUser?.id ?? targetUser.id,
        userName: prevUser?.fullName ?? targetUser.fullName,
        actionType: 'AUTH',
        entityName: params.mode === 'SWITCH' ? 'ActiveUserSession' : 'UserSession',
        entityId: targetUser.id,
        previousValue: prevUser ? `${prevUser.fullName} (${prevUser.id})` : 'UNAUTHENTICATED',
        newValue: `DENIED_MISSING_PIN -> ${targetUser.fullName} (${targetUser.id})`,
        reason: `رفض محاولة ${params.mode === 'SWITCH' ? 'تبديل المستخدم' : 'تسجيل الدخول'} إلى (${targetUser.fullName}) لعدم تقديم الرقم السري (PIN).`,
        timestamp: nowIso,
      });
      await this.commitState(draft);
      return {
        success: false,
        messageAr: 'يرجى إدخال الرقم السري (PIN) الصحيح لإتمام المصادقة.',
      };
    }

    // AUTH-03: Full 600,000-iteration async WebCrypto PBKDF2-HMAC-SHA256 verification
    const verification = await verifyPinHashAsync(trimmedPin, targetUser.pinHash, targetUser.pinSalt);
    if (!verification.valid) {
      targetUser.failedAttempts = (targetUser.failedAttempts ?? 0) + 1;
      const lockSecs = calculateLockoutSeconds(targetUser.failedAttempts);
      if (lockSecs > 0) {
        targetUser.lockedUntil = new Date(Date.now() + lockSecs * 1000).toISOString();
      }
      draft.auditLogs.unshift({
        id: `AUD-AUTH-FAIL-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        userId: prevUser?.id ?? targetUser.id,
        userName: prevUser?.fullName ?? targetUser.fullName,
        actionType: 'AUTH',
        entityName: params.mode === 'SWITCH' ? 'ActiveUserSession' : 'UserSession',
        entityId: targetUser.id,
        previousValue: `Attempts: ${targetUser.failedAttempts - 1}`,
        newValue:
          lockSecs > 0
            ? `AUTH_FAILED_LOCKED_${lockSecs}S (#${targetUser.failedAttempts})`
            : `AUTH_FAILED (#${targetUser.failedAttempts})`,
        reason:
          params.mode === 'SWITCH'
            ? `فشل التحقق من الرقم السري (PIN) أثناء محاولة تبديل المستخدم إلى (${targetUser.fullName}) — لم يتغير المستخدم النشط.`
            : `محاولة إدخال رقم سري PIN غير صحيح لحساب (${targetUser.fullName}).`,
        timestamp: nowIso,
      });
      await this.commitState(draft);
      return {
        success: false,
        messageAr:
          lockSecs > 0
            ? `الرقم السري غير صحيح. تم تطبيق قفل أمني مؤقت على الحساب لمدة ${lockSecs} ثانية.`
            : params.mode === 'SWITCH'
            ? `فشل المصادقة: الرقم السري (PIN) غير صحيح (المحاولة ${targetUser.failedAttempts}) — لم يتم تغيير المستخدم النشط.`
            : `الرقم السري غير صحيح (المحاولة ${targetUser.failedAttempts}).`,
        lockedSeconds: lockSecs,
      };
    }

    // Automatic transparent upgrade to 600,000-iteration PBKDF2-HMAC-SHA256 with fresh 16-byte random salt
    let upgradedHash = false;
    if (verification.needsUpgrade || isLegacyPinHash(targetUser.pinHash)) {
      const newSalt = generatePinSalt();
      targetUser.pinSalt = newSalt;
      targetUser.pinHash = await hashPinWithSaltAsync(trimmedPin, newSalt, PIN_KDF_ITERATIONS);
      upgradedHash = true;
    }

    targetUser.failedAttempts = 0;
    targetUser.lockedUntil = null;
    targetUser.lastLoginAt = nowIso;

    // Deactivate previous active session on this client cleanly
    if (this.activeSession && Array.isArray(draft.sessions)) {
      for (const s of draft.sessions) {
        if (s.id === this.activeSession.id) {
          s.isActive = false;
          s.invalidatedReason = params.mode === 'SWITCH' ? 'USER_SWITCHED' : 'RE_AUTHENTICATED';
        }
      }
    }

    const newSession: UserSession = {
      id: generateSecureSessionId(),
      userId: targetUser.id,
      roleId: targetUser.roleId,
      startedAt: nowIso,
      lastActivityAt: nowIso,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      deviceInfo: this.getLocalDeviceLabel(),
      isActive: true,
    };
    draft.sessions = [newSession, ...(draft.sessions ?? [])].slice(0, 60);
    draft.activeUserId = targetUser.id;

    draft.auditLogs.unshift({
      id: `AUD-${params.mode}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      userId: targetUser.id,
      userName: targetUser.fullName,
      actionType: 'AUTH',
      entityName: params.mode === 'SWITCH' ? 'ActiveUserSession' : 'UserSession',
      entityId: targetUser.id,
      previousValue: prevUser ? `${prevUser.fullName} (${prevUser.id})` : 'LOCKED',
      newValue: upgradedHash
        ? `${targetUser.fullName} (${targetRole.nameAr}) [PBKDF2_600K_UPGRADED]`
        : `${targetUser.fullName} (${targetRole.nameAr})`,
      reason:
        params.mode === 'SWITCH'
          ? `تبديل موثق للمستخدم النشط عبر التحقق بـ PIN إلى (${targetUser.fullName})`
          : `تسجيل دخول ناجح بالرقم السري وإنشاء جلسة (${newSession.id})`,
      timestamp: nowIso,
    });

    this.activeSession = structuredClone(newSession);
    RecentItemsService.setActiveUserContext(targetUser.id);
    PersonalizedWorkspaceService.setActiveUserContext(targetUser.id);
    await this.commitState(draft);

    return {
      success: true,
      messageAr:
        params.mode === 'SWITCH'
          ? `تم تبديل المستخدم النشط إلى (${targetUser.fullName} — ${targetRole.nameAr}).`
          : `تم التحقق من الهوية بنجاح (${targetUser.fullName} — ${targetRole.nameAr}).`,
      activeUser: this.redactUserRecord(targetUser),
      session: structuredClone(newSession),
      upgradedHash,
      requiresPinChange: Boolean(targetUser.mustChangePin),
      isDefaultCredential: Boolean(targetUser.isDefaultCredential),
    };
  }

  public async verifyPinAndLogin(
    pin: string,
    userIdOrUsername?: string
  ): Promise<{
    success: boolean;
    messageAr: string;
    activeUser?: User;
    session?: UserSession;
    lockedSeconds?: number;
    upgradedHash?: boolean;
    requiresPinChange?: boolean;
    isDefaultCredential?: boolean;
  }> {
    return this.authenticateWithPinUnified({
      targetIdentifier: userIdOrUsername,
      pin,
      mode: 'LOGIN',
    });
  }

  public async switchActiveUser(
    targetUserIdOrUsername: string,
    pin: string
  ): Promise<{
    success: boolean;
    messageAr: string;
    activeUser?: User;
    session?: UserSession;
    lockedSeconds?: number;
    requiresPinChange?: boolean;
    isDefaultCredential?: boolean;
  }> {
    return this.authenticateWithPinUnified({
      targetIdentifier: targetUserIdOrUsername,
      pin,
      mode: 'SWITCH',
    });
  }

  // ============================================================================
  // COMMAND 42 (SECTION 4) — COMPLETE USER MANAGEMENT
  // ============================================================================

  public async createUser(params: {
    fullName: string;
    username: string;
    jobTitle?: string;
    emailOrPhone?: string;
    notes?: string;
    roleId: string;
    initialPin: string;
    mustChangePin?: boolean;
    reason?: string;
  }): Promise<{ success: boolean; messageAr: string; user?: User }> {
    const auth = this.checkPermission(['USERS_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const cleanFullName = params.fullName.trim();
    const cleanUsername = params.username.trim().toLowerCase();
    const cleanPin = params.initialPin.trim();
    if (cleanFullName.length < 2) {
      return { success: false, messageAr: 'يرجى إدخال الاسم الكامل للمستخدم.' };
    }
    if (!/^[a-z0-9._-]{3,32}$/i.test(cleanUsername)) {
      return { success: false, messageAr: 'اسم المستخدم غير صالح (3 إلى 32 حرفاً: حروف إنجليزية، أرقام، نقطة، شرطة).' };
    }
    if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 32) {
      return { success: false, messageAr: 'يجب أن تكون كلمة المرور أو رمز PIN المبدئي من 4 إلى 32 حرفاً أو رقماً.' };
    }

    const draft = structuredClone(this.state);
    if (draft.users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      return { success: false, messageAr: `اسم المستخدم (${cleanUsername}) مستخدم بالفعل في النظام.` };
    }

    const targetRole = draft.roles.find((r) => r.id === params.roleId && !r.isRetired);
    if (!targetRole) {
      return { success: false, messageAr: 'مجموعة الصلاحيات المحددة غير موجودة أو متقاعدة.' };
    }

    // Prevent privilege escalation: creator cannot assign a role holding permissions they do not possess
    const actorRole = auth.role!;
    const unauthorizedPerms = targetRole.permissions.filter(
      (perm) => !roleHasSinglePermission(actorRole.permissions, perm)
    );
    if (unauthorizedPerms.length > 0) {
      return {
        success: false,
        messageAr: `رفض تصعيد الصلاحيات: لا يمكنك إنشاء مستخدم بدور يملك صلاحيات تتجاوز صلاحياتك (${unauthorizedPerms.slice(0, 3).join(', ')}).`,
      };
    }

    const nowIso = new Date().toISOString();
    const salt = generatePinSalt();
    const pinHash = await hashPinWithSaltAsync(cleanPin, salt, PIN_KDF_ITERATIONS);

    const newUser: User = {
      id: `USR-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`,
      fullName: cleanFullName,
      username: cleanUsername,
      jobTitle: params.jobTitle?.trim() || '',
      emailOrPhone: params.emailOrPhone?.trim() || '',
      notes: params.notes?.trim() || '',
      roleId: targetRole.id,
      pinHash,
      pinSalt: salt,
      isActive: true,
      accountStatus: 'ACTIVE',
      mustChangePin: params.mustChangePin ?? true,
      isDefaultCredential: false,
      isSeedAccount: false,
      failedAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      lastPinChangedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    draft.users.push(newUser);
    this.appendAudit(
      draft,
      'CREATE',
      'UserAccount',
      newUser.id,
      'NEW',
      `${newUser.fullName} (${newUser.username}) | Role: ${targetRole.nameAr}`,
      params.reason?.trim() || 'إنشاء حساب مستخدم جديد عبر إدارة المستخدمين'
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr: `تم إنشاء حساب المستخدم (${newUser.fullName}) بنجاح بدور (${targetRole.nameAr}).`,
      user: this.redactUserRecord(newUser),
    };
  }

  public async updateUser(params: {
    targetUserId: string;
    fullName?: string;
    username?: string;
    jobTitle?: string;
    emailOrPhone?: string;
    notes?: string;
    roleId?: string;
    reason?: string;
  }): Promise<{ success: boolean; messageAr: string; user?: User }> {
    const auth = this.checkPermission(['USERS_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const draft = structuredClone(this.state);
    const targetUser = draft.users.find((u) => u.id === params.targetUserId);
    if (!targetUser) {
      return { success: false, messageAr: 'المستخدم المطلوب تعديله غير موجود.' };
    }
    if (targetUser.accountStatus === 'ARCHIVED' || targetUser.archivedAt) {
      return { success: false, messageAr: 'لا يمكن تعديل حساب مستخدم مؤرشف.' };
    }

    const prevSummary = `${targetUser.fullName} (${targetUser.username}) | Role: ${targetUser.roleId}`;
    let roleChanged = false;

    if (params.username !== undefined) {
      const cleanUsername = params.username.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,32}$/i.test(cleanUsername)) {
        return { success: false, messageAr: 'اسم المستخدم غير صالح.' };
      }
      if (draft.users.some((u) => u.id !== targetUser.id && u.username.toLowerCase() === cleanUsername)) {
        return { success: false, messageAr: `اسم المستخدم (${cleanUsername}) مستخدم لحساب آخر.` };
      }
      targetUser.username = cleanUsername;
    }

    if (params.fullName !== undefined) {
      const cleanName = params.fullName.trim();
      if (cleanName.length < 2) {
        return { success: false, messageAr: 'الاسم الكامل يجب أن يكون حرفين على الأقل.' };
      }
      targetUser.fullName = cleanName;
    }
    if (params.jobTitle !== undefined) targetUser.jobTitle = params.jobTitle.trim();
    if (params.emailOrPhone !== undefined) targetUser.emailOrPhone = params.emailOrPhone.trim();
    if (params.notes !== undefined) targetUser.notes = params.notes.trim();

    if (params.roleId !== undefined && params.roleId !== targetUser.roleId) {
      const nextRole = draft.roles.find((r) => r.id === params.roleId && !r.isRetired);
      if (!nextRole) {
        return { success: false, messageAr: 'مجموعة الصلاحيات الجديدة غير موجودة أو متقاعدة.' };
      }
      // Prevent privilege escalation
      const actorRole = auth.role!;
      const unauthorizedPerms = nextRole.permissions.filter(
        (perm) => !roleHasSinglePermission(actorRole.permissions, perm)
      );
      if (unauthorizedPerms.length > 0) {
        return {
          success: false,
          messageAr: 'رفض تصعيد الصلاحيات: لا يمكن إسناد دور يملك صلاحيات تتجاوز صلاحياتك الحالية.',
        };
      }
      // Last Active System Administrator protection
      const currentRole = draft.roles.find((r) => r.id === targetUser.roleId);
      const wasAdmin = this.isRoleSystemAdmin(currentRole);
      const willBeAdmin = this.isRoleSystemAdmin(nextRole);
      if (wasAdmin && !willBeAdmin && this.countActiveSystemAdmins(draft.users, draft.roles) <= 1) {
        return {
          success: false,
          messageAr: 'حماية آخر مدير نظام نشط: لا يمكن سحب صلاحيات الإدارة العليا من آخر مدير نظام نشط في التطبيق.',
        };
      }
      targetUser.roleId = nextRole.id;
      roleChanged = true;
    }

    targetUser.updatedAt = new Date().toISOString();
    const newSummary = `${targetUser.fullName} (${targetUser.username}) | Role: ${targetUser.roleId}`;

    // Invalidate target user's other active sessions upon security-sensitive role change
    if (roleChanged && targetUser.id !== auth.user!.id) {
      this.invalidateUserSessionsInDraft(draft, targetUser.id, 'ROLE_CHANGED_BY_ADMIN');
    }

    this.appendAudit(
      draft,
      'UPDATE',
      'UserAccount',
      targetUser.id,
      prevSummary,
      newSummary,
      params.reason?.trim() || 'تحديث بيانات أو دور حساب المستخدم'
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr: `تم تحديث بيانات المستخدم (${targetUser.fullName}) بنجاح.`,
      user: this.redactUserRecord(targetUser),
    };
  }

  public async setUserAccountStatus(params: {
    targetUserId: string;
    status: UserAccountStatus;
    reason?: string;
  }): Promise<{ success: boolean; messageAr: string }> {
    const auth = this.checkPermission(['USERS_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const draft = structuredClone(this.state);
    const targetUser = draft.users.find((u) => u.id === params.targetUserId);
    if (!targetUser) {
      return { success: false, messageAr: 'المستخدم غير موجود.' };
    }

    if ((params.status === 'SUSPENDED' || params.status === 'ARCHIVED') && targetUser.id === auth.user!.id) {
      return { success: false, messageAr: 'لا يمكن إيقاف أو أرشفة حسابك الشخصي أثناء جلستك النشطة.' };
    }

    const targetRole = draft.roles.find((r) => r.id === targetUser.roleId);
    if (
      (params.status === 'SUSPENDED' || params.status === 'ARCHIVED') &&
      this.isRoleSystemAdmin(targetRole) &&
      this.isUserEffectivelyActive(targetUser) &&
      this.countActiveSystemAdmins(draft.users, draft.roles) <= 1
    ) {
      return {
        success: false,
        messageAr: 'حماية آخر مدير نظام نشط: لا يمكن إيقاف أو أرشفة آخر مدير نظام نشط في التطبيق.',
      };
    }

    const prevStatus = targetUser.accountStatus ?? (targetUser.isActive ? 'ACTIVE' : 'SUSPENDED');
    const nowIso = new Date().toISOString();
    targetUser.accountStatus = params.status;
    targetUser.isActive = params.status === 'ACTIVE';
    targetUser.archivedAt = params.status === 'ARCHIVED' ? nowIso : null;
    targetUser.updatedAt = nowIso;

    if (params.status !== 'ACTIVE') {
      this.invalidateUserSessionsInDraft(draft, targetUser.id, `ACCOUNT_${params.status}`);
    }

    this.appendAudit(
      draft,
      'STATUS_CHANGE',
      'UserAccount',
      targetUser.id,
      `Status: ${prevStatus}`,
      `Status: ${params.status}`,
      params.reason?.trim() || `تغيير حالة حساب المستخدم إلى ${params.status}`
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr:
        params.status === 'ACTIVE'
          ? `تم إعادة تفعيل حساب المستخدم (${targetUser.fullName}) بنجاح.`
          : params.status === 'SUSPENDED'
          ? `تم إيقاف حساب المستخدم (${targetUser.fullName}) وإنهاء جلساته النشطة فوراً.`
          : `تمت أرشفة حساب المستخدم (${targetUser.fullName}) مع الحفاظ على جميع سجلاته التاريخية.`,
    };
  }

  public async adminResetUserPin(params: {
    targetUserId: string;
    temporaryPin: string;
    requireChangeOnNextLogin?: boolean;
    reason?: string;
  }): Promise<{ success: boolean; messageAr: string }> {
    const auth = this.checkPermission(['USERS_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const cleanPin = params.temporaryPin.trim();
    if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 32) {
      return { success: false, messageAr: 'يجب أن تكون كلمة المرور أو رمز PIN المؤقت من 4 إلى 32 حرفاً أو رقماً.' };
    }

    const draft = structuredClone(this.state);
    const targetUser = draft.users.find((u) => u.id === params.targetUserId);
    if (!targetUser) {
      return { success: false, messageAr: 'المستخدم غير موجود.' };
    }

    const nowIso = new Date().toISOString();
    const newSalt = generatePinSalt();
    targetUser.pinSalt = newSalt;
    targetUser.pinHash = await hashPinWithSaltAsync(cleanPin, newSalt, PIN_KDF_ITERATIONS);
    targetUser.mustChangePin = params.requireChangeOnNextLogin ?? true;
    targetUser.isDefaultCredential = false;
    targetUser.failedAttempts = 0;
    targetUser.lockedUntil = null;
    targetUser.lastPinChangedAt = nowIso;
    targetUser.updatedAt = nowIso;

    if (targetUser.id !== auth.user!.id) {
      this.invalidateUserSessionsInDraft(draft, targetUser.id, 'ADMIN_PIN_RESET');
    }

    this.appendAudit(
      draft,
      'AUTH',
      'UserAccount',
      targetUser.id,
      'PIN_RESET_REQUESTED',
      `PIN_RESET_PBKDF2_600K (mustChangePin=${targetUser.mustChangePin})`,
      params.reason?.trim() || `إعادة ضبط رمز PIN للمستخدم (${targetUser.fullName}) بواسطة المدير`
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr: `تمت إعادة ضبط رمز PIN للمستخدم (${targetUser.fullName}) ببصمة PBKDF2-600K مع فرض التغيير عند الدخول القادم.`,
    };
  }

  public async unlockLockedUserAccount(
    targetUserId: string,
    reason?: string
  ): Promise<{ success: boolean; messageAr: string }> {
    const auth = this.checkPermission(['USERS_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const draft = structuredClone(this.state);
    const targetUser = draft.users.find((u) => u.id === targetUserId);
    if (!targetUser) {
      return { success: false, messageAr: 'المستخدم غير موجود.' };
    }

    const prevLock = `Attempts: ${targetUser.failedAttempts} | LockedUntil: ${targetUser.lockedUntil ?? 'NONE'}`;
    targetUser.failedAttempts = 0;
    targetUser.lockedUntil = null;
    targetUser.updatedAt = new Date().toISOString();

    this.appendAudit(
      draft,
      'AUTH',
      'UserAccount',
      targetUser.id,
      prevLock,
      'UNLOCKED (Attempts: 0)',
      reason?.trim() || `فك القفل الأمني عن حساب المستخدم (${targetUser.fullName})`
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr: `تم فك القفل الأمني وتصفير محاولات الفشل لحساب (${targetUser.fullName}).`,
    };
  }

  public async deleteOrArchiveUser(
    targetUserId: string,
    reason?: string
  ): Promise<{ success: boolean; actionTaken?: 'DELETED' | 'ARCHIVED'; messageAr: string }> {
    const auth = this.checkPermission(['USERS_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const draft = structuredClone(this.state);
    const targetUser = draft.users.find((u) => u.id === targetUserId);
    if (!targetUser) {
      return { success: false, messageAr: 'المستخدم غير موجود.' };
    }
    if (targetUser.id === auth.user!.id) {
      return { success: false, messageAr: 'لا يمكن حذف أو أرشفة حساب المستخدم النشط حالياً.' };
    }

    const targetRole = draft.roles.find((r) => r.id === targetUser.roleId);
    if (
      this.isRoleSystemAdmin(targetRole) &&
      this.isUserEffectivelyActive(targetUser) &&
      this.countActiveSystemAdmins(draft.users, draft.roles) <= 1
    ) {
      return {
        success: false,
        messageAr: 'حماية آخر مدير نظام نشط: لا يمكن حذف أو أرشفة آخر مدير نظام نشط.',
      };
    }

    const hasReferences = this.userHasHistoricalReferences(draft, targetUser.id);
    if (hasReferences) {
      const nowIso = new Date().toISOString();
      targetUser.accountStatus = 'ARCHIVED';
      targetUser.isActive = false;
      targetUser.archivedAt = nowIso;
      targetUser.updatedAt = nowIso;
      this.invalidateUserSessionsInDraft(draft, targetUser.id, 'USER_ARCHIVED');
      this.appendAudit(
        draft,
        'ARCHIVE',
        'UserAccount',
        targetUser.id,
        'ACTIVE',
        'ARCHIVED (PRESERVED_FOR_AUDIT_HISTORY)',
        reason?.trim() || `أرشفة المستخدم (${targetUser.fullName}) بدلاً من الحذف للحفاظ على سجل التدقيق والعمليات المرتبطة`
      );
      await this.commitState(draft);
      return {
        success: true,
        actionTaken: 'ARCHIVED',
        messageAr: `نظراً لارتباط المستخدم (${targetUser.fullName}) بسجلات تاريخية أو تدقيقية، تم أرشفته وتعطيل دخوله بدلاً من حذفه نهائياً.`,
      };
    }

    this.invalidateUserSessionsInDraft(draft, targetUser.id, 'USER_DELETED');
    draft.users = draft.users.filter((u) => u.id !== targetUser.id);
    this.appendAudit(
      draft,
      'UPDATE',
      'UserAccount',
      targetUser.id,
      `${targetUser.fullName} (${targetUser.username})`,
      'DELETED_UNREFERENCED_USER',
      reason?.trim() || `حذف حساب مستخدم غير مرتبط بأي معاملات تاريخية (${targetUser.fullName})`
    );
    await this.commitState(draft);
    return {
      success: true,
      actionTaken: 'DELETED',
      messageAr: `تم حذف حساب المستخدم (${targetUser.fullName}) نهائياً بنجاح لعدم وجود سجلات تاريخية مرتبطة به.`,
    };
  }

  public async updateUserRoleOrStatus(params: {
    targetUserId: string;
    newRoleId?: string;
    isActive?: boolean;
    reason: string;
  }): Promise<{ success: boolean; messageAr: string }> {
    const auth = this.checkPermission(['USERS_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    if (params.newRoleId) {
      const roleRes = await this.updateUser({
        targetUserId: params.targetUserId,
        roleId: params.newRoleId,
        reason: params.reason,
      });
      if (!roleRes.success) return roleRes;
    }

    if (typeof params.isActive === 'boolean') {
      const statusRes = await this.setUserAccountStatus({
        targetUserId: params.targetUserId,
        status: params.isActive ? 'ACTIVE' : 'SUSPENDED',
        reason: params.reason,
      });
      if (!statusRes.success) return statusRes;
    }

    const updated = this.state.users.find((u) => u.id === params.targetUserId);
    return {
      success: true,
      messageAr: `تم تحديث صلاحيات وحالة المستخدم (${updated?.fullName ?? params.targetUserId}) بنجاح.`,
    };
  }

  // ============================================================================
  // COMMAND 42 (SECTION 5) — COMPLETE ROLE & PERMISSION GROUP MANAGEMENT
  // ============================================================================

  public getPermissionCatalog() {
    return structuredClone(CENTRALIZED_PERMISSION_CATALOG);
  }

  public async createRole(params: {
    nameAr: string;
    nameEn?: string;
    code?: string;
    descriptionAr?: string;
    permissions: string[];
    reason?: string;
  }): Promise<{ success: boolean; messageAr: string; role?: Role }> {
    const auth = this.checkPermission(['ROLES_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const cleanNameAr = params.nameAr.trim();
    if (cleanNameAr.length < 2) {
      return { success: false, messageAr: 'يرجى إدخال اسم مجموعة الصلاحيات بالعربية.' };
    }
    const cleanPerms = Array.from(new Set(params.permissions.filter((p) => typeof p === 'string' && p.trim().length > 0)));
    if (cleanPerms.length === 0) {
      return { success: false, messageAr: 'يجب اختيار صلاحية واحدة على الأقل لمجموعة الصلاحيات.' };
    }

    // Prevent privilege escalation
    const actorRole = auth.role!;
    const unauthorizedPerms = cleanPerms.filter(
      (perm) => !roleHasSinglePermission(actorRole.permissions, perm)
    );
    if (unauthorizedPerms.length > 0) {
      return {
        success: false,
        messageAr: `رفض تصعيد الصلاحيات: لا يمكنك منح صلاحيات لا تملكها (${unauthorizedPerms.slice(0, 3).join(', ')}).`,
      };
    }

    const draft = structuredClone(this.state);
    const normalizedCode = (params.code?.trim() || `CUSTOM_${Date.now().toString(36)}`).toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
    if (draft.roles.some((r) => r.nameAr.trim() === cleanNameAr || (r.code && r.code.toUpperCase() === normalizedCode))) {
      return { success: false, messageAr: 'يوجد بالفعل مجموعة صلاحيات بنفس الاسم أو الرمز.' };
    }

    const nowIso = new Date().toISOString();
    const newRole: Role = {
      id: `ROLE-CUSTOM-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 90 + 10)}`,
      code: normalizedCode,
      nameAr: cleanNameAr,
      nameEn: params.nameEn?.trim() || cleanNameAr,
      descriptionAr: params.descriptionAr?.trim() || '',
      permissions: cleanPerms,
      isBuiltIn: false,
      isRetired: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    draft.roles.push(newRole);
    this.appendAudit(
      draft,
      'CREATE',
      'PermissionGroup',
      newRole.id,
      'NEW',
      `${newRole.nameAr} (${newRole.permissions.length} صلاحية)`,
      params.reason?.trim() || 'إنشاء مجموعة صلاحيات مخصصة جديدة'
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr: `تم إنشاء مجموعة الصلاحيات (${newRole.nameAr}) بنجاح.`,
      role: structuredClone(newRole),
    };
  }

  public async duplicateRole(params: {
    sourceRoleId: string;
    newNameAr: string;
    newNameEn?: string;
    descriptionAr?: string;
  }): Promise<{ success: boolean; messageAr: string; role?: Role }> {
    const auth = this.checkPermission(['ROLES_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }
    const sourceRole = this.state.roles.find((r) => r.id === params.sourceRoleId);
    if (!sourceRole) {
      return { success: false, messageAr: 'مجموعة الصلاحيات المصدر غير موجودة.' };
    }
    return this.createRole({
      nameAr: params.newNameAr,
      nameEn: params.newNameEn || `${sourceRole.nameEn} (Copy)`,
      descriptionAr: params.descriptionAr ?? sourceRole.descriptionAr,
      permissions: [...sourceRole.permissions],
      reason: `نسخ مجموعة الصلاحيات من (${sourceRole.nameAr})`,
    });
  }

  public async updateRole(params: {
    roleId: string;
    nameAr?: string;
    nameEn?: string;
    descriptionAr?: string;
    permissions?: string[];
    reason?: string;
  }): Promise<{ success: boolean; messageAr: string; role?: Role }> {
    const auth = this.checkPermission(['ROLES_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const draft = structuredClone(this.state);
    const targetRole = draft.roles.find((r) => r.id === params.roleId);
    if (!targetRole) {
      return { success: false, messageAr: 'مجموعة الصلاحيات غير موجودة.' };
    }

    const prevPermissions = [...targetRole.permissions];
    const prevSummary = `${targetRole.nameAr} (${prevPermissions.length} صلاحية)`;

    if (params.nameAr !== undefined) {
      const cleanName = params.nameAr.trim();
      if (cleanName.length < 2) return { success: false, messageAr: 'اسم المجموعة قصير جداً.' };
      targetRole.nameAr = cleanName;
    }
    if (params.nameEn !== undefined) targetRole.nameEn = params.nameEn.trim() || targetRole.nameAr;
    if (params.descriptionAr !== undefined) targetRole.descriptionAr = params.descriptionAr.trim();

    let permissionsNarrowed = false;
    if (params.permissions !== undefined) {
      const nextPerms = Array.from(new Set(params.permissions.filter((p) => typeof p === 'string' && p.trim().length > 0)));
      if (nextPerms.length === 0) {
        return { success: false, messageAr: 'يجب الاحتفاظ بصلاحية واحدة على الأقل داخل المجموعة.' };
      }
      // Prevent privilege escalation: cannot add permissions actor does not hold
      const actorRole = auth.role!;
      const newlyAdded = nextPerms.filter((p) => !prevPermissions.includes(p));
      const unauthorizedAdded = newlyAdded.filter((p) => !roleHasSinglePermission(actorRole.permissions, p));
      if (unauthorizedAdded.length > 0) {
        return {
          success: false,
          messageAr: `رفض تصعيد الصلاحيات: لا يمكنك إضافة صلاحيات لا تملكها (${unauthorizedAdded.slice(0, 3).join(', ')}).`,
        };
      }

      // Last Active Admin protection: cannot strip admin management capabilities if doing so leaves zero active admins
      const simulatedRoles = draft.roles.map((r) =>
        r.id === targetRole.id ? { ...r, permissions: nextPerms } : r
      );
      if (this.countActiveSystemAdmins(draft.users, simulatedRoles) < 1) {
        return {
          success: false,
          messageAr: 'حماية آخر مدير نظام نشط: تعديل صلاحيات هذا الدور سيؤدي إلى عدم وجود أي مدير نظام نشط.',
        };
      }

      permissionsNarrowed = prevPermissions.some((p) => !nextPerms.includes(p));
      targetRole.permissions = nextPerms;
    }

    targetRole.updatedAt = new Date().toISOString();

    // Invalidate sessions of other users assigned to this role when permissions are narrowed
    if (permissionsNarrowed) {
      const affectedUsers = draft.users.filter((u) => u.roleId === targetRole.id && u.id !== auth.user!.id);
      for (const u of affectedUsers) {
        this.invalidateUserSessionsInDraft(draft, u.id, 'ROLE_PERMISSIONS_RESTRICTED');
      }
    }

    this.appendAudit(
      draft,
      'UPDATE',
      'PermissionGroup',
      targetRole.id,
      prevSummary,
      `${targetRole.nameAr} (${targetRole.permissions.length} صلاحية)`,
      params.reason?.trim() || 'تحديث مجموعة الصلاحيات ومصفوفة الأذونات'
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr: `تم تحديث مجموعة الصلاحيات (${targetRole.nameAr}) بنجاح وتطبيقها فوراً.`,
      role: structuredClone(targetRole),
    };
  }

  public async retireOrDeleteRole(params: {
    roleId: string;
    reassignUsersToRoleId?: string;
    reason?: string;
  }): Promise<{ success: boolean; actionTaken?: 'DELETED' | 'RETIRED'; messageAr: string }> {
    const auth = this.checkPermission(['ROLES_MANAGE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const draft = structuredClone(this.state);
    const targetRole = draft.roles.find((r) => r.id === params.roleId);
    if (!targetRole) {
      return { success: false, messageAr: 'مجموعة الصلاحيات غير موجودة.' };
    }
    if (targetRole.isBuiltIn || targetRole.id === 'ROLE-ADMIN') {
      return { success: false, messageAr: 'لا يمكن حذف أو تقاعد الأدوار الأساسية المدمجة في النظام.' };
    }

    const assignedUsers = draft.users.filter((u) => u.roleId === targetRole.id && this.isUserEffectivelyActive(u));
    if (assignedUsers.length > 0) {
      if (!params.reassignUsersToRoleId) {
        return {
          success: false,
          messageAr: `لا يمكن حذف مجموعة الصلاحيات (${targetRole.nameAr}) لوجود ${assignedUsers.length} مستخدم نشط مرتبط بها. يرجى إعادة تعيينهم لدور آخر أولاً.`,
        };
      }
      const replacementRole = draft.roles.find(
        (r) => r.id === params.reassignUsersToRoleId && r.id !== targetRole.id && !r.isRetired
      );
      if (!replacementRole) {
        return { success: false, messageAr: 'الدور البديل المحدد غير صالح أو متقاعد.' };
      }
      for (const u of assignedUsers) {
        u.roleId = replacementRole.id;
        u.updatedAt = new Date().toISOString();
        if (u.id !== auth.user!.id) {
          this.invalidateUserSessionsInDraft(draft, u.id, 'ROLE_REASSIGNED_ON_RETIREMENT');
        }
      }
    }

    const anyHistoricalUsers = draft.users.some((u) => u.roleId === targetRole.id);
    if (anyHistoricalUsers) {
      targetRole.isRetired = true;
      targetRole.updatedAt = new Date().toISOString();
      this.appendAudit(
        draft,
        'ARCHIVE',
        'PermissionGroup',
        targetRole.id,
        'ACTIVE',
        'RETIRED',
        params.reason?.trim() || `تقاعد مجموعة الصلاحيات (${targetRole.nameAr})`
      );
      await this.commitState(draft);
      return {
        success: true,
        actionTaken: 'RETIRED',
        messageAr: `تم تقاعد مجموعة الصلاحيات (${targetRole.nameAr}) مع حفظ ارتباطاتها التاريخية.`,
      };
    }

    draft.roles = draft.roles.filter((r) => r.id !== targetRole.id);
    this.appendAudit(
      draft,
      'UPDATE',
      'PermissionGroup',
      targetRole.id,
      targetRole.nameAr,
      'DELETED_UNUSED_ROLE',
      params.reason?.trim() || `حذف مجموعة الصلاحيات غير المستخدمة (${targetRole.nameAr})`
    );
    await this.commitState(draft);
    return {
      success: true,
      actionTaken: 'DELETED',
      messageAr: `تم حذف مجموعة الصلاحيات (${targetRole.nameAr}) نهائياً بنجاح.`,
    };
  }

  private refreshScheduledNotificationsInDraft(draft: IrmDatabaseSnapshot): number {
    const todayIso = getCurrentLocalIsoDate();
    const config = draft.scheduledNotificationConfig ?? {
      enabled: true,
      reminderLeadDays: 7,
      referenceDateIso: todayIso,
      lastEvaluatedAt: new Date().toISOString(),
    };
    if (!config.enabled) {
      draft.scheduledNotificationConfig = config;
      return 0;
    }
    const evalResult = evaluateScheduledCheckInNotifications({
      reservations: draft.reservations,
      hotels: draft.hotels,
      existingNotifications: draft.notifications.filter((n) => n.id !== 'NOTIF-02'),
      referenceTodayIso: config.referenceDateIso || todayIso,
      reminderLeadDays: config.reminderLeadDays,
    });
    draft.notifications = evalResult.mergedNotifications;
    draft.scheduledNotificationConfig = {
      ...config,
      lastEvaluatedAt: new Date().toISOString(),
    };
    return evalResult.scheduledCheckInNotifications.length;
  }

  private async commitState(nextState: IrmDatabaseSnapshot): Promise<void> {
    // Only normalize empty collection arrays; NEVER re-run seed insertion or overwrite roles/users
    if (!nextState.expenses) nextState.expenses = [];
    if (!nextState.sessions) nextState.sessions = [];
    if (Array.isArray(nextState.financialAccounts)) {
      for (const acc of nextState.financialAccounts) {
        if (acc.allowOverdraft === undefined) {
          acc.allowOverdraft = false;
        }
      }
    }
    this.refreshScheduledNotificationsInDraft(nextState);
    await sqliteEngine.executeTransaction(async () => {
      await sqliteEngine.savePrimarySnapshot(DB_STORAGE_KEY, nextState);
    });
    this.state = nextState;
    autoBackupScheduler.notifyDataMutation();
    this.notify();
  }

  private appendAudit(
    draft: IrmDatabaseSnapshot,
    actionType: AuditLog['actionType'],
    entityName: string,
    entityId: string,
    previousValue: string,
    newValue: string,
    reason: string
  ): void {
    const currentUser = this.getActiveUser(draft);
    draft.auditLogs.unshift({
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      userId: currentUser?.id ?? 'UNAUTHENTICATED',
      userName: currentUser?.fullName ?? 'غير مصادق عليه',
      actionType,
      entityName,
      entityId,
      previousValue,
      newValue,
      reason,
      timestamp: new Date().toISOString(),
    });
  }

  // ============================================================================
  // COMMAND 42 (AUTH-05) — HARDENED RECOVERY KEYS, GOOGLE BINDING & PIN ROTATION
  // ============================================================================

  /**
   * Generates a unique one-time Recovery Key for the authenticated active user.
   * - Requires a valid authenticated session.
   * - Requires current PIN verification whenever replacing an existing recovery key (or when provided).
   * - Stores only the 600,000-iteration PBKDF2-HMAC-SHA256 hash & 16-byte random salt.
   */
  public async generateOneTimeRecoveryKey(currentPin?: string): Promise<{
    success: boolean;
    recoveryKey?: string;
    messageAr: string;
  }> {
    if (!this.hasValidAuthenticatedSession(this.state)) {
      return { success: false, messageAr: 'رفض المصادقة: يجب تسجيل الدخول أولاً لتوليد مفتاح استرداد.' };
    }
    const draft = structuredClone(this.state);
    const activeUser = draft.users.find((u) => u.id === this.activeSession!.userId);
    if (!activeUser || !this.isUserEffectivelyActive(activeUser)) {
      return { success: false, messageAr: 'لا يوجد مستخدم نشط مصادق عليه.' };
    }

    const alreadyHasKey = Boolean(activeUser.recoveryKeyHash && activeUser.recoveryKeySalt);
    if (alreadyHasKey || currentPin !== undefined) {
      const trimmedCurrent = currentPin?.trim() || '';
      if (!trimmedCurrent) {
        return {
          success: false,
          messageAr: 'يتطلب استبدال مفتاح الاسترداد الحالي إعادة التحقق بإدخال الرقم السري (PIN) الحالي.',
        };
      }
      const check = await verifyPinHashAsync(trimmedCurrent, activeUser.pinHash, activeUser.pinSalt);
      if (!check.valid) {
        return { success: false, messageAr: 'الرقم السري (PIN) الحالي غير صحيح — لم يتم تعديل مفتاح الاسترداد.' };
      }
    }

    const plainKey = generateUniqueRecoveryKey();
    const keySalt = generatePinSalt();
    activeUser.recoveryKeySalt = keySalt;
    activeUser.recoveryKeyHash = await hashRecoveryKeyAsync(plainKey, keySalt);
    activeUser.updatedAt = new Date().toISOString();

    this.appendAudit(
      draft,
      'AUTH',
      'UserRecoveryKey',
      activeUser.id,
      alreadyHasKey ? 'ROTATED_EXISTING_RECOVERY_KEY' : 'NO_RECOVERY_KEY',
      'PBKDF2_600K_ONE_TIME_RECOVERY_KEY_GENERATED',
      `توليد مفتاح استرداد طوارئ لمرة واحدة للمستخدم (${activeUser.fullName})`
    );
    await this.commitState(draft);

    return {
      success: true,
      recoveryKey: plainKey,
      messageAr:
        'تم توليد مفتاح الاسترداد لمرة واحدة وتخزين بصمته المشفرة (PBKDF2-600K). يرجى نسخه والاحتفاظ به في مكان آمن لأنه لن يُعرض مرة أخرى وسيُلغى فور استخدامه.',
    };
  }

  public hasConfiguredRecoveryKey(userId?: string): boolean {
    const resolvedId = userId || this.activeSession?.userId;
    if (!resolvedId) return false;
    const target = this.state.users.find((u) => u.id === resolvedId);
    return Boolean(target?.recoveryKeyHash && target?.recoveryKeySalt);
  }

  /**
   * Resets a user's PIN using their One-Time Recovery Key and IMMEDIATELY invalidates
   * the recovery key (`recoveryKeyHash = undefined`, `recoveryKeySalt = undefined`)
   * so it can NEVER be replayed a second time.
   */
  public async resetPinWithRecovery(
    recoveryCode: string,
    newPin: string,
    confirmPin?: string,
    targetUserIdOrUsername?: string
  ): Promise<{ success: boolean; messageAr: string }> {
    if (!recoveryCode || !recoveryCode.trim()) {
      return { success: false, messageAr: 'يرجى إدخال رمز الاستعادة الأمني.' };
    }
    const draft = structuredClone(this.state);
    const resolvedId = targetUserIdOrUsername?.trim() || this.activeSession?.userId;
    const draftUser = resolvedId
      ? draft.users.find((u) => u.id === resolvedId || u.username.toLowerCase() === resolvedId.toLowerCase())
      : undefined;

    if (!draftUser || !this.isUserEffectivelyActive(draftUser)) {
      return { success: false, messageAr: 'يرجى تحديد حساب مستخدم نشط لإجراء الاسترداد.' };
    }
    if (!draftUser.recoveryKeyHash || !draftUser.recoveryKeySalt) {
      return {
        success: false,
        messageAr: 'لا يوجد مفتاح استرداد صالح ومفعّل لهذا الحساب. يرجى التواصل مع مدير النظام أو استخدام حساب Google المرتبط.',
      };
    }

    const validRecovery = await verifyRecoveryPhraseAsync(
      recoveryCode,
      draftUser.recoveryKeyHash,
      draftUser.recoveryKeySalt
    );
    if (!validRecovery) {
      draft.auditLogs.unshift({
        id: `AUD-REC-FAIL-${Date.now()}`,
        userId: draftUser.id,
        userName: draftUser.fullName,
        actionType: 'AUTH',
        entityName: 'UserRecoveryKey',
        entityId: draftUser.id,
        previousValue: 'RECOVERY_ATTEMPT',
        newValue: 'INVALID_RECOVERY_KEY',
        reason: `محاولة فاشلة لاستعادة رمز PIN لحساب (${draftUser.fullName}) بمفتاح استرداد غير صحيح`,
        timestamp: new Date().toISOString(),
      });
      await this.commitState(draft);
      return { success: false, messageAr: 'رمز الاستعادة الأمني غير صحيح أو تم استخدامه مسبقاً.' };
    }

    const cleanPin = newPin.trim();
    if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 32) {
      return { success: false, messageAr: 'يجب أن تتكون كلمة المرور الجديدة من 4 إلى 32 حرفاً أو رقماً.' };
    }
    if (confirmPin !== undefined && confirmPin.trim() !== cleanPin) {
      return { success: false, messageAr: 'الرقم السري الجديد وتأكيده غير متطابقين.' };
    }

    const nowIso = new Date().toISOString();
    const newSalt = generatePinSalt();
    draftUser.pinSalt = newSalt;
    draftUser.pinHash = await hashPinWithSaltAsync(cleanPin, newSalt, PIN_KDF_ITERATIONS);
    // AUTH-05: Immediately invalidate the one-time recovery key upon successful use!
    draftUser.recoveryKeyHash = undefined;
    draftUser.recoveryKeySalt = undefined;
    draftUser.failedAttempts = 0;
    draftUser.lockedUntil = null;
    draftUser.mustChangePin = false;
    draftUser.isDefaultCredential = false;
    draftUser.lastPinChangedAt = nowIso;
    draftUser.updatedAt = nowIso;

    this.invalidateUserSessionsInDraft(draft, draftUser.id, 'PIN_RESET_VIA_RECOVERY_KEY');

    draft.auditLogs.unshift({
      id: `AUD-REC-OK-${Date.now()}`,
      userId: draftUser.id,
      userName: draftUser.fullName,
      actionType: 'AUTH',
      entityName: 'User',
      entityId: draftUser.id,
      previousValue: 'RECOVERY_KEY_ACTIVE',
      newValue: 'PIN_ROTATED_PBKDF2_600K & RECOVERY_KEY_CONSUMED',
      reason: 'إعادة تعيين الرقم السري عبر مفتاح الاسترداد لمرة واحدة وإبطاله فوراً بعد الاستخدام',
      timestamp: nowIso,
    });
    await this.commitState(draft);
    return {
      success: true,
      messageAr: 'تم تحديث الرقم السري بنجاح ببصمة PBKDF2-600K وتم إبطال مفتاح الاسترداد المستخدم فوراً. يمكنك الآن تسجيل الدخول بالرقم الجديد.',
    };
  }



  /**
   * Binds a verified Google email address to the authenticated user for future recovery verification.
   * Requires current PIN reauthentication.
   */
  public async bindGoogleRecoveryEmail(
    googleEmail: string,
    currentPin: string
  ): Promise<{ success: boolean; messageAr: string }> {
    if (!this.hasValidAuthenticatedSession(this.state)) {
      return { success: false, messageAr: 'رفض المصادقة: يجب تسجيل الدخول أولاً.' };
    }
    const cleanEmail = googleEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, messageAr: 'صيغة البريد الإلكتروني غير صالحة.' };
    }
    const draft = structuredClone(this.state);
    const activeUser = draft.users.find((u) => u.id === this.activeSession!.userId);
    if (!activeUser) {
      return { success: false, messageAr: 'الحساب غير موجود.' };
    }
    const pinCheck = await verifyPinHashAsync(currentPin.trim(), activeUser.pinHash, activeUser.pinSalt);
    if (!pinCheck.valid) {
      return { success: false, messageAr: 'الرقم السري (PIN) الحالي غير صحيح — لم يتم ربط البريد.' };
    }
    const prevEmail = activeUser.boundGoogleEmail ?? 'NONE';
    activeUser.boundGoogleEmail = cleanEmail;
    activeUser.updatedAt = new Date().toISOString();

    this.appendAudit(
      draft,
      'AUTH',
      'UserGoogleBinding',
      activeUser.id,
      prevEmail,
      cleanEmail,
      `ربط بريد Google موثق للاسترداد الأمني لحساب (${activeUser.fullName})`
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr: `تم ربط البريد الموثق (${cleanEmail}) بحسابك بنجاح.`,
    };
  }

  /**
   * AUTH-05: Google Auth PIN recovery is strictly bound to `targetUser.boundGoogleEmail`.
   * Rejects any arbitrary Google account that does not match the verified bound email,
   * and NEVER elevates `roleId`.
   */
  public async resetPinWithGoogleAuth(
    newPin: string,
    confirmPin?: string,
    targetUserIdOrUsername?: string
  ): Promise<{ success: boolean; messageAr: string }> {
    const cleanPin = newPin.trim();
    if (!cleanPin || cleanPin.length < 4 || cleanPin.length > 32) {
      return { success: false, messageAr: 'يجب أن تتكون كلمة المرور الجديدة من 4 إلى 32 حرفاً أو رقماً.' };
    }
    if (confirmPin !== undefined && confirmPin.trim() !== cleanPin) {
      return { success: false, messageAr: 'الرقم السري الجديد وتأكيده غير متطابقين.' };
    }

    const draft = structuredClone(this.state);
    const resolvedId = targetUserIdOrUsername?.trim() || this.activeSession?.userId;
    const draftUser = resolvedId
      ? draft.users.find((u) => u.id === resolvedId || u.username.toLowerCase() === resolvedId.toLowerCase())
      : undefined;

    if (!draftUser || !this.isUserEffectivelyActive(draftUser)) {
      return { success: false, messageAr: 'يرجى تحديد حساب مستخدم نشط لإجراء الاسترداد.' };
    }
    if (!draftUser.boundGoogleEmail) {
      return {
        success: false,
        messageAr:
          'هذا الحساب غير مرتبط ببريد Google موثق مسبقاً. يرجى استخدام مفتاح الاسترداد لمرة واحدة أو طلب إعادة الضبط من مدير النظام.',
      };
    }

    try {
      const { profile, accessToken } = await googleDriveAuthService.requestAccessToken();
      if (!googleDriveAuthService.isValidOAuthToken(accessToken) || !profile?.email) {
        return { success: false, messageAr: 'فشل التحقق من رمز مصادقة Google OAuth.' };
      }
      if (profile.email.trim().toLowerCase() !== draftUser.boundGoogleEmail.trim().toLowerCase()) {
        draft.auditLogs.unshift({
          id: `AUD-GREC-MISMATCH-${Date.now()}`,
          userId: draftUser.id,
          userName: draftUser.fullName,
          actionType: 'AUTH',
          entityName: 'UserGoogleRecovery',
          entityId: draftUser.id,
          previousValue: `BOUND=${draftUser.boundGoogleEmail}`,
          newValue: `REJECTED_EMAIL=${profile.email}`,
          reason: `رفض محاولة استعادة PIN بحساب Google غير مطابق للبريد المرتبط بحساب (${draftUser.fullName})`,
          timestamp: new Date().toISOString(),
        });
        await this.commitState(draft);
        return {
          success: false,
          messageAr: 'رفض الاسترداد الأمني: حساب Google المستخدم لا يطابق البريد الموثق المرتبط بهذا الحساب.',
        };
      }

      const nowIso = new Date().toISOString();
      const newSalt = generatePinSalt();
      draftUser.pinSalt = newSalt;
      draftUser.pinHash = await hashPinWithSaltAsync(cleanPin, newSalt, PIN_KDF_ITERATIONS);
      draftUser.failedAttempts = 0;
      draftUser.lockedUntil = null;
      draftUser.mustChangePin = false;
      draftUser.isDefaultCredential = false;
      draftUser.lastPinChangedAt = nowIso;
      draftUser.updatedAt = nowIso;

      this.invalidateUserSessionsInDraft(draft, draftUser.id, 'PIN_RESET_VIA_BOUND_GOOGLE');

      draft.auditLogs.unshift({
        id: `AUD-GREC-OK-${Date.now()}`,
        userId: draftUser.id,
        userName: draftUser.fullName,
        actionType: 'AUTH',
        entityName: 'User',
        entityId: draftUser.id,
        previousValue: 'PIN_HASH_OLD',
        newValue: 'PIN_HASH_ROTATED_PBKDF2_600K',
        reason: `إعادة تعيين الرقم السري بعد التحقق من حساب Google المرتبط (${profile.email}) دون تغيير الدور`,
        timestamp: nowIso,
      });
      await this.commitState(draft);
      return {
        success: true,
        messageAr: `تمت المصادقة بحساب Google المرتبط (${profile.email}) وإعادة تعيين الرقم السري بنجاح. يمكنك الآن تسجيل الدخول بالرقم الجديد.`,
      };
    } catch (err: any) {
      return {
        success: false,
        messageAr: err.message || 'فشلت المصادقة بـ Google OAuth لإعادة تعيين PIN.',
      };
    }
  }

  public async updatePinFromSettings(
    currentPin: string,
    newPin: string,
    confirmPin?: string
  ): Promise<{ success: boolean; messageAr: string }> {
    if (!this.hasValidAuthenticatedSession(this.state)) {
      return { success: false, messageAr: 'رفض المصادقة: يجب تسجيل الدخول أولاً لتغيير الرقم السري.' };
    }
    const draft = structuredClone(this.state);
    const draftUser = draft.users.find((u) => u.id === this.activeSession!.userId);
    if (!draftUser) {
      return { success: false, messageAr: 'لم يتم العثور على الحساب النشط.' };
    }
    const currentCheck = await verifyPinHashAsync(currentPin.trim(), draftUser.pinHash, draftUser.pinSalt);
    if (!currentCheck.valid) {
      return { success: false, messageAr: 'الرقم السري الحالي غير صحيح.' };
    }
    const cleanNew = newPin.trim();
    if (!cleanNew || cleanNew.length < 4 || cleanNew.length > 32) {
      return { success: false, messageAr: 'يجب أن تتكون كلمة المرور الجديدة من 4 إلى 32 حرفاً أو رقماً.' };
    }
    if (confirmPin !== undefined && confirmPin.trim() !== cleanNew) {
      return { success: false, messageAr: 'الرقم السري الجديد وتأكيده غير متطابقين.' };
    }
    if (cleanNew === currentPin.trim()) {
      return { success: false, messageAr: 'يجب اختيار رقم سري جديد مختلف عن الرقم السري الحالي.' };
    }
    if ((draftUser.mustChangePin || draftUser.isDefaultCredential) && (cleanNew === '1234' || cleanNew === '0000')) {
      return { success: false, messageAr: 'لا يسمح باختيار رمز افتراضي (1234 / 0000) كرقم سري جديد.' };
    }

    const nowIso = new Date().toISOString();
    const newSalt = generatePinSalt();
    draftUser.pinSalt = newSalt;
    draftUser.pinHash = await hashPinWithSaltAsync(cleanNew, newSalt, PIN_KDF_ITERATIONS);
    draftUser.mustChangePin = false;
    draftUser.isDefaultCredential = false;
    draftUser.lastPinChangedAt = nowIso;
    draftUser.updatedAt = nowIso;

    this.appendAudit(
      draft,
      'AUTH',
      'User',
      draftUser.id,
      'PIN_HASH_OLD',
      'PIN_HASH_UPDATED_PBKDF2_600K',
      'تغيير الرقم السري من إعدادات أمان الحساب'
    );
    await this.commitState(draft);
    return {
      success: true,
      messageAr: 'تم حفظ الرقم السري الجديد ببصمة PBKDF2-HMAC-SHA256 (600,000 دورة) بنجاح.',
    };
  }

  public async completeMandatoryPinChange(
    currentPin: string,
    newPin: string,
    confirmPin: string
  ): Promise<{ success: boolean; messageAr: string }> {
    return this.updatePinFromSettings(currentPin, newPin, confirmPin);
  }

  // ============================================================================
  // HOTELS & SUPPLIERS (Section 6)
  // ============================================================================
  public async saveHotel(hotelInput: Omit<Hotel, 'id' | 'createdAt'> & { id?: string }): Promise<Hotel> {
    const auth = this.checkPermission(['MANAGE_CONTRACTS', 'MANAGE_RESERVATIONS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }
    const draft = structuredClone(this.state);
    const existingIdx = hotelInput.id ? draft.hotels.findIndex((h) => h.id === hotelInput.id) : -1;

    if (existingIdx >= 0) {
      const prev = draft.hotels[existingIdx];
      const updated: Hotel = { ...prev, ...hotelInput, id: prev.id };
      draft.hotels[existingIdx] = updated;
      this.appendAudit(draft, 'UPDATE', 'Hotel', updated.id, prev.nameAr, updated.nameAr, 'تحديث بيانات الفندق وأنواع الغرف');
      await this.commitState(draft);
      return structuredClone(updated);
    }

    const newHotel: Hotel = {
      ...hotelInput,
      id: `HTL-${Date.now()}`,
      createdAt: new Date().toISOString().slice(0, 10),
      dataSource: hotelInput.dataSource || 'PRODUCTION',
    };
    draft.hotels.unshift(newHotel);
    this.appendAudit(draft, 'CREATE', 'Hotel', newHotel.id, '—', newHotel.nameAr, 'إضافة فندق جديد إلى قاعدة البيانات');
    await this.commitState(draft);
    return structuredClone(newHotel);
  }

  public async toggleHotelActive(hotelId: string): Promise<void> {
    const auth = this.checkPermission(['MANAGE_CONTRACTS', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }
    const draft = structuredClone(this.state);
    const hotel = draft.hotels.find((h) => h.id === hotelId);
    if (!hotel) return;
    const prev = hotel.isActive;
    hotel.isActive = !hotel.isActive;
    this.appendAudit(
      draft,
      'UPDATE',
      'Hotel',
      hotel.id,
      prev ? 'ACTIVE' : 'INACTIVE',
      hotel.isActive ? 'ACTIVE' : 'INACTIVE',
      'تغيير حالة التعامل مع الفندق مع الاحتفاظ بسجله التاريخي'
    );
    await this.commitState(draft);
  }

  private async recordRejectedPartnerActionAudit(
    entityName: string,
    entityId: string,
    attemptedAction: string,
    reasonAr: string
  ): Promise<void> {
    const auditDraft = structuredClone(this.state);
    this.appendAudit(
      auditDraft,
      'AUTH',
      entityName,
      entityId,
      'AUTHORIZED_REQUIRED',
      `REJECTED: ${attemptedAction}`,
      reasonAr
    );
    await this.commitState(auditDraft);
  }

  public async saveSupplier(supplierInput: Omit<Supplier, 'id' | 'createdAt'> & { id?: string }): Promise<Supplier> {
    return this.allocationLock.runAtomically(async () => {
      const isEdit = Boolean(supplierInput.id && this.state.suppliers.some((s) => s.id === supplierInput.id));
      const requiredPerms = isEdit
        ? ['SUPPLIERS_EDIT', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_CONTRACTS', 'MANAGE_MASTER_DATA']
        : ['SUPPLIERS_CREATE', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_CONTRACTS', 'MANAGE_MASTER_DATA'];
      const auth = this.checkPermission(requiredPerms);
      if (!auth.allowed) {
        await this.recordRejectedPartnerActionAudit(
          'Supplier',
          supplierInput.id || 'NEW_SUPPLIER',
          isEdit ? 'UPDATE_SUPPLIER' : 'CREATE_SUPPLIER',
          auth.messageAr
        );
        throw new Error(auth.messageAr);
      }

      const validation = validateSupplierIdentityInputPure(supplierInput);
      if (!validation.valid) {
        throw new Error(validation.messageAr || 'بيانات المورد غير مكتملة أو غير صالحة.');
      }

      const draft = structuredClone(this.state);
      if (!Array.isArray(draft.partnerRelationships)) {
        draft.partnerRelationships = [];
      }
      const nowIso = new Date().toISOString();
      const activeUser = this.getActiveUser(draft);
      const idx = supplierInput.id ? draft.suppliers.findIndex((s) => s.id === supplierInput.id) : -1;

      if (idx >= 0) {
        const prev = draft.suppliers[idx];
        const linkedRel = getDualRoleRelationshipForSupplierPure(draft, prev.id);

        const nextCandidate: Supplier = {
          ...prev,
          ...supplierInput,
          tradeName: sanitizeOptionalString(supplierInput.tradeName),
          legalName: sanitizeOptionalString(supplierInput.legalName) || sanitizeOptionalString(supplierInput.tradeName),
          contactPerson: sanitizeOptionalString(supplierInput.contactPerson),
          phone: sanitizeOptionalString(supplierInput.phone),
          email: sanitizeOptionalString(supplierInput.email),
          address: sanitizeOptionalString(supplierInput.address),
          country: sanitizeOptionalString(supplierInput.country),
          city: sanitizeOptionalString(supplierInput.city ?? prev.city),
          registrationNumber: sanitizeOptionalString(supplierInput.registrationNumber ?? prev.registrationNumber),
          taxId: sanitizeOptionalString(supplierInput.taxId ?? prev.taxId),
          website: sanitizeOptionalString(supplierInput.website ?? prev.website),
          paymentTerms: sanitizeOptionalString(supplierInput.paymentTerms),
          cancellationPolicy: sanitizeOptionalString(supplierInput.cancellationPolicy),
          notes: sanitizeOptionalString(supplierInput.notes),
          partnerRelationshipId: prev.partnerRelationshipId ?? linkedRel?.id ?? null,
          linkedCustomerId: prev.linkedCustomerId ?? linkedRel?.customerId ?? null,
          updatedAt: nowIso,
          version: (prev.version ?? 1) + 1,
          id: prev.id,
        };

        if (linkedRel) {
          const prevShared = extractSharedIdentityFromSupplierPure(prev);
          const nextShared = extractSharedIdentityFromSupplierPure(nextCandidate);
          const sharedDiffs = diffSharedIdentityPure(prevShared, nextShared);

          if (sharedDiffs.length > 0) {
            const canEditSharedIdentity =
              this.hasPermission(['CUSTOMERS_EDIT', 'MANAGE_RESERVATIONS', 'MANAGE_FINANCE', 'MANAGE_MASTER_DATA']) &&
              this.hasPermission(['PARTNER_RELATIONSHIPS_MANAGE', 'PARTY_RELATIONSHIP_MANAGE', 'MANAGE_MASTER_DATA']);
            if (!canEditSharedIdentity) {
              const denialMsg =
                'رفض الصلاحية (RBAC): تعديل بيانات الهوية المشتركة لمورد مرتبط بوكالة سفر يتطلب صلاحية تعديل العملاء والموردين وإدارة روابط الشركاء.';
              await this.recordRejectedPartnerActionAudit(
                'DualRolePartnerRelationship',
                linkedRel.id,
                'SHARED_IDENTITY_UPDATE_FROM_SUPPLIER',
                denialMsg
              );
              throw new Error(denialMsg);
            }

            const linkedCustIdx = draft.customers.findIndex((c) => c.id === linkedRel.customerId);
            if (linkedCustIdx >= 0) {
              const prevCust = draft.customers[linkedCustIdx];
              const syncedCust = applySharedIdentityToCustomerPure(prevCust, nextShared);
              syncedCust.updatedAt = nowIso;
              syncedCust.version = (prevCust.version ?? 1) + 1;
              draft.customers[linkedCustIdx] = syncedCust;
            }

            linkedRel.sharedIdentity = { ...nextShared };
            linkedRel.updatedAt = nowIso;
            linkedRel.updatedByUserId = activeUser?.id ?? 'SYSTEM';
            linkedRel.updatedBy = activeUser?.fullName ?? 'النظام';
            linkedRel.version = (linkedRel.version ?? 1) + 1;

            const diffSummary = sharedDiffs
              .map(
                (d) =>
                  `${SHARED_PARTNER_IDENTITY_FIELD_LABELS_AR[d.field]}: «${d.before || '—'}» ← «${d.after || '—'}»`
              )
              .join(' | ');
            this.appendAudit(
              draft,
              'UPDATE',
              'DualRolePartnerRelationship',
              linkedRel.id,
              JSON.stringify(prevShared),
              JSON.stringify(nextShared),
              `تحديث الهوية المشتركة للشريك المزدوج عبر ملف المورد (${nextCandidate.code}): ${diffSummary}`
            );
          }
        }

        draft.suppliers[idx] = nextCandidate;
        this.appendAudit(
          draft,
          'UPDATE',
          'Supplier',
          nextCandidate.id,
          prev.tradeName,
          nextCandidate.tradeName,
          'تحديث ملف المورد وشروط التعامل'
        );
        await this.commitState(draft);
        return structuredClone(nextCandidate);
      }

      const code = sanitizeOptionalString(supplierInput.code) || generateNextSupplierCodePure(draft.suppliers);
      const created: Supplier = {
        ...supplierInput,
        code,
        tradeName: sanitizeOptionalString(supplierInput.tradeName),
        legalName: sanitizeOptionalString(supplierInput.legalName) || sanitizeOptionalString(supplierInput.tradeName),
        contactPerson: sanitizeOptionalString(supplierInput.contactPerson),
        phone: sanitizeOptionalString(supplierInput.phone),
        email: sanitizeOptionalString(supplierInput.email),
        address: sanitizeOptionalString(supplierInput.address),
        country: sanitizeOptionalString(supplierInput.country),
        city: sanitizeOptionalString(supplierInput.city),
        registrationNumber: sanitizeOptionalString(supplierInput.registrationNumber),
        taxId: sanitizeOptionalString(supplierInput.taxId),
        website: sanitizeOptionalString(supplierInput.website),
        paymentTerms: sanitizeOptionalString(supplierInput.paymentTerms),
        cancellationPolicy: sanitizeOptionalString(supplierInput.cancellationPolicy),
        notes: sanitizeOptionalString(supplierInput.notes),
        id: `SUP-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        createdAt: nowIso.slice(0, 10),
        updatedAt: nowIso,
        version: 1,
        partnerRelationshipId: null,
        linkedCustomerId: null,
        dataSource: supplierInput.dataSource || 'PRODUCTION',
      };
      draft.suppliers.unshift(created);
      this.appendAudit(draft, 'CREATE', 'Supplier', created.id, '—', created.tradeName, 'إضافة مورد فندقي جديد');
      await this.commitState(draft);
      return structuredClone(created);
    });
  }

  // ============================================================================
  // CONTRACTS & INVENTORY ENGINE (Section 7 + COMMAND 27 P1-B)
  // ============================================================================
  public async saveContractTransactional(input: ContractSaveInput): Promise<TransactionResult<Contract>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_CONTRACTS']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = saveContractTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async saveContract(contractInput: Omit<Contract, 'id' | 'createdAt'> & { id?: string }): Promise<Contract> {
    const existing = contractInput.id
      ? this.state.contracts.find((c) => c.id === contractInput.id)
      : undefined;
    const tx = await this.saveContractTransactional({
      id: contractInput.id,
      contractNumber: contractInput.contractNumber,
      hotelId: contractInput.hotelId,
      supplierId: contractInput.supplierId,
      startDate: contractInput.startDate,
      endDate: contractInput.endDate,
      currency: contractInput.currency,
      status: contractInput.status,
      paymentTerms: contractInput.paymentTerms,
      cancellationPolicy: contractInput.cancellationPolicy,
      contractTerms: contractInput.contractTerms,
      taxIncluded: contractInput.taxIncluded,
      taxPercent: contractInput.taxPercent,
      enforceReleaseCutoff: contractInput.enforceReleaseCutoff,
      notes: contractInput.notes,
      allocations: contractInput.allocations.map((a) => ({
        id: a.id,
        roomTypeId: a.roomTypeId,
        roomTypeNameAr: a.roomTypeNameAr,
        occupancy: a.occupancy,
        contractedRoomsCount: a.contractedRoomsCount,
        baseBuyRatePerNight: a.baseBuyRatePerNight,
        weekendBuyRatePerNight: a.weekendBuyRatePerNight,
        mealPlan: a.mealPlan,
        minStayNights: a.minStayNights,
        releaseDaysBeforeArrival: a.releaseDaysBeforeArrival,
      })),
      seasonalRates: contractInput.seasonalRates.map((s) => ({
        id: s.id,
        roomTypeId: s.roomTypeId,
        seasonName: s.seasonName,
        startDate: s.startDate,
        endDate: s.endDate,
        weekdayRate: s.weekdayRate,
        weekendRate: s.weekendRate,
        mealPlan: s.mealPlan,
        taxPercent: s.taxPercent,
      })),
      dateRules: contractInput.dateRules.map((r) => ({
        id: r.id,
        startDate: r.startDate,
        endDate: r.endDate,
        minStayNights: r.minStayNights,
        closedToArrival: r.closedToArrival,
        notes: r.notes,
      })),
      blackoutDates: contractInput.blackoutDates.map((b) => ({
        id: b.id,
        roomTypeId: b.roomTypeId,
        startDate: b.startDate,
        endDate: b.endDate,
        blockedRoomsCount: b.blockedRoomsCount,
        reason: b.reason,
      })),
      structuredCancellationPolicy: contractInput.structuredCancellationPolicy,
      expectedVersion: existing ? (contractInput.version ?? existing.version ?? 1) : undefined,
    });

    if (!tx.success || !tx.data) {
      throw new Error(tx.messageAr);
    }
    return tx.data;
  }

  public async transitionContractStatus(params: {
    contractId: string;
    targetStatus: Contract['status'];
    reason: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<Contract>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_CONTRACTS']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = transitionContractStatusTransactional({
        state: this.state,
        contractId: params.contractId,
        targetStatus: params.targetStatus,
        reason: params.reason,
        idempotencyKey: params.idempotencyKey,
        expectedVersion: params.expectedVersion,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async linkHotelSuppliers(params: {
    hotelId: string;
    supplierIds: string[];
    reason?: string;
    idempotencyKey?: string;
  }): Promise<TransactionResult<Hotel>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_CONTRACTS', 'MANAGE_SETTINGS']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = linkHotelSuppliersTransactional({
        state: this.state,
        hotelId: params.hotelId,
        supplierIds: params.supplierIds,
        reason: params.reason,
        idempotencyKey: params.idempotencyKey,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public getContractInventorySummary(
    contractId: string,
    referenceTodayIso?: string
  ): ContractInventorySummaryReport | null {
    const contract = this.state.contracts.find((c) => c.id === contractId);
    if (!contract) return null;
    const hotel = this.state.hotels.find((h) => h.id === contract.hotelId);
    const supplier = this.state.suppliers.find((s) => s.id === contract.supplierId);
    return buildContractInventorySummaryPure({
      contract,
      hotel,
      supplier,
      reservations: this.state.reservations,
      inventoryLedger: this.state.inventoryLedger,
      referenceTodayIso: referenceTodayIso ?? getCurrentLocalIsoDate(),
      referenceNowIso: new Date().toISOString(),
    });
  }

  public compareHotelSupplierContracts(
    hotelId: string,
    referenceDateIso?: string
  ): HotelSupplierContractComparisonRow[] {
    return compareHotelSupplierContractsPure({
      hotelId,
      contracts: this.state.contracts,
      suppliers: this.state.suppliers,
      referenceDateIso,
    });
  }

  public async adjustNightlyInventory(params: {
    contractId: string;
    roomTypeId: string;
    nightDate: string;
    movementType: 'MANUAL_BLOCK' | 'MANUAL_RELEASE' | 'CONTRACT_QTY_ADJUST' | 'APPROVED_ERROR_CORRECTION';
    quantity: number;
    reason: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<{
    success: boolean;
    messageAr: string;
    outcomeStatus?: TransactionOutcomeStatus;
    outcomeLabelAr?: TransactionOutcomeLabelAr;
    idempotencyKey?: string;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['ADJUST_INVENTORY', 'MANAGE_CONTRACTS']);
      if (!auth.allowed) {
        return {
          success: false,
          messageAr: auth.messageAr,
          outcomeStatus: 'FAILED',
        };
      }

      const opType: SensitiveOperationType =
        params.movementType === 'MANUAL_RELEASE' ? 'RELEASE_INVENTORY' : 'ALLOCATE_INVENTORY';
      const fingerprint = computeOperationFingerprint(opType, {
        contractId: params.contractId,
        roomTypeId: params.roomTypeId,
        nightDate: params.nightDate,
        movementType: params.movementType,
        quantity: params.quantity,
        reason: params.reason.trim(),
      });
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-INV-${fingerprint.slice(0, 48)}`;

      const tx = executeTransactionalUnitOfWork({
        initialState: this.state,
        idempotencyKey: idemKey,
        operationType: opType,
        payloadFingerprint: fingerprint,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
        mutateDraft: (draft) => {
          const activeUser = this.requireAuthenticatedUser(draft);
          if (!params.reason.trim()) {
            return {
              outcomeStatus: 'FAILED',
              messageAr: 'فشلت العملية: يجب إدخال سبب تعديل المخزون لتوثيقه في سجل الحركات.',
            };
          }
          if (params.quantity === 0 || Number.isNaN(params.quantity)) {
            return {
              outcomeStatus: 'FAILED',
              messageAr: 'فشلت العملية: يجب إدخال كمية غرف صحيحة غير صفرية.',
            };
          }
          const contract = draft.contracts.find((c) => c.id === params.contractId);
          if (!contract) {
            return {
              outcomeStatus: 'FAILED',
              messageAr: 'فشلت العملية: العقد المحدد غير موجود.',
            };
          }

          const delta =
            params.movementType === 'MANUAL_BLOCK'
              ? -Math.abs(params.quantity)
              : params.movementType === 'MANUAL_RELEASE'
                ? Math.abs(params.quantity)
                : params.quantity;

          const ledgerId = `INV-L-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          draft.inventoryLedger.unshift({
            id: ledgerId,
            contractId: contract.id,
            hotelId: contract.hotelId,
            roomTypeId: params.roomTypeId,
            nightDate: params.nightDate,
            movementType: params.movementType,
            quantityDelta: delta,
            referenceReservationId: null,
            reason: params.reason.trim(),
            performedBy: activeUser.fullName,
            createdAt: new Date().toISOString(),
          });

          contract.version = (contract.version ?? 1) + 1;

          return {
            outcomeStatus: 'COMPLETED',
            messageAr: 'تمت العملية: تم تسجيل حركة تعديل المخزون وتوثيقها في سجل التدقيق ضمن معاملة ذرية.',
            entityId: ledgerId,
            referenceNumber: contract.contractNumber,
            newVersion: contract.version,
            auditEntry: {
              userId: activeUser.id,
              userName: activeUser.fullName,
              actionType: 'INVENTORY_ADJUST',
              entityName: 'InventoryLedger',
              entityId: contract.id,
              previousValue: `Night ${params.nightDate}`,
              newValue: `${params.movementType} (${delta > 0 ? `+${delta}` : delta})`,
              reason: params.reason.trim(),
            },
          };
        },
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }

      return {
        success: tx.result.success,
        messageAr: tx.result.messageAr,
        outcomeStatus: tx.result.outcomeStatus,
        outcomeLabelAr: tx.result.outcomeLabelAr,
        idempotencyKey: tx.result.idempotencyKey,
      };
    });
  }

  public async releaseExpiredTentativeHoldsNow(referenceNowIso = new Date().toISOString()): Promise<{
    releasedCount: number;
    messageAr: string;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['ADJUST_INVENTORY', 'MANAGE_RESERVATIONS', 'MANAGE_CONTRACTS']);
      if (!auth.allowed) {
        return { releasedCount: 0, messageAr: auth.messageAr };
      }
      const draft = structuredClone(this.state);
      const activeUser = this.requireAuthenticatedUser(draft);
      const sweep = releaseExpiredTentativeHolds({
        reservations: draft.reservations,
        referenceNowIso,
        performedBy: activeUser.fullName,
      });
      if (sweep.expiredReservationIds.length === 0) {
        return {
          releasedCount: 0,
          messageAr: 'لا توجد حجوزات مؤقتة (TENTATIVE) منتهية المهلة حالياً. الحجوزات المؤكدة محمية بالكامل.',
        };
      }
      draft.reservations = sweep.updatedReservations;
      draft.inventoryLedger = [...sweep.generatedLedgerEntries, ...draft.inventoryLedger];
      for (const expiredId of sweep.expiredReservationIds) {
        this.appendAudit(
          draft,
          'STATUS_CHANGE',
          'CustomerReservation',
          expiredId,
          'TENTATIVE',
          'EXPIRED',
          'تحرير تلقائي للمخزون المؤقت بعد انتهاء مهلة التثبيت المحددة'
        );
      }
      await this.commitState(draft);
      return {
        releasedCount: sweep.expiredReservationIds.length,
        messageAr: `تم تحرير المخزون لـ (${sweep.expiredReservationIds.length}) حجوزات مؤقتة انتهت مهلتها، مع عدم المساس بالحجوزات المؤكدة.`,
      };
    });
  }

  // ============================================================================
  // CUSTOMERS & TRAVEL AGENCIES (Section 10)
  // ============================================================================
  public async saveCustomer(customerInput: Omit<Customer, 'id' | 'createdAt'> & { id?: string }): Promise<Customer> {
    return this.allocationLock.runAtomically(async () => {
      const isEdit = Boolean(customerInput.id && this.state.customers.some((c) => c.id === customerInput.id));
      const requiredPerms = isEdit
        ? ['CUSTOMERS_EDIT', 'MANAGE_RESERVATIONS', 'MANAGE_FINANCE', 'MANAGE_MASTER_DATA']
        : ['CUSTOMERS_CREATE', 'MANAGE_RESERVATIONS', 'MANAGE_FINANCE', 'MANAGE_MASTER_DATA'];
      const auth = this.checkPermission(requiredPerms);
      if (!auth.allowed) {
        await this.recordRejectedPartnerActionAudit(
          'Customer',
          customerInput.id || 'NEW_CUSTOMER',
          isEdit ? 'UPDATE_CUSTOMER' : 'CREATE_CUSTOMER',
          auth.messageAr
        );
        throw new Error(auth.messageAr);
      }

      const validation = validateCustomerIdentityInputPure(customerInput);
      if (!validation.valid) {
        throw new Error(validation.messageAr || 'بيانات العميل غير مكتملة أو غير صالحة.');
      }

      const canManageCreditLimits = this.hasPermission([
        'APPROVE_CREDIT_OVERRIDE',
        'APPROVE_FINANCE',
        'MANAGE_SETTINGS',
      ]);
      const sanitizedLimit =
        typeof customerInput.creditLimit === 'number' && Number.isFinite(customerInput.creditLimit) && customerInput.creditLimit >= 0
          ? fromCents(toCents(customerInput.creditLimit))
          : 0;

      const draft = structuredClone(this.state);
      if (!Array.isArray(draft.partnerRelationships)) {
        draft.partnerRelationships = [];
      }
      const nowIso = new Date().toISOString();
      const activeUser = this.getActiveUser(draft);
      const idx = customerInput.id ? draft.customers.findIndex((c) => c.id === customerInput.id) : -1;

      if (idx >= 0) {
        const prev = draft.customers[idx];
        const linkedRel = getDualRoleRelationshipForCustomerPure(draft, prev.id);

        if (linkedRel && customerInput.type && customerInput.type !== 'TRAVEL_AGENCY') {
          throw new Error(
            'لا يمكن تغيير نوع العميل من «وكالة سفر» ما دام مرتبطاً بدور مورد في علاقة شريك مزدوج.'
          );
        }

        const limitChanged =
          toCents(prev.creditLimit ?? 0) !== toCents(sanitizedLimit) ||
          JSON.stringify(prev.creditLimitsByCurrency ?? {}) !==
            JSON.stringify(customerInput.creditLimitsByCurrency ?? prev.creditLimitsByCurrency ?? {});
        if (limitChanged && !canManageCreditLimits) {
          throw new Error(
            'رفض الصلاحية (RBAC): تعديل حد الائتمان للعميل يتطلب صلاحية اعتماد مالي/ائتماني (APPROVE_CREDIT_OVERRIDE أو APPROVE_FINANCE).'
          );
        }

        const sanitizedTrade = sanitizeOptionalString(customerInput.tradeName) || sanitizeOptionalString(customerInput.fullName);
        const sanitizedFull = sanitizeOptionalString(customerInput.fullName) || sanitizedTrade;

        const updated: Customer = {
          ...prev,
          ...customerInput,
          fullName: sanitizedFull,
          tradeName: sanitizedTrade,
          legalName: sanitizeOptionalString(customerInput.legalName) || sanitizedTrade,
          contactPerson: sanitizeOptionalString(customerInput.contactPerson),
          phone: sanitizeOptionalString(customerInput.phone),
          email: sanitizeOptionalString(customerInput.email),
          country: sanitizeOptionalString(customerInput.country),
          city: sanitizeOptionalString(customerInput.city),
          address: sanitizeOptionalString(customerInput.address),
          registrationNumber: sanitizeOptionalString(customerInput.registrationNumber ?? prev.registrationNumber),
          taxId: sanitizeOptionalString(customerInput.taxId ?? prev.taxId),
          website: sanitizeOptionalString(customerInput.website ?? prev.website),
          idDocumentNumber: sanitizeOptionalString(customerInput.idDocumentNumber),
          paymentTerms: sanitizeOptionalString(customerInput.paymentTerms),
          notes: sanitizeOptionalString(customerInput.notes),
          creditLimit: limitChanged ? sanitizedLimit : prev.creditLimit,
          creditLimitsByCurrency: limitChanged
            ? customerInput.creditLimitsByCurrency ?? {
                ...(prev.creditLimitsByCurrency ?? {}),
                [customerInput.preferredCurrency || prev.preferredCurrency]: sanitizedLimit,
              }
            : prev.creditLimitsByCurrency,
          partnerRelationshipId: prev.partnerRelationshipId ?? linkedRel?.id ?? null,
          linkedSupplierId: prev.linkedSupplierId ?? linkedRel?.supplierId ?? null,
          updatedAt: nowIso,
          version: (prev.version ?? 1) + 1,
          id: prev.id,
        };

        if (linkedRel) {
          const prevShared = extractSharedIdentityFromCustomerPure(prev);
          const nextShared = extractSharedIdentityFromCustomerPure(updated);
          const sharedDiffs = diffSharedIdentityPure(prevShared, nextShared);

          if (sharedDiffs.length > 0) {
            const canEditSharedIdentity =
              this.hasPermission(['SUPPLIERS_EDIT', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_CONTRACTS', 'MANAGE_MASTER_DATA']) &&
              this.hasPermission(['PARTNER_RELATIONSHIPS_MANAGE', 'PARTY_RELATIONSHIP_MANAGE', 'MANAGE_MASTER_DATA']);
            if (!canEditSharedIdentity) {
              const denialMsg =
                'رفض الصلاحية (RBAC): تعديل بيانات الهوية المشتركة لوكالة مرتبطة بدور مورد يتطلب صلاحية تعديل الموردين وإدارة روابط الشركاء.';
              await this.recordRejectedPartnerActionAudit(
                'DualRolePartnerRelationship',
                linkedRel.id,
                'SHARED_IDENTITY_UPDATE_FROM_CUSTOMER',
                denialMsg
              );
              throw new Error(denialMsg);
            }

            const linkedSupIdx = draft.suppliers.findIndex((s) => s.id === linkedRel.supplierId);
            if (linkedSupIdx >= 0) {
              const prevSup = draft.suppliers[linkedSupIdx];
              const syncedSup = applySharedIdentityToSupplierPure(prevSup, nextShared);
              syncedSup.updatedAt = nowIso;
              syncedSup.version = (prevSup.version ?? 1) + 1;
              draft.suppliers[linkedSupIdx] = syncedSup;
            }

            linkedRel.sharedIdentity = { ...nextShared };
            linkedRel.updatedAt = nowIso;
            linkedRel.updatedByUserId = activeUser?.id ?? 'SYSTEM';
            linkedRel.updatedBy = activeUser?.fullName ?? 'النظام';
            linkedRel.version = (linkedRel.version ?? 1) + 1;

            const diffSummary = sharedDiffs
              .map(
                (d) =>
                  `${SHARED_PARTNER_IDENTITY_FIELD_LABELS_AR[d.field]}: «${d.before || '—'}» ← «${d.after || '—'}»`
              )
              .join(' | ');
            this.appendAudit(
              draft,
              'UPDATE',
              'DualRolePartnerRelationship',
              linkedRel.id,
              JSON.stringify(prevShared),
              JSON.stringify(nextShared),
              `تحديث الهوية المشتركة للشريك المزدوج عبر ملف العميل (${updated.code}): ${diffSummary}`
            );
          }
        }

        draft.customers[idx] = updated;
        this.appendAudit(
          draft,
          'UPDATE',
          'Customer',
          updated.id,
          limitChanged ? `${prev.fullName} (Limit: ${prev.creditLimit})` : prev.fullName,
          limitChanged ? `${updated.fullName} (Limit: ${updated.creditLimit})` : updated.fullName,
          limitChanged ? 'تحديث بيانات العميل وحد الائتمان' : 'تحديث بيانات العميل / الوكالة'
        );
        await this.commitState(draft);
        return structuredClone(updated);
      }

      const hasPositiveCurrencyLimits = Object.values(customerInput.creditLimitsByCurrency ?? {}).some(
        (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
      );
      if ((sanitizedLimit > 0 || hasPositiveCurrencyLimits) && !canManageCreditLimits) {
        throw new Error(
          'رفض الصلاحية (RBAC): منح حد ائتماني موجب لعميل جديد يتطلب صلاحية اعتماد مالي/ائتماني. يمكنك إنشاء العميل بحد ائتمان صفر (نقدي فقط).'
        );
      }

      const code = sanitizeOptionalString(customerInput.code) || generateNextCustomerCodePure(draft.customers);
      const sanitizedTrade = sanitizeOptionalString(customerInput.tradeName) || sanitizeOptionalString(customerInput.fullName);
      const sanitizedFull = sanitizeOptionalString(customerInput.fullName) || sanitizedTrade;

      const created: Customer = {
        ...customerInput,
        code,
        fullName: sanitizedFull,
        tradeName: sanitizedTrade,
        legalName: sanitizeOptionalString(customerInput.legalName) || sanitizedTrade,
        contactPerson: sanitizeOptionalString(customerInput.contactPerson),
        phone: sanitizeOptionalString(customerInput.phone),
        email: sanitizeOptionalString(customerInput.email),
        country: sanitizeOptionalString(customerInput.country),
        city: sanitizeOptionalString(customerInput.city),
        address: sanitizeOptionalString(customerInput.address),
        registrationNumber: sanitizeOptionalString(customerInput.registrationNumber),
        taxId: sanitizeOptionalString(customerInput.taxId),
        website: sanitizeOptionalString(customerInput.website),
        idDocumentNumber: sanitizeOptionalString(customerInput.idDocumentNumber),
        paymentTerms: sanitizeOptionalString(customerInput.paymentTerms),
        notes: sanitizeOptionalString(customerInput.notes),
        creditLimit: sanitizedLimit,
        creditLimitsByCurrency: customerInput.creditLimitsByCurrency ?? {
          [customerInput.preferredCurrency]: sanitizedLimit,
        },
        version: 1,
        id: `CUST-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        createdAt: nowIso.slice(0, 10),
        updatedAt: nowIso,
        partnerRelationshipId: null,
        linkedSupplierId: null,
        dataSource: customerInput.dataSource || 'PRODUCTION',
      };
      draft.customers.unshift(created);
      this.appendAudit(
        draft,
        'CREATE',
        'Customer',
        created.id,
        '—',
        `${created.fullName} (Limit: ${created.creditLimit} ${created.preferredCurrency})`,
        'إضافة عميل / وكالة أسفار جديدة'
      );
      await this.commitState(draft);
      return structuredClone(created);
    });
  }

  // ============================================================================
  // COMMAND 43 — DUAL-ROLE BUSINESS PARTNERS (TRAVEL AGENCY CUSTOMER–SUPPLIER)
  // ============================================================================

  public getPartnerRelationships(): DualRolePartnerRelationship[] {
    if (this.hasValidAuthenticatedSession(this.state)) {
      if (!this.hasPermission(['CUSTOMERS_VIEW']) || !this.hasPermission(['SUPPLIERS_VIEW'])) {
        return [];
      }
    }
    return structuredClone(this.state.partnerRelationships || []);
  }

  public getLinkedPartnerSummaryForCustomer(customerId: string): LinkedPartnerSummary | null {
    if (this.hasValidAuthenticatedSession(this.state)) {
      if (!this.hasPermission(['CUSTOMERS_VIEW']) || !this.hasPermission(['SUPPLIERS_VIEW'])) {
        return null;
      }
    }
    const rel = getDualRoleRelationshipForCustomerPure(this.state, customerId);
    if (!rel) return null;
    const sup = this.state.suppliers.find((s) => s.id === rel.supplierId);
    if (!sup) return null;
    return {
      relationshipId: rel.id,
      relationshipStatus: rel.status,
      linkedEntityRole: 'SUPPLIER',
      linkedEntityId: sup.id,
      linkedEntityCode: sup.code,
      linkedEntityName: sup.tradeName || sup.legalName,
      isLinkedEntityActive: sup.isActive,
      isLinkedEntityArchived: Boolean(sup.archivedAt),
      canAccessLinkedProfile: this.hasPermission(['SUPPLIERS_VIEW']),
    };
  }

  public getLinkedPartnerSummaryForSupplier(supplierId: string): LinkedPartnerSummary | null {
    if (this.hasValidAuthenticatedSession(this.state)) {
      if (!this.hasPermission(['SUPPLIERS_VIEW']) || !this.hasPermission(['CUSTOMERS_VIEW'])) {
        return null;
      }
    }
    const rel = getDualRoleRelationshipForSupplierPure(this.state, supplierId);
    if (!rel) return null;
    const cust = this.state.customers.find((c) => c.id === rel.customerId);
    if (!cust) return null;
    return {
      relationshipId: rel.id,
      relationshipStatus: rel.status,
      linkedEntityRole: 'CUSTOMER',
      linkedEntityId: cust.id,
      linkedEntityCode: cust.code,
      linkedEntityName: cust.tradeName || cust.fullName,
      isLinkedEntityActive: cust.isActive,
      isLinkedEntityArchived: Boolean(cust.archivedAt),
      canAccessLinkedProfile: this.hasPermission(['CUSTOMERS_VIEW']),
    };
  }

  public findMatchingSuppliersForCustomerIdentity(
    identity: PartnerSharedIdentity,
    excludeCustomerId?: string
  ): { allowed: boolean; messageAr?: string; candidates: PartnerDuplicateCandidate[] } {
    if (this.hasValidAuthenticatedSession(this.state) && !this.hasPermission(['SUPPLIERS_VIEW'])) {
      return {
        allowed: false,
        messageAr: 'رفض الصلاحية (RBAC): عرض أو البحث في الموردين يتطلب صلاحية SUPPLIERS_VIEW.',
        candidates: [],
      };
    }
    const candidates = findPotentialMatchingSuppliersPure(
      identity,
      this.state.suppliers || [],
      this.state.partnerRelationships || [],
      excludeCustomerId
    );
    return { allowed: true, candidates };
  }

  /**
   * Atomically creates a Customer (and optionally a financially independent linked Supplier
   * + DualRolePartnerRelationship when `alsoActAsSupplier: true` on a `TRAVEL_AGENCY`).
   * Guarantees atomic rollback on failure, idempotency protection against double-click,
   * duplicate-candidate resolution without silent merging, and strict RBAC enforcement.
   */
  public async createTravelAgencyAtomic(
    input: DualRoleAgencyCreationInput
  ): Promise<DualRoleAgencyCreationResult> {
    return this.allocationLock.runAtomically(async () => {
      const wantsSupplier = Boolean(input.alsoActAsSupplier);

      const custAuth = this.checkPermission([
        'CUSTOMERS_CREATE',
        'MANAGE_RESERVATIONS',
        'MANAGE_FINANCE',
        'MANAGE_MASTER_DATA',
      ]);
      if (!custAuth.allowed) {
        await this.recordRejectedPartnerActionAudit(
          'Customer',
          'NEW_TRAVEL_AGENCY',
          'DUAL_ROLE_AGENCY_CREATE',
          custAuth.messageAr
        );
        return {
          success: false,
          errorCode: 'PERMISSION_DENIED_CUSTOMER_CREATE',
          messageAr: custAuth.messageAr,
        };
      }

      if (wantsSupplier) {
        if (input.customer.type !== 'TRAVEL_AGENCY') {
          return {
            success: false,
            errorCode: 'DUAL_ROLE_ONLY_FOR_TRAVEL_AGENCY',
            messageAr: 'تفعيل الدور المزدوج (عميل ومورد) متاح حصرياً لوكالات السفر (TRAVEL_AGENCY).',
          };
        }

        const hasSupPerm = input.linkExistingSupplierId
          ? this.hasPermission(['SUPPLIERS_EDIT', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_CONTRACTS', 'MANAGE_MASTER_DATA'])
          : this.hasPermission(['SUPPLIERS_CREATE', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_CONTRACTS', 'MANAGE_MASTER_DATA']);
        const hasRelPerm = this.hasPermission([
          'PARTNER_RELATIONSHIPS_MANAGE',
          'PARTY_RELATIONSHIP_MANAGE',
          'MANAGE_MASTER_DATA',
        ]);
        if (!hasSupPerm || !hasRelPerm) {
          const msg =
            'رفض الصلاحية (RBAC): إنشاء أو ربط وكالة سفر كمورد يتطلب صلاحية إنشاء/تعديل الموردين وصلاحية إدارة روابط الشركاء المزدوجين.';
          await this.recordRejectedPartnerActionAudit(
            'DualRolePartnerRelationship',
            'NEW_DUAL_ROLE_AGENCY',
            'DUAL_ROLE_AGENCY_CREATE',
            msg
          );
          return {
            success: false,
            errorCode: 'PERMISSION_DENIED_SUPPLIER_OR_RELATIONSHIP',
            messageAr: msg,
          };
        }
      }

      const validation = validateCustomerIdentityInputPure(input.customer);
      if (!validation.valid) {
        return {
          success: false,
          errorCode: validation.errorCode || 'VALIDATION_ERROR',
          messageAr: validation.messageAr || 'بيانات العميل غير صالحة.',
        };
      }

      const canManageCreditLimits = this.hasPermission([
        'APPROVE_CREDIT_OVERRIDE',
        'APPROVE_FINANCE',
        'MANAGE_SETTINGS',
      ]);
      const sanitizedLimit =
        typeof input.customer.creditLimit === 'number' &&
        Number.isFinite(input.customer.creditLimit) &&
        input.customer.creditLimit >= 0
          ? fromCents(toCents(input.customer.creditLimit))
          : 0;
      const hasPositiveCurrencyLimits = Object.values(input.customer.creditLimitsByCurrency ?? {}).some(
        (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
      );
      if ((sanitizedLimit > 0 || hasPositiveCurrencyLimits) && !canManageCreditLimits) {
        return {
          success: false,
          errorCode: 'PERMISSION_DENIED_CREDIT_LIMIT',
          messageAr:
            'رفض الصلاحية (RBAC): منح حد ائتماني موجب لعميل جديد يتطلب صلاحية اعتماد مالي/ائتماني. يمكنك إنشاء الوكالة بحد ائتمان صفر.',
        };
      }

      const idemKey = sanitizeOptionalString(input.idempotencyKey);
      const draft = structuredClone(this.state);
      if (!Array.isArray(draft.partnerRelationships)) {
        draft.partnerRelationships = [];
      }

      if (idemKey) {
        const existingIdem = draft.idempotencyRegistry.find(
          (r) => r.idempotencyKey === idemKey && r.operationType === 'DUAL_ROLE_AGENCY_CREATE'
        );
        if (existingIdem) {
          existingIdem.replayedCount = (existingIdem.replayedCount ?? 0) + 1;
          existingIdem.lastReplayedAt = new Date().toISOString();
          const existingCust = draft.customers.find((c) => c.id === existingIdem.entityId);
          const existingRel = existingCust
            ? getDualRoleRelationshipForCustomerPure(draft, existingCust.id)
            : null;
          const existingSup = existingRel
            ? draft.suppliers.find((s) => s.id === existingRel.supplierId) ?? null
            : null;
          await this.commitState(draft);
          return {
            success: true,
            replayed: true,
            messageAr: 'تم تنفيذ هذه العملية مسبقاً — تم إرجاع السجلات المعتمدة دون تكرار.',
            customer: existingCust ? structuredClone(existingCust) : undefined,
            supplier: existingSup ? structuredClone(existingSup) : null,
            relationship: existingRel ? structuredClone(existingRel) : null,
          };
        }
      }

      const nowIso = new Date().toISOString();
      const activeUser = this.getActiveUser(draft);
      const code = sanitizeOptionalString(input.customer.code) || generateNextCustomerCodePure(draft.customers);
      const sanitizedTrade =
        sanitizeOptionalString(input.customer.tradeName) || sanitizeOptionalString(input.customer.fullName);
      const sanitizedFull = sanitizeOptionalString(input.customer.fullName) || sanitizedTrade;

      const newCustomer: Customer = {
        ...input.customer,
        code,
        fullName: sanitizedFull,
        tradeName: sanitizedTrade,
        legalName: sanitizeOptionalString(input.customer.legalName) || sanitizedTrade,
        contactPerson: sanitizeOptionalString(input.customer.contactPerson),
        phone: sanitizeOptionalString(input.customer.phone),
        email: sanitizeOptionalString(input.customer.email),
        country: sanitizeOptionalString(input.customer.country),
        city: sanitizeOptionalString(input.customer.city),
        address: sanitizeOptionalString(input.customer.address),
        registrationNumber: sanitizeOptionalString(input.customer.registrationNumber),
        taxId: sanitizeOptionalString(input.customer.taxId),
        website: sanitizeOptionalString(input.customer.website),
        idDocumentNumber: sanitizeOptionalString(input.customer.idDocumentNumber),
        paymentTerms: sanitizeOptionalString(input.customer.paymentTerms),
        notes: sanitizeOptionalString(input.customer.notes),
        creditLimit: sanitizedLimit,
        creditLimitsByCurrency: input.customer.creditLimitsByCurrency ?? {
          [input.customer.preferredCurrency]: sanitizedLimit,
        },
        version: 1,
        id: `CUST-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        createdAt: nowIso.slice(0, 10),
        updatedAt: nowIso,
        partnerRelationshipId: null,
        linkedSupplierId: null,
        dataSource: input.customer.dataSource || 'PRODUCTION',
      };

      const sharedIdentity = extractSharedIdentityFromCustomerPure(newCustomer);

      let linkedSupplier: Supplier | null = null;
      let createdRelationship: DualRolePartnerRelationship | null = null;

      if (wantsSupplier) {
        if (input.linkExistingSupplierId) {
          if (!input.confirmLinkExistingSupplier) {
            return {
              success: false,
              errorCode: 'EXPLICIT_CONFIRMATION_REQUIRED',
              messageAr: 'يتطلب ربط مورد قائم تأكيداً صريحاً من المستخدم لمنع الدمج غير المقصود.',
            };
          }
          const supIdx = draft.suppliers.findIndex((s) => s.id === input.linkExistingSupplierId);
          if (supIdx < 0) {
            return {
              success: false,
              errorCode: 'SUPPLIER_NOT_FOUND',
              messageAr: 'المورد المحدد للربط غير موجود.',
            };
          }
          const targetSupplier = draft.suppliers[supIdx];
          const conflictingRel = getDualRoleRelationshipForSupplierPure(draft, targetSupplier.id);
          if (conflictingRel || targetSupplier.linkedCustomerId) {
            return {
              success: false,
              errorCode: 'SUPPLIER_ALREADY_LINKED',
              messageAr: `تعذر الربط: المورد (${targetSupplier.tradeName}) مرتبط مسبقاً بوكالة عميل أخرى ولا يمكن ربط مورد واحد بأكثر من عميل.`,
            };
          }

          const mergedIdentity = mergeSharedIdentitiesPure(
            sharedIdentity,
            extractSharedIdentityFromSupplierPure(targetSupplier),
            'MERGE_NON_EMPTY_PREFER_CUSTOMER'
          );

          const relId = `PRL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
          const syncedCustomer = applySharedIdentityToCustomerPure(newCustomer, mergedIdentity);
          syncedCustomer.partnerRelationshipId = relId;
          syncedCustomer.linkedSupplierId = targetSupplier.id;

          const syncedSupplier = applySharedIdentityToSupplierPure(targetSupplier, mergedIdentity);
          syncedSupplier.partnerRelationshipId = relId;
          syncedSupplier.linkedCustomerId = syncedCustomer.id;
          syncedSupplier.updatedAt = nowIso;
          syncedSupplier.version = (targetSupplier.version ?? 1) + 1;

          createdRelationship = createDualRolePartnerRelationshipPure({
            relationshipId: relId,
            customer: syncedCustomer,
            supplier: syncedSupplier,
            sharedIdentity: mergedIdentity,
            linkedMode: 'LINKED_EXISTING_SUPPLIER',
            actorUserId: activeUser?.id ?? 'USR-01',
            actorName: activeUser?.fullName ?? 'النظام',
            nowIso,
            idempotencyKey: idemKey || undefined,
          });

          Object.assign(newCustomer, syncedCustomer);
          draft.suppliers[supIdx] = syncedSupplier;
          linkedSupplier = syncedSupplier;
          draft.customers.unshift(newCustomer);
          draft.partnerRelationships.unshift(createdRelationship);

          this.appendAudit(
            draft,
            'CREATE',
            'Customer',
            newCustomer.id,
            '—',
            `${newCustomer.tradeName} (Linked to Supplier ${syncedSupplier.code})`,
            'إنشاء وكالة سفر (عميل) وربطها بمورد قائم بتأكيد صريح'
          );
          this.appendAudit(
            draft,
            'CREATE',
            'DualRolePartnerRelationship',
            createdRelationship.id,
            '—',
            `Customer ${newCustomer.code} <-> Supplier ${syncedSupplier.code} (LINKED_EXISTING_SUPPLIER)`,
            `تفعيل علاقة الشريك المزدوج بربط الوكالة الجديدة (${newCustomer.tradeName}) بالمورد القائم (${syncedSupplier.tradeName})`
          );
        } else {
          // Check duplicate/matching supplier candidates before creating a new Supplier
          const matches = findPotentialMatchingSuppliersPure(
            sharedIdentity,
            draft.suppliers,
            draft.partnerRelationships
          );
          if (matches.length > 0 && !input.allowSeparateSupplierDespiteMatches) {
            return {
              success: false,
              requiresDuplicateResolution: true,
              errorCode: 'DUPLICATE_SUPPLIER_CANDIDATES_FOUND',
              messageAr:
                'تم العثور على مورد قائم واحد أو أكثر ببيانات مطابقة أو مشابهة. اختر ربط المورد القائم أو أكّد إنشاء مورد مستقل جديد.',
              duplicateCandidates: matches,
            };
          }

          // Deterministic atomic rollback failure check before committing anything
          if (input.simulateFailureStage === 'SUPPLIER_CREATION_FAILED') {
            return {
              success: false,
              errorCode: 'SUPPLIER_CREATION_FAILED',
              messageAr:
                'تعذر إتمام إنشاء ملف المورد المرافق — تم التراجع الذري الكامل ولم يُنشأ أي سجل عميل أو مورد جزئي.',
            };
          }

          const relId = `PRL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
          const newSupplier = buildIndependentSupplierFromTravelAgencyPure({
            customer: newCustomer,
            existingSuppliers: draft.suppliers,
            relationshipId: relId,
            overrides: input.supplierOverrides,
            nowIso,
          });

          const supValidation = validateSupplierIdentityInputPure(newSupplier);
          if (!supValidation.valid) {
            return {
              success: false,
              errorCode: supValidation.errorCode || 'SUPPLIER_VALIDATION_ERROR',
              messageAr: supValidation.messageAr || 'بيانات المورد غير صالحة — تم التراجع الذري الكامل.',
            };
          }

          newCustomer.partnerRelationshipId = relId;
          newCustomer.linkedSupplierId = newSupplier.id;

          createdRelationship = createDualRolePartnerRelationshipPure({
            relationshipId: relId,
            customer: newCustomer,
            supplier: newSupplier,
            sharedIdentity,
            linkedMode: 'CREATED_TOGETHER',
            actorUserId: activeUser?.id ?? 'USR-01',
            actorName: activeUser?.fullName ?? 'النظام',
            nowIso,
            idempotencyKey: idemKey || undefined,
          });

          linkedSupplier = newSupplier;
          draft.customers.unshift(newCustomer);
          draft.suppliers.unshift(newSupplier);
          draft.partnerRelationships.unshift(createdRelationship);

          this.appendAudit(
            draft,
            'CREATE',
            'Customer',
            newCustomer.id,
            '—',
            `${newCustomer.tradeName} (Dual-Role Travel Agency)`,
            'إنشاء وكالة سفر كعميل مع تفعيل دور المورد في معاملة ذرية واحدة'
          );
          this.appendAudit(
            draft,
            'CREATE',
            'Supplier',
            newSupplier.id,
            '—',
            `${newSupplier.tradeName} (Linked to Customer ${newCustomer.code})`,
            'إنشاء ملف مورد مستقل ومرتبط بوكالة السفر في معاملة ذرية واحدة'
          );
          this.appendAudit(
            draft,
            'CREATE',
            'DualRolePartnerRelationship',
            createdRelationship.id,
            '—',
            `Customer ${newCustomer.code} <-> Supplier ${newSupplier.code} (CREATED_TOGETHER)`,
            `إنشاء شريك مزدوج الدور (عميل ومورد): ${newCustomer.tradeName}`
          );
        }
      } else {
        draft.customers.unshift(newCustomer);
        this.appendAudit(
          draft,
          'CREATE',
          'Customer',
          newCustomer.id,
          '—',
          `${newCustomer.fullName} (Limit: ${newCustomer.creditLimit} ${newCustomer.preferredCurrency})`,
          'إضافة عميل / وكالة أسفار جديدة'
        );
      }

      if (idemKey) {
        draft.idempotencyRegistry.unshift({
          idempotencyKey: idemKey,
          operationType: 'DUAL_ROLE_AGENCY_CREATE',
          payloadFingerprint: `${newCustomer.tradeName}|${wantsSupplier ? 'DUAL' : 'CUSTOMER_ONLY'}`,
          outcomeStatus: 'COMPLETED',
          outcomeLabelAr: 'تمت العملية',
          messageAr: wantsSupplier
            ? `تم إنشاء الشريك المزدوج (${newCustomer.tradeName}) بنجاح.`
            : `تم إنشاء العميل (${newCustomer.tradeName}) بنجاح.`,
          entityId: newCustomer.id,
          referenceNumber: newCustomer.code,
          createdAt: nowIso,
          replayedCount: 0,
          lastReplayedAt: null,
        });
      }

      await this.commitState(draft);

      return {
        success: true,
        replayed: false,
        messageAr: wantsSupplier
          ? `تم إنشاء وكالة السفر «${newCustomer.tradeName}» كعميل ومورد مرتبطين بنجاح مع فصل كامل للذمم المالية.`
          : `تم إنشاء «${newCustomer.tradeName}» في دليل العملاء بنجاح.`,
        customer: structuredClone(newCustomer),
        supplier: linkedSupplier ? structuredClone(linkedSupplier) : null,
        relationship: createdRelationship ? structuredClone(createdRelationship) : null,
      };
    });
  }

  /**
   * Activates the Supplier role for an existing unlinked TRAVEL_AGENCY customer atomically,
   * supporting duplicate candidate detection and optional linking to an existing supplier.
   */
  public async activateSupplierRoleForExistingCustomer(
    input: ActivateSupplierRoleInput
  ): Promise<ActivateSupplierRoleResult> {
    return this.allocationLock.runAtomically(async () => {
      const hasCustEdit = this.hasPermission([
        'CUSTOMERS_EDIT',
        'MANAGE_RESERVATIONS',
        'MANAGE_FINANCE',
        'MANAGE_MASTER_DATA',
      ]);
      const hasSupPerm = input.linkExistingSupplierId
        ? this.hasPermission(['SUPPLIERS_EDIT', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_CONTRACTS', 'MANAGE_MASTER_DATA'])
        : this.hasPermission(['SUPPLIERS_CREATE', 'MANAGE_SUPPLIER_REQUESTS', 'MANAGE_CONTRACTS', 'MANAGE_MASTER_DATA']);
      const hasRelPerm = this.hasPermission([
        'PARTNER_RELATIONSHIPS_MANAGE',
        'PARTY_RELATIONSHIP_MANAGE',
        'MANAGE_MASTER_DATA',
      ]);

      if (!hasCustEdit || !hasSupPerm || !hasRelPerm) {
        const msg =
          'رفض الصلاحية (RBAC): تفعيل دور المورد لوكالة سفر قائمة يتطلب صلاحيات تعديل العملاء وإنشاء/تعديل الموردين وإدارة روابط الشركاء المزدوجين.';
        await this.recordRejectedPartnerActionAudit(
          'DualRolePartnerRelationship',
          input.customerId,
          'SUPPLIER_ROLE_ACTIVATE',
          msg
        );
        return {
          success: false,
          errorCode: 'PERMISSION_DENIED',
          messageAr: msg,
        };
      }

      const idemKey = sanitizeOptionalString(input.idempotencyKey);
      const draft = structuredClone(this.state);
      if (!Array.isArray(draft.partnerRelationships)) {
        draft.partnerRelationships = [];
      }

      if (idemKey) {
        const existingIdem = draft.idempotencyRegistry.find(
          (r) => r.idempotencyKey === idemKey && r.operationType === 'SUPPLIER_ROLE_ACTIVATE'
        );
        if (existingIdem) {
          existingIdem.replayedCount = (existingIdem.replayedCount ?? 0) + 1;
          existingIdem.lastReplayedAt = new Date().toISOString();
          const cust = draft.customers.find((c) => c.id === input.customerId);
          const rel = draft.partnerRelationships.find((r) => r.id === existingIdem.entityId);
          const sup = rel ? draft.suppliers.find((s) => s.id === rel.supplierId) : undefined;
          await this.commitState(draft);
          return {
            success: true,
            replayed: true,
            messageAr: 'تم تفعيل دور المورد لهذه الوكالة مسبقاً — تم إرجاع الربط المعتمد دون تكرار.',
            customer: cust ? structuredClone(cust) : undefined,
            supplier: sup ? structuredClone(sup) : undefined,
            relationship: rel ? structuredClone(rel) : undefined,
          };
        }
      }

      const custIdx = draft.customers.findIndex((c) => c.id === input.customerId);
      if (custIdx < 0) {
        return {
          success: false,
          errorCode: 'CUSTOMER_NOT_FOUND',
          messageAr: 'العميل المستهدف غير موجود.',
        };
      }

      const customer = draft.customers[custIdx];
      if (customer.type !== 'TRAVEL_AGENCY') {
        return {
          success: false,
          errorCode: 'DUAL_ROLE_ONLY_FOR_TRAVEL_AGENCY',
          messageAr: 'لا يمكن تفعيل دور المورد إلا لعملاء من نوع «وكالة سفر» (TRAVEL_AGENCY).',
        };
      }

      if (
        typeof input.expectedCustomerVersion === 'number' &&
        (customer.version ?? 1) !== input.expectedCustomerVersion
      ) {
        return {
          success: false,
          errorCode: 'OCC_VERSION_CONFLICT',
          messageAr: 'تعارض في إصدار سجل العميل (OCC): يرجى تحديث البيانات والمحاولة مجدداً.',
        };
      }

      const existingRel = getDualRoleRelationshipForCustomerPure(draft, customer.id);
      if (existingRel || customer.linkedSupplierId) {
        return {
          success: false,
          errorCode: 'CUSTOMER_ALREADY_LINKED',
          messageAr: `الوكالة (${customer.tradeName}) مرتبطة بالفعل بملف مورد ولا يمكن إنشاء ارتباط مزدوج ثانٍ.`,
        };
      }

      const nowIso = new Date().toISOString();
      const activeUser = this.getActiveUser(draft);
      const sharedIdentity = extractSharedIdentityFromCustomerPure(customer);

      if (input.linkExistingSupplierId) {
        if (!input.confirmLinkExistingSupplier) {
          return {
            success: false,
            errorCode: 'EXPLICIT_CONFIRMATION_REQUIRED',
            messageAr: 'يتطلب ربط المورد القائم تأكيداً صريحاً من المستخدم.',
          };
        }

        const supIdx = draft.suppliers.findIndex((s) => s.id === input.linkExistingSupplierId);
        if (supIdx < 0) {
          return {
            success: false,
            errorCode: 'SUPPLIER_NOT_FOUND',
            messageAr: 'المورد المحدد غير موجود.',
          };
        }
        const supplier = draft.suppliers[supIdx];
        const supConflict = getDualRoleRelationshipForSupplierPure(draft, supplier.id);
        if (supConflict || supplier.linkedCustomerId) {
          return {
            success: false,
            errorCode: 'SUPPLIER_ALREADY_LINKED',
            messageAr: `المورد (${supplier.tradeName}) مرتبط بالفعل بوكالة عميل أخرى.`,
          };
        }

        const mergedIdentity = mergeSharedIdentitiesPure(
          sharedIdentity,
          extractSharedIdentityFromSupplierPure(supplier),
          'MERGE_NON_EMPTY_PREFER_CUSTOMER'
        );
        const relId = `PRL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;

        const updatedCustomer = applySharedIdentityToCustomerPure(customer, mergedIdentity);
        updatedCustomer.partnerRelationshipId = relId;
        updatedCustomer.linkedSupplierId = supplier.id;
        updatedCustomer.updatedAt = nowIso;
        updatedCustomer.version = (customer.version ?? 1) + 1;

        const updatedSupplier = applySharedIdentityToSupplierPure(supplier, mergedIdentity);
        updatedSupplier.partnerRelationshipId = relId;
        updatedSupplier.linkedCustomerId = customer.id;
        updatedSupplier.updatedAt = nowIso;
        updatedSupplier.version = (supplier.version ?? 1) + 1;

        const rel = createDualRolePartnerRelationshipPure({
          relationshipId: relId,
          customer: updatedCustomer,
          supplier: updatedSupplier,
          sharedIdentity: mergedIdentity,
          linkedMode: 'LINKED_EXISTING_SUPPLIER',
          actorUserId: activeUser?.id ?? 'USR-01',
          actorName: activeUser?.fullName ?? 'النظام',
          nowIso,
          idempotencyKey: idemKey || undefined,
        });

        draft.customers[custIdx] = updatedCustomer;
        draft.suppliers[supIdx] = updatedSupplier;
        draft.partnerRelationships.unshift(rel);

        if (idemKey) {
          draft.idempotencyRegistry.unshift({
            idempotencyKey: idemKey,
            operationType: 'SUPPLIER_ROLE_ACTIVATE',
            payloadFingerprint: `${customer.id}|LINK|${supplier.id}`,
            outcomeStatus: 'COMPLETED',
            outcomeLabelAr: 'تمت العملية',
            messageAr: `ربط الوكالة (${updatedCustomer.code}) بالمورد القائم (${updatedSupplier.code}).`,
            entityId: rel.id,
            referenceNumber: `${updatedCustomer.code}<->${updatedSupplier.code}`,
            createdAt: nowIso,
            replayedCount: 0,
            lastReplayedAt: null,
          });
        }

        this.appendAudit(
          draft,
          'CREATE',
          'DualRolePartnerRelationship',
          rel.id,
          `Customer ${customer.code} (Unlinked) | Supplier ${supplier.code} (Unlinked)`,
          `Customer ${updatedCustomer.code} <-> Supplier ${updatedSupplier.code} (LINKED_EXISTING_SUPPLIER)`,
          `تفعيل الدور المزدوج للوكالة (${updatedCustomer.tradeName}) عبر ربطها بالمورد القائم (${updatedSupplier.tradeName})`
        );

        await this.commitState(draft);
        return {
          success: true,
          replayed: false,
          messageAr: `تم ربط الوكالة «${updatedCustomer.tradeName}» بالمورد القائم «${updatedSupplier.tradeName}» بنجاح دون تكرار.`,
          customer: structuredClone(updatedCustomer),
          supplier: structuredClone(updatedSupplier),
          relationship: structuredClone(rel),
        };
      }

      const matches = findPotentialMatchingSuppliersPure(
        sharedIdentity,
        draft.suppliers,
        draft.partnerRelationships,
        customer.id
      );
      if (matches.length > 0 && !input.allowSeparateSupplierDespiteMatches) {
        return {
          success: false,
          requiresDuplicateResolution: true,
          errorCode: 'DUPLICATE_SUPPLIER_CANDIDATES_FOUND',
          messageAr:
            'وُجد مورد قائم واحد أو أكثر يطابق أو يشابه بيانات هذه الوكالة. اختر ربط المورد القائم أو أكّد إنشاء مورد مستقل.',
          duplicateCandidates: matches,
        };
      }

      if (input.simulateFailureStage === 'SUPPLIER_CREATION_FAILED') {
        return {
          success: false,
          errorCode: 'SUPPLIER_CREATION_FAILED',
          messageAr: 'فشل إنشاء ملف المورد — تم التراجع الذري الكامل ولم يتعدل ملف الوكالة.',
        };
      }

      const relId = `PRL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
      const newSupplier = buildIndependentSupplierFromTravelAgencyPure({
        customer,
        existingSuppliers: draft.suppliers,
        relationshipId: relId,
        overrides: input.supplierOverrides,
        nowIso,
      });

      const updatedCustomer: Customer = {
        ...customer,
        partnerRelationshipId: relId,
        linkedSupplierId: newSupplier.id,
        updatedAt: nowIso,
        version: (customer.version ?? 1) + 1,
      };

      const rel = createDualRolePartnerRelationshipPure({
        relationshipId: relId,
        customer: updatedCustomer,
        supplier: newSupplier,
        sharedIdentity,
        linkedMode: 'ACTIVATED_EXISTING_CUSTOMER',
        actorUserId: activeUser?.id ?? 'USR-01',
        actorName: activeUser?.fullName ?? 'النظام',
        nowIso,
        idempotencyKey: idemKey || undefined,
      });

      draft.customers[custIdx] = updatedCustomer;
      draft.suppliers.unshift(newSupplier);
      draft.partnerRelationships.unshift(rel);

      if (idemKey) {
        draft.idempotencyRegistry.unshift({
          idempotencyKey: idemKey,
          operationType: 'SUPPLIER_ROLE_ACTIVATE',
          payloadFingerprint: `${customer.id}|CREATE_SUPPLIER`,
          outcomeStatus: 'COMPLETED',
          outcomeLabelAr: 'تمت العملية',
          messageAr: `تفعيل دور المورد للوكالة (${updatedCustomer.code}) عبر إنشاء المورد (${newSupplier.code}).`,
          entityId: rel.id,
          referenceNumber: `${updatedCustomer.code}<->${newSupplier.code}`,
          createdAt: nowIso,
          replayedCount: 0,
          lastReplayedAt: null,
        });
      }

      this.appendAudit(
        draft,
        'CREATE',
        'Supplier',
        newSupplier.id,
        '—',
        `${newSupplier.tradeName} (Activated from Customer ${updatedCustomer.code})`,
        `إنشاء ملف مورد جديد ومستقل مالياً لتفعيل الدور المزدوج للوكالة (${updatedCustomer.tradeName})`
      );
      this.appendAudit(
        draft,
        'CREATE',
        'DualRolePartnerRelationship',
        rel.id,
        `Customer ${updatedCustomer.code} (Unlinked)`,
        `Customer ${updatedCustomer.code} <-> Supplier ${newSupplier.code} (ACTIVATED_EXISTING_CUSTOMER)`,
        `تفعيل دور المورد لوكالة السفر القائمة (${updatedCustomer.tradeName})`
      );

      await this.commitState(draft);
      return {
        success: true,
        replayed: false,
        messageAr: `تم تفعيل دور المورد للوكالة «${updatedCustomer.tradeName}» بملف مورد مستقل (${newSupplier.code}) بنجاح.`,
        customer: structuredClone(updatedCustomer),
        supplier: structuredClone(newSupplier),
        relationship: structuredClone(rel),
      };
    });
  }

  /**
   * Links an existing TRAVEL_AGENCY Customer to an existing Supplier after explicit confirmation,
   * preventing conflicting 1:N links while keeping all historical IDs and financial ledgers independent.
   */
  public async linkExistingSupplierToCustomer(
    input: LinkExistingSupplierInput
  ): Promise<LinkExistingSupplierResult> {
    return this.allocationLock.runAtomically(async () => {
      const hasCustEdit = this.hasPermission([
        'CUSTOMERS_EDIT',
        'MANAGE_RESERVATIONS',
        'MANAGE_FINANCE',
        'MANAGE_MASTER_DATA',
      ]);
      const hasSupEdit = this.hasPermission([
        'SUPPLIERS_EDIT',
        'MANAGE_SUPPLIER_REQUESTS',
        'MANAGE_CONTRACTS',
        'MANAGE_MASTER_DATA',
      ]);
      const hasRelPerm = this.hasPermission([
        'PARTNER_RELATIONSHIPS_MANAGE',
        'PARTY_RELATIONSHIP_MANAGE',
        'MANAGE_MASTER_DATA',
      ]);

      if (!hasCustEdit || !hasSupEdit || !hasRelPerm) {
        const msg =
          'رفض الصلاحية (RBAC): ربط وكالة سفر بمورد قائم يتطلب صلاحيات تعديل العملاء والموردين وإدارة روابط الشركاء.';
        await this.recordRejectedPartnerActionAudit(
          'DualRolePartnerRelationship',
          `${input.customerId}<->${input.supplierId}`,
          'SUPPLIER_PARTNER_LINK',
          msg
        );
        return {
          success: false,
          errorCode: 'PERMISSION_DENIED',
          messageAr: msg,
        };
      }

      if (!input.explicitConfirmation) {
        return {
          success: false,
          errorCode: 'EXPLICIT_CONFIRMATION_REQUIRED',
          messageAr: 'لا يُسمح بالربط التلقائي: يجب تأكيد المستخدم صراحةً لربط الوكالة بالمورد القائم.',
        };
      }

      const idemKey = sanitizeOptionalString(input.idempotencyKey);
      const draft = structuredClone(this.state);
      if (!Array.isArray(draft.partnerRelationships)) {
        draft.partnerRelationships = [];
      }

      if (idemKey) {
        const existingIdem = draft.idempotencyRegistry.find(
          (r) => r.idempotencyKey === idemKey && r.operationType === 'SUPPLIER_PARTNER_LINK'
        );
        if (existingIdem) {
          existingIdem.replayedCount = (existingIdem.replayedCount ?? 0) + 1;
          existingIdem.lastReplayedAt = new Date().toISOString();
          const rel = draft.partnerRelationships.find((r) => r.id === existingIdem.entityId);
          const cust = rel ? draft.customers.find((c) => c.id === rel.customerId) : undefined;
          const sup = rel ? draft.suppliers.find((s) => s.id === rel.supplierId) : undefined;
          await this.commitState(draft);
          return {
            success: true,
            replayed: true,
            messageAr: 'تم تنفيذ عملية الربط هذه مسبقاً — تم إرجاع العلاقة المعتمدة.',
            customer: cust ? structuredClone(cust) : undefined,
            supplier: sup ? structuredClone(sup) : undefined,
            relationship: rel ? structuredClone(rel) : undefined,
          };
        }
      }

      const custIdx = draft.customers.findIndex((c) => c.id === input.customerId);
      if (custIdx < 0) {
        return { success: false, errorCode: 'CUSTOMER_NOT_FOUND', messageAr: 'سجل العميل غير موجود.' };
      }
      const supIdx = draft.suppliers.findIndex((s) => s.id === input.supplierId);
      if (supIdx < 0) {
        return { success: false, errorCode: 'SUPPLIER_NOT_FOUND', messageAr: 'سجل المورد غير موجود.' };
      }

      const customer = draft.customers[custIdx];
      const supplier = draft.suppliers[supIdx];

      if (customer.type !== 'TRAVEL_AGENCY') {
        return {
          success: false,
          errorCode: 'DUAL_ROLE_ONLY_FOR_TRAVEL_AGENCY',
          messageAr: 'الربط بدور المورد مخصص لوكالات السفر فقط (TRAVEL_AGENCY).',
        };
      }

      if (
        typeof input.expectedCustomerVersion === 'number' &&
        (customer.version ?? 1) !== input.expectedCustomerVersion
      ) {
        return {
          success: false,
          errorCode: 'OCC_VERSION_CONFLICT',
          messageAr: 'تعارض في إصدار ملف العميل (OCC).',
        };
      }
      if (
        typeof input.expectedSupplierVersion === 'number' &&
        (supplier.version ?? 1) !== input.expectedSupplierVersion
      ) {
        return {
          success: false,
          errorCode: 'OCC_VERSION_CONFLICT',
          messageAr: 'تعارض في إصدار ملف المورد (OCC).',
        };
      }

      const existingCustRel = getDualRoleRelationshipForCustomerPure(draft, customer.id);
      if (existingCustRel || customer.linkedSupplierId) {
        return {
          success: false,
          errorCode: 'CUSTOMER_ALREADY_LINKED',
          messageAr: `الوكالة (${customer.tradeName}) مرتبطة بالفعل بمورد آخر ولا يمكن ربطها بأكثر من مورد.`,
        };
      }

      const existingSupRel = getDualRoleRelationshipForSupplierPure(draft, supplier.id);
      if (existingSupRel || supplier.linkedCustomerId) {
        return {
          success: false,
          errorCode: 'SUPPLIER_ALREADY_LINKED',
          messageAr: `المورد (${supplier.tradeName}) مرتبط بالفعل بوكالة عميل أخرى ولا يمكن ربط مورد واحد بأكثر من عميل.`,
        };
      }

      const nowIso = new Date().toISOString();
      const activeUser = this.getActiveUser(draft);
      const mergedIdentity = mergeSharedIdentitiesPure(
        extractSharedIdentityFromCustomerPure(customer),
        extractSharedIdentityFromSupplierPure(supplier),
        input.identitySourcePreference ?? 'MERGE_NON_EMPTY_PREFER_CUSTOMER'
      );

      const relId = `PRL-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
      const updatedCustomer = applySharedIdentityToCustomerPure(customer, mergedIdentity);
      updatedCustomer.partnerRelationshipId = relId;
      updatedCustomer.linkedSupplierId = supplier.id;
      updatedCustomer.updatedAt = nowIso;
      updatedCustomer.version = (customer.version ?? 1) + 1;

      const updatedSupplier = applySharedIdentityToSupplierPure(supplier, mergedIdentity);
      updatedSupplier.partnerRelationshipId = relId;
      updatedSupplier.linkedCustomerId = customer.id;
      updatedSupplier.updatedAt = nowIso;
      updatedSupplier.version = (supplier.version ?? 1) + 1;

      const rel = createDualRolePartnerRelationshipPure({
        relationshipId: relId,
        customer: updatedCustomer,
        supplier: updatedSupplier,
        sharedIdentity: mergedIdentity,
        linkedMode: 'LINKED_EXISTING_SUPPLIER',
        actorUserId: activeUser?.id ?? 'USR-01',
        actorName: activeUser?.fullName ?? 'النظام',
        nowIso,
        idempotencyKey: idemKey || undefined,
      });

      draft.customers[custIdx] = updatedCustomer;
      draft.suppliers[supIdx] = updatedSupplier;
      draft.partnerRelationships.unshift(rel);

      if (idemKey) {
        draft.idempotencyRegistry.unshift({
          idempotencyKey: idemKey,
          operationType: 'SUPPLIER_PARTNER_LINK',
          payloadFingerprint: `${customer.id}<->${supplier.id}`,
          outcomeStatus: 'COMPLETED',
          outcomeLabelAr: 'تمت العملية',
          messageAr: `ربط الوكالة (${updatedCustomer.code}) بالمورد (${updatedSupplier.code}).`,
          entityId: rel.id,
          referenceNumber: `${updatedCustomer.code}<->${updatedSupplier.code}`,
          createdAt: nowIso,
          replayedCount: 0,
          lastReplayedAt: null,
        });
      }

      this.appendAudit(
        draft,
        'CREATE',
        'DualRolePartnerRelationship',
        rel.id,
        `Unlinked (${customer.code}, ${supplier.code})`,
        `Linked (${updatedCustomer.code} <-> ${updatedSupplier.code})`,
        `ربط وكالة السفر القائمة (${updatedCustomer.tradeName}) بالمورد القائم (${updatedSupplier.tradeName}) بعد تأكيد المستخدم الصريح`
      );

      await this.commitState(draft);

      return {
        success: true,
        replayed: false,
        messageAr: `تم ربط الوكالة «${updatedCustomer.tradeName}» بالمورد «${updatedSupplier.tradeName}» بنجاح مع بقاء الذمم المالية مستقلة تماماً.`,
        customer: structuredClone(updatedCustomer),
        supplier: structuredClone(updatedSupplier),
        relationship: structuredClone(rel),
      };
    });
  }

  // ============================================================================
  // CUSTOMER RESERVATIONS & ATOMIC INVENTORY ALLOCATION (Section 8, 9 & Command 26 P1-A)
  // ============================================================================

  /**
   * COMMAND 26 (P1-A) — Read-only pre-flight preview for Multi-Room & Multi-Guest Reservation Creation.
   * Validates occupancy, guests, multi-room night-by-night inventory, contract tax policy,
   * documented FX, and exact pricing without mutating state.
   */
  public previewCustomerReservationCreation(
    input: CreateReservationInput,
    asOfDateIso: string = getCurrentLocalIsoDate()
  ): ReservationCreationPreview {
    return previewCustomerReservationCreationPure({
      state: this.state,
      input,
      asOfDateIso,
    });
  }

  public async createCustomerReservation(
    input: CreateReservationInput,
    nowIso: string = new Date().toISOString()
  ): Promise<{
    success: boolean;
    messageAr: string;
    reservation?: CustomerReservation;
    outcomeStatus?: TransactionOutcomeStatus;
    outcomeLabelAr?: TransactionOutcomeLabelAr;
    idempotencyKey?: string;
    rolledBack?: boolean;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return {
          success: false,
          messageAr: auth.messageAr,
          outcomeStatus: 'FAILED',
          rolledBack: true,
        };
      }
      if (input.initialPayment) {
        const payAuth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
        if (!payAuth.allowed) {
          return {
            success: false,
            messageAr: payAuth.messageAr,
            outcomeStatus: 'FAILED',
            rolledBack: true,
          };
        }
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = createCustomerReservationTransactional({
        state: this.state,
        input,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        nowIso,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED' && tx.result.data) {
          syncReservationCommissionsInDraftPure({
            draft: tx.committedState,
            reservationId: tx.result.data.id,
            event: 'RESERVATION_CREATED',
            performedByUserId: activeUser.id,
            performedBy: activeUser.fullName,
            nowIso,
          });
        }
        await this.commitState(tx.committedState);
      }

      return {
        success: tx.result.success,
        messageAr: tx.result.messageAr,
        reservation: tx.result.data,
        outcomeStatus: tx.result.outcomeStatus,
        outcomeLabelAr: tx.result.outcomeLabelAr,
        idempotencyKey: tx.result.idempotencyKey,
        rolledBack: tx.result.rolledBack,
      };
    });
  }

  /**
   * COMMAND 24 (P0-B) — Read-only pre-flight preview for a Reservation Amendment.
   * Calculates exact nights/rooms/inventory/financial deltas without mutating state.
   */
  public previewCustomerReservationAmendment(
    input: ReservationAmendmentInput
  ): ReservationAmendmentPreview {
    return previewCustomerReservationAmendmentPure({
      state: this.state,
      input,
      nowIso: new Date().toISOString(),
    });
  }

  /**
   * COMMAND 24 (P0-B) — Atomic, RBAC-protected, OCC & Idempotency-enforced Reservation Amendment.
   * Preserves historical payments, receipts, selected supplier identity, and cross-currency separation.
   */
  public async amendCustomerReservation(input: ReservationAmendmentInput): Promise<{
    success: boolean;
    messageAr: string;
    reservation?: CustomerReservation;
    preview?: ReservationAmendmentPreview;
    outcomeStatus?: TransactionOutcomeStatus;
    outcomeLabelAr?: TransactionOutcomeLabelAr;
    idempotencyKey?: string;
    newVersion?: number;
    rolledBack?: boolean;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return {
          success: false,
          messageAr: auth.messageAr,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          rolledBack: true,
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = amendCustomerReservationTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        const nextState: IrmDatabaseSnapshot = {
          ...this.state,
          ...tx.committedState,
        };
        if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED') {
          syncReservationCommissionsInDraftPure({
            draft: nextState,
            reservationId: input.reservationId,
            event: 'RESERVATION_AMENDED',
            performedByUserId: activeUser.id,
            performedBy: activeUser.fullName,
            nowIso: new Date().toISOString(),
          });
        }
        this.state = nextState;
        await this.commitState(this.state);
      }

      return {
        success: tx.result.success,
        messageAr: tx.result.messageAr,
        reservation: tx.result.data?.reservation
          ? structuredClone(tx.result.data.reservation)
          : undefined,
        preview: tx.result.data?.preview,
        outcomeStatus: tx.result.outcomeStatus,
        outcomeLabelAr: tx.result.outcomeLabelAr,
        idempotencyKey: tx.result.idempotencyKey,
        newVersion: tx.result.newVersion,
        rolledBack: tx.result.rolledBack,
      };
    });
  }

  /**
   * COMMAND 29 (P1-D) — Safe Post-Creation Guest List Completion & Room Assignment.
   * RBAC + Atomic Lock + OCC + Idempotency. Never touches inventory, prices, dates, or payments.
   */
  public async updateReservationGuests(input: UpdateReservationGuestsInput): Promise<{
    success: boolean;
    messageAr: string;
    reservation?: CustomerReservation;
    outcomeStatus?: TransactionOutcomeStatus;
    outcomeLabelAr?: TransactionOutcomeLabelAr;
    idempotencyKey?: string;
    newVersion?: number;
    rolledBack?: boolean;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return {
          success: false,
          messageAr: auth.messageAr,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          rolledBack: true,
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = updateReservationGuestsTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return {
        success: tx.result.success,
        messageAr: tx.result.messageAr,
        reservation: tx.result.data ? structuredClone(tx.result.data) : undefined,
        outcomeStatus: tx.result.outcomeStatus,
        outcomeLabelAr: tx.result.outcomeLabelAr,
        idempotencyKey: tx.result.idempotencyKey,
        newVersion: tx.result.newVersion,
        rolledBack: tx.result.rolledBack,
      };
    });
  }

  public async transitionCustomerReservationStatus(params: {
    reservationId: string;
    newStatus: BookingStatus;
    reason: string;
    supplierConfirmationNumber?: string;
    creditOverrideApprovalId?: string;
    idempotencyKey?: string;
    expectedReservationVersion?: number;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<{
    success: boolean;
    messageAr: string;
    outcomeStatus?: TransactionOutcomeStatus;
    outcomeLabelAr?: TransactionOutcomeLabelAr;
    idempotencyKey?: string;
    newVersion?: number;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return {
          success: false,
          messageAr: auth.messageAr,
          outcomeStatus: 'FAILED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);

      if (params.newStatus === 'CONFIRMED') {
        const idemKey =
          params.idempotencyKey?.trim() ||
          `IDEMP-CONFIRM-${params.reservationId}-${(params.supplierConfirmationNumber || 'HCN').trim()}`;
        const tx = confirmReservationFromContractTransactional({
          state: this.state,
          reservationId: params.reservationId,
          supplierConfirmationNumber: params.supplierConfirmationNumber || '',
          reason: params.reason,
          idempotencyKey: idemKey,
          expectedReservationVersion: params.expectedReservationVersion,
          creditOverrideApprovalId: params.creditOverrideApprovalId,
          performedBy: activeUser.fullName,
          nowIso: new Date().toISOString(),
          simulatedFailure: params.simulatedFailure,
        });

        if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
          const nextState: IrmDatabaseSnapshot = {
            ...this.state,
            ...tx.committedState,
          };
          if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED') {
            syncReservationCommissionsInDraftPure({
              draft: nextState,
              reservationId: params.reservationId,
              event: 'RESERVATION_STATUS_UPDATED',
              performedByUserId: activeUser.id,
              performedBy: activeUser.fullName,
              nowIso: new Date().toISOString(),
            });
          }
          this.state = nextState;
          await this.commitState(this.state);
        }

        return {
          success: tx.result.success,
          messageAr: tx.result.messageAr,
          outcomeStatus: tx.result.outcomeStatus,
          outcomeLabelAr: tx.result.outcomeLabelAr,
          idempotencyKey: tx.result.idempotencyKey,
          newVersion: tx.result.newVersion,
        };
      }

      const existingRes = this.state.reservations.find((r) => r.id === params.reservationId);
      if (params.newStatus === 'CANCELLED' && existingRes?.status === 'CONFIRMED') {
        const idemKey =
          params.idempotencyKey?.trim() ||
          `IDEMP-CANCEL-CONFIRMED-${params.reservationId}-${params.reason.trim().slice(0, 16)}`;
        const tx = cancelConfirmedReservationPreservingHistoryTransactional({
          state: this.state,
          reservationId: params.reservationId,
          reason: params.reason,
          idempotencyKey: idemKey,
          expectedReservationVersion: params.expectedReservationVersion,
          performedBy: activeUser.fullName,
          nowIso: new Date().toISOString(),
          simulatedFailure: params.simulatedFailure,
        });
        if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
          const nextState: IrmDatabaseSnapshot = {
            ...this.state,
            ...tx.committedState,
          };
          if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED') {
            syncReservationCommissionsInDraftPure({
              draft: nextState,
              reservationId: params.reservationId,
              event: 'RESERVATION_CANCELLED',
              performedByUserId: activeUser.id,
              performedBy: activeUser.fullName,
              nowIso: new Date().toISOString(),
            });
          }
          this.state = nextState;
          await this.commitState(this.state);
        }
        return {
          success: tx.result.success,
          messageAr: tx.result.messageAr,
          outcomeStatus: tx.result.outcomeStatus,
          outcomeLabelAr: tx.result.outcomeLabelAr,
          idempotencyKey: tx.result.idempotencyKey,
          newVersion: tx.result.newVersion,
        };
      }

      const opType: SensitiveOperationType =
        params.newStatus === 'CANCELLED' ? 'RELEASE_INVENTORY' : 'ALLOCATE_INVENTORY';
      const fingerprint = computeOperationFingerprint(opType, {
        reservationId: params.reservationId,
        newStatus: params.newStatus,
        reason: params.reason.trim(),
        creditOverrideApprovalId: params.creditOverrideApprovalId ?? null,
      });
      const idemKey =
        params.idempotencyKey?.trim() ||
        `IDEMP-STATUS-${params.reservationId}-${params.newStatus}-${params.reason.trim().slice(0, 16)}`;

      const tx = executeTransactionalUnitOfWork({
        initialState: this.state,
        idempotencyKey: idemKey,
        operationType: opType,
        payloadFingerprint: fingerprint,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
        mutateDraft: (draft) => {
          const draftUser = this.requireAuthenticatedUser(draft);
          const nowIso = new Date().toISOString();
          const todayIso = nowIso.slice(0, 10);
          const res = draft.reservations.find((r) => r.id === params.reservationId);
          if (!res) {
            return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: الحجز غير موجود.' };
          }

          const currentVer = res.version ?? 1;
          const occ = verifyOptimisticConcurrencyVersion({
            entityNameAr: 'حجز العميل',
            entityId: res.reservationNumber,
            currentVersion: currentVer,
            expectedVersion: params.expectedReservationVersion,
          });
          if (!occ.valid) {
            return {
              outcomeStatus: 'CONFLICT',
              messageAr: occ.reasonAr!,
              entityId: res.id,
              referenceNumber: res.reservationNumber,
            };
          }

          const check = canTransitionCustomerStatus(
            res.status,
            params.newStatus,
            Boolean(params.reason.trim())
          );
          if (!check.allowed) {
            return {
              outcomeStatus: 'CONFLICT',
              messageAr: `يوجد تعارض: ${check.reasonAr ?? 'انتقال الحالة غير مسموح.'}`,
            };
          }

          const prevStatus = res.status;

          // COMMAND 28: Enforce customer credit limit & post invoice when activating REQUEST/EXPIRED -> TENTATIVE
          if (params.newStatus === 'TENTATIVE') {
            const hasCustomerInvoiceTx = draft.customerTransactions.some(
              (txItem) => txItem.reservationId === res.id && txItem.type === 'BOOKING_INVOICE'
            );
            const hasActiveCxlCreditNote = draft.customerTransactions.some(
              (txItem) =>
                txItem.reservationId === res.id &&
                txItem.type === 'CREDIT_NOTE' &&
                txItem.referenceNumber.startsWith('CXL-')
            );
            const cust = draft.customers.find((c) => c.id === res.customerId);
            if (cust && (!hasCustomerInvoiceTx || hasActiveCxlCreditNote)) {
              const creditCheck = evaluateCustomerCreditOperationPure({
                customer: cust,
                currency: res.currency,
                operationType: 'ACTIVATE_RESERVATION',
                targetReservationId: res.id,
                additionalObligationAmount: res.totalSellAmount,
                customerTransactions: draft.customerTransactions,
                reservations: draft.reservations,
                creditOverrideApprovals: draft.creditOverrideApprovals,
                creditOverrideApprovalId: params.creditOverrideApprovalId,
                asOfIso: todayIso,
              });
              if (!creditCheck.allowed) {
                return {
                  outcomeStatus: 'CONFLICT',
                  messageAr: creditCheck.messageAr,
                  entityId: res.id,
                  referenceNumber: res.reservationNumber,
                };
              }
              if (creditCheck.matchedApprovalId) {
                const approval = (draft.creditOverrideApprovals ?? []).find(
                  (a) => a.id === creditCheck.matchedApprovalId
                );
                if (approval) {
                  approval.status = 'CONSUMED';
                  approval.consumedAt = nowIso;
                  approval.consumedByOperationId = res.id;
                  approval.version = (approval.version ?? 1) + 1;
                }
              }
            }
            if (!hasCustomerInvoiceTx) {
              draft.customerTransactions.push({
                id: `CTX-TNT-${res.id}-${currentVer}`,
                customerId: res.customerId,
                date: todayIso,
                referenceNumber: res.reservationNumber,
                type: 'BOOKING_INVOICE',
                description: `استحقاق حجز مبدئي (${res.reservationNumber}) — ${res.nightsCount} ليالٍ`,
                debit: res.totalSellAmount,
                credit: 0,
                currency: res.currency,
                exchangeRateToSAR: res.exchangeRateToSAR,
                reservationId: res.id,
              });
            }
            const hasSupplierChargeTx = draft.supplierTransactions.some(
              (txItem) => txItem.reservationId === res.id && txItem.type === 'SUPPLY_CHARGE'
            );
            if (!hasSupplierChargeTx) {
              draft.supplierTransactions.push({
                id: `STX-TNT-${res.id}-${currentVer}`,
                supplierId: res.supplierId,
                date: todayIso,
                referenceNumber: res.reservationNumber,
                type: 'SUPPLY_CHARGE',
                description: `استحقاق توريد حجز مبدئي (${res.reservationNumber})`,
                debit: 0,
                credit: res.totalSupplyCost,
                currency: res.currency,
                exchangeRateToSAR: res.exchangeRateToSAR,
                reservationId: res.id,
              });
            }
          }

          res.status = params.newStatus;
          res.version = currentVer + 1;
          if (params.supplierConfirmationNumber?.trim()) {
            res.supplierConfirmationNumber = params.supplierConfirmationNumber.trim();
          }

          draft.statusHistory.unshift({
            id: `HIST-${Date.now()}`,
            reservationId: res.id,
            entityType: 'CUSTOMER_RESERVATION',
            previousStatus: prevStatus,
            newStatus: params.newStatus,
            changedAt: nowIso,
            changedBy: draftUser.fullName,
            reason: params.reason.trim() || `تغيير حالة الحجز من ${prevStatus} إلى ${params.newStatus}`,
            supportingDocId: null,
          });

          if (res.supplyType === 'CONTRACT' && res.contractId && params.newStatus === 'CANCELLED') {
            const stayNights = enumerateStayNights(res.checkIn, res.checkOut);
            for (const rm of res.rooms) {
              for (const nightDate of stayNights) {
                draft.inventoryLedger.unshift({
                  id: `INV-L-REL-${Date.now()}-${rm.id}-${nightDate}`,
                  contractId: res.contractId,
                  hotelId: res.hotelId,
                  roomTypeId: rm.roomTypeId,
                  nightDate,
                  movementType: 'RELEASE_CANCEL',
                  quantityDelta: rm.roomsCount,
                  referenceReservationId: res.id,
                  reason: `إعادة المخزون بعد إلغاء الحجز ${res.reservationNumber}: ${params.reason}`,
                  performedBy: draftUser.fullName,
                  createdAt: nowIso,
                });
              }
            }
          }

          // COMMAND 28: Release customer credit exposure when an invoiced TENTATIVE reservation is CANCELLED/REJECTED/EXPIRED
          if (
            params.newStatus === 'CANCELLED' ||
            params.newStatus === 'REJECTED' ||
            params.newStatus === 'EXPIRED'
          ) {
            const invoiceTxs = draft.customerTransactions.filter(
              (t) => t.reservationId === res.id && t.type === 'BOOKING_INVOICE'
            );
            const alreadyCancelledCreditNote = draft.customerTransactions.some(
              (t) =>
                t.reservationId === res.id &&
                t.type === 'CREDIT_NOTE' &&
                t.referenceNumber.startsWith('CXL-')
            );
            if (invoiceTxs.length > 0 && !alreadyCancelledCreditNote) {
              const netInvoicedCents = draft.customerTransactions
                .filter(
                  (t) =>
                    t.reservationId === res.id &&
                    (t.type === 'BOOKING_INVOICE' || t.type === 'ADJUSTMENT' || t.type === 'CREDIT_NOTE')
                )
                .reduce((sum, t) => sum + toCents(t.debit) - toCents(t.credit), 0);
              if (netInvoicedCents > 0) {
                draft.customerTransactions.push({
                  id: `CTX-CXL-${res.id}-v${res.version}`,
                  customerId: res.customerId,
                  date: todayIso,
                  referenceNumber: `CXL-${res.reservationNumber}`,
                  type: 'CREDIT_NOTE',
                  description: `إشعار دائن إلغاء/إنهاء حجز (${res.reservationNumber}): ${params.reason.trim()}`,
                  debit: 0,
                  credit: fromCents(netInvoicedCents),
                  currency: res.currency,
                  exchangeRateToSAR: res.exchangeRateToSAR,
                  reservationId: res.id,
                });
              }
            }
            const supplyTxs = draft.supplierTransactions.filter(
              (t) => t.reservationId === res.id && t.type === 'SUPPLY_CHARGE'
            );
            const alreadyReversedSupply = draft.supplierTransactions.some(
              (t) =>
                t.reservationId === res.id &&
                t.type === 'REVERSAL' &&
                t.referenceNumber.startsWith('CXL-')
            );
            if (supplyTxs.length > 0 && !alreadyReversedSupply) {
              const netSupplyCents = draft.supplierTransactions
                .filter(
                  (t) =>
                    t.reservationId === res.id &&
                    (t.type === 'SUPPLY_CHARGE' || t.type === 'ADJUSTMENT' || t.type === 'CREDIT_NOTE' || t.type === 'REVERSAL')
                )
                .reduce((sum, t) => sum + toCents(t.credit) - toCents(t.debit), 0);
              if (netSupplyCents > 0) {
                draft.supplierTransactions.push({
                  id: `STX-CXL-${res.id}-v${res.version}`,
                  supplierId: res.supplierId,
                  date: todayIso,
                  referenceNumber: `CXL-${res.reservationNumber}`,
                  type: 'REVERSAL',
                  description: `عكس تكلفة توريد حجز ملغى/منتهي (${res.reservationNumber})`,
                  debit: fromCents(netSupplyCents),
                  credit: 0,
                  currency: res.currency,
                  exchangeRateToSAR: res.exchangeRateToSAR,
                  reservationId: res.id,
                });
              }
            }
            res.remainingBalance = 0;
          }

          return {
            outcomeStatus: 'COMPLETED',
            messageAr: `تمت العملية: تم تحديث حالة الحجز ${res.reservationNumber} من (${prevStatus}) إلى (${params.newStatus}) ضمن معاملة ذرية (v${res.version}).`,
            entityId: res.id,
            referenceNumber: res.reservationNumber,
            newVersion: res.version,
            auditEntry: {
              userId: draftUser.id,
              userName: draftUser.fullName,
              actionType: 'STATUS_CHANGE',
              entityName: 'CustomerReservation',
              entityId: res.id,
              previousValue: `${prevStatus} (v${currentVer})`,
              newValue: `${params.newStatus} (v${res.version})`,
              reason: params.reason.trim() || 'تحديث حالة حجز العميل',
            },
          };
        },
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED') {
          const activeUser = this.requireAuthenticatedUser(tx.committedState);
          syncReservationCommissionsInDraftPure({
            draft: tx.committedState,
            reservationId: params.reservationId,
            event:
              params.newStatus === 'CANCELLED'
                ? 'RESERVATION_CANCELLED'
                : params.newStatus === 'NO_SHOW'
                  ? 'RESERVATION_NO_SHOW'
                  : params.newStatus === 'COMPLETED'
                    ? 'CHECKOUT_COMPLETED'
                    : 'RESERVATION_STATUS_UPDATED',
            performedByUserId: activeUser.id,
            performedBy: activeUser.fullName,
            nowIso: new Date().toISOString(),
          });
        }
        await this.commitState(tx.committedState);
      }

      return {
        success: tx.result.success,
        messageAr: tx.result.messageAr,
        outcomeStatus: tx.result.outcomeStatus,
        outcomeLabelAr: tx.result.outcomeLabelAr,
        idempotencyKey: tx.result.idempotencyKey,
        newVersion: tx.result.newVersion,
      };
    });
  }

  public async updateOperationalStatus(reservationId: string, operationalStatus: OperationalStatus): Promise<void> {
    const auth = this.checkPermission(['MANAGE_RESERVATIONS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }
    if (operationalStatus === 'NO_SHOW') {
      throw new Error(
        'لا يُسمح بتسجيل عدم الحضور (No-Show) عبر التغيير المباشر للحالة التشغيلية. يجب استخدام معاملة تسجيل عدم الحضور الموثقة (executeReservationCancellationOrNoShow) لتطبيق سياسة الغرامة وتسوية التزامات العميل والمورد.'
      );
    }
    const draft = structuredClone(this.state);
    const activeUser = this.requireAuthenticatedUser(draft);
    const res = draft.reservations.find((r) => r.id === reservationId);
    if (!res) return;
    const prev = res.operationalStatus;
    res.operationalStatus = operationalStatus;
    if (operationalStatus === 'CHECKED_OUT') {
      res.status = 'COMPLETED';
    }
    this.appendAudit(
      draft,
      'STATUS_CHANGE',
      'OperationalStatus',
      res.id,
      prev,
      operationalStatus,
      'تحديث حالة الإقامة الفندقية اليومية'
    );
    syncReservationCommissionsInDraftPure({
      draft,
      reservationId: res.id,
      event: operationalStatus === 'CHECKED_OUT' ? 'CHECKOUT_COMPLETED' : 'RESERVATION_STATUS_UPDATED',
      performedByUserId: activeUser.id,
      performedBy: activeUser.fullName,
      nowIso: new Date().toISOString(),
    });
    await this.commitState(draft);
  }

  public async updateSupplierRequestStatus(params: {
    requestId: string;
    newStatus: SupplierBookingStatus;
    supplierQuotedTotal?: number;
    supplierConfirmationNumber?: string;
    tentativeExpiresAt?: string;
    supplierResponseNotes: string;
    syncCustomerToTentativeOrConfirmed?: boolean;
    creditOverrideApprovalId?: string;
  }): Promise<{ success: boolean; messageAr: string }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_SUPPLIER_REQUESTS', 'MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return { success: false, messageAr: auth.messageAr };
      }

      const draft = structuredClone(this.state);
      const activeUser = this.requireAuthenticatedUser(draft);
      const req = draft.supplierRequests.find((r) => r.id === params.requestId);
      if (!req) {
        return { success: false, messageAr: 'طلب المورد غير موجود.' };
      }

      const check = canTransitionSupplierStatus(req.status, params.newStatus);
      if (!check.allowed) {
        return { success: false, messageAr: check.reasonAr ?? 'انتقال الحالة غير مسموح.' };
      }

      const nowIso = new Date().toISOString();
      const todayIso = nowIso.slice(0, 10);
      const prevStatus = req.status;
      req.status = params.newStatus;
      req.respondedAt = nowIso;
      if (typeof params.supplierQuotedTotal === 'number' && params.supplierQuotedTotal > 0) {
        req.supplierQuotedTotal = params.supplierQuotedTotal;
        req.priceVariance = fromCents(toCents(params.supplierQuotedTotal) - toCents(req.customerTargetCost));
      }
      if (params.supplierConfirmationNumber?.trim()) {
        req.supplierConfirmationNumber = params.supplierConfirmationNumber.trim();
      }
      if (params.tentativeExpiresAt) {
        req.tentativeExpiresAt = params.tentativeExpiresAt;
      }
      if (params.supplierResponseNotes.trim()) {
        req.supplierResponseNotes = params.supplierResponseNotes.trim();
      }

      draft.statusHistory.unshift({
        id: `HIST-SUP-${Date.now()}`,
        reservationId: req.customerReservationId,
        entityType: 'SUPPLIER_REQUEST',
        previousStatus: prevStatus,
        newStatus: params.newStatus,
        changedAt: nowIso,
        changedBy: activeUser.fullName,
        reason: params.supplierResponseNotes || 'تحديث رد المورد',
        supportingDocId: null,
      });

      // CRITICAL (Order 02 Section 6): Never overwrite totalSellAmount or sellRatePerNight
      if (params.syncCustomerToTentativeOrConfirmed) {
        const linkedRes = draft.reservations.find((r) => r.id === req.customerReservationId);
        if (linkedRes && (params.newStatus === 'TENTATIVE' || params.newStatus === 'CONFIRMED')) {
          const hasCustomerInvoiceTx = draft.customerTransactions.some(
            (txItem) => txItem.reservationId === linkedRes.id && txItem.type === 'BOOKING_INVOICE'
          );
          const cust = draft.customers.find((c) => c.id === linkedRes.customerId);
          if (cust && !hasCustomerInvoiceTx) {
            const creditCheck = evaluateCustomerCreditOperationPure({
              customer: cust,
              currency: linkedRes.currency,
              operationType: 'ACTIVATE_RESERVATION',
              targetReservationId: linkedRes.id,
              additionalObligationAmount: linkedRes.totalSellAmount,
              customerTransactions: draft.customerTransactions,
              reservations: draft.reservations,
              creditOverrideApprovals: draft.creditOverrideApprovals,
              creditOverrideApprovalId: params.creditOverrideApprovalId,
              asOfIso: todayIso,
            });
            if (!creditCheck.allowed) {
              return {
                success: false,
                messageAr: creditCheck.messageAr,
              };
            }
            if (creditCheck.matchedApprovalId) {
              const approval = (draft.creditOverrideApprovals ?? []).find(
                (a) => a.id === creditCheck.matchedApprovalId
              );
              if (approval) {
                approval.status = 'CONSUMED';
                approval.consumedAt = nowIso;
                approval.consumedByOperationId = linkedRes.id;
                approval.version = (approval.version ?? 1) + 1;
              }
            }
          }

          linkedRes.status = params.newStatus;
          linkedRes.version = (linkedRes.version ?? 1) + 1;
          if (req.supplierConfirmationNumber) {
            linkedRes.supplierConfirmationNumber = req.supplierConfirmationNumber;
          }
          if (typeof params.supplierQuotedTotal === 'number' && params.supplierQuotedTotal > 0) {
            let effectiveMadToSar = 1;
            if (req.currency !== linkedRes.currency) {
              const fxLookup = resolveDocumentedExchangeRatePure({
                exchangeRates: draft.exchangeRates,
                fromCurrency: 'MAD',
                toCurrency: 'SAR',
              });
              if (!fxLookup.found || !fxLookup.rate) {
                return {
                  success: false,
                  messageAr:
                    fxLookup.reasonAr ||
                    'لا يوجد سعر صرف موثق لتحويل تكلفة المورد إلى عملة الحجز. يرجى توثيق سعر الصرف أولاً.',
                };
              }
              effectiveMadToSar = fxLookup.rate;
            }
            const fx = convertAmountWithDocumentedRate({
              amount: params.supplierQuotedTotal,
              fromCurrency: req.currency,
              toCurrency: linkedRes.currency,
              madToSarRate: effectiveMadToSar,
            });
            linkedRes.selectedSupplierQuotedTotal = params.supplierQuotedTotal;
            linkedRes.actualSupplyCost = fx.convertedAmount;
            linkedRes.totalSupplyCost = fx.convertedAmount;
            linkedRes.expectedGrossProfit = fromCents(
              toCents(linkedRes.totalSellAmount) - toCents(linkedRes.totalSupplyCost)
            );
            linkedRes.expectedNetProfit = fromCents(
              toCents(linkedRes.expectedGrossProfit) - toCents(linkedRes.otherExpensesAmount)
            );
          }

          if (!hasCustomerInvoiceTx) {
            draft.customerTransactions.push({
              id: `CTX-SUP-SYNC-${linkedRes.id}`,
              customerId: linkedRes.customerId,
              date: todayIso,
              referenceNumber: linkedRes.reservationNumber,
              type: 'BOOKING_INVOICE',
              description: `استحقاق حجز (${linkedRes.reservationNumber}) بعد تأكيد المورد`,
              debit: linkedRes.totalSellAmount,
              credit: 0,
              currency: linkedRes.currency,
              exchangeRateToSAR: linkedRes.exchangeRateToSAR,
              reservationId: linkedRes.id,
            });
          }
          const hasSupplierChargeTx = draft.supplierTransactions.some(
            (txItem) => txItem.reservationId === linkedRes.id && txItem.type === 'SUPPLY_CHARGE'
          );
          if (!hasSupplierChargeTx) {
            draft.supplierTransactions.push({
              id: `STX-SUP-SYNC-${linkedRes.id}`,
              supplierId: linkedRes.supplierId,
              date: todayIso,
              referenceNumber: linkedRes.reservationNumber,
              type: 'SUPPLY_CHARGE',
              description: `استحقاق توريد حجز (${linkedRes.reservationNumber})`,
              debit: 0,
              credit: linkedRes.totalSupplyCost,
              currency: linkedRes.currency,
              exchangeRateToSAR: linkedRes.exchangeRateToSAR,
              reservationId: linkedRes.id,
            });
          }
        }
      }

      this.appendAudit(
        draft,
        'STATUS_CHANGE',
        'SupplierBookingRequest',
        req.id,
        prevStatus,
        params.newStatus,
        params.supplierResponseNotes || 'تحديث حالة طلب المورد'
      );
      syncReservationCommissionsInDraftPure({
        draft,
        reservationId: req.customerReservationId,
        event: 'SUPPLIER_STATUS_UPDATED',
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso,
      });
      await this.commitState(draft);
      return {
        success: true,
        messageAr: `تم تحديث حالة طلب المورد ${req.requestNumber} إلى (${params.newStatus}).`,
      };
    });
  }

  public async createSupplierSourcingAttempt(input: {
    customerReservationId: string;
    supplierId: string;
    quotedNightlyRate: number;
    currency: CurrencyCode;
    mealPlanAndServices: string;
    paymentTerms: string;
    cancellationPolicy: string;
    tentativeExpiresAt: string | null;
    supplierConfirmationNumber: string;
    initialStatus: SupplierBookingStatus;
    supplierResponseNotes: string;
  }): Promise<{ success: boolean; messageAr: string; request?: SupplierBookingRequest }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_SUPPLIER_REQUESTS', 'MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return { success: false, messageAr: auth.messageAr };
      }
      if (input.quotedNightlyRate <= 0) {
        return { success: false, messageAr: 'يرجى إدخال سعر الليلة المعروض من المورد (أكبر من صفر).' };
      }
      const draft = structuredClone(this.state);
      const activeUser = this.requireAuthenticatedUser(draft);
      const res = draft.reservations.find((r) => r.id === input.customerReservationId);
      if (!res) {
        return { success: false, messageAr: 'حجز العميل غير موجود.' };
      }
      const supplier = draft.suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) {
        return { success: false, messageAr: 'المورد المحدد غير موجود.' };
      }

      const existingAttempts = draft.supplierRequests.filter(
        (r) => r.customerReservationId === res.id
      );
      const attemptOrder = existingAttempts.length + 1;
      const nightsCount = enumerateStayNights(res.checkIn, res.checkOut).length || res.nightsCount;
      const roomsCount = res.totalRoomsCount || 1;
      const roomNightsCount = roomsCount * nightsCount;
      const supplierQuotedTotal = fromCents(toCents(input.quotedNightlyRate) * roomNightsCount);

      let effectiveMadToSar = 1;
      if (input.currency !== res.currency) {
        const fxLookup = resolveDocumentedExchangeRatePure({
          exchangeRates: draft.exchangeRates,
          fromCurrency: 'MAD',
          toCurrency: 'SAR',
        });
        if (!fxLookup.found || !fxLookup.rate) {
          return {
            success: false,
            messageAr:
              fxLookup.reasonAr ||
              'لا يوجد سعر صرف موثق لتحويل عرض المورد إلى عملة الحجز. يرجى توثيق سعر الصرف أولاً.',
          };
        }
        effectiveMadToSar = fxLookup.rate;
      }
      const fx = convertAmountWithDocumentedRate({
        amount: supplierQuotedTotal,
        fromCurrency: input.currency,
        toCurrency: res.currency,
        madToSarRate: effectiveMadToSar,
      });

      const targetInSupplierCurrency = convertAmountWithDocumentedRate({
        amount: res.totalSupplyCost,
        fromCurrency: res.currency,
        toCurrency: input.currency,
        madToSarRate: effectiveMadToSar,
      }).convertedAmount;

      const reqId = `SREQ-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const requestNumber = `SRQ-2026-${500 + draft.supplierRequests.length + 1}`;
      const firstRoom = res.rooms[0];

      const newAttempt: SupplierBookingRequest = {
        id: reqId,
        requestNumber,
        customerReservationId: res.id,
        reservationNumber: res.reservationNumber,
        supplierId: supplier.id,
        hotelId: res.hotelId,
        attemptOrder,
        sentAt: new Date().toISOString(),
        respondedAt: input.initialStatus === 'REQUEST' ? null : new Date().toISOString(),
        checkIn: res.checkIn,
        checkOut: res.checkOut,
        nightsCount,
        rooms: [
          {
            id: `SRM-${Date.now()}`,
            supplierRequestId: reqId,
            roomTypeId: firstRoom?.roomTypeId ?? 'RM-STD',
            roomTypeNameAr: firstRoom?.roomTypeNameAr ?? 'غرفة مزدوجة',
            roomsCount,
            quotedBuyRatePerNight: input.quotedNightlyRate,
            approvedBuyRatePerNight: input.quotedNightlyRate,
            mealPlan: input.mealPlanAndServices || firstRoom?.mealPlan || 'BB - شامل الإفطار',
          },
        ],
        currency: input.currency,
        exchangeRateToReservationCurrency: fx.appliedRate,
        equivalentInReservationCurrency: fx.convertedAmount,
        customerTargetCost: targetInSupplierCurrency,
        supplierQuotedTotal,
        priceVariance: fromCents(toCents(supplierQuotedTotal) - toCents(targetInSupplierCurrency)),
        mealPlanAndServices: input.mealPlanAndServices || firstRoom?.mealPlan || 'BB - شامل الإفطار',
        paymentTerms: input.paymentTerms || supplier.paymentTerms,
        cancellationPolicy: input.cancellationPolicy || supplier.cancellationPolicy,
        availabilityStatusAr:
          input.initialStatus === 'CONFIRMED'
            ? 'مؤكد نهائياً من المورد (CONFIRMED)'
            : input.initialStatus === 'TENTATIVE'
              ? 'متاح مبدئياً تحت المهلة (TENTATIVE)'
              : input.initialStatus === 'REJECTED'
                ? 'اعتذار المورد (REJECTED)'
                : 'طلب مرسل بانتظار رد المورد (REQUEST)',
        requiresPrepayment: true,
        prepaymentDeadline: res.checkIn,
        isPrepaymentPaid: false,
        tentativeExpiresAt: input.tentativeExpiresAt || null,
        supplierConfirmationNumber: input.supplierConfirmationNumber.trim(),
        status: input.initialStatus,
        supplierResponseNotes:
          input.supplierResponseNotes.trim() ||
          `محاولة توريد رقم #${attemptOrder} مرسلة إلى (${supplier.tradeName}) دون تكرار حجز العميل (${res.reservationNumber}).`,
        proofAttachmentId: null,
        isSelectedOffer: false,
        dataSource: 'PRODUCTION',
      };

      draft.supplierRequests.push(newAttempt);

      draft.statusHistory.unshift({
        id: `HIST-SOURCING-${Date.now()}`,
        reservationId: res.id,
        entityType: 'SUPPLIER_REQUEST',
        previousStatus: 'NEW_SOURCING_ATTEMPT',
        newStatus: input.initialStatus,
        changedAt: new Date().toISOString(),
        changedBy: activeUser.fullName,
        reason: `إضافة محاولة توريد #${attemptOrder} (${requestNumber}) لدى المورد (${supplier.tradeName}) بسعر ${supplierQuotedTotal} ${input.currency}`,
        supportingDocId: null,
      });

      this.appendAudit(
        draft,
        'CREATE',
        'SupplierBookingRequest',
        reqId,
        res.reservationNumber,
        `${requestNumber} | ${supplier.tradeName} | ${supplierQuotedTotal} ${input.currency}`,
        `إضافة عرض/محاولة توريد متعددة (#${attemptOrder}) لنفس حجز العميل دون تكرار الحجز`
      );

      await this.commitState(draft);
      return {
        success: true,
        messageAr: `تمت إضافة محاولة التوريد (${requestNumber}) لدى (${supplier.tradeName}) وربطها بالحجز (${res.reservationNumber}) للمقارنة العادلة.`,
        request: structuredClone(newAttempt),
      };
    });
  }

  public async selectSupplierOffer(params: {
    customerReservationId: string;
    targetRequestId: string;
    selectionReason: string;
    confirmReservationWithOffer?: boolean;
  }): Promise<{ success: boolean; messageAr: string }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_SUPPLIER_REQUESTS', 'MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return { success: false, messageAr: auth.messageAr };
      }

      const draft = structuredClone(this.state);
      const activeUser = this.requireAuthenticatedUser(draft);
      const resIdx = draft.reservations.findIndex((r) => r.id === params.customerReservationId);
      if (resIdx < 0) {
        return { success: false, messageAr: 'حجز العميل غير موجود.' };
      }

      const targetReq = draft.supplierRequests.find((sr) => sr.id === params.targetRequestId);
      let effectiveMadToSar = 1;
      if (targetReq && targetReq.currency !== draft.reservations[resIdx].currency) {
        const fxLookup = resolveDocumentedExchangeRatePure({
          exchangeRates: draft.exchangeRates,
          fromCurrency: 'MAD',
          toCurrency: 'SAR',
        });
        if (!fxLookup.found || !fxLookup.rate) {
          return {
            success: false,
            messageAr:
              fxLookup.reasonAr ||
              'لا يوجد سعر صرف موثق لتحويل عرض المورد المختار إلى عملة الحجز. يرجى توثيق سعر الصرف أولاً.',
          };
        }
        effectiveMadToSar = fxLookup.rate;
      }
      const result = selectSupplierOfferPure({
        reservation: draft.reservations[resIdx],
        supplierRequests: draft.supplierRequests,
        targetRequestId: params.targetRequestId,
        selectionReason: params.selectionReason,
        selectedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        madToSarRate: effectiveMadToSar,
        confirmReservationWithOffer: params.confirmReservationWithOffer,
      });

      if (!result.success) {
        return { success: false, messageAr: result.messageAr };
      }

      draft.reservations[resIdx] = result.updatedReservation;
      draft.supplierRequests = result.updatedSupplierRequests;

      draft.statusHistory.unshift({
        id: `HIST-SEL-${Date.now()}`,
        reservationId: result.updatedReservation.id,
        entityType: 'SUPPLIER_REQUEST',
        previousStatus: 'COMPARISON',
        newStatus: `SELECTED:${params.targetRequestId}`,
        changedAt: new Date().toISOString(),
        changedBy: activeUser.fullName,
        reason: result.updatedReservation.sourcingSelectionReason || 'اختيار عرض المورد الأنسب',
        supportingDocId: null,
      });

      this.appendAudit(
        draft,
        'UPDATE',
        'SupplierSourcingSelection',
        result.updatedReservation.id,
        'PREVIOUS_OFFER',
        params.targetRequestId,
        result.messageAr
      );

      syncReservationCommissionsInDraftPure({
        draft,
        reservationId: result.updatedReservation.id,
        event: 'SUPPLIER_OFFER_SELECTED',
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });

      await this.commitState(draft);
      return { success: true, messageAr: result.messageAr };
    });
  }

  public async deselectSupplierOffer(params: {
    customerReservationId: string;
    targetRequestId: string;
    deselectionReason: string;
    cancelConfirmedOffer?: boolean;
  }): Promise<{ success: boolean; messageAr: string }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_SUPPLIER_REQUESTS', 'MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return { success: false, messageAr: auth.messageAr };
      }

      const draft = structuredClone(this.state);
      const activeUser = this.requireAuthenticatedUser(draft);
      const resIdx = draft.reservations.findIndex((r) => r.id === params.customerReservationId);
      if (resIdx < 0) {
        return { success: false, messageAr: 'حجز العميل غير موجود.' };
      }

      const result = deselectSupplierOfferPure({
        reservation: draft.reservations[resIdx],
        supplierRequests: draft.supplierRequests,
        targetRequestId: params.targetRequestId,
        deselectionReason: params.deselectionReason,
        cancelConfirmedOffer: params.cancelConfirmedOffer ?? true,
        nowIso: new Date().toISOString(),
      });

      if (!result.success) {
        return { success: false, messageAr: result.messageAr };
      }

      draft.reservations[resIdx] = result.updatedReservation;
      draft.supplierRequests = result.updatedSupplierRequests;

      draft.statusHistory.unshift({
        id: `HIST-DESEL-${Date.now()}`,
        reservationId: result.updatedReservation.id,
        entityType: 'SUPPLIER_REQUEST',
        previousStatus: `SELECTED:${params.targetRequestId}`,
        newStatus: 'DESELECTED',
        changedAt: new Date().toISOString(),
        changedBy: activeUser.fullName,
        reason: params.deselectionReason.trim(),
        supportingDocId: null,
      });

      this.appendAudit(
        draft,
        'STATUS_CHANGE',
        'SupplierSourcingDeselection',
        params.targetRequestId,
        'SELECTED',
        'DESELECTED',
        params.deselectionReason.trim()
      );

      await this.commitState(draft);
      return { success: true, messageAr: result.messageAr };
    });
  }

  // ============================================================================
  // PAYMENTS, COLLECTIONS, RECEIPTS, REFUNDS & CASH/BANKS (Section 11 & Order 03)
  // ============================================================================
  public async recordPayment(input: {
    direction: 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER';
    partyId: string;
    reservationId: string | null;
    amount: number;
    currency: CurrencyCode;
    method: PaymentMethod;
    financialAccountId: string;
    notes: string;
    idempotencyKey?: string;
    expectedAccountVersion?: number;
    expectedReservationVersion?: number;
    referenceDateIso?: string;
    periodOverrideReason?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<Payment>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const opType: SensitiveOperationType =
        input.direction === 'INBOUND_FROM_CUSTOMER'
          ? 'RECORD_CUSTOMER_COLLECTION'
          : 'RECORD_SUPPLIER_PAYMENT';
      const fingerprint = computeOperationFingerprint(opType, {
        direction: input.direction,
        partyId: input.partyId,
        reservationId: input.reservationId || '',
        amount: fromCents(toCents(input.amount)),
        currency: input.currency,
        method: input.method,
        financialAccountId: input.financialAccountId,
      });
      if (!isValidPaymentMethod(input.method)) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: `فشلت العملية: طريقة الدفع (${String(input.method)}) غير معتمدة.`,
          idempotencyKey: input.idempotencyKey || 'INVALID-METHOD',
        };
      }
      const idemKey = input.idempotencyKey?.trim() || `IDEMP-PAY-${fingerprint.slice(0, 52)}`;
      const nowIso = new Date().toISOString();
      const fxResolution = resolveDocumentedExchangeRatePure({
        exchangeRates: this.state.exchangeRates,
        fromCurrency: 'MAD',
        toCurrency: 'SAR',
        asOfDateIso: nowIso.slice(0, 10),
      });
      if (input.currency !== 'SAR' && (!fxResolution.found || !fxResolution.rate)) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr:
            fxResolution.reasonAr ||
            'لا يوجد سعر صرف موثق بين (MAD) و(SAR). يرجى توثيق سعر الصرف في الإعدادات أولاً.',
          idempotencyKey: idemKey,
        };
      }

      const tx = recordFinancialPaymentTransactional({
        state: this.state,
        direction: input.direction,
        partyId: input.partyId,
        reservationId: input.reservationId,
        amount: input.amount,
        currency: input.currency,
        method: input.method,
        financialAccountId: input.financialAccountId,
        notes: input.notes,
        idempotencyKey: idemKey,
        expectedAccountVersion: input.expectedAccountVersion,
        expectedReservationVersion: input.expectedReservationVersion,
        madToSarRate: fxResolution.rate,
        referenceDateIso: input.referenceDateIso,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        periodOverrideReason: input.periodOverrideReason,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        nowIso,
        simulatedFailure: input.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        const nextState: IrmDatabaseSnapshot = {
          ...this.state,
          ...tx.committedState,
        };
        if (
          tx.result.success &&
          tx.result.outcomeStatus !== 'ALREADY_PROCESSED' &&
          input.reservationId &&
          input.direction === 'INBOUND_FROM_CUSTOMER'
        ) {
          syncReservationCommissionsInDraftPure({
            draft: nextState,
            reservationId: input.reservationId,
            event: 'PAYMENT_RECORDED',
            performedByUserId: activeUser.id,
            performedBy: activeUser.fullName,
            nowIso,
          });
        }
        this.state = nextState;
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async issuePaymentReceipt(params: {
    paymentId: string;
    notes?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<IssuedReceipt>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-RCPT-${params.paymentId}`;
      const tx = issuePaymentReceiptTransactional({
        state: this.state,
        paymentId: params.paymentId,
        notes: params.notes,
        idempotencyKey: idemKey,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async refundPayment(params: {
    paymentId: string;
    refundAmount: number;
    reason: string;
    creditOverrideApprovalId?: string;
    referenceDateIso?: string;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    expectedPaymentVersion?: number;
    expectedAccountVersion?: number;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<Refund>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const idemKey =
        params.idempotencyKey?.trim() ||
        `IDEMP-RFD-${params.paymentId}-${fromCents(toCents(params.refundAmount))}`;
      const tx = refundPaymentTransactional({
        state: this.state,
        paymentId: params.paymentId,
        refundAmount: params.refundAmount,
        reason: params.reason,
        idempotencyKey: idemKey,
        expectedPaymentVersion: params.expectedPaymentVersion,
        expectedAccountVersion: params.expectedAccountVersion,
        creditOverrideApprovalId: params.creditOverrideApprovalId,
        referenceDateIso: params.referenceDateIso,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        periodOverrideReason: params.periodOverrideReason,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async transferBetweenAccounts(params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    description: string;
    idempotencyKey?: string;
    expectedFromAccountVersion?: number;
    expectedToAccountVersion?: number;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<{ transferRef: string; pairId: string }>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const fingerprint = computeOperationFingerprint('TRANSFER_FUNDS', {
        fromAccountId: params.fromAccountId,
        toAccountId: params.toAccountId,
        amount: fromCents(toCents(params.amount)),
        description: params.description.trim(),
      });
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-TRF-${fingerprint.slice(0, 48)}`;

      const tx = transferBetweenAccountsTransactional({
        state: this.state,
        fromAccountId: params.fromAccountId,
        toAccountId: params.toAccountId,
        amount: params.amount,
        description: params.description,
        idempotencyKey: idemKey,
        expectedFromAccountVersion: params.expectedFromAccountVersion,
        expectedToAccountVersion: params.expectedToAccountVersion,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async updateExchangeRate(sarToMadRate: number, source: string): Promise<void> {
    const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE', 'MANAGE_SETTINGS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }
    if (sarToMadRate <= 0) return;
    const draft = structuredClone(this.state);
    const activeUser = this.requireAuthenticatedUser(draft);
    const today = new Date().toISOString().slice(0, 10);
    const madToSar = Math.round((1 / sarToMadRate) * 10000) / 10000;

    draft.exchangeRates.unshift(
      {
        id: `FX-SAR-MAD-${Date.now()}`,
        fromCurrency: 'SAR',
        toCurrency: 'MAD',
        rate: sarToMadRate,
        source: source.trim() || 'تحديث يدوي موثق',
        effectiveDate: today,
        recordedBy: activeUser.fullName,
      },
      {
        id: `FX-MAD-SAR-${Date.now() + 1}`,
        fromCurrency: 'MAD',
        toCurrency: 'SAR',
        rate: madToSar,
        source: source.trim() || 'تحديث يدوي موثق',
        effectiveDate: today,
        recordedBy: activeUser.fullName,
      }
    );

    this.appendAudit(
      draft,
      'EXCHANGE_RATE',
      'ExchangeRate',
      `FX-${Date.now()}`,
      'Historical Rate Preserved',
      `1 SAR = ${sarToMadRate} MAD`,
      'إضافة سعر صرف جديد للعمليات المستقبلية دون المساس بالعمليات التاريخية'
    );
    await this.commitState(draft);
  }

  // ============================================================================
  // BUSINESS PROFILE, DOCUMENT TEMPLATES & ATTACHMENTS (Section 4 & 19)
  // ============================================================================
  public async saveBusinessProfile(profile: BusinessProfile): Promise<void> {
    const auth = this.checkPermission(['MANAGE_SETTINGS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }
    const draft = structuredClone(this.state);
    draft.businessProfile = { ...profile, updatedAt: new Date().toISOString().slice(0, 10) };
    this.appendAudit(draft, 'UPDATE', 'BusinessProfile', profile.id, 'Old Profile', profile.tradeNameAr, 'تحديث بيانات الهوية المهنية');
    await this.commitState(draft);
  }

  public async updateDocumentTemplateVisibility(
    documentType: DocumentType,
    visibility: DocumentFieldVisibility,
    customHeaderNote: string,
    customFooterNote: string
  ): Promise<void> {
    const auth = this.checkPermission(['MANAGE_SETTINGS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }
    const draft = structuredClone(this.state);
    const tpl = draft.documentTemplates.find((t) => t.documentType === documentType);
    if (!tpl) return;
    tpl.visibility = visibility;
    tpl.customHeaderNote = customHeaderNote;
    tpl.customFooterNote = customFooterNote;
    this.appendAudit(
      draft,
      'UPDATE',
      'DocumentTemplate',
      tpl.id,
      documentType,
      'Updated Field Visibility',
      `تحديث إعدادات ظهور الهوية المهنية لمستند ${tpl.titleAr}`
    );
    await this.commitState(draft);
  }

  public async addAttachment(att: Omit<Attachment, 'id' | 'uploadedAt' | 'uploadedBy'>): Promise<Attachment> {
    const auth = this.checkPermission(['MANAGE_RESERVATIONS', 'MANAGE_CONTRACTS', 'MANAGE_FINANCE']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }
    const draft = structuredClone(this.state);
    const activeUser = this.requireAuthenticatedUser(draft);
    const created: Attachment = {
      ...att,
      id: `ATT-${Date.now()}`,
      uploadedAt: new Date().toISOString().slice(0, 10),
      uploadedBy: activeUser.fullName,
    };
    draft.attachments.unshift(created);
    this.appendAudit(draft, 'CREATE', 'Attachment', created.id, '—', created.title, 'إرفاق مستند رسمي');
    await this.commitState(draft);
    return structuredClone(created);
  }

  public async markNotificationRead(id: string): Promise<void> {
    const draft = structuredClone(this.state);
    const item = draft.notifications.find((n) => n.id === id);
    if (item) {
      item.isRead = true;
      await this.commitState(draft);
    }
  }

  public async markAllNotificationsRead(): Promise<void> {
    const draft = structuredClone(this.state);
    for (const item of draft.notifications) {
      item.isRead = true;
    }
    await this.commitState(draft);
  }

  public async runScheduledCheckInScan(params: {
    reminderLeadDays: number;
    referenceDateIso?: string;
    enabled?: boolean;
  }): Promise<{
    scheduledCount: number;
    messageAr: string;
  }> {
    const draft = structuredClone(this.state);
    const leadDays = Math.max(1, Math.min(30, Math.round(params.reminderLeadDays)));
    const refDate =
      params.referenceDateIso || draft.scheduledNotificationConfig?.referenceDateIso || getCurrentLocalIsoDate();
    const isEnabled = params.enabled ?? true;

    draft.scheduledNotificationConfig = {
      enabled: isEnabled,
      reminderLeadDays: leadDays,
      referenceDateIso: refDate,
      lastEvaluatedAt: new Date().toISOString(),
    };

    const scheduledCount = this.refreshScheduledNotificationsInDraft(draft);
    this.appendAudit(
      draft,
      'UPDATE',
      'ScheduledNotificationEngine',
      `SCHED-SCAN-${refDate}`,
      `LeadDays: ${leadDays}`,
      `Active Reminders: ${scheduledCount}`,
      `فحص وجدولة تذكيرات الدخول (Check-in) للحجوزات المؤكدة قبل ${leadDays} أيام`
    );
    await this.commitState(draft);
    return {
      scheduledCount,
      messageAr: `تم فحص الحجوزات المؤكدة وتوليد/تحديث (${scheduledCount}) تنبيهات مجدولة قبل تاريخ الدخول بـ ${leadDays} أيام.`,
    };
  }

  // ============================================================================
  // PHASE 1 & 2 — UNIFIED GOOGLE DRIVE AUTH & .IRMBAK BACKUP/RESTORE ENGINE
  // ============================================================================

  public async connectGoogleDriveAccount(email: string, accessToken: string): Promise<{
    success: boolean;
    messageAr: string;
  }> {
    if (!googleDriveAuthService.isValidOAuthToken(accessToken)) {
      const config = googleDriveAuthService.createDefaultConfig('ERROR');
      config.lastBackupStatusAr = 'يتطلب ربط الحساب إكمال إعدادات Client ID وتوفير رمز OAuth معتمد من Google Cloud Console.';
      const draft = structuredClone(this.state);
      draft.googleDriveConfig = config;
      sqliteEngine.setGoogleAccessToken(null);
      await this.commitState(draft);
      return {
        success: false,
        messageAr: 'عفواً، لا يمكن ربط حساب Google باستخدام رموز افتراضية أو وهمية. يرجى توفير Google Client ID وإجراء المصادقة الفعلية.',
      };
    }

    sqliteEngine.setGoogleAccessToken(accessToken);
    const draft = structuredClone(this.state);
    const nowIso = new Date().toISOString();

    draft.googleDriveConfig = {
      connectionStatus: 'CONNECTED',
      connectedEmail: email,
      oauthScope: 'https://www.googleapis.com/auth/drive.appdata',
      lastConnectedAt: nowIso,
      autoBackupEnabled: true,
      retentionDaysWindow: 10,
      lastBackupStatusAr: 'تم ربط الحساب بنجاح بنطاق drive.appdata الخاص والمستقل.',
    };

    this.appendAudit(
      draft,
      'UPDATE',
      'GoogleDriveConfig',
      email,
      'DISCONNECTED',
      'CONNECTED',
      `ربط حساب Google (${email}) لتخزين النسخ الاحتياطية بنطاق drive.appdata`
    );

    (draft as any).onboardingMode = 'LINKED';
    await this.commitState(draft);
    return {
      success: true,
      messageAr: `تم ربط حساب Google (${email}) بنجاح لتخزين النسخ الاحتياطية السحابية.`,
    };
  }

  public async setGuestMode(): Promise<void> {
    const draft = structuredClone(this.state);
    draft.googleDriveConfig = {
      ...googleDriveAuthService.createDefaultConfig('DISCONNECTED'),
      lastBackupStatusAr: 'تم تعيين وضع الدخول كضيف (محلي فقط دون اتصال بالإنترنت).',
    };
    (draft as any).onboardingMode = 'GUEST_MODE';
    await this.commitState(draft);
  }

  public async disconnectGoogleDriveAccount(): Promise<{
    success: boolean;
    messageAr: string;
  }> {
    const activeToken = sqliteEngine.getGoogleAccessToken();
    if (activeToken) {
      await googleDriveAuthService.revokeToken(activeToken);
    }
    sqliteEngine.setGoogleAccessToken(null);
    const draft = structuredClone(this.state);

    const prevEmail = draft.googleDriveConfig?.connectedEmail ?? 'غير معروف';
    draft.googleDriveConfig = googleDriveAuthService.createDefaultConfig('DISCONNECTED');

    this.appendAudit(
      draft,
      'UPDATE',
      'GoogleDriveConfig',
      prevEmail,
      'CONNECTED',
      'DISCONNECTED',
      'إلغاء ربط حساب Google وإبطال الجلسة مع الحفاظ التام على البيانات والنسخ المحلية'
    );

    await this.commitState(draft);
    return {
      success: true,
      messageAr: 'تم إلغاء ربط حساب Google بنجاح. تظل جميع البيانات والنسخ الاحتياطية المحلية محفوظة 100%.',
    };
  }

  /**
   * Unified .irmbak Backup Creation & Persistence Engine (Phase 2.A & 2.B).
   * - Creates a standardized .irmbak binary container (compressed + optional AES-256-GCM encryption).
   * - Saves the actual binary archive into local storage (`backup_blobs`) BEFORE registering its manifest.
   * - Optionally uploads to Google Drive `appDataFolder` if connected and requested.
   * - Applies the 10-day rolling retention lifecycle (`processBackupLifecyclePure`).
   */
  public async createAndStoreBackupArchive(params?: {
    passphrase?: string;
    uploadToDrive?: boolean;
  }): Promise<{
    manifest: BackupManifest;
    irmbakManifest: IrmbakManifest;
    binaryBuffer: Uint8Array;
    backupBlob: Blob;
    canonicalHash: string;
  }> {
    const auth = this.checkPermission(['MANAGE_SETTINGS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }

    if (sqliteEngine.isBackupRunning()) {
      throw new Error('عملية نسخ احتياطي أخرى قيد التنفيذ حالياً (Backup Lock Active).');
    }
    sqliteEngine.setBackupRunning(true);

    try {
      const activeToken = googleDriveAuthService.getActiveToken();
      const shouldUpload = Boolean(params?.uploadToDrive && activeToken);
      if (params?.uploadToDrive && (!params?.passphrase || !params.passphrase.trim())) {
        throw new Error('رفض الرفع السحابي: يجب إدخال كلمة مرور التشفير (AES-256-GCM) قبل رفع النسخة إلى Google Drive.');
      }

      const snapshotToBackup = structuredClone(this.state);
      const attachmentBlobs = await this.collectActiveAttachmentBlobsForBackup(snapshotToBackup);
      const archive = await BackupFormatEngine.createIrmbakArchive({
        snapshot: snapshotToBackup,
        attachmentBlobs,
        passphrase: params?.passphrase,
        platform: sqliteEngine.isNativePlatformActive() ? 'android' : 'web',
      });

      const binarySha256 = await sqliteEngine.computeSha256(archive.binaryBuffer);
      archive.manifest.sha256Checksum = binarySha256;
      const canonicalFileName =
        archive.manifest.databaseFileName || `IRM_Pro_Backup_${archive.manifest.backupId}.irmbak`;
      archive.manifest.databaseFileName = canonicalFileName;

      // CRITICAL (Phase 2.B.3): Persist actual archive binary content locally BEFORE recording manifest
      await sqliteEngine.saveLocalBackupArchive({
        backupId: archive.manifest.backupId,
        archiveBytes: archive.binaryBuffer,
        sha256Checksum: binarySha256,
        createdAt: archive.manifest.createdAt,
      });

      let googleDriveFileId: string | undefined;
      let googleDriveManifestFileId: string | undefined;
      let remoteUploadVerified = false;
      let remoteFailureReasonAr: string | undefined;

      if (shouldUpload && activeToken) {
        try {
          const uploadRes = await googleDriveService.uploadBackupToAppData({
            fileName: canonicalFileName,
            binaryBuffer: archive.binaryBuffer,
            accessToken: activeToken,
            passphrase: params?.passphrase,
            verificationProof: archive.verificationProof,
            manifestJson: JSON.stringify(archive.manifest, null, 2),
            expectedSha256: binarySha256,
          });
          googleDriveFileId = uploadRes.fileId;
          googleDriveManifestFileId = uploadRes.manifestFileId;
          remoteUploadVerified = Boolean(
            uploadRes.remoteVerified &&
              uploadRes.verificationStatus === 'VERIFIED' &&
              uploadRes.verifiedSha256.toLowerCase() === binarySha256.toLowerCase()
          );
          if (!remoteUploadVerified) {
            remoteFailureReasonAr =
              uploadRes.failureReasonAr || 'تعذر التحقق الفعلي من سلامة النسخة على Google Drive.';
          }
        } catch (err: any) {
          remoteUploadVerified = false;
          remoteFailureReasonAr = err?.message || String(err);
        }
      }

      const isCloudAttempt = Boolean(params?.uploadToDrive);
      const newManifest: BackupManifest = {
        backupId: archive.manifest.backupId,
        appName: archive.manifest.appName,
        appVersion: archive.manifest.appVersion,
        createdAt: archive.manifest.createdAt,
        databaseFileName: canonicalFileName,
        sha256Checksum: binarySha256,
        sizeBytes: archive.binaryBuffer.byteLength,
        tablesCount: archive.manifest.tablesCount,
        recordsCount: archive.manifest.recordsCount,
        walModeVerified: archive.manifest.walModeVerified ?? sqliteEngine.isNativePlatformActive(),
        vacuumIntoVerified: false,
        destination: isCloudAttempt ? 'GOOGLE_DRIVE_APPDATA' : 'LOCAL_FILE',
        uploadStatus: isCloudAttempt ? (remoteUploadVerified ? 'SUCCESS' : 'FAILED') : 'SKIPPED',
        verificationStatus: isCloudAttempt
          ? remoteUploadVerified
            ? 'VERIFIED'
            : 'PENDING_VERIFICATION'
          : 'VERIFIED',
        retentionStatus: isCloudAttempt && !remoteUploadVerified ? 'RETAINED' : 'PERMANENT_LATEST',
        isLatest: !isCloudAttempt || remoteUploadVerified,
        googleDriveFileId,
        googleDriveManifestFileId,
      };

      const nowIso = new Date().toISOString();
      const existingManifests = this.state.backupManifests || [];
      const lifecycleResult = processBackupLifecyclePure({
        existingManifests,
        newManifest,
        nowIso,
        retentionDaysWindow: 10,
      });

      // 1. Durably register new backup manifest & audit trail BEFORE any destructive retention cleanup.
      // If commitState fails, ZERO existing backups (local or remote) are touched or deleted.
      const draft = structuredClone(this.state);
      draft.backupManifests = lifecycleResult.updatedManifests;
      if (draft.googleDriveConfig) {
        if (!isCloudAttempt || remoteUploadVerified) {
          draft.googleDriveConfig.lastSuccessfulBackupAt = nowIso;
        }
        draft.googleDriveConfig.lastBackupStatusAr = isCloudAttempt
          ? remoteUploadVerified
            ? `تم إنشاء وحفظ النسخة (.irmbak) ورفعها والتحقق منها في Google Drive appDataFolder (${newManifest.backupId}).`
            : `تم حفظ النسخة محلياً ولكن تعذر التحقق السحابي (${remoteFailureReasonAr || 'PENDING_VERIFICATION'})؛ تم الحفاظ على جميع النسخ السابقة.`
          : `تم إنشاء وحفظ النسخة محلياً (${newManifest.backupId}) بنجاح.`;
      }

      this.appendAudit(
        draft,
        'BACKUP',
        'IrmbakArchive',
        newManifest.backupId,
        'IRMBAK_HYBRID_V1',
        `SHA-256: ${newManifest.sha256Checksum.slice(0, 16)}... | Status: ${newManifest.verificationStatus} | Retained: ${lifecycleResult.updatedManifests.length}`,
        `إنشاء نسخة احتياطية موحدة (.irmbak) وحفظ محتواها الثنائي محلياً مع تطبيق سياسة الاحتفاظ المعتمدة.`
      );

      await this.commitState(draft);
      sqliteEngine.setLastBackupManifest(newManifest);

      // 2. Clean up expired backups ONLY AFTER new backup registration has been durably committed
      // and authoritative 10-day retention safety checks have passed.
      if (lifecycleResult.safetyCheckPassed && lifecycleResult.expiredManifestsToDelete.length > 0) {
        for (const expiredManifest of lifecycleResult.expiredManifestsToDelete) {
          try {
            if (
              expiredManifest.googleDriveFileId &&
              expiredManifest.destination === 'GOOGLE_DRIVE_APPDATA' &&
              activeToken
            ) {
              await googleDriveService.deleteFile(expiredManifest.googleDriveFileId, activeToken, {
                expectedFileName: expiredManifest.databaseFileName,
              });
              if (expiredManifest.googleDriveManifestFileId) {
                await googleDriveService.deleteFile(
                  expiredManifest.googleDriveManifestFileId,
                  activeToken,
                  {
                    expectedFileName: expiredManifest.databaseFileName.replace(/\.irmbak$/, '_Manifest.json'),
                  }
                );
              }
            }
            if (expiredManifest.destination !== 'GOOGLE_DRIVE_APPDATA') {
              await sqliteEngine.deleteLocalBackupArchive(expiredManifest.backupId);
            }
          } catch {
            // Keep backup flow crash-safe
          }
        }
      }

      const backupBlob = new Blob([archive.binaryBuffer.buffer as ArrayBuffer], {
        type: 'application/octet-stream',
      });

      return {
        manifest: newManifest,
        irmbakManifest: archive.manifest,
        binaryBuffer: archive.binaryBuffer,
        backupBlob,
        canonicalHash: archive.canonicalHash,
      };
    } finally {
      sqliteEngine.setBackupRunning(false);
    }
  }

  /**
   * Restores a historical backup by `backupId` from actual stored binary content (`backup_blobs` or Google Drive).
   * Strictly prohibited from ever falling back to `this.state`.
   */
  public async restoreSelectedBackup(
    backupId: string,
    passphrase?: string
  ): Promise<{
    success: boolean;
    messageAr: string;
    safetySnapshotId?: string;
  }> {
    const auth = this.checkPermission(['MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }

    const targetBackup = (this.state.backupManifests || []).find((m) => m.backupId === backupId);
    if (!targetBackup) {
      return {
        success: false,
        messageAr: `عفواً، النسخة الاحتياطية المطلوبة (${backupId}) غير موجودة في سجل النسخ المتاحة.`,
      };
    }

    let rawArchiveBytes: Uint8Array | null = null;

    // 1. Try loading from local backup blob storage first
    const localStored = await sqliteEngine.loadLocalBackupArchive(backupId);
    if (localStored && localStored.archiveBytes && localStored.archiveBytes.byteLength > 0) {
      rawArchiveBytes = localStored.archiveBytes;
    } else if (
      targetBackup.destination === 'GOOGLE_DRIVE_APPDATA' &&
      targetBackup.googleDriveFileId
    ) {
      // 2. If stored remotely on Google Drive, download binary archive
      const activeToken = googleDriveAuthService.getActiveToken();
      if (!activeToken) {
        return {
          success: false,
          messageAr: `النسخة (${backupId}) محفوظة على Google Drive، ولكن الحساب غير متصل حالياً. يرجى ربط الحساب أولاً.`,
        };
      }
      try {
        rawArchiveBytes = await googleDriveService.downloadFileContent(targetBackup.googleDriveFileId, activeToken);
      } catch (err: any) {
        return {
          success: false,
          messageAr: `تعذر تنزيل النسخة الاحتياطية من Google Drive: ${err?.message || err}`,
        };
      }
    }

    // CRITICAL (Phase 2.B.7 & 2.B.8): Reject if no actual historical payload exists; NEVER read this.state
    if (!rawArchiveBytes || rawArchiveBytes.byteLength === 0) {
      return {
        success: false,
        messageAr: `رفض الاستعادة: السجل (${backupId}) لا يحتوي على محتوى أرشيف ثنائي فعلي قابل للاسترجاع في التخزين المحلي.`,
      };
    }

    // CRITICAL (Phase 2.B.5): Verify SHA-256 checksum of binary archive before starting restore
    const checksumValidation = await sqliteEngine.validateBackupBeforeRestore(
      rawArchiveBytes,
      targetBackup.sha256Checksum
    );
    if (!checksumValidation.valid) {
      return {
        success: false,
        messageAr: `فشلت استعادة النسخة الاحتياطية (${backupId}): بصمة SHA-256 للأرشيف غير مطابقة للبصمة المسجلة (الملف تالف أو تم التلاعب به).`,
      };
    }

    const activeUser = this.requireAuthenticatedUser(this.state);
    const preservedManifests = structuredClone(this.state.backupManifests || []);

    try {
      const outcome = await restoreService.executeRestore({
        archiveBuffer: rawArchiveBytes,
        passphrase,
        activeSnapshot: this.getSnapshot(),
        performedByUserId: activeUser.id,
        performedByUserName: activeUser.fullName,
        commitStateCallback: async (nextState) => {
          // Preserve backup manifest history across restore so user can still see available backups
          nextState.backupManifests = preservedManifests;
          await this.commitState(nextState);
        },
      });

      return {
        success: true,
        messageAr: outcome.messageAr,
        safetySnapshotId: outcome.safetySnapshotId,
      };
    } catch (err: any) {
      return {
        success: false,
        messageAr: err?.message || 'فشلت استعادة النسخة الاحتياطية.',
      };
    }
  }

  // ============================================================================
  // ORDER 04 — HISTORICAL DATA INTEGRITY, ERROR CORRECTION & CONFLICT RESOLUTION
  // ============================================================================
  public async archiveOrDeactivateEntity(params: {
    entityType: ProtectedEntityType;
    entityId: string;
    mode: 'HARD_DELETE' | 'SOFT_ARCHIVE';
    reason: string;
  }): Promise<{
    allowed: boolean;
    actionTaken: 'BLOCKED_HARD_DELETE' | 'ARCHIVED_OR_DEACTIVATED';
    linkedOperationsCount: number;
    messageAr: string;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_CONTRACTS', 'MANAGE_SETTINGS', 'MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return {
          allowed: false,
          actionTaken: 'BLOCKED_HARD_DELETE',
          linkedOperationsCount: 0,
          messageAr: auth.messageAr,
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const outcome = attemptDestructiveDeleteOrSafeArchivePure({
        state: this.state,
        entityType: params.entityType,
        entityId: params.entityId,
        mode: params.mode,
        reason: params.reason,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (outcome.allowed) {
        this.state = {
          ...this.state,
          ...outcome.updatedState,
        };
        await this.commitState(this.state);
      }
      return {
        allowed: outcome.allowed,
        actionTaken: outcome.actionTaken,
        linkedOperationsCount: outcome.linkedOperationsCount,
        messageAr: outcome.messageAr,
      };
    });
  }

  public async updateContractOrSupplierRateSafely(params: {
    contractId: string;
    roomTypeId: string;
    newBaseBuyRatePerNight: number;
    newWeekendBuyRatePerNight: number;
    reason: string;
  }): Promise<{
    success: boolean;
    messageAr: string;
    preservedReservationsCount: number;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_CONTRACTS']);
      if (!auth.allowed) {
        return {
          success: false,
          messageAr: auth.messageAr,
          preservedReservationsCount: 0,
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const outcome = modifySupplierOrContractRatesWithoutRetroactiveDistortionPure({
        state: this.state,
        contractId: params.contractId,
        roomTypeId: params.roomTypeId,
        newBaseBuyRatePerNight: params.newBaseBuyRatePerNight,
        newWeekendBuyRatePerNight: params.newWeekendBuyRatePerNight,
        reason: params.reason,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (outcome.success) {
        this.state = {
          ...this.state,
          ...outcome.updatedState,
        };
        await this.commitState(this.state);
      }
      return {
        success: outcome.success,
        messageAr: outcome.messageAr,
        preservedReservationsCount: outcome.preservedReservationsCount,
      };
    });
  }

  public async reverseOrCorrectPayment(params: {
    originalPaymentId: string;
    correctionType: FinancialCorrectionType;
    adjustmentDelta?: number;
    reason: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<FinancialCorrectionRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const idemKey =
        params.idempotencyKey?.trim() ||
        `IDEMP-CORR-${params.originalPaymentId}-${params.correctionType}-${params.adjustmentDelta ?? 0}`;
      const tx = reverseOrCorrectFinancialOperationTransactional({
        state: this.state,
        originalPaymentId: params.originalPaymentId,
        correctionType: params.correctionType,
        adjustmentDelta: params.adjustmentDelta,
        reason: params.reason,
        idempotencyKey: idemKey,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public analyzeReservationInventoryConflict(reservationId: string): BookingInventoryConflictReport {
    return analyzeBookingInventoryConflict({
      state: this.state,
      targetReservationId: reservationId,
    });
  }

  public async resolveReservationInventoryConflictManually(params: {
    reservationId: string;
    action: ConflictManualResolutionAction;
    fallbackSupplierId?: string;
    reason: string;
  }): Promise<{
    success: boolean;
    messageAr: string;
    updatedReservation?: CustomerReservation;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_RESERVATIONS', 'ADJUST_INVENTORY']);
      if (!auth.allowed) {
        return { success: false, messageAr: auth.messageAr };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const outcome = resolveBookingInventoryConflictPure({
        state: this.state,
        targetReservationId: params.reservationId,
        action: params.action,
        fallbackSupplierId: params.fallbackSupplierId,
        reason: params.reason,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (outcome.success) {
        this.state = {
          ...this.state,
          ...outcome.updatedState,
        };
        await this.commitState(this.state);
      }
      return {
        success: outcome.success,
        messageAr: outcome.messageAr,
        updatedReservation: outcome.updatedReservation ? structuredClone(outcome.updatedReservation) : undefined,
      };
    });
  }

  public async createSimulatedInventoryConflictBooking(): Promise<{
    success: boolean;
    messageAr: string;
    reservation?: CustomerReservation;
    conflictReport?: BookingInventoryConflictReport;
  }> {
    return {
      success: false,
      messageAr:
        'تم تعطيل توليد حجوزات التعارض التجريبية حمايةً لسلامة بيانات الإنتاج (COMMAND 42). يظل محرك كشف ومعالجة التعارضات الحقيقية مفعّلاً تلقائياً لجميع الحجوزات الفعلية.',
    };
  }

  // ============================================================================
  // ORDER 05 — FINANCIAL INTEGRITY, MULTI-INVOICE ALLOCATIONS & PROFITABILITY
  // ============================================================================

  public async recordMultiInvoicePayment(params: {
    customerId: string;
    paymentAmount: number;
    currency: CurrencyCode;
    method: PaymentMethod;
    financialAccountId: string;
    allocations: MultiInvoicePaymentAllocationRequest[];
    notes: string;
    idempotencyKey?: string;
    expectedAccountVersion?: number;
    madToSarRate?: number;
    performedBy?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<Payment>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      if (!isValidPaymentMethod(params.method)) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: `فشلت العملية: طريقة الدفع (${String(params.method)}) غير معتمدة.`,
          idempotencyKey: params.idempotencyKey || 'INVALID-METHOD',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const key = params.idempotencyKey || `IDEM-MULTI-${Date.now()}`;
      const nowIso = new Date().toISOString();

      let resolvedMadToSarRate =
        typeof params.madToSarRate === 'number' && Number.isFinite(params.madToSarRate) && params.madToSarRate > 0
          ? params.madToSarRate
          : undefined;
      if (!resolvedMadToSarRate) {
        const fxResolution = resolveDocumentedExchangeRatePure({
          exchangeRates: this.state.exchangeRates,
          fromCurrency: 'MAD',
          toCurrency: 'SAR',
          asOfDateIso: nowIso.slice(0, 10),
        });
        if (fxResolution.found && fxResolution.rate) {
          resolvedMadToSarRate = fxResolution.rate;
        }
      }

      const tx = recordMultiInvoicePaymentTransactional({
        state: this.state,
        customerId: params.customerId,
        paymentAmount: params.paymentAmount,
        currency: params.currency,
        method: params.method,
        financialAccountId: params.financialAccountId,
        allocations: params.allocations,
        notes: params.notes,
        idempotencyKey: key,
        expectedAccountVersion: params.expectedAccountVersion,
        madToSarRate: resolvedMadToSarRate,
        performedBy: params.performedBy || activeUser.fullName,
        nowIso,
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        const nextState: IrmDatabaseSnapshot = {
          ...this.state,
          ...tx.committedState,
        };
        if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED') {
          const affectedResIds = new Set(params.allocations.map((a) => a.reservationId));
          for (const resId of affectedResIds) {
            syncReservationCommissionsInDraftPure({
              draft: nextState,
              reservationId: resId,
              event: 'PAYMENT_RECORDED',
              performedByUserId: activeUser.id,
              performedBy: params.performedBy || activeUser.fullName,
              nowIso,
            });
          }
        }
        this.state = nextState;
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async amendReservationCost(params: {
    reservationId: string;
    newSupplyCost: number;
    reason: string;
    performedBy?: string;
  }): Promise<{
    success: boolean;
    messageAr: string;
    amendmentRecord?: CostAmendmentRecord;
    updatedReservation?: CustomerReservation;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE', 'MANAGE_RESERVATIONS']);
      if (!auth.allowed) {
        return { success: false, messageAr: auth.messageAr };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const nowIso = new Date().toISOString();
      const res = amendReservationSupplyCostPure({
        state: this.state,
        reservationId: params.reservationId,
        newSupplyCost: params.newSupplyCost,
        reason: params.reason,
        performedBy: params.performedBy || activeUser.fullName,
        nowIso,
      });

      if (res.success) {
        const nextState: IrmDatabaseSnapshot = {
          ...this.state,
          ...res.updatedState,
        };
        syncReservationCommissionsInDraftPure({
          draft: nextState,
          reservationId: params.reservationId,
          event: 'SUPPLY_COST_AMENDED',
          performedByUserId: activeUser.id,
          performedBy: params.performedBy || activeUser.fullName,
          nowIso,
        });
        this.state = nextState;
        await this.commitState(this.state);
      }

      return res;
    });
  }

  // ============================================================================
  // COMMAND 25 (P0-C): CASH & BANK ACCOUNTS MANAGEMENT + EXPENSE OPERATIONS
  // ============================================================================

  public async createFinancialAccount(params: {
    code: string;
    nameAr: string;
    accountType: 'CASH' | 'BANK';
    currency: CurrencyCode;
    bankName: string;
    ibanOrAccountNumber: string;
    openingBalance: number;
    custodianName?: string;
    allowOverdraft?: boolean;
    notes?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<FinancialAccount>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const fingerprint = computeOperationFingerprint('CREATE_FINANCIAL_ACCOUNT', {
        code: params.code.trim().toUpperCase(),
        nameAr: params.nameAr.trim(),
        accountType: params.accountType,
        currency: params.currency,
        openingBalance: fromCents(toCents(params.openingBalance)),
      });
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-ACC-NEW-${fingerprint.slice(0, 48)}`;

      const tx = createFinancialAccountTransactional({
        state: this.state,
        code: params.code,
        nameAr: params.nameAr,
        accountType: params.accountType,
        currency: params.currency,
        bankName: params.bankName,
        ibanOrAccountNumber: params.ibanOrAccountNumber,
        openingBalance: params.openingBalance,
        custodianName: params.custodianName,
        allowOverdraft: params.allowOverdraft,
        notes: params.notes,
        idempotencyKey: idemKey,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async updateFinancialAccount(params: {
    accountId: string;
    nameAr: string;
    bankName: string;
    ibanOrAccountNumber: string;
    custodianName?: string;
    allowOverdraft?: boolean;
    notes?: string;
    attemptedCurrency?: CurrencyCode;
    attemptedOpeningBalance?: number;
    attemptedCurrentBalance?: number;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<FinancialAccount>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-ACC-UPD-${params.accountId}-${Date.now()}`;

      const tx = updateFinancialAccountTransactional({
        state: this.state,
        accountId: params.accountId,
        nameAr: params.nameAr,
        bankName: params.bankName,
        ibanOrAccountNumber: params.ibanOrAccountNumber,
        custodianName: params.custodianName,
        allowOverdraft: params.allowOverdraft,
        notes: params.notes,
        attemptedCurrency: params.attemptedCurrency,
        attemptedOpeningBalance: params.attemptedOpeningBalance,
        attemptedCurrentBalance: params.attemptedCurrentBalance,
        expectedVersion: params.expectedVersion,
        idempotencyKey: idemKey,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async toggleFinancialAccountActive(params: {
    accountId: string;
    isActive: boolean;
    reason: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<FinancialAccount>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-ACC-TGL-${params.accountId}-${Date.now()}`;

      const tx = toggleFinancialAccountActiveTransactional({
        state: this.state,
        accountId: params.accountId,
        isActive: params.isActive,
        reason: params.reason,
        expectedVersion: params.expectedVersion,
        idempotencyKey: idemKey,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async deleteFinancialAccount(params: {
    accountId: string;
    reason: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<{ deletedAccountId: string }>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-ACC-DEL-${params.accountId}-${Date.now()}`;

      const tx = deleteFinancialAccountTransactional({
        state: this.state,
        accountId: params.accountId,
        reason: params.reason,
        idempotencyKey: idemKey,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async recordExpense(params: {
    scope: ExpenseScope;
    category: ExpenseCategory;
    date: string;
    amount: number;
    currency: CurrencyCode;
    accountId: string;
    beneficiaryName: string;
    reservationId?: string | null;
    description: string;
    notes?: string;
    receiptOrInvoiceRef?: string;
    idempotencyKey?: string;
    expectedAccountVersion?: number;
    periodOverrideReason?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<Expense>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const fingerprint = computeOperationFingerprint('RECORD_EXPENSE', {
        scope: params.scope,
        category: params.category,
        date: params.date.trim(),
        amount: fromCents(toCents(params.amount)),
        currency: params.currency,
        accountId: params.accountId,
        beneficiaryName: params.beneficiaryName.trim(),
        reservationId: params.scope === 'RESERVATION' ? params.reservationId ?? null : null,
        description: params.description.trim(),
      });
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-EXP-${fingerprint.slice(0, 48)}`;

      const tx = recordExpenseTransactional({
        state: this.state,
        scope: params.scope,
        category: params.category,
        date: params.date,
        amount: params.amount,
        currency: params.currency,
        accountId: params.accountId,
        beneficiaryName: params.beneficiaryName,
        reservationId: params.reservationId,
        description: params.description,
        notes: params.notes,
        receiptOrInvoiceRef: params.receiptOrInvoiceRef,
        idempotencyKey: idemKey,
        expectedAccountVersion: params.expectedAccountVersion,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        periodOverrideReason: params.periodOverrideReason,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async reverseExpense(params: {
    expenseId: string;
    reason: string;
    idempotencyKey?: string;
    expectedExpenseVersion?: number;
    expectedAccountVersion?: number;
    periodOverrideReason?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<{ reversedExpense: Expense; reversalMovementId: string }>> {
    return this.allocationLock.runAtomically(async () => {
      // Sensitive reversal requires APPROVE_FINANCE (Admin / Finance Approver — never granted to Accountant or Booking Officer implicitly)
      const auth = this.checkPermission(['APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const idemKey = params.idempotencyKey?.trim() || `IDEMP-REV-EXP-${params.expenseId}-${Date.now()}`;

      const tx = reverseExpenseTransactional({
        state: this.state,
        expenseId: params.expenseId,
        reason: params.reason,
        idempotencyKey: idemKey,
        expectedExpenseVersion: params.expectedExpenseVersion,
        expectedAccountVersion: params.expectedAccountVersion,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        periodOverrideReason: params.periodOverrideReason,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public async correctExpense(params: {
    originalExpenseId: string;
    newAmount: number;
    newCategory?: ExpenseCategory;
    newDate?: string;
    newBeneficiaryName?: string;
    newDescription?: string;
    newNotes?: string;
    newReceiptOrInvoiceRef?: string;
    correctionReason: string;
    idempotencyKey?: string;
    expectedExpenseVersion?: number;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<{ reversedExpense: Expense; correctedExpense: Expense }>> {
    return this.allocationLock.runAtomically(async () => {
      // Sensitive financial correction requires APPROVE_FINANCE
      const auth = this.checkPermission(['APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const idemKey =
        params.idempotencyKey?.trim() || `IDEMP-CORR-EXP-${params.originalExpenseId}-${Date.now()}`;

      const tx = correctExpenseTransactional({
        state: this.state,
        originalExpenseId: params.originalExpenseId,
        newAmount: params.newAmount,
        newCategory: params.newCategory,
        newDate: params.newDate,
        newBeneficiaryName: params.newBeneficiaryName,
        newDescription: params.newDescription,
        newNotes: params.newNotes,
        newReceiptOrInvoiceRef: params.newReceiptOrInvoiceRef,
        correctionReason: params.correctionReason,
        idempotencyKey: idemKey,
        expectedExpenseVersion: params.expectedExpenseVersion,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
        simulatedFailure: params.simulatedFailure,
      });

      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = {
          ...this.state,
          ...tx.committedState,
        };
        await this.commitState(this.state);
      }

      return tx.result;
    });
  }

  public getFinancialAccountStatement(
    accountId: string,
    startDate?: string | null,
    endDate?: string | null
  ): FinancialAccountStatement | null {
    const account = this.state.financialAccounts.find((a) => a.id === accountId);
    if (!account) return null;
    return buildFinancialAccountStatementPure({
      account: structuredClone(account),
      cashMovements: this.state.cashMovements,
      startDate,
      endDate,
    });
  }

  public getExpenseReport(filters?: {
    startDate?: string | null;
    endDate?: string | null;
    scope?: 'ALL' | ExpenseScope;
    category?: 'ALL' | ExpenseCategory;
    accountId?: 'ALL' | string;
    currency?: 'ALL' | CurrencyCode;
    includeReversed?: boolean;
  }): ExpenseReportSummary {
    return buildExpenseReportPure({
      expenses: this.state.expenses || [],
      ...filters,
    });
  }

  public getLiquidFundsSummary(): LiquidFundsSummary {
    return buildLiquidFundsSummaryPure({
      financialAccounts: this.state.financialAccounts,
      cashMovements: this.state.cashMovements,
    });
  }

  public getFinancialReconciliationReport(sarToMadRate?: number): FinancialReconciliationSummary {
    const rate = sarToMadRate ?? (this.state.exchangeRates[0]?.rate ?? 2.65);
    return buildFinancialReconciliationReportPure({
      state: this.state,
      sarToMadRate: rate,
      nowIso: new Date().toISOString(),
    });
  }

  /**
   * COMMAND 37.2 (P0-07): Explicit multi-currency (SAR / MAD) tax classification summary
   * separating net taxable revenue, broker fee revenue, pass-through taxes, output tax,
   * input tax recoverability, and active tax adjustments.
   */
  public getTaxClassificationSummary(): {
    allowed: boolean;
    messageAr: string;
    summary?: Record<CurrencyCode, TaxClassificationCurrencySummary>;
  } {
    const auth = this.checkPermission([
      'AGING_VIEW_CUSTOMER',
      'AGING_VIEW_SUPPLIER',
      'MANAGE_FINANCE',
      'APPROVE_FINANCE',
    ]);
    if (!auth.allowed) {
      return {
        allowed: false,
        messageAr: auth.messageAr,
      };
    }
    return {
      allowed: true,
      messageAr: 'تم استخراج ملخص التصنيف الضريبي بنجاح.',
      summary: buildTaxClassificationSummaryPure(this.state),
    };
  }

  public getReservationProfitabilityDetails(reservationId?: string): ReservationProfitabilityDetail[] {
    const targetReservations = reservationId
      ? this.state.reservations.filter((r) => r.id === reservationId)
      : this.state.reservations;

    return targetReservations.map((res) => {
      const hotel = this.state.hotels.find((h) => h.id === res.hotelId);
      const detail = calculateDetailedReservationProfitabilityPure({
        reservation: res,
        costAmendments: this.state.costAmendments,
      });
      if (hotel) {
        detail.hotelNameAr = hotel.nameAr;
      }
      return detail;
    });
  }

  // ============================================================================
  // COMMAND 28 (P1-C) — CUSTOMER CREDIT LIMIT & OVERRIDE GOVERNANCE
  // ============================================================================

  public getCustomerCreditExposure(
    customerId: string,
    currency: CurrencyCode
  ): CustomerCurrencyCreditExposure | null {
    const customer = this.state.customers.find((c) => c.id === customerId);
    if (!customer) return null;
    return calculateCustomerCreditExposureForCurrencyPure({
      customer,
      currency,
      customerTransactions: this.state.customerTransactions,
      reservations: this.state.reservations,
    });
  }

  public getCustomerCreditSummary(customerId: string): CustomerCreditSummary | null {
    const customer = this.state.customers.find((c) => c.id === customerId);
    if (!customer) return null;
    return calculateCustomerCreditSummaryPure({
      customer,
      customerTransactions: this.state.customerTransactions,
      reservations: this.state.reservations,
    });
  }

  public evaluateCustomerCreditOperation(params: {
    customerId: string;
    currency: CurrencyCode;
    operationType: CreditOverrideOperationType;
    targetReservationId?: string | null;
    additionalObligationAmount: number;
    creditOverrideApprovalId?: string | null;
    isDraftOrRequestOnly?: boolean;
  }): CreditOperationCheckResult | null {
    const customer = this.state.customers.find((c) => c.id === params.customerId);
    if (!customer) return null;
    return evaluateCustomerCreditOperationPure({
      customer,
      currency: params.currency,
      operationType: params.operationType,
      targetReservationId: params.targetReservationId,
      additionalObligationAmount: params.additionalObligationAmount,
      customerTransactions: this.state.customerTransactions,
      reservations: this.state.reservations,
      creditOverrideApprovals: this.state.creditOverrideApprovals,
      creditOverrideApprovalId: params.creditOverrideApprovalId,
      isDraftOrRequestOnly: params.isDraftOrRequestOnly,
      asOfIso: getCurrentLocalIsoDate(),
    });
  }

  public async requestCreditOverride(params: {
    customerId: string;
    operationType: CreditOverrideOperationType;
    targetReservationId?: string | null;
    currency: CurrencyCode;
    requestedObligationAmount: number;
    reason: string;
    expiresAt?: string | null;
    idempotencyKey?: string;
  }): Promise<TransactionResult<CreditOverrideApproval>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission([
        'MANAGE_RESERVATIONS',
        'MANAGE_FINANCE',
        'APPROVE_FINANCE',
        'APPROVE_CREDIT_OVERRIDE',
      ]);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = requestCreditOverrideTransactional({
        state: this.state,
        ...params,
        requestedByUserId: activeUser.id,
        requestedByUserName: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async approveCreditOverride(params: {
    approvalId: string;
    decisionNotes: string;
    expectedVersion?: number;
    idempotencyKey?: string;
  }): Promise<TransactionResult<CreditOverrideApproval>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['APPROVE_CREDIT_OVERRIDE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = approveCreditOverrideTransactional({
        state: this.state,
        approvalId: params.approvalId,
        decisionNotes: params.decisionNotes,
        reviewerUserId: activeUser.id,
        reviewerUserName: activeUser.fullName,
        expectedVersion: params.expectedVersion,
        idempotencyKey: params.idempotencyKey,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async rejectCreditOverride(params: {
    approvalId: string;
    decisionNotes: string;
    expectedVersion?: number;
    idempotencyKey?: string;
  }): Promise<TransactionResult<CreditOverrideApproval>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['APPROVE_CREDIT_OVERRIDE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = rejectCreditOverrideTransactional({
        state: this.state,
        approvalId: params.approvalId,
        decisionNotes: params.decisionNotes,
        reviewerUserId: activeUser.id,
        reviewerUserName: activeUser.fullName,
        expectedVersion: params.expectedVersion,
        idempotencyKey: params.idempotencyKey,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async updateCustomerCreditLimit(params: {
    customerId: string;
    currency: CurrencyCode;
    newCreditLimit: number;
    reason: string;
    expectedCustomerVersion?: number;
    idempotencyKey?: string;
  }): Promise<TransactionResult<Customer>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission([
        'APPROVE_CREDIT_OVERRIDE',
        'APPROVE_FINANCE',
        'MANAGE_SETTINGS',
      ]);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = updateCustomerCreditLimitTransactional({
        state: this.state,
        customerId: params.customerId,
        currency: params.currency,
        newCreditLimit: params.newCreditLimit,
        reason: params.reason,
        performedByUserId: activeUser.id,
        performedByUserName: activeUser.fullName,
        expectedCustomerVersion: params.expectedCustomerVersion,
        idempotencyKey: params.idempotencyKey,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  // ============================================================================
  // COMMAND 30 (P1-E) — CANCELLATION, NO-SHOW & PENALTY MANAGEMENT
  // ============================================================================

  public previewReservationCancellationOrNoShow(params: {
    reservationId: string;
    eventType: CancellationEventType;
    eventTimestampIso?: string;
    customCustomerPenaltyAmount?: number | null;
    customSupplierPenaltyAmount?: number | null;
  }): CancellationOrNoShowPreview {
    return previewReservationCancellationOrNoShowPure({
      state: this.state,
      reservationId: params.reservationId,
      eventType: params.eventType,
      eventTimestampIso: params.eventTimestampIso ?? new Date().toISOString(),
      customCustomerPenaltyAmount: params.customCustomerPenaltyAmount,
      customSupplierPenaltyAmount: params.customSupplierPenaltyAmount,
    });
  }

  public async requestPenaltyOverrideApproval(params: {
    reservationId: string;
    operationType: PenaltyOverrideOperationType;
    eventType: CancellationEventType;
    requestedCustomerPenaltyAmount: number;
    requestedSupplierPenaltyAmount: number;
    reason: string;
    idempotencyKey?: string;
  }): Promise<TransactionResult<PenaltyOverrideApproval>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission([
        'MANAGE_RESERVATIONS',
        'MANAGE_FINANCE',
        'APPROVE_FINANCE',
        'APPROVE_CREDIT_OVERRIDE',
      ]);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = requestPenaltyOverrideApprovalTransactional({
        state: this.state,
        ...params,
        requestedByUserId: activeUser.id,
        requestedByUserName: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async approvePenaltyOverrideApproval(params: {
    approvalId: string;
    decisionNotes: string;
    expectedVersion?: number;
    idempotencyKey?: string;
  }): Promise<TransactionResult<PenaltyOverrideApproval>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['APPROVE_FINANCE', 'APPROVE_CREDIT_OVERRIDE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = approvePenaltyOverrideApprovalTransactional({
        state: this.state,
        approvalId: params.approvalId,
        decisionNotes: params.decisionNotes,
        reviewerUserId: activeUser.id,
        reviewerUserName: activeUser.fullName,
        expectedVersion: params.expectedVersion,
        idempotencyKey: params.idempotencyKey,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async executeReservationCancellationOrNoShow(
    input: ExecuteCancellationOrNoShowInput
  ): Promise<TransactionResult<CustomerReservation>> {
    return this.allocationLock.runAtomically(async () => {
      const baseAuth = this.checkPermission(['MANAGE_RESERVATIONS', 'MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!baseAuth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: baseAuth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
        };
      }

      if (input.immediateRefund && input.immediateRefund.refundAmount > 0) {
        const financeAuth = this.checkPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
        if (!financeAuth.allowed) {
          return {
            success: false,
            outcomeStatus: 'FAILED',
            outcomeLabelAr: 'فشلت العملية',
            messageAr: financeAuth.messageAr,
            idempotencyKey: input.idempotencyKey || 'RBAC-DENIED-REFUND',
          };
        }
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = executeReservationCancellationOrNoShowTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedByUserName: activeUser.fullName,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        const nextState: IrmDatabaseSnapshot = { ...this.state, ...tx.committedState };
        if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED') {
          syncReservationCommissionsInDraftPure({
            draft: nextState,
            reservationId: input.reservationId,
            event:
              input.eventType === 'NO_SHOW' ? 'RESERVATION_NO_SHOW' : 'RESERVATION_CANCELLED',
            performedByUserId: activeUser.id,
            performedBy: activeUser.fullName,
            nowIso: new Date().toISOString(),
          });
        }
        this.state = nextState;
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async waiveOrReduceCancellationPenalty(params: {
    reservationId: string;
    newCustomerPenaltyAmount: number;
    newSupplierPenaltyAmount?: number;
    penaltyOverrideApprovalId: string;
    reason: string;
    expectedReservationVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CustomerReservation>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission([
        'APPROVE_FINANCE',
        'APPROVE_CREDIT_OVERRIDE',
        'MANAGE_FINANCE',
        'MANAGE_RESERVATIONS',
      ]);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = waiveOrReduceCancellationPenaltyTransactional({
        state: this.state,
        ...params,
        performedByUserId: activeUser.id,
        performedByUserName: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        const nextState: IrmDatabaseSnapshot = { ...this.state, ...tx.committedState };
        if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED') {
          syncReservationCommissionsInDraftPure({
            draft: nextState,
            reservationId: params.reservationId,
            event: 'PENALTY_WAIVED',
            performedByUserId: activeUser.id,
            performedBy: activeUser.fullName,
            nowIso: new Date().toISOString(),
          });
        }
        this.state = nextState;
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public getCancellationAndNoShowReport(params?: {
    startDate?: string;
    endDate?: string;
    hotelId?: string;
    supplierId?: string;
    customerId?: string;
    currency?: 'ALL' | CurrencyCode;
  }): CancellationAndNoShowReportSummary {
    return buildCancellationAndNoShowReportPure({
      state: this.state,
      ...params,
    });
  }

  // ============================================================================
  // COMMAND 31 (P1-F): INVOICE MANAGEMENT, PAYMENT ALLOCATION, DUE DATES &
  // ACCOUNTS RECEIVABLE / PAYABLE AGING REPOSITORY METHODS
  // ============================================================================

  public async createCustomerInvoice(params: {
    customerId: string;
    currency: CurrencyCode;
    issueDate: string;
    paymentTermCode: InvoicePaymentTermCode;
    customDueDate?: string;
    linkedReservationIds?: string[];
    lineItems?: InvoiceLineItemInput[];
    applyProportionalDiscountAmount?: number;
    notes?: string;
    issueImmediately?: boolean;
    referenceDateIso?: string;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CustomerInvoice>> {
    return this.allocationLock.runAtomically(async () => {
      const createAuth = this.checkPermission(['INVOICE_CREATE']);
      if (!createAuth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: createAuth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      if (params.issueImmediately) {
        const issueAuth = this.checkPermission(['INVOICE_ISSUE']);
        if (!issueAuth.allowed) {
          return {
            success: false,
            outcomeStatus: 'FAILED',
            outcomeLabelAr: 'فشلت العملية',
            messageAr: issueAuth.messageAr,
            idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
          };
        }
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = createCustomerInvoiceTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-CUST-INV-${params.customerId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async createSupplierInvoice(params: {
    supplierId: string;
    supplierReferenceNumber: string;
    currency: CurrencyCode;
    issueDate: string;
    paymentTermCode: InvoicePaymentTermCode;
    customDueDate?: string;
    linkedReservationIds?: string[];
    lineItems?: InvoiceLineItemInput[];
    applyProportionalDiscountAmount?: number;
    inputTaxAmount?: number;
    inputTaxRecoverability?: InputTaxRecoverabilityClassification;
    recoverableInputTaxAmount?: number;
    nonRecoverableInputTaxAmount?: number;
    supplyAmountsExcludeContractTax?: boolean;
    inputTaxIncludedInLineTotals?: boolean;
    notes?: string;
    issueImmediately?: boolean;
    referenceDateIso?: string;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<SupplierInvoice>> {
    return this.allocationLock.runAtomically(async () => {
      const createAuth = this.checkPermission(['INVOICE_CREATE']);
      if (!createAuth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: createAuth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      if (params.issueImmediately) {
        const issueAuth = this.checkPermission(['INVOICE_ISSUE']);
        if (!issueAuth.allowed) {
          return {
            success: false,
            outcomeStatus: 'FAILED',
            outcomeLabelAr: 'فشلت العملية',
            messageAr: issueAuth.messageAr,
            idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
          };
        }
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = createSupplierInvoiceTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-SUP-INV-${params.supplierId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async updateDraftInvoice(params: {
    partyType: InvoicePartyType;
    invoiceId: string;
    issueDate?: string;
    paymentTermCode?: InvoicePaymentTermCode;
    customDueDate?: string;
    supplierReferenceNumber?: string;
    lineItems?: InvoiceLineItemInput[];
    applyProportionalDiscountAmount?: number;
    notes?: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CustomerInvoice | SupplierInvoice>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['INVOICE_EDIT_DRAFT']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = updateDraftInvoiceTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-UPD-INV-${params.invoiceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async issueCustomerInvoice(params: {
    invoiceId: string;
    expectedVersion?: number;
    referenceDateIso?: string;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CustomerInvoice>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['INVOICE_ISSUE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = issueCustomerInvoiceTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-ISS-CINV-${params.invoiceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async issueSupplierInvoice(params: {
    invoiceId: string;
    expectedVersion?: number;
    referenceDateIso?: string;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<SupplierInvoice>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['INVOICE_ISSUE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = issueSupplierInvoiceTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-ISS-SINV-${params.invoiceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async voidInvoice(params: {
    partyType: InvoicePartyType;
    invoiceId: string;
    reason: string;
    expectedVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CustomerInvoice | SupplierInvoice>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['INVOICE_VOID']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = voidInvoiceTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-VOID-INV-${params.invoiceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async updateInvoiceDueDate(params: {
    partyType: InvoicePartyType;
    invoiceId: string;
    paymentTermCode: InvoicePaymentTermCode;
    customDueDate?: string;
    reason: string;
    referenceDateIso?: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CustomerInvoice | SupplierInvoice>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['INVOICE_SETTINGS_MANAGE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = updateInvoiceDueDateTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-DUE-INV-${params.invoiceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async allocateExistingPaymentToInvoices(params: {
    paymentId: string;
    allocations: InvoiceAllocationItemInput[];
    notes?: string;
    referenceDateIso?: string;
    expectedPaymentVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<
    TransactionResult<{
      payment: Payment;
      createdAllocations: InvoicePaymentAllocationRecord[];
      updatedInvoices: Array<CustomerInvoice | SupplierInvoice>;
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['PAYMENT_ALLOCATE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = allocateExistingPaymentToInvoicesTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-ALLOC-PAY-${params.paymentId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        const nextState: IrmDatabaseSnapshot = { ...this.state, ...tx.committedState };
        if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED' && tx.result.data) {
          const affectedResIds = new Set<string>();
          for (const inv of tx.result.data.updatedInvoices) {
            for (const rid of inv.linkedReservationIds ?? []) affectedResIds.add(rid);
            if ('reservationIds' in inv && Array.isArray(inv.reservationIds)) {
              for (const rid of inv.reservationIds) affectedResIds.add(rid);
            }
          }
          const syncNowIso = new Date().toISOString();
          for (const resId of affectedResIds) {
            syncReservationCommissionsInDraftPure({
              draft: nextState,
              reservationId: resId,
              event: 'PAYMENT_RECORDED',
              performedByUserId: activeUser.id,
              performedBy: activeUser.fullName,
              nowIso: syncNowIso,
            });
          }
        }
        this.state = nextState;
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async recordPaymentAndAllocateToInvoices(params: {
    partyType: InvoicePartyType;
    partyId: string;
    paymentAmount: number;
    currency: CurrencyCode;
    method: PaymentMethod;
    financialAccountId: string;
    allocations: InvoiceAllocationItemInput[];
    notes?: string;
    referenceDateIso?: string;
    expectedAccountVersion?: number;
    madToSarRate?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<
    TransactionResult<{
      payment: Payment;
      createdAllocations: InvoicePaymentAllocationRecord[];
      updatedInvoices: Array<CustomerInvoice | SupplierInvoice>;
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['PAYMENT_ALLOCATE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = recordPaymentAndAllocateToInvoicesTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-NEWPAY-ALLOC-${params.partyId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        const nextState: IrmDatabaseSnapshot = { ...this.state, ...tx.committedState };
        if (tx.result.success && tx.result.outcomeStatus !== 'ALREADY_PROCESSED' && tx.result.data) {
          const affectedResIds = new Set<string>();
          for (const inv of tx.result.data.updatedInvoices) {
            for (const rid of inv.linkedReservationIds ?? []) affectedResIds.add(rid);
            if ('reservationIds' in inv && Array.isArray(inv.reservationIds)) {
              for (const rid of inv.reservationIds) affectedResIds.add(rid);
            }
          }
          const syncNowIso = new Date().toISOString();
          for (const resId of affectedResIds) {
            syncReservationCommissionsInDraftPure({
              draft: nextState,
              reservationId: resId,
              event: 'PAYMENT_RECORDED',
              performedByUserId: activeUser.id,
              performedBy: activeUser.fullName,
              nowIso: syncNowIso,
            });
          }
        }
        this.state = nextState;
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async reverseInvoicePaymentAllocation(params: {
    allocationId: string;
    reason: string;
    referenceDateIso?: string;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<
    TransactionResult<{
      allocation: InvoicePaymentAllocationRecord;
      updatedInvoice: CustomerInvoice | SupplierInvoice;
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['INVOICE_ALLOCATION_REVERSE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = reverseInvoicePaymentAllocationTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-REV-IALLOC-${params.allocationId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public async applyInvoiceCreditNoteOrAdjustment(params: {
    partyType: InvoicePartyType;
    invoiceId: string;
    adjustmentType?: InvoiceAdjustmentType;
    noteKind?: 'CREDIT_NOTE' | 'DEBIT_NOTE';
    amount: number;
    direction?: 'REDUCE_TOTAL' | 'INCREASE_TOTAL';
    explicitNetAmount?: number;
    explicitTaxAmount?: number;
    explicitPassThroughAmount?: number;
    explicitBrokerFeeAmount?: number;
    explicitOutputTaxAmount?: number;
    explicitInputTaxAmount?: number;
    requireExplicitTaxBreakdown?: boolean;
    reason: string;
    postLedgerEntry?: boolean;
    referenceDateIso?: string;
    expectedVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CustomerInvoice | SupplierInvoice>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['INVOICE_VOID', 'INVOICE_SETTINGS_MANAGE']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = applyInvoiceCreditNoteOrAdjustmentTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        idempotencyKey:
          params.idempotencyKey ||
          `IDEMP-CN-INV-${params.invoiceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        this.state = { ...this.state, ...tx.committedState };
        await this.commitState(this.state);
      }
      return tx.result;
    });
  }

  public getCustomerAgingReport(params?: {
    referenceDateIso?: string;
    partyId?: string;
    currency?: 'ALL' | CurrencyCode;
    status?: 'ALL' | InvoiceStatus;
    agingBucket?: 'ALL' | AgingBucketKey;
    onlyOverdue?: boolean;
    issueDateFrom?: string;
    issueDateTo?: string;
    dueDateFrom?: string;
    dueDateTo?: string;
  }): {
    allowed: boolean;
    messageAr: string;
    report?: AccountsAgingReportSummary;
  } {
    const auth = this.checkPermission(['AGING_VIEW_CUSTOMER']);
    if (!auth.allowed) {
      return {
        allowed: false,
        messageAr: auth.messageAr,
      };
    }
    return {
      allowed: true,
      messageAr: 'مصرح به.',
      report: buildAccountsAgingReportPure({
        state: this.state,
        partyType: 'CUSTOMER',
        ...params,
      }),
    };
  }

  public getSupplierAgingReport(params?: {
    referenceDateIso?: string;
    partyId?: string;
    currency?: 'ALL' | CurrencyCode;
    status?: 'ALL' | InvoiceStatus;
    agingBucket?: 'ALL' | AgingBucketKey;
    onlyOverdue?: boolean;
    issueDateFrom?: string;
    issueDateTo?: string;
    dueDateFrom?: string;
    dueDateTo?: string;
  }): {
    allowed: boolean;
    messageAr: string;
    report?: AccountsAgingReportSummary;
  } {
    const auth = this.checkPermission(['AGING_VIEW_SUPPLIER']);
    if (!auth.allowed) {
      return {
        allowed: false,
        messageAr: auth.messageAr,
      };
    }
    return {
      allowed: true,
      messageAr: 'مصرح به.',
      report: buildAccountsAgingReportPure({
        state: this.state,
        partyType: 'SUPPLIER',
        ...params,
      }),
    };
  }

  public getCustomerInvoiceCreditOverview(params: {
    customerId: string;
    currency: CurrencyCode;
    referenceDateIso?: string;
  }): CustomerInvoiceCreditOverview | null {
    const cust = this.state.customers.find((c) => c.id === params.customerId);
    if (!cust) return null;
    return buildCustomerInvoiceCreditOverviewPure({
      customer: cust,
      currency: params.currency,
      customerTransactions: this.state.customerTransactions,
      reservations: this.state.reservations,
      customerInvoices: this.state.customerInvoices ?? [],
      referenceDateIso: params.referenceDateIso,
    });
  }

  // ============================================================================
  // COMMAND 32 — INDEPENDENT SALES QUOTATIONS & RESERVATION CONVERSION
  // ============================================================================
  public getSalesQuotations(): SalesQuotation[] {
    return getSalesQuotations(this.state);
  }

  public getSalesQuotationById(quotationId: string): SalesQuotation | null {
    return getSalesQuotationById(this.state, quotationId);
  }

  public async createSalesQuotation(input: CreateSalesQuotationInput): Promise<TransactionResult<SalesQuotation>> {
    const auth = this.checkPermission(['MANAGE_RESERVATIONS', 'MANAGE_CONTRACTS', 'ALL_MODULES']);
    if (!auth.allowed) {
      return {
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: 'فشلت العملية',
        messageAr: auth.messageAr,
        idempotencyKey: '',
        errorCode: 'VALIDATION',
        errorMessageAr: auth.messageAr,
      };
    }
    const activeUser = this.requireAuthenticatedUser(this.state);
    const res = createSalesQuotationTransactional({
      state: this.state,
      input,
      performedBy: activeUser.fullName,
      performedByUserId: activeUser.id,
    });
    if (res.result.success) {
      await this.commitState(res.committedState);
    }
    return res.result;
  }

  public async issueSalesQuotation(quotationId: string): Promise<TransactionResult<SalesQuotation>> {
    const auth = this.checkPermission(['MANAGE_RESERVATIONS', 'MANAGE_CONTRACTS', 'ALL_MODULES']);
    if (!auth.allowed) {
      return {
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: 'فشلت العملية',
        messageAr: auth.messageAr,
        idempotencyKey: '',
        errorCode: 'VALIDATION',
        errorMessageAr: auth.messageAr,
      };
    }
    const activeUser = this.requireAuthenticatedUser(this.state);
    const res = issueSalesQuotationTransactional({
      state: this.state,
      quotationId,
      performedBy: activeUser.fullName,
      performedByUserId: activeUser.id,
    });
    if (res.result.success) {
      await this.commitState(res.committedState);
    }
    return res.result;
  }

  public async acceptOrRejectSalesQuotation(
    quotationId: string,
    action: 'ACCEPTED' | 'REJECTED',
    reason = ''
  ): Promise<TransactionResult<SalesQuotation>> {
    const auth = this.checkPermission(['MANAGE_RESERVATIONS', 'MANAGE_CONTRACTS', 'ALL_MODULES']);
    if (!auth.allowed) {
      return {
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: 'فشلت العملية',
        messageAr: auth.messageAr,
        idempotencyKey: '',
        errorCode: 'VALIDATION',
        errorMessageAr: auth.messageAr,
      };
    }
    const activeUser = this.requireAuthenticatedUser(this.state);
    const res = acceptOrRejectSalesQuotationTransactional({
      state: this.state,
      quotationId,
      action,
      reason,
      performedBy: activeUser.fullName,
      performedByUserId: activeUser.id,
    });
    if (res.result.success) {
      await this.commitState(res.committedState);
    }
    return res.result;
  }

  public async cancelSalesQuotation(quotationId: string, reason: string): Promise<TransactionResult<SalesQuotation>> {
    const auth = this.checkPermission(['MANAGE_RESERVATIONS', 'MANAGE_CONTRACTS', 'ALL_MODULES']);
    if (!auth.allowed) {
      return {
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: 'فشلت العملية',
        messageAr: auth.messageAr,
        idempotencyKey: '',
        errorCode: 'VALIDATION',
        errorMessageAr: auth.messageAr,
      };
    }
    const activeUser = this.requireAuthenticatedUser(this.state);
    const res = cancelSalesQuotationTransactional({
      state: this.state,
      quotationId,
      reason,
      performedBy: activeUser.fullName,
      performedByUserId: activeUser.id,
    });
    if (res.result.success) {
      await this.commitState(res.committedState);
    }
    return res.result;
  }

  public async convertQuotationToReservation(params: {
    quotationId: string;
    leadGuestName: string;
    leadGuestPhone?: string;
    status?: BookingStatus;
    initialPayment?: {
      amount: number;
      financialAccountId: string;
      method: PaymentMethod;
    };
    creditOverrideApprovalId?: string | null;
  }): Promise<TransactionResult<{ quotation: SalesQuotation; reservation: CustomerReservation }>> {
    const auth = this.checkPermission(['MANAGE_RESERVATIONS', 'ALL_MODULES']);
    if (!auth.allowed) {
      return {
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: 'فشلت العملية',
        messageAr: auth.messageAr,
        idempotencyKey: '',
        errorCode: 'VALIDATION',
        errorMessageAr: auth.messageAr,
      };
    }
    const activeUser = this.requireAuthenticatedUser(this.state);
    const res = convertQuotationToReservationTransactional({
      state: this.state,
      ...params,
      performedBy: activeUser.fullName,
      performedByUserId: activeUser.id,
    });
    if (res.result.success) {
      if (res.result.outcomeStatus !== 'ALREADY_PROCESSED' && res.result.data?.reservation) {
        syncReservationCommissionsInDraftPure({
          draft: res.committedState,
          reservationId: res.result.data.reservation.id,
          event: 'QUOTATION_CONVERTED',
          performedByUserId: activeUser.id,
          performedBy: activeUser.fullName,
          nowIso: new Date().toISOString(),
        });
      }
      await this.commitState(res.committedState);
    }
    return res.result;
  }

  // ============================================================================
  // COMMAND 33 (P2-B) — BULK HOTEL INVENTORY MANAGEMENT & SAFE AVAILABILITY
  // ============================================================================

  public getInventoryAdjustments(): InventoryAdjustmentRecord[] {
    return getInventoryAdjustments(this.state);
  }

  public previewBulkContractInventoryAdjustment(
    input: BulkInventoryAdjustmentInput,
    referenceTodayIso?: string
  ): BulkInventoryAdjustmentPreview {
    return previewBulkInventoryAdjustmentPure({
      state: this.state,
      input,
      referenceTodayIso: referenceTodayIso ?? getCurrentLocalIsoDate(),
      nowIso: new Date().toISOString(),
    });
  }

  public async bulkAdjustContractInventory(
    input: BulkInventoryAdjustmentInput,
    options?: {
      referenceTodayIso?: string;
      nowIso?: string;
      idempotencyKey?: string;
      simulatedFailure?: SimulatedFailureMode;
    }
  ): Promise<TransactionResult<InventoryAdjustmentRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['ADJUST_INVENTORY', 'MANAGE_CONTRACTS']);
      if (!auth.allowed) {
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: options?.idempotencyKey || input.idempotencyKey || '',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
        };
      }

      const activeUser = this.requireAuthenticatedUser(this.state);
      const res = bulkAdjustContractInventoryTransactional({
        state: this.state,
        input,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        referenceTodayIso: options?.referenceTodayIso ?? getCurrentLocalIsoDate(),
        nowIso: options?.nowIso ?? new Date().toISOString(),
        idempotencyKey: options?.idempotencyKey ?? input.idempotencyKey,
        simulatedFailure: options?.simulatedFailure ?? input.simulatedFailure ?? 'NONE',
      });

      if (res.result.success && res.result.outcomeStatus === 'COMPLETED') {
        await this.commitState(res.committedState);
      }
      return res.result;
    });
  }

  // ============================================================================
  // ORDER 06: SEED VS REAL PRODUCTION DATA MANAGEMENT
  // ============================================================================
  public async clearSeedDataKeepProduction(): Promise<{
    clearedSeedHotels: number;
    clearedSeedContracts: number;
    clearedSeedReservations: number;
    messageAr: string;
  }> {
    const auth = this.checkPermission(['MANAGE_SETTINGS']);
    if (!auth.allowed) {
      throw new Error(auth.messageAr);
    }

    const draft = structuredClone(this.state);
    const seedHotelIds = new Set(draft.hotels.filter((h) => h.dataSource === 'SEED').map((h) => h.id));
    const seedContractIds = new Set(draft.contracts.filter((c) => c.dataSource === 'SEED').map((c) => c.id));
    const seedResIds = new Set(draft.reservations.filter((r) => r.dataSource === 'SEED').map((r) => r.id));

    draft.hotels = draft.hotels.filter((h) => h.dataSource !== 'SEED');
    draft.suppliers = draft.suppliers.filter((s) => s.dataSource !== 'SEED');
    draft.contracts = draft.contracts.filter((c) => c.dataSource !== 'SEED');
    draft.customers = draft.customers.filter((cu) => cu.dataSource !== 'SEED');
    draft.reservations = draft.reservations.filter((r) => r.dataSource !== 'SEED');
    draft.supplierRequests = draft.supplierRequests.filter((sr) => sr.dataSource !== 'SEED');
    draft.payments = draft.payments.filter((p) => p.dataSource !== 'SEED');
    draft.customerInvoices = (draft.customerInvoices ?? []).filter((inv) => inv.dataSource !== 'SEED');
    draft.supplierInvoices = (draft.supplierInvoices ?? []).filter((inv) => inv.dataSource !== 'SEED');
    draft.invoicePaymentAllocations = (draft.invoicePaymentAllocations ?? []).filter(
      (a) => !a.id.startsWith('IALLOC-SEED-')
    );
    draft.inventoryLedger = draft.inventoryLedger.filter((l) => !seedContractIds.has(l.contractId));
    draft.inventoryAdjustments = (draft.inventoryAdjustments ?? []).filter(
      (a) => a.dataSource !== 'SEED' && !seedContractIds.has(a.contractId)
    );
    draft.customerTransactions = draft.customerTransactions.filter((t) => !seedResIds.has(t.reservationId || ''));
    draft.supplierTransactions = draft.supplierTransactions.filter((t) => !seedResIds.has(t.reservationId || ''));

    draft.systemMigrationMetadata = {
      ...(draft.systemMigrationMetadata ?? {
        schemaVersion: 42,
        usersAndRolesSeededVersion: 1,
        permissionCatalogMigratedVersion: 1,
        demoOperationalDataCleanedVersion: 0,
        appliedMigrations: [],
        lastMigratedAt: new Date().toISOString(),
      }),
      demoOperationalDataCleanedVersion: 1,
      isCleanProductionMode: true,
      lastMigratedAt: new Date().toISOString(),
    };

    this.appendAudit(
      draft,
      'UPDATE',
      'SystemDatabase',
      'SYS-CLEAN-SEED',
      'MIXED_DATA',
      'PRODUCTION_ONLY',
      'تطهير البيانات النموذجية للبدء في بيئة تشغيلية حقيقية 100% (مع منع إعادة الإدراج التلقائي)'
    );
    await this.commitState(draft);
    return {
      clearedSeedHotels: seedHotelIds.size,
      clearedSeedContracts: seedContractIds.size,
      clearedSeedReservations: seedResIds.size,
      messageAr: 'تم بنجاح تفريغ البيانات النموذجية والتحول إلى بيئة تشغيلية نظيفة مقتصرة على مدخلاتك الحقيقية.',
    };
  }

  public async initializeCleanProductionDatabase(): Promise<{ success: boolean; messageAr: string }> {
    const auth = this.checkPermission(['MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return { success: false, messageAr: auth.messageAr };
    }
    const clean = createCleanProductionSnapshot();
    const currentAdmin = this.state.users.find((u) => u.id === this.activeSession?.userId);
    if (currentAdmin) {
      clean.users = [structuredClone(currentAdmin)];
      clean.activeUserId = currentAdmin.id;
      clean.sessions = this.activeSession ? [structuredClone(this.activeSession)] : [];
      if (clean.systemMigrationMetadata) {
        clean.systemMigrationMetadata.firstRunAdminCompleted = true;
      }
    }
    await this.commitState(clean);
    return {
      success: true,
      messageAr: 'تم تهيئة قاعدة بيانات إنتاجية نظيفة بالكامل دون بيانات تجريبية مع الإبقاء على حساب المدير الحالي.',
    };
  }

  /**
   * FINAL-04: Production-level prohibition on overwriting live data with training/demo seed data.
   * Training scenarios are restricted strictly to the isolated in-memory SimulationCenterEngine sandbox.
   */
  public async restoreInitialSeedData(): Promise<{ messageAr: string }> {
    throw new Error(
      'تم حظر استعادة البيانات النموذجية في قاعدة بيانات الإنتاج لحماية البيانات الحقيقية. تتوفر بيانات التدريب حصرياً داخل مركز المحاكاة المعزول.'
    );
  }

  // ============================================================================
  // COMMAND 34 (P2-C) — UNIFIED DOCUMENT & ATTACHMENT MANAGEMENT SYSTEM
  // Offline-First: metadata in snapshot, binary payloads strictly isolated in
  // sqliteEngine attachment_blobs store with SHA-256 deduplication & rollback.
  // ============================================================================

  private getActiveUserPermissions(draft: IrmDatabaseSnapshot = this.state): string[] {
    const activeUser = this.getActiveUser(draft);
    if (!activeUser) return [];
    const role = draft.roles.find((r) => r.id === activeUser.roleId);
    if (!role || role.isRetired) return [];
    return role.permissions ?? [];
  }

  private resolveEntityReferenceInfo(
    draft: IrmDatabaseSnapshot,
    entityType: AttachmentEntityType,
    entityId: string
  ): { exists: boolean; referenceCode: string; labelAr: string } {
    switch (entityType) {
      case 'CUSTOMER': {
        const c = draft.customers.find((x) => x.id === entityId);
        return { exists: Boolean(c), referenceCode: c?.code || entityId, labelAr: c?.fullName || entityId };
      }
      case 'SUPPLIER': {
        const s = draft.suppliers.find((x) => x.id === entityId);
        return { exists: Boolean(s), referenceCode: s?.code || entityId, labelAr: s?.tradeName || entityId };
      }
      case 'HOTEL': {
        const h = draft.hotels.find((x) => x.id === entityId);
        return { exists: Boolean(h), referenceCode: h?.code || entityId, labelAr: h?.nameAr || entityId };
      }
      case 'CONTRACT': {
        const c = draft.contracts.find((x) => x.id === entityId);
        return { exists: Boolean(c), referenceCode: c?.contractNumber || entityId, labelAr: c?.contractNumber || entityId };
      }
      case 'RESERVATION': {
        const r = draft.reservations.find((x) => x.id === entityId);
        return { exists: Boolean(r), referenceCode: r?.reservationNumber || entityId, labelAr: r?.reservationNumber || entityId };
      }
      case 'SUPPLIER_REQUEST': {
        const sr = draft.supplierRequests.find((x) => x.id === entityId);
        return { exists: Boolean(sr), referenceCode: sr?.requestNumber || entityId, labelAr: sr?.requestNumber || entityId };
      }
      case 'CUSTOMER_INVOICE': {
        const inv = (draft.customerInvoices || []).find((x) => x.id === entityId);
        return { exists: Boolean(inv), referenceCode: inv?.invoiceNumber || entityId, labelAr: inv?.invoiceNumber || entityId };
      }
      case 'SUPPLIER_INVOICE': {
        const inv = (draft.supplierInvoices || []).find((x) => x.id === entityId);
        return { exists: Boolean(inv), referenceCode: inv?.invoiceNumber || entityId, labelAr: inv?.invoiceNumber || entityId };
      }
      case 'PAYMENT': {
        const p = draft.payments.find((x) => x.id === entityId);
        return { exists: Boolean(p), referenceCode: p?.referenceNumber || entityId, labelAr: p?.referenceNumber || entityId };
      }
      case 'EXPENSE': {
        const exp = (draft.expenses || []).find((x) => x.id === entityId);
        return { exists: Boolean(exp), referenceCode: exp?.referenceNumber || entityId, labelAr: exp?.referenceNumber || entityId };
      }
      case 'SALES_QUOTATION': {
        const q = (draft.salesQuotations || []).find((x) => x.id === entityId);
        return { exists: Boolean(q), referenceCode: q?.quotationNumber || entityId, labelAr: q?.quotationNumber || entityId };
      }
      default:
        return { exists: false, referenceCode: entityId, labelAr: entityId };
    }
  }

  public canCurrentUserPerformAttachmentAction(
    action: AttachmentActionType,
    entityType?: AttachmentEntityType
  ): { allowed: boolean; messageAr: string } {
    return canUserPerformAttachmentActionPure({
      userPermissions: this.getActiveUserPermissions(this.state),
      action,
      entityType,
    });
  }

  public getAttachmentsForEntity(
    entityType: AttachmentEntityType,
    entityId: string
  ): Attachment[] {
    const auth = canUserPerformAttachmentActionPure({
      userPermissions: this.getActiveUserPermissions(this.state),
      action: 'VIEW',
      entityType,
    });
    if (!auth.allowed) {
      return [];
    }
    return structuredClone(
      (this.state.attachments || []).filter((att) =>
        isAttachmentLinkedToEntityPure(att, entityType, entityId)
      )
    );
  }

  public getAllAccessibleAttachments(): Attachment[] {
    const perms = this.getActiveUserPermissions(this.state);
    const list = (this.state.attachments || []).filter((att) => {
      if (att.status === 'DELETED') return false;
      const links = getNormalizedAttachmentLinksPure(att);
      const entityTypes = links.map((l) => l.entityType);
      const check = canUserPerformAttachmentActionPure({
        userPermissions: perms,
        action: 'VIEW',
        linkedEntityTypes: entityTypes.length > 0 ? entityTypes : undefined,
      });
      return check.allowed;
    });
    return structuredClone(list);
  }

  public async collectActiveAttachmentBlobsForBackup(
    snapshot: IrmDatabaseSnapshot = this.state
  ): Promise<Record<string, Uint8Array>> {
    const blobs: Record<string, Uint8Array> = {};
    for (const att of snapshot.attachments || []) {
      if (att.hasBinaryContent && att.storageRef && att.status !== 'DELETED') {
        if (blobs[att.storageRef]) continue;
        const stored = await sqliteEngine.loadAttachmentBlob(att.storageRef);
        if (!stored || stored.bytes.byteLength === 0) {
          throw new Error(
            `فشل تجهيز النسخة الاحتياطية: الملف الثنائي للمرفق (${att.fileName || att.id}) مفقود من التخزين المحلي (${att.storageRef}).`
          );
        }
        const computedSha = await sqliteEngine.computeSha256(stored.bytes);
        if (att.sha256Hash && computedSha.toLowerCase() !== att.sha256Hash.toLowerCase()) {
          throw new Error(
            `فشل تجهيز النسخة الاحتياطية: بصمة SHA-256 للملف (${att.fileName || att.id}) لا تطابق السجل الموثق.`
          );
        }
        blobs[att.storageRef] = stored.bytes;
      }
    }
    return blobs;
  }

  /**
   * Imports a validated binary attachment into local attachment_blobs storage and links metadata atomically.
   * Supports SHA-256 deduplication (single physical blob shared across linked records) and full rollback on failure.
   */
  public async importAttachment(input: ImportAttachmentInput): Promise<ImportAttachmentOutcome> {
    return this.allocationLock.runAtomically(async () => {
      const perms = this.getActiveUserPermissions(this.state);
      const auth = canUserPerformAttachmentActionPure({
        userPermissions: perms,
        action: 'IMPORT',
        entityType: input.linkedEntityType,
      });
      if (!auth.allowed) {
        return {
          success: false,
          errorCode: 'UNAUTHORIZED_IMPORT',
          messageAr: auth.messageAr,
        };
      }

      // Verify related business entity exists
      const entityInfo = this.resolveEntityReferenceInfo(
        this.state,
        input.linkedEntityType,
        input.linkedEntityId
      );
      if (!entityInfo.exists) {
        return {
          success: false,
          errorCode: 'ENTITY_NOT_FOUND',
          messageAr: `تعذر ربط المرفق: السجل المستهدف (${getAttachmentEntityLabelArPure(input.linkedEntityType)} — ${input.linkedEntityId}) غير موجود.`,
        };
      }

      // Strict file security validation (path traversal, extension allowlist, size limit, MIME & magic-byte check)
      const validation = validateAttachmentFilePure({
        originalFileName: input.originalFileName,
        declaredMimeType: input.declaredMimeType,
        bytes: input.bytes,
        maxFileSizeBytes: input.maxFileSizeBytes ?? ATTACHMENT_LIMITS.DEFAULT_MAX_FILE_SIZE_BYTES,
      });
      if (
        !validation.valid ||
        !validation.sanitizedOriginalFileName ||
        !validation.normalizedExtension ||
        !validation.canonicalMimeType
      ) {
        return {
          success: false,
          errorCode: validation.errorCode || 'VALIDATION_FAILED',
          messageAr: validation.errorMessageAr || 'فشل التحقق الأمني من الملف المرفق.',
        };
      }

      const sha256Hash = await sqliteEngine.computeSha256(input.bytes);
      const storageRef = buildAttachmentStorageRefPure(sha256Hash);
      const nowIso = new Date().toISOString();
      const todayIso = nowIso.slice(0, 10);
      const draft = structuredClone(this.state);
      const activeUser = this.requireAuthenticatedUser(draft);
      const refCode = (input.referenceCode || entityInfo.referenceCode || input.linkedEntityId).trim();

      // Check SHA-256 duplicate in active attachments
      const existingByHash = (draft.attachments || []).find(
        (a) => a.status !== 'DELETED' && a.sha256Hash?.toLowerCase() === sha256Hash.toLowerCase()
      );

      if (existingByHash) {
        const links = getNormalizedAttachmentLinksPure(existingByHash);
        const alreadyLinkedHere = links.some(
          (l) => l.entityType === input.linkedEntityType && l.entityId === input.linkedEntityId
        );

        if (alreadyLinkedHere) {
          return {
            success: true,
            duplicateDetected: true,
            reusedExistingBlob: true,
            linkedExistingAttachment: false,
            messageAr: `تم اكتشاف ملف مكرر مطابق تماماً (SHA-256) ومرتبط بالفعل بهذا السجل (${existingByHash.displayFileName || existingByHash.title}). لم يتم إنشاء نسخة مكررة.`,
            attachment: structuredClone(existingByHash),
          };
        }

        // Duplicate content imported onto a different entity: link safely to the SAME single physical file!
        const newLink: AttachmentEntityLink = {
          entityType: input.linkedEntityType,
          entityId: input.linkedEntityId,
          referenceCode: refCode,
          linkedAt: nowIso,
          linkedBy: activeUser.fullName,
          linkedByUserId: activeUser.id,
        };
        existingByHash.links = [...links, newLink];
        existingByHash.version = (existingByHash.version ?? 1) + 1;
        if (input.retentionProtected) {
          existingByHash.retentionProtected = true;
        }

        // Ensure physical blob exists in local store (self-heal if missing)
        let createdNewBlobOnDup = false;
        const blobExists = await sqliteEngine.hasAttachmentBlob(storageRef);
        if (!blobExists) {
          await sqliteEngine.saveAttachmentBlob({
            storageRef,
            sha256Hash,
            mimeType: validation.canonicalMimeType,
            bytes: input.bytes,
            createdAt: nowIso,
          });
          createdNewBlobOnDup = true;
          existingByHash.hasBinaryContent = true;
          existingByHash.storageRef = storageRef;
        }

        this.appendAudit(
          draft,
          'DOCUMENT',
          'Attachment',
          existingByHash.id,
          `Links: ${links.length}`,
          `Links: ${existingByHash.links.length} (+${input.linkedEntityType}:${refCode})`,
          `اكتشاف ملف مطابق عبر SHA-256 وربطه بنفس الملف الفعلي دون تكرار التخزين`
        );

        try {
          if (input.simulatedFailure === 'FAIL_AFTER_BLOB_WRITE' || input.simulatedFailure === 'FAIL_ON_COMMIT') {
            throw new Error('SIMULATED_IMPORT_COMMIT_FAILURE');
          }
          await this.commitState(draft);
        } catch (err: any) {
          if (createdNewBlobOnDup) {
            try {
              await sqliteEngine.deleteAttachmentBlob(storageRef);
            } catch {
              // ignore rollback cleanup errors
            }
          }
          return {
            success: false,
            errorCode: 'ROLLBACK_ON_FAILURE',
            messageAr: `فشل حفظ ربط المرفق وتم التراجع الكامل دون ترك سجلات جزئية: ${err?.message || err}`,
          };
        }

        return {
          success: true,
          duplicateDetected: true,
          reusedExistingBlob: true,
          linkedExistingAttachment: true,
          messageAr: `تم اكتشاف ملف مطابق (SHA-256) وربطه بنجاح بـ (${getAttachmentEntityLabelArPure(input.linkedEntityType)}: ${refCode}) مع الاحتفاظ بملف فعلي واحد في التخزين المحلي.`,
          attachment: structuredClone(existingByHash),
        };
      }

      // Brand-new physical file import: write binary blob FIRST, then commit metadata atomically
      const blobAlreadyStored = await sqliteEngine.hasAttachmentBlob(storageRef);
      let createdNewBlob = false;

      try {
        if (!blobAlreadyStored) {
          await sqliteEngine.saveAttachmentBlob({
            storageRef,
            sha256Hash,
            mimeType: validation.canonicalMimeType,
            bytes: input.bytes,
            createdAt: nowIso,
          });
          createdNewBlob = true;
        }

        if (input.simulatedFailure === 'FAIL_AFTER_BLOB_WRITE') {
          throw new Error('SIMULATED_FAILURE_AFTER_BLOB_WRITE');
        }

        const displayTitle =
          (input.displayFileName || '').trim().slice(0, ATTACHMENT_LIMITS.MAX_DISPLAY_NAME_LENGTH) ||
          validation.sanitizedOriginalFileName.replace(/\.[^/.]+$/, '');

        const cleanDesc = (input.description || '')
          .trim()
          .slice(0, ATTACHMENT_LIMITS.MAX_DESCRIPTION_LENGTH);
        const cleanTags = normalizeTagsPure(input.tags);
        const category: AttachmentCategory =
          input.category || defaultCategoryForEntityPure(input.linkedEntityType);

        const attId = `ATT-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
        const initialLink: AttachmentEntityLink = {
          entityType: input.linkedEntityType,
          entityId: input.linkedEntityId,
          referenceCode: refCode,
          linkedAt: nowIso,
          linkedBy: activeUser.fullName,
          linkedByUserId: activeUser.id,
        };

        const created: Attachment = {
          id: attId,
          title: displayTitle,
          displayFileName: displayTitle,
          fileName: validation.sanitizedOriginalFileName,
          originalFileName: validation.sanitizedOriginalFileName,
          mimeType: validation.canonicalMimeType,
          fileExtension: validation.normalizedExtension,
          sizeBytes: input.bytes.byteLength,
          sha256Hash,
          category,
          linkedEntityType: input.linkedEntityType,
          linkedEntityId: input.linkedEntityId,
          links: [initialLink],
          referenceCode: refCode,
          uploadedAt: todayIso,
          uploadedBy: activeUser.fullName,
          uploadedByUserId: activeUser.id,
          description: cleanDesc,
          tags: cleanTags,
          storageRef,
          status: 'ACTIVE',
          retentionProtected: Boolean(input.retentionProtected),
          hasBinaryContent: true,
          contentPreview:
            cleanDesc ||
            `ملف محلي موثق (${validation.sanitizedOriginalFileName} — SHA-256: ${sha256Hash.slice(0, 12)}...)`,
          version: 1,
          dataSource: 'PRODUCTION',
        };

        draft.attachments.unshift(created);
        this.appendAudit(
          draft,
          'DOCUMENT',
          'Attachment',
          created.id,
          '—',
          `${created.displayFileName} (${created.fileName}, ${created.sizeBytes}B, SHA256:${sha256Hash.slice(0, 12)}) -> ${input.linkedEntityType}:${refCode}`,
          `استيراد وحفظ مرفق ثنائي محلي موثق لـ ${getAttachmentEntityLabelArPure(input.linkedEntityType)} (${refCode})`
        );

        if (input.simulatedFailure === 'FAIL_ON_COMMIT') {
          throw new Error('SIMULATED_FAILURE_ON_COMMIT');
        }

        await this.commitState(draft);

        return {
          success: true,
          duplicateDetected: false,
          reusedExistingBlob: blobAlreadyStored,
          linkedExistingAttachment: false,
          messageAr: `تم استيراد وحفظ المستند «${created.displayFileName}» محلياً والتحقق من بصمته (SHA-256) بنجاح.`,
          attachment: structuredClone(created),
        };
      } catch (err: any) {
        // Strict atomic rollback: remove newly written binary blob if metadata commit failed
        if (createdNewBlob) {
          try {
            await sqliteEngine.deleteAttachmentBlob(storageRef);
          } catch {
            // ignore secondary cleanup failure
          }
        }
        return {
          success: false,
          errorCode: 'IMPORT_ROLLED_BACK',
          messageAr: `فشل استيراد المرفق وتم التراجع الذري الكامل دون ترك ملفات أو بيانات يتيمة: ${err?.message || err}`,
        };
      }
    });
  }

  /**
   * Loads and SHA-256 verifies the binary content of an attachment for download or in-app preview.
   * Strictly enforces RBAC + related entity permissions.
   */
  public async downloadAttachment(
    attachmentId: string,
    options?: { recordAudit?: boolean }
  ): Promise<AttachmentDownloadOutcome> {
    const att = (this.state.attachments || []).find((a) => a.id === attachmentId);
    if (!att || att.status === 'DELETED') {
      return {
        success: false,
        errorCode: 'NOT_FOUND',
        messageAr: `المرفق (${attachmentId}) غير موجود أو تم حذفه.`,
      };
    }

    const links = getNormalizedAttachmentLinksPure(att);
    const auth = canUserPerformAttachmentActionPure({
      userPermissions: this.getActiveUserPermissions(this.state),
      action: 'DOWNLOAD',
      linkedEntityTypes: links.length > 0 ? links.map((l) => l.entityType) : undefined,
    });
    if (!auth.allowed) {
      return {
        success: false,
        errorCode: 'UNAUTHORIZED_DOWNLOAD',
        messageAr: auth.messageAr,
      };
    }

    if (att.hasBinaryContent && att.storageRef) {
      const stored = await sqliteEngine.loadAttachmentBlob(att.storageRef);
      if (!stored || stored.bytes.byteLength === 0) {
        return {
          success: false,
          errorCode: 'BINARY_MISSING',
          messageAr: `تعذر تنزيل المرفق (${att.displayFileName || att.title}): البيانات الثنائية مفقودة من التخزين المحلي (${att.storageRef}).`,
        };
      }
      const computedSha = await sqliteEngine.computeSha256(stored.bytes);
      if (att.sha256Hash && computedSha.toLowerCase() !== att.sha256Hash.toLowerCase()) {
        return {
          success: false,
          errorCode: 'SHA256_CORRUPTED',
          messageAr: `تم إيقاف التنزيل: بصمة SHA-256 للملف (${att.fileName}) غير مطابقة — الملف تالف في التخزين المحلي.`,
          sha256Verified: false,
        };
      }

      if (options?.recordAudit) {
        const draft = structuredClone(this.state);
        this.appendAudit(
          draft,
          'DOCUMENT',
          'Attachment',
          att.id,
          att.fileName,
          `DOWNLOAD_VERIFIED (SHA256:${computedSha.slice(0, 12)})`,
          `تنزيل/تصدير النسخة الأصلية للمرفق (${att.displayFileName || att.title})`
        );
        await this.commitState(draft);
      }

      return {
        success: true,
        messageAr: 'تم استرجاع الملف الأصلي والتحقق من بصمته (SHA-256) بنجاح.',
        attachment: structuredClone(att),
        bytes: stored.bytes,
        mimeType: att.mimeType,
        fileName: att.originalFileName || att.fileName,
        sha256Verified: true,
      };
    }

    // Legacy seed/v1 metadata-only attachment fallback
    const fallbackBytes = new TextEncoder().encode(att.contentPreview || att.title);
    return {
      success: true,
      messageAr: 'تم تجهيز ملخص المستند المرجعي (سجل وصفي بدون ملف ثنائي مرفق).',
      attachment: structuredClone(att),
      bytes: fallbackBytes,
      mimeType: 'text/plain;charset=utf-8',
      fileName: `${(att.fileName || att.id).replace(/\.[^/.]+$/, '')}_summary.txt`,
      sha256Verified: false,
    };
  }

  /**
   * Renames display title and updates description, tags, category, or retention flag
   * WITHOUT altering originalFileName, sha256Hash, or the physical stored binary file.
   */
  public async updateAttachmentMetadata(
    input: UpdateAttachmentMetadataInput
  ): Promise<{ success: boolean; errorCode?: string; messageAr: string; attachment?: Attachment }> {
    return this.allocationLock.runAtomically(async () => {
      const draft = structuredClone(this.state);
      const att = (draft.attachments || []).find((a) => a.id === input.attachmentId);
      if (!att || att.status === 'DELETED') {
        return {
          success: false,
          errorCode: 'NOT_FOUND',
          messageAr: `المرفق (${input.attachmentId}) غير موجود.`,
        };
      }

      const links = getNormalizedAttachmentLinksPure(att);
      const auth = canUserPerformAttachmentActionPure({
        userPermissions: this.getActiveUserPermissions(draft),
        action: 'EDIT_METADATA',
        linkedEntityTypes: links.length > 0 ? links.map((l) => l.entityType) : undefined,
      });
      if (!auth.allowed) {
        return {
          success: false,
          errorCode: 'UNAUTHORIZED_EDIT',
          messageAr: auth.messageAr,
        };
      }

      const prevSummary = `${att.displayFileName || att.title} | tags:[${(att.tags || []).join(',')}]`;

      if (typeof input.displayFileName === 'string') {
        const cleanTitle = input.displayFileName.trim().slice(0, ATTACHMENT_LIMITS.MAX_DISPLAY_NAME_LENGTH);
        if (!cleanTitle) {
          return {
            success: false,
            errorCode: 'INVALID_TITLE',
            messageAr: 'عنوان العرض للمستند لا يمكن أن يكون فارغاً.',
          };
        }
        att.displayFileName = cleanTitle;
        att.title = cleanTitle;
      }

      if (typeof input.description === 'string') {
        att.description = input.description.trim().slice(0, ATTACHMENT_LIMITS.MAX_DESCRIPTION_LENGTH);
        if (att.description) {
          att.contentPreview = att.description;
        }
      }

      if (Array.isArray(input.tags)) {
        att.tags = normalizeTagsPure(input.tags);
      }

      if (input.category) {
        att.category = input.category;
      }

      if (typeof input.retentionProtected === 'boolean') {
        // Removing retention protection requires admin/delete privilege
        if (!input.retentionProtected && att.retentionProtected) {
          const deleteAuth = canUserPerformAttachmentActionPure({
            userPermissions: this.getActiveUserPermissions(draft),
            action: 'PHYSICAL_DELETE',
          });
          if (!deleteAuth.allowed) {
            return {
              success: false,
              errorCode: 'RETENTION_UNLOCK_DENIED',
              messageAr: 'فك حماية الاحتفاظ القانوني يتطلب صلاحية المدير العام.',
            };
          }
        }
        att.retentionProtected = input.retentionProtected;
      }

      att.version = (att.version ?? 1) + 1;
      const newSummary = `${att.displayFileName || att.title} | tags:[${(att.tags || []).join(',')}]`;

      this.appendAudit(
        draft,
        'DOCUMENT',
        'Attachment',
        att.id,
        prevSummary,
        newSummary,
        'تحديث البيانات الوصفية للمستند دون المساس بالملف الأصلي'
      );

      await this.commitState(draft);
      return {
        success: true,
        messageAr: `تم تحديث بيانات المستند «${att.displayFileName || att.title}» بنجاح مع الحفاظ على الملف الأصلي.`,
        attachment: structuredClone(att),
      };
    });
  }

  /**
   * Links an existing stored attachment to an additional business entity while preserving ONE physical binary file.
   */
  public async linkAttachmentToEntity(
    input: LinkAttachmentInput
  ): Promise<{ success: boolean; errorCode?: string; messageAr: string; attachment?: Attachment }> {
    return this.allocationLock.runAtomically(async () => {
      const draft = structuredClone(this.state);
      const att = (draft.attachments || []).find((a) => a.id === input.attachmentId);
      if (!att || att.status === 'DELETED') {
        return {
          success: false,
          errorCode: 'NOT_FOUND',
          messageAr: `المرفق (${input.attachmentId}) غير موجود.`,
        };
      }

      const auth = canUserPerformAttachmentActionPure({
        userPermissions: this.getActiveUserPermissions(draft),
        action: 'LINK',
        entityType: input.entityType,
      });
      if (!auth.allowed) {
        return {
          success: false,
          errorCode: 'UNAUTHORIZED_LINK',
          messageAr: auth.messageAr,
        };
      }

      const entityInfo = this.resolveEntityReferenceInfo(draft, input.entityType, input.entityId);
      if (!entityInfo.exists) {
        return {
          success: false,
          errorCode: 'ENTITY_NOT_FOUND',
          messageAr: `السجل المستهدف للربط (${getAttachmentEntityLabelArPure(input.entityType)}: ${input.entityId}) غير موجود.`,
        };
      }

      const links = getNormalizedAttachmentLinksPure(att);
      if (links.some((l) => l.entityType === input.entityType && l.entityId === input.entityId)) {
        return {
          success: true,
          messageAr: 'المستند مرتبط بالفعل بهذا السجل.',
          attachment: structuredClone(att),
        };
      }

      const activeUser = this.requireAuthenticatedUser(draft);
      const refCode = (input.referenceCode || entityInfo.referenceCode || input.entityId).trim();
      const newLink: AttachmentEntityLink = {
        entityType: input.entityType,
        entityId: input.entityId,
        referenceCode: refCode,
        linkedAt: new Date().toISOString(),
        linkedBy: activeUser.fullName,
        linkedByUserId: activeUser.id,
      };

      att.links = [...links, newLink];
      if (!att.linkedEntityId || att.linkedEntityId === 'UNLINKED') {
        att.linkedEntityType = input.entityType;
        att.linkedEntityId = input.entityId;
        att.referenceCode = refCode;
      }
      if (att.status === 'ARCHIVED') {
        att.status = 'ACTIVE';
      }
      att.version = (att.version ?? 1) + 1;

      this.appendAudit(
        draft,
        'DOCUMENT',
        'Attachment',
        att.id,
        `Links: ${links.length}`,
        `Links: ${att.links.length} (+${input.entityType}:${refCode})`,
        `ربط مستند قائم بسجل إضافي (${getAttachmentEntityLabelArPure(input.entityType)}: ${refCode}) مع وحدة الملف الفعلي`
      );

      await this.commitState(draft);
      return {
        success: true,
        messageAr: `تم ربط المستند «${att.displayFileName || att.title}» بـ (${getAttachmentEntityLabelArPure(input.entityType)}: ${refCode}) بنجاح.`,
        attachment: structuredClone(att),
      };
    });
  }

  /**
   * Safely removes an attachment reference from ONE business entity.
   * NEVER physically deletes the underlying binary file (even if 0 links remain; physical deletion is separate).
   */
  public async unlinkAttachmentFromEntity(
    input: UnlinkAttachmentInput
  ): Promise<{
    success: boolean;
    errorCode?: string;
    messageAr: string;
    remainingLinksCount?: number;
    attachment?: Attachment;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const draft = structuredClone(this.state);
      const att = (draft.attachments || []).find((a) => a.id === input.attachmentId);
      if (!att || att.status === 'DELETED') {
        return {
          success: false,
          errorCode: 'NOT_FOUND',
          messageAr: `المرفق (${input.attachmentId}) غير موجود.`,
        };
      }

      const auth = canUserPerformAttachmentActionPure({
        userPermissions: this.getActiveUserPermissions(draft),
        action: 'UNLINK',
        entityType: input.entityType,
      });
      if (!auth.allowed) {
        return {
          success: false,
          errorCode: 'UNAUTHORIZED_UNLINK',
          messageAr: auth.messageAr,
        };
      }

      const links = getNormalizedAttachmentLinksPure(att);
      const remaining = links.filter(
        (l) => !(l.entityType === input.entityType && l.entityId === input.entityId)
      );

      if (remaining.length === links.length) {
        return {
          success: false,
          errorCode: 'LINK_NOT_FOUND',
          messageAr: 'هذا المستند غير مرتبط بالسجل المحدد.',
        };
      }

      att.links = remaining;
      if (remaining.length > 0) {
        att.linkedEntityType = remaining[0].entityType;
        att.linkedEntityId = remaining[0].entityId;
        att.referenceCode = remaining[0].referenceCode || remaining[0].entityId;
      } else {
        att.linkedEntityId = 'UNLINKED';
        att.referenceCode = 'UNLINKED';
        att.status = 'ARCHIVED';
      }
      att.version = (att.version ?? 1) + 1;

      this.appendAudit(
        draft,
        'DOCUMENT',
        'Attachment',
        att.id,
        `Linked: ${input.entityType}:${input.entityId}`,
        `Unlinked (remaining links: ${remaining.length}, physical file preserved)`,
        input.reason?.trim() ||
          `فك ارتباط المستند عن (${getAttachmentEntityLabelArPure(input.entityType)}: ${input.entityId}) مع الحفاظ على الملف الفعلي`
      );

      await this.commitState(draft);
      return {
        success: true,
        remainingLinksCount: remaining.length,
        messageAr:
          remaining.length > 0
            ? `تم فك ارتباط المستند من هذا السجل بأمان؛ الملف الفعلي محفوظ ومرتبط بـ (${remaining.length}) سجل آخر.`
            : 'تم فك ارتباط المستند ونقله إلى الأرشيف غير المرتبط دون حذف الملف الفعلي.',
        attachment: structuredClone(att),
      };
    });
  }

  /**
   * Controlled physical deletion (Admin-only, separate from unlinking).
   * Blocks deletion if attachment is retention-protected or still linked to active records.
   * Only removes the binary blob when zero other active attachments reference the same storageRef.
   */
  public async physicallyDeleteAttachment(
    input: PhysicalDeleteAttachmentInput
  ): Promise<{
    success: boolean;
    errorCode?: string;
    physicalBlobDeleted?: boolean;
    messageAr: string;
  }> {
    return this.allocationLock.runAtomically(async () => {
      const draft = structuredClone(this.state);
      const auth = canUserPerformAttachmentActionPure({
        userPermissions: this.getActiveUserPermissions(draft),
        action: 'PHYSICAL_DELETE',
      });
      if (!auth.allowed) {
        return {
          success: false,
          errorCode: 'UNAUTHORIZED_DELETE',
          messageAr: auth.messageAr,
        };
      }

      const reason = (input.reason || '').trim();
      if (reason.length < 3) {
        return {
          success: false,
          errorCode: 'REASON_REQUIRED',
          messageAr: 'يجب توثيق سبب الحذف الفعلي (3 أحرف على الأقل) لسجل التدقيق.',
        };
      }

      const attIdx = (draft.attachments || []).findIndex((a) => a.id === input.attachmentId);
      if (attIdx === -1) {
        return {
          success: false,
          errorCode: 'NOT_FOUND',
          messageAr: `المرفق (${input.attachmentId}) غير موجود.`,
        };
      }

      const att = draft.attachments[attIdx];
      if (att.retentionProtected) {
        return {
          success: false,
          errorCode: 'RETENTION_PROTECTED',
          messageAr:
            'تم منع الحذف الفعلي: هذا المستند محمي بسياسة الاحتفاظ القانوني وسجل التدقيق (Legal/Audit Retention).',
        };
      }

      const activeLinks = getNormalizedAttachmentLinksPure(att);
      if (activeLinks.length > 0) {
        return {
          success: false,
          errorCode: 'STILL_LINKED',
          messageAr: `لا يمكن الحذف الفعلي بينما المستند لا يزال مرتبطاً بـ (${activeLinks.length}) سجل تجاري. قم بفك الارتباط أولاً.`,
        };
      }

      const targetStorageRef = att.storageRef;
      // Remove metadata record
      draft.attachments.splice(attIdx, 1);

      // Reference-count check before deleting physical binary blob
      const otherRefExists =
        Boolean(targetStorageRef) &&
        draft.attachments.some(
          (other) => other.status !== 'DELETED' && other.storageRef === targetStorageRef
        );

      this.appendAudit(
        draft,
        'DOCUMENT',
        'Attachment',
        att.id,
        `${att.displayFileName || att.title} (${att.fileName})`,
        otherRefExists ? 'METADATA_DELETED_SHARED_BLOB_KEPT' : 'PHYSICALLY_DELETED',
        `حذف فعلي مضبوط للمرفق: ${reason}`
      );

      await this.commitState(draft);

      let physicalBlobDeleted = false;
      if (targetStorageRef && !otherRefExists) {
        await sqliteEngine.deleteAttachmentBlob(targetStorageRef);
        physicalBlobDeleted = true;
      }

      return {
        success: true,
        physicalBlobDeleted,
        messageAr: physicalBlobDeleted
          ? `تم الحذف الفعلي للمرفق «${att.displayFileName || att.title}» وتنظيف ملفه الثنائي من التخزين المحلي بنجاح.`
          : `تم حذف سجل المرفق مع الإبقاء على الملف الثنائي لوجود مرجع آخر يستخدمه.`,
      };
    });
  }

  // ============================================================================
  // COMMAND 35 (P2-D) — RECORDS ARCHIVING & HISTORICAL DATA MANAGEMENT
  // ============================================================================

  private setEntityArchiveMarker(
    draft: IrmDatabaseSnapshot,
    entityType: ArchivableEntityType,
    entityId: string,
    archivedAt: string | null,
    archiveReason: string | null
  ): { found: boolean; currentVersion: number; nextVersion: number } {
    const apply = (item: any) => {
      const prevVer = typeof item.version === 'number' ? item.version : 1;
      item.archivedAt = archivedAt;
      if (archiveReason !== null) {
        item.archiveReason = archiveReason;
      } else if (archivedAt === null) {
        item.archiveReason = undefined;
      }
      if (typeof item.version === 'number') {
        item.version = prevVer + 1;
      }
      return { found: true, currentVersion: prevVer, nextVersion: prevVer + 1 };
    };

    switch (entityType) {
      case 'RESERVATION': {
        const target = (draft.reservations || []).find((r) => r.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'CONTRACT': {
        const target = (draft.contracts || []).find((c) => c.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'SALES_QUOTATION': {
        const target = (draft.salesQuotations || []).find((q) => q.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'SUPPLIER_REQUEST': {
        const target = (draft.supplierRequests || []).find((sr) => sr.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'CUSTOMER_INVOICE': {
        const target = (draft.customerInvoices || []).find((i) => i.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'SUPPLIER_INVOICE': {
        const target = (draft.supplierInvoices || []).find((i) => i.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'EXPENSE': {
        const target = (draft.expenses || []).find((e) => e.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'CUSTOMER': {
        const target = (draft.customers || []).find((c) => c.id === entityId);
        if (!target) return { found: false, currentVersion: 0, nextVersion: 0 };
        const res = apply(target);
        const activeUser = this.getActiveUser(draft);
        const sync = syncPartnerRelationshipStatusOnArchiveChangePure(
          draft,
          'CUSTOMER',
          entityId,
          { userId: activeUser?.id ?? 'SYSTEM', userName: activeUser?.fullName ?? 'النظام' },
          new Date().toISOString()
        );
        if (sync.updatedRelationship && sync.previousStatus && sync.previousStatus !== sync.updatedRelationship.status) {
          this.appendAudit(
            draft,
            archivedAt ? 'ARCHIVE' : 'RESTORE',
            'DualRolePartnerRelationship',
            sync.updatedRelationship.id,
            `Status: ${sync.previousStatus}`,
            `Status: ${sync.updatedRelationship.status}`,
            archivedAt
              ? `تحديث حالة ارتباط الشريك المزدوج بعد أرشفة ملف العميل (${target.code}) مع بقاء ملف المورد مستقلاً دون أرشفة تلقائية`
              : `تحديث حالة ارتباط الشريك المزدوج بعد استعادة ملف العميل (${target.code}) من الأرشيف`
          );
        }
        return res;
      }
      case 'SUPPLIER': {
        const target = (draft.suppliers || []).find((s) => s.id === entityId);
        if (!target) return { found: false, currentVersion: 0, nextVersion: 0 };
        const res = apply(target);
        const activeUser = this.getActiveUser(draft);
        const sync = syncPartnerRelationshipStatusOnArchiveChangePure(
          draft,
          'SUPPLIER',
          entityId,
          { userId: activeUser?.id ?? 'SYSTEM', userName: activeUser?.fullName ?? 'النظام' },
          new Date().toISOString()
        );
        if (sync.updatedRelationship && sync.previousStatus && sync.previousStatus !== sync.updatedRelationship.status) {
          this.appendAudit(
            draft,
            archivedAt ? 'ARCHIVE' : 'RESTORE',
            'DualRolePartnerRelationship',
            sync.updatedRelationship.id,
            `Status: ${sync.previousStatus}`,
            `Status: ${sync.updatedRelationship.status}`,
            archivedAt
              ? `تحديث حالة ارتباط الشريك المزدوج بعد أرشفة ملف المورد (${target.code}) مع بقاء ملف العميل مستقلاً دون أرشفة تلقائية`
              : `تحديث حالة ارتباط الشريك المزدوج بعد استعادة ملف المورد (${target.code}) من الأرشيف`
          );
        }
        return res;
      }
      case 'HOTEL': {
        const target = (draft.hotels || []).find((h) => h.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'COMMISSION_RECORD': {
        const target = (draft.commissionRecords || []).find((r) => r.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'COMMISSION_PARTNER': {
        const target = (draft.commissionPartners || []).find((p) => p.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      case 'COMMISSION_RULE': {
        const target = (draft.commissionRules || []).find((r) => r.id === entityId);
        return target ? apply(target) : { found: false, currentVersion: 0, nextVersion: 0 };
      }
      default:
        return { found: false, currentVersion: 0, nextVersion: 0 };
    }
  }

  public canCurrentUserPerformArchiveAction(action: ArchivePermissionAction): {
    allowed: boolean;
    reasonAr: string;
  } {
    const user =
      this.state.users.find((u) => u.id === this.state.activeUserId) || this.state.users[0];
    return evaluateArchivePermissionPure({
      user,
      roles: this.state.roles || [],
      action,
    });
  }

  public previewArchiveEligibility(
    entityType: ArchivableEntityType,
    entityId: string,
    referenceTodayIso?: string
  ): ArchiveEligibilityEvaluation {
    return evaluateArchiveEligibilityPure(this.state, entityType, entityId, referenceTodayIso);
  }

  public previewBulkArchive(
    targets: BulkArchiveTarget[],
    referenceTodayIso?: string
  ): BulkArchivePreview {
    return previewBulkArchivePure(this.state, targets, referenceTodayIso);
  }

  public getArchiveRecords(filters?: ArchiveFilterCriteria): {
    allowed: boolean;
    reasonAr?: string;
    records: ArchiveRecord[];
  } {
    const auth = this.canCurrentUserPerformArchiveAction('VIEW');
    if (!auth.allowed) {
      return { allowed: false, reasonAr: auth.reasonAr, records: [] };
    }
    const list = filterArchiveRecordsPure(this.state.archiveRecords || [], filters || {});
    return { allowed: true, records: structuredClone(list) };
  }

  public getArchivableCandidates(
    entityType?: ArchivableEntityType | 'ALL',
    referenceTodayIso?: string
  ): {
    allowed: boolean;
    reasonAr?: string;
    candidates: ArchivableCandidateItem[];
  } {
    const auth = this.canCurrentUserPerformArchiveAction('VIEW');
    if (!auth.allowed) {
      return { allowed: false, reasonAr: auth.reasonAr, candidates: [] };
    }
    const candidates = listArchivableCandidatesPure(this.state, entityType, referenceTodayIso);
    return { allowed: true, candidates };
  }

  /**
   * Archives a single eligible record atomically.
   * Never deletes or alters financial ledgers, payments, cash movements, inventory history, or attachments.
   */
  public async archiveSingleRecord(
    input: ArchiveSingleRecordInput
  ): Promise<ArchiveSingleRecordOutcome> {
    return this.allocationLock.runAtomically(async () => {
      const draft = structuredClone(this.state);
      const activeUser =
        draft.users.find((u) => u.id === draft.activeUserId) || draft.users[0];

      // 1. Granular RBAC check
      const auth = evaluateArchivePermissionPure({
        user: activeUser,
        roles: draft.roles || [],
        action: 'ARCHIVE',
      });
      if (!auth.allowed) {
        this.appendAudit(
          draft,
          'ARCHIVE',
          input.entityType,
          input.entityId,
          'ACCESS_DENIED',
          'REJECTED_UNAUTHORIZED',
          `محاولة أرشفة غير مصرح بها: ${auth.reasonAr}`
        );
        await this.commitState(draft);
        return {
          success: false,
          errorCode: 'UNAUTHORIZED',
          messageAr: auth.reasonAr,
        };
      }

      // 2. Reason validation
      const reason = (input.reason || '').trim();
      if (reason.length < 5) {
        return {
          success: false,
          errorCode: 'REASON_REQUIRED',
          messageAr: 'يجب إدخال سبب واضح وموثّق للأرشفة (5 أحرف على الأقل) لسجل التدقيق.',
        };
      }

      // 3. Idempotency replay protection
      const idemKey = (input.idempotencyKey || '').trim();
      const fingerprint = `ARCHIVE|${input.entityType}|${input.entityId}|${reason}`;
      if (idemKey) {
        const existingIdem = (draft.idempotencyRegistry || []).find(
          (i) => i.idempotencyKey === idemKey && i.operationType === 'ARCHIVE_RECORD'
        );
        if (existingIdem) {
          if (existingIdem.payloadFingerprint !== fingerprint) {
            return {
              success: false,
              errorCode: 'IDEMPOTENCY_CONFLICT',
              messageAr: 'تعارض في مفتاح عدم التكرار (Idempotency Key): تم استخدام نفس المفتاح لعملية أرشفة مختلفة.',
            };
          }
          existingIdem.replayedCount = (existingIdem.replayedCount || 0) + 1;
          existingIdem.lastReplayedAt = new Date().toISOString();
          await this.commitState(draft);
          const existingArc = (draft.archiveRecords || []).find(
            (r) => r.id === existingIdem.entityId
          );
          return {
            success: true,
            alreadyProcessed: true,
            messageAr: 'تم تنفيذ عملية الأرشفة مسبقاً بنفس المفتاح (حماية ضد التكرار).',
            archiveRecord: existingArc ? structuredClone(existingArc) : undefined,
          };
        }
      }

      // 4. Deterministic eligibility validation
      const evalRes = evaluateArchiveEligibilityPure(
        draft,
        input.entityType,
        input.entityId,
        input.referenceTodayIso
      );
      if (!evalRes.eligible) {
        return {
          success: false,
          errorCode: evalRes.blockingCode || 'INELIGIBLE',
          messageAr: evalRes.reasonAr,
          requiredActionAr: evalRes.requiredActionAr,
        };
      }

      // 5. OCC version check
      if (
        typeof input.expectedEntityVersion === 'number' &&
        typeof evalRes.entityVersion === 'number' &&
        input.expectedEntityVersion !== evalRes.entityVersion
      ) {
        return {
          success: false,
          errorCode: 'OCC_VERSION_CONFLICT',
          messageAr: `تعارض في إصدار السجل (OCC): الإصدار المتوقع (${input.expectedEntityVersion}) لا يطابق الإصدار الحالي (${evalRes.entityVersion}). يرجى تحديث الصفحة والمحاولة مجدداً.`,
        };
      }

      if (input.simulatedFailure === 'FAIL_BEFORE_COMMIT') {
        return {
          success: false,
          errorCode: 'SIMULATED_FAILURE',
          messageAr: 'فشل محاكاة قبل اعتماد الأرشفة — تم التراجع الكامل دون تعديل أي بيانات.',
        };
      }

      const nowIso = new Date().toISOString();
      const archiveId = `ARC-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;

      const markerRes = this.setEntityArchiveMarker(
        draft,
        input.entityType,
        input.entityId,
        nowIso,
        reason
      );
      if (!markerRes.found) {
        return {
          success: false,
          errorCode: 'NOT_FOUND',
          messageAr: 'تعذر العثور على السجل المستهدف أثناء تنفيذ الأرشفة.',
        };
      }

      const archiveRecord: ArchiveRecord = {
        id: archiveId,
        entityType: input.entityType,
        entityId: input.entityId,
        originalReference: evalRes.originalReference,
        displayTitleAr: evalRes.displayTitleAr,
        relatedPartyLabelAr: evalRes.relatedPartyLabelAr,
        archivedAt: nowIso,
        archivedByUserId: activeUser?.id || 'USR-01',
        archivedByUserName: activeUser?.fullName || 'المدير العام',
        archiveReason: reason,
        previousStatus: evalRes.currentStatus,
        archiveStatus: 'ARCHIVED',
        restoredAt: null,
        restoredByUserId: null,
        restoredByUserName: null,
        restoreReason: null,
        retentionPolicyRef: input.retentionPolicyRef?.trim() || null,
        entityVersionAtArchive: markerRes.currentVersion,
        version: 1,
        idempotencyKey: idemKey || undefined,
      };

      if (!draft.archiveRecords) {
        draft.archiveRecords = [];
      }
      draft.archiveRecords.unshift(archiveRecord);

      if (idemKey) {
        draft.idempotencyRegistry.unshift({
          idempotencyKey: idemKey,
          operationType: 'ARCHIVE_RECORD',
          payloadFingerprint: fingerprint,
          outcomeStatus: 'COMPLETED',
          outcomeLabelAr: 'تمت العملية',
          messageAr: `أرشفة السجل (${evalRes.originalReference}) بنجاح.`,
          entityId: archiveRecord.id,
          referenceNumber: evalRes.originalReference,
          createdAt: nowIso,
          replayedCount: 0,
          lastReplayedAt: null,
        });
      }

      this.appendAudit(
        draft,
        'ARCHIVE',
        input.entityType,
        input.entityId,
        `Status: ${evalRes.currentStatus} (Active View)`,
        `ARCHIVED (Ref: ${archiveRecord.id} | OrigRef: ${evalRes.originalReference})`,
        `أرشفة تنظيمية غير حذفية (${getArchiveEntityLabelAr(input.entityType)}): ${reason}`
      );

      if (input.simulatedFailure === 'FAIL_ON_COMMIT') {
        return {
          success: false,
          errorCode: 'SIMULATED_COMMIT_FAILURE',
          messageAr: 'فشل محاكاة أثناء الكتابة — تم التراجع الذري الكامل وبقيت البيانات الأصلية دون تعديل.',
        };
      }

      await this.commitState(draft);

      return {
        success: true,
        messageAr: `تمت أرشفة السجل «${evalRes.originalReference}» بنجاح مع الحفاظ الكامل على قيوده المالية وتاريخه المحاسبي.`,
        archiveRecord: structuredClone(archiveRecord),
      };
    });
  }

  /**
   * Bulk archives eligible records using an explicit per-record result model.
   * Never reports full COMPLETED success when any requested record is skipped.
   */
  public async bulkArchiveRecords(input: BulkArchiveInput): Promise<BulkArchiveOutcome> {
    return this.allocationLock.runAtomically(async () => {
      const draft = structuredClone(this.state);
      const activeUser =
        draft.users.find((u) => u.id === draft.activeUserId) || draft.users[0];

      const auth = evaluateArchivePermissionPure({
        user: activeUser,
        roles: draft.roles || [],
        action: 'BULK_ARCHIVE',
      });
      if (!auth.allowed) {
        this.appendAudit(
          draft,
          'ARCHIVE',
          'BULK_ARCHIVE_BATCH',
          `TARGETS-${input.targets?.length || 0}`,
          'ACCESS_DENIED',
          'REJECTED_UNAUTHORIZED',
          `محاولة أرشفة جماعية غير مصرح بها: ${auth.reasonAr}`
        );
        await this.commitState(draft);
        return {
          success: false,
          batchStatus: 'REJECTED',
          totalRequested: input.targets?.length || 0,
          archivedCount: 0,
          skippedCount: input.targets?.length || 0,
          messageAr: auth.reasonAr,
          results: [],
          archivedRecords: [],
        };
      }

      const reason = (input.reason || '').trim();
      if (reason.length < 5) {
        return {
          success: false,
          batchStatus: 'REJECTED',
          totalRequested: input.targets?.length || 0,
          archivedCount: 0,
          skippedCount: input.targets?.length || 0,
          messageAr: 'يجب إدخال سبب واضح وموثّق للأرشفة الجماعية (5 أحرف على الأقل).',
          results: [],
          archivedRecords: [],
        };
      }

      if (!input.targets || input.targets.length === 0) {
        return {
          success: false,
          batchStatus: 'REJECTED',
          totalRequested: 0,
          archivedCount: 0,
          skippedCount: 0,
          messageAr: 'يرجى تحديد سجل واحد على الأقل لتنفيذ الأرشفة الجماعية.',
          results: [],
          archivedRecords: [],
        };
      }

      // Deduplicate requested targets deterministically
      const dedupedTargets: BulkArchiveTarget[] = [];
      const seen = new Set<string>();
      for (const t of input.targets) {
        const key = `${t.entityType}::${t.entityId}`;
        if (!seen.has(key)) {
          seen.add(key);
          dedupedTargets.push(t);
        }
      }

      const idemKey = (input.idempotencyKey || '').trim();
      const fingerprint = `BULK_ARCHIVE|${dedupedTargets
        .map((t) => `${t.entityType}:${t.entityId}`)
        .sort()
        .join(',')}|${reason}`;

      if (idemKey) {
        const existingIdem = (draft.idempotencyRegistry || []).find(
          (i) => i.idempotencyKey === idemKey && i.operationType === 'BULK_ARCHIVE'
        );
        if (existingIdem) {
          if (existingIdem.payloadFingerprint !== fingerprint) {
            return {
              success: false,
              batchStatus: 'REJECTED',
              totalRequested: dedupedTargets.length,
              archivedCount: 0,
              skippedCount: dedupedTargets.length,
              messageAr: 'تعارض في مفتاح عدم التكرار (Idempotency Key) لعملية الأرشفة الجماعية.',
              results: [],
              archivedRecords: [],
            };
          }
          existingIdem.replayedCount = (existingIdem.replayedCount || 0) + 1;
          existingIdem.lastReplayedAt = new Date().toISOString();
          await this.commitState(draft);
          const matchedRecords = (draft.archiveRecords || []).filter(
            (r) => r.idempotencyKey === idemKey
          );
          return {
            success: matchedRecords.length > 0,
            batchStatus:
              matchedRecords.length === dedupedTargets.length
                ? 'COMPLETED'
                : matchedRecords.length > 0
                  ? 'PARTIAL'
                  : 'NONE_ARCHIVED',
            alreadyProcessed: true,
            totalRequested: dedupedTargets.length,
            archivedCount: matchedRecords.length,
            skippedCount: dedupedTargets.length - matchedRecords.length,
            messageAr: 'تم تنفيذ هذه الدفعة من الأرشفة الجماعية مسبقاً بنفس المفتاح (حماية ضد التكرار).',
            results: [],
            archivedRecords: structuredClone(matchedRecords),
          };
        }
      }

      const nowIso = new Date().toISOString();
      const results: BulkArchiveItemResult[] = [];
      const archivedRecords: ArchiveRecord[] = [];
      if (!draft.archiveRecords) {
        draft.archiveRecords = [];
      }

      let seq = 1;
      for (const target of dedupedTargets) {
        const evalRes = evaluateArchiveEligibilityPure(
          draft,
          target.entityType,
          target.entityId,
          input.referenceTodayIso
        );
        if (!evalRes.eligible) {
          results.push({
            entityType: target.entityType,
            entityId: target.entityId,
            originalReference: evalRes.originalReference,
            displayTitleAr: evalRes.displayTitleAr,
            status: 'SKIPPED',
            blockingCode: evalRes.blockingCode,
            reasonAr: evalRes.reasonAr,
            requiredActionAr: evalRes.requiredActionAr,
          });
          continue;
        }

        const markerRes = this.setEntityArchiveMarker(
          draft,
          target.entityType,
          target.entityId,
          nowIso,
          reason
        );
        if (!markerRes.found) {
          results.push({
            entityType: target.entityType,
            entityId: target.entityId,
            originalReference: evalRes.originalReference,
            displayTitleAr: evalRes.displayTitleAr,
            status: 'SKIPPED',
            blockingCode: 'NOT_FOUND',
            reasonAr: 'السجل غير موجود أثناء التطبيق.',
          });
          continue;
        }

        const arcId = `ARC-${Date.now()}-${seq++}-${Math.floor(Math.random() * 90 + 10)}`;
        const arcRec: ArchiveRecord = {
          id: arcId,
          entityType: target.entityType,
          entityId: target.entityId,
          originalReference: evalRes.originalReference,
          displayTitleAr: evalRes.displayTitleAr,
          relatedPartyLabelAr: evalRes.relatedPartyLabelAr,
          archivedAt: nowIso,
          archivedByUserId: activeUser?.id || 'USR-01',
          archivedByUserName: activeUser?.fullName || 'المدير العام',
          archiveReason: reason,
          previousStatus: evalRes.currentStatus,
          archiveStatus: 'ARCHIVED',
          restoredAt: null,
          restoredByUserId: null,
          restoredByUserName: null,
          restoreReason: null,
          retentionPolicyRef: input.retentionPolicyRef?.trim() || null,
          entityVersionAtArchive: markerRes.currentVersion,
          version: 1,
          idempotencyKey: idemKey || undefined,
        };

        draft.archiveRecords.unshift(arcRec);
        archivedRecords.push(arcRec);

        this.appendAudit(
          draft,
          'ARCHIVE',
          target.entityType,
          target.entityId,
          `Status: ${evalRes.currentStatus}`,
          `ARCHIVED (Bulk Batch | Ref: ${arcRec.id} | OrigRef: ${evalRes.originalReference})`,
          `أرشفة جماعية (${getArchiveEntityLabelAr(target.entityType)}): ${reason}`
        );

        results.push({
          entityType: target.entityType,
          entityId: target.entityId,
          originalReference: evalRes.originalReference,
          displayTitleAr: evalRes.displayTitleAr,
          status: 'ARCHIVED',
          reasonAr: 'تمت الأرشفة بنجاح مع الحفاظ على التاريخ المحاسبي والمخزني.',
          archiveRecordId: arcRec.id,
        });
      }

      const archivedCount = archivedRecords.length;
      const skippedCount = dedupedTargets.length - archivedCount;
      const batchStatus: BulkArchiveOutcome['batchStatus'] =
        archivedCount === dedupedTargets.length
          ? 'COMPLETED'
          : archivedCount > 0
            ? 'PARTIAL'
            : 'NONE_ARCHIVED';

      if (archivedCount > 0) {
        if (idemKey) {
          draft.idempotencyRegistry.unshift({
            idempotencyKey: idemKey,
            operationType: 'BULK_ARCHIVE',
            payloadFingerprint: fingerprint,
            outcomeStatus: 'COMPLETED',
            outcomeLabelAr: 'تمت العملية',
            messageAr: `أرشفة جماعية: ${archivedCount} مؤرشف / ${skippedCount} متجاوز.`,
            entityId: archivedRecords[0].id,
            referenceNumber: `BULK-${archivedCount}`,
            createdAt: nowIso,
            replayedCount: 0,
            lastReplayedAt: null,
          });
        }
        await this.commitState(draft);
      }

      const messageAr =
        batchStatus === 'COMPLETED'
          ? `تمت أرشفة جميع السجلات المحددة بنجاح (${archivedCount} من ${dedupedTargets.length}).`
          : batchStatus === 'PARTIAL'
            ? `أرشفة جزئية: تمت أرشفة (${archivedCount}) سجل وتم تجاوز (${skippedCount}) سجل غير مؤهل — راجع تفاصيل الأسباب أدناه.`
            : `لم تتم أرشفة أي سجل: جميع السجلات المحددة (${skippedCount}) غير مؤهلة حالياً للأرشفة.`;

      return {
        success: batchStatus === 'COMPLETED',
        batchStatus,
        totalRequested: dedupedTargets.length,
        archivedCount,
        skippedCount,
        messageAr,
        results,
        archivedRecords: structuredClone(archivedRecords),
      };
    });
  }

  /**
   * Restores an archived record safely back to active operational views.
   * Strictly NEVER duplicates or alters financial transactions, payments, cash movements, or inventory ledger rows.
   */
  public async restoreArchivedRecord(
    input: RestoreArchivedRecordInput
  ): Promise<RestoreArchivedRecordOutcome> {
    return this.allocationLock.runAtomically(async () => {
      const draft = structuredClone(this.state);
      const activeUser =
        draft.users.find((u) => u.id === draft.activeUserId) || draft.users[0];

      const auth = evaluateArchivePermissionPure({
        user: activeUser,
        roles: draft.roles || [],
        action: 'RESTORE',
      });
      if (!auth.allowed) {
        this.appendAudit(
          draft,
          'ARCHIVE',
          'ArchiveRecord',
          input.archiveRecordId,
          'RESTORE_DENIED',
          'REJECTED_UNAUTHORIZED',
          `محاولة استعادة سجل مؤرشف غير مصرح بها: ${auth.reasonAr}`
        );
        await this.commitState(draft);
        return {
          success: false,
          errorCode: 'UNAUTHORIZED',
          messageAr: auth.reasonAr,
        };
      }

      const reason = (input.reason || '').trim();
      if (reason.length < 5) {
        return {
          success: false,
          errorCode: 'REASON_REQUIRED',
          messageAr: 'يجب إدخال سبب واضح وموثّق للاستعادة (5 أحرف على الأقل) لسجل التدقيق.',
        };
      }

      const idemKey = (input.idempotencyKey || '').trim();
      const fingerprint = `RESTORE_ARCHIVE|${input.archiveRecordId}|${reason}`;
      if (idemKey) {
        const existingIdem = (draft.idempotencyRegistry || []).find(
          (i) => i.idempotencyKey === idemKey && i.operationType === 'RESTORE_ARCHIVED_RECORD'
        );
        if (existingIdem) {
          if (existingIdem.payloadFingerprint !== fingerprint) {
            return {
              success: false,
              errorCode: 'IDEMPOTENCY_CONFLICT',
              messageAr: 'تعارض في مفتاح عدم التكرار (Idempotency Key) لعملية الاستعادة.',
            };
          }
          existingIdem.replayedCount = (existingIdem.replayedCount || 0) + 1;
          existingIdem.lastReplayedAt = new Date().toISOString();
          await this.commitState(draft);
          const existingRec = (draft.archiveRecords || []).find(
            (r) => r.id === input.archiveRecordId
          );
          return {
            success: true,
            alreadyProcessed: true,
            messageAr: 'تمت استعادة السجل مسبقاً بنفس المفتاح (حماية ضد التكرار).',
            archiveRecord: existingRec ? structuredClone(existingRec) : undefined,
          };
        }
      }

      const evalRestore = evaluateRestoreEligibilityPure(draft, input.archiveRecordId);
      if (!evalRestore.eligible || !evalRestore.archiveRecord) {
        return {
          success: false,
          errorCode: 'RESTORE_INELIGIBLE',
          messageAr: evalRestore.reasonAr,
        };
      }

      const arcRecord = (draft.archiveRecords || []).find(
        (r) => r.id === input.archiveRecordId
      )!;

      if (
        typeof input.expectedArchiveVersion === 'number' &&
        input.expectedArchiveVersion !== arcRecord.version
      ) {
        return {
          success: false,
          errorCode: 'OCC_VERSION_CONFLICT',
          messageAr: `تعارض في إصدار سجل الأرشفة (OCC): الإصدار المتوقع (${input.expectedArchiveVersion}) لا يطابق الحالي (${arcRecord.version}).`,
        };
      }

      if (input.simulatedFailure === 'FAIL_BEFORE_COMMIT') {
        return {
          success: false,
          errorCode: 'SIMULATED_FAILURE',
          messageAr: 'فشل محاكاة قبل اعتماد الاستعادة — تم التراجع دون تعديل أي بيانات.',
        };
      }

      const nowIso = new Date().toISOString();
      const markerRes = this.setEntityArchiveMarker(
        draft,
        arcRecord.entityType,
        arcRecord.entityId,
        null,
        null
      );
      if (!markerRes.found) {
        return {
          success: false,
          errorCode: 'NOT_FOUND',
          messageAr: 'تعذر العثور على السجل الأصلي أثناء الاستعادة.',
        };
      }

      arcRecord.archiveStatus = 'RESTORED';
      arcRecord.restoredAt = nowIso;
      arcRecord.restoredByUserId = activeUser?.id || 'USR-01';
      arcRecord.restoredByUserName = activeUser?.fullName || 'المدير العام';
      arcRecord.restoreReason = reason;
      arcRecord.version = (arcRecord.version || 1) + 1;

      if (idemKey) {
        draft.idempotencyRegistry.unshift({
          idempotencyKey: idemKey,
          operationType: 'RESTORE_ARCHIVED_RECORD',
          payloadFingerprint: fingerprint,
          outcomeStatus: 'COMPLETED',
          outcomeLabelAr: 'تمت العملية',
          messageAr: `استعادة السجل (${arcRecord.originalReference}) بنجاح.`,
          entityId: arcRecord.id,
          referenceNumber: arcRecord.originalReference,
          createdAt: nowIso,
          replayedCount: 0,
          lastReplayedAt: null,
        });
      }

      this.appendAudit(
        draft,
        'RESTORE',
        arcRecord.entityType,
        arcRecord.entityId,
        `ARCHIVED (Ref: ${arcRecord.id})`,
        `RESTORED (OrigRef: ${arcRecord.originalReference} | Zero financial/inventory duplication)`,
        `استعادة سجل من الأرشيف (${getArchiveEntityLabelAr(arcRecord.entityType)}): ${reason}`
      );

      if (input.simulatedFailure === 'FAIL_ON_COMMIT') {
        return {
          success: false,
          errorCode: 'SIMULATED_COMMIT_FAILURE',
          messageAr: 'فشل محاكاة أثناء الكتابة — تم التراجع وبقي السجل في حالته المؤرشفة.',
        };
      }

      await this.commitState(draft);

      return {
        success: true,
        messageAr: `تمت استعادة السجل «${arcRecord.originalReference}» من الأرشيف بنجاح دون تكرار أي قيود مالية أو حركات مخزون.`,
        archiveRecord: structuredClone(arcRecord),
      };
    });
  }

  /**
   * COMMAND 36.3 — Bulk restores multiple archived records atomically.
   * Preserves all historical links and strictly NEVER creates new cash movements or ledger entries.
   */
  public async bulkRestoreArchivedRecords(
    input: BulkRestoreArchivedRecordsInput
  ): Promise<BulkRestoreOutcome> {
    return this.allocationLock.runAtomically(async () => {
      const draft = structuredClone(this.state);
      const activeUser =
        draft.users.find((u) => u.id === draft.activeUserId) || draft.users[0];

      const auth = evaluateArchivePermissionPure({
        user: activeUser,
        roles: draft.roles || [],
        action: 'RESTORE',
      });
      if (!auth.allowed) {
        this.appendAudit(
          draft,
          'ARCHIVE',
          'BULK_RESTORE_BATCH',
          `TARGETS-${input.archiveRecordIds?.length || 0}`,
          'RESTORE_DENIED',
          'REJECTED_UNAUTHORIZED',
          `محاولة استعادة جماعية غير مصرح بها: ${auth.reasonAr}`
        );
        await this.commitState(draft);
        return {
          success: false,
          batchStatus: 'REJECTED',
          totalRequested: input.archiveRecordIds?.length || 0,
          restoredCount: 0,
          skippedCount: input.archiveRecordIds?.length || 0,
          messageAr: auth.reasonAr,
          results: [],
          restoredRecords: [],
        };
      }

      const reason = (input.reason || '').trim();
      if (reason.length < 5) {
        return {
          success: false,
          batchStatus: 'REJECTED',
          totalRequested: input.archiveRecordIds?.length || 0,
          restoredCount: 0,
          skippedCount: input.archiveRecordIds?.length || 0,
          messageAr: 'يجب إدخال سبب واضح وموثّق للاستعادة الجماعية (5 أحرف على الأقل).',
          results: [],
          restoredRecords: [],
        };
      }

      const uniqueIds: string[] = [];
      const seen = new Set<string>();
      for (const rawId of input.archiveRecordIds || []) {
        const cleanId = (rawId || '').trim();
        if (cleanId && !seen.has(cleanId)) {
          seen.add(cleanId);
          uniqueIds.push(cleanId);
        }
      }

      if (uniqueIds.length === 0) {
        return {
          success: false,
          batchStatus: 'REJECTED',
          totalRequested: 0,
          restoredCount: 0,
          skippedCount: 0,
          messageAr: 'يرجى تحديد سجل مؤرشف واحد على الأقل للاستعادة.',
          results: [],
          restoredRecords: [],
        };
      }

      const idemKey = (input.idempotencyKey || '').trim();
      const fingerprint = `BULK_RESTORE|${[...uniqueIds].sort().join(',')}|${reason}`;
      if (idemKey) {
        const existingIdem = (draft.idempotencyRegistry || []).find(
          (i) => i.idempotencyKey === idemKey && i.operationType === 'BULK_RESTORE_ARCHIVED_RECORDS'
        );
        if (existingIdem) {
          if (existingIdem.payloadFingerprint !== fingerprint) {
            return {
              success: false,
              batchStatus: 'REJECTED',
              totalRequested: uniqueIds.length,
              restoredCount: 0,
              skippedCount: uniqueIds.length,
              messageAr: 'تعارض في مفتاح عدم التكرار (Idempotency Key) لعملية الاستعادة الجماعية.',
              results: [],
              restoredRecords: [],
            };
          }
          existingIdem.replayedCount = (existingIdem.replayedCount || 0) + 1;
          existingIdem.lastReplayedAt = new Date().toISOString();
          await this.commitState(draft);
          const matchedRestored = (draft.archiveRecords || []).filter((r) =>
            uniqueIds.includes(r.id) && r.archiveStatus === 'RESTORED'
          );
          return {
            success: matchedRestored.length === uniqueIds.length,
            batchStatus:
              matchedRestored.length === uniqueIds.length
                ? 'COMPLETED'
                : matchedRestored.length > 0
                  ? 'PARTIAL'
                  : 'NONE_RESTORED',
            alreadyProcessed: true,
            totalRequested: uniqueIds.length,
            restoredCount: matchedRestored.length,
            skippedCount: uniqueIds.length - matchedRestored.length,
            messageAr: 'تمت استعادة هذه الدفعة مسبقاً بنفس المفتاح (حماية ضد التكرار).',
            results: [],
            restoredRecords: structuredClone(matchedRestored),
          };
        }
      }

      if (input.simulatedFailure === 'FAIL_BEFORE_COMMIT') {
        return {
          success: false,
          batchStatus: 'REJECTED',
          totalRequested: uniqueIds.length,
          restoredCount: 0,
          skippedCount: uniqueIds.length,
          messageAr: 'فشل محاكاة قبل اعتماد الاستعادة الجماعية — تم التراجع الكامل دون تعديل أي بيانات.',
          results: [],
          restoredRecords: [],
        };
      }

      const nowIso = new Date().toISOString();
      const results: BulkRestoreItemResult[] = [];
      const restoredRecords: ArchiveRecord[] = [];

      for (const archiveRecordId of uniqueIds) {
        const evalRestore = evaluateRestoreEligibilityPure(draft, archiveRecordId);
        if (!evalRestore.eligible || !evalRestore.archiveRecord) {
          results.push({
            archiveRecordId,
            entityType: evalRestore.archiveRecord?.entityType,
            entityId: evalRestore.archiveRecord?.entityId,
            originalReference: evalRestore.archiveRecord?.originalReference,
            status: 'SKIPPED',
            errorCode: 'RESTORE_INELIGIBLE',
            reasonAr: evalRestore.reasonAr,
          });
          continue;
        }

        const arcRecord = (draft.archiveRecords || []).find((r) => r.id === archiveRecordId)!;
        const markerRes = this.setEntityArchiveMarker(
          draft,
          arcRecord.entityType,
          arcRecord.entityId,
          null,
          null
        );
        if (!markerRes.found) {
          results.push({
            archiveRecordId,
            entityType: arcRecord.entityType,
            entityId: arcRecord.entityId,
            originalReference: arcRecord.originalReference,
            status: 'SKIPPED',
            errorCode: 'NOT_FOUND',
            reasonAr: 'تعذر العثور على السجل الأصلي أثناء الاستعادة.',
          });
          continue;
        }

        arcRecord.archiveStatus = 'RESTORED';
        arcRecord.restoredAt = nowIso;
        arcRecord.restoredByUserId = activeUser?.id || 'USR-01';
        arcRecord.restoredByUserName = activeUser?.fullName || 'المدير العام';
        arcRecord.restoreReason = reason;
        arcRecord.version = (arcRecord.version || 1) + 1;

        restoredRecords.push(arcRecord);
        this.appendAudit(
          draft,
          'RESTORE',
          arcRecord.entityType,
          arcRecord.entityId,
          `ARCHIVED (Bulk Restore | Ref: ${arcRecord.id})`,
          `RESTORED (OrigRef: ${arcRecord.originalReference} | Zero financial/inventory duplication)`,
          `استعادة جماعية من الأرشيف (${getArchiveEntityLabelAr(arcRecord.entityType)}): ${reason}`
        );

        results.push({
          archiveRecordId: arcRecord.id,
          entityType: arcRecord.entityType,
          entityId: arcRecord.entityId,
          originalReference: arcRecord.originalReference,
          status: 'RESTORED',
          reasonAr: 'تمت الاستعادة بنجاح دون إنشاء أي قيود مالية جديدة.',
        });
      }

      const restoredCount = restoredRecords.length;
      const skippedCount = uniqueIds.length - restoredCount;
      const batchStatus: BulkRestoreOutcome['batchStatus'] =
        restoredCount === uniqueIds.length
          ? 'COMPLETED'
          : restoredCount > 0
            ? 'PARTIAL'
            : 'NONE_RESTORED';

      if (input.simulatedFailure === 'FAIL_ON_COMMIT') {
        return {
          success: false,
          batchStatus: 'REJECTED',
          totalRequested: uniqueIds.length,
          restoredCount: 0,
          skippedCount: uniqueIds.length,
          messageAr: 'فشل محاكاة أثناء اعتماد الاستعادة الجماعية — تم التراجع الذري الكامل.',
          results: [],
          restoredRecords: [],
        };
      }

      if (restoredCount > 0) {
        if (idemKey) {
          draft.idempotencyRegistry.unshift({
            idempotencyKey: idemKey,
            operationType: 'BULK_RESTORE_ARCHIVED_RECORDS',
            payloadFingerprint: fingerprint,
            outcomeStatus: 'COMPLETED',
            outcomeLabelAr: 'تمت العملية',
            messageAr: `استعادة جماعية: ${restoredCount} مستعاد / ${skippedCount} متجاوز.`,
            entityId: restoredRecords[0].id,
            referenceNumber: `BULK-RES-${restoredCount}`,
            createdAt: nowIso,
            replayedCount: 0,
            lastReplayedAt: null,
          });
        }
        await this.commitState(draft);
      }

      const messageAr =
        batchStatus === 'COMPLETED'
          ? `تمت استعادة جميع السجلات المحددة بنجاح (${restoredCount} من ${uniqueIds.length}) دون إنشاء أي حركات مالية.`
          : batchStatus === 'PARTIAL'
            ? `استعادة جزئية: تمت استعادة (${restoredCount}) سجل وتم تجاوز (${skippedCount}) سجل.`
            : `لم تتم استعادة أي سجل من القائمة المحددة.`;

      return {
        success: batchStatus === 'COMPLETED',
        batchStatus,
        totalRequested: uniqueIds.length,
        restoredCount,
        skippedCount,
        messageAr,
        results,
        restoredRecords: structuredClone(restoredRecords),
      };
    });
  }

  // ============================================================================
  // COMMAND 36.2 (P2-E.2) — COMMISSION REPOSITORY & ATOMIC FINANCIAL OPERATIONS
  // ============================================================================

  private async logCommissionRbacDenial(
    requiredPerms: CommissionPermissionCode[],
    operationLabelAr: string,
    entityId: string
  ): Promise<void> {
    const draft = structuredClone(this.state);
    const activeUser = this.getActiveUser(draft);
    const activeRole = this.getActiveRole(draft);
    draft.auditLogs.unshift({
      id: `AUD-COM-DENY-${Date.now()}-${draft.auditLogs.length + 1}`,
      userId: activeUser?.id || 'UNKNOWN',
      userName: activeUser?.fullName || 'غير معروف',
      actionType: 'COMMISSION',
      entityName: 'CommissionAccessControl',
      entityId,
      previousValue: `ROLE=${activeRole?.id || activeUser?.roleId || 'NONE'}`,
      newValue: `DENIED(${requiredPerms.join('|')})`,
      reason: `محاولة مرفوضة (${operationLabelAr}) لعدم توفر الصلاحية المطلوبة.`,
      timestamp: new Date().toISOString(),
    });
    await this.commitState(draft);
  }

  public getCommissionPartners(): CommissionPartner[] {
    return structuredClone(this.state.commissionPartners ?? []);
  }

  public getCommissionRules(): CommissionRule[] {
    return structuredClone(this.state.commissionRules ?? []);
  }

  public getCommissionRecords(): CommissionRecord[] {
    return structuredClone(this.state.commissionRecords ?? []);
  }

  public getCommissionPayouts(): CommissionPayout[] {
    return structuredClone(this.state.commissionPayouts ?? []);
  }

  public getCommissionClawbackOffsets(): CommissionClawbackOffsetAllocation[] {
    return structuredClone(this.state.commissionClawbackOffsets ?? []);
  }

  public getCommissionClawbackCollections(): CommissionClawbackCollectionRecord[] {
    return structuredClone(this.state.commissionClawbackCollections ?? []);
  }

  public evaluateCommissionRecordEligibility(commissionRecordId: string) {
    const rec = (this.state.commissionRecords ?? []).find((r) => r.id === commissionRecordId);
    if (!rec) return null;
    const res = this.state.reservations.find((r) => r.id === rec.reservationId);
    if (!res) return null;
    return evaluateCommissionEligibilityPure({
      record: rec,
      reservation: res,
      linkedCustomerInvoices: this.state.customerInvoices ?? [],
      nowIso: new Date().toISOString(),
    });
  }

  public getProfitabilityAfterCommissionsReport(): ProfitabilityAfterCommissionsReport {
    return calculateProfitabilityAfterCommissionsPure({
      reservations: this.state.reservations,
      commissionRecords: this.state.commissionRecords ?? [],
    });
  }

  public async upsertCommissionPartner(
    input: UpsertCommissionPartnerInput
  ): Promise<TransactionResult<CommissionPartner>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_PARTNERS_MANAGE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_PARTNERS_MANAGE'],
          'إدارة شركاء العمولات',
          input.id || 'NEW_PARTNER'
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = upsertCommissionPartnerTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async upsertCommissionRule(
    input: UpsertCommissionRuleInput
  ): Promise<TransactionResult<CommissionRule>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_RULES_MANAGE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_RULES_MANAGE'],
          'إدارة قواعد العمولات',
          input.id || 'NEW_RULE'
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = upsertCommissionRuleTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async createCommissionRecord(
    input: CreateCommissionRecordInput
  ): Promise<TransactionResult<CommissionRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_RECORD_CREATE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_RECORD_CREATE'],
          'إنشاء سجل عمولة',
          input.reservationId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = createCommissionRecordTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async adjustCommissionRecord(
    input: AdjustCommissionRecordInput
  ): Promise<TransactionResult<CommissionRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_RULES_MANAGE', 'COMMISSION_APPROVE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_RULES_MANAGE', 'COMMISSION_APPROVE'],
          'تعديل مبلغ عمولة موثق',
          input.commissionRecordId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = adjustCommissionRecordTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async approveCommissionRecord(
    input: ApproveCommissionRecordInput
  ): Promise<TransactionResult<CommissionRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_APPROVE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_APPROVE'],
          'اعتماد عمولة',
          input.commissionRecordId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = approveCommissionRecordTransactional({
        state: this.state,
        input,
        approverUserId: activeUser.id,
        approverName: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async rejectCommissionRecord(
    input: RejectCommissionRecordInput
  ): Promise<TransactionResult<CommissionRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_REJECT', 'COMMISSION_APPROVE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_REJECT'],
          'رفض عمولة',
          input.commissionRecordId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = rejectCommissionRecordTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async cancelCommissionRecord(
    input: CancelCommissionRecordInput
  ): Promise<TransactionResult<CommissionRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_REJECT', 'COMMISSION_APPROVE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_REJECT', 'COMMISSION_APPROVE'],
          'إلغاء سجل عمولة',
          input.commissionRecordId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = cancelCommissionRecordTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async payCommissionRecords(
    input: PayCommissionRecordsInput
  ): Promise<
    TransactionResult<{
      payout: CommissionPayout;
      cashMovement: CashMovement;
      updatedRecords: CommissionRecord[];
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_PAYOUT']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_PAYOUT'],
          'صرف عمولات معتمدة',
          input.allocations?.map((a) => a.commissionRecordId).join(',') || 'BATCH'
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = payCommissionRecordsTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async reverseCommissionPayout(
    input: ReverseCommissionPayoutInput
  ): Promise<
    TransactionResult<{
      payout: CommissionPayout;
      reversalCashMovement: CashMovement;
      updatedRecords: CommissionRecord[];
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_REVERSE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_REVERSE'],
          'عكس صرف عمولة',
          input.payoutId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = reverseCommissionPayoutTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async collectCommissionClawback(
    input: CollectCommissionClawbackInput
  ): Promise<
    TransactionResult<{
      collection: CommissionClawbackCollectionRecord;
      cashMovement: CashMovement;
      updatedRecord: CommissionRecord;
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_CLAWBACK_MANAGE']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_CLAWBACK_MANAGE'],
          'تحصيل استرداد عمولة (Clawback)',
          input.commissionRecordId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = collectCommissionClawbackTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async applyCommissionClawbackOffset(
    input: ApplyCommissionClawbackOffsetInput
  ): Promise<
    TransactionResult<{
      allocations: CommissionClawbackOffsetAllocation[];
      updatedTargetRecord: CommissionRecord;
      updatedSourceRecords: CommissionRecord[];
      totalOffsetAmount: number;
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['COMMISSION_CLAWBACK_OFFSET']);
      if (!auth.allowed) {
        await this.logCommissionRbacDenial(
          ['COMMISSION_CLAWBACK_OFFSET'],
          'مقاصّة استرداد عمولة (Clawback Offset)',
          input.targetCommissionRecordId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: input.idempotencyKey || 'RBAC-DENIED',
          errorCode: 'RBAC_DENIED',
          errorMessageAr: auth.messageAr,
          rolledBack: true,
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = applyCommissionClawbackOffsetTransactional({
        state: this.state,
        input,
        performedByUserId: activeUser.id,
        performedBy: activeUser.fullName,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  // ============================================================================
  // COMMAND 37.3 (P0-09..P0-14): TAX GOVERNANCE, LIABILITIES & SETTLEMENTS
  // ============================================================================

  private async logTaxGovernanceRbacDenial(
    requiredPerms: string[],
    operationLabelAr: string,
    entityId: string
  ): Promise<void> {
    const draft = structuredClone(this.state);
    const activeUser = this.getActiveUser(draft);
    const activeRole = this.getActiveRole(draft);
    draft.auditLogs.unshift({
      id: `AUD-TAXGOV-DENY-${Date.now()}-${draft.auditLogs.length + 1}`,
      userId: activeUser?.id || 'UNKNOWN',
      userName: activeUser?.fullName || 'غير معروف',
      actionType: 'AUTH',
      entityName: 'TaxGovernanceAccessControl',
      entityId,
      previousValue: `ROLE=${activeRole?.id || activeUser?.roleId || 'NONE'}`,
      newValue: `RBAC_DENIED (Required: ${requiredPerms.join(' | ')})`,
      reason: `رفض محاولة (${operationLabelAr}) لعدم توفر الصلاحية الرقابية المطلوبة.`,
      timestamp: new Date().toISOString(),
    });
    await this.commitState(draft);
  }

  public getTaxLiabilityEntries(): TaxLiabilityEntry[] {
    return structuredClone(this.state.taxLiabilityEntries ?? []);
  }

  public getTaxRemittances(): TaxRemittanceRecord[] {
    return structuredClone(this.state.taxRemittances ?? []);
  }

  public getCommercialAdjustments(): CommercialAdjustmentRecord[] {
    return structuredClone(this.state.commercialAdjustments ?? []);
  }

  public getPartyCommercialRelationships(): PartyCommercialRelationship[] {
    return structuredClone(this.state.partyCommercialRelationships ?? []);
  }

  public getClientSupplierOffsets(): ClientSupplierOffsetRecord[] {
    return structuredClone(this.state.clientSupplierOffsets ?? []);
  }

  public getWithholdingTaxConfigs(): WithholdingTaxConfig[] {
    return structuredClone(this.state.withholdingTaxConfigs ?? []);
  }

  public getWithholdingTaxRecords(): WithholdingTaxRecord[] {
    return structuredClone(this.state.withholdingTaxRecords ?? []);
  }

  public getTaxPeriods(): TaxPeriodRecord[] {
    return structuredClone(this.state.taxPeriods ?? []);
  }

  public getTaxAndFeeRules(): TaxAndFeeRule[] {
    return structuredClone(this.state.taxAndFeeRules ?? []);
  }

  public getTaxGovernanceUserCapabilities(): TaxGovernanceUserCapabilities {
    return getTaxGovernanceUserCapabilitiesPure({
      users: this.state.users,
      roles: this.state.roles,
      activeUserId: this.state.activeUserId,
    });
  }

  public getTaxGovernanceSummary(): Record<CurrencyCode, TaxGovernanceCurrencySummary> {
    return buildTaxGovernanceCurrencySummaryPure({
      taxLiabilityEntries: this.state.taxLiabilityEntries,
      taxRemittances: this.state.taxRemittances,
      commercialAdjustments: this.state.commercialAdjustments,
      clientSupplierOffsets: this.state.clientSupplierOffsets,
    });
  }

  public getTaxAnalyticsReport(filters?: {
    startDate?: string;
    endDate?: string;
    periodId?: string;
    category?: string;
    status?: string;
    currency?: 'ALL' | CurrencyCode;
  }): TaxAnalyticsReportResult {
    return buildTaxAnalyticsReportPure({
      customerInvoices: this.state.customerInvoices,
      supplierInvoices: this.state.supplierInvoices,
      taxAdjustments: this.state.taxAdjustments,
      taxLiabilityEntries: this.state.taxLiabilityEntries,
      taxRemittances: this.state.taxRemittances,
      commercialAdjustments: this.state.commercialAdjustments,
      clientSupplierOffsets: this.state.clientSupplierOffsets,
      withholdingTaxRecords: this.state.withholdingTaxRecords,
      taxPeriods: this.state.taxPeriods,
      filters,
    });
  }

  public async upsertTaxAndFeeRule(params: {
    id?: string;
    code: string;
    nameAr: string;
    nameEn?: string;
    kind: TaxAndFeeKind;
    calculationMethod: TaxAndFeeCalculationMethod;
    beneficiaryClassification: TaxAndFeeBeneficiaryClassification;
    calculationBase: TaxAndFeeCalculationBase;
    inclusive: boolean;
    ratePercent?: number | null;
    fixedAmount?: number | null;
    currency: CurrencyCode;
    applyOrder: number;
    applyOnPreviousRules?: boolean;
    applicableScope?: TaxAndFeeApplicableScope;
    outputTaxLiability?: boolean;
    allowDiscountReduction?: boolean;
    refundableOnCancellation?: boolean;
    taxableOnPenalty?: boolean;
    isActive: boolean;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
    notes?: string;
    reason?: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<TaxAndFeeRule>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission([
        'TAX_RULES_MANAGE',
        'INVOICE_SETTINGS_MANAGE',
        'MANAGE_SETTINGS',
        'APPROVE_FINANCE',
      ]);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_RULES_MANAGE', 'MANAGE_SETTINGS'],
          'إدارة قواعد الضرائب والرسوم',
          params.id || params.code
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = upsertTaxAndFeeRuleTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-TAXRULE-${params.code}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async toggleTaxAndFeeRuleStatus(params: {
    ruleId: string;
    isActive: boolean;
    reason?: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<TaxAndFeeRule>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission([
        'TAX_RULES_MANAGE',
        'INVOICE_SETTINGS_MANAGE',
        'MANAGE_SETTINGS',
        'APPROVE_FINANCE',
      ]);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_RULES_MANAGE', 'MANAGE_SETTINGS'],
          'تفعيل أو تعطيل قاعدة ضريبية',
          params.ruleId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = toggleTaxAndFeeRuleStatusTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() ||
          `IDEMP-TAXRULE-TOGGLE-${params.ruleId}-${params.isActive ? 1 : 0}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public previewTaxPeriodSummary(periodId: string): TaxPeriodSummarySnapshot | null {
    const period = (this.state.taxPeriods ?? []).find((p) => p.id === periodId);
    if (!period) return null;
    return buildTaxPeriodPreviewSummaryPure({
      period,
      customerInvoices: this.state.customerInvoices,
      supplierInvoices: this.state.supplierInvoices,
      taxAdjustments: this.state.taxAdjustments,
      taxLiabilityEntries: this.state.taxLiabilityEntries,
      taxRemittances: this.state.taxRemittances,
      commercialAdjustments: this.state.commercialAdjustments,
      clientSupplierOffsets: this.state.clientSupplierOffsets,
    });
  }

  public async recordTaxLiabilityEntriesFromSource(params: {
    sourceType: Extract<
      TaxLiabilitySourceType,
      'CUSTOMER_INVOICE' | 'SUPPLIER_INVOICE' | 'RESERVATION' | 'TAX_ADJUSTMENT'
    >;
    sourceId: string;
    recognitionPolicy: TaxLiabilityRecognitionPolicy;
    recognitionDate?: string;
    dueDate?: string | null;
    explicitPolicyOverrideReason?: string;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<TaxLiabilityEntry[]>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['TAX_LIABILITY_RECORD', 'MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_LIABILITY_RECORD'],
          'إثبات التزام ضريبي',
          params.sourceId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = recordTaxLiabilityEntriesFromSourceTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() ||
          `IDEMP-TXL-${params.sourceType}-${params.sourceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async reverseTaxLiabilityEntry(params: {
    liabilityId: string;
    reason: string;
    reversalDate?: string;
    expectedVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<
    TransactionResult<{
      originalEntry: TaxLiabilityEntry;
      reversalEntry: TaxLiabilityEntry;
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['TAX_LIABILITY_REVERSE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_LIABILITY_REVERSE', 'APPROVE_FINANCE'],
          'عكس قيد التزام ضريبي',
          params.liabilityId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = reverseTaxLiabilityEntryTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-TXL-REV-${params.liabilityId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async recordTaxRemittance(params: {
    currency: CurrencyCode;
    remittanceDate: string;
    totalAmount: number;
    financialAccountId: string;
    method: PaymentMethod;
    authorityOrRecipientName: string;
    referenceNote?: string;
    notes?: string;
    allocations: Array<{ liabilityId: string; amount: number }>;
    excessHandlingMode?: 'REJECT' | 'EXPLICIT_UNALLOCATED_ADVANCE';
    allowExcessTaxCredit?: boolean;
    excessReason?: string;
    expectedAccountVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<TaxRemittanceRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['TAX_REMITTANCE_CREATE', 'MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_REMITTANCE_CREATE'],
          'توريد التزام ضريبي',
          params.financialAccountId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = recordTaxRemittanceTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-TXR-${params.currency}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async reverseTaxRemittance(params: {
    remittanceId: string;
    reason: string;
    reversalDate?: string;
    expectedVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<TaxRemittanceRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['TAX_REMITTANCE_REVERSE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_REMITTANCE_REVERSE', 'APPROVE_FINANCE'],
          'عكس توريد ضريبي',
          params.remittanceId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = reverseTaxRemittanceTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-TXR-REV-${params.remittanceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async requestCommercialAdjustmentOrWriteOff(params: {
    adjustmentCategory: CommercialAdjustmentCategory;
    partyType: InvoicePartyType;
    partyId: string;
    invoiceId?: string | null;
    reservationId?: string | null;
    currency: CurrencyCode;
    effectiveDate: string;
    amount: number;
    direction?: 'REDUCE_PARTY_BALANCE' | 'INCREASE_PARTY_BALANCE';
    hasExplicitTaxBasis?: boolean;
    taxBasisNoteAr?: string;
    netCommercialDelta?: number;
    outputTaxDelta?: number;
    recoverableInputTaxDelta?: number;
    nonRecoverableInputTaxDelta?: number;
    passThroughTaxDelta?: number;
    reason: string;
    postImmediately?: boolean;
    requiresDualControl?: boolean;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CommercialAdjustmentRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission([
        'COMMERCIAL_ADJUSTMENT_CREATE',
        'MANAGE_FINANCE',
        'APPROVE_FINANCE',
      ]);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['COMMERCIAL_ADJUSTMENT_CREATE'],
          'طلب تسوية تجارية أو شطب دين',
          params.partyId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = requestCommercialAdjustmentOrWriteOffTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-CADJ-REQ-${params.partyId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async approveOrRejectCommercialAdjustment(params: {
    adjustmentId: string;
    decision: 'APPROVE' | 'REJECT';
    reason?: string;
    allowSingleOwnerException?: boolean;
    singleOwnerExceptionReason?: string;
    expectedVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<CommercialAdjustmentRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['DEBT_WRITEOFF_APPROVE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['DEBT_WRITEOFF_APPROVE', 'APPROVE_FINANCE'],
          'اعتماد أو رفض تسوية تجارية / شطب دين',
          params.adjustmentId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = approveOrRejectCommercialAdjustmentTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-CADJ-DEC-${params.adjustmentId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async upsertPartyCommercialRelationship(params: {
    customerId: string;
    supplierId: string;
    relationshipStatus: 'APPROVED' | 'SUSPENDED';
    agreementReference: string;
    notes?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<PartyCommercialRelationship>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['PARTY_RELATIONSHIP_MANAGE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['PARTY_RELATIONSHIP_MANAGE'],
          'اعتماد علاقة مقاصة بين عميل ومورد',
          `${params.customerId}-${params.supplierId}`
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = upsertPartyCommercialRelationshipTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() ||
          `IDEMP-PREL-${params.customerId}-${params.supplierId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async requestClientSupplierOffset(params: {
    customerId: string;
    supplierId: string;
    currency: CurrencyCode;
    offsetDate: string;
    amount: number;
    reason: string;
    customerInvoiceAllocations?: Array<{ invoiceId: string; amount: number }>;
    supplierInvoiceAllocations?: Array<{ invoiceId: string; amount: number }>;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<ClientSupplierOffsetRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission([
        'PARTY_OFFSET_REQUEST',
        'MANAGE_FINANCE',
        'APPROVE_FINANCE',
      ]);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['PARTY_OFFSET_REQUEST'],
          'طلب مقاصة بين عميل ومورد',
          `${params.customerId}-${params.supplierId}`
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = requestClientSupplierOffsetTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() ||
          `IDEMP-OFF-REQ-${params.customerId}-${params.supplierId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async approveOrRejectClientSupplierOffset(params: {
    offsetId: string;
    decision: 'APPROVE' | 'REJECT';
    reason?: string;
    allowSingleOwnerException?: boolean;
    singleOwnerExceptionReason?: string;
    expectedVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<ClientSupplierOffsetRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['PARTY_OFFSET_APPROVE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['PARTY_OFFSET_APPROVE', 'APPROVE_FINANCE'],
          'اعتماد أو رفض مقاصة عميل/مورد',
          params.offsetId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = approveOrRejectClientSupplierOffsetTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-OFF-DEC-${params.offsetId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async reverseClientSupplierOffset(params: {
    offsetId: string;
    reason: string;
    reversalDate?: string;
    expectedVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<ClientSupplierOffsetRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['PARTY_OFFSET_APPROVE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['PARTY_OFFSET_APPROVE', 'APPROVE_FINANCE'],
          'عكس مقاصة عميل/مورد',
          params.offsetId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = reverseClientSupplierOffsetTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-OFF-REV-${params.offsetId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async upsertWithholdingTaxConfig(params: {
    id?: string;
    code: string;
    nameAr: string;
    enabled: boolean;
    currency: CurrencyCode;
    calculationMode: WithholdingTaxCalculationMode;
    ratePercent: number;
    fixedAmount: number;
    calculationBase: WithholdingTaxCalculationBase;
    applicableSourceTypes: WithholdingTaxSourceType[];
    bearerParty: WithholdingTaxBearerParty;
    authorityOrRecipientName: string;
    autoCreateTaxLiabilityEntry?: boolean;
    notes?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<WithholdingTaxConfig>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['WITHHOLDING_TAX_MANAGE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['WITHHOLDING_TAX_MANAGE'],
          'ضبط إعدادات الاستقطاع من المنبع',
          params.code
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = upsertWithholdingTaxConfigTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-WHTC-${params.code}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async recordWithholdingTax(params: {
    configId: string;
    sourceType: WithholdingTaxSourceType;
    sourceId: string;
    sourceReferenceNumber: string;
    currency: CurrencyCode;
    effectiveDate: string;
    originalGrossAmount: number;
    netExcludingTaxAmount?: number;
    commissionAmount?: number;
    beneficiaryPartyType?: 'CUSTOMER' | 'SUPPLIER' | 'COMMISSION_PARTNER' | 'BROKER' | null;
    beneficiaryPartyId?: string | null;
    beneficiaryName: string;
    bearerPartyOverride?: WithholdingTaxBearerParty;
    reason: string;
    notes?: string;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<
    TransactionResult<{
      withholdingRecord: WithholdingTaxRecord;
      createdTaxLiabilityEntry: TaxLiabilityEntry | null;
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['WITHHOLDING_TAX_MANAGE', 'MANAGE_FINANCE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['WITHHOLDING_TAX_MANAGE'],
          'تسجيل استقطاع من المنبع',
          params.sourceId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = recordWithholdingTaxTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() ||
          `IDEMP-WHT-${params.sourceType}-${params.sourceId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async reverseWithholdingTax(params: {
    withholdingId: string;
    reason: string;
    reversalDate?: string;
    expectedVersion?: number;
    periodOverrideReason?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<WithholdingTaxRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['TAX_LIABILITY_REVERSE', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_LIABILITY_REVERSE', 'APPROVE_FINANCE'],
          'عكس استقطاع من المنبع',
          params.withholdingId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = reverseWithholdingTaxTransactional({
        state: this.state,
        ...params,
        hasPeriodOverridePermission: this.checkPermission(['TAX_PERIOD_OVERRIDE_POST']).allowed,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-WHT-REV-${params.withholdingId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async createTaxPeriod(params: {
    periodCode: string;
    labelAr: string;
    startDate: string;
    endDate: string;
    currencyScope?: 'BOTH' | CurrencyCode;
    notes?: string;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<TaxPeriodRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['TAX_PERIOD_LOCK', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_PERIOD_LOCK', 'APPROVE_FINANCE'],
          'إنشاء فترة ضريبية',
          params.periodCode
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = createTaxPeriodTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-TXP-CRT-${params.periodCode}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async lockTaxPeriod(params: {
    periodId: string;
    reason?: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<
    TransactionResult<{
      period: TaxPeriodRecord;
      frozenSummary: TaxPeriodSummarySnapshot;
    }>
  > {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['TAX_PERIOD_LOCK', 'APPROVE_FINANCE']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_PERIOD_LOCK', 'APPROVE_FINANCE'],
          'إقفال فترة ضريبية',
          params.periodId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = lockTaxPeriodTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-TXP-LOCK-${params.periodId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  public async reopenTaxPeriod(params: {
    periodId: string;
    reason: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    simulatedFailure?: SimulatedFailureMode;
  }): Promise<TransactionResult<TaxPeriodRecord>> {
    return this.allocationLock.runAtomically(async () => {
      const auth = this.checkPermission(['TAX_PERIOD_REOPEN']);
      if (!auth.allowed) {
        await this.logTaxGovernanceRbacDenial(
          ['TAX_PERIOD_REOPEN'],
          'إعادة فتح فترة ضريبية مقفلة',
          params.periodId
        );
        return {
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: auth.messageAr,
          idempotencyKey: params.idempotencyKey || 'RBAC-DENIED',
        };
      }
      const activeUser = this.requireAuthenticatedUser(this.state);
      const tx = reopenTaxPeriodTransactional({
        state: this.state,
        ...params,
        performedBy: activeUser.fullName,
        performedByUserId: activeUser.id,
        idempotencyKey:
          params.idempotencyKey?.trim() || `IDEMP-TXP-REOPEN-${params.periodId}-${Date.now()}`,
        nowIso: new Date().toISOString(),
      });
      if (tx.result.success || tx.result.outcomeStatus === 'ALREADY_PROCESSED') {
        await this.commitState(tx.committedState);
      }
      return tx.result;
    });
  }

  /**
   * Internal-only backup provider for AutoBackupScheduler so encrypted backups preserve
   * PBKDF2 hashes while `getSnapshot()` remains strictly redacted (AUTH-02 & Section 5).
   * Enforces BOTH an active authenticated session AND explicit MANAGE_SETTINGS authority.
   */
  public getAuthorizedRawSnapshotForBackup(): IrmDatabaseSnapshot | null {
    if (!this.hasValidAuthenticatedSession(this.state)) {
      return null;
    }
    const auth = this.checkPermission(['MANAGE_SETTINGS']);
    if (!auth.allowed) {
      return null;
    }
    return structuredClone(this.state);
  }
}

export const irmRepository = new IrmRepository();
autoBackupScheduler.setSnapshotProvider(() => irmRepository.getAuthorizedRawSnapshotForBackup());

