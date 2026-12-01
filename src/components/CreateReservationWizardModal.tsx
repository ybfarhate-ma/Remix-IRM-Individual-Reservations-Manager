import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Info,
  Loader2,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  BookingStatus,
  CreateReservationGuestInput,
  CreateReservationInput,
  CreateReservationRoomInput,
  CurrencyCode,
  CustomerReservation,
  PaymentMethod,
  ReservationGuestType,
  SupplySourceType,
  TaxAndFeeBeneficiaryClassification,
  TaxAndFeeRule,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  calculateContractStayNightlyRates,
  getContractNightBuyRate,
  getCreditStatusLabelAr,
  previewCustomerReservationCreationPure,
  validateContractInventoryForStay,
  validateReservationOccupancyAndGuestsPure,
} from '../services/irmEngine';
import { addDaysToIsoDate, formatDate, formatMoney, getCurrentLocalIsoDate, getNightsBetween } from '../utils/formatDate';
import { toastBus, UnifiedModal } from '../utils/irmUiHelpers';

export interface CreateReservationWizardPreset {
  customerId?: string;
  supplyType?: SupplySourceType;
  contractId?: string | null;
  hotelId?: string;
  supplierId?: string;
  roomTypeId?: string;
  checkIn?: string;
  checkOut?: string;
  buyRate?: number;
  status?: BookingStatus;
  cloneSource?: CustomerReservation | null;
}

interface CreateReservationWizardModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: IrmDatabaseSnapshot;
  preset?: CreateReservationWizardPreset | null;
  quickCreatedCustomerId?: string | null;
  quickCreatedHotelId?: string | null;
  quickCreatedSupplierId?: string | null;
  onRequestQuickCustomer: () => void;
  onRequestQuickHotel: () => void;
  onRequestQuickSupplier: () => void;
  onCreated: (reservation: CustomerReservation, messageAr: string) => void;
}

interface WizardRoomDraft {
  uid: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  mealPlan: string;
  buyRatePerNight: number;
  sellRatePerNight: number;
}

interface WizardGuestDraft {
  uid: string;
  fullName: string;
  guestType: ReservationGuestType;
  isLeadGuest: boolean;
  roomLineUid: string;
  dateOfBirth: string;
  documentNumber: string;
  nationality: string;
  showOptionalFields: boolean;
}

const MEAL_PLAN_OPTIONS = [
  'RO - بدون وجبات',
  'BB - شامل الإفطار',
  'HB - نصف إقامة (إفطار وعشاء)',
  'FB - إقامة كاملة',
  'AI - شامل كلياً',
];

const WIZARD_STEPS: Array<{ id: 1 | 2 | 3 | 4; labelAr: string; shortAr: string }> = [
  { id: 1, labelAr: 'بيانات الإقامة والحجز', shortAr: 'الإقامة' },
  { id: 2, labelAr: 'توزيع الغرف والنزلاء', shortAr: 'الغرف والنزلاء' },
  { id: 3, labelAr: 'الأسعار والضرائب والخصومات', shortAr: 'التسعير والضرائب' },
  { id: 4, labelAr: 'مراجعة الملخص والتأكيد', shortAr: 'المراجعة والتأكيد' },
];

function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return d.toISOString().slice(0, 10);
}

let uidSeq = 1;
function nextUid(prefix: string): string {
  uidSeq += 1;
  return `${prefix}-${Date.now()}-${uidSeq}`;
}

