import React, { useEffect, useState } from 'react';
import {
  X,
  Sliders,
  CheckCircle2,
  RotateCcw,
  Layout,
  Eye,
  EyeOff,
  Bookmark,
  Trash2,
  Star,
  SlidersHorizontal,
} from 'lucide-react';
import {
  PersonalizedWorkspaceService,
  DashboardWidgetConfig,
  SmartSavedView,
  WorkspaceDensityPreference,
} from '../services/personalizedWorkspaceService';
import { densityBus, toastBus, useUiDensity } from '../utils/irmUiHelpers';

interface PersonalizedWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefresh: () => void;
}

export const PersonalizedWorkspaceModal: React.FC<PersonalizedWorkspaceModalProps> = ({
  isOpen,
  onClose,
  onRefresh,
}) => {
  const [widgets, setWidgets] = useState<DashboardWidgetConfig[]>(() =>
    PersonalizedWorkspaceService.getDashboardWidgets()
  );
  const [allSavedViews, setAllSavedViews] = useState<SmartSavedView[]>(() =>
    PersonalizedWorkspaceService.getAllSavedViews()
  );
  const { mode: densityMode } = useUiDensity();

  useEffect(() => {
    if (!isOpen) return;
    setWidgets(PersonalizedWorkspaceService.getDashboardWidgets());
    setAllSavedViews(PersonalizedWorkspaceService.getAllSavedViews());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleToggleWidget = (id: string) => {
    const next = widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    setWidgets(next);
    PersonalizedWorkspaceService.updateDashboardWidgets(next);
    toastBus.show('تم تحديث إظهار عناصر لوحة التحكم بنجاح', 'success');
    onRefresh();
  };

  const handleMoveWidget = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= widgets.length) return;
    const next = [...widgets];
    const temp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = temp;
    next.forEach((w, idx) => {
      w.order = idx + 1;
    });
    setWidgets(next);
    PersonalizedWorkspaceService.updateDashboardWidgets(next);
    toastBus.show('تم إعادة ترتيب عناصر لوحة التحكم بنجاح', 'success');
    onRefresh();
  };

  const handleDeleteSavedView = (viewId: string) => {
    PersonalizedWorkspaceService.deleteSmartView(viewId);
    setAllSavedViews(PersonalizedWorkspaceService.getAllSavedViews());
    toastBus.show('تم حذف طريقة العرض المحفوظة بنجاح', 'info');
    onRefresh();
  };

  const handleToggleDefaultView = (view: SmartSavedView) => {
    const nextId = view.isDefault ? null : view.id;
    PersonalizedWorkspaceService.setDefaultSavedView(view.module, nextId);
    setAllSavedViews(PersonalizedWorkspaceService.getAllSavedViews());
    toastBus.show('تم تحديث طريقة العرض الافتراضية للقسم', 'success');
    onRefresh();
  };

  const handleReset = () => {
    PersonalizedWorkspaceService.resetAllPreferences();
    densityBus.syncForUser(PersonalizedWorkspaceService.getActiveUserContext());
    setWidgets(PersonalizedWorkspaceService.getDashboardWidgets());
    setAllSavedViews([]);
    toastBus.show('تمت استعادة الإعدادات الافتراضية لجميع مساحات العمل بنجاح', 'success');
    onRefresh();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تخصيص مساحة العمل الذكية"
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-2 sm:p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-[#0F1D3A] rounded-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden my-auto overscroll-contain">
        {/* Header */}
        <div className="bg-[#0F1D3A] text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sliders className="w-5 h-5 text-[#C9A84C] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                تخصيص مساحة العمل الذكية (Personalized Workspace)
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                ترتيب لوحة التحكم، إدارة طرق العرض المحفوظة، وتفضيلات كثافة البيانات لكل مستخدم
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 sm:p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 space-y-5 text-xs flex-1 overflow-y-auto overscroll-contain">
          {/* Section 0: Information Density Preference */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h3 className="font-bold text-[#0F1D3A] flex items-center gap-1.5 text-sm">
                <SlidersHorizontal className="w-4 h-4 text-[#6E1423] shrink-0" />
                <span>تفضيل كثافة عرض المعلومات (Information Density)</span>
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'COMFORTABLE', labelAr: 'مريح (Comfortable)', desc: 'تباعد واسع للمراجعة الهادئة' },
                  { id: 'STANDARD', labelAr: 'قياسي (Standard)', desc: 'توازن مثالي للعمل اليومي' },
                  { id: 'COMPACT', labelAr: 'مدمج (Compact)', desc: 'أعلى كثافة بيانات للجداول الكبيرة' },
                ] as Array<{ id: WorkspaceDensityPreference; labelAr: string; desc: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`modal-density-${item.id.toLowerCase()}`}
                  onClick={() => {
                    densityBus.setMode(item.id);
                    PersonalizedWorkspaceService.setUserDensityPreference(item.id);
                    toastBus.show(`تم ضبط كثافة الواجهة إلى الوضع: ${item.labelAr}`, 'info');
                  }}
                  className={`p-3 rounded-xl border text-start cursor-pointer transition-all ${
                    densityMode === item.id
                      ? 'bg-[#0F1D3A] text-white border-[#0F1D3A] shadow-sm'
                      : 'bg-[#FAF8F5] text-[#0F1D3A] border-slate-200 hover:border-[#0F1D3A]'
                  }`}
                >
                  <div className="font-bold">{item.labelAr}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      densityMode === item.id ? 'text-[#C9A84C]' : 'text-slate-500'
                    }`}
                  >
                    {item.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Section 1: Dashboard Customization */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h3 className="font-bold text-[#0F1D3A] flex items-center gap-1.5 text-sm">
                <Layout className="w-4 h-4 text-[#0D684E] shrink-0" />
                <span>تخصيص وترتيب أدوات لوحة التحكم (Dashboard Widgets)</span>
              </h3>
              <span className="text-[11px] text-slate-500">رتب العناصر صعوداً وهبوطاً</span>
            </div>
            <div className="space-y-2">
              {widgets.map((widget, idx) => (
                <div
                  key={widget.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-[#FAF8F5] border border-slate-200"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#0F1D3A] text-white font-mono text-[11px] flex items-center justify-center font-bold shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-bold text-[#0F1D3A] truncate">{widget.labelAr}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleWidget(widget.id)}
                      className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                        widget.visible
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {widget.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      <span>{widget.visible ? 'ظاهر' : 'مخفي'}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveWidget(idx, 'up')}
                        aria-label="تحريك لأعلى"
                        className="px-2.5 py-1.5 rounded bg-white border border-slate-300 disabled:opacity-40 cursor-pointer"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        disabled={idx === widgets.length - 1}
                        onClick={() => handleMoveWidget(idx, 'down')}
                        aria-label="تحريك لأسفل"
                        className="px-2.5 py-1.5 rounded bg-white border border-slate-300 disabled:opacity-40 cursor-pointer"
                      >
                        ▼
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Saved Views Overview across Operational Modules */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h3 className="font-bold text-[#0F1D3A] flex items-center gap-1.5 text-sm">
                <Bookmark className="w-4 h-4 text-[#C9A84C] shrink-0" />
                <span>طرق العرض الذكية المحفوظة للمستخدم الحالي ({allSavedViews.length})</span>
              </h3>
            </div>
            {allSavedViews.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-dashed border-slate-300 text-center text-slate-500">
                لا توجد طرق عرض محفوظة حتى الآن. يمكنك حفظ أي توليفة فلاتر وأعمدة وترتيب من شريط أدوات الجداول التشغيلية.
              </div>
            ) : (
              <div className="space-y-2">
                {allSavedViews.map((sv) => (
                  <div
                    key={sv.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F5] border border-slate-200"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-[#0F1D3A] text-white text-[10px] font-mono font-bold">
                        {sv.module}
                      </span>
                      <span className="font-bold text-[#0F1D3A] truncate">{sv.name}</span>
                      {sv.isDefault && (
                        <span className="px-1.5 py-0.5 rounded bg-[#C9A84C]/30 text-[#0F1D3A] text-[10px] font-bold">
                          افتراضي
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleDefaultView(sv)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          sv.isDefault
                            ? 'bg-[#C9A84C] text-[#0F1D3A]'
                            : 'bg-white border border-slate-300 text-slate-700'
                        }`}
                      >
                        <Star className="w-3 h-3" />
                        <span>{sv.isDefault ? 'افتراضي' : 'تعيين كافتراضي'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedView(sv.id)}
                        className="px-2 py-1 rounded bg-rose-50 border border-rose-200 text-[#6E1423] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0 text-xs">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>استعادة الافتراضي لجميع الأقسام</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#0F1D3A] hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-[#C9A84C]" />
            <span>حفظ وإغلاق</span>
          </button>
        </div>
      </div>
    </div>
  );
};
