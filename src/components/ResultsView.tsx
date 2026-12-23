import React, { Fragment, useState } from 'react';
import { Lightbulb, Bug, AlertTriangle, ChevronDown, ChevronRight, GitBranch, ArrowDown } from 'lucide-react';
import { EvalLineResult } from '../types/ide';
import { MathTex } from './MathTex';
import { useI18n } from '../i18n';

interface ResultsViewProps {
  results: EvalLineResult[];
  durationMs: number;
  onJumpToLine: (line: number) => void;
  onOpenStepsForLine: (line: number) => void;
  onOpenDebugForLine?: (line: number) => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  results,
  durationMs,
  onJumpToLine,
  onOpenStepsForLine,
  onOpenDebugForLine,
}) => {
  const { lang, t, fd } = useI18n();
  const [expandedTraces, setExpandedTraces] = useState<Record<number, boolean>>({});
  const visible = results.filter((r) =>
    r.kind !== 'empty' && r.kind !== 'heading' && r.kind !== 'comment' &&
    r.kind !== 'plot' && !(r.geometry2d?.length || r.geometry3d?.length || r.plot)
  );

  if (visible.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-6 text-[12.5px]" style={{ color: 'var(--ide-text-muted)' }}>
        {t('empty_noResults')}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div
        className="flex-1 overflow-y-auto divide-y text-[12.5px]"
        style={{ borderColor: 'var(--ide-border-subtle)' }}
      >
        {visible.map((r) => (
          <Fragment key={r.line}>
          <div

            onClick={() => onJumpToLine(r.line)}
            className="flex items-center justify-between gap-4 px-3.5 py-2 cursor-pointer hover:bg-white/5"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-8 text-[11px] font-mono-code tabular-nums shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                L{fd(r.line)}
              </span>
              {r.inputLatex ? (
                <div className="text-[13.5px] min-w-0 overflow-x-auto" style={{ color: 'var(--ide-text-bright)' }}>
                  <MathTex latex={r.inputLatex} />
                </div>
              ) : (
                <span className="font-mono-code text-[12px] truncate math-ltr" style={{ color: 'var(--ide-text-primary)' }}>
                  {r.source.trim()}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {r.status === 'error' ? (
                <>
                  <span className="text-[12px] truncate max-w-[240px]" style={{ color: 'var(--ide-danger)' }}>
                    {r.error}
                  </span>
                  {onOpenDebugForLine && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDebugForLine(r.line);
                      }}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[11px] cursor-pointer hover:bg-red-500/20"
                      style={{
                        borderColor: 'rgba(241, 76, 76, 0.45)',
                        backgroundColor: 'rgba(241, 76, 76, 0.1)',
                        color: 'var(--ide-danger)',
                      }}
                      title={lang === 'ar' ? 'شرح الخطأ وتصحيحه' : 'Debug & Explain Error'}
                    >
                      <Bug size={12} />
                      <span>{lang === 'ar' ? 'تصحيح' : 'Debug'}</span>
                    </button>
                  )}
                </>
              ) : r.status === 'unresolved' ? (
                <span className="inline-flex items-center gap-1.5 max-w-[520px] text-[12px]" style={{ color: 'var(--ide-warning)' }} title={r.warning ?? r.text}>
                  <AlertTriangle size={13} className="shrink-0" />
                  {r.latex ? <MathTex latex={r.latex} /> : <span className="truncate">{r.text}</span>}
                  <span className="text-[10px] opacity-80 shrink-0">{lang === 'ar' ? 'غير محسومة' : 'Unresolved'}</span>
                </span>
              ) : (
                <>
                  {r.kind !== 'chemistry' && (
                    r.latex ? (
                      <div className="text-[13.5px]" style={{ color: 'var(--ide-inline-result)' }}>
                        <MathTex
                          latex={
                            r.kind === 'assignment' && r.latex.includes('=')
                              ? r.latex.slice(r.latex.indexOf('=') + 1).trim()
                              : r.latex
                          }
                        />
                      </div>
                    ) : (
                      <span className="font-mono-code text-[12px]" style={{ color: 'var(--ide-inline-result)' }}>
                        {fd(r.text ?? '')}
                      </span>
                    )
                  )}


                  {((r.steps && r.steps.length > 0) || r.plot) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenStepsForLine(r.line);
                      }}
                      className="w-6 h-6 inline-flex items-center justify-center rounded-full border cursor-pointer transition-transform hover:scale-110"
                      style={{
                        borderColor: 'rgba(251, 191, 36, 0.4)',
                        backgroundColor: 'rgba(251, 191, 36, 0.14)',
                        color: '#fbbf24',
                      }}
                      title={lang === 'ar' ? 'عرض خطوات الحل التفصيلية' : 'Show step-by-step derivation'}
                      aria-label={lang === 'ar' ? 'عرض خطوات الحل التفصيلية' : 'Show step-by-step derivation'}
                    >
                      <Lightbulb size={13} />
                    </button>
                  )}
                </>
              )}
              {r.executionTrace && r.executionTrace.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedTraces((current) => ({ ...current, [r.line]: !current[r.line] }));
                  }}
                  className="h-7 inline-flex items-center gap-1.5 px-2 rounded border text-[11px] cursor-pointer"
                  style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-accent)', background: 'var(--ide-accent-soft)' }}
                  title={lang === 'ar' ? 'تتبع مسار التنفيذ' : 'Track execution path'}
                  aria-expanded={Boolean(expandedTraces[r.line])}
                >
                  <GitBranch size={13} />
                  <span>{lang === 'ar' ? 'تتبع' : 'Trace'}</span>
                  <span className="tabular-nums">{fd(r.executionTrace.length)}</span>
                  {expandedTraces[r.line] ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>
              )}
            </div>
          </div>
          {r.executionTrace && expandedTraces[r.line] && (
            <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--ide-border-subtle)', background: 'var(--ide-bg-editor)' }}>
              <div className="text-[10px] uppercase tracking-wider mb-2 font-semibold" style={{ color: 'var(--ide-text-muted)' }}>
                {lang === 'ar' ? 'مسار التنفيذ وتغيّر المتغيرات' : 'Execution path · variable snapshots'}
              </div>
              <div className="flex flex-col gap-2">
                {r.executionTrace.map((entry, index) => (
                  <div key={entry.id} className="flex items-start gap-2.5 min-w-0">
                    <div className="flex flex-col items-center shrink-0 pt-0.5">
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-semibold" style={{ background: 'var(--ide-accent-soft)', color: 'var(--ide-accent)' }}>{fd(index + 1)}</span>
                      {index < r.executionTrace!.length - 1 && <ArrowDown size={12} className="mt-1" style={{ color: 'var(--ide-text-muted)' }} />}
                    </div>
                    <div className="min-w-0 flex-1 rounded border px-2.5 py-2" style={{ borderColor: 'var(--ide-border)', background: 'var(--ide-bg-panel)' }}>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                        <strong style={{ color: 'var(--ide-text-bright)' }}>
                          {entry.kind === 'if' ? (lang === 'ar' ? `الشرط · ${entry.branch === 'if' ? 'if' : 'else'}` : `Condition · ${entry.branch}`) : `${entry.kind === 'doWhile' ? 'do/while' : entry.kind} · ${lang === 'ar' ? 'التكرار' : 'iteration'} ${fd(entry.iteration)}`}
                        </strong>
                        <span className="font-mono-code" style={{ color: 'var(--ide-text-muted)' }}>{entry.condition}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {entry.variables.length === 0 ? (
                          <span className="text-[10.5px]" style={{ color: 'var(--ide-text-muted)' }}>{lang === 'ar' ? 'لا توجد متغيرات مسجلة' : 'No tracked variables yet'}</span>
                        ) : entry.variables.map((variable) => (
                          <span key={variable.name} className="inline-flex gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-mono-code" style={{ background: 'var(--ide-bg-hover)', color: 'var(--ide-text-primary)' }}>
                            <b>{variable.name}</b><span>=</span><span>{variable.value}</span>
                          </span>
                        ))}
                      </div>
                      {entry.outputs && entry.outputs.length > 0 && (
                        <div className="mt-2 pt-2 border-t flex flex-col gap-1.5" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                          <span className="text-[10px] uppercase tracking-wide font-semibold" style={{ color: 'var(--ide-text-muted)' }}>
                            {lang === 'ar' ? 'نتائج هذه الدورة' : 'Iteration outputs'}
                          </span>
                          {entry.outputs.map((output, outputIndex) => (
                            <div key={`${entry.id}-out-${outputIndex}`} className="flex items-center gap-2 min-w-0 text-[11px]">
                              <span className="shrink-0 font-mono-code" style={{ color: 'var(--ide-text-muted)' }}>L{fd(output.line)}</span>
                              <span className="min-w-0 truncate font-mono-code" style={{ color: 'var(--ide-text-primary)' }}>
                                {output.sourceLatex ? <MathTex latex={output.sourceLatex} /> : output.source}
                              </span>
                              <span className="shrink-0" style={{ color: 'var(--ide-text-muted)' }}>→</span>
                              <span className="min-w-0 overflow-x-auto" style={{ color: 'var(--ide-inline-result)' }}>
                                {output.latex ? <MathTex latex={output.latex} /> : output.text}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          </Fragment>
        ))}
      </div>

      <div
        className="h-6 shrink-0 flex items-center justify-between px-3.5 border-t text-[10.5px] tabular-nums"
        style={{ borderColor: 'var(--ide-border-subtle)', color: 'var(--ide-text-muted)' }}
      >
        <span>
          {fd(visible.length)} {lang === 'ar' ? 'نتيجة' : 'results'}
        </span>
        <span>{fd(durationMs)} ms</span>
      </div>
    </div>
  );
};
