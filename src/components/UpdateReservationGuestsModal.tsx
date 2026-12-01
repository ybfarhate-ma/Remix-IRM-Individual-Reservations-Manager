import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BedDouble,
  Info,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  CreateReservationGuestInput,
  CreateReservationRoomInput,
  CustomerReservation,
  ReservationGuestType,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { validateReservationOccupancyAndGuestsPure } from '../services/irmEngine';
import { formatDate, formatMoney } from '../utils/formatDate';
import { toastBus, UnifiedModal } from '../utils/irmUiHelpers';

interface EditableGuestRow {
  uid: string;
  fullName: string;
  guestType: ReservationGuestType;
  isLeadGuest: boolean;
  roomLineId: string;
  dateOfBirth: string;
  documentNumber: string;
  nationality: string;
  showOptionalFields: boolean;
}

interface UpdateReservationGuestsModalProps {
  open: boolean;
  onClose: () => void;
  reservation: CustomerReservation | null;
  snapshot: IrmDatabaseSnapshot;
  onUpdated?: (updatedReservation: CustomerReservation, messageAr: string) => void;
}

let guestDraftSeq = 1;
function nextGuestUid(): string {
  guestDraftSeq += 1;
  return `GST-EDIT-${Date.now()}-${guestDraftSeq}`;
}

