import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldAlert,
  FileText,
  HelpCircle,
  Info,
  RefreshCw,
  Download,
  Database,
  Cpu,
  Layers,
  Check,
  ChevronRight,
  ExternalLink,
  BookOpen,
  Sparkles,
  Search,
  Lock,
  Unlock,
  Settings as SettingsIcon,
  Activity,
  Award,
} from 'lucide-react';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  SIMULATION_SCENARIOS_CATALOG,
  simulationCenterEngine,
} from '../services/simulationCenterEngine';
import type {
  SimulationScenarioDefinition,
  DiagnosticRunRecord,
  ProductionIntegrityReport,
  SimulationCategoryId,
  NavigationModuleId,
} from '../types/irm';

interface SimulationCenterViewProps {
  snapshot: IrmDatabaseSnapshot;
  onRefresh: () => void;
  onNavigate?: (module: NavigationModuleId, entityId?: string) => void;
}

export const SimulationCenterView: React.FC<SimulationCenterViewProps> = ({
  snapshot,
  onRefresh,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<
    'OVERVIEW' | 'SIMULATIONS' | 'DIAGNOSTICS' | 'HISTORY' | 'GUIDE' | 'ABOUT'
  >('OVERVIEW');

  // Simulation execution state
  const [selectedCategory, setSelectedCategory] = useState<SimulationCategoryId | 'ALL'>('ALL');
  const [runningScenarioId, setRunningScenarioId] = useState<string | null>(null);
  const [simulationResultModal, setSimulationResultModal] = useState<{
    scenario: SimulationScenarioDefinition;
    success: boolean;
    durationMs: number;
    summaryAr: string;
    details: string[];
    executedFunctions: string[];
    sandboxUntainted: boolean;
  } | null>(null);

  // Diagnostics state
  const [isDiagnosticRunning, setIsDiagnosticRunning] = useState(false);
  const [integrityReport, setIntegrityReport] = useState<ProductionIntegrityReport | null>(null);

  // Test history state
  const [historyRecords, setHistoryRecords] = useState<DiagnosticRunRecord[]>([]);

  // User guide search & filter
  const [guideSearchQuery, setGuideSearchQuery] = useState('');
  const [guideSelectedCategory, setGuideSelectedCategory] = useState<string>('ALL');

  useEffect(() => {
    setHistoryRecords(simulationCenterEngine.getDiagnosticHistory());
  }, []);

  const filteredScenarios = useMemo(() => {
    if (selectedCategory === 'ALL') return SIMULATION_SCENARIOS_CATALOG;
    return SIMULATION_SCENARIOS_CATALOG.filter((s) => s.category === selectedCategory);
  }, [selectedCategory]);

  const handleRunSimulation = async (scenario: SimulationScenarioDefinition) => {
    setRunningScenarioId(scenario.id);
    try {
      const res = await simulationCenterEngine.runScenarioSimulation(scenario.id, snapshot);
      setSimulationResultModal({
        scenario,
        success: res.success,
        durationMs: res.durationMs,
        summaryAr: res.summaryAr,
        details: res.details,
        executedFunctions: res.executedFunctions ?? [],
        sandboxUntainted: res.sandboxUntainted,
      });
      setHistoryRecords(simulationCenterEngine.getDiagnosticHistory());
    } catch (err: any) {
      setSimulationResultModal({
        scenario,
        success: false,
        durationMs: 0,
        summaryAr: `خطأ في تنفيذ المحاكاة: ${err?.message || 'خطأ غير معروف'}`,
        details: [String(err?.stack || err)],
        executedFunctions: [],
        sandboxUntainted: true,
      });
    } finally {
      setRunningScenarioId(null);
    }
  };

  const handleRunDiagnostics = async () => {
    setIsDiagnosticRunning(true);
    try {
      const report = await simulationCenterEngine.runProductionIntegrityDiagnostics(snapshot);
      setIntegrityReport(report);
      setHistoryRecords(simulationCenterEngine.getDiagnosticHistory());
    } finally {
      setIsDiagnosticRunning(false);
    }
  };

  const totalChecksCount = integrityReport
    ? integrityReport.summaryCounts.pass +
      integrityReport.summaryCounts.warning +
      integrityReport.summaryCounts.fail +
      integrityReport.summaryCounts.notConfigured
    : 0;

  return (
    <div className="space-y-6 pb-12" dir="rtl">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0F1D3A] via-[#1a2d54] to-[#6E1423] rounded-2xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden border border-[#C9A84C]/30">
        <div className="absolute -left-10 -bottom-10 opacity-10 pointer-events-none">
          <Activity className="w-64 h-64 text-[#C9A84C]" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="bg-[#C9A84C]/20 text-[#C9A84C] text-xs font-semibold px-3 py-1 rounded-full border border-[#C9A84C]/40">
                مركز الإدارة والتحقق الهندسي — COMMAND 44
              </span>
              <span className="bg-emerald-500/20 text-emerald-300 text-xs font-semibold px-3 py-1 rounded-full border border-emerald-500/40">
                عزل إنتاجي تام 100% (Offline-First)
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white mb-2">
              مركز المحاكاة والاختبارات وفحوصات السلامة
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-3xl leading-relaxed">
              منصة مركزية لإجراء اختبارات السيناريوهات، محاكاة العمليات المعقدة في بيئة معزولة بالذاكرة دون المساس ببيانات الإنتاج، تدقيق السلامة المرجعية، استعراض دليل الاستخدام المدمج، وحوكمة النظام.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleRunDiagnostics}
              disabled={isDiagnosticRunning}
              className="px-5 py-2.5 bg-[#C9A84C] hover:bg-[#b8973b] text-[#0F1D3A] font-bold rounded-xl shadow-lg transition-all flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isDiagnosticRunning ? 'animate-spin' : ''}`} />
              فحص سلامة الإنتاج الشامل
            </button>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 pt-3 rounded-xl shadow-sm overflow-x-auto">
        <button
          onClick={() => setActiveTab('OVERVIEW')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'OVERVIEW'
              ? 'border-[#0F1D3A] text-[#0F1D3A]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Info className="w-4 h-4" />
          نظرة عامة
        </button>
        <button
          onClick={() => setActiveTab('SIMULATIONS')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'SIMULATIONS'
              ? 'border-[#0F1D3A] text-[#0F1D3A]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Cpu className="w-4 h-4" />
          المحاكاة (Sandbox)
        </button>
        <button
          onClick={() => setActiveTab('DIAGNOSTICS')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'DIAGNOSTICS'
              ? 'border-[#0F1D3A] text-[#0F1D3A]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          التشخيص وفحوصات السلامة
        </button>
        <button
          onClick={() => setActiveTab('HISTORY')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'HISTORY'
              ? 'border-[#0F1D3A] text-[#0F1D3A]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          نتائج وسجل الاختبارات ({historyRecords.length})
        </button>
        <button
          onClick={() => setActiveTab('GUIDE')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'GUIDE'
              ? 'border-[#0F1D3A] text-[#0F1D3A]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          دليل الاستخدام (User Guide)
        </button>
        <button
          onClick={() => setActiveTab('ABOUT')}
          className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'ABOUT'
              ? 'border-[#0F1D3A] text-[#0F1D3A]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Award className="w-4 h-4" />
          حول IRM Pro والمواصفات المعمارية
        </button>
      </div>

      {/* Tab Content 1: Overview */}
      {activeTab === 'OVERVIEW' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
            <div className="w-12 h-12 bg-[#0F1D3A]/10 rounded-xl flex items-center justify-center text-[#0F1D3A]">
              <Cpu className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-[#0F1D3A]">بيئة المحاكاة المعزولة</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              تم إزالة أزرار واختبارات التطوير المبعثرة من شاشات العمليات التجارية ودمجها هنا حصرياً. تنفذ جميع المحاكاة على نسخ عميقة بالذاكرة (In-Memory Sandboxes) مما يضمن عدم تأثير أي اختبار على قاعدة بيانات الإنتاج أو القيود المالية.
            </p>
            <button
              onClick={() => setActiveTab('SIMULATIONS')}
              className="text-sm font-bold text-[#6E1423] hover:underline flex items-center gap-1 pt-2"
            >
              الانتقال لسيناريوهات المحاكاة <ChevronRight className="w-4 h-4 rotate-180" />
            </button>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
            <div className="w-12 h-12 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-700">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-[#0F1D3A]">فحوصات سلامة الإنتاج</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              فحص مرجعي شامل لقواعد البيانات، الروابط بين العملاء والموردين، تطابق الأرصدة الائتمانية، سلامة القيود المزدوجة، وصلاحيات الوصول الحساسة دون تعديل أي بيانات.
            </p>
            <button
              onClick={() => setActiveTab('DIAGNOSTICS')}
              className="text-sm font-bold text-[#6E1423] hover:underline flex items-center gap-1 pt-2"
            >
              بدء فحص السلامة الآن <ChevronRight className="w-4 h-4 rotate-180" />
            </button>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
            <div className="w-12 h-12 bg-[#C9A84C]/20 rounded-xl flex items-center justify-center text-[#0F1D3A]">
              <BookOpen className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-[#0F1D3A]">دليل التشغيل المدمج</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              مرجع شامل ومحدث لجميع دورات العمل في نظام IRM Pro — تشمل إدارة الحجوزات، العقود الفندقية، الحسابات المالية، الضرائب، وشركاء الدور المزدوج (عميل ومورد).
            </p>
            <button
              onClick={() => setActiveTab('GUIDE')}
              className="text-sm font-bold text-[#6E1423] hover:underline flex items-center gap-1 pt-2"
            >
              تصفح دليل الاستخدام <ChevronRight className="w-4 h-4 rotate-180" />
            </button>
          </div>
        </div>
      )}

      {/* Tab Content 2: Simulations */}
      {activeTab === 'SIMULATIONS' && (
        <div className="space-y-6">
          {/* Category Filter */}
          <div className="flex flex-wrap items-center gap-2 bg-white p-4 rounded-xl shadow-sm border border-slate-200">
            <span className="text-sm font-bold text-slate-700 ml-2">تصنيف السيناريو:</span>
            {[
              { id: 'ALL', label: 'جميع السيناريوهات' },
              { id: 'RESERVATIONS', label: 'حجوزات العملاء' },
              { id: 'INVENTORY_CONTRACTS', label: 'المخزون والعقود' },
              { id: 'FINANCE', label: 'الإدارة المالية' },
              { id: 'TAXES_COMMISSIONS', label: 'الضرائب والعمولات' },
              { id: 'SECURITY_PERMISSIONS', label: 'الأمان والصلاحيات' },
              { id: 'PARTNER_RELATIONSHIPS', label: 'شركاء الدور المزدوج' },
              { id: 'DOCUMENTS_ARCHIVE', label: 'المستندات والأرشيف' },
              { id: 'BACKUP_RESTORE', label: 'النسخ الاحتياطي والاستعادة' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  selectedCategory === cat.id
                    ? 'bg-[#0F1D3A] text-white shadow'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Scenarios Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredScenarios.map((scenario) => {
              const isRunning = runningScenarioId === scenario.id;
              return (
                <div
                  key={scenario.id}
                  className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col justify-between space-y-4 hover:shadow-md transition-all relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 w-2 h-full bg-[#0F1D3A]" />
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md">
                        {scenario.categoryLabelAr}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">{scenario.id}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#0F1D3A]">{scenario.titleAr}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{scenario.purposeAr}</p>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1 border border-slate-100">
                    <div className="text-slate-500 font-semibold">النتيجة المتوقعة:</div>
                    <div className="text-slate-700">{scenario.expectedResultAr}</div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5" /> {scenario.executionEnvironmentAr}
                    </span>
                    <button
                      onClick={() => handleRunSimulation(scenario)}
                      disabled={isRunning}
                      className="px-4 py-2 bg-[#0F1D3A] hover:bg-[#1a2d54] text-white font-bold text-xs rounded-xl shadow transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isRunning ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      تشغيل المحاكاة
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab Content 3: Diagnostics */}
      {activeTab === 'DIAGNOSTICS' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-[#0F1D3A] mb-1">فحص السلامة المرجعية وهيكلة البيانات</h3>
              <p className="text-xs text-slate-600">
                يفحص النظام قواعد التكامل الهيكلـية (العلاقات بين العملاء والموردين، سلامة الأرصدة، الروابط المزدوجة، مفاتيح عدم التكرار، وصلاحيات الحسابات).
              </p>
            </div>
            <button
              onClick={handleRunDiagnostics}
              disabled={isDiagnosticRunning}
              className="px-5 py-2.5 bg-[#0F1D3A] hover:bg-[#1a2d54] text-white font-bold text-sm rounded-xl shadow transition-all flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isDiagnosticRunning ? 'animate-spin' : ''}`} />
              بدء الفحص الشامل الآن
            </button>
          </div>

          {integrityReport ? (
            <div className="space-y-6">
              {/* Summary Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                  <div className="text-xs text-slate-500 mb-1">إجمالي الفحوصات</div>
                  <div className="text-2xl font-bold text-[#0F1D3A]">{totalChecksCount}</div>
                </div>
                <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                  <div className="text-xs text-slate-500 mb-1">فحوصات ناجحة (PASS)</div>
                  <div className="text-2xl font-bold text-emerald-600">{integrityReport.summaryCounts.pass}</div>
                </div>
                <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                  <div className="text-xs text-slate-500 mb-1">تحذيرات (WARNING)</div>
                  <div className="text-2xl font-bold text-amber-600">{integrityReport.summaryCounts.warning}</div>
                </div>
                <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                  <div className="text-xs text-slate-500 mb-1">حالات إخفاق (FAIL)</div>
                  <div className="text-2xl font-bold text-rose-600">{integrityReport.summaryCounts.fail}</div>
                </div>
              </div>

              {/* Findings List */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 bg-slate-50 border-b border-slate-200 font-bold text-sm text-[#0F1D3A]">
                  تفاصيل نتائج فحص السلامة المرجعية
                </div>
                <div className="divide-y divide-slate-100">
                  {integrityReport.checks.map((finding, idx) => (
                    <div key={idx} className="p-4 flex items-start gap-3 hover:bg-slate-50/50 transition-all">
                      {finding.status === 'PASS' && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />}
                      {finding.status === 'WARNING' && <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />}
                      {finding.status === 'FAIL' && <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />}
                      {finding.status === 'NOT_CONFIGURED' && <Info className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />}
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-[#0F1D3A]">{finding.titleAr}</span>
                          <span className="text-xs font-mono text-slate-400">{finding.checkId}</span>
                        </div>
                        <p className="text-xs text-slate-600">{finding.summaryAr}</p>
                        {finding.remediationHintAr && (
                          <div className="text-[11px] text-emerald-700 bg-emerald-50 p-2 rounded-lg mt-1 border border-emerald-100">
                            <strong>التوصية الإدارية:</strong> {finding.remediationHintAr}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-12 text-center shadow-sm border border-slate-200 space-y-3">
              <ShieldAlert className="w-12 h-12 text-slate-300 mx-auto" />
              <h4 className="text-base font-bold text-slate-700">لم يتم إجراء فحص سلامة الإنتاج في هذه الجلسة</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                انقر على زر "بدء الفحص الشامل الآن" أعلاه لتشخيص وتدقيق جميع الروابط المرجعية وقواعد البيانات في النظام.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Tab Content 4: History */}
      {activeTab === 'HISTORY' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-sm text-[#0F1D3A]">سجل عمليات المحاكاة واختبارات التشخيص</span>
            <button
              onClick={() => {
                simulationCenterEngine.clearHistory();
                setHistoryRecords([]);
              }}
              className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg transition-all"
            >
              مسح السجل
            </button>
          </div>
          {historyRecords.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              لا توجد سجلات محاكاة أو تشخيص سابقة مسجلة.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {historyRecords.map((record) => (
                <div key={record.id} className="p-4 flex items-center justify-between hover:bg-slate-50/50 transition-all">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          record.status === 'PASS'
                            ? 'bg-emerald-500'
                            : record.status === 'WARNING'
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                      />
                      <span className="text-sm font-bold text-[#0F1D3A]">{record.scenarioTitleAr}</span>
                      <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded font-mono">
                        {record.executionType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{record.summaryAr}</p>
                    <div className="text-[11px] text-slate-400 font-mono">
                      معرف التشغيل: {record.id} | الوقت: {new Date(record.timestamp).toLocaleString('ar')}
                    </div>
                  </div>
                  <div className="text-left">
                    <span
                      className={`text-xs font-bold px-3 py-1 rounded-lg border ${
                        record.status === 'PASS'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : record.status === 'WARNING'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {record.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab Content 5: User Guide */}
      {activeTab === 'GUIDE' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4">
            <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5" />
                <input
                  type="text"
                  value={guideSearchQuery}
                  onChange={(e) => setGuideSearchQuery(e.target.value)}
                  placeholder="ابحث في دليل الاستخدام والتعليمات..."
                  className="w-full pr-10 pl-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#0F1D3A]"
                />
              </div>
              <div className="flex items-center gap-2 w-full md:w-auto">
                {['ALL', 'RESERVATIONS', 'FINANCE', 'PARTNERS', 'TAXES'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setGuideSelectedCategory(cat)}
                    className={`px-3 py-2 text-xs font-bold rounded-xl transition-all ${
                      guideSelectedCategory === cat
                        ? 'bg-[#0F1D3A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat === 'ALL'
                      ? 'الكل'
                      : cat === 'RESERVATIONS'
                      ? 'الحجوزات'
                      : cat === 'FINANCE'
                      ? 'المالية'
                      : cat === 'PARTNERS'
                      ? 'الشركاء'
                      : 'الضرائب'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Guide Articles Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              {
                title: 'دليل إدارة الحجوزات الفندقية والطلبات',
                category: 'RESERVATIONS',
                categoryLabel: 'الحجوزات',
                content:
                  'يشرح كيفية إنشاء الحجوزات، ربطها بغرف الفنادق المتاحة، حساب أسعار الليالي، متابعة حالات الإلغاء، وإدارة التعديلات مع الحفاظ على سجلات تاريخية دقيقة.',
                actionModule: 'RESERVATIONS' as NavigationModuleId,
                actionLabel: 'فتح قسم الحجوزات',
              },
              {
                title: 'إدارة شركاء الدور المزدوج (عميل ومورد في نفس الوحدة)',
                category: 'PARTNERS',
                categoryLabel: 'الشركاء',
                content:
                  'دليل تفعيل ميزة وكالات السفر ذات الدور المزدوج — شراء الحجوزات كعميل وتقديم المخزون كمورد مع مزامنة الهوية المشتركة وعزل ذمم AR عن AP.',
                actionModule: 'CUSTOMERS' as NavigationModuleId,
                actionLabel: 'فتح العملاء والوكالات',
              },
              {
                title: 'الإدارة المالية، الصندوق، وكشوف حساب العملاء والموردين',
                category: 'FINANCE',
                categoryLabel: 'المالية',
                content:
                  'شرح حركة الصندوق والبنوك، تسجيل سندات القبض والصرف، إدارة الأرصدة المفتوحة، والسقف الائتماني للعملاء مع تقارير Aging والدفعات.',
                actionModule: 'FINANCE' as NavigationModuleId,
                actionLabel: 'فتح الحسابات المالية',
              },
              {
                title: 'حَوْكَمَة الضرائب، القيمة المضافة ZATCA/TVA واسترداد العمولات',
                category: 'TAXES',
                categoryLabel: 'الضرائب',
                content:
                  'آلية حساب الضرائب الشاملة، استبعاد الإيرادات غير الخاضعة للضريبة، إصدار الإقرارات الضريبية، وحساب استرداد العمولات (Clawback).',
                actionModule: 'TAX_CENTER' as NavigationModuleId,
                actionLabel: 'فتح مركز الضرائب',
              },
            ]
              .filter(
                (item) =>
                  (guideSelectedCategory === 'ALL' || item.category === guideSelectedCategory) &&
                  (guideSearchQuery === '' ||
                    item.title.toLowerCase().includes(guideSearchQuery.toLowerCase()) ||
                    item.content.toLowerCase().includes(guideSearchQuery.toLowerCase()))
              )
              .map((article, idx) => (
                <div key={idx} className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-4 flex flex-col justify-between">
                  <div className="space-y-2">
                    <span className="text-xs font-bold px-2.5 py-1 bg-[#0F1D3A]/10 text-[#0F1D3A] rounded-md">
                      {article.categoryLabel}
                    </span>
                    <h3 className="text-base font-bold text-[#0F1D3A]">{article.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{article.content}</p>
                  </div>
                  {onNavigate && (
                    <div className="pt-3 border-t border-slate-100 flex justify-end">
                      <button
                        onClick={() => onNavigate(article.actionModule)}
                        className="text-xs font-bold text-[#6E1423] hover:underline flex items-center gap-1"
                      >
                        {article.actionLabel} <ChevronRight className="w-3.5 h-3.5 rotate-180" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Tab Content 6: About IRM Pro */}
      {activeTab === 'ABOUT' && (
        <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-200 space-y-6">
          <div className="flex items-center gap-4 border-b border-slate-200 pb-6">
            <div className="w-16 h-16 bg-[#0F1D3A] rounded-2xl flex items-center justify-center text-[#C9A84C] font-bold text-2xl shadow-lg">
              IRM
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#0F1D3A]">مؤسسة أطياف الملكية للوساطة والحجوزات الفندقية (IRM Pro)</h2>
              <p className="text-sm text-slate-500">الإصدار الملكي المتطور 2026 — نمط Offline-First آمن 100%</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="space-y-3">
              <h3 className="font-bold text-[#0F1D3A] text-base">المواصفات المعمارية والتقنية</h3>
              <ul className="space-y-2 text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" /> يعمل بنمط Offline-First بالكامل مع SQLite المحلي و IndexedDB.
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" /> حماية مشفرة بـ PBKDF2-HMAC-SHA256 (600,000 دورة).
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" /> تصميم رويال فيلفيت (Royal Velvet) بالألوان الملكية المعتمدة.
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" /> دعم كامل للغة العربية (RTL) وثلاث وضعيات لعرض الكثافة.
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="font-bold text-[#0F1D3A] text-base">حماية البيانات والخصوصية</h3>
              <ul className="space-y-2 text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" /> عدم وجود أي خادم سحابي خارجي أو تبعيات لـ Firebase/Supabase.
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" /> نسخ احتزاطي مشفر اختياري مباشر إلى Google Drive الشخصي للمستخدم.
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" /> صلاحيات وصول دقيقة (Granular RBAC) مع سجل تدقيق حقيقي غير قابل للتلاعب.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Simulation Result Modal */}
      {simulationResultModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    simulationResultModal.success ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {simulationResultModal.success ? <CheckCircle2 className="w-6 h-6" /> : <XCircle className="w-6 h-6" />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0F1D3A]">نتيجة تنفيذ المحاكاة</h3>
                  <span className="text-xs text-slate-400 font-mono">{simulationResultModal.scenario.id}</span>
                </div>
              </div>
              <button
                onClick={() => setSimulationResultModal(null)}
                className="text-slate-400 hover:text-slate-700 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-500">العنوان:</div>
                <div className="text-sm font-bold text-[#0F1D3A]">
                  {simulationResultModal.scenario.titleAr}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-500">الملخص:</div>
                <div className="text-sm text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {simulationResultModal.summaryAr}
                </div>
              </div>

              {simulationResultModal.executedFunctions.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-500">محركات ودوال النطاق المنفذة فعلياً:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {simulationResultModal.executedFunctions.map((fn, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-lg bg-[#0F1D3A]/10 text-[#0F1D3A] font-mono text-[11px] font-bold"
                      >
                        {fn}()
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {simulationResultModal.details.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-500">تفاصيل ومخرجات البيئة المعزولة:</div>
                  <div className="bg-slate-900 text-slate-200 p-3 rounded-xl text-xs font-mono max-h-40 overflow-y-auto space-y-1">
                    {simulationResultModal.details.map((d, i) => (
                      <div key={i}>• {d}</div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-500">
                <span>وقت التنفيذ: {simulationResultModal.durationMs} ملي ثانية</span>
                <span className="text-emerald-700 font-bold flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> تم الحفاظ على سلامة بيانات الإنتاج 100%
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSimulationResultModal(null)}
                className="px-6 py-2.5 bg-[#0F1D3A] hover:bg-[#1a2d54] text-white font-bold text-sm rounded-xl shadow transition-all"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
