import React, { useMemo, useState } from 'react';
import {
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Info,
  TrendingUp,
} from 'lucide-react';
import type { NavigationModuleId } from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import {
  buildCommissionReportsSuitePure,
  COMMISSION_BENEFICIARY_TYPE_LABELS_AR,
  type CommissionFilterCriteria,
  getCommissionRecordStatusDisplayPure,
  getCommissionUserCapabilitiesPure,
} from '../services/commissionReportingEngine';
import { exportToExcelSpreadsheet, type ExportColumn } from '../services/exportService';
import { formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import { toastBus } from '../utils/irmUiHelpers';
import type { PrintableDocumentPayload } from './PrintableDocumentModal';

type CommissionReportKind =
  | 'BY_PERIOD'
  | 'BY_BENEFICIARY'
  | 'BY_RESERVATION'
  | 'BY_STATUS'
  | 'RECONCILIATION'
  | 'CLAWBACK_REVERSAL'
  | 'EMPLOYEES'
  | 'AGENCIES_PARTNERS'
  | 'PROFITABILITY';

interface CommissionsReportsPanelProps {
  snapshot: IrmDatabaseSnapshot;
  filters: CommissionFilterCriteria;
  onOpenRecordDetail: (recordId: string) => void;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
}

const REPORT_TABS: Array<{ id: CommissionReportKind; label: string }> = [
  { id: 'BY_PERIOD', label: '1. حسب الفترة' },
  { id: 'BY_BENEFICIARY', label: '2. حسب المستفيد' },
  { id: 'BY_RESERVATION', label: '3. حسب الحجز' },
  { id: 'BY_STATUS', label: '4. حسب الحالة' },
  { id: 'RECONCILIATION', label: '5. مطابقة المعتمد والمدفوع والمتبقي' },
  { id: 'CLAWBACK_REVERSAL', label: '6. الاسترداد والمقاصة والعكس' },
  { id: 'EMPLOYEES', label: '7. عمولات الموظفين' },
  { id: 'AGENCIES_PARTNERS', label: '8. الوكالات والشركاء الخارجيون' },
  { id: 'PROFITABILITY', label: '9. الربحية قبل وبعد العمولات' },
];

export const CommissionsReportsPanel: React.FC<CommissionsReportsPanelProps> = ({
  snapshot,
  filters,
  onOpenRecordDetail,
  onNavigate,
  onOpenPrintModal,
}) => {
  const [activeReport, setActiveReport] = useState<CommissionReportKind>('PROFITABILITY');
  const caps = useMemo(() => getCommissionUserCapabilitiesPure(snapshot), [snapshot]);

  const suite = useMemo(
    () => buildCommissionReportsSuitePure({ snapshot, filters }),
    [snapshot, filters]
  );

  // Build uniform Printable + Excel structure for whichever of the 9 reports is active
  const activeExportData = useMemo((): {
    titleAr: string;
    subtitleAr: string;
    referenceCode: string;
    columns: ExportColumn[];
    rows: Array<Record<string, string | number>>;
    summaryPairs: Array<{ label: string; value: string }>;
  } => {
    const sarMetrics = suite.payableReconciliation.SAR;
    const madMetrics = suite.payableReconciliation.MAD;
    const baseSummary: Array<{ label: string; value: string }> = [
      {
        label: 'معتمد كمصروف (SAR / MAD)',
        value: `${formatMoney(sarMetrics.totalAccruedApprovedExpense, 'SAR')} | ${formatMoney(madMetrics.totalAccruedApprovedExpense, 'MAD')}`,
      },
      {
        label: 'مدفوع نقداً (SAR / MAD)',
        value: `${formatMoney(sarMetrics.totalPaidCashOutflow, 'SAR')} | ${formatMoney(madMetrics.totalPaidCashOutflow, 'MAD')}`,
      },
      {
        label: 'متبقي مستحق (SAR / MAD)',
        value: `${formatMoney(sarMetrics.remainingPayableAmount, 'SAR')} | ${formatMoney(madMetrics.remainingPayableAmount, 'MAD')}`,
      },
    ];

    switch (activeReport) {
      case 'BY_PERIOD':
        return {
          titleAr: 'تقرير العمولات حسب الفترة الشهرية (مفصول العملات)',
          subtitleAr: 'فصل صارم بين محفظة SAR وMAD دون أي دمج عملات',
          referenceCode: 'COM-RPT-PERIOD',
          columns: [
            { key: 'monthKey', headerAr: 'الشهر' },
            { key: 'currency', headerAr: 'العملة' },
            { key: 'recordsCount', headerAr: 'عدد السجلات' },
            { key: 'projectedAmount', headerAr: 'المتوقعة/المؤهلة' },
            { key: 'approvedExpenseAmount', headerAr: 'المعتمدة (مصروف)' },
            { key: 'paidCashAmount', headerAr: 'المدفوعة نقداً' },
            { key: 'remainingPayableAmount', headerAr: 'المتبقي للصرف' },
            { key: 'clawbackDueAmount', headerAr: 'Clawback مفتوح' },
          ],
          rows: suite.byPeriod.map((r) => ({
            monthKey: r.monthKey,
            currency: r.currency,
            recordsCount: r.recordsCount,
            projectedAmount: r.projectedAmount,
            approvedExpenseAmount: r.approvedExpenseAmount,
            paidCashAmount: r.paidCashAmount,
            remainingPayableAmount: r.remainingPayableAmount,
            clawbackDueAmount: r.clawbackDueAmount,
          })),
          summaryPairs: baseSummary,
        };

      case 'BY_BENEFICIARY':
      case 'EMPLOYEES':
      case 'AGENCIES_PARTNERS': {
        const list =
          activeReport === 'EMPLOYEES'
            ? suite.employeeRows
            : activeReport === 'AGENCIES_PARTNERS'
              ? suite.travelAgencyAndPartnerRows
              : suite.byBeneficiary;
        const titleMap = {
          BY_BENEFICIARY: 'تقرير العمولات حسب المستفيد والعملة',
          EMPLOYEES: 'تقرير عمولات موظفي المبيعات والحجوزات',
          AGENCIES_PARTNERS: 'تقرير عمولات وكالات السفر والشركاء الخارجيين',
        };
        return {
          titleAr: titleMap[activeReport],
          subtitleAr: 'إجمالي المستحقات والمدفوعات والمتبقي والاسترداد لكل مستفيد ولكل عملة',
          referenceCode: `COM-RPT-${activeReport}`,
          columns: [
            { key: 'beneficiaryName', headerAr: 'المستفيد' },
            { key: 'beneficiaryTypeAr', headerAr: 'الفئة' },
            { key: 'currency', headerAr: 'العملة' },
            { key: 'recordsCount', headerAr: 'السجلات' },
            { key: 'projectedAmount', headerAr: 'تقديرية' },
            { key: 'approvedExpenseAmount', headerAr: 'المعتمدة' },
            { key: 'paidCashAmount', headerAr: 'المدفوعة' },
            { key: 'remainingPayableAmount', headerAr: 'المتبقي' },
            { key: 'clawbackDueAmount', headerAr: 'Clawback مفتوح' },
          ],
          rows: list.map((r) => ({
            beneficiaryName: r.beneficiaryName,
            beneficiaryTypeAr: COMMISSION_BENEFICIARY_TYPE_LABELS_AR[r.beneficiaryType],
            currency: r.currency,
            recordsCount: r.recordsCount,
            projectedAmount: r.projectedAmount,
            approvedExpenseAmount: r.approvedExpenseAmount,
            paidCashAmount: r.paidCashAmount,
            remainingPayableAmount: r.remainingPayableAmount,
            clawbackDueAmount: r.clawbackDueAmount,
          })),
          summaryPairs: baseSummary,
        };
      }

      case 'BY_RESERVATION':
        return {
          titleAr: 'تقرير العمولات التفصيلي حسب الحجز',
          subtitleAr: 'ربط مباشر بين كل سجل عمولة والحجز ونموذج الاحتساب',
          referenceCode: 'COM-RPT-RESERVATION',
          columns: [
            { key: 'commissionNumber', headerAr: 'رقم العمولة' },
            { key: 'reservationNumber', headerAr: 'رقم الحجز' },
            { key: 'beneficiaryName', headerAr: 'المستفيد' },
            { key: 'currency', headerAr: 'العملة' },
            { key: 'basis', headerAr: 'نموذج الاحتساب' },
            { key: 'statusAr', headerAr: 'الحالة' },
            { key: 'approvedAmount', headerAr: 'المبلغ' },
            { key: 'paidAmount', headerAr: 'المدفوع' },
            { key: 'remainingAmount', headerAr: 'المتبقي' },
          ],
          rows: suite.byReservation.map((r) => ({
            commissionNumber: r.commissionNumber,
            reservationNumber: r.reservationNumber,
            beneficiaryName: r.beneficiaryName,
            currency: r.currency,
            basis: r.calculationSnapshot.calculationBasis,
            statusAr: getCommissionRecordStatusDisplayPure(r).labelAr,
            approvedAmount: r.currentApprovedAmount,
            paidAmount: r.paidAmount,
            remainingAmount: r.remainingPayableAmount,
          })),
          summaryPairs: baseSummary,
        };

      case 'BY_STATUS':
        return {
          titleAr: 'تقرير توزيع العمولات حسب الحالة والعملة',
          subtitleAr: 'تفصيل الحالات المحاسبية والتشغيلية بالعملتين SAR وMAD',
          referenceCode: 'COM-RPT-STATUS',
          columns: [
            { key: 'labelAr', headerAr: 'الحالة بالعربية' },
            { key: 'status', headerAr: 'الرمز التقني' },
            { key: 'currency', headerAr: 'العملة' },
            { key: 'recordsCount', headerAr: 'العدد' },
            { key: 'totalAmount', headerAr: 'إجمالي المبلغ' },
            { key: 'paidAmount', headerAr: 'المدفوع' },
            { key: 'remainingAmount', headerAr: 'المتبقي' },
            { key: 'clawbackDueAmount', headerAr: 'Clawback' },
          ],
          rows: suite.byStatus.map((r) => ({
            labelAr: r.labelAr,
            status: r.status,
            currency: r.currency,
            recordsCount: r.recordsCount,
            totalAmount: r.totalAmount,
            paidAmount: r.paidAmount,
            remainingAmount: r.remainingAmount,
            clawbackDueAmount: r.clawbackDueAmount,
          })),
          summaryPairs: baseSummary,
        };

      case 'RECONCILIATION':
        return {
          titleAr: 'تقرير مطابقة العمولات المعتمدة والمدفوعة والمتبقي',
          subtitleAr: 'المطابقة المحاسبية بين المصروف المعتمد والتدفق النقدي الصادر والالتزام القائم',
          referenceCode: 'COM-RPT-RECON',
          columns: [
            { key: 'currency', headerAr: 'العملة' },
            { key: 'projectedAmount', headerAr: 'متوقعة (غير مستحقة)' },
            { key: 'eligibleAmount', headerAr: 'مؤهلة (بانتظار اعتماد)' },
            { key: 'totalAccruedApprovedExpense', headerAr: 'إجمالي المصروف المعتمد' },
            { key: 'totalPaidCashOutflow', headerAr: 'إجمالي المدفوع نقداً' },
            { key: 'remainingPayableAmount', headerAr: 'المتبقي مستحق الصرف' },
            { key: 'clawbackDueAmount', headerAr: 'Clawback مفتوح' },
          ],
          rows: (['SAR', 'MAD'] as const).map((cur) => {
            const m = suite.payableReconciliation[cur];
            return {
              currency: cur,
              projectedAmount: m.projectedAmount,
              eligibleAmount: m.eligibleAmount,
              totalAccruedApprovedExpense: m.totalAccruedApprovedExpense,
              totalPaidCashOutflow: m.totalPaidCashOutflow,
              remainingPayableAmount: m.remainingPayableAmount,
              clawbackDueAmount: m.clawbackDueAmount,
            };
          }),
          summaryPairs: baseSummary,
        };

      case 'CLAWBACK_REVERSAL':
        return {
          titleAr: 'تقرير الاستردادات (Clawbacks) والمقاصّات وعكس الصرف',
          subtitleAr: 'تمييز كامل بين COMMISSION_CLAWBACK_IN وCOMMISSION_REVERSAL_IN والمقاصة غير النقدية',
          referenceCode: 'COM-RPT-CLAWBACK',
          columns: [
            { key: 'currency', headerAr: 'العملة' },
            { key: 'openClawbackDue', headerAr: 'استرداد مفتوح (CLAWBACK_DUE)' },
            { key: 'cashCollectedClawback', headerAr: 'محصّل نقداً (COMMISSION_CLAWBACK_IN)' },
            { key: 'nonCashOffsetSettled', headerAr: 'مقاصّة غير نقدية (NON_CASH)' },
            { key: 'reversedPayoutsTotal', headerAr: 'سندات صرف معكوسة (REVERSAL_IN)' },
          ],
          rows: (['SAR', 'MAD'] as const).map((cur) => {
            const t = suite.clawbackSummary.totalsByCurrency[cur];
            return {
              currency: cur,
              openClawbackDue: t.openClawbackDue,
              cashCollectedClawback: t.cashCollectedClawback,
              nonCashOffsetSettled: t.nonCashOffsetSettled,
              reversedPayoutsTotal: t.reversedPayoutsTotal,
            };
          }),
          summaryPairs: baseSummary,
        };

      case 'PROFITABILITY':
        return {
          titleAr: 'تقرير الربحية قبل وبعد العمولات (منع الازدواج المحاسبي)',
          subtitleAr: 'صافي الربح بعد العمولات = صافي الربح قبل العمولات − مصروف العمولات المعتمدة فقط',
          referenceCode: 'COM-RPT-PROFIT',
          columns: [
            { key: 'reservationNumber', headerAr: 'الحجز' },
            { key: 'currency', headerAr: 'العملة' },
            { key: 'totalSellAmount', headerAr: 'البيع' },
            { key: 'totalSupplyCost', headerAr: 'التكلفة' },
            { key: 'netProfitBeforeCommissions', headerAr: 'الربح قبل العمولات' },
            { key: 'approvedCommissionExpense', headerAr: 'مصروف العمولات المعتمدة' },
            { key: 'netProfitAfterCommissions', headerAr: 'الربح بعد العمولات' },
            { key: 'paidCommissions', headerAr: 'المدفوع نقداً (معلوماتي)' },
            { key: 'projectedCommissions', headerAr: 'متوقع (غير مخصوم)' },
          ],
          rows: suite.profitabilityAfterCommissions.rows.map((r) => ({
            reservationNumber: r.reservationNumber,
            currency: r.currency,
            totalSellAmount: r.totalSellAmount,
            totalSupplyCost: r.totalSupplyCost,
            netProfitBeforeCommissions: r.netProfitBeforeCommissions,
            approvedCommissionExpense: r.approvedCommissionExpense,
            netProfitAfterCommissions: r.netProfitAfterCommissions,
            paidCommissions: r.paidCommissions,
            projectedCommissions: r.projectedCommissions,
          })),
          summaryPairs: [
            {
              label: 'صافي الربح بعد العمولات (SAR)',
              value: formatMoney(suite.profitabilityAfterCommissions.byCurrency.SAR.netProfitAfterCommissions, 'SAR'),
            },
            {
              label: 'صافي الربح بعد العمولات (MAD)',
              value: formatMoney(suite.profitabilityAfterCommissions.byCurrency.MAD.netProfitAfterCommissions, 'MAD'),
            },
          ],
        };
    }
  }, [activeReport, suite]);

  const handlePrintReport = () => {
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT') ??
      snapshot.documentTemplates[0];
    onOpenPrintModal({
      titleAr: activeExportData.titleAr,
      subtitleAr: activeExportData.subtitleAr,
      referenceCode: `${activeExportData.referenceCode}-${getCurrentLocalIsoDate()}`,
      issueDate: getCurrentLocalIsoDate(),
      template: tpl,
      metaPairs: [
        { label: 'عدد الصفوف', value: String(activeExportData.rows.length) },
        { label: 'فلتر العملة', value: filters.currency ?? 'ALL' },
        { label: 'الفترة', value: filters.dateFrom || filters.dateTo ? `${filters.dateFrom || '...'} إلى ${filters.dateTo || '...'}` : 'كل الفترات' },
      ],
      columns: activeExportData.columns,
      rows: activeExportData.rows,
      summaryPairs: activeExportData.summaryPairs,
    });
  };

  const handleExportExcel = () => {
    exportToExcelSpreadsheet({
      fileName: `${activeExportData.referenceCode}_${getCurrentLocalIsoDate()}`,
      sheetName: activeReport,
      titleAr: activeExportData.titleAr,
      subtitleAr: activeExportData.subtitleAr,
      columns: activeExportData.columns,
      rows: activeExportData.rows,
      businessProfile: snapshot.businessProfile,
      template:
        snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT') ??
        snapshot.documentTemplates[0],
    });
    toastBus.show('تم تصدير تقرير العمولات إلى Excel بنجاح', 'success');
  };

  return (
    <div className="space-y-4" data-testid="commissions-reports-panel">
      {/* Header + Export Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
            <FileBarChart className="w-4 h-4 text-[#6E1423]" />
            <span>مركز تقارير العمولات والربحية المتكامل (9 تقارير متخصصة)</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            جميع التقارير مرتبطة بالدفاتر الفعلية وتلتزم بالفصل الكامل بين العملتين SAR وMAD وتاريخ <span className="font-mono">DD/MM/YYYY</span>.
          </p>
        </div>

        {caps.canExportReports && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="commission-report-excel-btn"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-xl bg-[#0D684E] hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تصدير Excel</span>
            </button>
            <button
              type="button"
              data-testid="commission-report-print-btn"
              onClick={handlePrintReport}
              className="px-3.5 py-2 rounded-xl bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#C9A84C]" />
              <span>طباعة / PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* 9-Report Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 bg-[#F1EFEA] p-1.5 rounded-2xl">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`commission-report-tab-${t.id}`}
            onClick={() => setActiveReport(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeReport === t.id ? 'bg-[#0F1D3A] text-white shadow-xs' : 'text-slate-700 hover:bg-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Report 9: Profitability Before & After Commissions */}
      {activeReport === 'PROFITABILITY' && (
        <div className="space-y-4" data-testid="report-view-PROFITABILITY">
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0D684E]" />
            <span>
              <strong>قاعدة المحاسبة المعتمدة:</strong> صافي الربح بعد العمولات = صافي الربح قبل العمولات − مصروف العمولات المعتمدة (<span className="font-mono">APPROVED | PARTIALLY_PAID | PAID | CLAWBACK_DUE</span>) مرة واحدة فقط. الصرف النقدي للعمولة (<span className="font-mono">Paid</span>) لا يُخصم ثانية، والعمولات المتوقعة (<span className="font-mono">PROJECTED / ELIGIBLE</span>) تُعرض استرشادياً ولا تُخصم من الربح المحقق.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(['SAR', 'MAD'] as const)
              .filter((cur) => !filters.currency || filters.currency === 'ALL' || filters.currency === cur)
              .map((cur) => {
                const s = suite.profitabilityAfterCommissions.byCurrency[cur];
                return (
                  <div
                    key={cur}
                    data-testid={`profitability-card-${cur}`}
                    className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <span className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-[#C9A84C]" />
                        <span>ملخص الربحية بعد العمولات — محفظة {cur}</span>
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        حجوزات نشطة: {s.activeReservationsCount}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
                      <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-slate-200">
                        <span className="font-sans text-[11px] text-slate-500 block">صافي الربح قبل العمولات</span>
                        <strong className="text-[#0F1D3A] text-sm">{formatMoney(s.netProfitBeforeCommissions, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                        <span className="font-sans text-[11px] text-rose-800 block">مصروف العمولات المعتمدة</span>
                        <strong className="text-rose-900 text-sm">-{formatMoney(s.approvedCommissionExpense, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                        <span className="font-sans text-[11px] text-emerald-800 block">صافي الربح بعد العمولات</span>
                        <strong className="text-[#0D684E] text-sm">{formatMoney(s.netProfitAfterCommissions, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <span className="font-sans text-[11px] text-slate-500 block">مدفوع نقداً (معلوماتي)</span>
                        <strong className="text-slate-700">{formatMoney(s.paidCommissions, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <span className="font-sans text-[11px] text-slate-500 block">متبقي مستحق للصرف</span>
                        <strong className="text-amber-800">{formatMoney(s.unpaidPayableCommissions, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                        <span className="font-sans text-[11px] text-slate-500 block">متوقع غير مخصوم</span>
                        <strong className="text-slate-500">{formatMoney(s.projectedCommissions, cur)}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-[#FAF8F5] border-b border-slate-200 text-xs font-bold text-[#0F1D3A]">
              تفصيل الربحية قبل وبعد العمولات لكل حجز ({suite.profitabilityAfterCommissions.rows.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3 py-2.5">الحجز</th>
                    <th className="px-3 py-2.5">البيع</th>
                    <th className="px-3 py-2.5">التكلفة</th>
                    <th className="px-3 py-2.5">الربح قبل العمولات</th>
                    <th className="px-3 py-2.5">مصروف العمولات المعتمدة</th>
                    <th className="px-3 py-2.5">الربح بعد العمولات</th>
                    <th className="px-3 py-2.5">المدفوع (نقدي)</th>
                    <th className="px-3 py-2.5">متوقع (غير مخصوم)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {suite.profitabilityAfterCommissions.rows.map((r) => (
                    <tr key={r.reservationId} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onNavigate('RESERVATIONS', r.reservationId)}
                          className="font-bold text-[#6E1423] hover:underline cursor-pointer"
                        >
                          {r.reservationNumber}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">{formatMoney(r.totalSellAmount, r.currency)}</td>
                      <td className="px-3 py-2.5 text-slate-600">{formatMoney(r.totalSupplyCost, r.currency)}</td>
                      <td className="px-3 py-2.5 font-bold text-[#0F1D3A]">{formatMoney(r.netProfitBeforeCommissions, r.currency)}</td>
                      <td className="px-3 py-2.5 font-bold text-rose-800">{formatMoney(r.approvedCommissionExpense, r.currency)}</td>
                      <td className="px-3 py-2.5 font-bold text-[#0D684E]">{formatMoney(r.netProfitAfterCommissions, r.currency)}</td>
                      <td className="px-3 py-2.5 text-slate-600">{formatMoney(r.paidCommissions, r.currency)}</td>
                      <td className="px-3 py-2.5 text-slate-400">{formatMoney(r.projectedCommissions, r.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Report 5: Reconciliation */}
      {activeReport === 'RECONCILIATION' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="report-view-RECONCILIATION">
          {(['SAR', 'MAD'] as const).map((cur) => {
            const m = suite.payableReconciliation[cur];
            return (
              <div key={cur} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                <div className="font-bold text-sm text-[#0F1D3A] border-b border-slate-200 pb-2">
                  مطابقة العمولات المعتمدة والمدفوعة والمتبقي ({cur})
                </div>
                <div className="space-y-2 font-mono tabular-nums">
                  <div className="flex justify-between p-2 rounded-lg bg-slate-50">
                    <span className="font-sans text-slate-600">العمولات المتوقعة (PROJECTED):</span>
                    <strong>{formatMoney(m.projectedAmount, cur)} ({m.projectedCount})</strong>
                  </div>
                  <div className="flex justify-between p-2 rounded-lg bg-amber-50">
                    <span className="font-sans text-amber-900">المؤهلة بانتظار الاعتماد (ELIGIBLE):</span>
                    <strong>{formatMoney(m.eligibleAmount, cur)} ({m.eligibleCount})</strong>
                  </div>
                  <div className="flex justify-between p-2 rounded-lg bg-sky-50">
                    <span className="font-sans text-sky-900">إجمالي المصروف المعتمد (Accrued Expense):</span>
                    <strong className="text-sky-950">{formatMoney(m.totalAccruedApprovedExpense, cur)}</strong>
                  </div>
                  <div className="flex justify-between p-2 rounded-lg bg-emerald-50">
                    <span className="font-sans text-emerald-900">إجمالي المصروف نقداً من الخزينة:</span>
                    <strong className="text-[#0D684E]">{formatMoney(m.totalPaidCashOutflow, cur)}</strong>
                  </div>
                  <div className="flex justify-between p-2 rounded-lg bg-indigo-50">
                    <span className="font-sans text-indigo-900">المتبقي مستحق الصرف (Payable):</span>
                    <strong className="text-indigo-950">{formatMoney(m.remainingPayableAmount, cur)}</strong>
                  </div>
                  <div className="flex justify-between p-2 rounded-lg bg-rose-50">
                    <span className="font-sans text-rose-900">رصيد الاسترداد المفتوح (Clawback Due):</span>
                    <strong className="text-rose-950">{formatMoney(m.clawbackDueAmount, cur)}</strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Report 6: Clawbacks & Reversals */}
      {activeReport === 'CLAWBACK_REVERSAL' && (
        <div className="space-y-4" data-testid="report-view-CLAWBACK_REVERSAL">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['SAR', 'MAD'] as const).map((cur) => {
              const t = suite.clawbackSummary.totalsByCurrency[cur];
              return (
                <div key={cur} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs font-mono tabular-nums">
                  <div className="font-sans font-bold text-sm text-[#0F1D3A] border-b border-slate-200 pb-2">
                    ملخص الاستردادات والمقاصات والعكس ({cur})
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">Clawback مفتوح للتحصيل:</span>
                    <strong className="text-rose-800">{formatMoney(t.openClawbackDue, cur)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">محصّل نقداً (COMMISSION_CLAWBACK_IN):</span>
                    <strong className="text-[#0D684E]">{formatMoney(t.cashCollectedClawback, cur)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">مقاصّة غير نقدية (NON_CASH):</span>
                    <strong className="text-sky-900">{formatMoney(t.nonCashOffsetSettled, cur)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">صرف معكوس (COMMISSION_REVERSAL_IN):</span>
                    <strong className="text-amber-900">{formatMoney(t.reversedPayoutsTotal, cur)}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Generic Tabular View for Reports 1, 2, 3, 4, 7, 8 */}
      {activeReport !== 'PROFITABILITY' &&
        activeReport !== 'RECONCILIATION' &&
        activeReport !== 'CLAWBACK_REVERSAL' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden" data-testid={`report-view-${activeReport}`}>
            <div className="px-4 py-3 bg-[#FAF8F5] border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F1D3A]">{activeExportData.titleAr}</span>
              <span className="text-xs font-mono text-slate-500">عدد الصفوف: {activeExportData.rows.length}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    {activeExportData.columns.map((c) => (
                      <th key={c.key} className="px-3.5 py-2.5 whitespace-nowrap">
                        {c.headerAr}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {activeExportData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={activeExportData.columns.length} className="p-6 text-center font-sans text-slate-500">
                        لا توجد بيانات مطابقة للفلاتر المحددة.
                      </td>
                    </tr>
                  ) : (
                    activeExportData.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        {activeExportData.columns.map((c) => {
                          const val = row[c.key];
                          const cur = (row.currency as 'SAR' | 'MAD' | undefined) ?? 'SAR';
                          const isMoneyCol =
                            typeof val === 'number' &&
                            c.key !== 'recordsCount';
                          if (c.key === 'commissionNumber' && activeReport === 'BY_RESERVATION') {
                            const matched = suite.byReservation[idx];
                            return (
                              <td key={c.key} className="px-3.5 py-2.5 font-bold text-[#6E1423]">
                                <button
                                  type="button"
                                  onClick={() => matched && onOpenRecordDetail(matched.id)}
                                  className="hover:underline cursor-pointer"
                                >
                                  {String(val)}
                                </button>
                              </td>
                            );
                          }
                          return (
                            <td key={c.key} className="px-3.5 py-2.5 font-sans">
                              {isMoneyCol ? (
                                <span className="font-mono">{formatMoney(val, cur)}</span>
                              ) : (
                                String(val ?? '—')
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
    </div>
  );
};
