import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, Clock3, Code2, Lightbulb, Play, RotateCcw, XCircle } from 'lucide-react';
import { CHALLENGES, ChallengeDefinition, getChallengeFilePath } from '../data/challenges';
import { ChallengeRunResult } from '../engine/challengeRunner';
import { FileNode, AngleMode, NumberFormat, UnitSystem } from '../types/ide';
import { getNodePath } from '../utils/fileSystem';
import { ChallengeProgressRecord, loadChallengeProgress, saveChallengeProgress } from '../utils/storage';
import { useI18n } from '../i18n';

interface ChallengesPanelProps {
  files: FileNode[];
  activeFile?: FileNode;
  angleMode: AngleMode;
  precision: number;
  numberFormat: NumberFormat;
  unitSystem: UnitSystem;
  onOpenFile: (fileId: string) => void;
}

const folderLabel = (folder: string, language: string) => {
  if (language !== 'ar') return folder;
  const translations: Record<string, string> = {
    '01 - Beginner': '01 - مبتدئ',
    '02 - Intermediate': '02 - متوسط',
    '03 - Advanced': '03 - متقدم',
    '04 - Mathematics': '04 - الرياضيات',
    '05 - Physics and Chemistry': '05 - الفيزياء والكيمياء',
    '06 - ML and Data Science': '06 - تعلم الآلة وعلوم البيانات',
    '07 - JavaScript': '07 - جافاسكربت',
  };
  return translations[folder] ?? folder;
};

const CHALLENGE_TIME_LIMIT_MS = 8000;

const difficultyLabel = (difficulty: ChallengeDefinition['difficulty'], t: (key: never) => string) => {
  if (difficulty === 'beginner') return t('challenge_beginner' as never);
  if (difficulty === 'intermediate') return t('challenge_intermediate' as never);
  return t('challenge_advanced' as never);
};

