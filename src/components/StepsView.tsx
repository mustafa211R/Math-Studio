import React, { useState } from 'react';
import { EvalLineResult } from '../types/ide';
import { MathTex } from './MathTex';
import { useI18n } from '../i18n';

interface StepsViewProps {
  results: EvalLineResult[];
  selectedLine: number | null;
  showExplanations: boolean;
  onSelectLine: (line: number) => void;
  onInsertSteps: (text: string) => void;
}

export const StepsView: React.FC<StepsViewProps> = ({
  results,
  selectedLine,
  showExplanations,
  onSelectLine,
  onInsertSteps,
}) => {
  const { lang, t, fd } = useI18n();
  const [hintsMode, setHintsMode] = useState(false);
  const [revealedCount, setRevealedCount] = useState(1);

  const solvable = results.filter((r) => r.steps && r.steps.length > 0);
  const current = solvable.find((r) => r.line === selectedLine) ?? solvable[0];

  if (!current || !current.steps) {
    return (
      <div className="h-full flex items-center justify-center p-6 text-[12.5px]" style={{ color: 'var(--ide-text-muted)' }}>
        {t('empty_noSteps')}
      </div>
    );
  }

  const visibleSteps = hintsMode ? current.steps.slice(0, revealedCount) : current.steps;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Selector & hints bar */}
      <div
        className="h-9 shrink-0 flex items-center justify-between gap-2 px-3 border-b text-[12px]"
        style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-sidebar)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <select
            value={current.line}
            onChange={(e) => {
              onSelectLine(Number(e.target.value));
              setRevealedCount(1);
            }}
            className="h-6 px-2 rounded-[3px] border text-[11.5px] font-mono-code outline-none max-w-[260px]"
            style={{
              backgroundColor: 'var(--ide-bg-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text-bright)',
            }}
          >
            {solvable.map((r) => (
              <option key={r.line} value={r.line}>
                L{r.line}: {r.source.trim()}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setHintsMode((h) => !h);
              setRevealedCount(1);
            }}
            className="px-2 py-0.5 rounded-[3px] text-[11px] cursor-pointer border"
            style={{
              backgroundColor: hintsMode ? 'var(--ide-accent-soft)' : 'transparent',
              borderColor: hintsMode ? 'var(--ide-border-focus)' : 'var(--ide-border)',
              color: hintsMode ? 'var(--ide-accent)' : 'var(--ide-text-primary)',
            }}
          >
            {t('btn_hintsMode')}
          </button>
          <button
            type="button"
            onClick={() => {
              const summary = current.steps!
                .map((s) => `// Step ${s.index}: ${lang === 'ar' ? s.descriptionAr : s.descriptionEn}`)
                .join('\n');
              onInsertSteps(`\n${summary}\n// Answer: ${current.text ?? ''}\n`);
            }}
            className="px-2 py-0.5 rounded-[3px] text-[11px] cursor-pointer border hover:bg-white/10"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            {t('btn_insertIntoSheet')}
          </button>
        </div>
      </div>

      {/* Step cards */}
      <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2.5">
        {visibleSteps.map((step) => (
          <div
            key={step.index}
            className="p-3 rounded-[4px] border flex flex-col gap-1.5"
            style={{
              backgroundColor: 'var(--ide-bg-editor)',
              borderColor: 'var(--ide-border)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <span
                className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold tabular-nums"
                style={{ backgroundColor: 'var(--ide-accent-soft)', color: 'var(--ide-accent)' }}
              >
                {fd(step.index)}
              </span>
              {showExplanations && (
                <p className="text-[12.5px] leading-snug" style={{ color: 'var(--ide-text-primary)' }}>
                  {lang === 'ar' ? step.descriptionAr : step.descriptionEn}
                </p>
              )}
            </div>
            <div className="ps-7 overflow-x-auto text-[14px]" style={{ color: 'var(--ide-text-bright)' }}>
              <MathTex latex={step.afterLatex} />
            </div>
          </div>
        ))}

        {hintsMode && revealedCount < current.steps.length && (
          <button
            type="button"
            onClick={() => setRevealedCount((n) => n + 1)}
            className="self-start px-3 py-1.5 rounded-[4px] text-white text-[12px] font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--ide-accent)' }}
          >
            {t('btn_revealNext')} ({fd(revealedCount)}/{fd(current.steps.length)})
          </button>
        )}

        {(!hintsMode || revealedCount >= current.steps.length) && current.latex && (
          <div
            className="p-3 rounded-[4px] border flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--ide-accent-soft)',
              borderColor: 'var(--ide-border-focus)',
            }}
          >
            <span className="text-[11.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-accent)' }}>
              {lang === 'ar' ? 'الحل النهائي' : 'Final Answer'}
            </span>
            <div className="text-[15px]" style={{ color: 'var(--ide-text-bright)' }}>
              <MathTex latex={current.latex} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
