import React from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n';

interface ShortcutsModalProps {
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  const { t, lang } = useI18n();

  const shortcuts = [
    { keys: 'Ctrl + P', en: 'Quick Open worksheet', ar: 'فتح ورقة عمل بسرعة' },
    { keys: 'Ctrl + Shift + P', en: 'Command Palette', ar: 'لوحة الأوامر' },
    { keys: 'Ctrl + M', en: 'Visual Formula Builder', ar: 'منشئ الصيغ المرئي' },
    { keys: 'Shift + Enter', en: 'Evaluate worksheet', ar: 'حساب ورقة العمل' },
    { keys: 'Ctrl + Enter', en: 'Open visual equation editor', ar: 'فتح محرر المعادلات المرئي' },
    { keys: 'Ctrl + Shift + L', en: 'Toggle English / العربية', ar: 'تبديل اللغة' },
    { keys: 'Ctrl + S', en: 'Save active worksheet', ar: 'حفظ ورقة العمل' },
    { keys: 'Ctrl + Z', en: 'Undo edit', ar: 'التراجع عن التعديل' },
    { keys: 'Ctrl + Shift + Z', en: 'Redo edit', ar: 'إعادة التعديل' },
    { keys: 'Ctrl + C / X / V', en: 'Copy / Cut / Paste', ar: 'نسخ / قص / لصق' },
    { keys: 'Ctrl + /', en: 'Toggle line comment', ar: 'إضافة / إزالة تعليق السطر' },
    { keys: 'Ctrl + B', en: 'Toggle primary side bar', ar: 'إظهار/إخفاء الشريط الجانبي' },
    { keys: 'Ctrl + `', en: 'Toggle bottom panel / console', ar: 'إظهار/إخفاء اللوحة السفلية' },
    { keys: 'Ctrl + \\', en: 'Split editor right', ar: 'تقسيم المحرر' },
    { keys: 'Ctrl + Shift + F', en: 'Search across worksheets', ar: 'البحث في جميع الأوراق' },
    { keys: 'Ctrl + W', en: 'Close active tab', ar: 'إغلاق التبويب الحالي' },
    { keys: 'Ctrl + N', en: 'New worksheet', ar: 'ورقة عمل جديدة' },
    { keys: 'Ctrl + ,', en: 'Open Settings', ar: 'فتح الإعدادات' },
    { keys: 'Alt + Z', en: 'Toggle word wrap', ar: 'تبديل التفاف الأسطر' },
    { keys: 'F5', en: 'Run & show Results', ar: 'تشغيل وعرض النتائج' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('shortcuts_title')}
    >
      <div
        className="w-full max-w-[490px] max-h-[82vh] flex flex-col rounded-[8px] border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-bg-sidebar)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-11 shrink-0 flex items-center justify-between px-5 border-b"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <h2 className="text-[14px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
            {t('shortcuts_title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[3px] hover:bg-white/10 cursor-pointer"
            aria-label={t('btn_close')}
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-3 divide-y" style={{ borderColor: 'var(--ide-border-subtle)' }}>
          {shortcuts.map((s) => (
            <div key={s.keys} className="flex items-center justify-between py-2 text-[12.5px]">
              <span>{lang === 'ar' ? s.ar : s.en}</span>
              <kbd
                className="px-2 py-0.5 rounded-[3px] border font-mono-code text-[11px] math-ltr"
                style={{
                  backgroundColor: 'var(--ide-bg-editor)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text-bright)',
                }}
              >
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
