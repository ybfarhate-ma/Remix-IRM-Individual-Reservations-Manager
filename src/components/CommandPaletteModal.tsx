import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  LayoutDashboard,
  Calendar,
  Building2,
  Landmark,
  Wallet,
  Settings,
  FileBarChart,
  ArrowUpRight,
  History,
  Trash2,
  Command,
  Scale,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react';
import { NavigationModuleId } from '../types/irm';
import { RecentItemsService, RecentItem } from '../services/recentItemsService';
import { irmRepository } from '../repositories/irmRepository';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onQuickAction: (action: any) => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onQuickAction: _onQuickAction,
}) => {
  const [query, setQuery] = useState('');
  const [recentItems, setRecentItems] = useState<RecentItem[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeUser = irmRepository.getActiveUser();

  const modulesList: Array<{ id: NavigationModuleId; label: string; icon: any; subtitle: string }> = useMemo(
    () => [
      { id: 'DASHBOARD', label: 'لوحة التحكم', icon: LayoutDashboard, subtitle: 'المؤشرات الرئيسية والملخصات' },
      { id: 'RESERVATIONS', label: 'إدارة الحجوزات', icon: Calendar, subtitle: 'قائمة الحجوزات، التأكيد، والطلبات' },
      { id: 'CONTRACTS', label: 'العقود والمخزون الليلي', icon: Building2, subtitle: 'مخزون الفنادق، العقود، والتوافر' },
      { id: 'HOTELS', label: 'الفنادق المتعاقدة', icon: Landmark, subtitle: 'إدارة الفنادق والمنشآت الفندقية' },
      { id: 'CUSTOMERS', label: 'العملاء والوكالات السياحية', icon: Landmark, subtitle: 'إدارة وكالات الأسفار والعملاء' },
      { id: 'SUPPLIERS', label: 'الموردون ومصدرو التوريد', icon: Landmark, subtitle: 'إدارة الموردين وشركاء التوريد' },
      { id: 'FINANCE', label: 'الإدارة المالية وكشوف الحسابات', icon: Wallet, subtitle: 'الحسابات، الأرصدة، والسندات' },
      { id: 'COMMISSIONS', label: 'العمولات والشركاء والتقارير', icon: Scale, subtitle: 'سجل العمولات، القواعد، الاعتماد، الصرف، والربحية' },
      { id: 'TAX_CENTER', label: 'مركز الضرائب والرسوم والحوكمة', icon: ReceiptText, subtitle: 'قواعد الضرائب، سجل الالتزامات، السداد، الفترات الضريبية، والتقارير' },
      { id: 'OPERATIONS', label: 'العمليات والتسكين والتقارير', icon: FileBarChart, subtitle: 'قوائم التسكين اليومية والتقارير' },
      { id: 'AUDIT_USERS', label: 'إدارة المستخدمين والصلاحيات والتدقيق', icon: ShieldCheck, subtitle: 'المستخدمون، مجموعات الصلاحيات، الجلسات، وسجل التدقيق' },
      { id: 'SETTINGS', label: 'الإعدادات والملف المهني', icon: Settings, subtitle: 'الهوية، الأمان، والنسخ الاحتياطي' },
    ],
    []
  );

  const authorizedModules = useMemo(
    () => modulesList.filter((m) => irmRepository.canAccessModule(m.id)),
    [modulesList, activeUser?.id, activeUser?.roleId]
  );

  const allowedModuleSet = useMemo(() => {
    const allModules: NavigationModuleId[] = [
      'DASHBOARD',
      'RESERVATIONS',
      'QUOTATIONS',
      'SUPPLIER_REQUESTS',
      'INVENTORY',
      'CONTRACTS',
      'HOTELS',
      'SUPPLIERS',
      'CUSTOMERS',
      'OPERATIONS',
      'FINANCE',
      'CASH_BANKS',
      'COMMISSIONS',
      'TAX_CENTER',
      'REPORTS',
      'DOCUMENTS',
      'ARCHIVE',
      'NOTIFICATIONS',
      'SETTINGS',
      'AUDIT_USERS',
    ];
    return new Set<string>(allModules.filter((m) => irmRepository.canAccessModule(m)));
  }, [activeUser?.id, activeUser?.roleId]);

  useEffect(() => {
    if (isOpen) {
      setRecentItems(RecentItemsService.getRecentItems(activeUser?.id ?? null, allowedModuleSet));
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen, activeUser?.id, allowedModuleSet]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // Toggle or open handled in App.tsx
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredModules = authorizedModules.filter(
    (m) => m.label.toLowerCase().includes(query.toLowerCase()) || m.subtitle.toLowerCase().includes(query.toLowerCase())
  );

  const filteredRecent = recentItems.filter(
    (r) =>
      allowedModuleSet.has(r.module) &&
      (r.title.toLowerCase().includes(query.toLowerCase()) || r.subtitle.toLowerCase().includes(query.toLowerCase()))
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="لوحة الأوامر السريعة"
      className="fixed inset-0 z-50 bg-black/70 flex items-start justify-center pt-6 sm:pt-16 p-2.5 sm:p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-[#0F1D3A] rounded-2xl max-w-xl w-full max-h-[88dvh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden overscroll-contain">
        {/* Search Input Bar */}
        <div className="px-3.5 sm:px-4 py-3 sm:py-3.5 bg-[#0F1D3A] text-white flex items-center gap-2.5 sm:gap-3 shrink-0">
          <Command className="w-5 h-5 text-[#C9A84C] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن الصفحات أو السجلات أو الإجراءات (Ctrl+K)..."
            className="w-full min-w-0 bg-transparent text-white placeholder-slate-400 text-xs focus:outline-hidden font-medium"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Container */}
        <div className="p-3 sm:p-4 space-y-4 flex-1 overflow-y-auto overscroll-contain text-xs">
          {/* Quick Actions / Modules */}
          {filteredModules.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2">الصفحات والوحدات الرئيسية</div>
              <div className="space-y-1">
                {filteredModules.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => {
                        onNavigate(mod.id);
                        onClose();
                      }}
                      className="w-full text-start px-3 py-2.5 rounded-xl hover:bg-[#FAF8F5] flex items-center justify-between gap-2 group cursor-pointer border border-transparent hover:border-slate-200"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#0F1D3A]/5 text-[#0F1D3A] group-hover:bg-[#0F1D3A] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[#0F1D3A] truncate">{mod.label}</div>
                          <div className="text-[11px] text-slate-500 truncate">{mod.subtitle}</div>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#6E1423] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Recent Records */}
          {filteredRecent.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between px-2 gap-2">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 min-w-0">
                  <History className="w-3 h-3 shrink-0" />
                  <span className="truncate">السجلات التي تم الوصول إليها مؤخراً</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    RecentItemsService.clearRecentItems();
                    setRecentItems([]);
                  }}
                  className="text-[10px] text-red-600 hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>مسح السجل</span>
                </button>
              </div>
              <div className="space-y-1">
                {filteredRecent.map((item) => (
                  <button
                    key={`${item.module}-${item.recordId}`}
                    type="button"
                    onClick={() => {
                      onNavigate(item.module as NavigationModuleId, item.recordId);
                      onClose();
                    }}
                    className="w-full text-start px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-2 group cursor-pointer border border-slate-100"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#0F1D3A] truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                    </div>
                    <span className="text-[10px] font-mono text-[#C9A84C] bg-[#130D24] px-2 py-0.5 rounded shrink-0">فتح</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredModules.length === 0 && filteredRecent.length === 0 && (
            <div className="text-center py-10 text-slate-400">
              لا توجد نتائج مطابقة لبحثك "{query}"
            </div>
          )}
        </div>

        {/* Footer Shortcut Hints */}
        <div className="bg-[#FAF8F5] px-4 py-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 shrink-0">
          <span>استخدم <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono">Esc</kbd> للإغلاق</span>
          <span>التنقل السريع عبر الأوامر</span>
        </div>
      </div>
    </div>
  );
};
