import React, { useState } from 'react';
import { X, Lightbulb, ChevronDown, ChevronRight, LineChart } from 'lucide-react';
import { EvalLineResult } from '../types/ide';
import { MathTex } from './MathTex';
import { useI18n } from '../i18n';

interface DerivationModalProps {
  result: EvalLineResult;
  onClose: () => void;
  onOpenGraph?: (line: number) => void;
}

/** Mini SVG chart for numerical arrays / lists inside the derivation lightbulb window */
const MiniBarChart: React.FC<{ values: number[] }> = ({ values }) => {
  if (values.length === 0) return null;
  const maxAbs = Math.max(1e-9, ...values.map((v) => Math.abs(v)));
  const barW = Math.max(12, Math.min(34, 300 / values.length));
  const gap = 4;
  const width = values.length * (barW + gap);
  const height = 90;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-[380px] h-[96px]">
      <line x1={0} y1={height - 16} x2={width} y2={height - 16} stroke="var(--ide-border)" strokeWidth={1} />
      {values.map((v, idx) => {
        const h = (Math.abs(v) / maxAbs) * (height - 28);
        const x = idx * (barW + gap);
        const y = height - 16 - h;
        return (
          <g key={idx}>
            <rect x={x} y={y} width={barW} height={Math.max(2, h)} rx={2} fill="var(--ide-accent)" opacity={0.85} />
            <text
              x={x + barW / 2}
              y={height - 4}
              textAnchor="middle"
              fontSize={9}
              fill="var(--ide-text-muted)"
            >
              {Number(v.toFixed(1))}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const DerivationModal: React.FC<DerivationModalProps> = ({
  result,
  onClose,
  onOpenGraph,
}) => {
  const { lang, fd } = useI18n();
  const [expandedSteps, setExpandedSteps] = useState<Set<number>>(() => new Set());

  const toggleStep = (idx: number) => {
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const steps = result.steps ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'خطوات الحل التفصيلية' : 'Step-by-Step Derivation'}
    >
      <div
        className="w-full max-w-[680px] max-h-[84vh] rounded-[8px] border shadow-2xl overflow-hidden flex flex-col"
        style={{
          backgroundColor: 'var(--ide-bg-sidebar)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="h-12 shrink-0 flex items-center justify-between gap-3 px-5 border-b"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <div className="flex items-center gap-2">
            <Lightbulb size={17} style={{ color: '#fbbf24' }} />
            <h2 className="text-[14px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
              {lang === 'ar'
                ? `خطوات الحل من البداية إلى النتيجة (سطر ${fd(result.line)})`
                : `Step-by-Step Derivation (Line ${result.line})`}
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            {result.plot && onOpenGraph && (
              <button
                type="button"
                onClick={() => {
                  onOpenGraph(result.line);
                  onClose();
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-[4px] border text-[11.5px] cursor-pointer hover:bg-white/10"
                style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-accent)' }}
              >
                <LineChart size={13} />
                <span>{lang === 'ar' ? 'فتح الرسم' : 'Open Graph'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
              aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto thin-scroll p-5 flex flex-col gap-3.5">
          {/* Original Input */}
          <div
            className="p-3.5 rounded-[6px] border flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>
              {lang === 'ar' ? 'المدخل الأصلي' : 'Original Input'}
            </span>
            <div className="text-[16px] math-ltr overflow-x-auto" style={{ color: 'var(--ide-text-bright)' }}>
              {result.inputLatex ? <MathTex latex={result.inputLatex} /> : <span>{result.source.trim()}</span>}
            </div>
          </div>

          {/* Drill-down Step Cards */}
          {steps.length === 0 ? (
            <div
              className="p-4 rounded-[6px] border text-[13px]"
              style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)', color: 'var(--ide-text-muted)' }}
            >
              {lang === 'ar'
                ? 'تم تقييم التعبير مباشرة إلى النتيجة أدناه.'
                : 'Expression evaluated directly to the final result below.'}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {steps.map((step) => {
                const hasSub = Boolean(step.subSteps && step.subSteps.length > 0);
                const isExpanded = expandedSteps.has(step.index);
                return (
                  <div
                    key={step.index}
                    className="p-3.5 rounded-[6px] border flex flex-col gap-2"
                    style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[11.5px] font-semibold tabular-nums"
                          style={{ backgroundColor: 'var(--ide-accent-soft)', color: 'var(--ide-accent)' }}
                        >
                          {fd(step.index)}
                        </span>
                        <div className="flex flex-col gap-1.5 min-w-0">
                          <p className="text-[13px] leading-snug" style={{ color: 'var(--ide-text-primary)' }}>
                            {lang === 'ar' ? step.descriptionAr : step.descriptionEn}
                          </p>
                          <div className="overflow-x-auto text-[15px] math-ltr" style={{ color: 'var(--ide-text-bright)' }}>
                            <MathTex latex={step.afterLatex} />
                          </div>
                        </div>
                      </div>

                      {hasSub && (
                        <button
                          type="button"
                          onClick={() => toggleStep(step.index)}
                          className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-[4px] border text-[11px] cursor-pointer hover:bg-white/10"
                          style={{
                            borderColor: isExpanded ? 'var(--ide-border-focus)' : 'var(--ide-border)',
                            color: isExpanded ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                          }}
                        >
                          {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          <span>
                            {lang === 'ar'
                              ? isExpanded ? 'إخفاء التفاصيل' : 'تعمّق في الخطوة'
                              : isExpanded ? 'Hide sub-steps' : 'Drill down'}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Expandable Sub-Steps */}
                    {hasSub && isExpanded && (
                      <div
                        className="mt-1 ms-8 ps-3 border-s-2 flex flex-col gap-2"
                        style={{ borderColor: 'var(--ide-accent)' }}
                      >
                        {step.subSteps!.map((sub, si) => (
                          <div
                            key={si}
                            className="p-2.5 rounded-[4px] border flex flex-col gap-1"
                            style={{
                              backgroundColor: 'var(--ide-bg-sidebar)',
                              borderColor: 'var(--ide-border-subtle)',
                            }}
                          >
                            <div className="text-[12px] font-semibold" style={{ color: 'var(--ide-accent)' }}>
                              {lang === 'ar' ? sub.titleAr : sub.titleEn}
                            </div>
                            {(sub.detailEn || sub.detailAr) && (
                              <div className="text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>
                                {lang === 'ar' ? sub.detailAr : sub.detailEn}
                              </div>
                            )}
                            {sub.latex && (
                              <div className="text-[14px] math-ltr overflow-x-auto pt-0.5" style={{ color: 'var(--ide-text-bright)' }}>
                                <MathTex latex={sub.latex} />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Optional Graphical Representation */}
          {result.chartValues && result.chartValues.length > 0 && (
            <div
              className="p-3.5 rounded-[6px] border flex flex-col gap-2"
              style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}
            >
              <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>
                {lang === 'ar' ? 'التمثيل البياني للنتيجة' : 'Graphical Representation'}
              </span>
              <MiniBarChart values={result.chartValues} />
            </div>
          )}

          {/* Final Result */}
          <div
            className="p-4 rounded-[6px] border flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--ide-accent-soft)',
              borderColor: 'var(--ide-border-focus)',
            }}
          >
            <span className="text-[12px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-accent)' }}>
              {lang === 'ar' ? 'النتيجة النهائية' : 'Final Result'}
            </span>
            <div className="text-[18px] font-medium math-ltr overflow-x-auto" style={{ color: 'var(--ide-text-bright)' }}>
              {result.latex ? <MathTex latex={result.latex} /> : <span>{result.text}</span>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