export const UpdateReservationGuestsModal: React.FC<UpdateReservationGuestsModalProps> = ({
  open,
  onClose,
  reservation,
  snapshot,
  onUpdated,
}) => {
  const [guests, setGuests] = useState<EditableGuestRow[]>([]);
  const [reason, setReason] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const attemptIdempotencyKeyRef = useRef<string>('');
  const expectedVersionRef = useRef<number>(1);

  useEffect(() => {
    if (!open || !reservation) return;
    setSubmitError(null);
    setIsSubmitting(false);
    setReason('');
    expectedVersionRef.current = reservation.version ?? 1;
    attemptIdempotencyKeyRef.current = `IDEMP-UI-GUESTS-${reservation.id}-v${reservation.version ?? 1}-${Date.now()}`;

    const defaultRoomId = reservation.rooms[0]?.id ?? 'RMR-1';
    const existingStructured = Array.isArray(reservation.guests) ? reservation.guests : [];

    if (existingStructured.length > 0) {
      setGuests(
        existingStructured.map((g) => ({
          uid: g.id || nextGuestUid(),
          fullName: g.fullName,
          guestType: g.guestType,
          isLeadGuest: g.isLeadGuest,
          roomLineId:
            reservation.rooms.some((r) => r.id === g.roomLineId) ? g.roomLineId : defaultRoomId,
          dateOfBirth: g.dateOfBirth ?? '',
          documentNumber: g.documentNumber ?? '',
          nationality: g.nationality ?? '',
          showOptionalFields: Boolean(g.dateOfBirth || g.documentNumber || g.nationality),
        }))
      );
      return;
    }

    const fallbackRows: EditableGuestRow[] = [];
    reservation.rooms.forEach((rm, idx) => {
      const names = (rm.guestNames ?? []).map((n) => n.trim()).filter(Boolean);
      names.forEach((nm, nIdx) => {
        fallbackRows.push({
          uid: `${rm.id}-G-${nIdx + 1}`,
          fullName: nm,
          guestType: rm.adultsCount > 0 && nIdx >= rm.adultsCount ? 'CHILD' : 'ADULT',
          isLeadGuest: idx === 0 && nIdx === 0 && nm === reservation.leadGuestName,
          roomLineId: rm.id,
          dateOfBirth: '',
          documentNumber: '',
          nationality: '',
          showOptionalFields: false,
        });
      });
    });

    if (fallbackRows.length === 0) {
      fallbackRows.push({
        uid: nextGuestUid(),
        fullName: reservation.leadGuestName || '',
        guestType: 'ADULT',
        isLeadGuest: true,
        roomLineId: defaultRoomId,
        dateOfBirth: '',
        documentNumber: '',
        nationality: '',
        showOptionalFields: false,
      });
    } else if (!fallbackRows.some((g) => g.isLeadGuest)) {
      const matchIdx = fallbackRows.findIndex(
        (g) => g.fullName === reservation.leadGuestName && g.guestType === 'ADULT'
      );
      if (matchIdx >= 0) {
        fallbackRows[matchIdx].isLeadGuest = true;
      } else {
        fallbackRows[0].isLeadGuest = true;
        fallbackRows[0].guestType = 'ADULT';
      }
    }

    setGuests(fallbackRows);
  }, [open, reservation?.id, reservation?.version]);

  const hotel = useMemo(
    () => (reservation ? snapshot.hotels.find((h) => h.id === reservation.hotelId) ?? null : null),
    [reservation, snapshot.hotels]
  );

  const liveValidation = useMemo(() => {
    if (!reservation) return null;
    const roomIdToIndex = new Map<string, number>();
    reservation.rooms.forEach((rm, idx) => roomIdToIndex.set(rm.id, idx));

    const namedAdultsByIdx = new Array<number>(reservation.rooms.length).fill(0);
    const namedChildrenByIdx = new Array<number>(reservation.rooms.length).fill(0);
    const guestInputs: CreateReservationGuestInput[] = guests.map((g) => {
      const rIdx = roomIdToIndex.get(g.roomLineId) ?? 0;
      if (g.guestType === 'ADULT') namedAdultsByIdx[rIdx] += 1;
      if (g.guestType === 'CHILD') namedChildrenByIdx[rIdx] += 1;
      return {
        id: g.uid,
        fullName: g.fullName,
        guestType: g.guestType,
        isLeadGuest: g.isLeadGuest,
        roomLineIndex: rIdx,
        roomLineId: g.roomLineId,
        dateOfBirth: g.dateOfBirth || undefined,
        documentNumber: g.documentNumber || undefined,
        nationality: g.nationality || undefined,
      };
    });

    const validationRooms: CreateReservationRoomInput[] = reservation.rooms.map((rm, idx) => ({
      id: rm.id,
      roomTypeId: rm.roomTypeId,
      roomTypeNameAr: rm.roomTypeNameAr,
      roomsCount: rm.roomsCount,
      adultsCount: Math.max(rm.adultsCount, namedAdultsByIdx[idx]),
      childrenCount: Math.max(rm.childrenCount, namedChildrenByIdx[idx]),
      mealPlan: rm.mealPlan,
      buyRatePerNight: rm.buyRatePerNight,
      sellRatePerNight: rm.sellRatePerNight,
    }));

    const lead = guests.find((g) => g.isLeadGuest) ?? guests[0];
    return validateReservationOccupancyAndGuestsPure({
      rooms: validationRooms,
      guests: guestInputs,
      leadGuestName: lead?.fullName?.trim() || reservation.leadGuestName,
      hotel,
      roomIds: reservation.rooms.map((r) => r.id),
    });
  }, [reservation, guests, hotel]);

  if (!open || !reservation) return null;

  const handleAddGuest = (guestType: ReservationGuestType, defaultRoomLineId?: string) => {
    setGuests((prev) => [
      ...prev,
      {
        uid: nextGuestUid(),
        fullName: '',
        guestType,
        isLeadGuest: prev.length === 0 && guestType === 'ADULT',
        roomLineId: defaultRoomLineId || reservation.rooms[0]?.id || '',
        dateOfBirth: '',
        documentNumber: '',
        nationality: '',
        showOptionalFields: false,
      },
    ]);
    setSubmitError(null);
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
    setSubmitError(null);
  };

  const handleSetLeadGuest = (uid: string) => {
    setGuests((prev) =>
      prev.map((g) => ({
        ...g,
        isLeadGuest: g.uid === uid,
        guestType: g.uid === uid ? 'ADULT' : g.guestType,
      }))
    );
    setSubmitError(null);
  };

  const handleUpdateGuest = (uid: string, patch: Partial<EditableGuestRow>) => {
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
    setSubmitError(null);
  };

  const handleSave = async () => {
    if (isSubmitting) return;
    setSubmitError(null);

    if (liveValidation && !liveValidation.valid) {
      setSubmitError(liveValidation.errorMessageAr ?? 'يرجى تصحيح بيانات النزلاء.');
      return;
    }

    const roomIdToIndex = new Map<string, number>();
    reservation.rooms.forEach((rm, idx) => roomIdToIndex.set(rm.id, idx));
    const lead = guests.find((g) => g.isLeadGuest) ?? guests[0];

    setIsSubmitting(true);
    try {
      const outcome = await irmRepository.updateReservationGuests({
        reservationId: reservation.id,
        leadGuestName: lead?.fullName?.trim() || reservation.leadGuestName,
        guests: guests.map((g) => ({
          id: g.uid,
          fullName: g.fullName,
          guestType: g.guestType,
          isLeadGuest: g.isLeadGuest,
          roomLineIndex: roomIdToIndex.get(g.roomLineId) ?? 0,
          roomLineId: g.roomLineId,
          dateOfBirth: g.dateOfBirth || undefined,
          documentNumber: g.documentNumber || undefined,
          nationality: g.nationality || undefined,
        })),
        reason: reason.trim() || undefined,
        expectedReservationVersion: expectedVersionRef.current,
        idempotencyKey: attemptIdempotencyKeyRef.current || undefined,
      });

      if (!outcome.success || !outcome.reservation) {
        setSubmitError(outcome.messageAr);
        return;
      }

      toastBus.show(outcome.messageAr, 'success');
      onUpdated?.(outcome.reservation, outcome.messageAr);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const completenessStatus =
    guests.length >= reservation.totalRoomsCount &&
    reservation.rooms.every((rm) => guests.some((g) => g.roomLineId === rm.id))
      ? 'COMPLETE'
      : guests.length <= 1 && reservation.totalRoomsCount > 1
        ? 'LEAD_GUEST_ONLY'
        : 'PARTIAL';

  return (
    <UnifiedModal
      open={open}
      onClose={isSubmitting ? () => undefined : onClose}
      title={`إدارة واستكمال قائمة النزلاء — ${reservation.reservationNumber}`}
      subtitle={`${hotel?.nameAr ?? reservation.city} · ${formatDate(reservation.checkIn)} — ${formatDate(reservation.checkOut)} · ${reservation.totalRoomsCount} غرف · v${reservation.version ?? 1}`}
      maxWidth="4xl"
      testId="update-reservation-guests-modal"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 w-full">
          <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0D684E] shrink-0" />
            <span>حفظ قائمة النزلاء لا يغيّر الأسعار أو المخزون أو التواريخ أو المدفوعات.</span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              data-testid="update-guests-cancel-btn"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="button"
              data-testid="update-guests-save-btn"
              disabled={isSubmitting || Boolean(liveValidation && !liveValidation.valid)}
              onClick={handleSave}
              className="px-4 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-[#C9A84C]" />
              )}
              <span>{isSubmitting ? 'جاري الحفظ...' : 'حفظ قائمة النزلاء'}</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Read-only Reservation & Financial Guarantees Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#0F1D3A] text-white p-3 rounded-xl font-mono tabular-nums">
          <div>
            <div className="font-sans text-[10px] text-slate-300">الغرف المحجوزة</div>
            <div className="font-bold text-sm text-[#C9A84C]">{reservation.totalRoomsCount} غرفة</div>
          </div>
          <div>
            <div className="font-sans text-[10px] text-slate-300">النزلاء المسمّون</div>
            <div className="font-bold text-sm" data-testid="update-guests-named-count">
              {guests.length} نزيل
            </div>
          </div>
          <div>
            <div className="font-sans text-[10px] text-slate-300">إجمالي البيع (ثابت)</div>
            <div className="font-bold text-sm text-emerald-300">
              {formatMoney(reservation.totalSellAmount, reservation.currency)}
            </div>
          </div>
          <div>
            <div className="font-sans text-[10px] text-slate-300">حالة القائمة</div>
            <div className="font-sans font-bold text-xs mt-0.5">
              {completenessStatus === 'COMPLETE'
                ? 'مكتملة'
                : completenessStatus === 'LEAD_GUEST_ONLY'
                  ? 'نزيل رئيسي فقط'
                  : 'قائمة جزئية'}
            </div>
          </div>
        </div>

        {/* Room Lines Breakdown */}
        <div className="bg-[#FAF8F5] p-3 rounded-xl border border-slate-200 space-y-2">
          <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
            <BedDouble className="w-4 h-4 text-[#6E1423]" />
            <span>الغرف المشمولة في الحجز وتوزيع الأسماء عليها</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {reservation.rooms.map((rm, idx) => {
              const assignedCount = guests.filter((g) => g.roomLineId === rm.id).length;
              return (
                <div
                  key={rm.id}
                  className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-[#0F1D3A]">
                      #{idx + 1} {rm.roomTypeNameAr} ({rm.roomsCount}×)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {rm.mealPlan} · {assignedCount} نزيل مسمّى
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`update-guests-add-to-room-${idx}`}
                    onClick={() => handleAddGuest('ADULT', rm.id)}
                    className="px-2 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3 text-[#0D684E]" />
                    <span>+ نزيل</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Add Guest Controls & Editable List */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#0D684E]" />
              <span>قائمة النزلاء والمرافقين ({guests.length})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="update-guests-add-adult-btn"
                onClick={() => handleAddGuest('ADULT')}
                className="px-2.5 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>إضافة بالغ</span>
              </button>
              <button
                type="button"
                data-testid="update-guests-add-child-btn"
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
                data-testid={`update-guests-row-${idx}`}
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
                      data-testid={`update-guests-name-${idx}`}
                      value={g.fullName}
                      onChange={(e) => handleUpdateGuest(g.uid, { fullName: e.target.value })}
                      placeholder="الاسم الكامل للنزيل"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">الفئة</label>
                    <select
                      data-testid={`update-guests-type-${idx}`}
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
                      تعيين على الغرفة
                    </label>
                    <select
                      data-testid={`update-guests-room-${idx}`}
                      value={g.roomLineId}
                      onChange={(e) => handleUpdateGuest(g.uid, { roomLineId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    >
                      {reservation.rooms.map((rm, rIdx) => (
                        <option key={rm.id} value={rm.id}>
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
                      {g.showOptionalFields ? 'إخفاء' : '+ اختياري'}
                    </button>
                    {guests.length > 1 && (
                      <button
                        type="button"
                        data-testid={`update-guests-remove-${idx}`}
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
                      <label className="block text-[10px] text-slate-500 mb-0.5">تاريخ الميلاد</label>
                      <input
                        type="date"
                        value={g.dateOfBirth}
                        onChange={(e) => handleUpdateGuest(g.uid, { dateOfBirth: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">رقم الجواز / الهوية</label>
                      <input
                        type="text"
                        value={g.documentNumber}
                        onChange={(e) => handleUpdateGuest(g.uid, { documentNumber: e.target.value })}
                        placeholder="رقم الوثيقة"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">الجنسية</label>
                      <input
                        type="text"
                        value={g.nationality}
                        onChange={(e) => handleUpdateGuest(g.uid, { nationality: e.target.value })}
                        placeholder="مثال: مغربية"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="pt-1">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              ملاحظة أو سبب تحديث قائمة النزلاء (اختياري — يُسجل في سجل التدقيق)
            </label>
            <input
              type="text"
              data-testid="update-guests-reason-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: استلام أسماء المرافقين من وكالة الأسفار قبل الوصول"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>

          {(submitError || (liveValidation && !liveValidation.valid)) && (
            <div
              role="alert"
              data-testid="update-guests-error-banner"
              className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-2 text-[11px]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{submitError || liveValidation?.errorMessageAr}</span>
            </div>
          )}

          {liveValidation?.valid && liveValidation.warningsAr.length > 0 && (
            <div
              data-testid="update-guests-incomplete-info"
              className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2 text-[11px]"
            >
              <Info className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
              <div className="space-y-0.5">
                {liveValidation.warningsAr.map((w, idx) => (
                  <div key={idx}>{w}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </UnifiedModal>
  );
};