export const ChallengesPanel: React.FC<ChallengesPanelProps> = ({
  files, activeFile, angleMode, precision, numberFormat, unitSystem, onOpenFile,
}) => {
  const { t, lang, fd } = useI18n();
  const [selectedId, setSelectedId] = useState('ms-beginner-numeric-expression');
  const [showHints, setShowHints] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<ChallengeRunResult | null>(null);
  const [progress, setProgress] = useState<Record<string, ChallengeProgressRecord>>({});

  useEffect(() => {
    let alive = true;
    void loadChallengeProgress().then((records) => {
      if (!alive) return;
      setProgress(Object.fromEntries(records.map((record) => [record.id, record])));
    });
    return () => { alive = false; };
  }, []);

  const selected = CHALLENGES.find((challenge) => challenge.id === selectedId) ?? CHALLENGES[0];
  const selectedPath = getChallengeFilePath(selected);
  const selectedJavaScriptFile = useMemo(() => files.find((file) =>
    file.type === 'file' && getNodePath(file.id, files).toLowerCase() === selectedPath.toLowerCase()
  ), [files, selectedPath]);
  const companionPath = selected.companionMsFileName
    ? selectedPath.slice(0, selectedPath.lastIndexOf('/') + 1) + selected.companionMsFileName
    : '';
  const selectedCompanionFile = useMemo(() => companionPath ? files.find((file) =>
    file.type === 'file' && getNodePath(file.id, files).toLowerCase() === companionPath.toLowerCase()
  ) : undefined, [files, companionPath]);
  const selectedFile = selected.runtime === 'javascript' && selectedCompanionFile
    ? selectedCompanionFile
    : selectedJavaScriptFile;
  const isActiveCandidate = Boolean(activeFile && (
    activeFile.id === selectedJavaScriptFile?.id || activeFile.id === selectedCompanionFile?.id
  ));
  const passedTasks = CHALLENGES.filter((challenge) => progress[challenge.id]?.passed).length;
  const executableTasks = CHALLENGES.length;
  const selectedProgress = progress[selected.id];

  const selectChallenge = (challenge: ChallengeDefinition) => {
    setSelectedId(challenge.id);
    setRunResult(null);
    setShowHints(false);
    const targetPath = getChallengeFilePath(challenge).toLowerCase();
    const file = files.find((node) => node.type === 'file' && getNodePath(node.id, files).toLowerCase() === targetPath);
    if (file) onOpenFile(file.id);
  };

  const storeResult = async (result: ChallengeRunResult) => {
    setRunResult(result);
    if (result.status !== 'locked') {
      const previous = progress[selected.id];
      const record: ChallengeProgressRecord = {
        id: selected.id,
        passed: Boolean(previous?.passed || result.passed),
        passedAssertions: Math.max(previous?.passedAssertions ?? 0, result.passedAssertions),
        totalAssertions: result.totalAssertions,
        attempts: (previous?.attempts ?? 0) + 1,
        lastAttemptAt: Date.now(),
      };
      setProgress((current) => ({ ...current, [selected.id]: record }));
      await saveChallengeProgress(record);
    }
  };

  const runTests = async () => {
    if (!selected || !activeFile || !isActiveCandidate || running || !selectedFile) return;
    setRunning(true);
    setRunResult(null);
    const requestId = `challenge-${selected.id}-${Date.now()}`;
    const timeoutResult = (): ChallengeRunResult => ({
      challengeId: selected.id, status: 'error', passed: false, passedAssertions: 0,
      totalAssertions: selected.tests.reduce((total, testCase) => total + testCase.assertions.length, 0),
      cases: [], elapsedMs: CHALLENGE_TIME_LIMIT_MS, executionError: t('challenge_time_limit'), diagnostics: [],
    });
    try {
      const isJavaScriptChallenge = selected.runtime === 'javascript';
      const worker = isJavaScriptChallenge
        ? new Worker(new URL('../workers/javascriptRuntime.worker.ts', import.meta.url), { type: 'module' })
        : new Worker(new URL('../workers/challengeEvaluation.worker.ts', import.meta.url), { type: 'module' });
      const timeout = window.setTimeout(() => {
        worker.terminate();
        void storeResult(timeoutResult());
        setRunning(false);
      }, CHALLENGE_TIME_LIMIT_MS);

      worker.onmessage = async (event: MessageEvent) => {
        const payload = event.data;
        if (isJavaScriptChallenge && payload?.requestId !== requestId) return;
        window.clearTimeout(timeout);
        worker.terminate();
        const result = (isJavaScriptChallenge ? payload?.result : payload) as ChallengeRunResult;
        if (!result || typeof result.passed !== 'boolean') {
          await storeResult({
            challengeId: selected.id, status: 'error', passed: false, passedAssertions: 0,
            totalAssertions: selected.tests.reduce((total, testCase) => total + testCase.assertions.length, 0),
            cases: [], elapsedMs: 0, executionError: String(payload?.message ?? 'The challenge worker returned an invalid response.'), diagnostics: [],
          });
        } else {
          await storeResult(result);
        }
        setRunning(false);
      };
      worker.onerror = () => {
        window.clearTimeout(timeout);
        worker.terminate();
        void storeResult({
          challengeId: selected.id, status: 'error', passed: false, passedAssertions: 0,
          totalAssertions: selected.tests.reduce((total, testCase) => total + testCase.assertions.length, 0),
          cases: [], elapsedMs: 0, executionError: 'The challenge worker could not start. Check the browser worker and build configuration.', diagnostics: [],
        });
        setRunning(false);
      };

      if (isJavaScriptChallenge) {
        const usesMsCompanion = Boolean(selected.companionMsFileName);
        const candidateFile = usesMsCompanion ? selectedCompanionFile : selectedJavaScriptFile;
        if (!candidateFile) throw new Error('The required JavaScript or companion MS challenge file is missing.');
        worker.postMessage({
          kind: 'run-javascript-challenge', requestId, challengeId: selected.id,
          source: candidateFile.content ?? '',
          evalOptions: {
            angleMode, precision, numberFormat, unitSystem,
            fileId: candidateFile.id, filePath: getNodePath(candidateFile.id, files),
          },
          workspaceFiles: files,
        });
      } else {
        worker.postMessage({
          challengeId: selected.id,
          source: selectedFile.content ?? '',
          evalOptions: {
            angleMode, precision, numberFormat, unitSystem,
            fileId: selectedFile.id, filePath: getNodePath(selectedFile.id, files),
          },
          workspaceFiles: files,
        });
      }
    } catch (error) {
      await storeResult({
        challengeId: selected.id, status: 'error', passed: false, passedAssertions: 0,
        totalAssertions: selected.tests.reduce((total, testCase) => total + testCase.assertions.length, 0),
        cases: [], elapsedMs: 0,
        executionError: error instanceof Error ? error.message : String(error), diagnostics: [],
      });
      setRunning(false);
    }
  };

  const groups = useMemo(() => {
    const folderOrder = [...new Set(CHALLENGES.map((challenge) => challenge.folder))];
    return folderOrder.map((folder) => ({
      folder,
      challenges: CHALLENGES.filter((challenge) => challenge.folder === folder),
    }));
  }, []);

  return (
    <div className="h-full min-h-0 flex flex-col md:flex-row overflow-hidden" style={{ color: 'var(--ide-text-primary)' }}>
      <aside
        className="shrink-0 md:w-[230px] md:max-w-[38%] h-[124px] md:h-full overflow-y-auto border-b md:border-b-0 md:border-e thin-scroll"
        style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-sidebar)' }}
        aria-label={t('challenge_title')}
      >
        <div className="sticky top-0 z-10 px-3 py-2 border-b text-[11px] font-semibold uppercase tracking-wide flex items-center justify-between" style={{ backgroundColor: 'var(--ide-bg-sidebar)', borderColor: 'var(--ide-border-subtle)', color: 'var(--ide-text-muted)' }}>
          <span>{t('challenge_title')}</span>
          <span className="tabular-nums">{fd(passedTasks)}/{fd(executableTasks)}</span>
        </div>
        <div className="px-3 pt-2 pb-1">
          <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--ide-bg-hover)' }}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, (passedTasks / Math.max(1, executableTasks)) * 100)}%`, backgroundColor: 'var(--ide-success)' }} />
          </div>
        </div>
        {groups.map(({ folder, challenges }) => (
          <section key={folder} className="pb-1">
            <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wide font-semibold" style={{ color: 'var(--ide-text-muted)' }}>{folderLabel(folder, lang)}</div>
            {challenges.map((challenge) => {
              const active = challenge.id === selected.id;
              const record = progress[challenge.id];
              return (
                <button
                  key={challenge.id}
                  type="button"
                  disabled={running}
                  aria-pressed={active}
                  onClick={() => selectChallenge(challenge)}
                  className="w-full text-start px-3 py-1.5 flex items-center gap-2 text-[11.5px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                  style={{
                    backgroundColor: active ? 'var(--ide-bg-active)' : 'transparent',
                    color: active ? 'var(--ide-text-bright)' : 'var(--ide-text-primary)',
                    borderInlineStart: active ? '2px solid var(--ide-accent)' : '2px solid transparent',
                  }}
                >
                  {record?.passed
                    ? <CheckCircle2 size={12} className="shrink-0" style={{ color: 'var(--ide-success)' }} />
                    : record
                      ? <XCircle size={12} className="shrink-0" style={{ color: 'var(--ide-warning)' }} />
                      : <Circle size={12} className="shrink-0" style={{ color: 'var(--ide-text-muted)' }} />}
                  <span className="min-w-0 flex-1 truncate">{lang === 'ar' ? challenge.titleAr : challenge.titleEn}</span>
                  <span className="text-[9px] tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>{fd(challenge.number)}</span>
                </button>
              );
            })}
          </section>
        ))}
      </aside>

      <main className="flex-1 min-w-0 min-h-0 overflow-y-auto thin-scroll p-3 md:p-4" aria-live="polite">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--ide-bg-hover)', color: 'var(--ide-text-muted)' }}>{difficultyLabel(selected.difficulty, t)}</span>
              <span className="text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>{lang === 'ar' ? selected.topicAr : selected.topicEn}</span>
              {selected.runtime === 'javascript' && <span className="text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>{lang === 'ar' ? 'بيئة JavaScript' : 'JavaScript runtime'}</span>}
            </div>
            <h2 className="text-[15px] font-semibold leading-6">{lang === 'ar' ? selected.titleAr : selected.titleEn}</h2>
          </div>
          {selectedProgress && (
            <div className="text-[10px] flex flex-col items-end gap-1" style={{ color: 'var(--ide-text-muted)' }}>
              <span>{t('challenge_attempts')}: {fd(selectedProgress.attempts)}</span>
              <span>{t('challenge_best')}: {selectedProgress.passed ? t('challenge_passed') : `${fd(selectedProgress.passedAssertions)}/${fd(selectedProgress.totalAssertions)}`}</span>
            </div>
          )}
        </div>

        <section className="mt-3 rounded-md border p-3" style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-panel)' }}>
          <h3 className="text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--ide-text-muted)' }}>{t('challenge_prompt')}</h3>
          <p className="text-[12.5px] leading-5 whitespace-pre-wrap">{lang === 'ar' ? selected.promptAr : selected.promptEn}</p>
          <div className="mt-3 pt-2 border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            <h3 className="text-[11px] font-semibold uppercase tracking-wide mb-1" style={{ color: 'var(--ide-text-muted)' }}>{t('challenge_instructions')}</h3>
            <p className="text-[11.5px] leading-5" style={{ color: 'var(--ide-text-secondary)' }}>{lang === 'ar' ? selected.instructionsAr : selected.instructionsEn}</p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px]" style={{ color: 'var(--ide-text-muted)' }}>
            <Code2 size={12} />
            <span>{t('challenge_active_file')}: <span className="font-mono-code">{selected.fileName}</span></span>
            <span className="opacity-60">·</span>
            <span>{t('challenge_scope_note')}</span>
          </div>
        </section>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!isActiveCandidate && selectedJavaScriptFile && (
            <button type="button" onClick={() => onOpenFile(selectedJavaScriptFile.id)} className="px-3 py-1.5 rounded text-[11px] font-medium border" style={{ borderColor: 'var(--ide-border)', backgroundColor: 'var(--ide-bg-hover)' }}>
              {t('challenge_open_file')}
            </button>
          )}
          {!selectedFile && (
            <span className="text-[11px]" style={{ color: 'var(--ide-warning)' }}>{t('challenge_open_required')}</span>
          )}
          <button
            type="button"
            disabled={!isActiveCandidate || running || !selectedFile}
            aria-busy={running}
            onClick={() => void runTests()}
            className="px-3.5 py-1.5 rounded text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ color: '#fff', backgroundColor: 'var(--ide-accent)' }}
          >
            {running ? <Clock3 size={13} className="animate-pulse" /> : <Play size={13} />}
            {running ? t('challenge_running') : t('challenge_run_tests')}
          </button>
          <button type="button" onClick={() => setShowHints((value) => !value)} className="px-2.5 py-1.5 rounded text-[11px] inline-flex items-center gap-1.5 border" style={{ borderColor: 'var(--ide-border-subtle)', color: 'var(--ide-text-secondary)' }} aria-expanded={showHints}>
            <Lightbulb size={13} />{t('challenge_hints')}
          </button>
          {runResult && <span className="text-[10px] inline-flex items-center gap-1" style={{ color: runResult.passed ? 'var(--ide-success)' : runResult.status === 'error' ? 'var(--ide-danger)' : 'var(--ide-warning)' }}><RotateCcw size={11} />{t('challenge_attempts')}: {fd(progress[selected.id]?.attempts ?? 0)}</span>}
        </div>

        {showHints && (
          <section className="mt-2 rounded-md border p-3" style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-panel)' }}>
            <ul className="list-disc ps-5 space-y-1 text-[11.5px]" style={{ color: 'var(--ide-text-secondary)' }}>
              {(lang === 'ar' ? selected.hintsAr : selected.hintsEn).map((hint, index) => <li key={index}>{hint}</li>)}
            </ul>
          </section>
        )}

        {runResult && (
          <section className="mt-3" aria-label={t('challenge_assertions')}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-[12px] font-semibold">
                {runResult.status === 'passed' ? <CheckCircle2 size={15} style={{ color: 'var(--ide-success)' }} /> : runResult.status === 'error' ? <XCircle size={15} style={{ color: 'var(--ide-danger)' }} /> : <XCircle size={15} style={{ color: 'var(--ide-warning)' }} />}
                {runResult.status === 'passed' ? t('challenge_passed') : runResult.status === 'error' ? t('challenge_execution_error') : t('challenge_failed')}
              </div>
              <span className="text-[10.5px] tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>{fd(runResult.passedAssertions)}/{fd(runResult.totalAssertions)} {t('challenge_passed_count')} · {fd(Math.round(runResult.elapsedMs))} ms</span>
            </div>
            {runResult.executionError && (
              <div className="mb-2 rounded border p-2 text-[11px] whitespace-pre-wrap" style={{ color: 'var(--ide-danger)', borderColor: 'var(--ide-danger)', backgroundColor: 'var(--ide-bg-panel)' }}>
                {runResult.executionError}
              </div>
            )}
            {runResult.cases.map((testCase) => (
              <div key={testCase.id} className="mb-2 rounded-md border overflow-hidden" style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-panel)' }}>
                <div className="px-3 py-2 flex items-center gap-2 border-b text-[11px] font-semibold" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                  {testCase.passed ? <CheckCircle2 size={13} style={{ color: 'var(--ide-success)' }} /> : <XCircle size={13} style={{ color: 'var(--ide-danger)' }} />}
                  <span>{lang === 'ar' ? testCase.titleAr : testCase.titleEn}</span>
                  <span className="ms-auto text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>{testCase.assertions.filter((assertion) => assertion.passed).length}/{testCase.assertions.length}</span>
                </div>
                <div className="divide-y" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                  {testCase.assertions.map((assertion) => (
                    <div key={assertion.id} className="px-3 py-2 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-1 text-[10.5px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {assertion.passed ? <CheckCircle2 size={12} className="shrink-0" style={{ color: 'var(--ide-success)' }} /> : <XCircle size={12} className="shrink-0" style={{ color: 'var(--ide-danger)' }} />}
                        <span className="truncate">{lang === 'ar' ? assertion.labelAr : assertion.labelEn}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 font-mono-code math-ltr">
                        <div className="min-w-0"><span className="block font-sans text-[9px] mb-0.5" style={{ color: 'var(--ide-text-muted)' }}>{t('challenge_expected')}</span><span className="break-all">{assertion.expected}</span></div>
                        <div className="min-w-0"><span className="block font-sans text-[9px] mb-0.5" style={{ color: 'var(--ide-text-muted)' }}>{t('challenge_actual')}</span><span className="break-all">{assertion.actual}</span></div>
                      </div>
                      {assertion.detail && <p className="col-span-full ps-5 text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>{assertion.detail}</p>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {runResult.diagnostics.length > 0 && (
              <div className="text-[10.5px] rounded border p-2 space-y-1" style={{ borderColor: 'var(--ide-border-subtle)', color: 'var(--ide-text-secondary)' }}>
                {runResult.diagnostics.map((diagnostic, index) => <div key={index}>Line {diagnostic.line}: {diagnostic.message}</div>)}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
