import React, { useMemo, useState } from 'react';
import {
  Eye,
  FileBarChart,
  FileSpreadsheet,
  Info,
  Printer,
  RefreshCw,
} from 'lucide-react';
import type {
  CurrencyCode,
  TaxGovernanceUserCapabilities,
  TaxLiabilityEntryCategory,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { exportToExcelSpreadsheet } from '../services/exportService';
import { formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import { EmptyState, UnifiedModal, toastBus } from '../utils/irmUiHelpers';
import type { PrintableDocumentPayload } from './PrintableDocumentModal';

interface TaxAnalyticsReportsPanelProps {
  snapshot: IrmDatabaseSnapshot;
  capabilities: TaxGovernanceUserCapabilities;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
}

type DrilldownKind =
  | 'CUSTOMER_INVOICES'
  | 'SUPPLIER_INVOICES'
  | 'LIABILITIES'
  | 'OPEN_LIABILITIES'
  | 'REMITTANCES'
  | 'WITHHOLDING'
  | 'TAX_ADJUSTMENTS'
  | 'COMMERCIAL_ADJUSTMENTS'
  | 'OFFSETS';

export const TaxAnalyticsReportsPanel: React.FC<TaxAnalyticsReportsPanelProps> = ({
  snapshot,
  capabilities,
  onOpenPrintModal,
}) => {
  const periods = snapshot.taxPeriods ?? [];

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [periodId, setPeriodId] = useState('');
  const [category, setCategory] = useState<'ALL' | TaxLiabilityEntryCategory>('ALL');
  const [status, setStatus] = useState('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | CurrencyCode>('ALL');

  const [drilldownModal, setDrilldownModal] = useState<{
    currency: CurrencyCode;
    kind: DrilldownKind;
    title: string;
  } | null>(null);

  const report = useMemo(
    () =>
      irmRepository.getTaxAnalyticsReport({
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        periodId: periodId || undefined,
        category,
        status,
        currency: currencyFilter,
      }),
    [
      snapshot,
      startDate,
      endDate,
      periodId,
      category,
      status,
      currencyFilter,
    ]
  );

  const displayedCurrencies: CurrencyCode[] =
    currencyFilter === 'ALL' ? ['SAR', 'MAD'] : [currencyFilter];

  const handleResetFilters = () => {
    setStartDate('');
    setEndDate('');
    setPeriodId('');
    setCategory('ALL');
    setStatus('ALL');
    setCurrencyFilter('ALL');
  };

  const buildSummaryExportRows = () => {
    return displayedCurrencies.map((cur) => {
      const r = report.byCurrency[cur];
      return {
        currency: cur,
        outputTaxNet: formatMoney(r.outputTaxNet, cur),
        recoverableInputTaxNet: formatMoney(r.recoverableInputTaxNet, cur),
        nonRecoverableInputTaxNet: formatMoney(r.nonRecoverableInputTaxNet, cur),
        netVatPosition: formatMoney(r.netVatPosition, cur),
        passThroughGrandTotal: formatMoney(r.passThroughGrandTotal, cur),
        brokerFeeRevenueTotal: formatMoney(r.brokerFeeRevenueTotal, cur),
        liabilitiesRecognizedTotal: formatMoney(r.liabilitiesRecognizedTotal, cur),
        liabilitiesOutstandingOpenTotal: formatMoney(r.liabilitiesOutstandingOpenTotal, cur),
        remittancesNetTotal: formatMoney(r.remittancesNetTotal, cur),
        withholdingNetTotal: formatMoney(r.withholdingNetTotal, cur),
        taxAdjustmentsNetDelta: formatMoney(r.taxAdjustmentsNetDelta, cur),
      };
    });
  };

  const handleExportExcel = () => {
    const rows = buildSummaryExportRows();
    exportToExcelSpreadsheet({
      fileName: `TAX_ANALYTICS_REPORT_${getCurrentLocalIsoDate()}`,
      sheetName: 'TAX_REPORTS',
      titleAr: 'التقارير التحليلية للضرائب والرسوم والحوكمة المالية',
      subtitleAr: report.operationalDisclaimerAr,
      columns: [
        { key: 'currency', headerAr: 'العملة' },
        { key: 'outputTaxNet', headerAr: 'صافي ضريبة المخرجات' },
        { key: 'recoverableInputTaxNet', headerAr: 'صافي المدخلات المستردة' },
        { key: 'nonRecoverableInputTaxNet', headerAr: 'المدخلات غير المستردة' },
        { key: 'netVatPosition', headerAr: 'صافي المركز الضريبي' },
        { key: 'passThroughGrandTotal', headerAr: 'الضرائب/الرسوم العابرة' },
        { key: 'brokerFeeRevenueTotal', headerAr: 'رسوم الوسيط الإيرادية' },
        { key: 'liabilitiesRecognizedTotal', headerAr: 'الالتزامات المثبتة' },
        { key: 'liabilitiesOutstandingOpenTotal', headerAr: 'الالتزامات المفتوحة' },
        { key: 'remittancesNetTotal', headerAr: 'صافي التوريدات' },
        { key: 'withholdingNetTotal', headerAr: 'صافي الاستقطاع من المنبع' },
        { key: 'taxAdjustmentsNetDelta', headerAr: 'صافي أثر التسويات الضريبية' },
      ],
      rows,
      businessProfile: snapshot.businessProfile,
      template:
        snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT') ??
        snapshot.documentTemplates[0],
    });
    toastBus.show('تم تصدير التقارير الضريبية إلى Excel بنجاح', 'success');
  };

  const handlePrintReport = () => {
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT') ??
      snapshot.documentTemplates[0];
    const rows = buildSummaryExportRows();
    onOpenPrintModal({
      titleAr: 'التقارير الضريبية والمطابقة الشاملة',
      subtitleAr: 'فصل صارم بين SAR وMAD — تقارير تشغيلية وتحليلية وليست إقراراً ضريبياً قانونياً آلياً',
      referenceCode: `TAX-RPT-${getCurrentLocalIsoDate()}`,
      issueDate: getCurrentLocalIsoDate(),
      template: tpl,
      metaPairs: [
        { label: 'العملات المشمولة', value: currencyFilter === 'ALL' ? 'SAR & MAD منفصلتان' : currencyFilter },
        { label: 'الفترة', value: startDate || endDate ? `${startDate || '...'} إلى ${endDate || '...'}` : 'كل التواريخ' },
      ],
      columns: [
        { key: 'currency', headerAr: 'العملة', headerEn: 'Currency', headerFr: 'Devise' },
        { key: 'outputTaxNet', headerAr: 'ضريبة المخرجات', headerEn: 'Output Tax', headerFr: 'TVA collectée' },
        { key: 'recoverableInputTaxNet', headerAr: 'مدخلات مستردة', headerEn: 'Recoverable Input', headerFr: 'TVA déductible' },
        { key: 'netVatPosition', headerAr: 'صافي المركز الضريبي', headerEn: 'Net Tax Position', headerFr: 'Position fiscale nette' },
        { key: 'passThroughGrandTotal', headerAr: 'العابرة', headerEn: 'Pass-Through', headerFr: 'Taxes de passage' },
        { key: 'liabilitiesOutstandingOpenTotal', headerAr: 'المفتوح للسداد', headerEn: 'Open Liabilities', headerFr: 'Dettes ouvertes' },
        { key: 'remittancesNetTotal', headerAr: 'التوريدات', headerEn: 'Remittances', headerFr: 'Versements' },
      ],
      rows,
      summaryPairs: displayedCurrencies.map((c) => ({
        label: `صافي المركز الضريبي (${c})`,
        value: formatMoney(report.byCurrency[c].netVatPosition, c),
      })),
    });
  };

  const drilldownRows = useMemo(() => {
    if (!drilldownModal) return [];
    const curReport = report.byCurrency[drilldownModal.currency];
    const ids = curReport.drilldownIds;
    if (drilldownModal.kind === 'CUSTOMER_INVOICES') {
      const set = new Set(ids.customerInvoiceIds);
      return (snapshot.customerInvoices ?? [])
        .filter((i) => set.has(i.id))
        .map((i) => ({
          ref: i.invoiceNumber,
          date: formatDate(i.issueDate),
          party: i.customerName,
          amount: formatMoney(i.outputTaxAmount ?? 0, i.currency),
          extra: `إجمالي الفاتورة: ${formatMoney(i.totalAmount, i.currency)}`,
        }));
    }
    if (drilldownModal.kind === 'SUPPLIER_INVOICES') {
      const set = new Set(ids.supplierInvoiceIds);
      return (snapshot.supplierInvoices ?? [])
        .filter((i) => set.has(i.id))
        .map((i) => ({
          ref: i.invoiceNumber,
          date: formatDate(i.issueDate),
          party: i.supplierName,
          amount: formatMoney((i.recoverableInputTaxAmount ?? 0) + (i.nonRecoverableInputTaxAmount ?? 0), i.currency),
          extra: `مسترد: ${formatMoney(i.recoverableInputTaxAmount ?? 0, i.currency)} | غير مسترد: ${formatMoney(i.nonRecoverableInputTaxAmount ?? 0, i.currency)}`,
        }));
    }
    if (drilldownModal.kind === 'LIABILITIES' || drilldownModal.kind === 'OPEN_LIABILITIES') {
      const set = new Set(
        drilldownModal.kind === 'OPEN_LIABILITIES' ? ids.openLiabilityEntryIds : ids.liabilityEntryIds
      );
      return (snapshot.taxLiabilityEntries ?? [])
        .filter((e) => set.has(e.id))
        .map((e) => ({
          ref: e.entryNumber,
          date: formatDate(e.recognitionDate),
          party: e.sourceReferenceNumber,
          amount: formatMoney(drilldownModal.kind === 'OPEN_LIABILITIES' ? e.remainingAmount : e.signedImpactAmount, e.currency),
          extra: `${e.category} — ${e.status}`,
        }));
    }
    if (drilldownModal.kind === 'REMITTANCES') {
      const set = new Set(ids.remittanceIds);
      return (snapshot.taxRemittances ?? [])
        .filter((r) => set.has(r.id))
        .map((r) => ({
          ref: r.remittanceNumber,
          date: formatDate(r.remittanceDate),
          party: r.authorityOrRecipientName,
          amount: formatMoney(r.totalAmount, r.currency),
          extra: `${r.financialAccountName} — ${r.status}`,
        }));
    }
    if (drilldownModal.kind === 'WITHHOLDING') {
      const set = new Set(ids.withholdingRecordIds);
      return (snapshot.withholdingTaxRecords ?? [])
        .filter((w) => set.has(w.id))
        .map((w) => ({
          ref: w.referenceNumber,
          date: formatDate(w.effectiveDate),
          party: w.beneficiaryName,
          amount: formatMoney(w.withheldAmount, w.currency),
          extra: `${w.sourceReferenceNumber} — ${w.status}`,
        }));
    }
    if (drilldownModal.kind === 'TAX_ADJUSTMENTS') {
      const set = new Set(ids.taxAdjustmentIds);
      return (snapshot.taxAdjustments ?? [])
        .filter((t) => set.has(t.id))
        .map((t) => ({
          ref: t.referenceNumber,
          date: formatDate(t.createdAt),
          party: t.sourceType,
          amount: formatMoney(t.taxDeltaAmount, t.currency),
          extra: t.policyTreatmentNoteAr,
        }));
    }
    return [];
  }, [drilldownModal, report, snapshot]);

  return (
    <div className="space-y-5" data-testid="tax-analytics-reports-panel">
      {/* Operational Disclaimer Banner */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-3">
        <Info className="w-4 h-4 text-amber-800 mt-0.5 shrink-0" />
        <div className="text-xs text-amber-950 leading-relaxed">
          <span className="font-bold">تنبيه تشغيلي: </span>
          {report.operationalDisclaimerAr}
        </div>
      </div>

      {/* Filters & Export Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
              <FileBarChart className="w-4 h-4 text-[#6E1423]" />
              <span>مركز التقارير الضريبية والمطابقة (10 تقارير متخصصة — SAR / MAD)</span>
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              بيانات مشتقة حصراً من الفواتير والتسويات ودفتر الالتزامات — بدون جمع بين عملتين مختلفتين.
            </p>
          </div>
          {capabilities.canExportTaxReports && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                data-testid="tax-report-excel-btn"
                className="px-3.5 py-2 rounded-xl bg-[#0D684E] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>تصدير Excel</span>
              </button>
              <button
                type="button"
                onClick={handlePrintReport}
                data-testid="tax-report-print-btn"
                className="px-3.5 py-2 rounded-xl bg-[#0F1D3A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة / PDF</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">الفترة الضريبية</label>
            <select
              value={periodId}
              onChange={(e) => {
                const pid = e.target.value;
                setPeriodId(pid);
                const p = periods.find((item) => item.id === pid);
                if (p) {
                  setStartDate(p.startDate);
                  setEndDate(p.endDate);
                }
              }}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white"
            >
              <option value="">كل الفترات</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>{p.periodCode} — {p.labelAr}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">من تاريخ</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">إلى تاريخ</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">العملة</label>
            <select
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value as 'ALL' | CurrencyCode)}
              data-testid="tax-analytics-currency-filter"
              className="w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white font-mono"
            >
              <option value="ALL">SAR & MAD (منفصلتان)</option>
              <option value="SAR">SAR فقط</option>
              <option value="MAD">MAD فقط</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">فئة الالتزام</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'ALL' | TaxLiabilityEntryCategory)}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white"
            >
              <option value="ALL">جميع الفئات</option>
              <option value="OUTPUT_TAX">ضريبة المخرجات</option>
              <option value="RECOVERABLE_INPUT_TAX">مدخلات مستردة</option>
              <option value="NON_RECOVERABLE_INPUT_TAX">مدخلات غير مستردة</option>
              <option value="PASS_THROUGH_GOVERNMENT">عابرة للحكومة</option>
              <option value="PASS_THROUGH_SUPPLIER">عابرة للمورد</option>
              <option value="PASS_THROUGH_OTHER">رسوم عابرة أخرى</option>
              <option value="WITHHOLDING_TAX_PAYABLE">استقطاع من المنبع</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleResetFilters}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة ضبط</span>
            </button>
          </div>
        </div>
      </div>

      {/* Currency-Isolated Reports (SAR vs MAD) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {displayedCurrencies.map((cur) => {
          const r = report.byCurrency[cur];
          return (
            <div key={cur} className="bg-white rounded-2xl border border-slate-200 overflow-hidden" data-testid={`tax-report-card-${cur}`}>
              <div className="px-4 py-3 bg-[#0F1D3A] text-white flex items-center justify-between">
                <div>
                  <div className="font-mono font-bold text-sm">التقارير الضريبية بعملة {cur}</div>
                  <div className="text-[11px] text-slate-300">
                    فواتير العملاء: {r.customerInvoicesCount} | فواتير الموردين: {r.supplierInvoicesCount} | التسويات: {r.taxAdjustmentsCount}
                  </div>
                </div>
                <div className="text-left">
                  <div className="text-[11px] text-slate-300">صافي المركز الضريبي (1)</div>
                  <div className="font-mono font-bold text-base tabular-nums">{formatMoney(r.netVatPosition, cur)}</div>
                </div>
              </div>

              <div className="p-4 space-y-4 text-xs">
                {/* Reports 1..5: Tax Position & Pass-Through */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-[#0F1D3A]">
                      <span>2. ضريبة المخرجات (Output Tax)</span>
                      <button
                        type="button"
                        onClick={() => setDrilldownModal({ currency: cur, kind: 'CUSTOMER_INVOICES', title: `تفاصيل فواتير المخرجات (${cur})` })}
                        className="text-[11px] text-[#6E1423] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> تفصيل
                      </button>
                    </div>
                    <div className="flex justify-between text-slate-600"><span>الأصلي:</span><span className="font-mono tabular-nums">{formatMoney(r.outputTaxOriginal, cur)}</span></div>
                    <div className="flex justify-between text-slate-600"><span>تسويات:</span><span className="font-mono tabular-nums">{formatMoney(r.outputTaxAdjustmentsDelta, cur)}</span></div>
                    <div className="flex justify-between font-bold text-slate-900 border-t border-slate-100 pt-1">
                      <span>الصافي:</span><span className="font-mono tabular-nums">{formatMoney(r.outputTaxNet, cur)}</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-[#0F1D3A]">
                      <span>3 و4. ضريبة المدخلات (Input Tax)</span>
                      <button
                        type="button"
                        onClick={() => setDrilldownModal({ currency: cur, kind: 'SUPPLIER_INVOICES', title: `تفاصيل فواتير الموردين (${cur})` })}
                        className="text-[11px] text-[#6E1423] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> تفصيل
                      </button>
                    </div>
                    <div className="flex justify-between text-slate-600"><span>مدخلات قابلة للاسترداد:</span><span className="font-mono text-[#0D684E] tabular-nums">{formatMoney(r.recoverableInputTaxNet, cur)}</span></div>
                    <div className="flex justify-between text-slate-600"><span>مدخلات غير مستردة (تكلفة):</span><span className="font-mono text-amber-700 tabular-nums">{formatMoney(r.nonRecoverableInputTaxNet, cur)}</span></div>
                    <div className="flex justify-between font-bold text-slate-900 border-t border-slate-100 pt-1">
                      <span>إجمالي المدخلات:</span><span className="font-mono tabular-nums">{formatMoney(r.recoverableInputTaxNet + r.nonRecoverableInputTaxNet, cur)}</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                    <div className="font-bold text-[#0F1D3A]">5. الضرائب والرسوم العابرة + رسوم الوسيط</div>
                    <div className="flex justify-between text-slate-600"><span>عابرة للحكومة:</span><span className="font-mono tabular-nums">{formatMoney(r.passThroughGovernmentTotal, cur)}</span></div>
                    <div className="flex justify-between text-slate-600"><span>عابرة للمورد:</span><span className="font-mono tabular-nums">{formatMoney(r.passThroughSupplierTotal, cur)}</span></div>
                    <div className="flex justify-between text-slate-600"><span>رسوم إيرادية للوسيط:</span><span className="font-mono text-[#0D684E] tabular-nums">{formatMoney(r.brokerFeeRevenueTotal, cur)}</span></div>
                    <div className="flex justify-between font-bold text-slate-900 border-t border-slate-100 pt-1">
                      <span>إجمالي العابرة:</span><span className="font-mono tabular-nums">{formatMoney(r.passThroughGrandTotal, cur)}</span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-[#0F1D3A]">
                      <span>6 و7 و8 و9. الالتزامات والتوريدات</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDrilldownModal({ currency: cur, kind: 'OPEN_LIABILITIES', title: `الالتزامات المفتوحة (${cur})` })}
                          className="text-[11px] text-[#6E1423] hover:underline cursor-pointer"
                        >
                          المفتوحة
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrilldownModal({ currency: cur, kind: 'REMITTANCES', title: `التوريدات (${cur})` })}
                          className="text-[11px] text-[#0D684E] hover:underline cursor-pointer"
                        >
                          التوريدات
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between text-slate-600"><span>التزامات مفتوحة غير مسددة:</span><span className="font-mono font-bold text-[#6E1423] tabular-nums">{formatMoney(r.liabilitiesOutstandingOpenTotal, cur)}</span></div>
                    <div className="flex justify-between text-slate-600"><span>صافي التوريدات المرحلة:</span><span className="font-mono text-[#0D684E] tabular-nums">{formatMoney(r.remittancesNetTotal, cur)}</span></div>
                    <div className="flex justify-between text-slate-600"><span>صافي الاستقطاع من المنبع:</span><span className="font-mono tabular-nums">{formatMoney(r.withholdingNetTotal, cur)}</span></div>
                    <div className="flex justify-between text-slate-600">
                      <span>أثر التسويات الضريبية:</span>
                      <button
                        type="button"
                        onClick={() => setDrilldownModal({ currency: cur, kind: 'TAX_ADJUSTMENTS', title: `التسويات الضريبية (${cur})` })}
                        className="font-mono text-[#0F1D3A] hover:underline tabular-nums cursor-pointer"
                      >
                        {formatMoney(r.taxAdjustmentsNetDelta, cur)}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Report 10: Period Reconciliation */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <div className="font-bold text-[#0F1D3A]">10. تقرير المطابقة الضريبية (Reconciliation Summary — {cur})</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-600">فارق المخرجات (فواتير مقابل الدفتر):</span>
                      <span className="font-mono font-bold tabular-nums">{formatMoney(r.periodReconciliationSummary.unrecognizedInvoiceOutputTaxDelta, cur)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">فارق المدخلات (فواتير مقابل الدفتر):</span>
                      <span className="font-mono font-bold tabular-nums">{formatMoney(r.periodReconciliationSummary.unrecognizedInvoiceInputTaxDelta, cur)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">رصيد المخرجات والعابرة المفتوح:</span>
                      <span className="font-mono font-bold text-[#6E1423] tabular-nums">{formatMoney(r.periodReconciliationSummary.openOutputAndPassThroughBalance, cur)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">تسويات تجارية / مقاصات:</span>
                      <span className="font-mono tabular-nums">{formatMoney(r.commercialAdjustmentsTotal + r.debtWriteOffsTotal + r.clientSupplierOffsetsTotal, cur)}</span>
                    </div>
                  </div>
                </div>

                {/* Monthly Breakdown Table (Report 1) */}
                <div>
                  <div className="font-bold text-[#0F1D3A] mb-2">1. تفصيل ملخص الفترات الشهرية ({cur})</div>
                  {r.periodBreakdownRows.length === 0 ? (
                    <div className="text-[11px] text-slate-500 p-3 border border-slate-100 rounded-xl text-center">
                      لا توجد حركات مسجلة ضمن هذا الفلتر بعملة {cur}.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-[11px] text-right border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                            <th className="py-2 px-2.5">الشهر</th>
                            <th className="py-2 px-2.5">المخرجات</th>
                            <th className="py-2 px-2.5">مدخلات مستردة</th>
                            <th className="py-2 px-2.5">الصافي</th>
                            <th className="py-2 px-2.5">العابرة</th>
                            <th className="py-2 px-2.5">التوريدات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {r.periodBreakdownRows.map((row) => (
                            <tr key={row.periodKey}>
                              <td className="py-1.5 px-2.5 font-mono font-bold text-[#0F1D3A]">{row.periodLabelAr}</td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums">{formatMoney(row.outputTaxTotal, cur)}</td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums text-[#0D684E]">{formatMoney(row.recoverableInputTaxTotal, cur)}</td>
                              <td className="py-1.5 px-2.5 font-mono font-bold tabular-nums text-[#6E1423]">{formatMoney(row.netTaxPosition, cur)}</td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums">{formatMoney(row.passThroughTotal, cur)}</td>
                              <td className="py-1.5 px-2.5 font-mono tabular-nums">{formatMoney(row.remittancesPostedTotal, cur)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Drill-down Modal */}
      <UnifiedModal
        open={Boolean(drilldownModal)}
        onClose={() => setDrilldownModal(null)}
        title={drilldownModal?.title ?? 'التفاصيل'}
        maxWidth="2xl"
      >
        {drilldownModal && (
          <div className="space-y-3 text-xs">
            {drilldownRows.length === 0 ? (
              <EmptyState title="لا توجد سجلات تفصيلية مطابقة" description="عدّل نطاق التاريخ أو الفلاتر لعرض السجلات." />
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <th className="py-2 px-3">المرجع</th>
                      <th className="py-2 px-3">التاريخ</th>
                      <th className="py-2 px-3">الطرف / المصدر</th>
                      <th className="py-2 px-3">الأثر الضريبي</th>
                      <th className="py-2 px-3">ملاحظات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {drilldownRows.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-mono font-bold text-[#0F1D3A]">{row.ref}</td>
                        <td className="py-2 px-3 font-mono text-slate-600">{row.date}</td>
                        <td className="py-2 px-3 font-semibold text-slate-800">{row.party}</td>
                        <td className="py-2 px-3 font-mono font-bold tabular-nums text-[#6E1423]">{row.amount}</td>
                        <td className="py-2 px-3 text-[11px] text-slate-600">{row.extra}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </UnifiedModal>
    </div>
  );
};