export const CreateReservationWizardModal: React.FC<CreateReservationWizardModalProps> = ({
  open,
  onClose,
  snapshot,
  preset,
  quickCreatedCustomerId,
  quickCreatedHotelId,
  quickCreatedSupplierId,
  onRequestQuickCustomer,
  onRequestQuickHotel,
  onRequestQuickSupplier,
  onCreated,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1 — Stay & Booking Basics
  const [customerId, setCustomerId] = useState<string>('');
  const [supplyType, setSupplyType] = useState<SupplySourceType>('CONTRACT');
  const [contractId, setContractId] = useState<string>('');
  const [hotelId, setHotelId] = useState<string>('');
  const [supplierId, setSupplierId] = useState<string>('');
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [checkIn, setCheckIn] = useState<string>(() => addDaysToIsoDate(getCurrentLocalIsoDate(), 1));
  const [checkOut, setCheckOut] = useState<string>(() => addDaysToIsoDate(getCurrentLocalIsoDate(), 5));
  const [status, setStatus] = useState<BookingStatus>('CONFIRMED');
  const [supplierConfirmationNumber, setSupplierConfirmationNumber] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  // Step 2 — Multi-Room & Multi-Guest
  const [rooms, setRooms] = useState<WizardRoomDraft[]>([]);
  const [guests, setGuests] = useState<WizardGuestDraft[]>([]);

  // Step 3 — Pricing, Taxes, Fees, Discounts & Optional Immediate Payment
  const [sellPricesIncludeTax, setSellPricesIncludeTax] = useState<boolean>(true);
  const [appliedSellTaxPercent, setAppliedSellTaxPercent] = useState<number>(0);
  const [additionalFeesAmount, setAdditionalFeesAmount] = useState<number>(0);
  const [additionalFeesClassification, setAdditionalFeesClassification] =
    useState<TaxAndFeeBeneficiaryClassification>('OTHER_PASS_THROUGH');
  const [selectedTaxRuleIds, setSelectedTaxRuleIds] = useState<string[]>([]);
  const [extraServicesAmount, setExtraServicesAmount] = useState<number>(0);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  // Strictly opt-in immediate payment (default FALSE — zero automatic payments)
  const canRecordImmediatePayment = irmRepository.hasPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
  const [recordInitialPayment, setRecordInitialPayment] = useState<boolean>(false);
  const [initialPayAmount, setInitialPayAmount] = useState<number>(0);
  const [initialPayAccountId, setInitialPayAccountId] = useState<string>('');
  const [initialPayMethod, setInitialPayMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [initialPayNotes, setInitialPayNotes] = useState<string>('');

  // Command 28 P1-C: Credit Limit & Override Governance inside Wizard
  const [creditOverrideApprovalId, setCreditOverrideApprovalId] = useState<string>('');
  const [overrideReasonDraft, setOverrideReasonDraft] = useState<string>('');
  const [overrideRequestFeedback, setOverrideRequestFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const [stepError, setStepError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Stable idempotency key per wizard attempt (prevents double-click duplicate commits)
  const attemptIdempotencyKeyRef = useRef<string>('');
  const expectedContractVersionRef = useRef<number | undefined>(undefined);

  const activeContracts = useMemo(
    () => snapshot.contracts.filter((c) => c.status === 'ACTIVE'),
    [snapshot.contracts]
  );

  const selectedContract = useMemo(
    () => (supplyType === 'CONTRACT' ? snapshot.contracts.find((c) => c.id === contractId) ?? null : null),
    [supplyType, contractId, snapshot.contracts]
  );

  const effectiveHotelId = selectedContract ? selectedContract.hotelId : hotelId;
  const effectiveSupplierId = selectedContract ? selectedContract.supplierId : supplierId;
  const effectiveCurrency: CurrencyCode = selectedContract ? selectedContract.currency : currency;

  const selectedHotel = useMemo(
    () => snapshot.hotels.find((h) => h.id === effectiveHotelId) ?? null,
    [snapshot.hotels, effectiveHotelId]
  );

  const availableRoomOptions = useMemo(() => {
    if (supplyType === 'CONTRACT' && selectedContract) {
      return selectedContract.allocations.map((alloc) => {
        const hotelRt = selectedHotel?.roomTypes.find((rt) => rt.id === alloc.roomTypeId);
        return {
          roomTypeId: alloc.roomTypeId,
          roomTypeNameAr: alloc.roomTypeNameAr || hotelRt?.nameAr || alloc.roomTypeId,
          defaultMealPlan: hotelRt?.defaultMealPlan || 'BB - شامل الإفطار',
          occupancy: hotelRt?.occupancy ?? 2,
          extraBedAllowed: hotelRt?.extraBedAllowed ?? true,
        };
      });
    }
    return (selectedHotel?.roomTypes ?? []).map((rt) => ({
      roomTypeId: rt.id,
      roomTypeNameAr: rt.nameAr,
      defaultMealPlan: rt.defaultMealPlan || 'BB - شامل الإفطار',
      occupancy: rt.occupancy ?? 2,
      extraBedAllowed: rt.extraBedAllowed ?? true,
    }));
  }, [supplyType, selectedContract, selectedHotel]);

  // Initialize wizard state whenever modal opens
  useEffect(() => {
    if (!open) return;

    setStep(1);
    setStepError(null);
    setIsSubmitting(false);
    attemptIdempotencyKeyRef.current = `IDEMP-WIZ-CREATE-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const clone = preset?.cloneSource ?? null;
    const validCust =
      (clone?.customerId ? snapshot.customers.find((c) => c.id === clone.customerId) : null) ??
      (preset?.customerId ? snapshot.customers.find((c) => c.id === preset.customerId) : null) ??
      snapshot.customers[0];

    setCustomerId(validCust?.id ?? '');

    const requestedSupplyType: SupplySourceType =
      clone?.supplyType ??
      preset?.supplyType ??
      (activeContracts.length > 0 ? 'CONTRACT' : 'ON_REQUEST');

    const targetContract =
      requestedSupplyType === 'CONTRACT'
        ? (clone?.contractId
            ? snapshot.contracts.find((c) => c.id === clone.contractId)
            : null) ??
          (preset?.contractId
            ? snapshot.contracts.find((c) => c.id === preset.contractId)
            : null) ??
          activeContracts[0] ??
          snapshot.contracts[0] ??
          null
        : null;

    const todayIso = getCurrentLocalIsoDate();
    const defaultStart =
      targetContract && todayIso < targetContract.startDate
        ? targetContract.startDate
        : targetContract && todayIso <= targetContract.endDate
          ? todayIso
          : todayIso;
    const defaultEnd =
      targetContract && addDaysToIsoDate(defaultStart, 2) > addDaysToIsoDate(targetContract.endDate, 1)
        ? addDaysToIsoDate(defaultStart, 1)
        : addDaysToIsoDate(defaultStart, 2);

    const targetCheckIn = clone?.checkIn ?? preset?.checkIn ?? defaultStart;
    const targetCheckOut = clone?.checkOut ?? preset?.checkOut ?? defaultEnd;
    setCheckIn(targetCheckIn);
    setCheckOut(targetCheckOut);

    if (requestedSupplyType === 'CONTRACT' && targetContract) {
      setSupplyType('CONTRACT');
      setContractId(targetContract.id);
      setHotelId(preset?.hotelId ?? targetContract.hotelId);
      setSupplierId(targetContract.supplierId);
      setCurrency(targetContract.currency);
      expectedContractVersionRef.current = targetContract.version ?? 1;
      setStatus(clone?.status ?? preset?.status ?? 'CONFIRMED');
      setSellPricesIncludeTax(clone?.taxBreakdown?.sellPricesIncludeTax ?? targetContract.taxIncluded);
      setAppliedSellTaxPercent(
        clone?.taxBreakdown?.appliedSellTaxPercent ?? (targetContract.taxPercent || 0)
      );
    } else {
      setSupplyType('ON_REQUEST');
      setContractId('');
      const targetHotel =
        (clone?.hotelId ? snapshot.hotels.find((h) => h.id === clone.hotelId) : null) ??
        (preset?.hotelId ? snapshot.hotels.find((h) => h.id === preset.hotelId) : null) ??
        snapshot.hotels[0];
      const targetSupplier =
        (clone?.supplierId ? snapshot.suppliers.find((s) => s.id === clone.supplierId) : null) ??
        (preset?.supplierId ? snapshot.suppliers.find((s) => s.id === preset.supplierId) : null) ??
        snapshot.suppliers[0];
      setHotelId(targetHotel?.id ?? '');
      setSupplierId(targetSupplier?.id ?? '');
      setCurrency(clone?.currency ?? targetSupplier?.defaultCurrency ?? 'SAR');
      expectedContractVersionRef.current = undefined;
      setStatus(clone?.status ?? preset?.status ?? 'REQUEST');
      setSellPricesIncludeTax(clone?.taxBreakdown?.sellPricesIncludeTax ?? true);
      setAppliedSellTaxPercent(clone?.taxBreakdown?.appliedSellTaxPercent ?? 0);
    }

    setAdditionalFeesAmount(clone?.taxBreakdown?.additionalFeesAmount ?? 0);
    const clonedFeeLine = clone?.taxBreakdown?.lines?.find(
      (l) => l.ruleId === 'RULE-ADDITIONAL-FEE-SCALAR'
    );
    setAdditionalFeesClassification(clonedFeeLine?.beneficiaryClassification ?? 'OTHER_PASS_THROUGH');
    const activeRuleIdSet = new Set(
      (snapshot.taxAndFeeRules ?? []).filter((r) => r.isActive).map((r) => r.id)
    );
    setSelectedTaxRuleIds(
      (clone?.taxBreakdown?.lines ?? [])
        .map((l) => l.ruleId)
        .filter((rid): rid is string => Boolean(rid && activeRuleIdSet.has(rid)))
    );
    setExtraServicesAmount(clone?.extraServicesAmount ?? 0);
    setDiscountAmount(clone?.discountAmount ?? 0);
    setSupplierConfirmationNumber('');
    setNotes(clone?.notes ?? '');

    // Build initial rooms & guests
    if (clone && clone.rooms.length > 0) {
      const clonedRooms: WizardRoomDraft[] = clone.rooms.map((rm) => ({
        uid: nextUid('RM'),
        roomTypeId: rm.roomTypeId,
        roomTypeNameAr: rm.roomTypeNameAr,
        roomsCount: rm.roomsCount,
        adultsCount: rm.adultsCount,
        childrenCount: rm.childrenCount,
        mealPlan: rm.mealPlan || 'BB - شامل الإفطار',
        buyRatePerNight: rm.buyRatePerNight,
        sellRatePerNight: rm.sellRatePerNight,
      }));
      setRooms(clonedRooms);
      setGuests([
        {
          uid: nextUid('GST'),
          fullName: validCust?.type === 'INDIVIDUAL' ? validCust.fullName : '',
          guestType: 'ADULT',
          isLeadGuest: true,
          roomLineUid: clonedRooms[0].uid,
          dateOfBirth: '',
          documentNumber: '',
          nationality: '',
          showOptionalFields: false,
        },
      ]);
    } else {
      const targetHotelObj =
        snapshot.hotels.find(
          (h) => h.id === (targetContract?.hotelId ?? preset?.hotelId ?? snapshot.hotels[0]?.id)
        ) ?? snapshot.hotels[0];
      const firstAlloc =
        (preset?.roomTypeId
          ? targetContract?.allocations.find((a) => a.roomTypeId === preset.roomTypeId)
          : null) ?? targetContract?.allocations[0];
      const firstHotelRt =
        (firstAlloc
          ? targetHotelObj?.roomTypes.find((rt) => rt.id === firstAlloc.roomTypeId)
          : null) ??
        (preset?.roomTypeId
          ? targetHotelObj?.roomTypes.find((rt) => rt.id === preset.roomTypeId)
          : null) ??
        targetHotelObj?.roomTypes[0];

      const resolvedRtId = firstAlloc?.roomTypeId ?? firstHotelRt?.id ?? 'RM-DEFAULT';
      const resolvedRtName = firstAlloc?.roomTypeNameAr ?? firstHotelRt?.nameAr ?? 'غرفة مزدوجة ديلوكس';
      const defaultBuy =
        preset?.buyRate ??
        (targetContract
          ? getContractNightBuyRate(targetContract, resolvedRtId, targetCheckIn)
          : 600);
      const defaultSell = defaultBuy > 0 ? Math.round(defaultBuy * 1.25) : 800;

      const firstRoomUid = nextUid('RM');
      setRooms([
        {
          uid: firstRoomUid,
          roomTypeId: resolvedRtId,
          roomTypeNameAr: resolvedRtName,
          roomsCount: 1,
          adultsCount: Math.min(2, Math.max(1, firstHotelRt?.occupancy ?? 2)),
          childrenCount: 0,
          mealPlan: firstHotelRt?.defaultMealPlan ?? 'BB - شامل الإفطار',
          buyRatePerNight: defaultBuy,
          sellRatePerNight: defaultSell,
        },
      ]);
      setGuests([
        {
          uid: nextUid('GST'),
          fullName: validCust?.type === 'INDIVIDUAL' ? validCust.fullName : '',
          guestType: 'ADULT',
          isLeadGuest: true,
          roomLineUid: firstRoomUid,
          dateOfBirth: '',
          documentNumber: '',
          nationality: '',
          showOptionalFields: false,
        },
      ]);
    }

    setRecordInitialPayment(false);
    setInitialPayAmount(0);
    setInitialPayNotes('');
    setCreditOverrideApprovalId('');
    setOverrideReasonDraft('');
    setOverrideRequestFeedback(null);
    const initCurr = targetContract?.currency ?? currency;
    const defaultAcc = snapshot.financialAccounts.find((a) => a.currency === initCurr && a.isActive);
    setInitialPayAccountId(defaultAcc?.id ?? '');
  }, [open, preset]);

  // Sync quick-created entities into the open wizard seamlessly
  useEffect(() => {
    if (!open || !quickCreatedCustomerId) return;
    const c = snapshot.customers.find((x) => x.id === quickCreatedCustomerId);
    if (c) {
      setCustomerId(c.id);
      if (c.type === 'INDIVIDUAL') {
        setGuests((prev) =>
          prev.map((g) => (g.isLeadGuest && !g.fullName.trim() ? { ...g, fullName: c.fullName } : g))
        );
      }
    }
  }, [quickCreatedCustomerId, open, snapshot.customers]);

  useEffect(() => {
    if (!open || !quickCreatedHotelId) return;
    if (supplyType === 'ON_REQUEST') {
      setHotelId(quickCreatedHotelId);
    }
  }, [quickCreatedHotelId, open, supplyType]);

  useEffect(() => {
    if (!open || !quickCreatedSupplierId) return;
    if (supplyType === 'ON_REQUEST') {
      setSupplierId(quickCreatedSupplierId);
    }
  }, [quickCreatedSupplierId, open, supplyType]);

  // Keep payment account aligned with effectiveCurrency
  useEffect(() => {
    if (!open) return;
    const validAcc = snapshot.financialAccounts.find(
      (a) => a.id === initialPayAccountId && a.currency === effectiveCurrency && a.isActive
    );
    if (!validAcc) {
      const fallback = snapshot.financialAccounts.find(
        (a) => a.currency === effectiveCurrency && a.isActive
      );
      setInitialPayAccountId(fallback?.id ?? '');
    }
  }, [effectiveCurrency, open, snapshot.financialAccounts, initialPayAccountId]);

  const handleSelectContract = (nextContractId: string) => {
    setContractId(nextContractId);
    const c = snapshot.contracts.find((x) => x.id === nextContractId);
    if (!c) return;
    setHotelId(c.hotelId);
    setSupplierId(c.supplierId);
    setCurrency(c.currency);
    expectedContractVersionRef.current = c.version ?? 1;
    setSellPricesIncludeTax(c.taxIncluded);
    setAppliedSellTaxPercent(c.taxPercent || 0);
    setSelectedTaxRuleIds([]);

    const targetHotel = snapshot.hotels.find((h) => h.id === c.hotelId);
    const firstAlloc = c.allocations[0];
    if (firstAlloc) {
      setRooms((prev) =>
        prev.map((rm) => {
          const matching = c.allocations.find((a) => a.roomTypeId === rm.roomTypeId) ?? firstAlloc;
          const hotelRt = targetHotel?.roomTypes.find((rt) => rt.id === matching.roomTypeId);
          const nightly = calculateContractStayNightlyRates({
            contract: c,
            roomTypeId: matching.roomTypeId,
            roomsCount: rm.roomsCount,
            checkIn,
            checkOut,
            mealPlan: hotelRt?.defaultMealPlan ?? rm.mealPlan,
          });
          const avgBuy =
            nightly.averageBuyRatePerNight ||
            getContractNightBuyRate(c, matching.roomTypeId, checkIn, hotelRt?.defaultMealPlan ?? rm.mealPlan);
          return {
            ...rm,
            roomTypeId: matching.roomTypeId,
            roomTypeNameAr: matching.roomTypeNameAr,
            mealPlan: hotelRt?.defaultMealPlan ?? rm.mealPlan,
            buyRatePerNight: avgBuy,
            sellRatePerNight: avgBuy > 0 ? Math.round(avgBuy * 1.25) : rm.sellRatePerNight,
          };
        })
      );
    }
  };

  const refreshContractRoomBuyRates = (nextIn: string, nextOut: string) => {
    if (supplyType !== 'CONTRACT' || !selectedContract || !nextIn || !nextOut || nextOut <= nextIn) {
      return;
    }
    setRooms((prev) =>
      prev.map((rm) => {
        const nightly = calculateContractStayNightlyRates({
          contract: selectedContract,
          roomTypeId: rm.roomTypeId,
          roomsCount: rm.roomsCount,
          checkIn: nextIn,
          checkOut: nextOut,
          mealPlan: rm.mealPlan,
        });
        const avgBuy =
          nightly.averageBuyRatePerNight ||
          getContractNightBuyRate(selectedContract, rm.roomTypeId, nextIn, rm.mealPlan);
        return avgBuy > 0 ? { ...rm, buyRatePerNight: avgBuy } : rm;
      })
    );
  };

  const handleSupplyTypeChange = (nextType: SupplySourceType) => {
    setSupplyType(nextType);
    setStepError(null);
    if (nextType === 'CONTRACT') {
      const target =
        snapshot.contracts.find((c) => c.id === contractId && c.status === 'ACTIVE') ??
        activeContracts[0] ??
        snapshot.contracts[0];
      if (target) {
        handleSelectContract(target.id);
      }
      setStatus('CONFIRMED');
    } else {
      expectedContractVersionRef.current = undefined;
      setStatus('REQUEST');
      setSellPricesIncludeTax(true);
      setAppliedSellTaxPercent(0);
    }
  };

  const handleSelectOnRequestHotel = (nextHotelId: string) => {
    setHotelId(nextHotelId);
    const h = snapshot.hotels.find((x) => x.id === nextHotelId);
    if (!h || h.roomTypes.length === 0) return;
    const firstRt = h.roomTypes[0];
    setRooms((prev) =>
      prev.map((rm) => {
        const match = h.roomTypes.find((rt) => rt.id === rm.roomTypeId) ?? firstRt;
        return {
          ...rm,
          roomTypeId: match.id,
          roomTypeNameAr: match.nameAr,
          mealPlan: match.defaultMealPlan || rm.mealPlan,
        };
      })
    );
  };

  const handleAddRoomLine = () => {
    if (availableRoomOptions.length === 0) return;
    const usedIds = new Set(rooms.map((r) => r.roomTypeId));
    const preferred =
      availableRoomOptions.find((opt) => !usedIds.has(opt.roomTypeId)) ?? availableRoomOptions[0];
    const buyRate =
      supplyType === 'CONTRACT' && selectedContract
        ? getContractNightBuyRate(selectedContract, preferred.roomTypeId, checkIn)
        : 600;
    const newRoom: WizardRoomDraft = {
      uid: nextUid('RM'),
      roomTypeId: preferred.roomTypeId,
      roomTypeNameAr: preferred.roomTypeNameAr,
      roomsCount: 1,
      adultsCount: Math.min(2, Math.max(1, preferred.occupancy)),
      childrenCount: 0,
      mealPlan: preferred.defaultMealPlan,
      buyRatePerNight: buyRate,
      sellRatePerNight: buyRate > 0 ? Math.round(buyRate * 1.25) : 800,
    };
    setRooms((prev) => [...prev, newRoom]);
    setStepError(null);
  };

  const handleRemoveRoomLine = (uid: string) => {
    if (rooms.length <= 1) return;
    const remaining = rooms.filter((r) => r.uid !== uid);
    const fallbackUid = remaining[0].uid;
    setRooms(remaining);
    setGuests((prev) =>
      prev.map((g) => (g.roomLineUid === uid ? { ...g, roomLineUid: fallbackUid } : g))
    );
    setStepError(null);
  };

  const handleUpdateRoomLine = (uid: string, patch: Partial<WizardRoomDraft>) => {
    setRooms((prev) =>
      prev.map((rm) => {
        if (rm.uid !== uid) return rm;
        const next = { ...rm, ...patch };
        if (patch.roomTypeId && patch.roomTypeId !== rm.roomTypeId) {
          const opt = availableRoomOptions.find((o) => o.roomTypeId === patch.roomTypeId);
          if (opt) {
            next.roomTypeNameAr = opt.roomTypeNameAr;
            next.mealPlan = opt.defaultMealPlan;
          }
          if (supplyType === 'CONTRACT' && selectedContract) {
            const avgBuy =
              calculateContractStayNightlyRates({
                contract: selectedContract,
                roomTypeId: patch.roomTypeId,
                roomsCount: next.roomsCount,
                checkIn,
                checkOut,
                mealPlan: next.mealPlan,
              }).averageBuyRatePerNight ||
              getContractNightBuyRate(selectedContract, patch.roomTypeId, checkIn, next.mealPlan);
            next.buyRatePerNight = avgBuy;
            if (avgBuy > 0) {
              next.sellRatePerNight = Math.round(avgBuy * 1.25);
            }
          }
        } else if (patch.mealPlan && patch.mealPlan !== rm.mealPlan && supplyType === 'CONTRACT' && selectedContract) {
          const avgBuy =
            calculateContractStayNightlyRates({
              contract: selectedContract,
              roomTypeId: next.roomTypeId,
              roomsCount: next.roomsCount,
              checkIn,
              checkOut,
              mealPlan: patch.mealPlan,
            }).averageBuyRatePerNight ||
            getContractNightBuyRate(selectedContract, next.roomTypeId, checkIn, patch.mealPlan);
          if (avgBuy > 0) {
            next.buyRatePerNight = avgBuy;
          }
        }
        return next;
      })
    );
    setStepError(null);
  };

  const handleAddGuest = (guestType: ReservationGuestType = 'ADULT', targetRoomUid?: string) => {
    const roomUid = targetRoomUid ?? rooms[0]?.uid ?? '';
    setGuests((prev) => [
      ...prev,
      {
        uid: nextUid('GST'),
        fullName: '',
        guestType,
        isLeadGuest: prev.length === 0 && guestType === 'ADULT',
        roomLineUid: roomUid,
        dateOfBirth: '',
        documentNumber: '',
        nationality: '',
        showOptionalFields: false,
      },
    ]);
    setStepError(null);
  };

  const handleRemoveGuest = (uid: string) => {
    if (guests.length <= 1) return;
    setGuests((prev) => {
      const next = prev.filter((g) => g.uid !== uid);
      if (!next.some((g) => g.isLeadGuest)) {
        const firstAdultIdx = next.findIndex((g) => g.guestType === 'ADULT');
        if (firstAdultIdx >= 0) {
          next[firstAdultIdx] = { ...next[firstAdultIdx], isLeadGuest: true };
        }
      }
      return next;
    });
    setStepError(null);
  };

  const handleSetLeadGuest = (uid: string) => {
    setGuests((prev) =>
      prev.map((g) => ({
        ...g,
        isLeadGuest: g.uid === uid,
        guestType: g.uid === uid ? 'ADULT' : g.guestType,
      }))
    );
    setStepError(null);
  };

  const handleUpdateGuest = (uid: string, patch: Partial<WizardGuestDraft>) => {
    setGuests((prev) =>
      prev.map((g) => {
        if (g.uid !== uid) return g;
        const next = { ...g, ...patch };
        if (patch.guestType === 'CHILD' && next.isLeadGuest) {
          next.isLeadGuest = false;
        }
        return next;
      })
    );
    setStepError(null);
  };

  const createInput: CreateReservationInput = useMemo(() => {
    const roomUidToIndex = new Map<string, number>();
    rooms.forEach((r, idx) => roomUidToIndex.set(r.uid, idx));

    const roomInputs: CreateReservationRoomInput[] = rooms.map((r) => ({
      id: r.uid,
      roomTypeId: r.roomTypeId,
      roomTypeNameAr: r.roomTypeNameAr,
      roomsCount: Number(r.roomsCount) || 0,
      adultsCount: Number(r.adultsCount) || 0,
      childrenCount: Number(r.childrenCount) || 0,
      mealPlan: r.mealPlan,
      buyRatePerNight: Number(r.buyRatePerNight) || 0,
      sellRatePerNight: Number(r.sellRatePerNight) || 0,
    }));

    const guestInputs: CreateReservationGuestInput[] = guests.map((g) => ({
      id: g.uid,
      fullName: g.fullName,
      guestType: g.guestType,
      isLeadGuest: g.isLeadGuest,
      roomLineIndex: roomUidToIndex.get(g.roomLineUid) ?? 0,
      dateOfBirth: g.dateOfBirth || undefined,
      documentNumber: g.documentNumber || undefined,
      nationality: g.nationality || undefined,
    }));

    const leadGuest = guests.find((g) => g.isLeadGuest) ?? guests[0];

    const resolvedPayAccount =
      snapshot.financialAccounts.find(
        (a) => a.id === initialPayAccountId && a.currency === effectiveCurrency && a.isActive
      ) ??
      snapshot.financialAccounts.find((a) => a.currency === effectiveCurrency && a.isActive) ??
      null;

    const selectedTaxRules: TaxAndFeeRule[] = (snapshot.taxAndFeeRules ?? []).filter(
      (r) =>
        selectedTaxRuleIds.includes(r.id) &&
        r.isActive &&
        r.currency === effectiveCurrency &&
        r.applicableScope !== 'SUPPLY'
    );

    return {
      customerId,
      hotelId: effectiveHotelId,
      supplyType,
      contractId: supplyType === 'CONTRACT' ? contractId : null,
      supplierId: effectiveSupplierId,
      checkIn,
      checkOut,
      leadGuestName: leadGuest?.fullName?.trim() ?? '',
      currency: effectiveCurrency,
      status,
      extraServicesAmount: Number(extraServicesAmount) || 0,
      sellPricesIncludeTax,
      appliedSellTaxPercent: Number(appliedSellTaxPercent) || 0,
      additionalFeesAmount: Number(additionalFeesAmount) || 0,
      additionalFeesClassification,
      taxAndFeeRules: selectedTaxRules.length > 0 ? selectedTaxRules : undefined,
      discountAmount: Number(discountAmount) || 0,
      tentativeExpiresAt: status === 'TENTATIVE' ? `${checkIn}T18:00:00Z` : null,
      supplierConfirmationNumber: supplierConfirmationNumber.trim(),
      notes: notes.trim(),
      rooms: roomInputs,
      guests: guestInputs,
      autoCreateSupplierRequest: supplyType === 'ON_REQUEST',
      expectedContractVersion:
        supplyType === 'CONTRACT' ? expectedContractVersionRef.current : undefined,
      idempotencyKey: attemptIdempotencyKeyRef.current || undefined,
      creditOverrideApprovalId: creditOverrideApprovalId || undefined,
      initialPayment:
        recordInitialPayment && Number(initialPayAmount) > 0 && resolvedPayAccount
          ? {
              amount: Number(initialPayAmount),
              financialAccountId: resolvedPayAccount.id,
              method: initialPayMethod,
              notes: initialPayNotes.trim() || undefined,
            }
          : undefined,
    };
  }, [
    customerId,
    effectiveHotelId,
    supplyType,
    contractId,
    effectiveSupplierId,
    checkIn,
    checkOut,
    effectiveCurrency,
    status,
    extraServicesAmount,
    sellPricesIncludeTax,
    appliedSellTaxPercent,
    additionalFeesAmount,
    additionalFeesClassification,
    selectedTaxRuleIds,
    snapshot.taxAndFeeRules,
    discountAmount,
    supplierConfirmationNumber,
    notes,
    rooms,
    guests,
    creditOverrideApprovalId,
    recordInitialPayment,
    initialPayAmount,
    initialPayAccountId,
    initialPayMethod,
    initialPayNotes,
    snapshot.financialAccounts,
  ]);

  const livePreview = useMemo(
    () =>
      previewCustomerReservationCreationPure({
        state: snapshot,
        input: createInput,
        asOfDateIso: getCurrentLocalIsoDate(),
      }),
    [snapshot, createInput]
  );

  const step2Validation = useMemo(
    () =>
      validateReservationOccupancyAndGuestsPure({
        rooms: createInput.rooms,
        guests: createInput.guests,
        leadGuestName: createInput.leadGuestName,
        hotel: selectedHotel,
        roomIds: rooms.map((r) => r.uid),
      }),
    [createInput.rooms, createInput.guests, createInput.leadGuestName, selectedHotel, rooms]
  );

  const nightsCount = getNightsBetween(checkIn, checkOut);
  const totalRoomsDraft = rooms.reduce((s, r) => s + (Number(r.roomsCount) || 0), 0);
  const totalAdultsDraft = rooms.reduce((s, r) => s + (Number(r.adultsCount) || 0), 0);
  const totalChildrenDraft = rooms.reduce((s, r) => s + (Number(r.childrenCount) || 0), 0);
  const totalGuestsDraft = totalAdultsDraft + totalChildrenDraft;

  const validateCurrentStep = (targetStep: 1 | 2 | 3 | 4): boolean => {
    setStepError(null);
    if (targetStep === 1) {
      if (!customerId) {
        setStepError('يرجى اختيار العميل أو وكالة الأسفار أولاً.');
        return false;
      }
      if (supplyType === 'CONTRACT' && !selectedContract) {
        setStepError('يرجى اختيار عقد توريد ساري المفعول أو التحويل إلى حجز عند الطلب (On-Request).');
        return false;
      }
      if (supplyType === 'ON_REQUEST' && (!effectiveHotelId || !effectiveSupplierId)) {
        setStepError('يرجى اختيار الفندق والمورد عند إنشاء حجز عند الطلب.');
        return false;
      }
      if (!checkIn || !checkOut || nightsCount <= 0) {
        setStepError('تاريخ المغادرة يجب أن يكون بعد تاريخ الدخول بليلة واحدة على الأقل.');
        return false;
      }
      if (supplyType === 'CONTRACT' && selectedContract && selectedContract.status !== 'ACTIVE') {
        setStepError(
          `العقد (${selectedContract.contractNumber}) حالته الحالية (${selectedContract.status}) ولا يسمح بإنشاء حجوزات جديدة منه.`
        );
        return false;
      }
      if (supplyType === 'CONTRACT' && selectedContract && status !== 'REQUEST') {
        if (checkIn < selectedContract.startDate || checkOut > addDaysToIsoDate(selectedContract.endDate, 1)) {
          setStepError(
            `تواريخ الإقامة [${formatDate(checkIn)}, ${formatDate(checkOut)}) تقع خارج فترة سريان العقد (${formatDate(selectedContract.startDate)} – ${formatDate(selectedContract.endDate)}).`
          );
          return false;
        }
        const ctaRule = selectedContract.dateRules.find(
          (r) => r.closedToArrival && checkIn >= r.startDate && checkIn <= r.endDate
        );
        if (ctaRule) {
          setStepError(
            `إغلاق الوصول (Closed to Arrival): العقد (${selectedContract.contractNumber}) يمنع تسجيل الدخول في تاريخ ${formatDate(checkIn)}${ctaRule.notes ? ` (${ctaRule.notes})` : ''}.`
          );
          return false;
        }
      }
      return true;
    }

    if (targetStep === 2) {
      if (!step2Validation.valid) {
        setStepError(step2Validation.errorMessageAr ?? 'يرجى تصحيح توزيع الغرف والنزلاء.');
        return false;
      }
      if (supplyType === 'CONTRACT' && selectedContract && status !== 'REQUEST') {
        const invCheck = validateContractInventoryForStay({
          contract: selectedContract,
          roomRequests: rooms.map((r) => ({
            roomTypeId: r.roomTypeId,
            roomsCount: Number(r.roomsCount) || 1,
          })),
          checkIn,
          checkOut,
          existingReservations: snapshot.reservations,
          supplierRequests: snapshot.supplierRequests,
          manualLedger: snapshot.inventoryLedger,
          referenceTodayIso: getCurrentLocalIsoDate(),
        });
        if (!invCheck.valid) {
          setStepError(
            invCheck.reasonAr ??
              'تعذر التحقق من صلاحية العقد أو قيود الإتاحة للتواريخ المختارة.'
          );
          return false;
        }
      }
      return true;
    }

    if (targetStep === 3) {
      if (rooms.some((r) => Number(r.sellRatePerNight) <= 0)) {
        setStepError('يجب إدخال سعر بيع لليلة أكبر من صفر لكل سطر غرفة.');
        return false;
      }
      if (supplyType === 'ON_REQUEST' && rooms.some((r) => Number(r.buyRatePerNight) <= 0)) {
        setStepError('يجب إدخال تكلفة شراء تقديرية/ليلة أكبر من صفر لأسطر حجز عند الطلب.');
        return false;
      }
      if (!sellPricesIncludeTax && (appliedSellTaxPercent < 0 || appliedSellTaxPercent > 100)) {
        setStepError('نسبة الضريبة يجب أن تكون بين 0% و 100%.');
        return false;
      }
      if (additionalFeesAmount < 0 || extraServicesAmount < 0 || discountAmount < 0) {
        setStepError('الرسوم والخدمات والخصومات لا يمكن أن تكون قيماً سالبة.');
        return false;
      }
      if (recordInitialPayment) {
        if (!canRecordImmediatePayment) {
          setStepError('صلاحيتك الحالية لا تخول تسجيل دفعة مالية فورية مع الحجز.');
          return false;
        }
        if (Number(initialPayAmount) <= 0) {
          setStepError('مبلغ الدفعة الفورية يجب أن يكون أكبر من صفر أو قم بإلغاء تفعيل خيار الدفعة الفورية.');
          return false;
        }
        if (!initialPayAccountId) {
          setStepError(`لا يوجد صندوق أو حساب بنكي نشط بعملة ${effectiveCurrency} لتقييد الدفعة الفورية.`);
          return false;
        }
      }
      return true;
    }

    return true;
  };

  const handleNextStep = () => {
    if (!validateCurrentStep(step)) return;
    if (step < 4) {
      setStep((step + 1) as 1 | 2 | 3 | 4);
    }
  };

  const handlePrevStep = () => {
    setStepError(null);
    if (step > 1) {
      setStep((step - 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleConfirmCreate = async () => {
    if (isSubmitting) return;
    if (!livePreview.valid) {
      setStepError(livePreview.errorMessageAr ?? 'تعذر تأكيد الحجز بسبب خطأ في المعاينة.');
      return;
    }

    setIsSubmitting(true);
    setStepError(null);
    try {
      const res = await irmRepository.createCustomerReservation(createInput);
      if (!res.success || !res.reservation) {
        setStepError(res.messageAr);
        return;
      }

      const successMsg =
        recordInitialPayment && Number(initialPayAmount) > 0
          ? `تم إنشاء الحجز ${res.reservation.reservationNumber} (${res.reservation.totalRoomsCount} غرف / ${res.reservation.totalGuestsCount} نزلاء) وتقييد الدفعة الفورية ذرياً بنجاح`
          : `تم إنشاء الحجز ${res.reservation.reservationNumber} (${res.reservation.totalRoomsCount} غرف / ${res.reservation.totalGuestsCount} نزلاء) بنجاح`;

      toastBus.show(successMsg, 'success');
      onCreated(res.reservation, successMsg);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedCustomer = snapshot.customers.find((c) => c.id === customerId);
  const selectedSupplier = snapshot.suppliers.find((s) => s.id === effectiveSupplierId);

  return (
    <UnifiedModal
      open={open}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title="معالج إنشاء حجز فندقي متكامل (متعدد الغرف والنزلاء)"
      subtitle="دورة إنشاء ذرية تدعم غرفاً وأنواعاً متعددة وتوزيع البالغين والأطفال والضرائب الفعلية وفق العقد"
      maxWidth="3xl"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs cursor-pointer disabled:opacity-50"
            >
              إلغاء
            </button>
            {step > 1 && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handlePrevStep}
                data-testid="wizard-prev-btn"
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0F1D3A] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>الخطوة السابقة</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 4 ? (
              <button
                type="button"
                onClick={handleNextStep}
                data-testid="wizard-next-btn"
                className="px-5 py-2 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span>
                  التالي: {WIZARD_STEPS.find((s) => s.id === step + 1)?.shortAr}
                </span>
                <ArrowLeft className="w-3.5 h-3.5 text-[#C9A84C]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting || !livePreview.valid}
                onClick={handleConfirmCreate}
                data-testid="wizard-confirm-btn"
                className="px-5 py-2 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white font-bold text-xs inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#C9A84C]" />
                    <span>جاري حفظ الحجز وتخصيص المخزون...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-[#C9A84C]" />
                    <span>
                      {recordInitialPayment && initialPayAmount > 0
                        ? 'تأكيد إنشاء الحجز وتقييد الدفعة'
                        : 'تأكيد وإنشاء الحجز نهائياً'}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs" data-testid="create-reservation-wizard">
        {/* 4-Step Visual Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#FAF8F5] p-2.5 rounded-xl border border-slate-200">
          {WIZARD_STEPS.map((st) => {
            const isActive = step === st.id;
            const isDone = step > st.id;
            return (
              <button
                key={st.id}
                type="button"
                data-testid={`wizard-step-tab-${st.id}`}
                onClick={() => {
                  if (st.id < step) {
                    setStepError(null);
                    setStep(st.id);
                  } else if (st.id === step + 1 && validateCurrentStep(step)) {
                    setStep(st.id);
                  }
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-right transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0F1D3A] text-white border-[#0F1D3A] shadow-sm'
                    : isDone
                      ? 'bg-emerald-50 text-[#0D684E] border-emerald-200 hover:bg-emerald-100'
                      : 'bg-white text-slate-500 border-slate-200'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center font-mono text-[11px] font-bold ${
                    isActive
                      ? 'bg-[#C9A84C] text-[#0F1D3A]'
                      : isDone
                        ? 'bg-[#0D684E] text-white'
                        : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isDone ? '✓' : st.id}
                </span>
                <span className="font-bold text-[11px] leading-tight truncate">{st.labelAr}</span>
              </button>
            );
          })}
        </div>

        {/* Live Error Banner */}
        {stepError && (
          <div
            role="alert"
            data-testid="wizard-error-banner"
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <span>{stepError}</span>
          </div>
        )}

        {/* STEP 1: STAY & BOOKING BASICS */}
        {step === 1 && (
          <div className="space-y-4" data-testid="wizard-step-1">
            <div className="bg-[#FAF8F5] p-3.5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#6E1423]" />
                  <span>العميل ومصدر التوريد الفندقي</span>
                </span>
                <span className="text-[11px] text-slate-500">خطوة 1 من 4</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">
                      العميل / وكالة الأسفار <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={onRequestQuickCustomer}
                      className="text-[11px] font-bold text-[#0D684E] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>عميل/وكالة جديد</span>
                    </button>
                  </div>
                  <select
                    data-testid="wizard-customer-select"
                    value={customerId}
                    onChange={(e) => {
                      const prevC = snapshot.customers.find((c) => c.id === customerId);
                      const nextC = snapshot.customers.find((c) => c.id === e.target.value);
                      setCustomerId(e.target.value);
                      if (nextC?.type === 'INDIVIDUAL') {
                        setGuests((prev) =>
                          prev.map((g) =>
                            g.isLeadGuest && (!g.fullName.trim() || g.fullName === prevC?.fullName)
                              ? { ...g, fullName: nextC.fullName }
                              : g
                          )
                        );
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    {snapshot.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.type === 'TRAVEL_AGENCY' ? 'وكالة' : 'فردي'} — {c.preferredCurrency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    مصدر التوريد <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="wizard-supply-contract-btn"
                      onClick={() => handleSupplyTypeChange('CONTRACT')}
                      className={`px-3 py-2 rounded-lg border font-bold text-xs cursor-pointer transition-colors ${
                        supplyType === 'CONTRACT'
                          ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      من مخزون عقد (Contract)
                    </button>
                    <button
                      type="button"
                      data-testid="wizard-supply-onrequest-btn"
                      onClick={() => handleSupplyTypeChange('ON_REQUEST')}
                      className={`px-3 py-2 rounded-lg border font-bold text-xs cursor-pointer transition-colors ${
                        supplyType === 'ON_REQUEST'
                          ? 'bg-[#6E1423] text-white border-[#6E1423]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      عند الطلب (On-Request)
                    </button>
                  </div>
                </div>
              </div>

              {supplyType === 'CONTRACT' ? (
                <div className="space-y-2">
                  <label className="block font-semibold text-slate-700">
                    عقد التوريد الساري <span className="text-rose-500">*</span>
                  </label>
                  <select
                    data-testid="wizard-contract-select"
                    value={contractId}
                    onChange={(e) => handleSelectContract(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    {snapshot.contracts.map((c) => {
                      const h = snapshot.hotels.find((x) => x.id === c.hotelId);
                      const s = snapshot.suppliers.find((x) => x.id === c.supplierId);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.contractNumber} — {h?.nameAr ?? c.hotelId} ({s?.tradeName ?? c.supplierId}) | {c.currency} | {formatDate(c.startDate)} → {formatDate(c.endDate)} [{c.status}]
                        </option>
                      );
                    })}
                  </select>
                  {selectedContract && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] bg-white p-2.5 rounded-lg border border-slate-200">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[#0F1D3A] font-semibold">
                        الفندق: {selectedHotel?.nameAr}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                        المورد: {selectedSupplier?.tradeName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#0D684E] font-mono font-bold">
                        العملة: {selectedContract.currency}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 font-semibold">
                        {selectedContract.taxIncluded
                          ? 'العقد شامل الضريبة'
                          : `العقد غير شامل الضريبة (+${selectedContract.taxPercent}%)`}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                        نسخة العقد: v{selectedContract.version ?? 1}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">
                        الفندق <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={onRequestQuickHotel}
                        className="text-[11px] font-bold text-[#0D684E] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>فندق جديد</span>
                      </button>
                    </div>
                    <select
                      data-testid="wizard-hotel-select"
                      value={hotelId}
                      onChange={(e) => handleSelectOnRequestHotel(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      {snapshot.hotels.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.nameAr} ({h.city})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">
                        المورد <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={onRequestQuickSupplier}
                        className="text-[11px] font-bold text-[#0D684E] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>مورد جديد</span>
                      </button>
                    </div>
                    <select
                      data-testid="wizard-supplier-select"
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    >
                      {snapshot.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.tradeName} ({s.defaultCurrency})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      عملة الحجز <span className="text-rose-500">*</span>
                    </label>
                    <select
                      data-testid="wizard-currency-select"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono font-bold"
                    >
                      <option value="SAR">SAR — ريال سعودي</option>
                      <option value="MAD">MAD — درهم مغربي</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#0D684E]" />
                  <span>تواريخ الإقامة [Check-in, Check-out) وحالة الحجز</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 7].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        const nextOut = addDaysIso(checkIn, n);
                        setCheckOut(nextOut);
                        refreshContractRoomBuyRates(checkIn, nextOut);
                      }}
                      className={`px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                        nightsCount === n
                          ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                          : 'bg-[#FAF8F5] text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {n} {n === 1 ? 'ليلة' : n === 2 ? 'ليلتان' : 'ليالٍ'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    تاريخ الدخول (Check-in) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    data-testid="wizard-checkin-input"
                    value={checkIn}
                    onChange={(e) => {
                      const nextIn = e.target.value;
                      setCheckIn(nextIn);
                      let resolvedOut = checkOut;
                      if (nextIn && checkOut && checkOut <= nextIn) {
                        resolvedOut = addDaysIso(nextIn, 1);
                        setCheckOut(resolvedOut);
                      }
                      refreshContractRoomBuyRates(nextIn, resolvedOut);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    تاريخ المغادرة (Check-out) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    data-testid="wizard-checkout-input"
                    value={checkOut}
                    onChange={(e) => {
                      const nextOut = e.target.value;
                      setCheckOut(nextOut);
                      refreshContractRoomBuyRates(checkIn, nextOut);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-600 font-semibold">عدد الليالي الفعلي</span>
                    <span className="font-mono font-bold text-base text-[#0F1D3A]">
                      {nightsCount > 0 ? nightsCount : 0}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">حالة الحجز الابتدائية</label>
                  <select
                    data-testid="wizard-status-select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as BookingStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="CONFIRMED">مؤكد (CONFIRMED)</option>
                    <option value="TENTATIVE">مؤقت بمهلة (TENTATIVE)</option>
                    <option value="REQUEST">طلب حجز (REQUEST)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    رقم تأكيد الفندق / المورد (HCN)
                  </label>
                  <input
                    type="text"
                    data-testid="wizard-hcn-input"
                    value={supplierConfirmationNumber}
                    onChange={(e) => setSupplierConfirmationNumber(e.target.value)}
                    placeholder="اختياري (مثال: HCN-2026-901)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ملاحظات تشغيلية</label>
                  <input
                    type="text"
                    data-testid="wizard-notes-input"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="إطلالة، غرف متجاورة، وصول مبكر..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: MULTI-ROOM & MULTI-GUEST DISTRIBUTION */}
        {step === 2 && (
          <div className="space-y-4" data-testid="wizard-step-2">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-[#0F1D3A] text-white p-3 rounded-xl">
              <div>
                <div className="text-[10px] text-slate-300">إجمالي الغرف</div>
                <div className="font-mono font-bold text-sm text-[#C9A84C]" data-testid="wizard-total-rooms">
                  {totalRoomsDraft} غرفة ({rooms.length} {rooms.length === 1 ? 'سطر' : 'أسطر'})
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-300">الليالي</div>
                <div className="font-mono font-bold text-sm">{nightsCount} ليلة</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-300">غرف × ليالٍ</div>
                <div className="font-mono font-bold text-sm text-emerald-300">
                  {totalRoomsDraft * Math.max(0, nightsCount)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-300">توزيع الإشغال المتوقع</div>
                <div className="font-mono font-bold text-sm">
                  {totalAdultsDraft} بالغ + {totalChildrenDraft} طفل
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-300">النزلاء المسمّون</div>
                <div className="font-mono font-bold text-sm" data-testid="wizard-total-guests">
                  {guests.length} مسمّى ({totalRoomsDraft} غرف)
                </div>
              </div>
            </div>

            <div className="bg-[#FAF8F5] p-3.5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <BedDouble className="w-4 h-4 text-[#6E1423]" />
                  <span>أسطر الغرف وأنواعها ({rooms.length})</span>
                </span>
                <button
                  type="button"
                  data-testid="wizard-add-room-btn"
                  onClick={handleAddRoomLine}
                  className="px-3 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة سطر غرفة / نوع آخر</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {rooms.map((rm, idx) => (
                  <div
                    key={rm.uid}
                    data-testid={`wizard-room-line-${idx}`}
                    className="bg-white p-3 rounded-xl border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F1D3A] text-xs">
                        سطر الغرفة #{idx + 1}
                      </span>
                      {rooms.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRoomLine(rm.uid)}
                          className="text-rose-600 hover:text-rose-800 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف السطر</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          نوع الغرفة <span className="text-rose-500">*</span>
                        </label>
                        <select
                          data-testid={`wizard-room-type-${idx}`}
                          value={rm.roomTypeId}
                          onChange={(e) => handleUpdateRoomLine(rm.uid, { roomTypeId: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-xs"
                        >
                          {availableRoomOptions.map((opt) => (
                            <option key={opt.roomTypeId} value={opt.roomTypeId}>
                              {opt.roomTypeNameAr} (سعة {opt.occupancy}{opt.extraBedAllowed ? '+1' : ''})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          عدد الغرف
                        </label>
                        <input
                          type="number"
                          min={1}
                          data-testid={`wizard-room-count-${idx}`}
                          value={rm.roomsCount}
                          onChange={(e) =>
                            handleUpdateRoomLine(rm.uid, { roomsCount: Math.max(1, Number(e.target.value) || 1) })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-center"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          البالغون (متوقع)
                        </label>
                        <input
                          type="number"
                          min={0}
                          data-testid={`wizard-room-adults-${idx}`}
                          value={rm.adultsCount}
                          onChange={(e) =>
                            handleUpdateRoomLine(rm.uid, { adultsCount: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-center"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          الأطفال
                        </label>
                        <input
                          type="number"
                          min={0}
                          data-testid={`wizard-room-children-${idx}`}
                          value={rm.childrenCount}
                          onChange={(e) =>
                            handleUpdateRoomLine(rm.uid, { childrenCount: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-center"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          خطة الوجبات
                        </label>
                        <select
                          data-testid={`wizard-room-meal-${idx}`}
                          value={rm.mealPlan}
                          onChange={(e) => handleUpdateRoomLine(rm.uid, { mealPlan: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white text-[11px]"
                        >
                          {!MEAL_PLAN_OPTIONS.includes(rm.mealPlan) && (
                            <option value={rm.mealPlan}>{rm.mealPlan}</option>
                          )}
                          {MEAL_PLAN_OPTIONS.map((mp) => (
                            <option key={mp} value={mp}>
                              {mp}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <span className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#0D684E]" />
                    <span>قائمة النزلاء والمرافقين ({guests.length} مسمّى لـ {totalRoomsDraft} غرف)</span>
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    يكفي إدخال اسم النزيل الرئيسي البالغ (Lead Guest) فقط لإنشاء حجز من أي عدد غرف؛ إضافة المرافقين أو استكمال قائمة التسكين متاحة الآن أو بعد الإنشاء.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="wizard-add-adult-guest-btn"
                    onClick={() => handleAddGuest('ADULT')}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة بالغ</span>
                  </button>
                  <button
                    type="button"
                    data-testid="wizard-add-child-guest-btn"
                    onClick={() => handleAddGuest('CHILD')}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة طفل</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {guests.map((g, idx) => (
                  <div
                    key={g.uid}
                    data-testid={`wizard-guest-row-${idx}`}
                    className={`p-2.5 rounded-xl border space-y-2 ${
                      g.isLeadGuest
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-[#FAF8F5] border-slate-200'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          اسم النزيل {g.isLeadGuest ? '(النزيل الرئيسي *)' : `#${idx + 1}`}
                        </label>
                        <input
                          type="text"
                          data-testid={`wizard-guest-name-${idx}`}
                          value={g.fullName}
                          onChange={(e) => handleUpdateGuest(g.uid, { fullName: e.target.value })}
                          placeholder="الاسم الكامل للنزيل"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">الفئة</label>
                        <select
                          data-testid={`wizard-guest-type-${idx}`}
                          value={g.guestType}
                          onChange={(e) =>
                            handleUpdateGuest(g.uid, { guestType: e.target.value as ReservationGuestType })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="ADULT">بالغ (ADULT)</option>
                          <option value="CHILD" disabled={g.isLeadGuest}>
                            طفل (CHILD)
                          </option>
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          الغرفة المخصصة
                        </label>
                        <select
                          data-testid={`wizard-guest-room-${idx}`}
                          value={g.roomLineUid}
                          onChange={(e) => handleUpdateGuest(g.uid, { roomLineUid: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        >
                          {rooms.map((rm, rIdx) => (
                            <option key={rm.uid} value={rm.uid}>
                              #{rIdx + 1} {rm.roomTypeNameAr} ({rm.roomsCount}×)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-3 flex items-center justify-end gap-1.5 pt-3 sm:pt-4">
                        <button
                          type="button"
                          onClick={() => handleSetLeadGuest(g.uid)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer border ${
                            g.isLeadGuest
                              ? 'bg-[#0D684E] text-white border-[#0D684E]'
                              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                          }`}
                          title="تعيين كنزيل رئيسي"
                        >
                          <UserCheck className="w-3 h-3" />
                          <span>{g.isLeadGuest ? 'رئيسي' : 'تعيين رئيسي'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateGuest(g.uid, { showOptionalFields: !g.showOptionalFields })
                          }
                          className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          {g.showOptionalFields ? 'إخفاء' : '+ بيانات اختيارية'}
                        </button>
                        {guests.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveGuest(g.uid)}
                            className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="حذف النزيل"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {g.showOptionalFields && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1.5 border-t border-slate-200/70">
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            تاريخ الميلاد (اختياري)
                          </label>
                          <input
                            type="date"
                            value={g.dateOfBirth}
                            onChange={(e) => handleUpdateGuest(g.uid, { dateOfBirth: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            رقم الجواز / الهوية (اختياري)
                          </label>
                          <input
                            type="text"
                            value={g.documentNumber}
                            onChange={(e) => handleUpdateGuest(g.uid, { documentNumber: e.target.value })}
                            placeholder="رقم الوثيقة"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 mb-0.5">
                            الجنسية (اختياري)
                          </label>
                          <input
                            type="text"
                            value={g.nationality}
                            onChange={(e) => handleUpdateGuest(g.uid, { nationality: e.target.value })}
                            placeholder="مثال: مغربية / سعودية"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {!step2Validation.valid && (
                <div
                  role="alert"
                  data-testid="wizard-step2-blocking-error"
                  className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-2 text-[11px]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  <span>{step2Validation.errorMessageAr}</span>
                </div>
              )}

              {step2Validation.valid && step2Validation.warningsAr.length > 0 && (
                <div
                  data-testid="wizard-step2-incomplete-info"
                  className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2 text-[11px]"
                >
                  <Info className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
                  <div className="space-y-0.5">
                    {step2Validation.warningsAr.map((w, wIdx) => (
                      <div key={wIdx}>{w}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: PRICING, TAXES, FEES, DISCOUNTS & MEAL PLANS */}
        {step === 3 && (
          <div className="space-y-4" data-testid="wizard-step-3">
            <div className="bg-[#FAF8F5] p-3.5 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-[#6E1423]" />
                  <span>تسعير الغرف وخطة الوجبات ({effectiveCurrency})</span>
                </span>
                <span className="text-[11px] font-semibold text-slate-600">
                  {supplyType === 'CONTRACT'
                    ? 'تكلفة الشراء محسوبة تلقائياً ليلة بليلة من العقد (شامل سياسة ضريبة العقد)'
                    : 'أدخل تكلفة الشراء التقديرية وسعر البيع لكل سطر غرفة'}
                </span>
              </div>

              <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                    <tr>
                      <th className="px-3 py-2">الغرفة</th>
                      <th className="px-3 py-2">الوجبات</th>
                      <th className="px-3 py-2">غرف×ليالٍ</th>
                      <th className="px-3 py-2">الشراء / ليلة</th>
                      <th className="px-3 py-2">البيع / ليلة</th>
                      <th className="px-3 py-2">إجمالي البيع</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rooms.map((rm, idx) => {
                      const computedLine = livePreview.computedRooms[idx];
                      const effectiveBuy =
                        supplyType === 'CONTRACT' && selectedContract
                          ? calculateContractStayNightlyRates({
                              contract: selectedContract,
                              roomTypeId: rm.roomTypeId,
                              roomsCount: rm.roomsCount,
                              checkIn,
                              checkOut,
                              mealPlan: rm.mealPlan,
                            }).averageBuyRatePerNight
                          : rm.buyRatePerNight;
                      return (
                        <tr key={rm.uid}>
                          <td className="px-3 py-2 font-semibold text-[#0F1D3A]">
                            <div>{rm.roomTypeNameAr}</div>
                            <div className="text-[10px] text-slate-500">
                              {rm.adultsCount} بالغ{rm.childrenCount > 0 ? ` + ${rm.childrenCount} طفل` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={rm.mealPlan}
                              onChange={(e) => handleUpdateRoomLine(rm.uid, { mealPlan: e.target.value })}
                              className="rounded border border-slate-300 px-2 py-1 text-[11px] bg-white"
                            >
                              {!MEAL_PLAN_OPTIONS.includes(rm.mealPlan) && (
                                <option value={rm.mealPlan}>{rm.mealPlan}</option>
                              )}
                              {MEAL_PLAN_OPTIONS.map((mp) => (
                                <option key={mp} value={mp}>
                                  {mp}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 font-mono font-bold">
                            {rm.roomsCount}×{nightsCount}
                          </td>
                          <td className="px-3 py-2">
                            {supplyType === 'CONTRACT' ? (
                              <span className="font-mono font-bold text-slate-700">
                                {formatMoney(effectiveBuy, effectiveCurrency)}
                              </span>
                            ) : (
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                data-testid={`wizard-buy-rate-${idx}`}
                                value={rm.buyRatePerNight}
                                onChange={(e) =>
                                  handleUpdateRoomLine(rm.uid, {
                                    buyRatePerNight: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-24 rounded-lg border border-slate-300 px-2 py-1 font-mono font-bold"
                              />
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              data-testid={`wizard-sell-rate-${idx}`}
                              value={rm.sellRatePerNight}
                              onChange={(e) =>
                                handleUpdateRoomLine(rm.uid, {
                                  sellRatePerNight: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-28 rounded-lg border border-slate-300 px-2 py-1 font-mono font-bold text-[#0D684E]"
                            />
                          </td>
                          <td className="px-3 py-2 font-mono font-bold text-[#0F1D3A]">
                            {formatMoney(
                              computedLine?.totalSellAmount ??
                                rm.sellRatePerNight * rm.roomsCount * Math.max(0, nightsCount),
                              effectiveCurrency
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="font-bold text-[#0F1D3A]">الضرائب والرسوم والخصومات الفعلية</span>
                {selectedContract && (
                  <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                    سياسة العقد: {selectedContract.taxIncluded ? 'شامل الضريبة' : `غير شامل (+${selectedContract.taxPercent}%)`}
                  </span>
                )}
              </div>

              {selectedContract && !sellPricesIncludeTax && selectedContract.taxIncluded && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                  <span>تنبيه منع الازدواج الضريبي: أسعار العقد شاملة للضريبة ({selectedContract.taxPercent}%). تأكد من عدم إضافة نفس النسبة مرة أخرى.</span>
                </div>
              )}

              {/* Active Tax & Fee Rules Selector (from Tax Center P0-15) */}
              {(() => {
                const availableRules = (snapshot.taxAndFeeRules ?? []).filter(
                  (r) => r.isActive && r.currency === effectiveCurrency && r.applicableScope !== 'SUPPLY'
                );
                return (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2" data-testid="wizard-tax-rules-selector">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#0F1D3A]">
                        قواعد الضرائب والرسوم المعرّفة بعملة {effectiveCurrency} ({selectedTaxRuleIds.length} مفعّلة لهذا الحجز)
                      </span>
                      {selectedTaxRuleIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedTaxRuleIds([])}
                          className="text-rose-700 hover:underline font-semibold cursor-pointer"
                        >
                          إلغاء اختيار القواعد والعودة للنسبة المباشرة
                        </button>
                      )}
                    </div>
                    {availableRules.length === 0 ? (
                      <div className="text-[11px] text-slate-500">
                        لا توجد قواعد ضرائب أو رسوم نشطة بعملة {effectiveCurrency} حالياً — يمكنك استخدام النسبة المباشرة أدناه أو تعريف قواعد مخصصة في مركز الضرائب والحوكمة.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {availableRules.map((rule) => {
                          const checked = selectedTaxRuleIds.includes(rule.id);
                          return (
                            <label
                              key={rule.id}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 cursor-pointer ${
                                checked
                                  ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                data-testid={`wizard-tax-rule-checkbox-${rule.code}`}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedTaxRuleIds((prev) => [...prev, rule.id]);
                                  } else {
                                    setSelectedTaxRuleIds((prev) => prev.filter((id) => id !== rule.id));
                                  }
                                }}
                              />
                              <span>{rule.nameAr}</span>
                              <span className="font-mono opacity-80">
                                ({rule.calculationMethod === 'PERCENTAGE' ? `${rule.ratePercent}%` : formatMoney(rule.fixedAmount ?? 0, rule.currency)} · {rule.inclusive ? 'مضمن' : 'مضاف'})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 space-y-2">
                  <label className="block font-semibold text-slate-700">سياسة ضريبة سعر البيع</label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        data-testid="wizard-tax-inclusive-radio"
                        disabled={selectedTaxRuleIds.length > 0}
                        checked={sellPricesIncludeTax}
                        onChange={() => {
                          setSellPricesIncludeTax(true);
                          if (appliedSellTaxPercent === 0 && selectedContract && selectedContract.taxPercent > 0) {
                            setAppliedSellTaxPercent(selectedContract.taxPercent);
                          }
                        }}
                      />
                      <span>سعر البيع شامل الضريبة (استخراج عكسي)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        data-testid="wizard-tax-exclusive-radio"
                        disabled={selectedTaxRuleIds.length > 0}
                        checked={!sellPricesIncludeTax}
                        onChange={() => {
                          setSellPricesIncludeTax(false);
                          if (appliedSellTaxPercent === 0 && selectedContract && !selectedContract.taxIncluded) {
                            setAppliedSellTaxPercent(selectedContract.taxPercent || 0);
                          }
                        }}
                      />
                      <span>إضافة ضريبة بيع منفصلة</span>
                    </label>
                  </div>
                  {selectedTaxRuleIds.length === 0 && (
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        {sellPricesIncludeTax
                          ? 'نسبة الضريبة المضمنة في سعر البيع (للاستخراج العكسي %)'
                          : 'نسبة الضريبة المضافة على صافي البيع (%)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        data-testid="wizard-sell-tax-percent"
                        value={appliedSellTaxPercent}
                        onChange={(e) => setAppliedSellTaxPercent(Math.max(0, Number(e.target.value) || 0))}
                        className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono font-bold"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      رسوم إضافية ({effectiveCurrency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={selectedTaxRuleIds.length > 0}
                      data-testid="wizard-additional-fees"
                      value={additionalFeesAmount}
                      onChange={(e) => setAdditionalFeesAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      تصنيف الرسوم الإضافية
                    </label>
                    <select
                      disabled={selectedTaxRuleIds.length > 0}
                      value={additionalFeesClassification}
                      onChange={(e) =>
                        setAdditionalFeesClassification(e.target.value as TaxAndFeeBeneficiaryClassification)
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                    >
                      <option value="OTHER_PASS_THROUGH">رسوم عابرة (خارج ربح الوسيط)</option>
                      <option value="GOVERNMENT_PASS_THROUGH">رسوم عابرة للحكومة</option>
                      <option value="SUPPLIER_PASS_THROUGH">رسوم عابرة للمورد</option>
                      <option value="BROKER_REVENUE">إيراد خدمة للوسيط</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      خدمات إضافية ({effectiveCurrency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      data-testid="wizard-extra-services"
                      value={extraServicesAmount}
                      onChange={(e) => setExtraServicesAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      الخصم ({effectiveCurrency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      data-testid="wizard-discount-amount"
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-rose-700"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 font-mono tabular-nums">
                <div>
                  <div className="text-[10px] font-sans text-slate-500">أساسي الغرف</div>
                  <div className="font-bold text-[#0F1D3A]">
                    {formatMoney(livePreview.subtotalSellAmount, effectiveCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-slate-500">الصافي قبل الضريبة</div>
                  <div className="font-bold text-slate-800" data-testid="wizard-net-commercial-sell">
                    {formatMoney(livePreview.netCommercialSellAmount ?? livePreview.subtotalSellAmount, effectiveCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-slate-500">الضرائب والرسوم</div>
                  <div className="font-bold text-amber-800" data-testid="wizard-taxes-amount">
                    {formatMoney(livePreview.taxesAndFeesAmount, effectiveCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-slate-500">إجمالي البيع</div>
                  <div className="font-bold text-[#6E1423]" data-testid="wizard-total-sell">
                    {formatMoney(livePreview.totalSellAmount, effectiveCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-slate-500">تكلفة التوريد</div>
                  <div className="font-bold text-slate-700">
                    {formatMoney(livePreview.totalSupplyCost, effectiveCurrency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans text-slate-500">الربح الصافي المعزول</div>
                  <div
                    className={`font-bold ${
                      livePreview.expectedGrossProfit >= 0 ? 'text-[#0D684E]' : 'text-rose-700'
                    }`}
                  >
                    {formatMoney(livePreview.expectedGrossProfit, effectiveCurrency)}
                  </div>
                </div>
              </div>

              {/* Categorized Tax Lines Preview */}
              {(livePreview.taxBreakdown.lines?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-[11px] space-y-1" data-testid="wizard-tax-lines-breakdown">
                  <div className="font-bold text-[#0F1D3A]">تفصيل بنود الضرائب والرسوم المستخرجة/المضافة:</div>
                  {livePreview.taxBreakdown.lines!.map((ln) => (
                    <div key={ln.id} className="flex items-center justify-between gap-2 text-slate-700">
                      <span>
                        {ln.nameAr} ({ln.inclusive ? 'مضمن — استخراج عكسي' : 'مضاف'} · {ln.beneficiaryClassification === 'BROKER_REVENUE' ? 'إيراد وسيط' : 'عابرة'})
                      </span>
                      <span className="font-mono font-bold tabular-nums">{formatMoney(ln.computedAmount, effectiveCurrency)}</span>
                    </div>
                  ))}
                  {(livePreview.passThroughTaxesAndFeesAmount ?? 0) > 0 && (
                    <div className="text-[10px] text-slate-500 pt-1 border-t border-slate-100">
                      مبلغ عابر مُستبعد من أرباح الوسيط: <span className="font-mono font-bold">{formatMoney(livePreview.passThroughTaxesAndFeesAmount ?? 0, effectiveCurrency)}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="flex items-center gap-2 font-bold text-[#0F1D3A]">
                    <input
                      type="checkbox"
                      data-testid="wizard-initial-payment-checkbox"
                      disabled={!canRecordImmediatePayment}
                      checked={recordInitialPayment}
                      onChange={(e) => {
                        setRecordInitialPayment(e.target.checked);
                        if (e.target.checked && initialPayAmount <= 0) {
                          setInitialPayAmount(livePreview.totalSellAmount);
                        }
                      }}
                    />
                    <CreditCard className="w-4 h-4 text-[#0D684E]" />
                    <span>تسجيل دفعة فورية من العميل الآن (تُفحص ذرياً مع سقف الائتمان)</span>
                  </span>
                </label>

                {recordInitialPayment && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        المبلغ المستلم ({effectiveCurrency})
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="0.01"
                        data-testid="wizard-initial-payment-amount"
                        value={initialPayAmount}
                        onChange={(e) => setInitialPayAmount(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">الحساب المستلم</label>
                      <select
                        value={initialPayAccountId}
                        onChange={(e) => setInitialPayAccountId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                      >
                        {snapshot.financialAccounts
                          .filter((a) => a.currency === effectiveCurrency && a.isActive)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.nameAr}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">الطريقة والمرجع</label>
                      <div className="flex gap-1.5">
                        <select
                          value={initialPayMethod}
                          onChange={(e) => setInitialPayMethod(e.target.value as PaymentMethod)}
                          className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                        >
                          <option value="BANK_TRANSFER">حوالة</option>
                          <option value="CASH">نقداً</option>
                          <option value="CHEQUE">شيك</option>
                          <option value="CARD">بطاقة</option>
                          <option value="DEPOSIT">إيداع</option>
                        </select>
                        <input
                          type="text"
                          value={initialPayNotes}
                          onChange={(e) => setInitialPayNotes(e.target.value)}
                          placeholder="مرجع..."
                          className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: FINAL REVIEW, CREDIT CONTROL, INVENTORY IMPACT & ATOMIC CONFIRMATION */}
        {step === 4 && (
          <div className="space-y-4" data-testid="wizard-step-4">
            {/* Command 28 P1-C: Customer Credit Exposure & Override Governance Banner */}
            {livePreview.creditCheck && (() => {
              const cc = livePreview.creditCheck;
              const matchingOverrides = (snapshot.creditOverrideApprovals ?? []).filter(
                (a) =>
                  a.customerId === customerId &&
                  a.currency === effectiveCurrency &&
                  a.operationType === 'CREATE_RESERVATION' &&
                  a.status === 'APPROVED'
              );
              return (
                <div
                  data-testid="wizard-credit-exposure-banner"
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    cc.allowed
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5">
                      <ShieldCheck className={`w-4 h-4 ${cc.allowed ? 'text-[#0D684E]' : 'text-[#6E1423]'}`} />
                      <span>الرقابة الائتمانية للعميل ({effectiveCurrency})</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-300 text-[11px] font-bold">
                      {getCreditStatusLabelAr(cc.statusAfter)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums text-[11px]">
                    <div className="p-2 rounded-lg bg-white border border-slate-200">
                      <span className="font-sans text-slate-500 block">الحد الائتماني</span>
                      <strong>{formatMoney(cc.creditLimit, effectiveCurrency)}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-slate-200">
                      <span className="font-sans text-slate-500 block">المكشوف الحالي</span>
                      <strong>{formatMoney(cc.currentUsedCredit, effectiveCurrency)}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-slate-200">
                      <span className="font-sans text-slate-500 block">الالتزام الصافي للحجز</span>
                      <strong>{formatMoney(cc.additionalObligationAmount, effectiveCurrency)}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-slate-200">
                      <span className="font-sans text-slate-500 block">
                        {cc.projectedExcessAmount > 0 ? 'تجاوز الحد بعد الحجز' : 'المتاح بعد الحجز'}
                      </span>
                      <strong className={cc.projectedExcessAmount > 0 ? 'text-rose-700' : 'text-[#0D684E]'}>
                        {cc.projectedExcessAmount > 0
                          ? formatMoney(cc.projectedExcessAmount, effectiveCurrency)
                          : formatMoney(cc.remainingCreditAfter, effectiveCurrency)}
                      </strong>
                    </div>
                  </div>

                  <p className="text-[11px] font-semibold">{cc.messageAr}</p>

                  {(!cc.allowed || matchingOverrides.length > 0) && (
                    <div className="pt-2 border-t border-slate-200/80 space-y-2">
                      {matchingOverrides.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-bold mb-1">
                            استخدام موافقة تجاوز ائتماني معتمدة ({effectiveCurrency}):
                          </label>
                          <select
                            data-testid="wizard-credit-override-select"
                            value={creditOverrideApprovalId}
                            onChange={(e) => setCreditOverrideApprovalId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="">بدون موافقة تجاوز</option>
                            {matchingOverrides.map((ov) => (
                              <option key={ov.id} value={ov.id}>
                                {ov.referenceNumber || ov.id} — يغطي التزام حتى {formatMoney(ov.requestedObligationAmount, ov.currency)} (اعتماد: {ov.reviewedByUserName})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {!cc.allowed && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            data-testid="wizard-override-reason-input"
                            value={overrideReasonDraft}
                            onChange={(e) => setOverrideReasonDraft(e.target.value)}
                            placeholder="سبب طلب الموافقة على تجاوز الحد الائتماني..."
                            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            data-testid="wizard-request-override-btn"
                            onClick={async () => {
                              setOverrideRequestFeedback(null);
                              if (!overrideReasonDraft.trim()) {
                                setOverrideRequestFeedback({
                                  ok: false,
                                  text: 'يرجى كتابة سبب مبرر لطلب الموافقة الائتمانية.',
                                });
                                return;
                              }
                              const res = await irmRepository.requestCreditOverride({
                                customerId,
                                currency: effectiveCurrency,
                                operationType: 'CREATE_RESERVATION',
                                requestedObligationAmount: cc.additionalObligationAmount,
                                reason: overrideReasonDraft.trim(),
                                idempotencyKey: `IDEM-UI-REQ-OV-${customerId}-${Date.now()}`,
                              });
                              setOverrideRequestFeedback({ ok: res.success, text: res.messageAr });
                              if (res.success) {
                                setOverrideReasonDraft('');
                                toastBus.show(res.messageAr, 'success');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer"
                          >
                            إرسال طلب موافقة تجاوز ائتماني
                          </button>
                        </div>
                      )}

                      {overrideRequestFeedback && (
                        <div
                          className={`p-2 rounded-lg text-[11px] font-semibold ${
                            overrideRequestFeedback.ok
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'bg-rose-100 text-rose-900 border border-rose-300'
                          }`}
                        >
                          {overrideRequestFeedback.text}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {!livePreview.valid ? (
              <div
                role="alert"
                data-testid="wizard-preview-blocked"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <div className="font-bold">لا يمكن تأكيد الحجز حالياً — يرجى معالجة التعارض التالي:</div>
                  <div className="mt-1">{livePreview.errorMessageAr}</div>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0D684E] flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>جميع فحوصات الإشغال والمخزون الليلي وسعر الصرف والضرائب والرقابة الائتمانية مكتملة وجاهزة للتنفيذ الذري.</span>
              </div>
            )}

            {livePreview.warningsAr.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1 text-[11px]">
                {livePreview.warningsAr.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#FAF8F5] p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                <div className="font-bold text-[#0F1D3A] border-b border-slate-200 pb-1.5">
                  ملخص الإقامة والتوريد
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">العميل:</span>
                  <span className="font-bold text-[#0F1D3A]">{selectedCustomer?.fullName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">الفندق:</span>
                  <span className="font-bold">{selectedHotel?.nameAr}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">المورد:</span>
                  <span className="font-semibold">{selectedSupplier?.tradeName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">مصدر التوريد:</span>
                  <span className="font-bold text-[#6E1423]">
                    {supplyType === 'CONTRACT'
                      ? `عقد ${selectedContract?.contractNumber}`
                      : 'عند الطلب (On-Request)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">الفترة:</span>
                  <span className="font-mono font-bold">
                    {formatDate(checkIn)} ← {formatDate(checkOut)} ({livePreview.nightsCount} ليالٍ)
                  </span>
                </div>
              </div>

              <div className="bg-[#FAF8F5] p-3.5 rounded-xl border border-slate-200 space-y-1.5 font-mono tabular-nums">
                <div className="font-sans font-bold text-[#0F1D3A] border-b border-slate-200 pb-1.5">
                  الملخص المالي والربحية ({effectiveCurrency})
                </div>
                <div className="flex justify-between text-xs">
                  <span className="font-sans text-slate-500">إجمالي الغرف الأساسي:</span>
                  <span>{formatMoney(livePreview.subtotalSellAmount, effectiveCurrency)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="font-sans text-slate-500">صافي الإيراد قبل الضرائب:</span>
                  <span>{formatMoney(livePreview.netCommercialSellAmount ?? livePreview.subtotalSellAmount, effectiveCurrency)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="font-sans text-slate-500">
                    الضرائب والرسوم ({livePreview.taxBreakdown.sellPricesIncludeTax ? `مضمن ${livePreview.taxBreakdown.appliedSellTaxPercent}%` : `+${livePreview.taxBreakdown.appliedSellTaxPercent}%`}):
                  </span>
                  <span>{formatMoney(livePreview.taxesAndFeesAmount, effectiveCurrency)}</span>
                </div>
                {(livePreview.passThroughTaxesAndFeesAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-[11px] text-amber-800">
                    <span className="font-sans">ضرائب عابرة (لا تدخل بالربح):</span>
                    <span>{formatMoney(livePreview.passThroughTaxesAndFeesAmount ?? 0, effectiveCurrency)}</span>
                  </div>
                )}
                {livePreview.extraServicesAmount > 0 && (
                  <div className="flex justify-between text-xs">
                    <span className="font-sans text-slate-500">خدمات إضافية:</span>
                    <span>{formatMoney(livePreview.extraServicesAmount, effectiveCurrency)}</span>
                  </div>
                )}
                {livePreview.discountAmount > 0 && (
                  <div className="flex justify-between text-xs text-rose-700">
                    <span className="font-sans">الخصم المعتمد:</span>
                    <span>- {formatMoney(livePreview.discountAmount, effectiveCurrency)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm text-[#6E1423] border-t border-slate-200 pt-1">
                  <span className="font-sans">إجمالي البيع النهائي:</span>
                  <span data-testid="wizard-review-total-sell">
                    {formatMoney(livePreview.totalSellAmount, effectiveCurrency)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span className="font-sans">تكلفة التوريد:</span>
                  <span>{formatMoney(livePreview.totalSupplyCost, effectiveCurrency)}</span>
                </div>
                <div className="flex justify-between font-bold text-xs text-[#0D684E]">
                  <span className="font-sans">الربح المتوقع:</span>
                  <span>{formatMoney(livePreview.expectedGrossProfit, effectiveCurrency)}</span>
                </div>
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2">
              <div className="font-bold text-[#0F1D3A] flex flex-wrap items-center justify-between gap-2">
                <span>
                  توزيع الغرف والنزلاء ({livePreview.totalRoomsCount} غرفة — {livePreview.totalRoomNights} ليلة-غرفة — {livePreview.normalizedGuests.length} نزيل مسمّى)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] border ${
                    livePreview.normalizedGuests.length >= livePreview.totalRoomsCount &&
                    livePreview.normalizedGuests.length >= livePreview.totalGuestsCount
                      ? 'bg-emerald-50 text-[#0D684E] border-emerald-200'
                      : 'bg-amber-50 text-amber-900 border-amber-200'
                  }`}
                >
                  {livePreview.normalizedGuests.length >= livePreview.totalRoomsCount &&
                  livePreview.normalizedGuests.length >= livePreview.totalGuestsCount
                    ? 'قائمة النزلاء مكتملة'
                    : livePreview.normalizedGuests.length <= 1 && livePreview.totalRoomsCount > 1
                      ? 'نزيل رئيسي فقط — بانتظار استكمال الأسماء'
                      : 'قائمة نزلاء جزئية — قابلة للاستكمال لاحقاً'}
                </span>
              </div>
              <div className="space-y-2">
                {livePreview.computedRooms.map((rm) => {
                  const rmGuests = livePreview.normalizedGuests.filter((g) => g.roomLineId === rm.id);
                  return (
                    <div key={rm.id} className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#0F1D3A]">
                        <span>
                          {rm.roomsCount}× {rm.roomTypeNameAr} ({rm.mealPlan})
                        </span>
                        <span className="font-mono text-[11px] text-slate-600">
                          {rm.adultsCount} بالغ + {rm.childrenCount} طفل | {formatMoney(rm.totalSellAmount, effectiveCurrency)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {rmGuests.length > 0 ? (
                          rmGuests.map((g) => (
                            <span
                              key={g.id}
                              className={`px-2 py-0.5 rounded-full text-[11px] border ${
                                g.isLeadGuest
                                  ? 'bg-emerald-50 text-[#0D684E] border-emerald-200 font-bold'
                                  : g.guestType === 'CHILD'
                                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                                    : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              {g.fullName}
                              {g.isLeadGuest ? ' (رئيسي)' : ''}
                              {g.guestType === 'CHILD' ? ' [طفل]' : ''}
                              {g.documentNumber ? ` · ${g.documentNumber}` : ''}
                            </span>
                          ))
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] bg-amber-50 text-amber-800 border border-amber-200">
                            بانتظار تعيين أسماء النزلاء لاحقاً
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2">
              <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#0D684E]" />
                <span>الأثر المخزني على العقد</span>
              </div>
              <p className="text-[11px] text-slate-600">{livePreview.inventorySummaryAr}</p>
              {livePreview.inventoryImpact.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-right text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-2.5 py-1.5">نوع الغرفة</th>
                        <th className="px-2.5 py-1.5">المطلوب</th>
                        <th className="px-2.5 py-1.5">أدنى متاح قبل الحجز</th>
                        <th className="px-2.5 py-1.5">المتبقي بعد الحجز</th>
                        <th className="px-2.5 py-1.5">غرف × ليالٍ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                      {livePreview.inventoryImpact.map((imp) => (
                        <tr key={imp.roomTypeId}>
                          <td className="px-2.5 py-1.5 font-sans font-semibold">{imp.roomTypeNameAr}</td>
                          <td className="px-2.5 py-1.5 font-bold text-[#6E1423]">{imp.requestedRoomsCount}</td>
                          <td className="px-2.5 py-1.5">{imp.minAvailableBefore}</td>
                          <td className="px-2.5 py-1.5 font-bold text-[#0D684E]">{imp.minAvailableAfter}</td>
                          <td className="px-2.5 py-1.5">{imp.totalRoomNights}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </UnifiedModal>
  );
};
