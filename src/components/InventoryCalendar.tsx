import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Layers } from 'lucide-react';
import type { DailyInventoryCell } from '../types/irm';
import { formatDate, formatMoney } from '../utils/formatDate';

export interface InventoryCalendarRow {
  key: string;
  contractId: string;
  contractNumber: string;
  hotelId: string;
  hotelNameAr: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  cellsByNight: Record<string, DailyInventoryCell>;
}

interface InventoryCalendarProps {
  stayNightsList: string[];
  matrixCells: DailyInventoryCell[];
  activeCell: DailyInventoryCell | null;
  invStartDate: string;
  invEndDate: string;
  onSelectCell: (cell: DailyInventoryCell) => void;
}

/**
 * InventoryCalendar Component (Order 01 & Order 02 Engineering Specification)
 * Displays a time-based matrix grid of daily room availability per Hotel, Contract, and Room Type,
 * visually distinguishing Confirmed (المؤكد), Tentative/Reserved (المحجوز مؤقتاً), and Available (المتاح) rooms.
 */
export const InventoryCalendar: React.FC<InventoryCalendarProps> = ({
  stayNightsList,
  matrixCells,
  activeCell,
  invStartDate,
  invEndDate,
  onSelectCell,
}) => {
  const [highlightFilter, setHighlightFilter] = useState<'ALL' | 'WITH_BOOKINGS' | 'LOW_AVAILABILITY'>('ALL');

  const calendarRows = useMemo<InventoryCalendarRow[]>(() => {
    const map = new Map<string, InventoryCalendarRow>();
    for (const c of matrixCells) {
      const key = `${c.contractId}::${c.roomTypeId}`;
      let row = map.get(key);
      if (!row) {
        row = {
          key,
          contractId: c.contractId,
          contractNumber: c.contractNumber,
          hotelId: c.hotelId,
          hotelNameAr: c.hotelNameAr,
          roomTypeId: c.roomTypeId,
          roomTypeNameAr: c.roomTypeNameAr,
          cellsByNight: {},
        };
        map.set(key, row);
      }
      row.cellsByNight[c.nightDate] = c;
    }

    const allRows = Array.from(map.values());
    if (highlightFilter === 'WITH_BOOKINGS') {
      return allRows.filter((row) =>
        Object.values(row.cellsByNight).some((c) => c.confirmed > 0 || c.reserved > 0)
      );
    }
    if (highlightFilter === 'LOW_AVAILABILITY') {
      return allRows.filter((row) =>
        Object.values(row.cellsByNight).some((c) => c.available <= 3)
      );
    }
    return allRows;
  }, [matrixCells, highlightFilter]);

  return (
    <div
      className="bg-white rounded-xl border border-slate-200 overflow-hidden"
      data-testid="inventory-calendar-grid"
    >
      <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-[#FAF8F5]">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#6E1423]" />
            <h3 className="text-sm font-bold text-[#0F1D3A]">
              مصفوفة وتقويم المخزون اليومي السريع (InventoryCalendar — الأمر 01)
            </h3>
          </div>
          <p className="text-[11px] text-slate-600 mt-0.5">
            توضح لكل (عقد + فندق + نوع غرفة) توفر الغرف يومياً في الفترة [{formatDate(invStartDate)}, {formatDate(invEndDate)}) مع التمييز البصري بين المؤكد والمؤقت والمتاح
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F1EFEA] rounded-lg text-[11px]">
            <button
              type="button"
              onClick={() => setHighlightFilter('ALL')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                highlightFilter === 'ALL' ? 'bg-[#0F1D3A] text-white' : 'text-slate-700 hover:text-[#0F1D3A]'
              }`}
            >
              كل الغرف ({calendarRows.length})
            </button>
            <button
              type="button"
              onClick={() => setHighlightFilter('WITH_BOOKINGS')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                highlightFilter === 'WITH_BOOKINGS'
                  ? 'bg-[#0F1D3A] text-white'
                  : 'text-slate-700 hover:text-[#0F1D3A]'
              }`}
            >
              نشطة الإشغال
            </button>
            <button
              type="button"
              onClick={() => setHighlightFilter('LOW_AVAILABILITY')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                highlightFilter === 'LOW_AVAILABILITY'
                  ? 'bg-[#6E1423] text-white'
                  : 'text-slate-700 hover:text-[#6E1423]'
              }`}
            >
              توفر منخفض (≤3)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            <span className="text-[#0D684E] flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>متاح للبيع (Available)</span>
            </span>
            <span className="text-[#0F1D3A] flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              <span>مؤكد (Confirmed)</span>
            </span>
            <span className="text-amber-700 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>مؤقت تحت المهلة (Tentative)</span>
            </span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs border-collapse">
          <thead className="bg-[#0F1D3A] text-white">
            <tr>
              <th className="px-3 sm:px-3.5 py-2.5 min-w-[170px] sm:min-w-[230px] border-e border-slate-700">
                العقد / الفندق / نوع الغرفة
              </th>
              {stayNightsList.map((night) => (
                <th
                  key={night}
                  className="px-2 sm:px-2.5 py-2 text-center font-mono min-w-[96px] sm:min-w-[108px] border-e border-slate-700"
                >
                  <div>{formatDate(night)}</div>
                  <div className="text-[10px] text-[#C9A84C] font-normal">ليلة مبيت</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {calendarRows.map((row) => (
              <tr key={row.key} className="hover:bg-slate-50/70">
                <td className="px-3 sm:px-3.5 py-2.5 border-e border-slate-200 bg-[#FAF8F5]/70">
                  <div className="font-mono text-[11px] font-bold text-[#6E1423]">{row.contractNumber}</div>
                  <div className="font-bold text-[#0F1D3A] truncate max-w-[160px] sm:max-w-[220px]">{row.hotelNameAr}</div>
                  <div className="text-[11px] text-slate-600">{row.roomTypeNameAr}</div>
                </td>
                {stayNightsList.map((night) => {
                  const cell = row.cellsByNight[night];
                  if (!cell) {
                    return (
                      <td
                        key={night}
                        className="px-2 py-2 text-center text-slate-400 border-e border-slate-100"
                      >
                        —
                      </td>
                    );
                  }
                  const isSelected =
                    activeCell?.contractId === cell.contractId &&
                    activeCell?.roomTypeId === cell.roomTypeId &&
                    activeCell?.nightDate === cell.nightDate;

                  const cellBg =
                    cell.available === 0
                      ? 'bg-rose-50/90 text-[#6E1423]'
                      : cell.reserved > 0
                        ? 'bg-amber-50/80 text-[#0F1D3A]'
                        : cell.confirmed > 0
                          ? 'bg-slate-50 text-[#0F1D3A]'
                          : 'bg-emerald-50/45 text-[#0D684E]';

                  const confirmedPct =
                    cell.totalContracted > 0
                      ? Math.min(100, Math.round((cell.confirmed / cell.totalContracted) * 100))
                      : 0;
                  const reservedPct =
                    cell.totalContracted > 0
                      ? Math.min(
                          100 - confirmedPct,
                          Math.round((cell.reserved / cell.totalContracted) * 100)
                        )
                      : 0;

                  return (
                    <td
                      key={night}
                      onClick={() => onSelectCell(cell)}
                      className={`px-2 py-2 text-center font-mono cursor-pointer border-l border-slate-200 transition-colors ${cellBg} ${
                        isSelected ? 'ring-2 ring-inset ring-[#0F1D3A] font-bold' : 'hover:opacity-90'
                      }`}
                    >
                      <div className="text-xs font-bold tabular-nums flex items-center justify-center gap-1">
                        <span className="text-[#0D684E]">{cell.available}</span>
                        <span className="text-[10px] font-normal text-slate-500">
                          / {cell.totalContracted} متاح
                        </span>
                      </div>

                      {/* Visual Confirmed vs Tentative Breakdown */}
                      <div className="text-[10px] tabular-nums mt-1 flex items-center justify-center gap-1.5">
                        <span
                          className={
                            cell.confirmed > 0 ? 'font-bold text-[#0F1D3A]' : 'text-slate-400'
                          }
                        >
                          مؤكد:{cell.confirmed}
                        </span>
                        <span>·</span>
                        <span
                          className={
                            cell.reserved > 0 ? 'font-bold text-amber-700' : 'text-slate-400'
                          }
                        >
                          مؤقت:{cell.reserved}
                        </span>
                      </div>

                      {/* Segmented Capacity Bar distinguishing Confirmed (Navy) vs Tentative (Amber) vs Available (Emerald) */}
                      <div className="w-full h-1.5 bg-emerald-200/70 rounded-sm overflow-hidden flex mt-1">
                        {confirmedPct > 0 && (
                          <div
                            style={{ width: `${confirmedPct}%` }}
                            className="bg-[#0F1D3A] h-full"
                            title={`مؤكد: ${cell.confirmed}`}
                          />
                        )}
                        {reservedPct > 0 && (
                          <div
                            style={{ width: `${reservedPct}%` }}
                            className="bg-amber-500 h-full"
                            title={`مؤقت: ${cell.reserved}`}
                          />
                        )}
                      </div>

                      <div className="text-[9px] text-slate-500 tabular-nums mt-0.5">
                        {formatMoney(cell.buyRatePerNight, cell.currency)}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
