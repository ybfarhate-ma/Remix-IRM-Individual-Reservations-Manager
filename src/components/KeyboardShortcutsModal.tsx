import React, { useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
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

  const shortcuts = [
    { key: 'Ctrl + K / Cmd + K', desc: 'فتح لوحة الأوامر السريعة (Command Palette)' },
    { key: 'Esc', desc: 'إغلاق النوافذ المنبثقة أو إلغاء التركيز' },
    { key: '/', desc: 'التركيز على شريط البحث العام' },
    { key: 'Ctrl + Alt + N', desc: 'إنشاء حجز فندقي جديد' },
    { key: 'Ctrl + Alt + B', desc: 'فتح إعدادات النسخ الاحتياطي' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="اختصارات لوحة المفاتيح"
      className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-[#0F1D3A] rounded-2xl max-w-md w-full max-h-[90dvh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden overscroll-contain">
        <div className="bg-[#0F1D3A] text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Keyboard className="w-5 h-5 text-[#C9A84C] shrink-0" />
            <h2 className="text-sm font-bold truncate">اختصارات لوحة المفاتيح (Keyboard Shortcuts)</h2>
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

        <div className="p-4 sm:p-5 space-y-2.5 text-xs flex-1 overflow-y-auto overscroll-contain">
          {shortcuts.map((sc, idx) => (
            <div key={idx} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF8F5] border border-slate-200">
              <span className="font-semibold text-[#0F1D3A]">{sc.desc}</span>
              <kbd className="px-2 py-1 rounded bg-white border border-slate-300 font-mono text-[11px] font-bold shadow-xs text-[#6E1423] shrink-0">
                {sc.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="bg-[#FAF8F5] px-5 py-3 border-t border-slate-200 text-center shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#0F1D3A] text-white font-bold text-xs cursor-pointer"
          >
            حسناً، فهمت
          </button>
        </div>
      </div>
    </div>
  );
};
