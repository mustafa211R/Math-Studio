import React from 'react';
import { X, Bug, Wrench } from 'lucide-react';
import { EvalLineResult } from '../types/ide';
import { diagnoseMathError } from '../engine/debugHelper';
import { useI18n } from '../i18n';

interface DebugModalProps {
  result: EvalLineResult;
  knownVars: string[];
  onApplyFix: (line: number, fixedLine: string) => void;
  onClose: () => void;
}

export const DebugModal: React.FC<DebugModalProps> = ({
  result,
  knownVars,
  onApplyFix,
  onClose,
}) => {
  const { lang, fd } = useI18n();
  const diag = diagnoseMathError(result.source, result.error ?? '', knownVars);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'شرح الخطأ وتصحيحه' : 'Error Debugger'}
    >
      <div
        className="w-full max-w-[540px] rounded-[8px] border shadow-2xl overflow-hidden flex flex-col"
        style={{
          backgroundColor: 'var(--ide-bg-sidebar)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-11 shrink-0 flex items-center justify-between px-4 border-b"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <div className="flex items-center gap-2">
            <Bug size={16} style={{ color: 'var(--ide-danger)' }} />
            <h2 className="text-[13.5px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
              {lang === 'ar' ? `تصحيح الخطأ — السطر ${fd(result.line)}` : `Debug Line ${result.line}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-3.5">
          <div
            className="p-3 rounded-[5px] border font-mono-code text-[12.5px] math-ltr"
            style={{
              backgroundColor: 'rgba(241, 76, 76, 0.1)',
              borderColor: 'var(--ide-danger)',
              color: 'var(--ide-text-bright)',
            }}
          >
            {result.source.trim()}
          </div>

          <div className="flex flex-col gap-1">
            <div className="text-[13.5px] font-semibold" style={{ color: 'var(--ide-danger)' }}>
              {lang === 'ar' ? diag.titleAr : diag.titleEn}
            </div>
            <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--ide-text-primary)' }}>
              {lang === 'ar' ? diag.causeAr : diag.causeEn}
            </p>
          </div>

          <div
            className="p-3 rounded-[5px] border flex flex-col gap-1"
            style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-accent)' }}>
              {lang === 'ar' ? 'طريقة الإصلاح المقترحة' : 'Suggested Fix'}
            </div>
            <p className="text-[12.5px]" style={{ color: 'var(--ide-text-primary)' }}>
              {lang === 'ar' ? diag.suggestionAr : diag.suggestionEn}
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-[4px] border text-[12px] cursor-pointer hover:bg-white/5"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              {lang === 'ar' ? 'إغلاق' : 'Close'}
            </button>
            {diag.quickFix && (
              <button
                type="button"
                onClick={() => {
                  onApplyFix(result.line, diag.quickFix!);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] text-white text-[12px] font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--ide-accent)' }}
              >
                <Wrench size={13} />
                <span>
                  {lang === 'ar' ? diag.quickFixLabelAr : diag.quickFixLabelEn}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
