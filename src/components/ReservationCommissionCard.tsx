import React, { useMemo } from 'react';
import { ArrowUpRight, Scale } from 'lucide-react';
import type { NavigationModuleId } from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { toCommissionCents } from '../services/commissionEngine';
import {
  COMMISSION_BENEFICIARY_TYPE_LABELS_AR,
  getCommissionRecordStatusDisplayPure,
} from '../services/commissionReportingEngine';
import { formatDate, formatMoney } from '../utils/formatDate';

interface ReservationCommissionCardProps {
  snapshot: IrmDatabaseSnapshot;
  reservationId: string;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
}

export const ReservationCommissionCard: React.FC<ReservationCommissionCardProps> = ({
  snapshot,
  reservationId,
  onNavigate,
}) => {
  const linkedRecords = useMemo(
    () =>
      (snapshot.commissionRecords ?? []).filter(
        (rec) => rec.reservationId === reservationId
      ),
    [snapshot.commissionRecords, reservationId]
  );

  const payouts = snapshot.commissionPayouts ?? [];

  if (linkedRecords.length === 0) {
    return (
      <div
        data-testid="reservation-commission-card"
        className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2 text-slate-600">
          <Scale className="w-4 h-4 text-[#C9A84C] shrink-0" />
          <span>لا توجد عمولات مسجلة على هذا الحجز حالياً.</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('COMMISSIONS')}
          className="text-[#6E1423] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>فتح مركز العمولات</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="reservation-commission-card"
      className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
          <Scale className="w-4 h-4 text-[#6E1423]" />
          <span>العمولات المرتبطة بالحجز ({linkedRecords.length})</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('COMMISSIONS', linkedRecords[0].id)}
          className="text-[#6E1423] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer text-[11px]"
        >
          <span>إدارة في مركز العمولات</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-2">
        {linkedRecords.map((rec) => {
          const st = getCommissionRecordStatusDisplayPure(rec);
          const linkedPayout = payouts.find(
            (p) =>
              p.status === 'PAID' &&
              p.allocations.some((a) => a.commissionRecordId === rec.id)
          );
          const hasClawback = toCommissionCents(rec.clawbackDueAmount) > 0;

          return (
            <div
              key={rec.id}
              data-testid={`res-commission-item-${rec.commissionNumber}`}
              className="p-2.5 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono font-bold text-[#0F1D3A]">{rec.commissionNumber}</span>
                  <span className="font-semibold text-slate-800">{rec.beneficiaryName}</span>
                  <span className="text-[10px] text-slate-500">
                    ({COMMISSION_BENEFICIARY_TYPE_LABELS_AR[rec.beneficiaryType]})
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${st.badgeClass}`}>
                    {st.labelAr}
                  </span>
                  {hasClawback && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300">
                      Clawback: {formatMoney(rec.clawbackDueAmount, rec.currency)}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  المبلغ: <strong className="text-[#0F1D3A]">{formatMoney(rec.currentApprovedAmount, rec.currency)}</strong>
                  {' · '}المدفوع: <strong className="text-[#0D684E]">{formatMoney(rec.paidAmount, rec.currency)}</strong>
                  {' · '}المتبقي: <strong>{formatMoney(rec.remainingPayableAmount, rec.currency)}</strong>
                  {rec.approvedAt && ` · اعتُمدت: ${formatDate(rec.approvedAt)}`}
                  {linkedPayout && ` · صُرفت: ${formatDate(linkedPayout.date)}`}
                </div>
              </div>

              <button
                type="button"
                data-testid={`res-open-commission-${rec.commissionNumber}`}
                onClick={() => onNavigate('COMMISSIONS', rec.id)}
                className="px-2.5 py-1 rounded-lg bg-[#0F1D3A]/5 hover:bg-[#0F1D3A]/10 text-[#0F1D3A] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>فتح العمولة</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
