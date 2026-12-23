import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Trash2,
  AlertCircle,
  AlertTriangle,
  Info,
  Terminal as TerminalIcon,
} from 'lucide-react';
import {
  AngleMode,
  BottomPanelTab,
  FileNode,
  NumberFormat,
  UnitSystem,
  DiagnosticItem,
  EvalLineResult,
  Geometry2DShape,
  Geometry3DShape,
  OutputLogEntry,
  PlotSpec,
  TerminalLine,
  VariableInfo,
} from '../types/ide';
import { ResultsView } from './ResultsView';
import { StepsView } from './StepsView';
import { GraphView } from './GraphView';
const Geometry3DView = React.lazy(() => import('./Geometry3DView').then(m => ({ default: m.Geometry3DView })));
const DrawingStudioPanel = React.lazy(() => import('./DrawingStudioPanel').then(m => ({ default: m.DrawingStudioPanel })));
const DataLabPanel = React.lazy(() => import('./DataLabPanel').then(m => ({ default: m.DataLabPanel })));
import { MathTex } from './MathTex';
import { useI18n } from '../i18n';
import { ChallengesPanel } from './ChallengesPanel';

interface BottomPanelProps {
  activeFile?: FileNode;
  workspaceFiles: FileNode[];
  angleMode: AngleMode;
  precision: number;
  numberFormat: NumberFormat;
  unitSystem: UnitSystem;
  onOpenFile: (fileId: string) => void;
  activeTab: BottomPanelTab;
  onSelectTab: (tab: BottomPanelTab) => void;
  onClose: () => void;
  results: EvalLineResult[];
  evalDurationMs: number;
  plots: PlotSpec[];
  geometry2d?: Geometry2DShape[];
  geometry3d?: Geometry3DShape[];
  variables?: VariableInfo[];
  initialDrawShape?: Geometry2DShape | null;
  onInsertGeometry?: (expr: string) => void;
  scope: Record<string, unknown>;
  selectedStepLine: number | null;
  showStepExplanations: boolean;
  onSelectStepLine: (line: number) => void;
  onJumpToLine: (line: number) => void;
  onInsertSteps: (text: string) => void;
  terminalLines: TerminalLine[];
  cwd: string;
  onRunCommand: (cmd: string) => void;
  onClearTerminal: () => void;
  commandHistory: string[];
  diagnostics: DiagnosticItem[];
  onJumpToDiagnostic: (item: DiagnosticItem) => void;
  outputLogs: OutputLogEntry[];
  onClearOutput: () => void;
  onOpenDerivation?: (line: number) => void;
  onOpenDebug?: (line: number) => void;
}

