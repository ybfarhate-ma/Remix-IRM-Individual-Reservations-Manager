import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  FileBarChart,
  Landmark,
  ReceiptText,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import type { NavigationModuleId } from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { formatMoney } from '../utils/formatDate';
import { EnterpriseKpiCard, useUiDensity } from '../utils/irmUiHelpers';
import type { PrintableDocumentPayload } from './PrintableDocumentModal';
import { TaxRulesPanel } from './TaxRulesPanel';
import { TaxLedgerAndRemittancesPanel } from './TaxLedgerAndRemittancesPanel';
import { TaxAdjustmentsAndOffsetsPanel } from './TaxAdjustmentsAndOffsetsPanel';
import { TaxWithholdingAndPeriodsPanel } from './TaxWithholdingAndPeriodsPanel';
import { TaxAnalyticsReportsPanel } from './TaxAnalyticsReportsPanel';

export type TaxCenterTab =
  | 'RULES'
  | 'LEDGER_REMITTANCES'
  | 'ADJUSTMENTS_OFFSETS'
  | 'WITHHOLDING_PERIODS'
  | 'REPORTS';

interface TaxCenterViewProps {
  snapshot: IrmDatabaseSnapshot;
  onNavigate?: (module: NavigationModuleId, entityId?: string) => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
  initialTab?: TaxCenterTab;
}

