import React, { useState } from 'react';
import { X } from 'lucide-react';
import { WordEquationBar } from './WordEquationBar';
import { useI18n } from '../i18n';

interface FormulaBuilderProps {
  onInsert: (expr: string) => void;
  onClose: () => void;
}

export const FormulaBuilder: React.FC<FormulaBuilderProps> = ({ onInsert, onClose }) => {
  const { lang, t } = useI18n();
  const [seed] = useState('\\frac{x^{3} - 2x^{2} - 4}{x - 3}');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('fb_title')}
    >
      <div
        className="w-full max-w-[700px] rounded-[8px] border shadow-2xl overflow-hidden flex flex-col"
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
          <div className="flex flex-col">
            <h2 className="text-[14px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
              {lang === 'ar' ? 'محرر المعادلات (بأسلوب Microsoft Word)' : 'Visual Equation Editor (Word Style)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            aria-label={t('btn_close')}
          >
            <X size={16} />
          </button>
        </div>

        <WordEquationBar
          initialLatex={seed}
          onInsert={(expr) => {
            onInsert(expr);
            onClose();
          }}
        />

        <div
          className="px-5 py-2.5 text-[11.5px] leading-relaxed"
          style={{ color: 'var(--ide-text-muted)', backgroundColor: 'var(--ide-bg-editor)' }}
        >
          {lang === 'ar'
            ? 'اكتب مباشرةً كما في Microsoft Word: استخدم ^ للأس العلوي، / للكسر العمودي، sqrt للجذر، أو اختر أي قالب من الشريط أعلاه ثم اضغط Enter أو (إدراج).'
            : 'Type just like Microsoft Word: use ^ for superscript, / for stacked fraction, sqrt for radical, or pick a template above, then press Enter or Insert.'}
        </div>
      </div>
    </div>
  );
};