export const BottomPanel: React.FC<BottomPanelProps> = (props) => {
  const { t, fd, lang } = useI18n();
  const [input, setInput] = useState('');
  const [historyIdx, setHistoryIdx] = useState(-1);
  const terminalScrollRef = useRef<HTMLDivElement>(null);
  const outputScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (props.activeTab === 'console' && terminalScrollRef.current) {
      terminalScrollRef.current.scrollTop = terminalScrollRef.current.scrollHeight;
    }
  }, [props.terminalLines, props.activeTab]);

  useEffect(() => {
    if (props.activeTab === 'output' && outputScrollRef.current) {
      outputScrollRef.current.scrollTop = outputScrollRef.current.scrollHeight;
    }
  }, [props.outputLogs, props.activeTab]);

  const errorCount = props.diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = props.diagnostics.filter((d) => d.severity === 'warning').length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    props.onRunCommand(input);
    setInput('');
    setHistoryIdx(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (props.commandHistory.length === 0) return;
      const nextIdx = Math.min(props.commandHistory.length - 1, historyIdx + 1);
      setHistoryIdx(nextIdx);
      setInput(props.commandHistory[props.commandHistory.length - 1 - nextIdx] ?? '');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setInput(props.commandHistory[props.commandHistory.length - 1 - nextIdx] ?? '');
      }
    } else if (e.key === 'l' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      props.onClearTerminal();
    }
  };

  const tabs: { id: BottomPanelTab; label: string; badge?: number }[] = [
    { id: 'results', label: t('tab_results') },
    { id: 'draw', label: lang === 'ar' ? 'الرسم الهندسي' : 'Draw Shapes' },
    { id: 'datalab', label: lang === 'ar' ? 'مختبر البيانات' : 'Data Lab' },
    { id: 'steps', label: t('tab_steps') },
    {
      id: 'graph',
      label: t('tab_graph'),
      badge: props.plots.length + (props.geometry2d?.length ?? 0) || undefined,
    },
    { id: 'geom3d', label: '3D', badge: props.geometry3d?.length || undefined },
    { id: 'problems', label: t('tab_problems'), badge: errorCount + warningCount || undefined },
    { id: 'console', label: t('tab_console') },
    { id: 'output', label: t('tab_output') },
    { id: 'tests', label: t('tab_tests') },
  ];

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <div
      className="h-full flex flex-col min-h-0 overflow-hidden border-t"
      style={{
        backgroundColor: 'var(--ide-bg-panel)',
        borderColor: 'var(--ide-border)',
        color: 'var(--ide-text-primary)',
      }}
    >
      {/* Header tabs */}
      <div
        className="h-[34px] shrink-0 flex items-center justify-between px-3 select-none border-b overflow-x-auto thin-scroll"
        style={{ borderColor: 'var(--ide-border-subtle)' }}
      >
        <div className="flex items-center gap-4 h-full shrink-0">
          {tabs.map((tab) => {
            const active = props.activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => props.onSelectTab(tab.id)}
                className="relative h-full flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-wide cursor-pointer whitespace-nowrap transition-colors"
                style={{
                  color: active ? 'var(--ide-text-bright)' : 'var(--ide-text-muted)',
                }}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded-full leading-none tabular-nums"
                    style={{
                      backgroundColor:
                        tab.id === 'problems'
                          ? errorCount > 0
                            ? 'var(--ide-danger)'
                            : 'var(--ide-warning)'
                          : 'var(--ide-bg-hover)',
                      color:
                        tab.id === 'problems'
                          ? errorCount > 0
                            ? '#ffffff'
                            : '#111111'
                          : 'var(--ide-text-primary)',
                    }}
                  >
                    {fd(tab.badge)}
                  </span>
                )}
                {active && (
                  <span
                    className="absolute bottom-0 start-0 end-0 h-[1.5px]"
                    style={{ backgroundColor: 'var(--ide-accent)' }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0 ms-2">
          {props.activeTab === 'console' && (
            <button
              type="button"
              onClick={props.onClearTerminal}
              className="p-1 rounded-[3px] hover:bg-white/10 cursor-pointer"
              title={t('console_clear')}
              aria-label={t('console_clear')}
            >
              <Trash2 size={13} />
            </button>
          )}
          {props.activeTab === 'output' && (
            <button
              type="button"
              onClick={props.onClearOutput}
              className="p-1 rounded-[3px] hover:bg-white/10 cursor-pointer"
              title={t('btn_clear')}
              aria-label={t('btn_clear')}
            >
              <Trash2 size={13} />
            </button>
          )}
          <button
            type="button"
            onClick={props.onClose}
            className="p-1 rounded-[3px] hover:bg-white/10 cursor-pointer"
            title={t('btn_close')}
            aria-label={t('btn_close')}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <div className={props.activeTab === 'tests' ? 'h-full min-h-0' : 'hidden'}>
          <ChallengesPanel
            files={props.workspaceFiles}
            activeFile={props.activeFile}
            angleMode={props.angleMode}
            precision={props.precision}
            numberFormat={props.numberFormat}
            unitSystem={props.unitSystem}
            onOpenFile={props.onOpenFile}
          />
        </div>
        {props.activeTab === 'results' && (
          <ResultsView
            results={props.results}
            durationMs={props.evalDurationMs}
            onJumpToLine={props.onJumpToLine}
            onOpenStepsForLine={(line) => {
              if (props.onOpenDerivation) {
                props.onOpenDerivation(line);
              } else {
                props.onSelectStepLine(line);
                props.onSelectTab('steps');
              }
            }}
            onOpenDebugForLine={props.onOpenDebug}
          />
        )}

        {props.activeTab === 'steps' && (
          <StepsView
            results={props.results}
            selectedLine={props.selectedStepLine}
            showExplanations={props.showStepExplanations}
            onSelectLine={props.onSelectStepLine}
            onInsertSteps={props.onInsertSteps}
          />
        )}

        {props.activeTab === 'graph' && (
          <GraphView
            plots={props.plots}
            geometry2d={props.geometry2d}
            scope={props.scope}
            onInsertGeometry={props.onInsertGeometry}
          />
        )}

        {props.activeTab === 'draw' && (
          <React.Suspense fallback={null}><DrawingStudioPanel
            variables={props.variables ?? []}
            scope={props.scope}
            initialShape={props.initialDrawShape}
            onInsertIntoEditor={(cmd) => props.onInsertGeometry?.(cmd)}
          /></React.Suspense>
        )}

        {props.activeTab === 'datalab' && (
          <React.Suspense fallback={null}><DataLabPanel
            variables={props.variables ?? []}
            scope={props.scope}
            lang={lang === 'ar' ? 'ar' : 'en'}
            onInsertText={(text) => props.onInsertGeometry?.(text)}
          /></React.Suspense>
        )}

        {props.activeTab === 'geom3d' && (
          <React.Suspense fallback={null}><Geometry3DView shapes={props.geometry3d ?? []} scope={props.scope} /></React.Suspense>
        )}

        {props.activeTab === 'problems' && (
          <div className="h-full overflow-y-auto px-2 py-1.5 text-[12.5px]">
            {props.diagnostics.length === 0 ? (
              <div className="px-3 py-4 text-[12.5px]" style={{ color: 'var(--ide-text-muted)' }}>
                {t('empty_noProblems')}
              </div>
            ) : (
              props.diagnostics.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => props.onJumpToDiagnostic(item)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[3px] text-start cursor-pointer hover:bg-white/5"
                >
                  {item.severity === 'error' ? (
                    <AlertCircle size={14} style={{ color: 'var(--ide-danger)' }} className="shrink-0" />
                  ) : item.severity === 'warning' ? (
                    <AlertTriangle size={14} style={{ color: 'var(--ide-warning)' }} className="shrink-0" />
                  ) : (
                    <Info size={14} style={{ color: 'var(--ide-info)' }} className="shrink-0" />
                  )}
                  <span className="truncate flex-1">{item.message}</span>
                  <span className="text-[11px] font-mono-code shrink-0 tabular-nums math-ltr" style={{ color: 'var(--ide-text-muted)' }}>
                    {item.filePath} [{item.line}:{item.col}]
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {props.activeTab === 'console' && (
          <div
            ref={terminalScrollRef}
            className="h-full overflow-y-auto px-3.5 py-2 font-mono-code text-[12.5px] leading-[1.6] cursor-text math-ltr"
            onClick={() => inputRef.current?.focus()}
          >
            {props.terminalLines.map((line) => {
              if (line.type === 'input') {
                return (
                  <div key={line.id} className="flex items-start gap-2 whitespace-pre-wrap break-all">
                    <span className="shrink-0" style={{ color: 'var(--ide-success)' }}>
                      math:{line.cwd ?? props.cwd}&gt;
                    </span>
                    <span style={{ color: 'var(--ide-text-bright)' }}>{line.text}</span>
                  </div>
                );
              }
              const color =
                line.type === 'error'
                  ? 'var(--ide-danger)'
                  : line.type === 'warn'
                  ? 'var(--ide-warning)'
                  : line.type === 'success'
                  ? 'var(--ide-inline-result)'
                  : line.type === 'info'
                  ? 'var(--ide-info)'
                  : 'var(--ide-text-primary)';
              return (
                <div key={line.id} className="whitespace-pre-wrap break-all flex items-center gap-2" style={{ color }}>
                  {line.latex ? <MathTex latex={line.latex} /> : <span>{line.text}</span>}
                </div>
              );
            })}

            <form onSubmit={handleSubmit} className="flex items-center gap-2 mt-1">
              <span className="shrink-0 flex items-center gap-1" style={{ color: 'var(--ide-success)' }}>
                <TerminalIcon size={12} className="opacity-70" />
                math:{props.cwd}&gt;
              </span>
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('consolePlaceholder')}
                autoComplete="off"
                spellCheck={false}
                aria-label="Math console input"
                className="flex-1 min-w-0 bg-transparent outline-none font-mono-code text-[12.5px]"
                style={{ color: 'var(--ide-text-bright)' }}
              />
            </form>
          </div>
        )}

        {props.activeTab === 'output' && (
          <div ref={outputScrollRef} className="h-full overflow-y-auto px-3.5 py-2 font-mono-code text-[12px] leading-[1.55] math-ltr">
            {props.outputLogs.length === 0 ? (
              <div className="py-2 font-sans text-[12.5px]" style={{ color: 'var(--ide-text-muted)' }}>
                Engine evaluation logs will appear here.
              </div>
            ) : (
              props.outputLogs.map((entry) => (
                <div key={entry.id} className="flex items-start gap-2.5 whitespace-pre-wrap break-all">
                  <span className="shrink-0 opacity-50 tabular-nums">{formatTime(entry.timestamp)}</span>
                  <span className="shrink-0 opacity-65">[{entry.source}]</span>
                  <span
                    style={{
                      color:
                        entry.level === 'error'
                          ? 'var(--ide-danger)'
                          : entry.level === 'warn'
                          ? 'var(--ide-warning)'
                          : entry.level === 'info'
                          ? 'var(--ide-info)'
                          : 'var(--ide-text-primary)',
                    }}
                  >
                    {entry.message}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