export const TaxCenterView: React.FC<TaxCenterViewProps> = ({
  snapshot,
  onOpenPrintModal,
  initialTab = 'RULES',
}) => {
  const { tokens: density } = useUiDensity();
  const [activeTab, setActiveTab] = useState<TaxCenterTab>(initialTab);

  const capabilities = useMemo(
    () => irmRepository.getTaxGovernanceUserCapabilities(),
    [snapshot]
  );

  const governanceSummary = useMemo(
    () => irmRepository.getTaxGovernanceSummary(),
    [snapshot]
  );

  const openLiabilityItemsCount = useMemo(
    () =>
      (snapshot.taxLiabilityEntries ?? []).filter(
        (item) => item.status === 'OPEN' || item.status === 'PARTIALLY_SETTLED'
      ).length,
    [snapshot.taxLiabilityEntries]
  );

  const pendingGovernanceActionsCount = useMemo(() => {
    const pendingAdj = (snapshot.commercialAdjustments ?? []).filter(
      (a) => a.approvalStatus === 'PENDING_APPROVAL'
    ).length;
    const openPeriods = (snapshot.taxPeriods ?? []).filter(
      (p) => p.status === 'OPEN'
    ).length;
    return pendingAdj + openPeriods;
  }, [snapshot.commercialAdjustments, snapshot.taxPeriods]);

  const tabs: Array<{ id: TaxCenterTab; label: string; icon: React.ReactNode }> = [
    { id: 'RULES', label: 'قواعد الضرائب والرسوم', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { id: 'LEDGER_REMITTANCES', label: 'دفتر الالتزامات والتوريدات', icon: <Landmark className="w-4 h-4" /> },
    { id: 'ADJUSTMENTS_OFFSETS', label: 'التسويات والمقاصات', icon: <Scale className="w-4 h-4" /> },
    { id: 'WITHHOLDING_PERIODS', label: 'الاستقطاع والفترات الضريبية', icon: <CalendarRange className="w-4 h-4" /> },
    { id: 'REPORTS', label: 'التقارير والمطابقة الضريبية', icon: <FileBarChart className="w-4 h-4" /> },
  ];

  if (!capabilities.canViewTaxCenter) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3" data-testid="tax-center-rbac-denied">
        <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" />
        <h2 className="text-base font-bold text-[#0F1D3A]">صلاحية الوصول إلى مركز الضرائب والحوكمة مقيدة</h2>
        <p className="text-xs text-slate-600 max-w-lg mx-auto">
          الحساب الحالي ({capabilities.activeUserName}) لا يمتلك صلاحيات مالية أو إعدادات ضريبية للوصول إلى هذا القسم.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="tax-center-view">
      {/* Top Hero Header */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#0F1D3A]">
            <ReceiptText className="w-5 h-5 text-[#6E1423]" />
            <h2 className="text-lg font-extrabold tracking-tight">مركز الضرائب والرسوم والحوكمة المالية</h2>
          </div>
          <p className="text-xs text-slate-600">
            إدارة القواعد الضريبية، دفتر الالتزامات والتوريدات، التسويات التجارية، مقاصات العميل/المورد، الفترات الضريبية والتقارير التشغيلية بفصل كامل بين SAR وMAD.
          </p>
        </div>

        {/* Concise User & Strict Currency Separation Indicator (KPI strip below displays SAR/MAD net tax positions once) */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-xl border border-[#E2E0D8] bg-[#FAF8F5] font-semibold text-[#0F1D3A]">
            المستخدم: {capabilities.activeUserName}
          </span>
          <span className="px-3 py-1.5 rounded-xl border border-[#E2E0D8] bg-[#FAF8F5] font-mono font-bold text-[#6E1423]">
            SAR | MAD (فصل عملات صارم)
          </span>
        </div>
      </div>

      {/* Enterprise Tax Governance & Action-Required KPI Strip */}
      <div
        data-testid="tax-center-kpi-strip"
        className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${density.gridGap}`}
      >
        <EnterpriseKpiCard
          label="المركز الضريبي والالتزامات (SAR)"
          value={formatMoney(governanceSummary.SAR.netBrokerTaxPayablePosition, 'SAR')}
          subtext={`مخرجات: ${formatMoney(governanceSummary.SAR.outputTaxLiabilityOpen, 'SAR')} · عابرة: ${formatMoney(governanceSummary.SAR.passThroughLiabilityOpen, 'SAR')}`}
          tone="navy"
          onClick={() => setActiveTab('LEDGER_REMITTANCES')}
        />
        <EnterpriseKpiCard
          label="المركز الضريبي والالتزامات (MAD)"
          value={formatMoney(governanceSummary.MAD.netBrokerTaxPayablePosition, 'MAD')}
          subtext={`مخرجات: ${formatMoney(governanceSummary.MAD.outputTaxLiabilityOpen, 'MAD')} · عابرة: ${formatMoney(governanceSummary.MAD.passThroughLiabilityOpen, 'MAD')}`}
          tone="burgundy"
          onClick={() => setActiveTab('LEDGER_REMITTANCES')}
        />
        <EnterpriseKpiCard
          label="بنود التزامات مفتوحة للتوريد"
          value={openLiabilityItemsCount}
          subtext="ضرائب محصلة ورسوم عابرة بانتظار التوريد"
          tone="amber"
          onClick={() => setActiveTab('LEDGER_REMITTANCES')}
        />
        <EnterpriseKpiCard
          label="تسويات وفترات ضريبية للمراجعة"
          value={pendingGovernanceActionsCount}
          subtext={`قواعد نشطة: ${(snapshot.taxAndFeeRules ?? []).filter((r) => r.isActive).length}`}
          tone="emerald"
          onClick={() => setActiveTab('ADJUSTMENTS_OFFSETS')}
        />
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-2 flex flex-wrap items-center gap-1.5">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              data-testid={`tax-tab-${tab.id}`}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#0F1D3A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F1D3A]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'RULES' && (
        <TaxRulesPanel snapshot={snapshot} capabilities={capabilities} />
      )}
      {activeTab === 'LEDGER_REMITTANCES' && (
        <TaxLedgerAndRemittancesPanel snapshot={snapshot} capabilities={capabilities} />
      )}
      {activeTab === 'ADJUSTMENTS_OFFSETS' && (
        <TaxAdjustmentsAndOffsetsPanel snapshot={snapshot} capabilities={capabilities} />
      )}
      {activeTab === 'WITHHOLDING_PERIODS' && (
        <TaxWithholdingAndPeriodsPanel snapshot={snapshot} capabilities={capabilities} />
      )}
      {activeTab === 'REPORTS' && (
        <TaxAnalyticsReportsPanel
          snapshot={snapshot}
          capabilities={capabilities}
          onOpenPrintModal={onOpenPrintModal}
        />
      )}
    </div>
  );
};
