export type CurrencyCode = 'SAR' | 'MAD';

export type BookingStatus =
  | 'REQUEST'
  | 'TENTATIVE'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'COMPLETED'
  | 'NO_SHOW';

export type SupplierBookingStatus =
  | 'REQUEST'
  | 'TENTATIVE'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export type PaymentStatus =
  | 'UNPAID'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'
  | 'OVERDUE';

export type SupplySourceType = 'CONTRACT' | 'ON_REQUEST';

export type CustomerType = 'INDIVIDUAL' | 'TRAVEL_AGENCY';

export type PaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'DEPOSIT' | 'CARD' | 'CHEQUE';

export type DocumentType =
  | 'INVOICE'
  | 'PRICE_QUOTE'
  | 'BOOKING_CONFIRMATION'
  | 'PAYMENT_RECEIPT'
  | 'CUSTOMER_STATEMENT'
  | 'SUPPLIER_STATEMENT'
  | 'OPERATIONAL_REPORT'
  | 'PDF_EXPORT';

export type OperationalStatus =
  | 'EXPECTED_ARRIVAL'
  | 'CHECKED_IN'
  | 'IN_HOUSE'
  | 'CHECKED_OUT'
  | 'NO_SHOW';

export type PermissionActionCategory =
  | 'VIEW'
  | 'CREATE'
  | 'EDIT'
  | 'APPROVE'
  | 'CANCEL'
  | 'PAYMENT'
  | 'REVERSE'
  | 'EXPORT'
  | 'ADMIN';

export interface Permission {
  id: string;
  code: string;
  nameAr: string;
  descriptionAr?: string;
  module: string;
  moduleLabelAr?: string;
  actionCategory?: PermissionActionCategory;
  isExplicitApprovalOnly?: boolean;
}

export interface Role {
  id: string;
  code?: string;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string;
  permissions: string[];
  isBuiltIn?: boolean;
  isRetired?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type UserAccountStatus = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export interface User {
  id: string;
  fullName: string;
  username: string;
  jobTitle?: string;
  emailOrPhone?: string;
  notes?: string;
  roleId: string;
  pinHash: string;
  pinSalt: string;
  recoveryKeyHash?: string;
  recoveryKeySalt?: string;
  boundGoogleEmail?: string | null;
  isActive: boolean;
  accountStatus?: UserAccountStatus;
  mustChangePin?: boolean;
  isDefaultCredential?: boolean;
  isSeedAccount?: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  lastPinChangedAt?: string | null;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface UserSession {
  id: string;
  userId: string;
  roleId?: string;
  startedAt: string;
  lastActivityAt?: string;
  expiresAt: string;
  deviceInfo: string;
  isActive: boolean;
  invalidatedReason?: string | null;
}

export interface SystemMigrationMetadata {
  schemaVersion: number;
  usersAndRolesSeededVersion: number;
  permissionCatalogMigratedVersion: number;
  demoOperationalDataCleanedVersion: number;
  dualRolePartnersMigratedVersion?: number;
  simulationCenterMigratedVersion?: number;
  isCleanProductionMode?: boolean;
  firstRunAdminCompleted?: boolean;
  appliedMigrations: string[];
  lastMigratedAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  actionType:
    | 'CREATE'
    | 'UPDATE'
    | 'STATUS_CHANGE'
    | 'INVENTORY_ADJUST'
    | 'PAYMENT'
    | 'REFUND'
    | 'EXPENSE'
    | 'EXCHANGE_RATE'
    | 'CANCEL'
    | 'AUTH'
    | 'BACKUP'
    | 'RESTORE'
    | 'REVERSAL'
    | 'ADJUSTMENT'
    | 'APPROVE'
    | 'DOCUMENT'
    | 'ARCHIVE'
    | 'COMMISSION';
  entityName: string;
  entityId: string;
  previousValue: string;
  newValue: string;
  reason: string;
  timestamp: string;
}

export interface DocumentFieldVisibility {
  showLogo: boolean;
  showTradeName: boolean;
  showPersonalName: boolean;
  showAddress: boolean;
  showPhone: boolean;
  showEmail: boolean;
  showWebsite: boolean;
  showTaxNumber: boolean;
  showStampAndSignature: boolean;
  showFooterNotes: boolean;
  showBrandHeaderBanner: boolean;
}

export interface DocumentTemplate {
  id: string;
  documentType: DocumentType;
  titleAr: string;
  visibility: DocumentFieldVisibility;
  customHeaderNote: string;
  customFooterNote: string;
}

export interface BusinessProfile {
  id: string;
  tradeNameAr: string;
  tradeNameEn: string;
  professionalName: string;
  logoDataUrl: string;
  address: string;
  city: string;
  country: string;
  phone: string;
  secondaryPhone: string;
  email: string;
  website: string;
  taxNumber: string;
  licenseNumber: string;
  stampSignatureText: string;
  defaultCurrency: CurrencyCode;
  secondaryCurrency: CurrencyCode;
  updatedAt: string;
}

export interface HotelRoomType {
  id: string;
  hotelId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  occupancy: number;
  extraBedAllowed: boolean;
  defaultMealPlan: string;
}

export type RecordDataSource = 'SEED' | 'PRODUCTION';

export interface Hotel {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  city: string;
  country: string;
  district: string;
  stars: number;
  address: string;
  geoLocation: string;
  phone: string;
  email: string;
  website: string;
  defaultCheckInTime: string;
  defaultCheckOutTime: string;
  facilities: string[];
  notes: string;
  roomTypes: HotelRoomType[];
  supplierIds: string[];
  isActive: boolean;
  createdAt: string;
  archivedAt?: string | null;
  archiveReason?: string;
  defaultCancellationPolicy?: StructuredCancellationPolicy;
  dataSource?: RecordDataSource;
}

export interface Supplier {
  id: string;
  code: string;
  tradeName: string;
  legalName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  country: string;
  city?: string;
  registrationNumber?: string;
  taxId?: string;
  website?: string;
  defaultCurrency: CurrencyCode;
  paymentTerms: string;
  cancellationPolicy: string;
  requestMethod: 'WHATSAPP_EMAIL' | 'PORTAL' | 'DIRECT_EMAIL' | 'PHONE';
  notes: string;
  hotelIds: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  version?: number;
  archivedAt?: string | null;
  archiveReason?: string;
  defaultCancellationPolicy?: StructuredCancellationPolicy;
  partnerRelationshipId?: string | null;
  linkedCustomerId?: string | null;
  dataSource?: RecordDataSource;
}

export interface SupplierHotel {
  id: string;
  supplierId: string;
  hotelId: string;
  isPreferred: boolean;
  notes: string;
}

export interface ContractRoomAllocation {
  id: string;
  contractId: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  occupancy: number;
  contractedRoomsCount: number;
  baseBuyRatePerNight: number;
  weekendBuyRatePerNight: number;
  mealPlan: string;
  minStayNights: number;
  releaseDaysBeforeArrival: number;
}

export interface ContractRate {
  id: string;
  contractId: string;
  roomTypeId: string;
  seasonName: string;
  startDate: string;
  endDate: string;
  weekdayRate: number;
  weekendRate: number;
  mealPlan: string;
  taxPercent: number;
}

export interface ContractDateRule {
  id: string;
  contractId: string;
  startDate: string;
  endDate: string;
  minStayNights: number;
  closedToArrival: boolean;
  notes: string;
}

export interface ContractBlackoutDate {
  id: string;
  contractId: string;
  roomTypeId: string | null;
  startDate: string;
  endDate: string;
  blockedRoomsCount: number;
  reason: string;
}

export interface Contract {
  id: string;
  contractNumber: string;
  hotelId: string;
  supplierId: string;
  createdAt: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  status: 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'DRAFT';
  paymentTerms: string;
  cancellationPolicy: string;
  contractTerms: string;
  taxIncluded: boolean;
  taxPercent: number;
  notes: string;
  allocations: ContractRoomAllocation[];
  seasonalRates: ContractRate[];
  dateRules: ContractDateRule[];
  blackoutDates: ContractBlackoutDate[];
  version?: number;
  enforceReleaseCutoff?: boolean;
  statusReason?: string;
  statusChangedAt?: string;
  statusChangedBy?: string;
  updatedAt?: string;
  archivedAt?: string | null;
  archiveReason?: string;
  historicalSnapshot?: HistoricalContractSnapshot;
  structuredCancellationPolicy?: StructuredCancellationPolicy;
  dataSource?: RecordDataSource;
}

export interface InventoryLedger {
  id: string;
  contractId: string;
  hotelId: string;
  roomTypeId: string;
  nightDate: string;
  movementType:
    | 'CONTRACT_INITIAL'
    | 'RESERVE_TENTATIVE'
    | 'CONFIRM_SALE'
    | 'RELEASE_CANCEL'
    | 'CANCEL_BOOKING'
    | 'CONTRACT_QTY_ADJUST'
    | 'APPROVED_ERROR_CORRECTION'
    | 'MANUAL_BLOCK'
    | 'MANUAL_RELEASE'
    | 'EXPIRE';
  quantityDelta: number;
  referenceReservationId: string | null;
  reason: string;
  performedBy: string;
  createdAt: string;
}

export interface InventoryTemporaryHold {
  reservationId: string;
  reservationNumber: string;
  roomsCount: number;
  expiresAt: string | null;
  reason: string;
  createdBy: string;
  isExpired: boolean;
}

export interface InventoryReservation {
  id: string;
  contractId: string;
  hotelId: string;
  roomTypeId: string;
  reservationId: string;
  nightDate: string;
  roomsCount: number;
  state: 'RESERVED' | 'CONFIRMED' | 'RELEASED';
}

export interface DailyInventoryCell {
  contractId: string;
  contractNumber: string;
  hotelId: string;
  hotelNameAr: string;
  supplierId: string;
  supplierName: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  nightDate: string;
  totalContracted: number;
  allocated: number;
  reserved: number;
  confirmed: number;
  blocked: number;
  expired: number;
  released: number;
  available: number;
  buyRatePerNight: number;
  currency: CurrencyCode;
  consumingReservationIds: string[];
  temporaryHolds?: InventoryTemporaryHold[];
}

export interface Customer {
  id: string;
  code: string;
  type: CustomerType;
  fullName: string;
  tradeName: string;
  legalName: string;
  contactPerson: string;
  phone: string;
  email: string;
  country: string;
  city: string;
  address: string;
  registrationNumber?: string;
  taxId?: string;
  website?: string;
  idDocumentNumber: string;
  preferredCurrency: CurrencyCode;
  paymentTerms: string;
  creditLimit: number;
  /** COMMAND 28: Optional per-currency credit limits (never mixes SAR and MAD) */
  creditLimitsByCurrency?: Partial<Record<CurrencyCode, number>>;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  version?: number;
  archivedAt?: string | null;
  archiveReason?: string;
  partnerRelationshipId?: string | null;
  linkedSupplierId?: string | null;
  dataSource?: RecordDataSource;
}

export type TravelAgency = Customer;

export interface CustomerReservationRoom {
  id: string;
  reservationId: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  guestNames: string[];
  mealPlan: string;
  buyRatePerNight: number;
  sellRatePerNight: number;
  nightsCount: number;
  totalBuyCost: number;
  totalSellAmount: number;
}

export interface BookingStatusHistory {
  id: string;
  reservationId: string;
  entityType: 'CUSTOMER_RESERVATION' | 'SUPPLIER_REQUEST';
  previousStatus: string;
  newStatus: string;
  changedAt: string;
  changedBy: string;
  reason: string;
  supportingDocId: string | null;
}

export type ReservationGuestType = 'ADULT' | 'CHILD';

export interface ReservationGuest {
  id: string;
  fullName: string;
  guestType: ReservationGuestType;
  isLeadGuest: boolean;
  /** Matches CustomerReservationRoom.id */
  roomLineId: string;
  dateOfBirth?: string;
  documentNumber?: string;
  nationality?: string;
}

// ============================================================================
// COMMAND 37.1 (P0/P1) — UNIFIED TAXES, FEES & NET REVENUE DOMAIN TYPES
// ============================================================================

export type TaxAndFeeKind = 'TAX' | 'FEE';

export type TaxAndFeeCalculationMethod =
  | 'PERCENTAGE'
  | 'FIXED'
  | 'PER_NIGHT'
  | 'PER_ROOM_NIGHT'
  | 'PER_PERSON_NIGHT'
  | 'PER_ROOM'
  | 'PER_PERSON';

export type TaxAndFeeBeneficiaryClassification =
  | 'GOVERNMENT_PASS_THROUGH'
  | 'SUPPLIER_PASS_THROUGH'
  | 'BROKER_REVENUE'
  | 'OTHER_PASS_THROUGH';

export type TaxAndFeeCalculationBase =
  | 'NET_BASE'
  | 'PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES'
  | 'ROOM_SUBTOTAL'
  | 'NET_AFTER_DISCOUNT';

export type TaxAndFeeApplicableScope = 'BOTH' | 'SELL' | 'SUPPLY';

export type TaxAccountingCategory =
  | 'OUTPUT_TAX'
  | 'RECOVERABLE_INPUT_TAX'
  | 'NON_RECOVERABLE_INPUT_TAX'
  | 'GOVERNMENT_PASS_THROUGH'
  | 'SUPPLIER_PASS_THROUGH'
  | 'BROKER_FEE_REVENUE'
  | 'OTHER_PASS_THROUGH';

export type InputTaxRecoverabilityClassification =
  | 'RECOVERABLE'
  | 'NON_RECOVERABLE'
  | 'PARTIAL'
  | 'UNSPECIFIED';

export interface ContractRateNightTaxSnapshot {
  nightDate: string;
  contractRateId: string | null;
  seasonNameAr: string;
  taxIncluded: boolean;
  configuredTaxPercent: number;
  appliedTaxPercent: number;
  source: 'CONTRACT_RATE' | 'CONTRACT_DEFAULT' | 'EXPLICIT_OVERRIDE';
}

export interface TaxAndFeeRule {
  id: string;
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
  /** COMMAND 37.2 (P0-04..P0-07): Explicit tax behavior metadata without hardcoding tax laws */
  outputTaxLiability?: boolean;
  allowDiscountReduction?: boolean;
  refundableOnCancellation?: boolean;
  taxableOnPenalty?: boolean;
  isActive: boolean;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  notes?: string;
  version?: number;
}

export interface TaxAndFeeRuleSnapshot {
  capturedAt: string;
  ruleId: string | null;
  code: string;
  nameAr: string;
  kind: TaxAndFeeKind;
  calculationMethod: TaxAndFeeCalculationMethod;
  beneficiaryClassification: TaxAndFeeBeneficiaryClassification;
  calculationBase: TaxAndFeeCalculationBase;
  inclusive: boolean;
  ratePercent: number | null;
  fixedAmount: number | null;
  currency: CurrencyCode;
  applyOrder: number;
  applyOnPreviousRules: boolean;
  ruleVersion: number | null;
  outputTaxLiability?: boolean;
  allowDiscountReduction?: boolean;
  refundableOnCancellation?: boolean;
  taxableOnPenalty?: boolean;
}

export interface TaxAndFeeLineItem {
  id: string;
  ruleId: string | null;
  code: string;
  nameAr: string;
  kind: TaxAndFeeKind;
  beneficiaryClassification: TaxAndFeeBeneficiaryClassification;
  calculationMethod: TaxAndFeeCalculationMethod;
  calculationBase: TaxAndFeeCalculationBase;
  inclusive: boolean;
  ratePercent: number | null;
  fixedAmount: number | null;
  quantityBasis: number;
  baseAmount: number;
  computedAmount: number;
  currency: CurrencyCode;
  applyOrder: number;
  ruleSnapshot: TaxAndFeeRuleSnapshot;
}

export interface ReservationTaxSummary {
  taxIncludedInContract: boolean;
  contractTaxPercent: number;
  sellPricesIncludeTax: boolean;
  appliedSellTaxPercent: number;
  computedSellTaxAmount: number;
  additionalFeesAmount: number;
  totalTaxesAndFeesAmount: number;
  /** COMMAND 37.1 (P0/P1): Optional structured multi-rule tax & fee summary (100% backward compatible) */
  currency?: CurrencyCode;
  lines?: TaxAndFeeLineItem[];
  taxLines?: TaxAndFeeLineItem[];
  totalTaxesAmount?: number;
  totalFeesAmount?: number;
  inclusiveTaxesExtractedAmount?: number;
  exclusiveTaxesAddedAmount?: number;
  inclusiveFeesExtractedAmount?: number;
  exclusiveFeesAddedAmount?: number;
  governmentPassThroughAmount?: number;
  supplierPassThroughAmount?: number;
  otherPassThroughAmount?: number;
  totalPassThroughTaxesAndFeesAmount?: number;
  brokerFeeRevenueAmount?: number;
  netCommercialSellAmount?: number;
  netSellExcludingTaxAndPassThrough?: number;
  grossSellTotal?: number;
  /** COMMAND 37.2 (P0-07): Broker output tax when explicitly configured via outputTaxLiability */
  outputTaxAmount?: number;
  /** COMMAND 37.2 (P0-08): Frozen seasonal/contract night-by-night rate & tax snapshots */
  contractRateTaxSnapshots?: ContractRateNightTaxSnapshot[];
  weightedContractTaxPercent?: number;
  calculationSnapshot?: {
    capturedAt?: string;
    calculationVersion: string;
    rulesCount: number;
    includesInclusiveExtraction: boolean;
    notesAr?: string;
  };
}

export interface TaxClassificationCurrencySummary {
  currency: CurrencyCode;
  netTaxableCommercialRevenue: number;
  brokerFeeRevenue: number;
  outputTaxTotal: number;
  passThroughGovernmentTaxesAndFees: number;
  passThroughSupplierTaxesAndFees: number;
  passThroughOtherFees: number;
  passThroughTotal: number;
  totalCollectedOutputTax: number;
  totalCollectedPassThrough: number;
  totalCollectedBrokerFees: number;
  totalCollectedNetCommercial: number;
  supplierNetSupplyCostExcludingTax: number;
  supplierInputTaxTotal: number;
  recoverableInputTax: number;
  nonRecoverableInputTax: number;
  unspecifiedRecoverabilityInputTax: number;
  totalPaidInputTax: number;
  creditNotesTaxReductionTotal: number;
  debitNotesTaxIncreaseTotal: number;
  cancellationTaxReversedTotal: number;
  retainedPenaltyTaxTotal: number;
  customerInvoicesCount: number;
  supplierInvoicesCount: number;
  activeTaxAdjustmentsCount: number;
}

export interface CustomerReservation {
  id: string;
  reservationNumber: string;
  createdAt: string;
  customerId: string;
  customerType: CustomerType;
  hotelId: string;
  city: string;
  supplyType: SupplySourceType;
  contractId: string | null;
  supplierId: string;
  selectedSupplierRequestId?: string | null;
  selectedSupplierQuotedTotal?: number;
  actualSupplyCost?: number;
  sourcingSelectionReason?: string;
  checkIn: string;
  checkOut: string;
  nightsCount: number;
  rooms: CustomerReservationRoom[];
  totalRoomsCount: number;
  totalGuestsCount: number;
  leadGuestName: string;
  /** COMMAND 26 (P1-A): Optional structured multi-guest roster synced with rooms[].guestNames */
  guests?: ReservationGuest[];
  /** COMMAND 26 (P1-A): Optional documented tax & fees breakdown synced with taxesAndFeesAmount */
  taxBreakdown?: ReservationTaxSummary;
  currency: CurrencyCode;
  exchangeRateToSAR: number;
  subtotalSellAmount: number;
  extraServicesAmount: number;
  taxesAndFeesAmount: number;
  discountAmount: number;
  totalSellAmount: number;
  /** COMMAND 37.1: Commercial sell excluding extracted/added taxes & pass-through fees */
  netCommercialSellAmount?: number;
  /** COMMAND 37.1: Total pass-through taxes & fees collected on behalf of government/supplier/third-party */
  passThroughTaxesAndFeesAmount?: number;
  /** COMMAND 37.1: Fees classified explicitly as broker revenue (included in broker profit) */
  brokerFeeRevenueAmount?: number;
  totalSupplyCost: number;
  otherExpensesAmount: number;
  expectedGrossProfit: number;
  expectedNetProfit: number;
  paidAmount: number;
  supplierPaidAmount?: number;
  remainingBalance: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  operationalStatus: OperationalStatus;
  tentativeExpiresAt: string | null;
  supplierConfirmationNumber: string;
  notes: string;
  version?: number;
  idempotencyKey?: string;
  historicalSnapshot?: HistoricalReservationSnapshot;
  /** COMMAND 30 (P1-E): Frozen cancellation & No-Show policy snapshot at booking creation */
  cancellationPolicySnapshot?: ReservationCancellationPolicySnapshot;
  /** COMMAND 30 (P1-E): Finalized cancellation or No-Show financial/inventory settlement outcome */
  cancellationOutcome?: ReservationCancellationOutcome;
  /** COMMAND 35 (P2-D): Optional non-destructive archive metadata */
  archivedAt?: string | null;
  archiveReason?: string | null;
  /** COMMAND 36.2 (P2-E.2): Optional sales owner & external partner attribution for commissions */
  salesOwnerUserId?: string | null;
  salesOwnerName?: string | null;
  referringPartnerId?: string | null;
  referringPartnerType?: CommissionBeneficiaryType | null;
  dataSource?: RecordDataSource;
}

export interface SupplierBookingRoom {
  id: string;
  supplierRequestId: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  roomsCount: number;
  quotedBuyRatePerNight: number;
  approvedBuyRatePerNight: number;
  mealPlan: string;
}

export interface SupplierBookingRequest {
  id: string;
  requestNumber: string;
  customerReservationId: string;
  reservationNumber: string;
  supplierId: string;
  hotelId: string;
  attemptOrder?: number;
  sentAt: string;
  respondedAt: string | null;
  checkIn: string;
  checkOut: string;
  nightsCount: number;
  rooms: SupplierBookingRoom[];
  currency: CurrencyCode;
  exchangeRateToReservationCurrency?: number;
  equivalentInReservationCurrency?: number;
  customerTargetCost: number;
  supplierQuotedTotal: number;
  priceVariance: number;
  mealPlanAndServices?: string;
  paymentTerms?: string;
  cancellationPolicy?: string;
  availabilityStatusAr?: string;
  requiresPrepayment: boolean;
  prepaymentDeadline: string | null;
  isPrepaymentPaid: boolean;
  tentativeExpiresAt: string | null;
  supplierConfirmationNumber: string;
  status: SupplierBookingStatus;
  supplierResponseNotes: string;
  proofAttachmentId: string | null;
  isSelectedOffer?: boolean;
  selectionReason?: string;
  selectedAt?: string | null;
  selectedBy?: string | null;
  deselectionReason?: string;
  deselectedAt?: string | null;
  isIntentionalSplitAllocation?: boolean;
  structuredCancellationPolicy?: StructuredCancellationPolicy;
  /** COMMAND 35 (P2-D): Optional non-destructive archive metadata */
  archivedAt?: string | null;
  archiveReason?: string | null;
  version?: number;
  dataSource?: RecordDataSource;
}

export interface SupplierOfferComparisonRow {
  requestId: string;
  requestNumber: string;
  attemptOrder: number;
  customerReservationId: string;
  reservationNumber: string;
  supplierId: string;
  supplierName: string;
  hotelId: string;
  hotelNameAr: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  checkIn: string;
  checkOut: string;
  stayPeriodFormatted: string;
  roomsCount: number;
  nightsCount: number;
  roomNightsCount: number;
  nightlyRate: number;
  totalOfferCost: number;
  offerCurrency: CurrencyCode;
  reservationCurrency: CurrencyCode;
  documentedExchangeRate: number;
  normalizedCostInReservationCurrency: number;
  customerSellAmountInReservationCurrency: number;
  projectedNetProfitInReservationCurrency: number;
  mealPlanAndServices: string;
  paymentTerms: string;
  cancellationPolicy: string;
  availabilityStatus: SupplierBookingStatus;
  availabilityStatusAr: string;
  offerValidityDeadline: string | null;
  isOfferExpired: boolean;
  supplierReferenceNumber: string;
  isSelectedOffer: boolean;
  selectionReason: string;
}

export interface MultiSupplierConflictReport {
  hasConflict: boolean;
  customerReservationId: string;
  reservationNumber: string;
  confirmedRequestIds: string[];
  selectedRequestIds: string[];
  conflictReasonAr: string | null;
}

export interface PaymentInvoiceAllocation {
  reservationId: string;
  reservationNumber: string;
  allocatedAmount: number;
  currency: CurrencyCode;
  remainingReservationBalanceBefore?: number;
  remainingReservationBalanceAfter?: number;
  previousBalance?: number;
  newRemainingBalance?: number;
  resultingPaymentStatus?: PaymentStatus;
  equivalentInInvoiceCurrency?: number;
  invoiceCurrency?: CurrencyCode;
}

export interface Payment {
  id: string;
  referenceNumber: string;
  date: string;
  direction: 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER';
  partyType: 'CUSTOMER' | 'SUPPLIER';
  partyId: string;
  partyName: string;
  reservationId: string | null;
  reservationNumber: string | null;
  invoiceId: string | null;
  amount: number;
  currency: CurrencyCode;
  exchangeRateToSAR: number;
  equivalentSAR: number;
  method: PaymentMethod;
  financialAccountId: string;
  financialAccountName: string;
  notes: string;
  proofDocumentId: string | null;
  createdBy: string;
  version?: number;
  idempotencyKey?: string;
  receiptId?: string | null;
  receiptNumber?: string | null;
  refundedAmount?: number;
  status?: 'CONFIRMED' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'VOIDED';
  allocations?: PaymentInvoiceAllocation[];
  unallocatedAdvanceCredit?: number;
  isAdvancePayment?: boolean;
  isOverpayment?: boolean;
  originalPaymentCurrency?: CurrencyCode;
  originalPaymentAmount?: number;
  conversionRateApplied?: number;
  conversionDate?: string;
  conversionSource?: string;
  dataSource?: RecordDataSource;
}

export interface IssuedReceipt {
  id: string;
  receiptNumber: string;
  paymentId: string;
  paymentReferenceNumber?: string;
  reservationId: string | null;
  reservationNumber?: string | null;
  partyType?: 'CUSTOMER' | 'SUPPLIER';
  partyId?: string;
  partyName?: string;
  customerId?: string;
  customerName?: string;
  amount: number;
  currency: CurrencyCode;
  method?: PaymentMethod;
  issuedAt: string;
  issuedBy: string;
  idempotencyKey?: string;
  paymentReference?: string;
  notes: string;
}

export type Receipt = Payment;

export interface Invoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  customerId: string;
  reservationId: string;
  currency: CurrencyCode;
  totalAmount: number;
  paidAmount: number;
  status: PaymentStatus;
}

export interface SupplierAccountTransaction {
  id: string;
  supplierId: string;
  date: string;
  referenceNumber: string;
  type:
    | 'SUPPLY_CHARGE'
    | 'PAYMENT'
    | 'PREPAYMENT'
    | 'DISCOUNT'
    | 'SETTLEMENT'
    | 'REFUND'
    | 'REVERSAL'
    | 'ADJUSTMENT'
    | 'CREDIT_NOTE'
    | 'SUPPLIER_PAYMENT';
  description: string;
  debit: number;
  credit: number;
  currency: CurrencyCode;
  exchangeRateToSAR: number;
  reservationId: string | null;
  originalAmount?: number;
  originalCurrency?: CurrencyCode;
  counterCurrency?: CurrencyCode;
  conversionDate?: string;
  exchangeRateSource?: string;
  paymentId?: string;
  isAdvanceOnAccount?: boolean;
}

export interface CustomerAccountTransaction {
  id: string;
  customerId: string;
  date: string;
  referenceNumber: string;
  type:
    | 'BOOKING_INVOICE'
    | 'COLLECTION'
    | 'REFUND'
    | 'DISCOUNT'
    | 'SETTLEMENT'
    | 'REVERSAL'
    | 'ADJUSTMENT'
    | 'CREDIT_NOTE';
  description: string;
  debit: number;
  credit: number;
  currency: CurrencyCode;
  exchangeRateToSAR: number;
  reservationId: string | null;
  originalAmount?: number;
  originalCurrency?: CurrencyCode;
  counterCurrency?: CurrencyCode;
  conversionDate?: string;
  exchangeRateSource?: string;
  paymentId?: string;
  isAdvanceOnAccount?: boolean;
}

export interface StatementLine {
  id: string;
  date: string;
  referenceNumber: string;
  typeLabelAr: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  currency: CurrencyCode;
  exchangeRateToSAR: number;
  equivalentBalanceSAR: number;
  reservationId: string | null;
}

export interface FinancialAccount {
  id: string;
  code: string;
  nameAr: string;
  accountType: 'CASH' | 'BANK';
  bankName: string;
  ibanOrAccountNumber: string;
  currency: CurrencyCode;
  openingBalance: number;
  currentBalance: number;
  isActive: boolean;
  custodianName?: string;
  allowOverdraft?: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  version?: number;
}

export type CashAccount = FinancialAccount;
export type BankAccount = FinancialAccount;

export type CashMovementType =
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'PAYMENT_IN'
  | 'PAYMENT_OUT'
  | 'EXPENSE_OUT'
  | 'EXPENSE_REVERSAL_IN'
  | 'ACCOUNT_ADJUSTMENT_IN'
  | 'ACCOUNT_ADJUSTMENT_OUT'
  | 'COMMISSION_PAYOUT'
  | 'COMMISSION_REVERSAL_IN'
  | 'COMMISSION_CLAWBACK_IN'
  | 'TAX_REMITTANCE_OUT'
  | 'TAX_REMITTANCE_REVERSAL_IN'
  | 'WITHHOLDING_TAX_REMITTANCE_OUT'
  | 'WITHHOLDING_TAX_REMITTANCE_REVERSAL_IN';

export interface CashMovement {
  id: string;
  referenceNumber: string;
  date: string;
  accountId: string;
  accountName: string;
  movementType: CashMovementType;
  amount: number;
  currency: CurrencyCode;
  linkedTransferId: string | null;
  linkedPaymentId: string | null;
  linkedExpenseId?: string | null;
  linkedCommissionPayoutId?: string | null;
  linkedCommissionRecordId?: string | null;
  linkedTaxRemittanceId?: string | null;
  linkedWithholdingTaxId?: string | null;
  linkedReversalOfMovementId?: string | null;
  balanceAfter?: number;
  idempotencyKey?: string;
  description: string;
  performedBy: string;
  dataSource?: RecordDataSource;
}

export interface ExchangeRate {
  id: string;
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  rate: number;
  source: string;
  effectiveDate: string;
  recordedBy: string;
}

export interface CurrencyTransaction {
  id: string;
  date: string;
  originalAmount: number;
  originalCurrency: CurrencyCode;
  targetCurrency: CurrencyCode;
  appliedRate: number;
  convertedAmount: number;
  fxDifferenceSAR: number;
  referenceId: string;
}

export interface Refund {
  id: string;
  referenceNumber: string;
  date: string;
  reservationId: string | null;
  originalPaymentId?: string | null;
  partyType: 'CUSTOMER' | 'SUPPLIER';
  partyId: string;
  partyName?: string;
  amount: number;
  currency: CurrencyCode;
  reason: string;
  accountId: string;
  idempotencyKey?: string;
  performedBy?: string;
}

export type ExpenseScope = 'OPERATIONAL' | 'RESERVATION';

export type OperationalExpenseCategory =
  | 'RENT'
  | 'SALARIES'
  | 'UTILITIES'
  | 'TELECOM_INTERNET'
  | 'MARKETING'
  | 'OFFICE_SUPPLIES'
  | 'MAINTENANCE'
  | 'BANK_FEES'
  | 'ADMIN_OTHER';

export type ReservationExpenseCategory =
  | 'EXTRA_FEES'
  | 'TRANSPORT'
  | 'HOTEL_SERVICES'
  | 'RESERVATION_OPS'
  | 'OTHER_DOCUMENTED';

export type ExpenseCategory = OperationalExpenseCategory | ReservationExpenseCategory;

export type ExpenseStatus = 'PAID' | 'REVERSED';

export interface Expense {
  id: string;
  referenceNumber: string;
  scope: ExpenseScope;
  category: ExpenseCategory;
  categoryLabelAr: string;
  date: string;
  description: string;
  notes?: string;
  amount: number;
  currency: CurrencyCode;
  reservationId: string | null;
  reservationNumber?: string | null;
  accountId: string;
  accountName: string;
  beneficiaryName: string;
  receiptOrInvoiceRef?: string;
  status: ExpenseStatus;
  linkedCashMovementId: string;
  reversalCashMovementId?: string | null;
  reversedAt?: string | null;
  reversedBy?: string | null;
  reversalReason?: string | null;
  correctedByExpenseId?: string | null;
  recordedByUserId: string;
  recordedBy: string;
  createdAt: string;
  idempotencyKey?: string;
  version?: number;
  /** COMMAND 35 (P2-D): Optional non-destructive archive metadata */
  archivedAt?: string | null;
  archiveReason?: string | null;
}

export type AttachmentEntityType =
  | 'CUSTOMER'
  | 'SUPPLIER'
  | 'HOTEL'
  | 'CONTRACT'
  | 'RESERVATION'
  | 'CUSTOMER_INVOICE'
  | 'SUPPLIER_INVOICE'
  | 'PAYMENT'
  | 'EXPENSE'
  | 'SALES_QUOTATION'
  | 'SUPPLIER_REQUEST';

export type AttachmentCategory =
  | 'SUPPLIER_CONTRACT'
  | 'BOOKING_CONFIRMATION'
  | 'INVOICE'
  | 'RECEIPT'
  | 'PAYMENT_PROOF'
  | 'STATEMENT'
  | 'INVENTORY_REPORT'
  | 'CUSTOMER_DOC'
  | 'SUPPLIER_DOC'
  | 'HOTEL_DOC'
  | 'EXPENSE_RECEIPT'
  | 'QUOTATION_DOC'
  | 'GENERAL';

export type AttachmentStatus = 'ACTIVE' | 'ARCHIVED' | 'DELETED';

export type SupportedAttachmentExtension = 'pdf' | 'jpg' | 'jpeg' | 'png' | 'webp' | 'docx' | 'xlsx' | 'txt';

export interface AttachmentEntityLink {
  entityType: AttachmentEntityType;
  entityId: string;
  referenceCode?: string;
  linkedAt: string;
  linkedBy: string;
  linkedByUserId?: string;
}

export interface Attachment {
  id: string;
  /** Display title (editable without touching physical file) */
  title: string;
  /** Alias for display title in COMMAND 34 unified model */
  displayFileName?: string;
  /** Original sanitized file name (immutable reference) */
  fileName: string;
  originalFileName?: string;
  mimeType: string;
  fileExtension?: string;
  sizeBytes: number;
  /** Real SHA-256 hex digest of raw binary file content */
  sha256Hash?: string;
  category: AttachmentCategory;
  /** Primary linked entity (kept for backward compatibility) */
  linkedEntityType: AttachmentEntityType;
  linkedEntityId: string;
  /** Multi-entity link registry preserving a single physical binary file */
  links?: AttachmentEntityLink[];
  referenceCode: string;
  uploadedAt: string;
  uploadedBy: string;
  uploadedByUserId?: string;
  description?: string;
  tags?: string[];
  /** Stable content-addressed local binary storage reference (e.g. BLOB-SHA256-<hash>) */
  storageRef?: string;
  status?: AttachmentStatus;
  /** Protects legal/audit-critical documents from physical deletion */
  retentionProtected?: boolean;
  /** True when raw binary bytes exist in local attachment_blobs storage */
  hasBinaryContent?: boolean;
  contentPreview: string;
  /** Legacy data URL field — retained only for pre-COMMAND-34 backup compatibility */
  fileDataUrl?: string;
  version?: number;
  dataSource?: RecordDataSource;
}

export interface NotificationItem {
  id: string;
  type:
    | 'CONTRACT_EXPIRING'
    | 'TENTATIVE_EXPIRING'
    | 'SUPPLIER_FOLLOWUP'
    | 'UNCONFIRMED_BOOKING'
    | 'SUPPLIER_PAYMENT_DUE'
    | 'CUSTOMER_OVERDUE'
    | 'LOW_INVENTORY'
    | 'UPCOMING_CHECKIN'
    | 'UPCOMING_CHECKOUT';
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  titleAr: string;
  messageAr: string;
  targetModule: NavigationModuleId;
  targetEntityId: string;
  createdAt: string;
  isRead: boolean;
  isScheduled?: boolean;
  scheduledForDate?: string;
  daysUntilCheckIn?: number;
  reservationNumber?: string;
  leadGuestName?: string;
  hotelNameAr?: string;
}

export interface ScheduledNotificationConfig {
  enabled: boolean;
  reminderLeadDays: number;
  referenceDateIso: string;
  lastEvaluatedAt: string;
}

export interface MonthlyProfitTrendPoint {
  monthKey: string;
  monthLabelAr: string;
  shortMonthAr: string;
  profitSAR: number;
  profitMAD: number;
  salesSAR: number;
  salesMAD: number;
  supplyCostSAR: number;
  supplyCostMAD: number;
  roomNightsSAR: number;
  roomNightsMAD: number;
  bookingsCountSAR: number;
  bookingsCountMAD: number;
  marginPercentSAR: number;
  marginPercentMAD: number;
  bookingsCount: number;
}

export interface SystemSetting {
  key: string;
  value: string;
  updatedAt: string;
}

export type BackupUploadStatus = 'SUCCESS' | 'FAILED' | 'PENDING' | 'SKIPPED';
export type BackupDestination = 'LOCAL_FILE' | 'GOOGLE_DRIVE_APPDATA' | 'GOOGLE_DRIVE_FILE';
export type BackupVerificationStatus = 'VERIFIED' | 'PENDING_VERIFICATION' | 'FAILED' | 'UNVERIFIED';
export type BackupRetentionStatus = 'RETAINED' | 'EXPIRED' | 'CLEANED_UP' | 'PERMANENT_LATEST';

export interface BackupManifest {
  backupId: string;
  appName: string;
  appVersion: string;
  createdAt: string;
  databaseFileName: string;
  sha256Checksum: string;
  sizeBytes: number;
  tablesCount: number;
  recordsCount: number;
  walModeVerified: boolean;
  vacuumIntoVerified: boolean;
  destination: BackupDestination;
  uploadStatus: BackupUploadStatus;
  verificationStatus: BackupVerificationStatus;
  retentionStatus: BackupRetentionStatus;
  isLatest: boolean;
  googleDriveFileId?: string;
  googleDriveManifestFileId?: string;
  googleDriveEmail?: string;
  notes?: string;
}

export type GoogleDriveConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'EXPIRED' | 'ERROR';

export interface GoogleDriveAccountConfig {
  connectionStatus: GoogleDriveConnectionStatus;
  connectedEmail?: string;
  oauthScope: string;
  lastConnectedAt?: string;
  lastSuccessfulBackupAt?: string;
  lastBackupStatusAr?: string;
  autoBackupEnabled: boolean;
  retentionDaysWindow: number;
  associatedLocalUserId?: string;
}

export interface TraceabilityItem {
  reqNumber: string;
  titleAr: string;
  moduleName: string;
  files: string[];
  status: 'VERIFIED' | 'TESTED' | 'IMPLEMENTED';
  testName: string;
  testResult: 'PASS';
  notes: string;
}

export type NavigationModuleId =
  | 'DASHBOARD'
  | 'HOTELS'
  | 'SUPPLIERS'
  | 'CONTRACTS'
  | 'INVENTORY'
  | 'RESERVATIONS'
  | 'SUPPLIER_REQUESTS'
  | 'QUOTATIONS'
  | 'CUSTOMERS'
  | 'OPERATIONS'
  | 'FINANCE'
  | 'CASH_BANKS'
  | 'COMMISSIONS'
  | 'TAX_CENTER'
  | 'REPORTS'
  | 'DOCUMENTS'
  | 'ARCHIVE'
  | 'NOTIFICATIONS'
  | 'SETTINGS'
  | 'AUDIT_USERS'
  | 'SIMULATION_CENTER'
  | 'HELP_CENTER';

// ============================================================================
// ORDER 03: TRANSACTION INTEGRITY, IDEMPOTENCY & CONCURRENCY CONTROL TYPES
// ============================================================================

export type TransactionOutcomeStatus =
  | 'COMPLETED'
  | 'ALREADY_PROCESSED'
  | 'CONFLICT'
  | 'FAILED'
  | 'NEEDS_REVIEW';

export type TransactionOutcomeLabelAr =
  | 'تمت العملية'
  | 'العملية مسجلة مسبقاً'
  | 'يوجد تعارض'
  | 'فشلت العملية'
  | 'تحتاج العملية إلى مراجعة';

export type SensitiveOperationType =
  | 'CREATE_RESERVATION'
  | 'AMEND_RESERVATION'
  | 'ALLOCATE_INVENTORY'
  | 'CONFIRM_RESERVATION'
  | 'RECORD_SUPPLIER_PAYMENT'
  | 'RECORD_CUSTOMER_COLLECTION'
  | 'ISSUE_RECEIPT'
  | 'REFUND_PAYMENT'
  | 'TRANSFER_FUNDS'
  | 'RELEASE_INVENTORY'
  | 'CREATE_FINANCIAL_ACCOUNT'
  | 'UPDATE_FINANCIAL_ACCOUNT'
  | 'TOGGLE_FINANCIAL_ACCOUNT'
  | 'DELETE_FINANCIAL_ACCOUNT'
  | 'RECORD_EXPENSE'
  | 'REVERSE_EXPENSE'
  | 'CORRECT_EXPENSE'
  | 'SAVE_CONTRACT'
  | 'TRANSITION_CONTRACT_STATUS'
  | 'LINK_HOTEL_SUPPLIER'
  | 'REQUEST_CREDIT_OVERRIDE'
  | 'APPROVE_CREDIT_OVERRIDE'
  | 'REJECT_CREDIT_OVERRIDE'
  | 'UPDATE_CUSTOMER_CREDIT_LIMIT'
  | 'UPDATE_RESERVATION_GUESTS'
  | 'CANCEL_WITH_PENALTY'
  | 'RECORD_NO_SHOW'
  | 'WAIVE_PENALTY'
  | 'REQUEST_PENALTY_OVERRIDE'
  | 'APPROVE_PENALTY_OVERRIDE'
  | 'REJECT_PENALTY_OVERRIDE'
  | 'CREATE_CUSTOMER_INVOICE'
  | 'CREATE_SUPPLIER_INVOICE'
  | 'UPDATE_DRAFT_INVOICE'
  | 'ISSUE_CUSTOMER_INVOICE'
  | 'ISSUE_SUPPLIER_INVOICE'
  | 'VOID_INVOICE'
  | 'ALLOCATE_PAYMENT_TO_INVOICES'
  | 'RECORD_PAYMENT_WITH_INVOICE_ALLOCATION'
  | 'REVERSE_INVOICE_ALLOCATION'
  | 'UPDATE_INVOICE_DUE_DATE'
  | 'APPLY_INVOICE_CREDIT_NOTE'
  | 'CREATE_SALES_QUOTATION'
  | 'UPDATE_DRAFT_QUOTATION'
  | 'ISSUE_SALES_QUOTATION'
  | 'REVISE_SALES_QUOTATION'
  | 'ACCEPT_SALES_QUOTATION'
  | 'REJECT_SALES_QUOTATION'
  | 'CANCEL_SALES_QUOTATION'
  | 'CONVERT_QUOTATION_TO_RESERVATION'
  | 'BULK_ADJUST_INVENTORY'
  | 'ARCHIVE_RECORD'
  | 'BULK_ARCHIVE'
  | 'RESTORE_ARCHIVED_RECORD'
  | 'BULK_RESTORE_ARCHIVED_RECORDS'
  | 'UPSERT_COMMISSION_PARTNER'
  | 'UPSERT_COMMISSION_RULE'
  | 'CREATE_COMMISSION_RECORD'
  | 'ADJUST_COMMISSION_RECORD'
  | 'APPROVE_COMMISSION_RECORD'
  | 'REJECT_COMMISSION_RECORD'
  | 'CANCEL_COMMISSION_RECORD'
  | 'PAY_COMMISSION_RECORDS'
  | 'REVERSE_COMMISSION_PAYOUT'
  | 'COLLECT_COMMISSION_CLAWBACK'
  | 'APPLY_COMMISSION_CLAWBACK_OFFSET'
  | 'RECORD_TAX_LIABILITY'
  | 'REVERSE_TAX_LIABILITY'
  | 'CREATE_TAX_REMITTANCE'
  | 'REVERSE_TAX_REMITTANCE'
  | 'REQUEST_COMMERCIAL_ADJUSTMENT'
  | 'APPROVE_COMMERCIAL_ADJUSTMENT'
  | 'REJECT_COMMERCIAL_ADJUSTMENT'
  | 'CREATE_PARTY_COMMERCIAL_RELATIONSHIP'
  | 'REQUEST_CLIENT_SUPPLIER_OFFSET'
  | 'DUAL_ROLE_AGENCY_CREATE'
  | 'SUPPLIER_ROLE_ACTIVATE'
  | 'SUPPLIER_PARTNER_LINK'
  | 'SHARED_IDENTITY_UPDATE'
  | 'APPROVE_CLIENT_SUPPLIER_OFFSET'
  | 'REVERSE_CLIENT_SUPPLIER_OFFSET'
  | 'UPSERT_WITHHOLDING_TAX_CONFIG'
  | 'RECORD_WITHHOLDING_TAX'
  | 'REVERSE_WITHHOLDING_TAX'
  | 'CREATE_TAX_PERIOD'
  | 'LOCK_TAX_PERIOD'
  | 'REOPEN_TAX_PERIOD'
  | 'UPSERT_TAX_RULE'
  | 'TOGGLE_TAX_RULE';

export type SimulatedFailureMode =
  | 'NONE'
  | 'CONNECTION_INTERRUPTED'
  | 'SERVER_TIMEOUT'
  | 'RECORD_UPDATE_FAILURE'
  | 'LEDGER_WRITE_FAILURE'
  | 'AUDIT_LOG_FAILURE';

export interface IdempotencyRecord {
  idempotencyKey: string;
  operationType: SensitiveOperationType;
  payloadFingerprint: string;
  outcomeStatus: TransactionOutcomeStatus;
  outcomeLabelAr: TransactionOutcomeLabelAr;
  messageAr: string;
  entityId: string | null;
  referenceNumber: string | null;
  createdAt: string;
  replayedCount: number;
  lastReplayedAt: string | null;
}

export interface TransactionResult<T = unknown> {
  success: boolean;
  outcomeStatus: TransactionOutcomeStatus;
  outcomeLabelAr: TransactionOutcomeLabelAr;
  messageAr: string;
  idempotencyKey: string;
  entityId?: string | null;
  referenceNumber?: string | null;
  newVersion?: number;
  rolledBack?: boolean;
  data?: T;
  errorCode?: string;
  errorMessageAr?: string;
}

// ============================================================================
// ORDER 04: HISTORICAL DATA INTEGRITY, SNAPSHOTS, REVERSALS & CONFLICT RESOLUTION
// ============================================================================

export type ProtectedEntityType =
  | 'CONTRACT'
  | 'SUPPLIER'
  | 'HOTEL'
  | 'CUSTOMER'
  | 'RESERVATION'
  | 'INVOICE'
  | 'PAYMENT'
  | 'RECEIPT'
  | 'INVENTORY_LEDGER'
  | 'ACCOUNT_TRANSACTION'
  | 'QUOTATION';

export interface HistoricalContractSnapshot {
  capturedAt: string;
  contractNumber: string;
  hotelId: string;
  hotelNameArAtContracting: string;
  hotelCityAtContracting: string;
  supplierId: string;
  supplierTradeNameAtContracting: string;
  supplierLegalNameAtContracting: string;
  currencyAtSigning: CurrencyCode;
  paymentTermsAtSigning: string;
  cancellationPolicyAtSigning: string;
  contractTermsAtSigning: string;
  allocationsAtSigning: {
    roomTypeId: string;
    roomTypeNameAr: string;
    contractedRoomsCount: number;
    baseBuyRatePerNight: number;
    weekendBuyRatePerNight: number;
    mealPlan: string;
  }[];
}

export interface HistoricalReservationSnapshot {
  capturedAt: string;
  reservationNumber: string;
  hotelId: string;
  hotelNameArAtBooking: string;
  hotelCityAtBooking: string;
  customerId: string;
  customerNameAtBooking: string;
  supplierId: string;
  supplierTradeNameAtBooking: string;
  supplierPaymentTermsAtBooking: string;
  contractId: string | null;
  contractNumberAtBooking: string | null;
  contractTermsAtBooking: string;
  cancellationPolicyAtBooking: string;
  cancellationPolicySnapshot?: ReservationCancellationPolicySnapshot;
  currencyAtBooking: CurrencyCode;
  exchangeRateToSARAtBooking: number;
  buyRatePerNightAtBooking: number;
  sellRatePerNightAtBooking: number;
  totalSellAmountAtBooking: number;
  totalSupplyCostAtBooking: number;
  roomsSnapshotAtBooking: {
    roomTypeId: string;
    roomTypeNameAr: string;
    roomsCount: number;
    nightsCount: number;
    buyRatePerNightAtBooking: number;
    sellRatePerNightAtBooking: number;
    mealPlanAtBooking: string;
  }[];
}

export type FinancialCorrectionType =
  | 'REVERSAL'
  | 'ADJUSTMENT'
  | 'CREDIT_NOTE'
  | 'CANCELLATION';

export interface FinancialCorrectionRecord {
  id: string;
  referenceNumber: string;
  correctionType: FinancialCorrectionType;
  originalPaymentId: string | null;
  originalTransactionId: string | null;
  reservationId: string | null;
  partyType: 'CUSTOMER' | 'SUPPLIER';
  partyId: string;
  partyName: string;
  amount: number;
  currency: CurrencyCode;
  reason: string;
  idempotencyKey: string;
  createdAt: string;
  performedBy: string;
}

export interface BookingInventoryConflictNight {
  nightDate: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  totalContracted: number;
  alreadyAllocated: number;
  available: number;
  availableRooms: number;
  requestedRooms: number;
  shortfallRooms: number;
  shortageRooms: number;
  competingReservationIds: string[];
  competingReservationNumbers: string[];
}

export type ConflictManualResolutionAction =
  | 'CANCEL_CONFLICTING_BOOKING'
  | 'MODIFY_ROOMS_TO_AVAILABLE'
  | 'CONVERT_TO_ON_REQUEST_SUPPLIER';

export interface BookingInventoryConflictReport {
  hasConflict: boolean;
  reservationId: string;
  reservationNumber: string;
  leadGuestName: string;
  contractId: string | null;
  contractNumber: string | null;
  hotelId: string;
  hotelNameAr: string;
  supplierId: string;
  supplierTradeName: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  checkIn: string;
  checkOut: string;
  requestedRooms: number;
  maxAvailableRoomsAcrossStay: number;
  maxConfirmableRooms: number;
  conflictingNights: BookingInventoryConflictNight[];
  conflictNights: BookingInventoryConflictNight[];
  competingReservations: {
    id: string;
    reservationNumber: string;
    leadGuestName: string;
    status: BookingStatus;
    roomsCount: number;
    checkIn: string;
    checkOut: string;
  }[];
  conflictMessageAr: string;
  messageAr: string;
}

// ============================================================================
// ORDER 05 — FINANCIAL INTEGRITY & PROFITABILITY SPECIFICATION
// ============================================================================
export interface CostAmendmentRecord {
  id: string;
  reservationId: string;
  date: string;
  previousSupplyCost: number;
  newSupplyCost: number;
  costVariance: number;
  reason: string;
  performedBy: string;
  profitImpactSAR: number;
}

export type ProfitRecognitionStatus =
  | 'REALIZED'
  | 'EXPECTED'
  | 'UNCONFIRMED_SUPPLY_COST'
  | 'PROVISIONAL';

export interface ReservationProfitabilityDetail {
  reservationId: string;
  reservationNumber: string;
  customerName: string;
  hotelNameAr: string;
  checkIn: string;
  checkOut: string;
  currency: CurrencyCode;
  totalSellAmount: number;
  /** COMMAND 37.1: Net commercial sell excluding pass-through taxes and pass-through fees */
  netCommercialSellAmount?: number;
  /** COMMAND 37.1: Broker-earned fees included in recognized commercial revenue & profit */
  brokerFeeRevenueAmount?: number;
  /** COMMAND 37.1: Pass-through taxes excluded from broker revenue/profit */
  passThroughTaxesAmount?: number;
  /** COMMAND 37.1: Pass-through fees excluded from broker revenue/profit */
  passThroughFeesAmount?: number;
  /** COMMAND 37.1: Combined pass-through taxes & fees excluded from profit */
  passThroughTaxesAndFeesAmount?: number;
  /** COMMAND 37.1: Commercial sell + broker fees (profit denominator / gross revenue before supply cost) */
  netCommercialRevenueWithBrokerFees?: number;
  totalSupplyCost: number;
  isSupplyCostFinalized: boolean;
  otherExpensesAmount: number;
  expectedGrossProfit: number;
  expectedNetProfit: number;
  realizedProfit: number;
  profitRecognitionStatus: ProfitRecognitionStatus;
  profitRecognitionLabelAr: string;
  marginPercent: number;
  costAmendments: CostAmendmentRecord[];
}

export interface FinancialReconciliationCheck {
  checkId: string;
  titleAr: string;
  status: 'PASS' | 'DISCREPANCY' | 'WARNING';
  detailsAr: string;
  varianceAmount: number;
  currency: CurrencyCode;
  evidenceData?: Record<string, unknown>;
}

export interface FinancialReconciliationSummary {
  generatedAt: string;
  isBalanced: boolean;
  totalReceivablesSAR: number;
  totalReceivablesMAD: number;
  totalPayablesSAR: number;
  totalPayablesMAD: number;
  totalLiquidFundsSAR: number;
  totalLiquidFundsMAD: number;
  totalRealizedProfitSAR: number;
  totalRealizedProfitMAD: number;
  checks: FinancialReconciliationCheck[];
  /** COMMAND 37.2 (P0-07): Dedicated tax & invoice component reconciliation check */
  taxFinanceIntegrityCheck?: FinancialReconciliationCheck;
  /** COMMAND 37.2 (P0-07): Separated Output / Input / Pass-Through tax classification totals per currency */
  taxClassificationSummaryByCurrency?: Record<CurrencyCode, TaxClassificationCurrencySummary>;
  /** COMMAND 37.3 (P0-09..P0-14): Tax liability ledger, remittances, offsets, withholding & period lock summary per currency */
  taxGovernanceSummaryByCurrency?: Record<CurrencyCode, TaxGovernanceCurrencySummary>;
  disclaimerAr: string;
}

export interface MultiInvoicePaymentAllocationRequest {
  reservationId: string;
  allocatedAmount: number;
}

// ============================================================================
// COMMAND 24 (P0-B) — SAFE RESERVATION AMENDMENT & MODIFICATION WORKFLOW TYPES
// ============================================================================

export interface ReservationAmendmentRoomInput {
  id?: string;
  roomTypeId: string;
  roomTypeNameAr?: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  guestNames: string[];
  mealPlan: string;
  sellRatePerNight: number;
  /** Optional override only for ON_REQUEST bookings; CONTRACT bookings always compute exact contract rates */
  buyRatePerNight?: number;
}

export interface ReservationAmendmentInput {
  reservationId: string;
  checkIn: string;
  checkOut: string;
  leadGuestName: string;
  rooms: ReservationAmendmentRoomInput[];
  extraServicesAmount: number;
  taxesAndFeesAmount: number;
  discountAmount: number;
  /** COMMAND 37.1: Optional structured tax/fee fields preserved/recalculated on amendment */
  sellPricesIncludeTax?: boolean;
  appliedSellTaxPercent?: number;
  additionalFeesAmount?: number;
  additionalFeesClassification?: TaxAndFeeBeneficiaryClassification;
  taxAndFeeRules?: TaxAndFeeRule[];
  supplierConfirmationNumber?: string;
  notes: string;
  reason: string;
  expectedReservationVersion?: number;
  creditOverrideApprovalId?: string;
  idempotencyKey?: string;
  referenceTodayIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export interface ReservationAmendmentInventoryDeltaItem {
  roomTypeId: string;
  roomTypeNameAr: string;
  nightDate: string;
  previousRoomsCount: number;
  newRoomsCount: number;
  /** Positive means rooms released back to inventory; negative means additional rooms allocated */
  quantityDelta: number;
}

export interface ReservationAmendmentPreview {
  valid: boolean;
  errorType?: 'VALIDATION' | 'INVENTORY_CONFLICT' | 'TERMINAL_STATUS' | 'FX_MISSING' | 'NOT_FOUND';
  errorMessageAr?: string;
  hasChanges: boolean;
  changedFieldsAr: string[];
  reservationId: string;
  reservationNumber: string;
  currency: CurrencyCode;
  supplyType: SupplySourceType;
  contractId: string | null;
  contractNumber: string | null;
  supplierId: string;
  supplierTradeName: string;
  selectedSupplierRequestId: string | null;
  // Dates & Stay
  previousCheckIn: string;
  newCheckIn: string;
  previousCheckOut: string;
  newCheckOut: string;
  previousNightsCount: number;
  newNightsCount: number;
  nightsDelta: number;
  // Rooms & Guests
  previousRoomsCount: number;
  newRoomsCount: number;
  roomsDelta: number;
  previousGuestsCount: number;
  newGuestsCount: number;
  guestsDelta: number;
  computedRooms: CustomerReservationRoom[];
  // Inventory Impact
  inventoryAffected: boolean;
  releasedRoomNights: number;
  allocatedRoomNights: number;
  netRoomNightsDelta: number;
  inventoryDeltaItems: ReservationAmendmentInventoryDeltaItem[];
  inventorySummaryAr: string;
  // Financial Impact (Strictly in Reservation's Native Currency)
  documentedExchangeRateToSAR: number;
  previousSubtotalSell: number;
  newSubtotalSell: number;
  previousDiscountAmount: number;
  newDiscountAmount: number;
  previousExtraServicesAmount: number;
  newExtraServicesAmount: number;
  previousTaxesAndFeesAmount: number;
  newTaxesAndFeesAmount: number;
  previousTotalSell: number;
  newTotalSell: number;
  /** COMMAND 37.1: Updated tax breakdown and profit-isolated totals */
  newTaxBreakdown?: ReservationTaxSummary;
  newNetCommercialSellAmount?: number;
  newPassThroughTaxesAndFeesAmount?: number;
  newBrokerFeeRevenueAmount?: number;
  newExpectedGrossProfit?: number;
  sellDelta: number;
  previousTotalSupplyCost: number;
  newTotalSupplyCost: number;
  supplyCostDelta: number;
  previousNetProfit: number;
  newNetProfit: number;
  profitDelta: number;
  paidAmountPreserved: number;
  previousRemainingBalance: number;
  newRemainingBalance: number;
  overpaidCreditAmount: number;
  previousPaymentStatus: PaymentStatus;
  newPaymentStatus: PaymentStatus;
  hasExistingCustomerInvoice: boolean;
  hasExistingSupplierCharge: boolean;
  customerLedgerActionType: 'NONE' | 'ADJUSTMENT' | 'CREDIT_NOTE';
  supplierLedgerActionType: 'NONE' | 'ADJUSTMENT' | 'CREDIT_NOTE';
  financialSummaryAr: string;
  warningsAr: string[];
  creditCheck?: CreditOperationCheckResult;
}

// ============================================================================
// COMMAND 25 (P0-C) — CASH & BANK ACCOUNTS MANAGEMENT + EXPENSE OPERATIONS TYPES
// ============================================================================

export interface FinancialAccountLedgerBalanceSummary {
  accountId: string;
  code: string;
  nameAr: string;
  accountType: 'CASH' | 'BANK';
  currency: CurrencyCode;
  isActive: boolean;
  allowOverdraft: boolean;
  openingBalance: number;
  totalInflows: number;
  totalOutflows: number;
  ledgerDerivedBalance: number;
  storedBalance: number;
  variance: number;
  isReconciled: boolean;
  movementsCount: number;
}

export interface FinancialAccountStatementLine {
  id: string;
  date: string;
  referenceNumber: string;
  movementType: CashMovementType;
  typeLabelAr: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  currency: CurrencyCode;
  linkedPaymentId: string | null;
  linkedTransferId: string | null;
  linkedExpenseId: string | null;
  linkedReversalOfMovementId: string | null;
  performedBy: string;
}

export interface FinancialAccountStatement {
  account: FinancialAccount;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number;
  openingBalanceForPeriod: number;
  totalInflows: number;
  totalOutflows: number;
  closingBalance: number;
  ledgerDerivedFullBalance: number;
  storedCurrentBalance: number;
  variance: number;
  isReconciled: boolean;
  lines: FinancialAccountStatementLine[];
}

export interface ExpenseCategoryBreakdownItem {
  category: ExpenseCategory;
  categoryLabelAr: string;
  scope: ExpenseScope;
  totalSAR: number;
  totalMAD: number;
  countSAR: number;
  countMAD: number;
}

export interface ExpenseReportSummary {
  filters: {
    startDate: string | null;
    endDate: string | null;
    scope: 'ALL' | ExpenseScope;
    category: 'ALL' | ExpenseCategory;
    accountId: 'ALL' | string;
    currency: 'ALL' | CurrencyCode;
    includeReversed: boolean;
  };
  totalsByCurrency: {
    SAR: {
      operationalTotal: number;
      reservationTotal: number;
      grandTotal: number;
      activeCount: number;
      reversedCount: number;
      reversedTotal: number;
    };
    MAD: {
      operationalTotal: number;
      reservationTotal: number;
      grandTotal: number;
      activeCount: number;
      reversedCount: number;
      reversedTotal: number;
    };
  };
  byCategory: ExpenseCategoryBreakdownItem[];
  rows: Expense[];
}

export interface LiquidFundsSummary {
  accounts: FinancialAccountLedgerBalanceSummary[];
  byCurrency: {
    SAR: {
      cashTotal: number;
      bankTotal: number;
      grandTotal: number;
      activeAccountsCount: number;
      inactiveAccountsCount: number;
      allReconciled: boolean;
    };
    MAD: {
      cashTotal: number;
      bankTotal: number;
      grandTotal: number;
      activeAccountsCount: number;
      inactiveAccountsCount: number;
      allReconciled: boolean;
    };
  };
}

// ============================================================================
// COMMAND 26 (P1-A) — COMPLETE RESERVATION CREATION & ROOMING LIST TYPES
// ============================================================================

export interface CreateReservationRoomInput {
  id?: string;
  roomTypeId: string;
  roomTypeNameAr?: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  guestNames?: string[];
  mealPlan: string;
  /** Used for ON_REQUEST bookings; CONTRACT bookings always compute exact contract rates night-by-night */
  buyRatePerNight: number;
  sellRatePerNight: number;
}

export interface CreateReservationGuestInput {
  id?: string;
  fullName: string;
  guestType: ReservationGuestType;
  isLeadGuest: boolean;
  /** Zero-based index into input.rooms (or matching room.id when roomLineId is supplied) */
  roomLineIndex: number;
  roomLineId?: string;
  dateOfBirth?: string;
  documentNumber?: string;
  nationality?: string;
  phoneNumber?: string;
}

export interface CreateReservationInput {
  customerId: string;
  hotelId: string;
  supplyType: SupplySourceType;
  contractId: string | null;
  supplierId: string;
  checkIn: string;
  checkOut: string;
  leadGuestName: string;
  leadGuestPhone?: string;
  currency: CurrencyCode;
  status: BookingStatus;
  extraServicesAmount: number;
  /** Direct taxes/fees override for backward-compatible callers; when taxBreakdown fields are used, engine computes exact total */
  taxesAndFeesAmount?: number;
  /** Whether sell rates entered already include tax (prevents double-taxation; extracts tax if appliedSellTaxPercent > 0) */
  sellPricesIncludeTax?: boolean;
  /** Optional sell tax percent applied on exclusive rates or extracted from inclusive rates (never defaults arbitrarily) */
  appliedSellTaxPercent?: number;
  /** Actual documented additional fees (e.g. municipality / tourism fee or broker service fee >= 0) */
  additionalFeesAmount?: number;
  /** COMMAND 37.1: Optional beneficiary classification for additionalFeesAmount (defaults to OTHER_PASS_THROUGH) */
  additionalFeesClassification?: TaxAndFeeBeneficiaryClassification;
  /** COMMAND 37.1: Optional ordered tax and fee rules evaluated deterministically */
  taxAndFeeRules?: TaxAndFeeRule[];
  discountAmount: number;
  tentativeExpiresAt: string | null;
  supplierConfirmationNumber: string;
  notes: string;
  rooms: CreateReservationRoomInput[];
  guests?: CreateReservationGuestInput[];
  autoCreateSupplierRequest?: boolean;
  expectedContractVersion?: number;
  creditOverrideApprovalId?: string;
  /** COMMAND 28: Optional atomic collection at booking creation time */
  initialPayment?: {
    amount: number;
    financialAccountId: string;
    method: PaymentMethod;
    date?: string;
    notes?: string;
  };
  /** COMMAND 36.2 (P2-E.2): Optional sales owner & external partner attribution */
  salesOwnerUserId?: string | null;
  salesOwnerName?: string | null;
  referringPartnerId?: string | null;
  referringPartnerType?: CommissionBeneficiaryType | null;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export interface ReservationCreationRoomInventoryImpact {
  roomTypeId: string;
  roomTypeNameAr: string;
  requestedRoomsCount: number;
  minAvailableBefore: number;
  minAvailableAfter: number;
  totalRoomNights: number;
}

export interface ReservationCreationPreview {
  valid: boolean;
  errorType?: 'VALIDATION' | 'OCCUPANCY' | 'INVENTORY_CONFLICT' | 'FX_MISSING' | 'OCC_CONFLICT';
  errorMessageAr?: string;
  supplyType: SupplySourceType;
  currency: CurrencyCode;
  documentedExchangeRateToSAR: number;
  nightsCount: number;
  totalRoomsCount: number;
  totalRoomNights: number;
  totalAdultsCount: number;
  totalChildrenCount: number;
  totalGuestsCount: number;
  resolvedLeadGuestName: string;
  computedRooms: CustomerReservationRoom[];
  normalizedGuests: ReservationGuest[];
  taxBreakdown: ReservationTaxSummary;
  subtotalSellAmount: number;
  extraServicesAmount: number;
  taxesAndFeesAmount: number;
  discountAmount: number;
  totalSellAmount: number;
  netCommercialSellAmount?: number;
  passThroughTaxesAndFeesAmount?: number;
  brokerFeeRevenueAmount?: number;
  totalSupplyCost: number;
  expectedGrossProfit: number;
  expectedNetProfit: number;
  inventoryImpact: ReservationCreationRoomInventoryImpact[];
  inventorySummaryAr: string;
  warningsAr: string[];
  creditCheck?: CreditOperationCheckResult;
}

export interface RoomingListGuestDetail {
  id: string;
  fullName: string;
  guestType: ReservationGuestType;
  isLeadGuest: boolean;
  dateOfBirth?: string;
  documentNumber?: string;
  nationality?: string;
}

export type GuestListCompletenessStatus = 'COMPLETE' | 'PARTIAL' | 'LEAD_GUEST_ONLY';

export interface RoomingListRow {
  rowKey: string;
  reservationId: string;
  reservationNumber: string;
  status: BookingStatus;
  operationalStatus: OperationalStatus;
  hotelId: string;
  hotelNameAr: string;
  customerId: string;
  customerName: string;
  checkIn: string;
  checkOut: string;
  nightsCount: number;
  supplierConfirmationNumber: string;
  roomLineId: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  totalRoomGuests: number;
  namedGuestsCount: number;
  roomingStatus: GuestListCompletenessStatus;
  mealPlan: string;
  leadGuestName: string;
  guests: RoomingListGuestDetail[];
  allGuestNamesText: string;
}

export interface RoomingListSummary {
  /** Exact distinct reservation count — NEVER inflated by multi-room lines */
  reservationsCount: number;
  roomLinesCount: number;
  totalRoomsCount: number;
  totalRoomNights: number;
  totalAdultsCount: number;
  totalChildrenCount: number;
  totalGuestsCount: number;
  totalNamedGuestsCount: number;
  completeRoomLinesCount: number;
  partialRoomLinesCount: number;
  pendingRoomLinesCount: number;
  leadGuestOnlyReservationsCount: number;
  rows: RoomingListRow[];
}

// ============================================================================
// COMMAND 29 (P1-D) — FLEXIBLE GUEST REGISTRATION & SAFE POST-CREATION UPDATES
// ============================================================================

export interface UpdateReservationGuestsRoomOccupancyPatch {
  roomLineId: string;
  adultsCount?: number;
  childrenCount?: number;
}

export interface UpdateReservationGuestsInput {
  reservationId: string;
  leadGuestName: string;
  guests: CreateReservationGuestInput[];
  roomOccupancyOverrides?: UpdateReservationGuestsRoomOccupancyPatch[];
  reason?: string;
  expectedReservationVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

// ============================================================================
// COMMAND 27 (P1-B) — CONTRACT LIFECYCLE, SEASONAL RATES & INVENTORY RULES
// ============================================================================

export interface ContractAllocationInput {
  id?: string;
  roomTypeId: string;
  roomTypeNameAr?: string;
  occupancy?: number;
  contractedRoomsCount: number;
  baseBuyRatePerNight: number;
  weekendBuyRatePerNight: number;
  mealPlan: string;
  minStayNights: number;
  releaseDaysBeforeArrival: number;
}

export interface ContractSeasonalRateInput {
  id?: string;
  roomTypeId: string;
  seasonName: string;
  startDate: string;
  endDate: string;
  weekdayRate: number;
  weekendRate: number;
  mealPlan: string;
  taxPercent?: number;
}

export interface ContractDateRuleInput {
  id?: string;
  startDate: string;
  endDate: string;
  minStayNights: number;
  closedToArrival: boolean;
  notes: string;
}

export interface ContractBlackoutDateInput {
  id?: string;
  roomTypeId: string | null;
  startDate: string;
  endDate: string;
  blockedRoomsCount: number;
  reason: string;
}

export interface ContractSaveInput {
  id?: string;
  contractNumber: string;
  hotelId: string;
  supplierId: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  status: Contract['status'];
  paymentTerms: string;
  cancellationPolicy: string;
  contractTerms: string;
  taxIncluded: boolean;
  taxPercent: number;
  enforceReleaseCutoff?: boolean;
  notes: string;
  allocations: ContractAllocationInput[];
  seasonalRates: ContractSeasonalRateInput[];
  dateRules: ContractDateRuleInput[];
  blackoutDates: ContractBlackoutDateInput[];
  expectedVersion?: number;
  reason?: string;
  structuredCancellationPolicy?: StructuredCancellationPolicy;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export interface ContractRoomQuotaSummary {
  roomTypeId: string;
  roomTypeNameAr: string;
  occupancy: number;
  mealPlan: string;
  contractedRoomsCount: number;
  minStayNights: number;
  releaseDaysBeforeArrival: number;
  totalContractedRoomNights: number;
  confirmedRoomNights: number;
  tentativeRoomNights: number;
  allocatedRoomNights: number;
  blockedRoomNights: number;
  releasedRoomNights: number;
  availableRoomNights: number;
  minAvailableNight: number;
  maxAllocatedOnSingleNight: number;
  linkedReservationsCount: number;
  onRequestReservationsCount: number;
}

export interface ContractInventorySummaryReport {
  contractId: string;
  contractNumber: string;
  totalNightsInContract: number;
  totalContractedRoomNights: number;
  totalConfirmedRoomNights: number;
  totalTentativeRoomNights: number;
  totalAllocatedRoomNights: number;
  totalBlockedRoomNights: number;
  totalReleasedRoomNights: number;
  totalAvailableRoomNights: number;
  linkedReservationsCount: number;
  linkedOnRequestReservationsCount: number;
  roomTypeSummaries: ContractRoomQuotaSummary[];
}

export interface HotelSupplierContractComparisonRow {
  contractId: string;
  contractNumber: string;
  status: Contract['status'];
  supplierId: string;
  supplierTradeName: string;
  currency: CurrencyCode;
  startDate: string;
  endDate: string;
  taxIncluded: boolean;
  taxPercent: number;
  enforceReleaseCutoff: boolean;
  paymentTerms: string;
  cancellationPolicy: string;
  totalDailyQuota: number;
  seasonalRatesCount: number;
  dateRulesCount: number;
  blackoutDatesCount: number;
  minEffectiveNightlyRate: number;
  maxEffectiveNightlyRate: number;
  allocations: Array<{
    roomTypeId: string;
    roomTypeNameAr: string;
    contractedRoomsCount: number;
    effectiveBaseRate: number;
    effectiveWeekendRate: number;
    mealPlan: string;
    minStayNights: number;
    releaseDaysBeforeArrival: number;
  }>;
}

// ============================================================================
// COMMAND 28 (P1-C) — CUSTOMER CREDIT LIMIT & OUTSTANDING EXPOSURE CONTROL
// ============================================================================

export type CustomerCreditStatus =
  | 'NO_LIMIT_DEFINED'
  | 'WITHIN_LIMIT'
  | 'NEAR_LIMIT'
  | 'AT_LIMIT'
  | 'OVER_LIMIT'
  | 'IN_CREDIT_ADVANCE';

export interface CustomerCurrencyCreditExposure {
  customerId: string;
  customerName: string;
  currency: CurrencyCode;
  hasDefinedCreditLimit: boolean;
  creditLimit: number;
  /** Net ledger debit - credit in native currency */
  netLedgerBalance: number;
  /** Positive net unpaid active exposure from CONFIRMED/TENTATIVE reservations missing BOOKING_INVOICE */
  unpostedActiveBookingsExposure: number;
  /** Total active credit obligation = max(0, netLedgerBalance + unpostedActiveBookingsExposure) */
  usedCredit: number;
  /** Negative net balance held as customer advance credit on account */
  advanceCreditOnAccount: number;
  /** max(0, creditLimit - usedCredit) */
  remainingCredit: number;
  /** max(0, usedCredit - creditLimit) */
  overLimitAmount: number;
  utilizationPercent: number;
  status: CustomerCreditStatus;
  statusLabelAr: string;
  activeUnpaidReservationsCount: number;
  ledgerInvoicesTotal: number;
  ledgerCollectionsTotal: number;
  ledgerCreditNotesAndAdjustmentsNet: number;
  hasCurrencyActivity: boolean;
}

export interface CustomerCreditSummary {
  customerId: string;
  customerName: string;
  customerType: CustomerType;
  preferredCurrency: CurrencyCode;
  byCurrency: {
    SAR: CustomerCurrencyCreditExposure;
    MAD: CustomerCurrencyCreditExposure;
  };
  overallStatus: CustomerCreditStatus;
  overallStatusLabelAr: string;
  anyCurrencyOverLimit: boolean;
  anyCurrencyNearLimit: boolean;
}

export type CreditOverrideOperationType =
  | 'CREATE_RESERVATION'
  | 'AMEND_RESERVATION'
  | 'ACTIVATE_RESERVATION'
  | 'REFUND_CUSTOMER_PAYMENT';

export type CreditOverrideApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CONSUMED'
  | 'EXPIRED';

export interface CreditOverrideApproval {
  id: string;
  referenceNumber: string;
  customerId: string;
  customerName: string;
  operationType: CreditOverrideOperationType;
  targetReservationId: string | null;
  targetReservationNumber: string | null;
  currency: CurrencyCode;
  currentUsedCredit: number;
  creditLimitAtRequest: number;
  requestedObligationAmount: number;
  projectedUsedCredit: number;
  projectedExcessAmount: number;
  reason: string;
  status: CreditOverrideApprovalStatus;
  requestedByUserId: string;
  requestedByUserName: string;
  requestedAt: string;
  reviewedByUserId: string | null;
  reviewedByUserName: string | null;
  reviewedAt: string | null;
  decisionNotes: string;
  consumedAt: string | null;
  consumedByOperationId: string | null;
  expiresAt: string | null;
  version: number;
  idempotencyKey?: string;
}

export interface CreditOperationCheckResult {
  allowed: boolean;
  requiresOverride: boolean;
  isWithinLimit: boolean;
  isReductionOrNoIncrease: boolean;
  customerId: string;
  currency: CurrencyCode;
  hasDefinedCreditLimit: boolean;
  creditLimit: number;
  currentUsedCredit: number;
  advanceCreditApplied: number;
  additionalObligationAmount: number;
  projectedUsedCredit: number;
  remainingCreditAfter: number;
  projectedExcessAmount: number;
  statusAfter: CustomerCreditStatus;
  statusAfterLabelAr: string;
  matchedApprovalId: string | null;
  matchedApprovalReference: string | null;
  messageAr: string;
}

// ============================================================================
// COMMAND 30 (P1-E) — CANCELLATION, NO-SHOW & PENALTY MANAGEMENT TYPES
// ============================================================================

export type CancellationEventType = 'CANCELLATION' | 'NO_SHOW';

export type CancellationWindowStatus =
  | 'WITHIN_FREE_WINDOW'
  | 'AFTER_DEADLINE_PENALTY'
  | 'NON_REFUNDABLE_POLICY'
  | 'NEEDS_REVIEW';

export type CancellationPenaltyRuleType =
  | 'FREE'
  | 'FIXED_AMOUNT'
  | 'PERCENTAGE'
  | 'NIGHTS'
  | 'NON_REFUNDABLE'
  | 'MANUAL_REVIEW';

export interface CancellationPolicyRuleTerm {
  penaltyType?: CancellationPenaltyRuleType;
  ruleType?: CancellationPenaltyRuleType;
  /** Currency units for FIXED_AMOUNT, 0..100 for PERCENTAGE, integer nights for NIGHTS, 0 for FREE/NON_REFUNDABLE/MANUAL_REVIEW */
  value: number;
  labelAr?: string;
  descriptionAr?: string;
}

export interface CancellationPolicyScopedOverride {
  id: string;
  roomTypeId?: string | null;
  stayStartDate?: string | null;
  stayEndDate?: string | null;
  freeCancellationDaysBeforeArrival: number | null;
  freeCancellationHoursBeforeCheckIn?: number | null;
  supplierFreeCancellationDaysBeforeArrival?: number | null;
  supplierFreeCancellationHoursBeforeCheckIn?: number | null;
  cutoffTimeLocal?: string | null;
  afterDeadlineCustomerPenalty: CancellationPolicyRuleTerm;
  afterDeadlineSupplierPenalty?: CancellationPolicyRuleTerm;
  noShowCustomerPenalty: CancellationPolicyRuleTerm;
  noShowSupplierPenalty?: CancellationPolicyRuleTerm;
  notes?: string;
}

export interface StructuredCancellationPolicy {
  id?: string;
  policyStatus?: 'DOCUMENTED' | 'UNDOCUMENTED_MANUAL_REVIEW';
  policyTitleAr?: string;
  titleAr?: string;
  /** Days before check-in date (anchored to cutoffTimeLocal) for customer free cancellation; null means no free window */
  freeCancellationDaysBeforeArrival: number | null;
  /** Optional explicit hours before check-in (overrides days*24 when provided) */
  freeCancellationHoursBeforeCheckIn?: number | null;
  /** Optional supplier-specific free cancel days (defaults to customer free window if omitted) */
  supplierFreeCancellationDaysBeforeArrival?: number | null;
  supplierFreeCancellationHoursBeforeCheckIn?: number | null;
  /** Local HH:mm cutoff (e.g. hotel defaultCheckInTime '16:00') */
  cutoffTimeLocal?: string | null;
  afterDeadlineCustomerPenalty: CancellationPolicyRuleTerm;
  afterDeadlineSupplierPenalty?: CancellationPolicyRuleTerm;
  noShowCustomerPenalty: CancellationPolicyRuleTerm;
  noShowSupplierPenalty?: CancellationPolicyRuleTerm;
  /** Whether pre-arrival cancellation releases unconsumed future contract inventory (default true). No-Show never releases elapsed nights. */
  allowPreArrivalInventoryRelease?: boolean;
  releaseInventoryOnPreArrivalCancel?: boolean;
  /** Optional scoped overrides by roomTypeId and/or stay period */
  scopedOverrides?: CancellationPolicyScopedOverride[];
  notes?: string;
  notesAr?: string;
}

export type CancellationPolicySource =
  | 'CONTRACT'
  | 'SUPPLIER_OFFER'
  | 'HOTEL'
  | 'SUPPLIER'
  | 'MANUAL_OVERRIDE'
  | 'UNDOCUMENTED';

export interface ReservationCancellationPolicySnapshot {
  capturedAt: string;
  source: CancellationPolicySource;
  sourceEntityId: string | null;
  sourceLabelAr: string;
  policyTitleAr: string;
  termsSummaryAr: string;
  freeCancellationDaysBeforeArrival: number | null;
  freeCancellationDeadlineIso: string | null;
  supplierFreeCancellationDeadlineIso: string | null;
  cutoffTimeLocal: string;
  policy: StructuredCancellationPolicy;
}

export type CancellationInventoryReleaseMode = 'FULL' | 'FUTURE_NIGHTS_ONLY' | 'NONE';

export interface ReservationCancellationOutcome {
  eventType: CancellationEventType;
  settlementStatus: 'SETTLED' | 'MANUAL_REVIEW_REQUIRED';
  eventTimestampIso: string;
  executedAtIso: string;
  reason: string;
  currency: CurrencyCode;
  isWithinFreeCancellationWindow: boolean;
  policySnapshotUsed: ReservationCancellationPolicySnapshot;
  originalSellAmount: number;
  originalSupplyCost: number;
  /** Computed or manually settled customer penalty before any waiver */
  customerPenaltyAmount: number;
  /** Cumulative waived/forgiven portion of customer penalty */
  waivedCustomerPenaltyAmount: number;
  /** Effective customer penalty = max(0, customerPenaltyAmount - waivedCustomerPenaltyAmount) */
  finalCustomerPenaltyAmount: number;
  supplierPenaltyAmount: number;
  finalSupplierPenaltyAmount: number;
  paidBeforeEvent: number;
  /** Portion of customer payments retained to cover finalCustomerPenaltyAmount */
  retainedAmount: number;
  retainedFromCustomerAmount: number;
  /** Excess customer payments eligible for refund = max(0, paidBeforeEvent - finalCustomerPenaltyAmount) */
  refundableAmount: number;
  refundableToCustomerAmount: number;
  /** Actual cash refunded via Refund records */
  refundedAmount: number;
  refundedToCustomerAmount: number;
  /** Remaining penalty owed by customer = max(0, finalCustomerPenaltyAmount - paidBeforeEvent) */
  customerStillOwesPenaltyAmount: number;
  /** Net broker financial impact = finalCustomerPenaltyAmount - supplierPenaltyAmount (isolated to native currency) */
  netBrokerImpact: number;
  netCancellationBrokerImpact: number;
  inventoryReleased: boolean;
  inventoryReleaseMode: CancellationInventoryReleaseMode;
  releasedNightDates: string[];
  releasedNights: string[];
  protectedNightDates: string[];
  customerCreditNoteRef?: string | null;
  supplierReversalRef?: string | null;
  refundRecordId?: string | null;
  penaltyOverrideApprovalId?: string | null;
  waiverApprovalIds?: string[];
  performedBy: string;
  recordedByUserName: string;
  performedByUserId?: string;
  manualSettlementApprovedBy?: string | null;
  /** COMMAND 37.2 (P0-06): Explicit financial & tax separation on cancellation/No-Show */
  cancelledAmount?: number;
  originalTaxesAndFeesAmount?: number;
  retainedPenaltyNetAmount?: number;
  retainedPenaltyTaxAmount?: number;
  adjustedTaxAmount?: number;
  reversedPassThroughTaxAmount?: number;
  taxAdjustmentId?: string | null;
  taxPolicyNoteAr?: string;
}

export interface CancellationOrNoShowPreview {
  valid: boolean;
  eventType: CancellationEventType;
  errorCode?:
    | 'NOT_FOUND'
    | 'INVALID_STATUS'
    | 'ALREADY_FINALIZED'
    | 'PREMATURE_NO_SHOW'
    | 'GUEST_ALREADY_CHECKED_IN'
    | 'VALIDATION';
  errorMessageAr?: string;
  reservationId: string;
  reservationNumber: string;
  currency: CurrencyCode;
  status: BookingStatus;
  operationalStatus: OperationalStatus;
  checkIn: string;
  checkOut: string;
  eventTimestampIso: string;
  hoursRemainingUntilCheckIn: number;
  hoursUntilCheckIn: number;
  freeCancellationDeadlineIso: string | null;
  supplierFreeCancellationDeadlineIso: string | null;
  hoursRemainingUntilFreeDeadline: number | null;
  isWithinFreeCancellationWindow: boolean;
  isSupplierWithinFreeWindow: boolean;
  windowStatus: CancellationWindowStatus;
  windowStatusLabelAr: string;
  requiresManualReview: boolean;
  requiresPenaltyOverrideApproval: boolean;
  manualReviewReasonAr: string | null;
  policySnapshot: ReservationCancellationPolicySnapshot;
  originalSellAmount: number;
  originalSupplyCost: number;
  originalSupplyCostAmount: number;
  paidBeforeEvent: number;
  paidByCustomerAmount: number;
  calculatedCustomerPenalty: number;
  policyCustomerPenaltyAmount: number;
  calculatedSupplierPenalty: number;
  policySupplierPenaltyAmount: number;
  effectiveCustomerPenalty: number;
  effectiveCustomerPenaltyAmount: number;
  effectiveSupplierPenalty: number;
  effectiveSupplierPenaltyAmount: number;
  retainedFromPaidAmount: number;
  retainedFromCustomerAmount: number;
  refundableToCustomerAmount: number;
  customerStillOwesAmount: number;
  customerStillOwesPenaltyAmount: number;
  netBrokerImpact: number;
  netCancellationBrokerImpact: number;
  inventoryReleaseMode: CancellationInventoryReleaseMode;
  releasedNightDates: string[];
  nightsToRelease: string[];
  protectedNightDates: string[];
  warningsAr: string[];
  /** COMMAND 37.2 (P0-06): Tax separation preview fields */
  cancelledAmount?: number;
  originalTaxesAndFeesAmount?: number;
  retainedPenaltyNetAmount?: number;
  retainedPenaltyTaxAmount?: number;
  adjustedTaxAmount?: number;
  taxPolicyNoteAr?: string;
}

export type PenaltyOverrideOperationType =
  | 'MANUAL_SETTLEMENT_UNDOCUMENTED'
  | 'MANUAL_UNDOCUMENTED_POLICY_SETTLEMENT'
  | 'WAIVE_OR_REDUCE_PENALTY'
  | 'WAIVE_CUSTOMER_PENALTY'
  | 'REDUCE_CUSTOMER_PENALTY'
  | 'CUSTOM_REFUND_OVERRIDE';

export type PenaltyOverrideApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CONSUMED';

export interface PenaltyOverrideApproval {
  id: string;
  referenceNumber: string;
  reservationId: string;
  reservationNumber: string;
  customerId: string;
  customerName: string;
  eventType: CancellationEventType;
  operationType: PenaltyOverrideOperationType;
  currency: CurrencyCode;
  documentedCustomerPenalty: number;
  policyCustomerPenaltyAmount?: number;
  proposedCustomerPenalty: number;
  requestedCustomerPenaltyAmount: number;
  waiverAmount: number;
  documentedSupplierPenalty: number;
  policySupplierPenaltyAmount?: number;
  proposedSupplierPenalty: number;
  requestedSupplierPenaltyAmount: number;
  reason: string;
  status: PenaltyOverrideApprovalStatus;
  requestedByUserId: string;
  requestedByUserName: string;
  requestedAt: string;
  reviewedByUserId: string | null;
  reviewedByUserName: string | null;
  reviewedAt: string | null;
  decisionNotes: string;
  consumedAt: string | null;
  consumedByOperationId: string | null;
  version: number;
  idempotencyKey?: string;
}

export interface CancellationReportCurrencySummary {
  currency: CurrencyCode;
  cancelledCount: number;
  cancelledBookingsCount: number;
  noShowCount: number;
  noShowBookingsCount: number;
  totalEventsCount: number;
  cancelledOriginalVolume: number;
  cancelledOriginalSalesVolume: number;
  cancelledBookingsOriginalVolume: number;
  noShowOriginalVolume: number;
  noShowOriginalSalesVolume: number;
  noShowBookingsOriginalVolume: number;
  customerPenaltiesTotal: number;
  waivedPenaltiesTotal: number;
  finalCustomerPenaltiesTotal: number;
  totalCustomerPenalties: number;
  supplierPenaltiesTotal: number;
  totalSupplierPenalties: number;
  refundedTotal: number;
  totalRefundedToCustomers: number;
  retainedTotal: number;
  totalRetainedFromCustomers: number;
  netCancellationImpact: number;
  netCancellationBrokerImpact: number;
  netCancellationProfitImpact: number;
}

export interface CancellationAndNoShowReportSummary {
  rows: Array<{
    reservationId: string;
    reservationNumber: string;
    eventType: CancellationEventType;
    eventDate: string;
    customerName: string;
    hotelNameAr: string;
    currency: CurrencyCode;
    originalSellAmount: number;
    customerPenaltyAmount: number;
    waivedCustomerPenaltyAmount: number;
    finalCustomerPenaltyAmount: number;
    supplierPenaltyAmount: number;
    refundedAmount: number;
    retainedAmount: number;
    netBrokerImpact: number;
    inventoryReleaseMode: CancellationInventoryReleaseMode;
    reason: string;
  }>;
  byCurrency: {
    SAR: CancellationReportCurrencySummary;
    MAD: CancellationReportCurrencySummary;
  };
}

// ============================================================================
// COMMAND 31 (P1-F) — INVOICE MANAGEMENT, PAYMENT ALLOCATION, DUE DATES & AGING
// ============================================================================

export type InvoicePartyType = 'CUSTOMER' | 'SUPPLIER';

export type InvoiceStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'OVERDUE'
  | 'VOID';

export type InvoicePaymentTermCode =
  | 'IMMEDIATE'
  | 'NET_7'
  | 'NET_15'
  | 'NET_30'
  | 'NET_45'
  | 'NET_60'
  | 'CUSTOM';

export type AgingBucketKey =
  | 'NOT_DUE'
  | 'DAYS_1_30'
  | 'DAYS_31_60'
  | 'DAYS_61_90'
  | 'OVER_90_DAYS';

export interface InvoiceLineItemInput {
  id?: string;
  reservationId?: string | null;
  reservationNumber?: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  /** Optional exact commercial subtotal before discount/tax to avoid fractional division cent drift */
  explicitSubtotalAmount?: number;
  discountAmount?: number;
  taxAndFeesAmount?: number;
  taxAmount?: number;
  /** COMMAND 37.2 (P0-04): Explicit line-level tax & revenue classification */
  netCommercialAmount?: number;
  brokerFeeRevenueAmount?: number;
  passThroughTaxesAndFeesAmount?: number;
  outputTaxAmount?: number;
  inputTaxAmount?: number;
  recoverableInputTaxAmount?: number;
  nonRecoverableInputTaxAmount?: number;
  percentageTaxRate?: number;
  taxLines?: TaxAndFeeLineItem[];
}

export interface InvoiceLineItem {
  id: string;
  reservationId: string | null;
  reservationNumber: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  explicitSubtotalAmount?: number;
  discountAmount: number;
  taxAndFeesAmount?: number;
  taxAmount?: number;
  lineSubtotal?: number;
  subtotalAmount?: number;
  lineTotal?: number;
  totalAmount?: number;
  /** COMMAND 37.2 (P0-04): Line-level commercial vs tax/fee decomposition */
  netCommercialAmount?: number;
  brokerFeeRevenueAmount?: number;
  passThroughTaxesAndFeesAmount?: number;
  outputTaxAmount?: number;
  inputTaxAmount?: number;
  recoverableInputTaxAmount?: number;
  nonRecoverableInputTaxAmount?: number;
  percentageTaxRate?: number;
  taxLines?: TaxAndFeeLineItem[];
}

export interface InvoiceTaxSummarySnapshot {
  capturedAt: string;
  currency: CurrencyCode;
  subtotalCommercialAmount: number;
  discountAmount: number;
  netTaxableCommercialRevenueAmount: number;
  brokerFeeRevenueAmount: number;
  passThroughTaxesAndFeesAmount: number;
  governmentPassThroughAmount: number;
  supplierPassThroughAmount: number;
  otherPassThroughAmount: number;
  outputTaxAmount: number;
  totalTaxesAndFeesAmount: number;
  totalInvoiceAmount: number;
  taxLines: TaxAndFeeLineItem[];
  inputTaxRecoverability?: InputTaxRecoverabilityClassification;
  inputTaxAmount?: number;
  recoverableInputTaxAmount?: number;
  nonRecoverableInputTaxAmount?: number;
  notesAr?: string;
}

export type TaxAdjustmentSourceType =
  | 'CANCELLATION'
  | 'NO_SHOW'
  | 'CREDIT_NOTE'
  | 'DEBIT_NOTE'
  | 'PENALTY_WAIVER'
  | 'AMENDMENT'
  | 'COMMERCIAL_ADJUSTMENT'
  | 'DEBT_WRITEOFF';

export interface TaxAdjustmentRecord {
  id: string;
  referenceNumber: string;
  sourceType: TaxAdjustmentSourceType;
  partyType: InvoicePartyType;
  partyId: string;
  reservationId: string | null;
  invoiceId: string | null;
  originalTaxSnapshotRef?: string | null;
  currency: CurrencyCode;
  originalGrossAmount: number;
  cancelledGrossAmount: number;
  retainedPenaltyGrossAmount: number;
  retainedPenaltyNetAmount: number;
  retainedPenaltyTaxAmount: number;
  originalTaxAmount: number;
  adjustedTaxAmount: number;
  netDeltaAmount: number;
  taxDeltaAmount: number;
  passThroughTaxDeltaAmount: number;
  brokerFeeDeltaAmount: number;
  outputTaxDeltaAmount?: number;
  inputTaxDeltaAmount?: number;
  recoverableInputTaxDeltaAmount?: number;
  nonRecoverableInputTaxDeltaAmount?: number;
  refundableAmount: number;
  policyTreatmentNoteAr: string;
  isTaxOnPenaltyConfigured: boolean;
  status: 'ACTIVE' | 'SUPERSEDED';
  idempotencyKey?: string;
  createdAt: string;
  performedBy: string;
  performedByUserId?: string;
}

export interface PaymentComponentAllocationBreakdown {
  netCommercialAmount: number;
  brokerFeeRevenueAmount: number;
  passThroughTaxAmount: number;
  outputTaxAmount: number;
  inputTaxAmount?: number;
}

export type InvoiceAuditActionType =
  | 'CREATED'
  | 'CREATED_DRAFT'
  | 'UPDATED_DRAFT'
  | 'ISSUED'
  | 'PAYMENT_ALLOCATED'
  | 'ALLOCATION_REVERSED'
  | 'DUE_DATE_CHANGED'
  | 'CREDIT_NOTE_APPLIED'
  | 'CANCELLATION_SYNCED'
  | 'REFUND_RECONCILED'
  | 'VOIDED';

export interface InvoiceAuditEntry {
  id: string;
  timestamp: string;
  action: InvoiceAuditActionType;
  performedBy?: string;
  performedByUserId?: string;
  performedByUserName?: string;
  previousStatus?: InvoiceStatus;
  newStatus?: InvoiceStatus;
  previousValue?: string;
  newValue?: string;
  reason: string;
  detailsAr?: string;
}

export type InvoiceAdjustmentType =
  | 'CANCELLATION_CREDIT_NOTE'
  | 'PARTIAL_CREDIT_NOTE'
  | 'FULL_CREDIT_NOTE'
  | 'MANUAL_ADJUSTMENT'
  | 'REFUND_ADJUSTMENT'
  | 'MANUAL_CREDIT_NOTE'
  | 'MANUAL_DEBIT_NOTE'
  | 'RESERVATION_AMENDMENT_SYNC'
  | 'PENALTY_WAIVER_CREDIT_NOTE';

export interface InvoiceAdjustmentRecord {
  id: string;
  invoiceId?: string;
  invoiceNumber?: string;
  partyType?: InvoicePartyType;
  adjustmentType?: InvoiceAdjustmentType;
  type?: string;
  noteKind?: 'CREDIT_NOTE' | 'DEBIT_NOTE' | 'ADJUSTMENT';
  referenceNumber?: string;
  date?: string;
  /** Positive for credit note reducing invoice total; negative for upward adjustment */
  creditReductionAmount?: number;
  amount?: number;
  direction?: 'REDUCE_TOTAL' | 'INCREASE_TOTAL' | 'REDUCE_PAID';
  currency?: CurrencyCode;
  linkedReservationId?: string | null;
  linkedLedgerTransactionId?: string | null;
  originalInvoiceId?: string;
  originalTaxSnapshot?: InvoiceTaxSummarySnapshot | null;
  netAdjustmentAmount?: number;
  taxAdjustmentAmount?: number;
  passThroughTaxAdjustmentAmount?: number;
  brokerFeeAdjustmentAmount?: number;
  outputTaxAdjustmentAmount?: number;
  inputTaxAdjustmentAmount?: number;
  recoverableInputTaxAdjustmentAmount?: number;
  nonRecoverableInputTaxAdjustmentAmount?: number;
  taxAdjustmentMode?: 'PROPORTIONAL' | 'EXPLICIT' | 'UNTAXED_INVOICE';
  reason: string;
  createdAt?: string;
  performedBy: string;
}

export interface CustomerInvoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerType?: string;
  issueDate: string;
  dueDate: string;
  paymentTermCode: InvoicePaymentTermCode;
  currency: CurrencyCode;
  reservationIds?: string[];
  reservationNumbers?: string[];
  linkedReservationIds: string[];
  linkedReservationNumbers: string[];
  partyType: InvoicePartyType;
  lineItems: InvoiceLineItem[];
  subtotalAmount: number;
  discountAmount: number;
  taxesAndFeesAmount?: number;
  taxAmount?: number;
  originalTotalAmount?: number;
  creditNotesAndAdjustmentsAmount: number;
  totalAmount: number;
  paidAmount: number;
  /** COMMAND 37.3 (P0-11/P0-12): Non-cash settlements applied (commercial write-offs / client-supplier offsets) keeping cash paidAmount intact */
  nonCashSettledAmount?: number;
  outstandingBalance: number;
  /** COMMAND 37.2 (P0-04 / P0-05): Structured tax decomposition and paid component tracking */
  netTaxableRevenueAmount?: number;
  brokerFeeRevenueAmount?: number;
  passThroughTaxesAndFeesAmount?: number;
  outputTaxAmount?: number;
  paidNetCommercialAmount?: number;
  paidBrokerFeeAmount?: number;
  paidPassThroughTaxAmount?: number;
  paidOutputTaxAmount?: number;
  taxSummarySnapshot?: InvoiceTaxSummarySnapshot;
  status: InvoiceStatus;
  notes: string;
  internalReference?: string;
  createdBy: string;
  createdByUserId?: string;
  issuedBy: string | null;
  issuedAt: string | null;
  voidedBy?: string | null;
  voidedAt?: string | null;
  voidReason?: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  linkedLedgerTransactionIds?: string[];
  linkedTransactionIds: string[];
  adjustments: InvoiceAdjustmentRecord[];
  auditHistory: InvoiceAuditEntry[];
  /** COMMAND 35 (P2-D): Optional non-destructive archive metadata */
  archivedAt?: string | null;
  archiveReason?: string | null;
  dataSource?: RecordDataSource;
}

export interface SupplierInvoice {
  id: string;
  invoiceNumber: string;
  supplierInvoiceReference?: string;
  supplierId: string;
  supplierName: string;
  issueDate: string;
  dueDate: string;
  paymentTermCode: InvoicePaymentTermCode;
  currency: CurrencyCode;
  reservationIds?: string[];
  reservationNumbers?: string[];
  linkedReservationIds: string[];
  linkedReservationNumbers: string[];
  partyType: InvoicePartyType;
  supplierReferenceNumber?: string;
  supplierRequestIds?: string[];
  lineItems: InvoiceLineItem[];
  subtotalAmount: number;
  discountAmount: number;
  taxesAndFeesAmount?: number;
  taxAmount?: number;
  originalTotalAmount?: number;
  creditNotesAndAdjustmentsAmount: number;
  totalAmount: number;
  paidAmount: number;
  /** COMMAND 37.3 (P0-11/P0-12): Non-cash settlements applied (supplier rebates / client-supplier offsets) keeping cash paidAmount intact */
  nonCashSettledAmount?: number;
  outstandingBalance: number;
  /** COMMAND 37.2 (P0-04 / P0-05 / P0-07): Explicit supplier input tax recoverability & paid component tracking */
  netSupplyCostExcludingTax?: number;
  inputTaxRecoverability?: InputTaxRecoverabilityClassification;
  isInputTaxRecoverable?: boolean;
  inputTaxAmount?: number;
  recoverableInputTaxAmount?: number;
  nonRecoverableInputTaxAmount?: number;
  passThroughTaxesAndFeesAmount?: number;
  paidNetSupplyAmount?: number;
  paidInputTaxAmount?: number;
  includesSupplierTaxInCost?: boolean;
  taxSummarySnapshot?: InvoiceTaxSummarySnapshot;
  status: InvoiceStatus;
  documentReference?: string;
  notes: string;
  createdBy: string;
  createdByUserId?: string;
  issuedBy: string | null;
  issuedAt: string | null;
  voidedBy?: string | null;
  voidedAt?: string | null;
  voidReason?: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  linkedLedgerTransactionIds?: string[];
  linkedTransactionIds: string[];
  supplierPaidAmount?: number;
  adjustments: InvoiceAdjustmentRecord[];
  auditHistory: InvoiceAuditEntry[];
  /** COMMAND 35 (P2-D): Optional non-destructive archive metadata */
  archivedAt?: string | null;
  archiveReason?: string | null;
  dataSource?: RecordDataSource;
}

export interface InvoicePaymentAllocationRecord {
  id: string;
  allocationReference?: string;
  partyType: InvoicePartyType;
  partyId?: string;
  partyName?: string;
  paymentId: string;
  paymentReferenceNumber?: string;
  invoiceId: string;
  invoiceNumber: string;
  reservationId?: string | null;
  allocatedAmount: number;
  currency: CurrencyCode;
  /** COMMAND 37.2 (P0-05): Exact cent-reconciled tax & commercial component split */
  componentBreakdown?: PaymentComponentAllocationBreakdown;
  reversedComponentBreakdown?: PaymentComponentAllocationBreakdown | null;
  allocatedAt?: string;
  allocationDate?: string;
  allocatedBy?: string;
  performedBy?: string;
  performedByUserId?: string;
  createdAt?: string;
  status: 'ACTIVE' | 'REVERSED';
  reversedAt?: string | null;
  reversedBy?: string | null;
  reversalReason?: string | null;
  idempotencyKey?: string;
  notes?: string;
}

export interface InvoiceAllocationItemInput {
  invoiceId: string;
  allocatedAmount: number;
  expectedInvoiceVersion?: number;
}

export interface AgingBucketSummary {
  bucket: AgingBucketKey;
  labelAr: string;
  amount?: number;
  totalOutstanding?: number;
  invoicesCount: number;
  percentOfOutstanding?: number;
  percentageOfTotal?: number;
}

export interface AgingPartyBreakdownRow {
  partyId: string;
  partyName: string;
  partyType?: InvoicePartyType;
  currency?: CurrencyCode;
  openInvoicesCount?: number;
  overdueInvoicesCount: number;
  totalInvoicedAmount?: number;
  totalPaidAmount?: number;
  notDueAmount: number;
  days1To30Amount: number;
  days31To60Amount: number;
  days61To90Amount: number;
  over90DaysAmount: number;
  totalOutstandingBalance: number;
  totalOverdueBalance: number;
  maxDaysOverdue?: number;
  invoicesCount?: number;
}

export interface AgingInvoiceRow {
  invoiceId: string;
  invoiceNumber: string;
  externalReference?: string | null;
  externalReferenceNumber?: string | null;
  partyType: InvoicePartyType;
  partyId: string;
  partyName: string;
  issueDate: string;
  dueDate: string;
  paymentTermCode?: InvoicePaymentTermCode;
  currency: CurrencyCode;
  originalTotalAmount?: number;
  creditNotesAndAdjustmentsAmount?: number;
  totalAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  overdueAmount?: number;
  daysOverdue: number;
  isOverdue?: boolean;
  agingBucket: AgingBucketKey;
  agingBucketLabelAr: string;
  status: InvoiceStatus;
  reservationIds?: string[];
  reservationNumbers?: string[];
  linkedReservationIds?: string[];
  linkedReservationNumbers?: string[];
}

export interface AgingCurrencySummary {
  currency: CurrencyCode;
  totalInvoicedAmount?: number;
  totalPaidAmount?: number;
  totalOutstandingBalance?: number;
  totalOutstandingAmount?: number;
  totalOverdueBalance?: number;
  totalOverdueAmount?: number;
  totalNotDueBalance?: number;
  totalNotDueAmount?: number;
  unallocatedCreditOnAccount?: number;
  ledgerNetBalance?: number;
  openInvoicesCount?: number;
  activeInvoicesCount?: number;
  overdueInvoicesCount: number;
  buckets: Record<AgingBucketKey, AgingBucketSummary>;
  partyBreakdowns: AgingPartyBreakdownRow[];
  invoiceRows: AgingInvoiceRow[];
}

export interface AccountsAgingReportSummary {
  partyType: InvoicePartyType;
  referenceDateIso: string;
  filters?: {
    currency: 'ALL' | CurrencyCode;
    partyId: 'ALL' | string;
    status: 'ALL' | InvoiceStatus;
    issueDateStart: string | null;
    issueDateEnd: string | null;
    dueDateStart: string | null;
    dueDateEnd: string | null;
  };
  byCurrency: {
    SAR: AgingCurrencySummary;
    MAD: AgingCurrencySummary;
  };
  rows?: AgingInvoiceRow[];
}

export interface CustomerInvoiceCreditOverview {
  customerId: string;
  customerName: string;
  currency: CurrencyCode;
  hasDefinedCreditLimit: boolean;
  creditLimit: number;
  existingOutstandingExposure?: number;
  invoiceOutstandingBalance?: number;
  availableCredit?: number;
  overdueAmount?: number;
  advanceCreditOnAccount?: number;
  activeInvoicesCount?: number;
  overdueInvoicesCount: number;
  draftInvoicesCount?: number;
  status?: CustomerCreditStatus;
  creditStatus?: CustomerCreditStatus;
  statusLabelAr?: string;
  creditStatusLabelAr?: string;
  exposure?: CustomerCurrencyCreditExposure;
  authoritativeTotalExposure?: number;
  remainingCredit?: number;
  overLimitAmount?: number;
  openInvoicesOutstanding?: number;
  overdueInvoicesAmount?: number;
  notDueInvoicesAmount?: number;
  uninvoicedReservationsExposure?: number;
  maxDaysOverdue?: number;
  hasOverdueInvoices?: boolean;
}

// ============================================================================
// COMMAND 32 (P2-A) — INDEPENDENT SALES QUOTATIONS & RESERVATION CONVERSION TYPES
// ============================================================================

export type SalesQuotationStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED';

export interface SalesQuotationLineItem {
  id: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  mealPlan: string;
  nightsCount: number;
  unitBuyRatePerNight: number;
  unitSellRatePerNight: number;
  lineSubtotal: number;
  lineTotal: number;
}

export interface SalesQuotationSnapshot {
  capturedAt: string;
  quotationNumber: string;
  versionNumber: number;
  currency: CurrencyCode;
  exchangeRateToSAR: number;
  checkIn: string;
  checkOut: string;
  nightsCount: number;
  lineItems: SalesQuotationLineItem[];
  subtotalAmount: number;
  discountAmount: number;
  taxesAndFeesAmount: number;
  totalAmount: number;
  taxBreakdown?: ReservationTaxSummary;
  netCommercialSellAmount?: number;
  passThroughTaxesAndFeesAmount?: number;
  brokerFeeRevenueAmount?: number;
  estimatedSupplyCost: number;
  estimatedGrossProfit: number;
  estimatedNetProfit: number;
  marginPercent: number;
  termsAndConditions: string;
  expiryDate: string;
}

export interface SalesQuotationAuditEntry {
  id: string;
  timestamp: string;
  action:
    | 'CREATED_DRAFT'
    | 'UPDATED_DRAFT'
    | 'ISSUED'
    | 'REVISED'
    | 'ACCEPTED'
    | 'REJECTED'
    | 'CANCELLED'
    | 'CONVERTED_TO_RESERVATION';
  performedBy: string;
  performedByUserId?: string;
  previousStatus?: SalesQuotationStatus;
  newStatus: SalesQuotationStatus;
  reason: string;
  detailsAr: string;
}

export interface SalesQuotation {
  id: string;
  quotationNumber: string;
  versionNumber: number;
  parentQuotationId: string | null;
  customerId: string;
  customerName: string;
  hotelId: string;
  hotelNameAr: string;
  supplierId: string;
  supplierName: string;
  contractId: string | null;
  contractNumber: string | null;
  supplyType: SupplySourceType;
  currency: CurrencyCode;
  issueDate: string;
  expiryDate: string;
  status: SalesQuotationStatus;
  checkIn: string;
  checkOut: string;
  nightsCount: number;
  lineItems: SalesQuotationLineItem[];
  subtotalAmount: number;
  discountAmount: number;
  taxesAndFeesAmount: number;
  totalAmount: number;
  /** COMMAND 37.1: Optional structured tax breakdown preserving inclusive/exclusive & pass-through isolation */
  taxBreakdown?: ReservationTaxSummary;
  netCommercialSellAmount?: number;
  passThroughTaxesAndFeesAmount?: number;
  brokerFeeRevenueAmount?: number;
  estimatedSupplyCost: number;
  estimatedGrossProfit: number;
  estimatedNetProfit: number;
  marginPercent: number;
  pricingSnapshot?: SalesQuotationSnapshot | null;
  termsAndConditions: string;
  notes: string;
  convertedReservationId: string | null;
  convertedReservationNumber: string | null;
  convertedAt: string | null;
  createdBy: string;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  auditHistory: SalesQuotationAuditEntry[];
  /** COMMAND 35 (P2-D): Optional non-destructive archive metadata */
  archivedAt?: string | null;
  archiveReason?: string | null;
  dataSource?: RecordDataSource;
}

export interface CreateSalesQuotationLineInput {
  roomTypeId: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  mealPlan: string;
  unitSellRatePerNight: number;
  unitBuyRatePerNight?: number;
}

export interface CreateSalesQuotationInput {
  customerId: string;
  hotelId: string;
  supplyType: SupplySourceType;
  contractId: string | null;
  supplierId: string;
  currency: CurrencyCode;
  issueDate: string;
  expiryDate: string;
  checkIn: string;
  checkOut: string;
  discountAmount: number;
  taxesAndFeesAmount: number;
  /** COMMAND 37.1: Optional structured tax & fee parameters for quotation accuracy */
  sellPricesIncludeTax?: boolean;
  appliedSellTaxPercent?: number;
  additionalFeesAmount?: number;
  additionalFeesClassification?: TaxAndFeeBeneficiaryClassification;
  taxAndFeeRules?: TaxAndFeeRule[];
  termsAndConditions: string;
  notes: string;
  lineItems: CreateSalesQuotationLineInput[];
  issueImmediately?: boolean;
  expectedVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

// ============================================================================
// COMMAND 33 (P2-B) — BULK HOTEL INVENTORY MANAGEMENT & SAFE AVAILABILITY TYPES
// ============================================================================

export type BulkInventoryAdjustmentType =
  | 'INCREASE'
  | 'DECREASE'
  | 'SET_QUOTA'
  | 'ADMIN_BLOCK'
  | 'ADMIN_UNBLOCK';

export type BulkInventoryDateRangeMode = 'NIGHTS_HALF_OPEN' | 'INCLUSIVE';

export interface BulkInventoryNightlyPreviewRow {
  nightDate: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  beforeTotalContracted: number;
  afterTotalContracted: number;
  beforeBlocked: number;
  afterBlocked: number;
  beforeManualBlocked: number;
  afterManualBlocked: number;
  confirmed: number;
  reserved: number;
  allocated: number;
  beforeAvailable: number;
  afterAvailable: number;
  capacityDelta: number;
  blockedDelta: number;
  availableDelta: number;
  hasConflict: boolean;
  conflictReasonAr?: string;
}

export interface BulkInventoryConflictItem {
  nightDate: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  reasonAr: string;
  currentTotalContracted: number;
  allocated: number;
  confirmed: number;
  reserved: number;
  currentBlocked: number;
  currentAvailable: number;
  requestedTotalContracted: number;
  requestedBlocked: number;
}

export interface BulkInventoryAdjustmentPreview {
  valid: boolean;
  canApply: boolean;
  contractId: string;
  contractNumber: string;
  contractVersion: number;
  hotelId: string;
  hotelNameAr: string;
  supplierId: string;
  supplierName: string;
  adjustmentType: BulkInventoryAdjustmentType;
  startDate: string;
  endDate: string;
  affectedDates: string[];
  affectedRoomTypeIds: string[];
  rows: BulkInventoryNightlyPreviewRow[];
  conflicts: BulkInventoryConflictItem[];
  validationErrorsAr: string[];
  summary: {
    totalCellsAffected: number;
    totalNights: number;
    totalRoomTypes: number;
    totalCapacityDelta: number;
    totalBlockedDelta: number;
    totalAvailableDelta: number;
    conflictCount: number;
    activeConsumingReservationsCount: number;
    isHighImpact: boolean;
  };
}

export interface InventoryAdjustmentRecord {
  id: string;
  adjustmentNumber: string;
  contractId: string;
  contractNumber: string;
  supplierId: string;
  supplierName: string;
  hotelId: string;
  hotelNameAr: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  roomTypeIds?: string[];
  roomTypeNamesAr?: string[];
  adjustmentType: BulkInventoryAdjustmentType;
  startDate: string;
  endDate: string;
  dateRangeMode?: BulkInventoryDateRangeMode;
  daysOfWeek?: number[];
  affectedDates: string[];
  affectedCellsCount: number;
  previousQuota: number;
  newQuota: number;
  quantityDelta: number;
  totalCapacityDelta: number;
  totalBlockedDelta: number;
  totalAvailableDelta: number;
  existingAllocatedReservationsCount: number;
  ledgerEntryIds: string[];
  nightlyDetails: Array<{
    nightDate: string;
    roomTypeId: string;
    roomTypeNameAr: string;
    beforeTotal: number;
    afterTotal: number;
    beforeBlocked: number;
    afterBlocked: number;
    beforeAvailable: number;
    afterAvailable: number;
    allocated: number;
    capacityDelta: number;
    blockedDelta: number;
  }>;
  reason: string;
  status: 'COMPLETED' | 'PENDING_APPROVAL' | 'REJECTED';
  performedBy: string;
  performedByUserId: string;
  approvedBy?: string | null;
  approvedByUserId?: string | null;
  createdAt: string;
  version: number;
  dataSource: RecordDataSource;
}

export interface BulkInventoryAdjustmentInput {
  contractId: string;
  roomTypeId: string;
  roomTypeIds?: string[];
  adjustmentType: BulkInventoryAdjustmentType;
  startDate: string;
  endDate: string;
  dateRangeMode?: BulkInventoryDateRangeMode;
  daysOfWeek?: number[];
  targetQuotaValue?: number;
  deltaCount?: number;
  reason: string;
  expectedContractVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

// ============================================================================
// COMMAND 34 (P2-C) — DOCUMENT & ATTACHMENT MANAGEMENT TYPES
// ============================================================================

export type AttachmentActionType =
  | 'VIEW'
  | 'IMPORT'
  | 'DOWNLOAD'
  | 'EDIT_METADATA'
  | 'LINK'
  | 'UNLINK'
  | 'ARCHIVE'
  | 'PHYSICAL_DELETE';

export interface AttachmentValidationResult {
  valid: boolean;
  errorCode?:
    | 'PATH_TRAVERSAL_REJECTED'
    | 'INVALID_FILENAME'
    | 'UNSUPPORTED_EXTENSION'
    | 'UNSUPPORTED_MIME'
    | 'EXECUTABLE_OR_SUSPICIOUS_CONTENT'
    | 'MIME_SIGNATURE_MISMATCH'
    | 'EMPTY_FILE'
    | 'FILE_TOO_LARGE'
    | 'MALFORMED_FILE';
  errorMessageAr?: string;
  sanitizedOriginalFileName?: string;
  normalizedExtension?: SupportedAttachmentExtension;
  canonicalMimeType?: string;
  detectedFileType?: SupportedAttachmentExtension;
}

export interface ImportAttachmentInput {
  originalFileName: string;
  displayFileName?: string;
  declaredMimeType: string;
  bytes: Uint8Array;
  linkedEntityType: AttachmentEntityType;
  linkedEntityId: string;
  referenceCode?: string;
  category?: AttachmentCategory;
  description?: string;
  tags?: string[];
  retentionProtected?: boolean;
  maxFileSizeBytes?: number;
  simulatedFailure?: 'FAIL_AFTER_BLOB_WRITE' | 'FAIL_ON_COMMIT';
}

export interface ImportAttachmentOutcome {
  success: boolean;
  duplicateDetected?: boolean;
  reusedExistingBlob?: boolean;
  linkedExistingAttachment?: boolean;
  errorCode?: string;
  messageAr: string;
  attachment?: Attachment;
}

export interface UpdateAttachmentMetadataInput {
  attachmentId: string;
  displayFileName?: string;
  description?: string;
  tags?: string[];
  category?: AttachmentCategory;
  retentionProtected?: boolean;
}

export interface LinkAttachmentInput {
  attachmentId: string;
  entityType: AttachmentEntityType;
  entityId: string;
  referenceCode?: string;
}

export interface UnlinkAttachmentInput {
  attachmentId: string;
  entityType: AttachmentEntityType;
  entityId: string;
  reason?: string;
}

export interface PhysicalDeleteAttachmentInput {
  attachmentId: string;
  reason: string;
}

export interface AttachmentDownloadOutcome {
  success: boolean;
  messageAr: string;
  errorCode?: string;
  attachment?: Attachment;
  bytes?: Uint8Array;
  mimeType?: string;
  fileName?: string;
  sha256Verified?: boolean;
}

// ============================================================================
// COMMAND 35 (P2-D) — RECORDS ARCHIVING & HISTORICAL DATA MANAGEMENT TYPES
// ============================================================================

export type ArchivableEntityType =
  | 'RESERVATION'
  | 'CONTRACT'
  | 'SALES_QUOTATION'
  | 'SUPPLIER_REQUEST'
  | 'CUSTOMER_INVOICE'
  | 'SUPPLIER_INVOICE'
  | 'EXPENSE'
  | 'CUSTOMER'
  | 'SUPPLIER'
  | 'HOTEL'
  | 'COMMISSION_RECORD'
  | 'COMMISSION_PARTNER'
  | 'COMMISSION_RULE';

export type ArchiveRecordStatus = 'ARCHIVED' | 'RESTORED';

export type ArchivePermissionAction =
  | 'VIEW'
  | 'ARCHIVE'
  | 'BULK_ARCHIVE'
  | 'RESTORE'
  | 'MANAGE_RETENTION';

export interface ArchiveRecord {
  id: string;
  entityType: ArchivableEntityType;
  entityId: string;
  originalReference: string;
  displayTitleAr: string;
  relatedPartyLabelAr?: string;
  archivedAt: string;
  archivedByUserId: string;
  archivedByUserName: string;
  archiveReason: string;
  previousStatus: string;
  archiveStatus: ArchiveRecordStatus;
  restoredAt?: string | null;
  restoredByUserId?: string | null;
  restoredByUserName?: string | null;
  restoreReason?: string | null;
  retentionPolicyRef?: string | null;
  entityVersionAtArchive?: number;
  version: number;
  idempotencyKey?: string;
}

export interface ArchiveEligibilityEvaluation {
  eligible: boolean;
  entityType: ArchivableEntityType;
  entityId: string;
  originalReference: string;
  displayTitleAr: string;
  relatedPartyLabelAr?: string;
  currentStatus: string;
  alreadyArchived: boolean;
  blockingCode?:
    | 'NOT_FOUND'
    | 'ALREADY_ARCHIVED'
    | 'ACTIVE_STATUS'
    | 'UNRESOLVED_FINANCIAL_BALANCE'
    | 'PENDING_REFUND'
    | 'ACTIVE_SUPPLIER_OBLIGATION'
    | 'UNRESOLVED_OPERATIONAL_ACTION'
    | 'ACTIVE_RESERVATIONS_LINKED'
    | 'UNRESOLVED_INVENTORY_COMMITMENTS'
    | 'AWAITING_ACCEPTANCE_OR_CONVERSION'
    | 'OUTSTANDING_INVOICE_BALANCE'
    | 'UNRESOLVED_ALLOCATION'
    | 'ENTITY_STILL_ACTIVE'
    | 'ACTIVE_CONTRACTS_LINKED'
    | 'COMMISSION_UNPAID_BALANCE'
    | 'COMMISSION_OPEN_CLAWBACK'
    | 'COMMISSION_INCOMPLETE_SETTLEMENT'
    | 'COMMISSION_OPEN_PARTNER_OBLIGATIONS'
    | 'COMMISSION_RULE_ACTIVE_OR_LINKED';
  reasonAr: string;
  requiredActionAr?: string;
  entityVersion?: number;
}

export interface BulkArchiveTarget {
  entityType: ArchivableEntityType;
  entityId: string;
}

export interface BulkArchivePreview {
  totalRequested: number;
  eligibleCount: number;
  ineligibleCount: number;
  eligibleItems: ArchiveEligibilityEvaluation[];
  ineligibleItems: ArchiveEligibilityEvaluation[];
}

export interface ArchiveSingleRecordInput {
  entityType: ArchivableEntityType;
  entityId: string;
  reason: string;
  retentionPolicyRef?: string;
  expectedEntityVersion?: number;
  idempotencyKey?: string;
  referenceTodayIso?: string;
  simulatedFailure?: 'FAIL_BEFORE_COMMIT' | 'FAIL_ON_COMMIT';
}

export interface ArchiveSingleRecordOutcome {
  success: boolean;
  alreadyProcessed?: boolean;
  errorCode?: string;
  messageAr: string;
  requiredActionAr?: string;
  archiveRecord?: ArchiveRecord;
}

export interface BulkArchiveInput {
  targets: BulkArchiveTarget[];
  reason: string;
  retentionPolicyRef?: string;
  idempotencyKey?: string;
  referenceTodayIso?: string;
}

export interface BulkArchiveItemResult {
  entityType: ArchivableEntityType;
  entityId: string;
  originalReference: string;
  displayTitleAr: string;
  status: 'ARCHIVED' | 'SKIPPED';
  blockingCode?: string;
  reasonAr: string;
  requiredActionAr?: string;
  archiveRecordId?: string;
}

export interface BulkArchiveOutcome {
  success: boolean;
  batchStatus: 'COMPLETED' | 'PARTIAL' | 'NONE_ARCHIVED' | 'REJECTED';
  alreadyProcessed?: boolean;
  totalRequested: number;
  archivedCount: number;
  skippedCount: number;
  messageAr: string;
  results: BulkArchiveItemResult[];
  archivedRecords: ArchiveRecord[];
}

export interface RestoreArchivedRecordInput {
  archiveRecordId: string;
  reason: string;
  expectedArchiveVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: 'FAIL_BEFORE_COMMIT' | 'FAIL_ON_COMMIT';
}

export interface RestoreArchivedRecordOutcome {
  success: boolean;
  alreadyProcessed?: boolean;
  errorCode?: string;
  messageAr: string;
  archiveRecord?: ArchiveRecord;
}

export interface BulkRestoreArchivedRecordsInput {
  archiveRecordIds: string[];
  reason: string;
  idempotencyKey?: string;
  simulatedFailure?: 'FAIL_BEFORE_COMMIT' | 'FAIL_ON_COMMIT';
}

export interface BulkRestoreItemResult {
  archiveRecordId: string;
  entityType?: ArchivableEntityType;
  entityId?: string;
  originalReference?: string;
  status: 'RESTORED' | 'SKIPPED';
  errorCode?: string;
  reasonAr: string;
}

export interface BulkRestoreOutcome {
  success: boolean;
  batchStatus: 'COMPLETED' | 'PARTIAL' | 'NONE_RESTORED' | 'REJECTED';
  alreadyProcessed?: boolean;
  totalRequested: number;
  restoredCount: number;
  skippedCount: number;
  messageAr: string;
  results: BulkRestoreItemResult[];
  restoredRecords: ArchiveRecord[];
}

export interface ArchiveFilterCriteria {
  entityType?: ArchivableEntityType | 'ALL';
  archiveStatus?: ArchiveRecordStatus | 'ALL';
  dateFrom?: string;
  dateTo?: string;
  userId?: string;
  searchQuery?: string;
}

export interface ArchivableCandidateItem {
  entityType: ArchivableEntityType;
  entityId: string;
  originalReference: string;
  displayTitleAr: string;
  relatedPartyLabelAr: string;
  currentStatus: string;
  recordDate: string;
  isArchived: boolean;
  eligibility: ArchiveEligibilityEvaluation;
}

// ============================================================================
// COMMAND 36.1 (P2-E.1) — COMMISSION MANAGEMENT DOMAIN MODEL (PURE TYPES)
// ============================================================================

export type CommissionBeneficiaryType =
  | 'EMPLOYEE'
  | 'TRAVEL_AGENCY'
  | 'EXTERNAL_PARTNER'
  | 'SUPPLIER_PARTY';

export type CommissionDirection =
  | 'PAYABLE_TO_BENEFICIARY'
  | 'RECEIVABLE_FROM_SUPPLIER';

export type CommissionSettlementMode = 'INDEPENDENT_PAYOUT';

/**
 * Unified 7-model commission calculation classification (COMMAND 36.1).
 */
export type CommissionCalculationBasis =
  | 'PERCENT_OF_SELL'
  | 'FIXED_PER_BOOKING'
  | 'FIXED_PER_ROOM'
  | 'FIXED_PER_ROOM_NIGHT'
  | 'PERCENT_OF_GROSS_MARGIN'
  | 'CONTRACT_AGREEMENT_RATE'
  | 'CUSTOM_MANUAL';

/**
 * Explicit sub-mode used when calculationBasis === 'CONTRACT_AGREEMENT_RATE'
 * so contract-specific agreements can be fixed or percentage-based deterministically.
 */
export type ContractCommissionFormulaType =
  | 'PERCENT_OF_SELL'
  | 'FIXED_PER_BOOKING'
  | 'FIXED_PER_ROOM'
  | 'FIXED_PER_ROOM_NIGHT'
  | 'PERCENT_OF_GROSS_MARGIN';

export type CommissionSellBaseMode =
  | 'NET_SELL_EXCLUDING_TAX'
  | 'GROSS_TOTAL_SELL';

export type CommissionEligibilityTrigger =
  | 'ON_CHECK_OUT_COMPLETED_AND_PAID'
  | 'ON_BOOKING_CONFIRMED'
  | 'ON_FULL_CUSTOMER_PAYMENT'
  | 'ON_CHECK_IN'
  | 'ON_CHECK_OUT_COMPLETED'
  | 'ON_INVOICE_PAID';

export type CommissionRecordStatus =
  | 'PROJECTED'
  | 'ELIGIBLE'
  | 'APPROVED'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'CANCELLED'
  | 'REVERSED'
  | 'CLAWBACK_DUE';

/**
 * Explicit accounting distinction for future cash-movement integration (P2-E.2):
 * - COMMISSION_PAYOUT: Outbound cash/bank payout of an approved commission.
 * - COMMISSION_REVERSAL_IN: Reversal of an erroneous prior payout (restores payable).
 * - COMMISSION_CLAWBACK_IN: Cash/bank recovery from a beneficiary after cancellation/reduction
 *   of an already-paid commission (NEVER treated as a historical reversal of original payout).
 */
export type CommissionFinancialFlowKind =
  | 'COMMISSION_PAYOUT'
  | 'COMMISSION_REVERSAL_IN'
  | 'COMMISSION_CLAWBACK_IN'
  | 'COMMISSION_CLAWBACK_OFFSET_NON_CASH';

export type CommissionPermissionCode =
  | 'COMMISSION_VIEW'
  | 'COMMISSION_PARTNERS_MANAGE'
  | 'COMMISSION_RULES_MANAGE'
  | 'COMMISSION_RECORD_CREATE'
  | 'COMMISSION_APPROVE'
  | 'COMMISSION_REJECT'
  | 'COMMISSION_PAYOUT'
  | 'COMMISSION_REVERSE'
  | 'COMMISSION_CLAWBACK_MANAGE'
  | 'COMMISSION_CLAWBACK_OFFSET';

export interface CommissionPartner {
  id: string;
  code: string;
  fullName: string;
  tradeName?: string;
  partnerKind: 'EXTERNAL_BROKER' | 'MARKETER' | 'STRATEGIC_PARTNER';
  phone: string;
  email?: string;
  city?: string;
  country?: string;
  preferredCurrency: CurrencyCode;
  bankOrPayoutDetails?: string;
  linkedUserId?: string | null;
  isActive: boolean;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  archivedAt?: string | null;
  archiveReason?: string | null;
  version: number;
}

export interface CommissionRule {
  id: string;
  code: string;
  nameAr: string;
  isActive: boolean;
  /** Higher value wins when specificity level is equal; conflicting rules are NEVER summed. */
  priority: number;
  direction: CommissionDirection;
  beneficiaryType: CommissionBeneficiaryType;
  specificBeneficiaryId?: string | null;
  scopeContractId?: string | null;
  scopeHotelId?: string | null;
  scopeCustomerType?: CustomerType | null;
  currency: CurrencyCode;
  calculationBasis: CommissionCalculationBasis;
  /** Required when calculationBasis === 'CONTRACT_AGREEMENT_RATE' (defaults to PERCENT_OF_SELL if omitted). */
  contractFormulaType?: ContractCommissionFormulaType;
  /** Defaults to NET_SELL_EXCLUDING_TAX per approved business rule #2. */
  sellBaseMode?: CommissionSellBaseMode;
  /** COMMAND 37.1: When true, NET_SELL_EXCLUDING_TAX also excludes BROKER_REVENUE fees (default false retains them). */
  excludeBrokerFeeFromSellBase?: boolean;
  ratePercent?: number | null;
  fixedAmount?: number | null;
  minCapAmount?: number | null;
  maxCapAmount?: number | null;
  /** Defaults to ON_CHECK_OUT_COMPLETED_AND_PAID per approved business rule #1. */
  eligibilityTrigger: CommissionEligibilityTrigger;
  /** Defaults to false per approved business rule #3. */
  allowOnCancellationPenalty: boolean;
  /** Travel agency settlement defaults strictly to INDEPENDENT_PAYOUT per approved business rule #4. */
  settlementMode?: CommissionSettlementMode;
  effectiveFrom: string;
  effectiveTo?: string | null;
  notes?: string;
  createdByUserId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
  archiveReason?: string | null;
  version: number;
}

export interface CommissionCalculationSnapshot {
  capturedAt: string;
  ruleId: string | null;
  ruleCode: string | null;
  ruleVersion: number | null;
  calculationBasis: CommissionCalculationBasis;
  effectiveFormulaType: ContractCommissionFormulaType | 'CUSTOM_MANUAL';
  sellBaseMode: CommissionSellBaseMode;
  appliedRatePercent: number | null;
  appliedFixedAmount: number | null;
  minCapApplied: boolean;
  maxCapApplied: boolean;
  reservationTotalSell: number;
  reservationNetSellExTax: number;
  reservationTaxesAndFees: number;
  /** COMMAND 37.1: Explicit tax/fee decomposition captured at calculation time */
  reservationPassThroughTaxesAndFees?: number;
  reservationBrokerFeeRevenue?: number;
  reservationInclusiveTaxExtracted?: number;
  reservationDiscount: number;
  reservationSupplyCost: number;
  reservationGrossMargin: number;
  isSupplyCostFinalized: boolean;
  roomsCount: number;
  nightsCount: number;
  roomNightsCount: number;
  computedBaseAmount: number;
  computedCommissionAmount: number;
  currency: CurrencyCode;
  basisDescriptionAr: string;
}

export type CommissionAdjustmentReasonType =
  | 'RESERVATION_AMENDMENT'
  | 'SUPPLY_COST_AMENDMENT'
  | 'CANCELLATION_ADJUSTMENT'
  | 'NO_SHOW_ADJUSTMENT'
  | 'REFUND_CLAWBACK'
  | 'CLAWBACK_OFFSET_APPLIED'
  | 'MANUAL_CORRECTION'
  | 'PAYOUT_REVERSAL';

export interface CommissionAdjustmentEntry {
  id: string;
  timestamp: string;
  reasonType: CommissionAdjustmentReasonType;
  previousAmount: number;
  newAmount: number;
  deltaAmount: number;
  linkedEventId?: string | null;
  reason: string;
  performedByUserId: string;
  performedBy: string;
}

export interface CommissionClawbackOffsetAllocation {
  id: string;
  sourceClawbackRecordId: string;
  sourceClawbackCommissionNumber: string;
  targetCommissionRecordId: string;
  targetCommissionNumber: string;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  currency: CurrencyCode;
  offsetAmount: number;
  sourceClawbackBefore: number;
  sourceClawbackAfter: number;
  targetPayableBefore: number;
  targetPayableAfter: number;
  flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH';
  createsCashMovement: false;
  reason: string;
  calculatedAt: string;
}

export interface CommissionRecord {
  id: string;
  commissionNumber: string;
  reservationId: string;
  reservationNumber: string;
  contractId: string | null;
  direction: CommissionDirection;
  settlementMode: CommissionSettlementMode;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  beneficiaryName: string;
  /** Optional linked internal User.id when beneficiary is an EMPLOYEE or linked EXTERNAL_PARTNER */
  beneficiaryUserId?: string | null;
  /** Unique anti-duplication key per (reservationId + beneficiaryType + beneficiaryId) */
  dedupeKey: string;
  currency: CurrencyCode;
  originalCalculatedAmount: number;
  /** Net entitled / approved commission expense (never conflated with paid cash flow) */
  currentApprovedAmount: number;
  paidAmount: number;
  /** Non-cash clawback offset already applied against this record's payable balance */
  clawbackOffsetAppliedAmount?: number;
  remainingPayableAmount: number;
  /** Amount recoverable from beneficiary when currentApprovedAmount drops below paidAmount */
  clawbackDueAmount: number;
  /** Portion of clawback settled specifically via cash recovery (COMMISSION_CLAWBACK_IN) */
  clawbackCollectedAmount?: number;
  /** Portion of clawback settled specifically via non-cash offset against a later commission */
  clawbackOffsetSettledAmount?: number;
  /** Total settled portion of clawback (clawbackCollectedAmount + clawbackOffsetSettledAmount) */
  clawbackSettledAmount?: number;
  status: CommissionRecordStatus;
  eligibilityTrigger: CommissionEligibilityTrigger;
  allowOnCancellationPenalty: boolean;
  eligibleAt?: string | null;
  approvedByUserId?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvalNotes?: string | null;
  approvedViaSingleOwnerException?: boolean;
  singleOwnerExceptionReason?: string | null;
  requiresReapproval?: boolean;
  rejectedByUserId?: string | null;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  cancelledByUserId?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  calculationSnapshot: CommissionCalculationSnapshot;
  adjustments: CommissionAdjustmentEntry[];
  createdByUserId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  idempotencyKey?: string;
  version: number;
  archivedAt?: string | null;
  archiveReason?: string | null;
}

export type CommissionPayoutStatus = 'PAID' | 'REVERSED';

export interface CommissionPayoutAllocation {
  commissionRecordId: string;
  commissionNumber: string;
  reservationId: string;
  reservationNumber: string;
  allocatedAmount: number;
  paidBefore: number;
  paidAfter: number;
  remainingBefore: number;
  remainingAfter: number;
}

export interface CommissionPayout {
  id: string;
  payoutNumber: string;
  date: string;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  beneficiaryName: string;
  currency: CurrencyCode;
  totalAmount: number;
  financialAccountId: string;
  financialAccountName: string;
  method: PaymentMethod;
  cashMovementId: string;
  allocations: CommissionPayoutAllocation[];
  status: CommissionPayoutStatus;
  notes?: string;
  performedByUserId: string;
  performedBy: string;
  createdAt: string;
  updatedAt: string;
  reversedAt?: string | null;
  reversedByUserId?: string | null;
  reversedBy?: string | null;
  reversalReason?: string | null;
  reversalCashMovementId?: string | null;
  idempotencyKey?: string;
  version: number;
}

export interface CommissionClawbackCollectionRecord {
  id: string;
  collectionNumber: string;
  date: string;
  commissionRecordId: string;
  commissionNumber: string;
  reservationId: string;
  reservationNumber: string;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  beneficiaryName: string;
  currency: CurrencyCode;
  amount: number;
  financialAccountId: string;
  financialAccountName: string;
  method: PaymentMethod;
  cashMovementId: string;
  clawbackDueBefore: number;
  clawbackDueAfter: number;
  reason: string;
  performedByUserId: string;
  performedBy: string;
  createdAt: string;
  idempotencyKey?: string;
}

export interface CommissionRuleSelectionResult {
  matched: boolean;
  selectedRule: CommissionRule | null;
  candidateRulesCount: number;
  suppressedConflictingRuleIds: string[];
  specificityScore: number;
  selectionReasonAr: string;
}

export interface CommissionCalculationResult {
  valid: boolean;
  errorCode?:
    | 'CURRENCY_MISMATCH'
    | 'INVALID_RATE'
    | 'INVALID_FIXED_AMOUNT'
    | 'CONTRACT_MISMATCH'
    | 'MISSING_MANUAL_REASON'
    | 'NEGATIVE_AMOUNT'
    | 'UNCONFIRMED_SUPPLY_COST_MARGIN';
  errorMessageAr?: string;
  amount: number;
  amountCents: number;
  isSupplyCostFinalized: boolean;
  deferredUntilSupplyCostFinalized: boolean;
  snapshot: CommissionCalculationSnapshot | null;
}

export interface CommissionEligibilityEvaluation {
  eligible: boolean;
  trigger: CommissionEligibilityTrigger;
  blockingCode?:
    | 'ALREADY_TERMINAL'
    | 'RESERVATION_NOT_CONFIRMED'
    | 'RESERVATION_CANCELLED_OR_NO_SHOW'
    | 'CHECKOUT_NOT_COMPLETED'
    | 'CUSTOMER_NOT_FULLY_PAID'
    | 'GUEST_NOT_CHECKED_IN'
    | 'INVOICE_NOT_PAID'
    | 'SUPPLY_COST_UNCONFIRMED'
    | 'ZERO_ENTITLED_AMOUNT';
  reasonAr: string;
  requiredActionAr?: string;
  evaluatedAt: string;
}

export interface CommissionTransitionValidationResult {
  allowed: boolean;
  fromStatus: CommissionRecordStatus;
  toStatus: CommissionRecordStatus;
  reasonAr: string;
}

export interface CommissionApprovalGovernanceResult {
  allowed: boolean;
  governanceMode: 'STANDARD_DUAL_CONTROL' | 'SINGLE_OWNER_EXCEPTION' | 'DENIED';
  denialCode?:
    | 'APPROVER_INACTIVE_OR_MISSING'
    | 'MISSING_APPROVE_PERMISSION'
    | 'SELF_BENEFICIARY_FORBIDDEN'
    | 'SELF_APPROVAL_FORBIDDEN'
    | 'OTHER_APPROVER_AVAILABLE'
    | 'SINGLE_OWNER_REASON_REQUIRED';
  requiresAuditWarning: boolean;
  messageAr: string;
  auditWarningAr?: string;
}

export interface CommissionRecalculationPreview {
  valid: boolean;
  errorMessageAr?: string;
  previousApprovedAmount: number;
  recalculatedAmount: number;
  deltaAmount: number;
  previousStatus: CommissionRecordStatus;
  recommendedStatus: CommissionRecordStatus;
  requiresReapproval: boolean;
  newRemainingPayableAmount: number;
  newClawbackDueAmount: number;
  adjustmentReasonType: CommissionAdjustmentReasonType;
  updatedSnapshot: CommissionCalculationSnapshot | null;
  summaryAr: string;
}

export interface CommissionClawbackOffsetCalculationResult {
  valid: boolean;
  errorCode?:
    | 'CURRENCY_MISMATCH'
    | 'BENEFICIARY_MISMATCH'
    | 'NO_CLAWBACK_DUE'
    | 'NO_PAYABLE_AVAILABLE'
    | 'INVALID_TARGET_STATUS';
  errorMessageAr?: string;
  totalOffsetAmount: number;
  targetNetPayableAfterOffset: number;
  allocations: CommissionClawbackOffsetAllocation[];
  createsCashMovement: false;
  flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH';
  summaryAr: string;
}

export interface ReservationProfitabilityAfterCommissionsRow {
  reservationId: string;
  reservationNumber: string;
  currency: CurrencyCode;
  reservationStatus: BookingStatus;
  totalSellAmount: number;
  totalSupplyCost: number;
  otherExpensesAmount: number;
  expectedGrossProfit: number;
  /** Net profit before commissions = totalSell - totalSupplyCost - otherExpensesAmount */
  netProfitBeforeCommissions: number;
  /** Accrual expense: approved/entitled payable commissions ONLY (deducted once) */
  approvedCommissionExpense: number;
  /** Net profit after commissions = netProfitBeforeCommissions - approvedCommissionExpense */
  netProfitAfterCommissions: number;
  /** Operational expected/pending commissions (NOT deducted from netProfitAfterCommissions) */
  projectedCommissions: number;
  /** Cash-flow paid commissions (displayed independently, NEVER deducted again) */
  paidCommissions: number;
  /** Remaining unpaid payable commissions */
  unpaidPayableCommissions: number;
  /** Outstanding clawback recoverable from beneficiaries */
  clawbackDueAmount: number;
  /** Cancelled or reversed historical commission amounts */
  cancelledOrReversedAmount: number;
  /** True when approvedCommissionExpense exceeds expectedGrossProfit */
  exceedsGrossMarginWarning: boolean;
}

export interface CurrencyProfitabilityAfterCommissionsSummary {
  currency: CurrencyCode;
  activeReservationsCount: number;
  totalSellAmount: number;
  totalSupplyCost: number;
  totalOtherExpenses: number;
  totalGrossProfit: number;
  netProfitBeforeCommissions: number;
  approvedCommissionExpense: number;
  netProfitAfterCommissions: number;
  netMarginAfterCommissionsPercent: number;
  projectedCommissions: number;
  paidCommissions: number;
  unpaidPayableCommissions: number;
  clawbackDueTotal: number;
  cancelledOrReversedTotal: number;
}

export interface ProfitabilityAfterCommissionsReport {
  rows: ReservationProfitabilityAfterCommissionsRow[];
  byCurrency: Record<CurrencyCode, CurrencyProfitabilityAfterCommissionsSummary>;
}

// ============================================================================
// COMMAND 37.3 (P0-09..P0-14) — TAX LIABILITY LEDGER, SETTLEMENT & GOVERNANCE
// ============================================================================

export type TaxLiabilityEntryCategory =
  | 'OUTPUT_TAX'
  | 'RECOVERABLE_INPUT_TAX'
  | 'NON_RECOVERABLE_INPUT_TAX'
  | 'PASS_THROUGH_GOVERNMENT'
  | 'PASS_THROUGH_SUPPLIER'
  | 'PASS_THROUGH_OTHER'
  | 'WITHHOLDING_TAX_PAYABLE'
  | 'WITHHOLDING_TAX_RECEIVABLE';

export type TaxLiabilitySourceType =
  | 'RESERVATION'
  | 'CUSTOMER_INVOICE'
  | 'SUPPLIER_INVOICE'
  | 'CREDIT_NOTE'
  | 'DEBIT_NOTE'
  | 'TAX_ADJUSTMENT'
  | 'COMMERCIAL_ADJUSTMENT'
  | 'DEBT_WRITEOFF'
  | 'WITHHOLDING_TAX';

export type TaxLiabilityRecognitionPolicy =
  | 'ON_INVOICE_ISSUED'
  | 'ON_COLLECTION_OR_PAYMENT'
  | 'ON_CHECKOUT_COMPLETED'
  | 'EXPLICIT_POLICY_OVERRIDE';

export type TaxLiabilityEntryKind = 'ORIGINAL' | 'REVERSAL' | 'ADJUSTMENT';

export type TaxLiabilityEntryStatus =
  | 'OPEN'
  | 'PARTIALLY_SETTLED'
  | 'SETTLED'
  | 'REVERSED'
  | 'INFORMATIONAL';

export interface TaxLiabilityEntry {
  id: string;
  entryNumber: string;
  entryKind: TaxLiabilityEntryKind;
  parentLiabilityId?: string | null;
  category: TaxLiabilityEntryCategory;
  /** True only for PASS_THROUGH_* categories — strictly isolated from broker revenue/output tax */
  isPassThrough: boolean;
  /** True for OUTPUT_TAX / WITHHOLDING_TAX_PAYABLE / PASS_THROUGH_* that can be remitted via TaxRemittance */
  isRemittableObligation: boolean;
  /** True only for RECOVERABLE_INPUT_TAX eligible to offset broker OUTPUT_TAX */
  isRecoverableInputCredit: boolean;
  sourceType: TaxLiabilitySourceType;
  sourceId: string;
  sourceReferenceNumber: string;
  /** Deterministic deduplication key preventing double-recording same source/category/kind */
  dedupeKey: string;
  partyType?: 'CUSTOMER' | 'SUPPLIER' | 'AUTHORITY' | 'BENEFICIARY' | null;
  partyId?: string | null;
  partyName?: string | null;
  reservationId?: string | null;
  invoiceId?: string | null;
  currency: CurrencyCode;
  originalAmount: number;
  /** Signed impact in category (positive adds liability/credit; negative reduces e.g. REVERSAL/CREDIT_NOTE) */
  signedImpactAmount: number;
  settledAmount: number;
  reversedAmount: number;
  remainingAmount: number;
  recognitionPolicy: TaxLiabilityRecognitionPolicy;
  recognitionDate: string;
  dueDate?: string | null;
  status: TaxLiabilityEntryStatus;
  /** Frozen immutable TaxSnapshot reference captured from source at posting */
  taxSnapshot: Record<string, unknown>;
  policyNoteAr?: string;
  reason?: string;
  taxPeriodId?: string | null;
  periodOverrideReason?: string | null;
  periodOverrideAuthorizedByUserId?: string | null;
  idempotencyKey?: string;
  createdByUserId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface TaxRemittanceAllocation {
  liabilityId: string;
  liabilityNumber: string;
  category: TaxLiabilityEntryCategory;
  allocatedAmount: number;
  remainingBefore: number;
  remainingAfter: number;
}

export type TaxRemittanceStatus = 'POSTED' | 'REVERSED';

export interface TaxRemittanceRecord {
  id: string;
  remittanceNumber: string;
  currency: CurrencyCode;
  remittanceDate: string;
  totalAmount: number;
  allocatedTotalAmount: number;
  excessAmount: number;
  excessHandlingMode: 'REJECT' | 'EXPLICIT_UNALLOCATED_ADVANCE';
  excessReason?: string | null;
  financialAccountId: string;
  financialAccountName: string;
  method: PaymentMethod;
  cashMovementId: string;
  reversalCashMovementId?: string | null;
  authorityOrRecipientName: string;
  referenceNote: string;
  allocations: TaxRemittanceAllocation[];
  status: TaxRemittanceStatus;
  notes: string;
  reversedAt?: string | null;
  reversedByUserId?: string | null;
  reversedBy?: string | null;
  reversalReason?: string | null;
  taxPeriodId?: string | null;
  periodOverrideReason?: string | null;
  idempotencyKey?: string;
  performedByUserId: string;
  performedBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export type CommercialAdjustmentCategory =
  | 'BANK_FEE_VARIANCE'
  | 'SMALL_BALANCE_WRITE_OFF'
  | 'BAD_DEBT_WRITE_OFF'
  | 'SUPPLIER_VOLUME_REBATE'
  | 'COMMERCIAL_GOODWILL_CREDIT'
  | 'DISPUTE_SETTLEMENT';

export type CommercialAdjustmentApprovalStatus =
  | 'PENDING_APPROVAL'
  | 'POSTED'
  | 'REJECTED'
  | 'REVERSED';

export interface CommercialAdjustmentRecord {
  id: string;
  referenceNumber: string;
  adjustmentCategory: CommercialAdjustmentCategory;
  partyType: InvoicePartyType;
  partyId: string;
  partyName: string;
  invoiceId?: string | null;
  invoiceNumber?: string | null;
  reservationId?: string | null;
  currency: CurrencyCode;
  effectiveDate: string;
  amount: number;
  direction: 'REDUCE_PARTY_BALANCE' | 'INCREASE_PARTY_BALANCE';
  /** Debt write-off / commercial adjustment NEVER creates tax relief unless explicitly documented */
  hasExplicitTaxBasis: boolean;
  taxBasisNoteAr: string;
  netCommercialDelta: number;
  taxDelta: number;
  outputTaxDelta: number;
  recoverableInputTaxDelta: number;
  nonRecoverableInputTaxDelta: number;
  passThroughTaxDelta: number;
  linkedTaxAdjustmentId?: string | null;
  linkedTaxLiabilityEntryId?: string | null;
  linkedLedgerTransactionId?: string | null;
  originalTaxSnapshot?: Record<string, unknown> | null;
  approvalStatus: CommercialAdjustmentApprovalStatus;
  requiresDualControl: boolean;
  reason: string;
  rejectionReason?: string | null;
  requestedByUserId: string;
  requestedBy: string;
  requestedAt: string;
  approvedByUserId?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvedViaSingleOwnerException?: boolean;
  singleOwnerExceptionReason?: string | null;
  taxPeriodId?: string | null;
  periodOverrideReason?: string | null;
  idempotencyKey?: string;
  version: number;
}

export interface PartyCommercialRelationship {
  id: string;
  customerId: string;
  customerName: string;
  supplierId: string;
  supplierName: string;
  relationshipStatus: 'APPROVED' | 'SUSPENDED';
  agreementReference: string;
  notes: string;
  approvedByUserId: string;
  approvedBy: string;
  approvedAt: string;
  updatedAt: string;
  version: number;
}

export interface ClientSupplierOffsetAllocationItem {
  invoiceId: string;
  invoiceNumber: string;
  allocatedAmount: number;
  outstandingBefore: number;
  outstandingAfter: number;
}

export interface ClientSupplierOffsetRecord {
  id: string;
  offsetNumber: string;
  relationshipId: string;
  customerId: string;
  customerName: string;
  supplierId: string;
  supplierName: string;
  currency: CurrencyCode;
  offsetDate: string;
  amount: number;
  reason: string;
  status: 'PENDING_APPROVAL' | 'POSTED' | 'REJECTED' | 'REVERSED';
  customerInvoiceAllocations: ClientSupplierOffsetAllocationItem[];
  supplierInvoiceAllocations: ClientSupplierOffsetAllocationItem[];
  customerTransactionId?: string | null;
  supplierTransactionId?: string | null;
  reversalCustomerTransactionId?: string | null;
  reversalSupplierTransactionId?: string | null;
  requestedByUserId: string;
  requestedBy: string;
  requestedAt: string;
  approvedByUserId?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvedViaSingleOwnerException?: boolean;
  singleOwnerExceptionReason?: string | null;
  reversedAt?: string | null;
  reversedByUserId?: string | null;
  reversedBy?: string | null;
  reversalReason?: string | null;
  taxPeriodId?: string | null;
  periodOverrideReason?: string | null;
  idempotencyKey?: string;
  version: number;
}

export type WithholdingTaxBearerParty =
  | 'SUPPLIER'
  | 'BROKER'
  | 'CUSTOMER'
  | 'COMMISSION_BENEFICIARY';

export type WithholdingTaxSourceType =
  | 'SUPPLIER_INVOICE'
  | 'COMMISSION_PAYOUT'
  | 'COMMERCIAL_ADJUSTMENT'
  | 'MANUAL';

export type WithholdingTaxCalculationMode = 'PERCENTAGE' | 'FIXED';

export type WithholdingTaxCalculationBase =
  | 'GROSS_INCLUDING_TAX'
  | 'NET_EXCLUDING_TAX'
  | 'COMMISSION_AMOUNT';

export interface WithholdingTaxConfig {
  id: string;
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
  autoCreateTaxLiabilityEntry: boolean;
  notes?: string;
  createdByUserId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface WithholdingTaxRecord {
  id: string;
  referenceNumber: string;
  configId: string;
  configCode: string;
  currency: CurrencyCode;
  effectiveDate: string;
  sourceType: WithholdingTaxSourceType;
  sourceId: string;
  sourceReferenceNumber: string;
  bearerParty: WithholdingTaxBearerParty;
  beneficiaryPartyType?: 'CUSTOMER' | 'SUPPLIER' | 'COMMISSION_PARTNER' | 'BROKER' | null;
  beneficiaryPartyId?: string | null;
  beneficiaryName: string;
  authorityName: string;
  originalGrossAmount: number;
  calculationBaseAmount: number;
  calculationMode: WithholdingTaxCalculationMode;
  appliedRatePercent: number;
  withheldAmount: number;
  netPayableAmount: number;
  taxSnapshot: Record<string, unknown>;
  status: 'RECORDED' | 'SETTLED' | 'REVERSED';
  linkedTaxLiabilityId?: string | null;
  linkedTaxRemittanceId?: string | null;
  reason: string;
  notes: string;
  reversedAt?: string | null;
  reversedByUserId?: string | null;
  reversedBy?: string | null;
  reversalReason?: string | null;
  taxPeriodId?: string | null;
  periodOverrideReason?: string | null;
  idempotencyKey?: string;
  performedByUserId: string;
  performedBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export type TaxPeriodStatus = 'OPEN' | 'LOCKED' | 'REOPENED';

export interface TaxPeriodCurrencySummary {
  currency: CurrencyCode;
  customerInvoicesCount: number;
  supplierInvoicesCount: number;
  outputTaxRecognized: number;
  recoverableInputTaxRecognized: number;
  nonRecoverableInputTaxRecognized: number;
  netBrokerVatPosition: number;
  passThroughObligationsRecognized: number;
  withholdingTaxRecognized: number;
  taxAdjustmentsNetDelta: number;
  taxRemittancesPosted: number;
  openTaxLiabilityBalance: number;
  commercialAdjustmentsTotal: number;
  clientSupplierOffsetsTotal: number;
}

export interface TaxPeriodSummarySnapshot {
  generatedAt: string;
  periodId: string;
  periodCode: string;
  startDate: string;
  endDate: string;
  currencyScope: 'BOTH' | CurrencyCode;
  byCurrency: Record<CurrencyCode, TaxPeriodCurrencySummary>;
  openDraftInvoicesCount: number;
  pendingApprovalAdjustmentsCount: number;
  warningsAr: string[];
}

export interface TaxPeriodHistoryEntry {
  id: string;
  action: 'CREATED' | 'LOCKED' | 'REOPENED';
  timestamp: string;
  performedByUserId: string;
  performedBy: string;
  reason: string;
  summarySnapshot?: TaxPeriodSummarySnapshot | null;
}

export interface TaxPeriodRecord {
  id: string;
  periodCode: string;
  labelAr: string;
  startDate: string;
  endDate: string;
  currencyScope: 'BOTH' | CurrencyCode;
  status: TaxPeriodStatus;
  notes?: string;
  lockedAt?: string | null;
  lockedByUserId?: string | null;
  lockedBy?: string | null;
  lockReason?: string | null;
  lockedSummarySnapshot?: TaxPeriodSummarySnapshot | null;
  reopenedAt?: string | null;
  reopenedByUserId?: string | null;
  reopenedBy?: string | null;
  reopenReason?: string | null;
  lockHistory: TaxPeriodHistoryEntry[];
  createdByUserId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface TaxGovernanceCurrencySummary {
  currency: CurrencyCode;
  outputTaxLiabilityRecorded: number;
  outputTaxLiabilitySettled: number;
  outputTaxLiabilityOpen: number;
  recoverableInputTaxRecorded: number;
  nonRecoverableInputTaxRecorded: number;
  netBrokerTaxPayablePosition: number;
  passThroughLiabilityRecorded: number;
  passThroughLiabilitySettled: number;
  passThroughLiabilityOpen: number;
  withholdingTaxPayableRecorded: number;
  withholdingTaxPayableSettled: number;
  withholdingTaxPayableOpen: number;
  remittancesPostedTotal: number;
  remittancesReversedTotal: number;
  commercialAdjustmentsPostedTotal: number;
  debtWriteOffsPostedTotal: number;
  clientSupplierOffsetsPostedTotal: number;
}

export interface TaxGovernanceUserCapabilities {
  activeUserId: string;
  activeUserName: string;
  canViewTaxCenter: boolean;
  canManageTaxRules: boolean;
  canRecordTaxLiability: boolean;
  canReverseTaxLiability: boolean;
  canCreateTaxRemittance: boolean;
  canReverseTaxRemittance: boolean;
  canRequestCommercialAdjustment: boolean;
  canApproveDebtWriteOff: boolean;
  canManagePartyRelationships: boolean;
  canRequestPartyOffset: boolean;
  canApprovePartyOffset: boolean;
  canManageWithholdingTax: boolean;
  canLockTaxPeriod: boolean;
  canReopenTaxPeriod: boolean;
  canOverrideLockedPeriod: boolean;
  canExportTaxReports: boolean;
}

export interface TaxAnalyticsPeriodBreakdownRow {
  periodKey: string;
  periodLabelAr: string;
  currency: CurrencyCode;
  outputTaxTotal: number;
  recoverableInputTaxTotal: number;
  nonRecoverableInputTaxTotal: number;
  netTaxPosition: number;
  passThroughTotal: number;
  brokerFeeRevenueTotal: number;
  withholdingTaxTotal: number;
  taxAdjustmentsNetDelta: number;
  remittancesPostedTotal: number;
  openLiabilityBalance: number;
}

export interface TaxAnalyticsCurrencyReport {
  currency: CurrencyCode;
  customerInvoicesCount: number;
  supplierInvoicesCount: number;
  outputTaxOriginal: number;
  outputTaxAdjustmentsDelta: number;
  outputTaxReversalsDelta: number;
  outputTaxNet: number;
  recoverableInputTaxOriginal: number;
  recoverableInputTaxAdjustmentsDelta: number;
  recoverableInputTaxNet: number;
  nonRecoverableInputTaxOriginal: number;
  nonRecoverableInputTaxAdjustmentsDelta: number;
  nonRecoverableInputTaxNet: number;
  netVatPosition: number;
  passThroughGovernmentTotal: number;
  passThroughSupplierTotal: number;
  passThroughOtherTotal: number;
  passThroughGrandTotal: number;
  brokerFeeRevenueTotal: number;
  liabilitiesRecognizedTotal: number;
  liabilitiesSettledTotal: number;
  liabilitiesReversedTotal: number;
  liabilitiesOutstandingOpenTotal: number;
  remittancesPostedTotal: number;
  remittancesReversedTotal: number;
  remittancesNetTotal: number;
  withholdingRecordedTotal: number;
  withholdingReversedTotal: number;
  withholdingNetTotal: number;
  commercialAdjustmentsTotal: number;
  debtWriteOffsTotal: number;
  clientSupplierOffsetsTotal: number;
  taxAdjustmentsCount: number;
  taxAdjustmentsNetDelta: number;
  periodReconciliationSummary: {
    ledgerOutputNet: number;
    invoicesOutputNet: number;
    unrecognizedInvoiceOutputTaxDelta: number;
    ledgerRecoverableInputNet: number;
    invoicesRecoverableInputNet: number;
    unrecognizedInvoiceInputTaxDelta: number;
    openOutputAndPassThroughBalance: number;
  };
  periodBreakdownRows: TaxAnalyticsPeriodBreakdownRow[];
  drilldownIds: {
    customerInvoiceIds: string[];
    supplierInvoiceIds: string[];
    liabilityEntryIds: string[];
    openLiabilityEntryIds: string[];
    remittanceIds: string[];
    withholdingRecordIds: string[];
    taxAdjustmentIds: string[];
    commercialAdjustmentIds: string[];
    offsetIds: string[];
  };
}

export interface TaxAnalyticsReportResult {
  generatedAt: string;
  appliedFilters: {
    startDate: string;
    endDate: string;
    periodId: string;
    category: string;
    status: string;
    currency: 'ALL' | CurrencyCode;
  };
  byCurrency: Record<CurrencyCode, TaxAnalyticsCurrencyReport>;
  operationalDisclaimerAr: string;
}

// ============================================================================
// COMMAND 43 — DUAL-ROLE BUSINESS PARTNERS (TRAVEL AGENCY CUSTOMER–SUPPLIER)
// ============================================================================

export type SharedPartnerIdentityField =
  | 'legalName'
  | 'tradeName'
  | 'registrationNumber'
  | 'taxId'
  | 'phone'
  | 'email'
  | 'contactPerson'
  | 'country'
  | 'city'
  | 'address'
  | 'website';

export interface PartnerSharedIdentity {
  legalName: string;
  tradeName: string;
  registrationNumber: string;
  taxId: string;
  phone: string;
  email: string;
  contactPerson: string;
  country: string;
  city: string;
  address: string;
  website: string;
}

export type DualRolePartnerRelationshipStatus =
  | 'ACTIVE'
  | 'CUSTOMER_ARCHIVED'
  | 'SUPPLIER_ARCHIVED'
  | 'BOTH_ARCHIVED';

export type DualRoleLinkOriginMode =
  | 'CREATED_TOGETHER'
  | 'ACTIVATED_EXISTING_CUSTOMER'
  | 'LINKED_EXISTING_SUPPLIER';

export interface DualRolePartnerRelationship {
  id: string;
  customerId: string;
  supplierId: string;
  partnerType: 'TRAVEL_AGENCY';
  status: DualRolePartnerRelationshipStatus;
  linkedMode: DualRoleLinkOriginMode;
  sharedIdentity: PartnerSharedIdentity;
  createdByUserId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  updatedByUserId?: string;
  updatedBy?: string;
  idempotencyKey?: string;
  version: number;
}

export type PartnerDuplicateMatchReason =
  | 'REGISTRATION_NUMBER'
  | 'TAX_ID'
  | 'EMAIL'
  | 'PHONE'
  | 'EXACT_TRADE_OR_LEGAL_NAME'
  | 'SIMILAR_NAME';

export interface PartnerDuplicateCandidate {
  supplierId: string;
  supplierCode: string;
  tradeName: string;
  legalName: string;
  phone: string;
  email: string;
  country: string;
  city: string;
  registrationNumber: string;
  taxId: string;
  isActive: boolean;
  isArchived: boolean;
  alreadyLinkedToCustomerId: string | null;
  matchScore: number;
  matchReasons: PartnerDuplicateMatchReason[];
  matchReasonsAr: string[];
}

export interface DualRoleAgencyCreationInput {
  customer: Omit<Customer, 'id' | 'createdAt'> & { id?: string };
  alsoActAsSupplier?: boolean;
  supplierOverrides?: {
    defaultCurrency?: CurrencyCode;
    paymentTerms?: string;
    cancellationPolicy?: string;
    requestMethod?: Supplier['requestMethod'];
    notes?: string;
    hotelIds?: string[];
  };
  linkExistingSupplierId?: string;
  confirmLinkExistingSupplier?: boolean;
  allowSeparateSupplierDespiteMatches?: boolean;
  idempotencyKey?: string;
  /** Internal deterministic test hook to simulate supplier creation failure for atomic rollback verification */
  simulateFailureStage?: 'SUPPLIER_CREATION_FAILED';
}

export interface DualRoleAgencyCreationResult {
  success: boolean;
  replayed?: boolean;
  requiresDuplicateResolution?: boolean;
  errorCode?: string;
  messageAr: string;
  customer?: Customer;
  supplier?: Supplier | null;
  relationship?: DualRolePartnerRelationship | null;
  duplicateCandidates?: PartnerDuplicateCandidate[];
}

export interface ActivateSupplierRoleInput {
  customerId: string;
  supplierOverrides?: {
    defaultCurrency?: CurrencyCode;
    paymentTerms?: string;
    cancellationPolicy?: string;
    requestMethod?: Supplier['requestMethod'];
    notes?: string;
    hotelIds?: string[];
  };
  linkExistingSupplierId?: string;
  confirmLinkExistingSupplier?: boolean;
  allowSeparateSupplierDespiteMatches?: boolean;
  expectedCustomerVersion?: number;
  idempotencyKey?: string;
  simulateFailureStage?: 'SUPPLIER_CREATION_FAILED';
}

export interface ActivateSupplierRoleResult {
  success: boolean;
  replayed?: boolean;
  requiresDuplicateResolution?: boolean;
  errorCode?: string;
  messageAr: string;
  customer?: Customer;
  supplier?: Supplier;
  relationship?: DualRolePartnerRelationship;
  duplicateCandidates?: PartnerDuplicateCandidate[];
}

export interface LinkExistingSupplierInput {
  customerId: string;
  supplierId: string;
  explicitConfirmation: boolean;
  identitySourcePreference?: 'CUSTOMER' | 'SUPPLIER' | 'MERGE_NON_EMPTY_PREFER_CUSTOMER';
  expectedCustomerVersion?: number;
  expectedSupplierVersion?: number;
  idempotencyKey?: string;
}

export interface LinkExistingSupplierResult {
  success: boolean;
  replayed?: boolean;
  errorCode?: string;
  messageAr: string;
  customer?: Customer;
  supplier?: Supplier;
  relationship?: DualRolePartnerRelationship;
}

export interface LinkedPartnerSummary {
  relationshipId: string;
  relationshipStatus: DualRolePartnerRelationshipStatus;
  linkedEntityRole: 'SUPPLIER' | 'CUSTOMER';
  linkedEntityId: string;
  linkedEntityCode: string;
  linkedEntityName: string;
  isLinkedEntityActive: boolean;
  isLinkedEntityArchived: boolean;
  canAccessLinkedProfile: boolean;
}

// ============================================================================
// COMMAND 44 — CENTRALIZED SIMULATION, TESTING, DIAGNOSTICS & HELP CENTER
// ============================================================================

export type SimulationCategoryId =
  | 'RESERVATIONS'
  | 'INVENTORY_CONTRACTS'
  | 'FINANCE'
  | 'TAXES_COMMISSIONS'
  | 'SECURITY_PERMISSIONS'
  | 'PARTNER_RELATIONSHIPS'
  | 'DOCUMENTS_ARCHIVE'
  | 'BACKUP_RESTORE';

export type DiagnosticStatus = 'PASS' | 'FAIL' | 'WARNING' | 'NOT_TESTED' | 'NOT_CONFIGURED';

export type EvidenceClassification =
  | 'VERIFIED'
  | 'STATICALLY_CONFIRMED'
  | 'NOT_TESTED'
  | 'NOT_CONFIGURED'
  | 'NOT_IMPLEMENTED';

export type DiagnosticExecutionType = 'ISOLATED_SIMULATION' | 'READ_ONLY_DIAGNOSTIC';

export interface SimulationScenarioDefinition {
  id: string;
  titleAr: string;
  titleEn: string;
  category: SimulationCategoryId;
  categoryLabelAr: string;
  purposeAr: string;
  expectedResultAr: string;
  executionEnvironmentAr: string;
  isImplemented: boolean;
  defaultEvidenceClassification: EvidenceClassification;
}

export interface DiagnosticRunRecord {
  id: string;
  timestamp: string;
  scenarioId: string;
  scenarioTitleAr: string;
  category: SimulationCategoryId | 'PRODUCTION_INTEGRITY';
  categoryLabelAr: string;
  executionType: DiagnosticExecutionType;
  appVersion: string;
  executionEnvironment: string;
  durationMs: number;
  status: DiagnosticStatus;
  evidenceClassification: EvidenceClassification;
  summaryAr: string;
  errorSummaryAr?: string;
  affectedReferences?: string[];
  details?: Record<string, unknown>;
  executedByUserId?: string;
  executedByUserName?: string;
}

export interface ProductionIntegrityFinding {
  checkId: string;
  category: string;
  titleAr: string;
  status: 'PASS' | 'WARNING' | 'FAIL' | 'NOT_CONFIGURED';
  summaryAr: string;
  affectedReferences: string[];
  remediationRouteModule?: NavigationModuleId;
  remediationHintAr?: string;
  details?: Record<string, unknown>;
}

export interface ProductionIntegrityReport {
  runId: string;
  executedAt: string;
  durationMs: number;
  schemaVersion: number;
  appVersion: string;
  executionEnvironment: string;
  overallStatus: 'PASS' | 'WARNING' | 'FAIL';
  checks: ProductionIntegrityFinding[];
  summaryCounts: {
    pass: number;
    warning: number;
    fail: number;
    notConfigured: number;
  };
}






