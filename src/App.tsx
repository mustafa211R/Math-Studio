import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  AngleMode,
  BottomPanelTab,
  CommandItem,
  CursorPosition,
  DiagnosticItem,
  EditorPaneState,
  EditorSettings,
  FileNode,
  Geometry2DShape,
  GitCommit,
  OutputLogEntry,
  SidebarView,
  StyleSpan,
  TerminalLine,
  ThemeId,
  ToastMessage,
  UiLanguage,
  VariableInfo,
  WorksheetEvalSummary,
} from './types/ide';
import {
  createDefaultFiles,
  createInitialCommit,
  DEFAULT_SETTINGS,
} from './data/defaultWorkspace';
import { mergeLearningLibraryFiles } from './data/learningCatalog';
import { mergeChallengeFiles } from './data/challenges';
import { mergeJavaScriptWorkspaceFiles } from './data/javascriptWorkspace';
import {
  detectLanguage,
  downloadSingleFile,
  downloadWorkspaceZip,
  exportLatexDocument,
  findNodeByPath,
  getDescendantIds,
  getNodePath,
  makeUniqueId,
  scanWorkspaceDiagnostics,
} from './utils/fileSystem';
import {
  loadPersistedCommits,
  loadPersistedFiles,
  loadPersistedSettings,
  savePersistedCommits,
  savePersistedFiles,
  savePersistedSettings,
} from './utils/storage';
import { evaluateSingleCommand, evaluateWorksheet } from './engine/evaluate';
import { I18nProvider, translate } from './i18n';
import { TitleBar } from './components/TitleBar';
import { FormatRibbon } from './components/FormatRibbon';
import { ActivityBar } from './components/ActivityBar';
import { ExplorerSidebar } from './components/ExplorerSidebar';
import { SearchSidebar } from './components/SearchSidebar';
import { VariablesSidebar } from './components/VariablesSidebar';
import { SymbolsSidebar } from './components/SymbolsSidebar';
import {
  SourceControlSidebar,
  ChangedFileItem,
  computeGitChanges,
} from './components/SourceControlSidebar';
import { ExtensionsSidebar } from './components/ExtensionsSidebar';
import { RunSidebar } from './components/RunSidebar';
import { CodeEditorPane } from './components/CodeEditorPane';
import { DiffViewer } from './components/DiffViewer';
import { PreviewPane } from './components/PreviewPane';
import { BottomPanel } from './components/BottomPanel';
import { StatusBar } from './components/StatusBar';
import { CommandPalette } from './components/CommandPalette';
const SettingsModal = React.lazy(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })));
const ShortcutsModal = React.lazy(() => import('./components/ShortcutsModal').then(m => ({ default: m.ShortcutsModal })));
const SymbolsWindowModal = React.lazy(() => import('./components/SymbolsWindowModal').then(m => ({ default: m.SymbolsWindowModal })));
const InsertObjectModal = React.lazy(() => import('./components/InsertObjectModal').then(m => ({ default: m.InsertObjectModal })));
import { DerivationModal } from './components/DerivationModal';
import { DebugModal } from './components/DebugModal';
import { X, Sigma } from 'lucide-react';

const WORKSPACE_NAME = 'Math Studio';

export default function App() {
  const defaultFilesRef = useRef<FileNode[] | null>(null);
  if (!defaultFilesRef.current) defaultFilesRef.current = mergeChallengeFiles(createDefaultFiles());

  const [files, setFiles] = useState<FileNode[]>(defaultFilesRef.current);
  const [settings, setSettings] = useState<EditorSettings>(DEFAULT_SETTINGS);
  const [commits, setCommits] = useState<GitCommit[]>(() => [
    createInitialCommit(defaultFilesRef.current!),
  ]);
  const [hydrated, setHydrated] = useState(false);

  // Workbench layout
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768);
  const [sidebarView, setSidebarView] = useState<SidebarView>('explorer');
  const [sidebarWidth, setSidebarWidth] = useState(258);
  const [bottomPanelOpen, setBottomPanelOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768);
  const [bottomPanelTab, setBottomPanelTab] = useState<BottomPanelTab>('results');
  const [bottomPanelHeight, setBottomPanelHeight] = useState(235);

  // Give the drawing workspace enough room on phones and tablets without
  // forcing every other bottom-panel tab to consume the same space.
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768 && bottomPanelOpen && sidebarOpen) {
      setSidebarOpen(false);
    }
  }, [bottomPanelOpen, sidebarOpen]);

  useEffect(() => {
    if (!bottomPanelOpen || (bottomPanelTab !== 'draw' && bottomPanelTab !== 'graph')) return;
    const targetHeight = window.innerWidth < 768
      ? Math.min(470, Math.max(300, Math.round(window.innerHeight * (bottomPanelTab === 'graph' ? 0.46 : 0.48))))
      : bottomPanelTab === 'graph' ? 340 : 310;
    setBottomPanelHeight((current) => Math.max(current, targetHeight));
  }, [bottomPanelOpen, bottomPanelTab]);
  const [splitEditor, setSplitEditor] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewWidth, setPreviewWidth] = useState(430);

  // Tree & editor tabs
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    () => new Set()
  );
  const [primaryPane, setPrimaryPane] = useState<EditorPaneState>({
    id: 'primary',
    openTabIds: ['file-project-ms'],
    activeTabId: 'file-project-ms',
  });
  const [secondaryPane, setSecondaryPane] = useState<EditorPaneState>({
    id: 'secondary',
    openTabIds: ['file-project-ms'],
    activeTabId: 'file-project-ms',
  });
  const [focusedPaneId, setFocusedPaneId] = useState<'primary' | 'secondary'>('primary');
  const [cursor, setCursor] = useState<CursorPosition>({
    line: 1,
    col: 1,
    selectionLength: 0,
    selectionFrom: 0,
    selectionTo: 0,
  });
  const [jumpTarget, setJumpTarget] = useState<{ fileId: string; line: number; nonce: number } | null>(null);
  const [insertRequest, setInsertRequest] = useState<{ text: string; latexTemplate?: string; nonce: number } | null>(null);
  const [selectedStepLine, setSelectedStepLine] = useState<number | null>(null);
  const [triggerCreate, setTriggerCreate] = useState<{
    type: 'file' | 'folder';
    parentId: string | null;
    nonce: number;
  } | null>(null);

  // Diff & Modals
  const [activeDiff, setActiveDiff] = useState<{
    filePath: string;
    fileName: string;
    oldContent: string;
    newContent: string;
  } | null>(null);
  const [paletteMode, setPaletteMode] = useState<'commands' | 'files' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [symbolsWindowOpen, setSymbolsWindowOpen] = useState(false);
  const [insertModalOpen, setInsertModalOpen] = useState(false);
  const [editingShape, setEditingShape] = useState<Geometry2DShape | null>(null);
  const [derivationLine, setDerivationLine] = useState<number | null>(null);
  const [debugLine, setDebugLine] = useState<number | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  // Console & Output
  const [cwd, setCwd] = useState('/');
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>([
    {
      id: 'init-1',
      type: 'info',
      text: 'Math Studio Console — type math (e.g. solve 2*x+3=11, diff(x^3,x)) or "help".',
      timestamp: Date.now(),
    },
  ]);
  const [outputLogs, setOutputLogs] = useState<OutputLogEntry[]>([]);
  const runtimeWorkerRef = useRef<Worker | null>(null);
  const runtimeRequestIdRef = useRef(0);
  const [runningJavaScriptFileId, setRunningJavaScriptFileId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const uploadInputRef = useRef<HTMLInputElement>(null);

  // Hydrate from IndexedDB on boot
  useEffect(() => {
    let active = true;
    (async () => {
      const [storedFiles, storedSettings, storedCommits] = await Promise.all([
        loadPersistedFiles(),
        loadPersistedSettings(),
        loadPersistedCommits(),
      ]);
      if (!active) return;
      const restoredFiles = storedFiles && storedFiles.length > 0
        ? mergeJavaScriptWorkspaceFiles(mergeChallengeFiles(mergeLearningLibraryFiles(storedFiles)))
        : defaultFilesRef.current!;
      if (restoredFiles.length > 0) {
        setFiles(restoredFiles);
        const firstMs = restoredFiles.find((f) => f.type === 'file' && f.name === 'project.ms') ??
          restoredFiles.find((f) => f.type === 'file' && f.name.endsWith('.ms')) ??
          restoredFiles.find((f) => f.type === 'file');
        if (firstMs) {
          const openList = restoredFiles
            .filter((f) => f.type === 'file' && f.name.endsWith('.ms'))
            .slice(0, 3)
            .map((f) => f.id);
          setPrimaryPane({
            id: 'primary',
            openTabIds: openList.length ? openList : [firstMs.id],
            activeTabId: firstMs.id,
          });
        }
      }
      if (storedSettings) {
        setSettings((prev) => ({ ...prev, ...storedSettings }));
      }
      if (storedCommits && storedCommits.length > 0) {
        setCommits(storedCommits);
      }
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist changes to IndexedDB after hydration
  useEffect(() => {
    if (!hydrated) return;
    // Persist the full workspace after a short pause, not on every editor keystroke.
    // This keeps CodeMirror input responsive and avoids repeated full IndexedDB rewrites.
    const timer = window.setTimeout(() => {
      void savePersistedFiles(files);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [files, hydrated]);

  useEffect(() => {
    if (hydrated) savePersistedSettings(settings);
  }, [settings, hydrated]);

  useEffect(() => {
    if (hydrated) savePersistedCommits(commits);
  }, [commits, hydrated]);

  // Keep layout & alignment unchanged (LTR) when switching interface language to Arabic;
  // only switch to RTL if explicitly chosen in Settings.
  const effectiveDir: 'ltr' | 'rtl' =
    settings.direction === 'rtl' ? 'rtl' : 'ltr';

  // Apply theme, lang, dir to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.setAttribute('lang', settings.language);
    document.documentElement.setAttribute('dir', effectiveDir);
    if (settings.theme === 'light-plus' || settings.theme === 'ios-light') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  }, [settings.theme, settings.language, effectiveDir]);

  const showToast = useCallback((message: string, type: ToastMessage['type'] = 'info') => {
    const id = makeUniqueId('toast');
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 2600);
  }, []);

  const appendOutput = useCallback((level: OutputLogEntry['level'], source: string, message: string) => {
    setOutputLogs((prev) => [
      ...prev.slice(-249),
      { id: makeUniqueId('out'), level, source, message, timestamp: Date.now() },
    ]);
  }, []);

  const activePane = focusedPaneId === 'primary' ? primaryPane : secondaryPane;
  const activeFile = files.find((f) => f.id === activePane.activeTabId && f.type === 'file');

  // Reactive Math Engine Evaluation (debounced on content edits)
  const [evalSummary, setEvalSummary] = useState<WorksheetEvalSummary>({
    results: [],
    variables: [],
    plots: [],
    geometry2d: [],
    geometry3d: [],
    diagnostics: [],
    scope: {},
    durationMs: 0,
  });

  const runEvaluationNow = useCallback(
    (file: FileNode | undefined) => {
      runtimeWorkerRef.current?.terminate();
      runtimeWorkerRef.current = null;
      const runtimeEpoch = ++runtimeRequestIdRef.current;
      setRunningJavaScriptFileId(null);
      if (!file) {
        setEvalSummary({ results: [], variables: [], plots: [], geometry2d: [], geometry3d: [], diagnostics: [], scope: {}, durationMs: 0 });
        return;
      }
      const lang = file.language ?? detectLanguage(file.name);
      if (lang !== 'mathstudio') {
        const diags = scanWorkspaceDiagnostics(files);
        setEvalSummary({ results: [], variables: [], plots: [], geometry2d: [], geometry3d: [], diagnostics: diags, scope: {}, durationMs: 0 });
        return;
      }
      const source = file.content ?? '';
      const filePath = getNodePath(file.id, files);
      {
        // Every worksheet runs in a Worker: loops have no limit and Stop can end them.
        setRunningJavaScriptFileId(file.id);
        // The MS evaluator and synchronous JS exports run inside the same
        // disposable Worker realm. A postMessage bridge could not be synchronous.
        const worker = new Worker(new URL('./workers/javascriptRuntime.worker.ts', import.meta.url), { type: 'module' });
        runtimeWorkerRef.current = worker;
        const requestId = `ms-js-${runtimeEpoch}`;
        const emptySummary = (): WorksheetEvalSummary => ({
          results: [], variables: [], plots: [], geometry2d: [], geometry3d: [], diagnostics: [], scope: {}, durationMs: 0,
        });
        worker.onmessage = (event: MessageEvent) => {
          if (event.data?.requestId !== requestId) return;
          worker.terminate();
          setRunningJavaScriptFileId(null);
          if (runtimeWorkerRef.current === worker) runtimeWorkerRef.current = null;
          if (event.data.kind === 'math-result') {
            setEvalSummary(event.data.summary as WorksheetEvalSummary);
            const summary = event.data.summary as WorksheetEvalSummary;
            appendOutput(summary.diagnostics.some((item) => item.severity === 'error') ? 'error' : 'info', file.name,
              `Evaluated worksheet in ${summary.durationMs}ms`);
          } else {
            const summary = emptySummary();
            summary.diagnostics.push({
              id: `${file.id}-js-bridge-error`, fileId: file.id, filePath, line: 1, col: 1,
              severity: 'error', message: String(event.data.message ?? 'JavaScript bridge failed.'), source: 'javascript-runtime',
            });
            setEvalSummary(summary);
            appendOutput('error', file.name, String(event.data.message ?? 'JavaScript bridge failed.'));
          }
        };
        worker.onerror = (event) => {
          worker.terminate();
          setRunningJavaScriptFileId(null);
          if (runtimeWorkerRef.current === worker) runtimeWorkerRef.current = null;
          const summary = emptySummary();
          summary.diagnostics.push({
            id: `${file.id}-js-bridge-worker-error`, fileId: file.id, filePath, line: 1, col: 1,
            severity: 'error', message: event.message || 'JavaScript Worker failed to start.', source: 'javascript-runtime',
          });
          setEvalSummary(summary);
          appendOutput('error', file.name, event.message || 'JavaScript Worker failed.');
        };
        worker.postMessage({
          kind: 'evaluate-math-with-javascript', requestId, source,
          evalOptions: {
            angleMode: settings.angleMode, precision: settings.precision, numberFormat: settings.numberFormat,
            unitSystem: settings.unitSystem, fileId: file.id, filePath,
          },
          workspaceFiles: files,
        });
        return;
      }
    },
    [files, settings.angleMode, settings.precision, settings.numberFormat, settings.unitSystem, appendOutput]
  );

  const stopJavaScriptExecution = useCallback(() => {
    if (runtimeWorkerRef.current) {
      runtimeWorkerRef.current.terminate();
      runtimeWorkerRef.current = null;
      runtimeRequestIdRef.current += 1;
      setRunningJavaScriptFileId(null);
      appendOutput('system', 'JavaScript', 'Execution stopped.');
    }
  }, [appendOutput]);

  const runActiveFile = useCallback((fileId: string) => {
    const file = files.find((item) => item.id === fileId && item.type === 'file');
    if (!file) return;
    const language = file.language ?? detectLanguage(file.name);
    if (language !== 'javascript') {
      runEvaluationNow(file);
      setBottomPanelOpen(true);
      setBottomPanelTab('results');
      return;
    }

    runtimeWorkerRef.current?.terminate();
    const worker = new Worker(new URL('./workers/javascriptRuntime.worker.ts', import.meta.url), { type: 'module' });
    runtimeWorkerRef.current = worker;
    const requestId = `js-${++runtimeRequestIdRef.current}`;
    setRunningJavaScriptFileId(file.id);
    setBottomPanelOpen(true);
    setBottomPanelTab('output');
    appendOutput('system', file.name, 'JavaScript execution started in an isolated Worker.');
    const filePath = getNodePath(file.id, files);
    const timer = window.setTimeout(() => {
      if (runtimeRequestIdRef.current !== Number(requestId.split('-').pop())) return;
      worker.terminate();
      if (runtimeWorkerRef.current === worker) runtimeWorkerRef.current = null;
      setRunningJavaScriptFileId(null);
      appendOutput('error', file.name, 'Execution exceeded the 8 second limit; the Worker was terminated.');
    }, 8000);
    worker.onmessage = (event: MessageEvent) => {
      if (event.data?.requestId !== requestId) return;
      window.clearTimeout(timer);
      worker.terminate();
      if (runtimeWorkerRef.current === worker) runtimeWorkerRef.current = null;
      setRunningJavaScriptFileId(null);
      if (event.data.kind === 'javascript-result') {
        const result = event.data.result as {
          logs?: Array<{ level: 'log' | 'info' | 'warn' | 'error'; text: string }>;
          value?: unknown;
          exports?: string[];
          diagnostics?: Array<{ filePath: string; message: string; line?: number; col?: number; severity: 'error' | 'warning' }>;
          durationMs?: number;
        };
        (result.logs ?? []).forEach((item) => appendOutput(item.level, file.name, item.text));
        if (result.value !== undefined) {
          let formatted: string;
          try { formatted = JSON.stringify(result.value); } catch { formatted = String(result.value); }
          appendOutput('info', file.name, `Returned: ${formatted ?? String(result.value)}`);
        }
        if (result.exports?.length) appendOutput('info', file.name, `Exports: ${result.exports.join(', ')}`);
        const summary: WorksheetEvalSummary = {
          results: [], variables: [], plots: [], geometry2d: [], geometry3d: [], scope: {}, durationMs: result.durationMs ?? 0,
          diagnostics: (result.diagnostics ?? []).map((diagnostic, index) => ({
            id: `${file.id}-js-${index}`, fileId: file.id, filePath: diagnostic.filePath || filePath,
            line: diagnostic.line ?? 1, col: diagnostic.col ?? 1, severity: diagnostic.severity,
            message: diagnostic.message, source: 'javascript-runtime',
          })),
        };
        setEvalSummary(summary);
        appendOutput(summary.diagnostics.some((item) => item.severity === 'error') ? 'error' : 'info', file.name,
          `Finished in ${Math.round(summary.durationMs)}ms.`);
        if (summary.diagnostics.some((item) => item.severity === 'error')) setBottomPanelTab('problems');
      } else {
        const message = String(event.data.message ?? 'JavaScript execution failed.');
        setEvalSummary({
          results: [], variables: [], plots: [], geometry2d: [], geometry3d: [], scope: {}, durationMs: 0,
          diagnostics: [{
            id: `${file.id}-js-runtime-error`, fileId: file.id, filePath, line: 1, col: 1,
            severity: 'error', message, source: 'javascript-runtime',
          }],
        });
        appendOutput('error', file.name, message);
        setBottomPanelTab('problems');
      }
    };
    worker.onerror = (event) => {
      window.clearTimeout(timer);
      worker.terminate();
      if (runtimeWorkerRef.current === worker) runtimeWorkerRef.current = null;
      setRunningJavaScriptFileId(null);
      const message = event.message || 'The JavaScript Worker could not start.';
      setEvalSummary({
        results: [], variables: [], plots: [], geometry2d: [], geometry3d: [], scope: {}, durationMs: 0,
        diagnostics: [{ id: `${file.id}-js-worker-error`, fileId: file.id, filePath, line: 1, col: 1, severity: 'error', message, source: 'javascript-runtime' }],
      });
      appendOutput('error', file.name, message);
      setBottomPanelTab('problems');
    };
    worker.postMessage({ kind: 'run-javascript', requestId, fileId: file.id, filePath, workspaceFiles: files });
  }, [files, runEvaluationNow, appendOutput]);

  useEffect(() => () => {
    runtimeWorkerRef.current?.terminate();
    runtimeWorkerRef.current = null;
  }, []);

  const commitEditorContent = useCallback((paneId: 'primary' | 'secondary', fileId: string, content: string) => {
    if (!settings.autoEvaluate || focusedPaneId !== paneId) return;
    const file = files.find((item) => item.id === fileId && item.type === 'file');
    if (file) runEvaluationNow({ ...file, content });
  }, [files, focusedPaneId, runEvaluationNow, settings.autoEvaluate]);

  // Evaluate on file switches and evaluation-setting changes. Actual text
  // edits are evaluated by CodeEditorPane at explicit commit boundaries (and
  // immediately when a variable/function declaration is removed).
  const autoEvalSnapshotRef = useRef<{
    fileId: string | null;
    settingsKey: string;
    autoEvaluate: boolean;
  } | null>(null);

  useEffect(() => {
    const fileId = activeFile?.id ?? null;
    const settingsKey = [settings.angleMode, settings.precision, settings.numberFormat, settings.unitSystem].join('|');
    const previous = autoEvalSnapshotRef.current;
    const fileChanged = !previous || previous.fileId !== fileId;
    const evaluationSettingsChanged = Boolean(previous && previous.fileId === fileId && previous.settingsKey !== settingsKey);
    const autoEvaluateEnabled = Boolean(previous && !previous.autoEvaluate && settings.autoEvaluate);

    autoEvalSnapshotRef.current = { fileId, settingsKey, autoEvaluate: settings.autoEvaluate };

    if (!settings.autoEvaluate || (!fileChanged && !evaluationSettingsChanged && !autoEvaluateEnabled)) return;

    const timer = window.setTimeout(() => runEvaluationNow(activeFile), activeFile ? settings.autoEvaluateDelayMs : 0);
    return () => window.clearTimeout(timer);
  }, [
    activeFile?.id,
    settings.autoEvaluate,
    settings.autoEvaluateDelayMs,
    settings.angleMode,
    settings.precision,
    settings.numberFormat,
    settings.unitSystem,
    runEvaluationNow,
  ]);

  const diagnostics = evalSummary.diagnostics;
  const errorCount = useMemo(() => diagnostics.filter((d) => d.severity === 'error').length, [diagnostics]);
  const warningCount = useMemo(() => diagnostics.filter((d) => d.severity === 'warning').length, [diagnostics]);
  const gitChanges = useMemo(() => computeGitChanges(files, commits[0]), [files, commits]);
  const modifiedIds = useMemo(() => new Set(gitChanges.filter((c) => c.status !== 'D').map((c) => c.id)), [gitChanges]);
  const variableNames = useMemo(() => evalSummary.variables.map((v) => v.name), [evalSummary.variables]);

  const updateSettings = useCallback((patch: Partial<EditorSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const openFile = useCallback(
    (fileId: string, targetPane?: 'primary' | 'secondary') => {
      const file = files.find((f) => f.id === fileId && f.type === 'file');
      if (!file) return;
      setActiveDiff(null);
      setExpandedFolders((prev) => {
        const next = new Set(prev);
        let pId = file.parentId;
        while (pId) {
          next.add(pId);
          pId = files.find((f) => f.id === pId)?.parentId ?? null;
        }
        return next;
      });
      const pane = targetPane ?? focusedPaneId;
      const setter = pane === 'primary' ? setPrimaryPane : setSecondaryPane;
      setter((prev) => ({
        ...prev,
        openTabIds: prev.openTabIds.includes(fileId) ? prev.openTabIds : [...prev.openTabIds, fileId],
        activeTabId: fileId,
      }));
      setFocusedPaneId(pane);
    },
    [files, focusedPaneId]
  );

  const closeTab = useCallback((fileId: string, paneId: 'primary' | 'secondary') => {
    const setter = paneId === 'primary' ? setPrimaryPane : setSecondaryPane;
    setter((prev) => {
      const idx = prev.openTabIds.indexOf(fileId);
      if (idx === -1) return prev;
      const nextTabs = prev.openTabIds.filter((id) => id !== fileId);
      const nextActive = prev.activeTabId === fileId ? nextTabs[Math.min(idx, nextTabs.length - 1)] ?? null : prev.activeTabId;
      return { ...prev, openTabIds: nextTabs, activeTabId: nextActive };
    });
  }, []);

  const handleContentChange = useCallback(
    (fileId: string, content: string) => {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId
            ? { ...f, content, savedContent: settings.autoSave ? content : f.savedContent, updatedAt: Date.now() }
            : f
        )
      );
    },
    [settings.autoSave]
  );

  const saveFile = useCallback(
    (fileId: string) => {
      const target = files.find((f) => f.id === fileId);
      if (!target) return;
      setFiles((prev) =>
        prev.map((f) => (f.id === fileId ? { ...f, savedContent: f.content ?? '', updatedAt: Date.now() } : f))
      );
      showToast(`${translate(settings.language, 'file_save')}: ${target.name}`, 'success');
    },
    [files, settings.language, showToast]
  );

  const saveAll = useCallback(() => {
    setFiles((prev) => prev.map((f) => (f.type === 'file' ? { ...f, savedContent: f.content ?? '', updatedAt: Date.now() } : f)));
    showToast(translate(settings.language, 'file_saveAll'), 'success');
  }, [settings.language, showToast]);

  const createNode = useCallback(
    (parentId: string | null, type: 'file' | 'folder', name: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const finalName = type === 'file' && !cleanName.includes('.') ? `${cleanName}.ms` : cleanName;
      if (files.some((f) => f.parentId === parentId && f.name.toLowerCase() === finalName.toLowerCase())) {
        showToast(`"${finalName}" already exists`, 'warning');
        return;
      }
      const id = makeUniqueId(type);
      const newNode: FileNode =
        type === 'folder'
          ? { id, name: finalName, type: 'folder', parentId, updatedAt: Date.now() }
          : {
              id,
              name: finalName,
              type: 'file',
              parentId,
              language: detectLanguage(finalName),
              content: finalName.endsWith('.ms') ? `# ${finalName.replace(/\.ms$/, '')}\n\n` : '',
              savedContent: finalName.endsWith('.ms') ? `# ${finalName.replace(/\.ms$/, '')}\n\n` : '',
              updatedAt: Date.now(),
            };
      setFiles((prev) => [...prev, newNode]);
      if (parentId) setExpandedFolders((prev) => new Set(prev).add(parentId));
      if (type === 'file') {
        setPrimaryPane((prev) => ({ ...prev, openTabIds: [...prev.openTabIds, id], activeTabId: id }));
        setActiveDiff(null);
      } else {
        setExpandedFolders((prev) => new Set(prev).add(id));
      }
    },
    [files, showToast]
  );

  const renameNode = useCallback((nodeId: string, newName: string) => {
    const clean = newName.trim();
    if (!clean) return;
    setFiles((prev) =>
      prev.map((f) =>
        f.id === nodeId
          ? { ...f, name: clean, language: f.type === 'file' ? detectLanguage(clean) : undefined, updatedAt: Date.now() }
          : f
      )
    );
  }, []);

  const deleteNode = useCallback(
    (nodeId: string) => {
      const node = files.find((f) => f.id === nodeId);
      if (!node) return;
      const toRemove = new Set([nodeId, ...getDescendantIds(nodeId, files)]);
      setFiles((prev) => prev.filter((f) => !toRemove.has(f.id)));
      setPrimaryPane((prev) => {
        const nextTabs = prev.openTabIds.filter((id) => !toRemove.has(id));
        return { ...prev, openTabIds: nextTabs, activeTabId: prev.activeTabId && toRemove.has(prev.activeTabId) ? nextTabs[0] ?? null : prev.activeTabId };
      });
      setSecondaryPane((prev) => {
        const nextTabs = prev.openTabIds.filter((id) => !toRemove.has(id));
        return { ...prev, openTabIds: nextTabs, activeTabId: prev.activeTabId && toRemove.has(prev.activeTabId) ? nextTabs[0] ?? null : prev.activeTabId };
      });
      showToast(`Deleted ${node.name}`, 'info');
    },
    [files, showToast]
  );

  const moveNode = useCallback((nodeId: string, targetParentId: string | null) => {
    setFiles((prev) => prev.map((f) => (f.id === nodeId ? { ...f, parentId: targetParentId, updatedAt: Date.now() } : f)));
    if (targetParentId) setExpandedFolders((prev) => new Set(prev).add(targetParentId));
  }, []);

  const duplicateFile = useCallback(
    (fileId: string) => {
      const src = files.find((f) => f.id === fileId && f.type === 'file');
      if (!src) return;
      const dot = src.name.lastIndexOf('.');
      const base = dot > 0 ? src.name.slice(0, dot) : src.name;
      const ext = dot > 0 ? src.name.slice(dot) : '';
      const id = makeUniqueId('file');
      setFiles((prev) => [...prev, { ...src, id, name: `${base}.copy${ext}`, updatedAt: Date.now() }]);
      openFile(id);
    },
    [files, openFile]
  );

  // Word-like style layer mutations
  const applyStyle = useCallback(
    (patch: Partial<Omit<StyleSpan, 'from' | 'to'>>) => {
      if (!activeFile) return;
      const from = cursor.selectionFrom;
      const to = cursor.selectionTo;
      if (to <= from) {
        showToast(settings.language === 'ar' ? 'حدد نصًا في المحرر أولًا لتنسيقه' : 'Select text in the editor to apply formatting', 'info');
        return;
      }
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id ? { ...f, styles: [...(f.styles ?? []), { from, to, ...patch }] } : f
        )
      );
    },
    [activeFile, cursor, settings.language, showToast]
  );

  const clearFormatting = useCallback(() => {
    if (!activeFile) return;
    setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, styles: [], lineStyles: {} } : f)));
  }, [activeFile]);

  const alignLine = useCallback(
    (align: 'left' | 'center' | 'right') => {
      if (!activeFile) return;
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id
            ? { ...f, lineStyles: { ...(f.lineStyles ?? {}), [cursor.line]: { ...(f.lineStyles?.[cursor.line] ?? {}), align } } }
            : f
        )
      );
    },
    [activeFile, cursor.line]
  );

  const dirLine = useCallback(
    (dir: 'ltr' | 'rtl') => {
      if (!activeFile) return;
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id
            ? { ...f, lineStyles: { ...(f.lineStyles ?? {}), [cursor.line]: { ...(f.lineStyles?.[cursor.line] ?? {}), dir } } }
            : f
        )
      );
    },
    [activeFile, cursor.line]
  );

  // Reactive slider update from VariablesSidebar
  const handleUpdateVariableValue = useCallback(
    (variable: VariableInfo, nextValue: number) => {
      if (!activeFile) return;
      const lines = (activeFile.content ?? '').split('\n');
      const idx = variable.definedAtLine - 1;
      if (idx < 0 || idx >= lines.length) return;
      const formatted = Number(nextValue.toFixed(3)).toString();
      const oldLine = lines[idx];
      const eqIdx = oldLine.indexOf('=');
      if (eqIdx === -1) return;
      // Preserve trailing unit if present
      const rhs = oldLine.slice(eqIdx + 1).trim();
      const unitMatch = rhs.match(/^-?[\d.]+\s*(.*)$/);
      const suffix = unitMatch && unitMatch[1] ? ` ${unitMatch[1]}` : '';
      lines[idx] = `${oldLine.slice(0, eqIdx).trimEnd()} = ${formatted}${suffix}`;
      handleContentChange(activeFile.id, lines.join('\n'));
    },
    [activeFile, handleContentChange]
  );

  const insertAtCursor = useCallback(
    (text: string, latexTemplate?: string) => {
      if (!activeFile) return;
      setInsertRequest({ text, latexTemplate, nonce: Date.now() });
    },
    [activeFile]
  );

  const jumpToFileLine = useCallback(
    (fileId: string, line: number) => {
      openFile(fileId);
      setJumpTarget({ fileId, line, nonce: Date.now() });
    },
    [openFile]
  );

  const handleOpenDerivation = useCallback((line: number) => {
    setDerivationLine(line);
  }, []);

  const handleOpenDebug = useCallback(
    (line?: number) => {
      if (typeof line === 'number') {
        setDebugLine(line);
        return;
      }
      const firstErr = evalSummary.results.find((r) => r.status === 'error');
      if (firstErr) {
        setDebugLine(firstErr.line);
      } else {
        showToast(
          settings.language === 'ar' ? 'لا توجد أخطاء في الورقة الحالية' : 'No errors found in current worksheet',
          'success'
        );
      }
    },
    [evalSummary.results, settings.language, showToast]
  );

  const handleApplyQuickFix = useCallback(
    (line: number, fixedLine: string) => {
      if (!activeFile) return;
      const lines = (activeFile.content ?? '').split('\n');
      const idx = line - 1;
      if (idx < 0 || idx >= lines.length) return;
      lines[idx] = fixedLine;
      handleContentChange(activeFile.id, lines.join('\n'));
      setDebugLine(null);
      showToast(settings.language === 'ar' ? 'تم تطبيق التصحيح بنجاح' : 'Applied quick fix', 'success');
    },
    [activeFile, handleContentChange, settings.language, showToast]
  );

  const handleInlineResultClick = useCallback(
    (line: number) => {
      const r = evalSummary.results.find((x) => x.line === line);
      if (r?.status === 'error') {
        setDebugLine(line);
      } else if (r?.unresolvedVars?.length) {
        const names = r.unresolvedVars.join(settings.language === 'ar' ? '، ' : ', ');
        showToast(
          settings.language === 'ar'
            ? `المتغيرات ${names} غير معرّفة؛ تم الاحتفاظ بالتعبير رمزيًا دون افتراض قيمة عددية.`
            : `Unbound variable(s): ${names}. The expression is kept symbolic; no numeric value is assumed.`,
          'info'
        );
        setBottomPanelOpen(true);
        setBottomPanelTab('results');
      } else if ((r?.steps && r.steps.length > 0) || r?.plot) {
        setDerivationLine(line);
      } else {
        setBottomPanelOpen(true);
        setBottomPanelTab('results');
      }
    },
    [evalSummary.results, settings.language, showToast]
  );

  // Import / Export / Replace / Git
  const handleFilesSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const list = e.target.files;
      if (!list || list.length === 0) return;
      const added: FileNode[] = [];
      for (const f of Array.from(list)) {
        const text = await f.text();
        added.push({
          id: makeUniqueId('file'),
          name: f.name,
          type: 'file',
          parentId: null,
          language: detectLanguage(f.name),
          content: text,
          savedContent: text,
          updatedAt: Date.now(),
        });
      }
      setFiles((prev) => [...prev, ...added]);
      if (added[0]) openFile(added[0].id);
      e.target.value = '';
    },
    [openFile]
  );

  const handleDownloadZip = useCallback(async () => {
    await downloadWorkspaceZip(files, 'mathstudio-worksheets');
    showToast('Exported mathstudio-worksheets.zip', 'success');
  }, [files, showToast]);

  const handleExportLatex = useCallback(() => {
    if (!activeFile) return;
    exportLatexDocument(activeFile);
    showToast(`Exported ${activeFile.name.replace(/\.[^.]+$/, '')}.tex`, 'success');
  }, [activeFile, showToast]);

  const handleReplaceAll = useCallback(
    (query: string, replacement: string, options: { matchCase: boolean; wholeWord: boolean; useRegex: boolean }): number => {
      let total = 0;
      let regex: RegExp;
      try {
        const escaped = options.useRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(options.wholeWord ? `\\b${escaped}\\b` : escaped, options.matchCase ? 'g' : 'gi');
      } catch {
        return 0;
      }
      setFiles((prev) =>
        prev.map((f) => {
          if (f.type !== 'file') return f;
          const src = f.content ?? '';
          const m = src.match(regex);
          if (!m?.length) return f;
          total += m.length;
          return { ...f, content: src.replace(regex, replacement), updatedAt: Date.now() };
        })
      );
      return total;
    },
    []
  );

  const handleCommit = useCallback(
    (message: string) => {
      const snapshot: Record<string, string> = {};
      const names: Record<string, string> = {};
      for (const file of files) {
        if (file.type === 'file') {
          snapshot[file.id] = file.content ?? '';
          names[file.id] = getNodePath(file.id, files);
        }
      }
      const id = Math.random().toString(16).slice(2, 9);
      setCommits((prev) => [
        { id, message, timestamp: Date.now(), filesChanged: gitChanges.length, snapshot, names },
        ...prev,
      ]);
      setFiles((prev) => prev.map((f) => (f.type === 'file' ? { ...f, savedContent: f.content ?? '' } : f)));
      showToast(`Committed ${id}`, 'success');
    },
    [files, gitChanges.length, showToast]
  );

  const handleDiscardChange = useCallback(
    (change: ChangedFileItem) => {
      const head = commits[0];
      if (!head) return;
      if (change.status === 'U') deleteNode(change.id);
      else if (change.status === 'M') {
        const orig = head.snapshot[change.id] ?? '';
        setFiles((prev) => prev.map((f) => (f.id === change.id ? { ...f, content: orig, savedContent: orig } : f)));
      } else if (change.status === 'D') {
        const orig = head.snapshot[change.id] ?? '';
        setFiles((prev) => [
          ...prev,
          { id: change.id, name: change.name, type: 'file', parentId: null, language: detectLanguage(change.name), content: orig, savedContent: orig, updatedAt: Date.now() },
        ]);
      }
    },
    [commits, deleteNode]
  );

  // Interactive Math Console processor
  const handleConsoleCommand = useCallback(
    (rawCmd: string) => {
      const trimmed = rawCmd.trim();
      const push = (...items: Omit<TerminalLine, 'id' | 'timestamp'>[]) => {
        setTerminalLines((prev) => [
          ...prev,
          ...items.map((it) => ({ ...it, id: makeUniqueId('c'), timestamp: Date.now() })),
        ]);
      };

      push({ type: 'input', text: rawCmd, cwd });
      if (!trimmed) return;
      setCommandHistory((prev) => [...prev.slice(-49), trimmed]);

      const parts = trimmed.split(/\s+/);
      const cmd = parts[0].toLowerCase();
      const rest = trimmed.slice(parts[0].length).trim();

      if (cmd === 'help') {
        push({
          type: 'output',
          text: [
            'Math commands: any expression, solve 2*x^2-5*x+3=0, diff(x^3,x), integrate(x^2,x,0,3), 100 km/h to m/s',
            'Settings: mode deg|rad|grad  |  precision N  |  lang en|ar  |  theme dark-plus|light-plus|ios-light|ios-dark',
            'Files: ls, cat <file>, open <file>, touch <file>, rm <file>, clear, date',
          ].join('\n'),
        });
        return;
      }
      if (cmd === 'clear') {
        setTerminalLines([]);
        return;
      }
      if (cmd === 'date') {
        push({ type: 'output', text: new Date().toString() });
        return;
      }
      if (cmd === 'lang') {
        if (rest === 'ar' || rest === 'en') {
          updateSettings({ language: rest as UiLanguage });
          push({ type: 'success', text: `Language switched to ${rest === 'ar' ? 'العربية' : 'English'}` });
        } else push({ type: 'error', text: 'Usage: lang en | ar' });
        return;
      }
      if (cmd === 'mode') {
        if (['deg', 'rad', 'grad'].includes(rest)) {
          updateSettings({ angleMode: rest as AngleMode });
          push({ type: 'success', text: `Angle mode set to ${rest.toUpperCase()}` });
        } else push({ type: 'error', text: 'Usage: mode deg | rad | grad' });
        return;
      }
      if (cmd === 'precision') {
        const n = Number(rest);
        if (Number.isInteger(n) && n >= 2 && n <= 12) {
          updateSettings({ precision: n });
          push({ type: 'success', text: `Precision set to ${n}` });
        } else push({ type: 'error', text: 'Usage: precision 2..12' });
        return;
      }
      if (cmd === 'theme') {
        if (['dark-plus', 'light-plus', 'github-dark', 'monokai', 'ios-light', 'ios-dark'].includes(rest)) {
          updateSettings({ theme: rest as ThemeId });
          push({ type: 'success', text: `Theme set to ${rest}` });
        } else push({ type: 'error', text: 'Valid: dark-plus, light-plus, github-dark, monokai, ios-light, ios-dark' });
        return;
      }
      if (cmd === 'ls') {
        const names = files.filter((f) => f.parentId === null || cwd !== '/').map((f) => getNodePath(f.id, files));
        push({ type: 'output', text: names.join('\n') || '(empty)' });
        return;
      }
      if (cmd === 'cat' && rest) {
        const node = findNodeByPath(rest, files);
        if (node && node.type === 'file') push({ type: 'output', text: node.content ?? '' });
        else push({ type: 'error', text: `File not found: ${rest}` });
        return;
      }
      if (cmd === 'open' && rest) {
        const node = findNodeByPath(rest, files);
        if (node && node.type === 'file') {
          openFile(node.id);
          push({ type: 'success', text: `Opened ${rest}` });
        } else push({ type: 'error', text: `File not found: ${rest}` });
        return;
      }
      if (cmd === 'touch' && rest) {
        createNode(null, 'file', rest);
        push({ type: 'success', text: `Created ${rest}` });
        return;
      }
      if (cmd === 'rm' && rest) {
        const node = findNodeByPath(rest, files);
        if (node) {
          deleteNode(node.id);
          push({ type: 'success', text: `Deleted ${rest}` });
        } else push({ type: 'error', text: `Not found: ${rest}` });
        return;
      }

      // Evaluate as math!
      const res = evaluateSingleCommand(
        trimmed,
        {
          angleMode: settings.angleMode,
          precision: settings.precision,
          numberFormat: settings.numberFormat,
          unitSystem: settings.unitSystem,
        },
        evalSummary.scope
      );
      if (res.error) {
        push({ type: 'error', text: res.error });
      } else {
        push({ type: 'success', text: res.text, latex: res.latex });
      }
    },
    [cwd, files, settings, evalSummary.scope, updateSettings, openFile, createNode, deleteNode]
  );

  // Command palette entries (bilingual)
  const commands: CommandItem[] = useMemo(
    () => [
      { id: 'eval.all', category: 'Run', label: 'Evaluate All / حساب الكل', shortcut: 'Shift+Enter', action: () => activeFile && runActiveFile(activeFile.id) },
      { id: 'file.new', category: 'File', label: 'New Worksheet / ورقة عمل جديدة', shortcut: 'Ctrl+N', action: () => { setSidebarOpen(true); setSidebarView('explorer'); setTriggerCreate({ type: 'file', parentId: null, nonce: Date.now() }); } },
      { id: 'file.save', category: 'File', label: 'Save / حفظ', shortcut: 'Ctrl+S', action: () => activeFile && saveFile(activeFile.id) },
      { id: 'file.pdf', category: 'File', label: 'Export as PDF / تصدير PDF', action: () => setPreviewOpen(true) },
      { id: 'file.tex', category: 'File', label: 'Export as LaTeX / تصدير LaTeX', action: handleExportLatex },
      { id: 'file.zip', category: 'File', label: 'Export Project ZIP / تصدير ZIP', action: handleDownloadZip },
      { id: 'insert.fb', category: 'Insert', label: 'Symbols & Equations (x) / نافذة الرموز', shortcut: 'Ctrl+M', action: () => setSymbolsWindowOpen(true) },
      { id: 'insert.matrix', category: 'Insert', label: 'Insert Matrix 3×3 / إدراج مصفوفة', action: () => insertAtCursor('\nM = [1, 0, 2; 0, 3, 1; 4, 2, 5]\n') },
      { id: 'view.preview', category: 'View', label: 'Toggle Typeset Preview / المعاينة المنسقة', action: () => setPreviewOpen((v) => !v) },
      { id: 'view.graph', category: 'View', label: 'Open Graph / الرسم البياني', action: () => { setBottomPanelOpen(true); setBottomPanelTab('graph'); } },
      { id: 'view.steps', category: 'View', label: 'Show Steps / خطوات الحل', action: () => { setBottomPanelOpen(true); setBottomPanelTab('steps'); } },
      { id: 'view.tests', category: 'View', label: 'Challenges & Tests / التحديات والاختبارات', action: () => { setBottomPanelOpen(true); setBottomPanelTab('tests'); } },
      { id: 'tools.debug', category: 'Tools', label: 'Debug Errors / شرح وتصحيح الأخطاء', action: () => handleOpenDebug() },
      { id: 'lang.ar', category: 'Language', label: 'العربية (Arabic Text)', action: () => updateSettings({ language: 'ar' }) },
      { id: 'lang.en', category: 'Language', label: 'English', action: () => updateSettings({ language: 'en' }) },
      { id: 'tools.deg', category: 'Tools', label: 'Switch to Degrees / درجات', action: () => updateSettings({ angleMode: 'deg' }) },
      { id: 'tools.rad', category: 'Tools', label: 'Switch to Radians / راديان', action: () => updateSettings({ angleMode: 'rad' }) },
      { id: 'theme.iosLight', category: 'Theme', label: 'iOS Light', action: () => updateSettings({ theme: 'ios-light' }) },
      { id: 'theme.iosDark', category: 'Theme', label: 'iOS Dark', action: () => updateSettings({ theme: 'ios-dark' }) },
      { id: 'theme.darkPlus', category: 'Theme', label: 'Dark+ (VS Code)', action: () => updateSettings({ theme: 'dark-plus' }) },
      { id: 'prefs.settings', category: 'Settings', label: 'Open Settings / الإعدادات', shortcut: 'Ctrl+,', action: () => setSettingsOpen(true) },
    ],
    [activeFile, runEvaluationNow, runActiveFile, saveFile, handleExportLatex, handleDownloadZip, insertAtCursor, updateSettings]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); setPaletteMode('commands'); }
      else if (mod && !e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); setPaletteMode('files'); }
      else if (mod && e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); updateSettings({ language: settings.language === 'en' ? 'ar' : 'en' }); }
      else if (mod && e.key.toLowerCase() === 'm') { e.preventDefault(); setSymbolsWindowOpen(true); }
      else if (e.shiftKey && e.key === 'Enter' && !mod) { e.preventDefault(); activeFile && runActiveFile(activeFile.id) }
      else if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); setSidebarOpen((v) => !v); }
      else if (mod && e.key === '`') { e.preventDefault(); setBottomPanelOpen((v) => { if (!v) setBottomPanelTab('console'); return !v; }); }
      else if (mod && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); setSidebarOpen(true); setSidebarView('search'); }
      else if (mod && e.key === '\\') { e.preventDefault(); setSplitEditor((v) => !v); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); if (activeFile) saveFile(activeFile.id); }
      else if (mod && e.key.toLowerCase() === 'w') { if (activePane.activeTabId) { e.preventDefault(); closeTab(activePane.activeTabId, focusedPaneId); } }
      else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); setSidebarOpen(true); setSidebarView('explorer'); setTriggerCreate({ type: 'file', parentId: null, nonce: Date.now() }); }
      else if (mod && e.key === ',') { e.preventDefault(); setSettingsOpen(true); }
      else if (e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); updateSettings({ wordWrap: !settings.wordWrap }); }
      else if (e.key === 'F5') { e.preventDefault(); activeFile && runActiveFile(activeFile.id) }
      else if (e.key === 'Escape') {
        setPaletteMode(null);
        setSettingsOpen(false);
        setShortcutsOpen(false);
        setSymbolsWindowOpen(false);
        setDerivationLine(null);
        setDebugLine(null);
        setAboutOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFile, activePane.activeTabId, focusedPaneId, settings.language, settings.wordWrap, updateSettings, runEvaluationNow, runActiveFile, saveFile, closeTab]);

  // RTL-aware pointer drag resize handles
  const dirSign = effectiveDir === 'rtl' ? -1 : 1;

  const startSidebarResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: PointerEvent) => {
      setSidebarWidth(Math.max(190, Math.min(440, startW + (ev.clientX - startX) * dirSign)));
    };
    const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startBottomResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = bottomPanelHeight;
    const onMove = (ev: PointerEvent) => {
      setBottomPanelHeight(Math.max(120, Math.min(window.innerHeight - 200, startH - (ev.clientY - startY))));
    };
    const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startPreviewResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = previewWidth;
    const onMove = (ev: PointerEvent) => {
      setPreviewWidth(Math.max(280, Math.min(760, startW - (ev.clientX - startX) * dirSign)));
    };
    const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const resetWorkspace = useCallback(() => {
    const defaults = mergeChallengeFiles(createDefaultFiles());
    setFiles(defaults);
    setCommits([createInitialCommit(defaults)]);
    setExpandedFolders(new Set());
    setPrimaryPane({ id: 'primary', openTabIds: ['file-project-ms'], activeTabId: 'file-project-ms' });
    setSecondaryPane({ id: 'secondary', openTabIds: ['file-project-ms'], activeTabId: 'file-project-ms' });
    setActiveDiff(null);
    showToast(settings.language === 'ar' ? 'تمت استعادة ملف project.ms' : 'project.ms restored', 'info');
  }, [showToast, settings.language]);

  const cycleTheme = () => {
    const order: ThemeId[] = ['dark-plus', 'light-plus', 'github-dark', 'monokai', 'ios-light', 'ios-dark'];
    updateSettings({ theme: order[(order.indexOf(settings.theme) + 1) % order.length] });
  };

  const cycleAngleMode = () => {
    const order: AngleMode[] = ['deg', 'rad', 'grad'];
    updateSettings({ angleMode: order[(order.indexOf(settings.angleMode) + 1) % order.length] });
  };

  return (
    <I18nProvider lang={settings.language} dir={effectiveDir} digitStyle={settings.digitStyle}>
      <div
        className="app-shell h-screen w-screen flex flex-col overflow-hidden"
        style={{ backgroundColor: 'var(--ide-bg-editor)', color: 'var(--ide-text-primary)' }}
      >
        <input ref={uploadInputRef} type="file" multiple onChange={handleFilesSelected} className="hidden" aria-hidden="true" />

        {/* Title Bar with Bilingual Menus */}
        <TitleBar
          workspaceName={settings.language === 'ar' ? 'استوديو الرياضيات' : WORKSPACE_NAME}
          settings={settings}
          sidebarOpen={sidebarOpen}
          bottomPanelOpen={bottomPanelOpen}
          splitEditor={splitEditor}
          previewOpen={previewOpen}
          onToggleSidebar={() => {
            const opening = !sidebarOpen;
            if (opening && window.innerWidth < 768) setBottomPanelOpen(false);
            setSidebarOpen(opening);
          }}
          onToggleBottomPanel={() => {
            const opening = !bottomPanelOpen;
            if (opening && window.innerWidth < 768) setSidebarOpen(false);
            setBottomPanelOpen(opening);
          }}
          onToggleSplitEditor={() => setSplitEditor((v) => !v)}
          onTogglePreview={() => setPreviewOpen((v) => !v)}
          onOpenQuickOpen={() => setPaletteMode('files')}
          onOpenCommandPalette={() => setPaletteMode('commands')}
          onNewFile={() => { setSidebarOpen(true); setSidebarView('explorer'); setTriggerCreate({ type: 'file', parentId: null, nonce: Date.now() }); }}
          onNewFolder={() => { setSidebarOpen(true); setSidebarView('explorer'); setTriggerCreate({ type: 'folder', parentId: null, nonce: Date.now() }); }}
          onSaveFile={() => activeFile && saveFile(activeFile.id)}
          onSaveAll={saveAll}
          onCloseTab={() => activePane.activeTabId && closeTab(activePane.activeTabId, focusedPaneId)}
          onUploadFiles={() => uploadInputRef.current?.click()}
          onDownloadZip={handleDownloadZip}
          onExportPdf={() => setPreviewOpen(true)}
          onExportLatex={handleExportLatex}
          onEvaluateAll={() => { activeFile && runActiveFile(activeFile.id) }}
          onOpenSteps={() => { setBottomPanelOpen(true); setBottomPanelTab('steps'); }}
          onOpenGraph={() => { setBottomPanelOpen(true); setBottomPanelTab('graph'); }}
          onOpenSearch={() => { setSidebarOpen(true); setSidebarView('search'); }}
          onOpenVariables={() => { setSidebarOpen(true); setSidebarView('variables'); }}
          onOpenSymbols={() => setSymbolsWindowOpen(true)}
          onOpenFormulaBuilder={() => setSymbolsWindowOpen(true)}
          onInsertSnippet={insertAtCursor}
          onApplyStyle={applyStyle}
          onClearFormatting={clearFormatting}
          onAlignLine={alignLine}
          onDirLine={dirLine}
          onUpdateSettings={updateSettings}
          onClearConsole={() => setTerminalLines([])}
          onToggleConsole={() => { setBottomPanelOpen(true); setBottomPanelTab('console'); }}
          onSetLanguage={(lang) => updateSettings({ language: lang })}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenAbout={() => setAboutOpen(true)}
          onResetWorkspace={resetWorkspace}
          onFormatDocument={() => {
            if (!activeFile) return;
            const cleaned = (activeFile.content ?? '').split('\n').map((l) => l.trimEnd()).join('\n');
            handleContentChange(activeFile.id, cleaned);
            showToast('Formatted worksheet', 'success');
          }}
        />

        {/* Word-like Format Ribbon */}
        {settings.showRibbon && (
          <FormatRibbon
            settings={settings}
            onApplyStyle={applyStyle}
            onClearFormatting={clearFormatting}
            onAlignLine={alignLine}
            onDirLine={dirLine}
            onOpenSymbols={() => setSymbolsWindowOpen(true)}
            onOpenFormulaBuilder={() => setSymbolsWindowOpen(true)}
            onOpenPlotInsert={() => setInsertModalOpen(true)}
            onEvaluateAll={() => { activeFile && runActiveFile(activeFile.id) }}
            onUpdateSettings={updateSettings}
          />
        )}

        {/* Main Workbench */}
        <div className="app-workbench flex-1 flex min-h-0 overflow-hidden">
          <div className="app-activity-rail">
          <ActivityBar
            activeView={sidebarView}
            sidebarOpen={sidebarOpen}
            modifiedCount={gitChanges.length}
            variableCount={evalSummary.variables.length}
            onSelectView={(view) => {
              if (sidebarOpen && sidebarView === view) setSidebarOpen(false);
              else {
                if (window.innerWidth < 768) setBottomPanelOpen(false);
                setSidebarOpen(true);
                setSidebarView(view);
              }
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
          </div>

          {sidebarOpen && (
            <>
              <div
                className="app-workspace-sidebar shrink-0 h-full overflow-hidden border-e"
                style={{ width: `${sidebarWidth}px`, borderColor: 'var(--ide-border-subtle)' }}
              >
                {sidebarView === 'explorer' && (
                  <ExplorerSidebar
                    workspaceName={settings.language === 'ar' ? 'أوراق العمل' : 'worksheets'}
                    files={files}
                    activeFileId={activePane.activeTabId}
                    modifiedIds={modifiedIds}
                    expandedFolders={expandedFolders}
                    onToggleFolder={(id) =>
                      setExpandedFolders((prev) => {
                        const next = new Set(prev);
                        if (next.has(id)) next.delete(id);
                        else next.add(id);
                        return next;
                      })
                    }
                    onCollapseAll={() => setExpandedFolders(new Set())}
                    onOpenFile={(id) => openFile(id)}
                    onCreateNode={createNode}
                    onRenameNode={renameNode}
                    onDeleteNode={deleteNode}
                    onMoveNode={moveNode}
                    onDuplicateFile={duplicateFile}
                    onDownloadFile={(id) => { const f = files.find((x) => x.id === id); if (f) downloadSingleFile(f); }}
                    onUploadFiles={() => uploadInputRef.current?.click()}
                    onDownloadZip={handleDownloadZip}
                    onJumpToLine={(line) => activeFile && jumpToFileLine(activeFile.id, line)}
                    triggerCreate={triggerCreate}
                  />
                )}
                {sidebarView === 'search' && (
                  <SearchSidebar
                    files={files}
                    onOpenMatch={(fileId, line) => jumpToFileLine(fileId, line)}
                    onReplaceAll={handleReplaceAll}
                  />
                )}
                {sidebarView === 'variables' && (
                  <VariablesSidebar
                    variables={evalSummary.variables}
                    onJumpToLine={(line) => activeFile && jumpToFileLine(activeFile.id, line)}
                    onUpdateVariableValue={handleUpdateVariableValue}
                  />
                )}
                {sidebarView === 'symbols' && (
                  <SymbolsSidebar onInsertText={(text, latexTemplate) => insertAtCursor(text, latexTemplate)} />
                )}
                {sidebarView === 'git' && (
                  <SourceControlSidebar
                    changes={gitChanges}
                    commits={commits}
                    onCommit={handleCommit}
                    onDiscardChange={handleDiscardChange}
                    onOpenDiff={(change) => {
                      const oldContent = commits[0]?.snapshot[change.id] ?? '';
                      setActiveDiff({ filePath: change.path, fileName: change.name, oldContent, newContent: change.file?.content ?? '' });
                    }}
                    onOpenFile={(id) => openFile(id)}
                  />
                )}
                {sidebarView === 'run' && (
                  <RunSidebar
                    settings={settings}
                    onUpdateSettings={updateSettings}
                    onEvaluateAll={() => { activeFile && runActiveFile(activeFile.id) }}
                    onOpenPreview={() => setPreviewOpen(true)}
                    onOpenGraph={() => { setBottomPanelOpen(true); setBottomPanelTab('graph'); }}
                    onOpenSteps={() => { setBottomPanelOpen(true); setBottomPanelTab('steps'); }}
                    onExportPdf={() => setPreviewOpen(true)}
                    onExportLatex={handleExportLatex}
                    onDownloadZip={handleDownloadZip}
                  />
                )}
                {sidebarView === 'extensions' && (
                  <ExtensionsSidebar settings={settings} onUpdateSettings={updateSettings} />
                )}
              </div>
              <div
                className="app-sidebar-resize-handle resize-handle-x w-[4px] shrink-0 -ms-[2px] -me-[2px]"
                onPointerDown={startSidebarResize}
                aria-hidden="true"
              />
            </>
          )}

          {/* Center Editor + Preview + Bottom Panel */}
          <div className="workspace-center-column flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
              <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
                {activeDiff ? (
                  <DiffViewer
                    filePath={activeDiff.filePath}
                    fileName={activeDiff.fileName}
                    oldContent={activeDiff.oldContent}
                    newContent={activeDiff.newContent}
                    onClose={() => setActiveDiff(null)}
                  />
                ) : (
                  <>
                    <CodeEditorPane
                      paneId="primary"
                      isFocused={focusedPaneId === 'primary'}
                      files={files}
                      openTabIds={primaryPane.openTabIds}
                      activeTabId={primaryPane.activeTabId}
                      settings={settings}
                      evalResults={focusedPaneId === 'primary' ? evalSummary.results : []}
                      diagnostics={focusedPaneId === 'primary' ? diagnostics : []}
                      scope={evalSummary.scope}
                      variableNames={variableNames}
                      variables={evalSummary.variables}
                      onCommitContent={(fileId, content) => commitEditorContent('primary', fileId, content)}
                      jumpTarget={focusedPaneId === 'primary' ? jumpTarget : null}
                      insertRequest={focusedPaneId === 'primary' ? insertRequest : null}
                      onFocusPane={() => setFocusedPaneId('primary')}
                      onSelectTab={(id) => { setPrimaryPane((p) => ({ ...p, activeTabId: id })); setFocusedPaneId('primary'); }}
                      onCloseTab={(id) => closeTab(id, 'primary')}
                      onChangeContent={handleContentChange}
                      onSaveFile={saveFile}
                      onCursorChange={(pos) => focusedPaneId === 'primary' && setCursor(pos)}
                      onRunFile={(fileId) => runActiveFile(fileId)}
                      onStopFile={stopJavaScriptExecution}
                      runningFileId={runningJavaScriptFileId}
                      onInlineResultClick={handleInlineResultClick}
                      onOpenSymbolsWindow={() => setSymbolsWindowOpen(true)}
                      onOpenDerivation={handleOpenDerivation}
                      onOpenDebug={handleOpenDebug}
                      onEditShapeInDrawer={(shape) => {
                        setEditingShape(shape);
                        setBottomPanelOpen(true);
                        setBottomPanelTab('draw');
                        setBottomPanelHeight((h) => Math.max(h, 310));
                      }}
                      errorCount={errorCount}
                      onSplitEditor={() => setSplitEditor((v) => !v)}
                      onOpenNewFile={() => { setSidebarOpen(true); setSidebarView('explorer'); setTriggerCreate({ type: 'file', parentId: null, nonce: Date.now() }); }}
                      onOpenQuickOpen={() => setPaletteMode('files')}
                      onOpenTerminal={() => { setBottomPanelOpen(true); setBottomPanelTab('console'); }}
                    />
                    {splitEditor && (
                      <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden border-s" style={{ borderColor: 'var(--ide-border)' }}>
                        <CodeEditorPane
                          paneId="secondary"
                          isFocused={focusedPaneId === 'secondary'}
                          files={files}
                          openTabIds={secondaryPane.openTabIds}
                          activeTabId={secondaryPane.activeTabId}
                          settings={settings}
                          evalResults={focusedPaneId === 'secondary' ? evalSummary.results : []}
                          diagnostics={focusedPaneId === 'secondary' ? diagnostics : []}
                          scope={evalSummary.scope}
                          variableNames={variableNames}
                          variables={evalSummary.variables}
                          onCommitContent={(fileId, content) => commitEditorContent('secondary', fileId, content)}
                          jumpTarget={focusedPaneId === 'secondary' ? jumpTarget : null}
                          insertRequest={focusedPaneId === 'secondary' ? insertRequest : null}
                          onFocusPane={() => setFocusedPaneId('secondary')}
                          onSelectTab={(id) => { setSecondaryPane((p) => ({ ...p, activeTabId: id })); setFocusedPaneId('secondary'); }}
                          onCloseTab={(id) => closeTab(id, 'secondary')}
                          onChangeContent={handleContentChange}
                          onSaveFile={saveFile}
                          onCursorChange={(pos) => focusedPaneId === 'secondary' && setCursor(pos)}
                          onRunFile={(fileId) => runActiveFile(fileId)}
                      onStopFile={stopJavaScriptExecution}
                      runningFileId={runningJavaScriptFileId}
                          onInlineResultClick={handleInlineResultClick}
                          onOpenSymbolsWindow={() => setSymbolsWindowOpen(true)}
                          onOpenDerivation={handleOpenDerivation}
                          onOpenDebug={handleOpenDebug}
                          onEditShapeInDrawer={(shape) => {
                            setEditingShape(shape);
                            setBottomPanelOpen(true);
                            setBottomPanelTab('draw');
                            setBottomPanelHeight((h) => Math.max(h, 310));
                          }}
                          errorCount={errorCount}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>

              {previewOpen && (
                <>
                  <div
                    className="resize-handle-x w-[4px] shrink-0 -ms-[2px] -me-[2px]"
                    onPointerDown={startPreviewResize}
                    aria-hidden="true"
                  />
                  <div className="print-preview-host shrink-0 h-full overflow-hidden" style={{ width: `${previewWidth}px` }}>
                    <PreviewPane
                      file={activeFile}
                      results={evalSummary.results}
                      diagnostics={diagnostics}
                      scope={evalSummary.scope}
                      onClose={() => setPreviewOpen(false)}
                      onJumpToLine={(line) => activeFile && jumpToFileLine(activeFile.id, line)}
                      onOpenDerivation={handleOpenDerivation}
                      onOpenDebug={handleOpenDebug}
                    />
                  </div>
                </>
              )}
            </div>

            {bottomPanelOpen && (
              <>
                <div
                  className="mobile-results-resize-handle resize-handle-y h-[4px] shrink-0 -mt-[2px] -mb-[2px]"
                  onPointerDown={startBottomResize}
                  aria-hidden="true"
                />
                <div className="app-bottom-panel mobile-right-results-panel shrink-0 overflow-hidden" style={{ height: `${bottomPanelHeight}px` }}>
                  <BottomPanel
                    activeFile={activeFile}
                    workspaceFiles={files}
                    angleMode={settings.angleMode}
                    precision={settings.precision}
                    numberFormat={settings.numberFormat}
                    unitSystem={settings.unitSystem}
                    onOpenFile={openFile}
                    activeTab={bottomPanelTab}
                    onSelectTab={setBottomPanelTab}
                    onClose={() => setBottomPanelOpen(false)}
                    results={evalSummary.results}
                    evalDurationMs={evalSummary.durationMs}
                    plots={evalSummary.plots}
                    geometry2d={evalSummary.geometry2d}
                    geometry3d={evalSummary.geometry3d}
                    variables={evalSummary.variables}
                    initialDrawShape={editingShape}
                    onInsertGeometry={(expr) => insertAtCursor(expr)}
                    scope={evalSummary.scope}
                    selectedStepLine={selectedStepLine}
                    showStepExplanations={settings.showStepExplanations}
                    onSelectStepLine={setSelectedStepLine}
                    onJumpToLine={(line) => activeFile && jumpToFileLine(activeFile.id, line)}
                    onInsertSteps={insertAtCursor}
                    terminalLines={terminalLines}
                    cwd={cwd}
                    onRunCommand={handleConsoleCommand}
                    onClearTerminal={() => setTerminalLines([])}
                    commandHistory={commandHistory}
                    diagnostics={diagnostics}
                    onJumpToDiagnostic={(d: DiagnosticItem) => jumpToFileLine(d.fileId, d.line)}
                    outputLogs={outputLogs}
                    onClearOutput={() => setOutputLogs([])}
                    onOpenDerivation={handleOpenDerivation}
                    onOpenDebug={handleOpenDebug}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Status Bar */}
        <StatusBar
          branchName="main"
          errorCount={errorCount}
          warningCount={warningCount}
          cursor={cursor}
          language={activeFile ? activeFile.language ?? detectLanguage(activeFile.name) : null}
          settings={settings}
          evalDurationMs={evalSummary.durationMs}
          onClickBranch={() => { setSidebarOpen(true); setSidebarView('git'); }}
          onClickProblems={() => { setBottomPanelOpen(true); setBottomPanelTab('problems'); }}
          onCycleAngleMode={cycleAngleMode}
          onToggleTabSize={() => updateSettings({ tabSize: settings.tabSize === 2 ? 4 : 2 })}
          onToggleWordWrap={() => updateSettings({ wordWrap: !settings.wordWrap })}
          onToggleLanguage={() => updateSettings({ language: settings.language === 'en' ? 'ar' : 'en' })}
          onCycleTheme={cycleTheme}
        />

        {/* Modals & Palette */}
        {paletteMode && (
          <CommandPalette
            mode={paletteMode}
            files={files}
            commands={commands}
            onOpenFile={(id) => openFile(id)}
            onClose={() => setPaletteMode(null)}
          />
        )}
        {settingsOpen && (
          <React.Suspense fallback={null}><SettingsModal
            settings={settings}
            onUpdateSettings={updateSettings}
            onResetWorkspace={resetWorkspace}
            onClose={() => setSettingsOpen(false)}
          /></React.Suspense>
        )}
        {shortcutsOpen && <React.Suspense fallback={null}><ShortcutsModal onClose={() => setShortcutsOpen(false)} /></React.Suspense>}
        {symbolsWindowOpen && (
          <React.Suspense fallback={null}><SymbolsWindowModal
            onInsert={(expr, latexTemplate) => insertAtCursor(expr, latexTemplate)}
            onClose={() => setSymbolsWindowOpen(false)}
          /></React.Suspense>
        )}
        {insertModalOpen && (
          <React.Suspense fallback={null}><InsertObjectModal
            onClose={() => setInsertModalOpen(false)}
            onSelect={(choice) => {
              if (choice.kind === 'drawing') {
                setEditingShape(null);
                setBottomPanelOpen(true);
                setBottomPanelTab('draw');
                setBottomPanelHeight((h) => Math.max(h, 320));
              } else {
                insertAtCursor(choice.snippet);
              }
            }}
          /></React.Suspense>
        )}
        {derivationLine !== null && (() => {
          const target = evalSummary.results.find((r) => r.line === derivationLine);
          if (!target) return null;
          return (
            <DerivationModal
              result={target}
              onClose={() => setDerivationLine(null)}
              onOpenGraph={() => {
                setDerivationLine(null);
                setBottomPanelOpen(true);
                setBottomPanelTab(target.geometry3d && target.geometry3d.length > 0 ? 'geom3d' : 'graph');
              }}
            />
          );
        })()}
        {debugLine !== null && (() => {
          const target = evalSummary.results.find((r) => r.line === debugLine);
          if (!target) return null;
          return (
            <DebugModal
              result={target}
              knownVars={variableNames}
              onApplyFix={handleApplyQuickFix}
              onClose={() => setDebugLine(null)}
            />
          );
        })()}
        {aboutOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
            onClick={() => setAboutOpen(false)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="w-full max-w-[440px] rounded-[8px] border shadow-2xl p-5 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--ide-bg-sidebar)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text-primary)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sigma size={20} style={{ color: 'var(--ide-accent)' }} />
                  <h2 className="text-[15px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
                    {translate(settings.language, 'about_title')}
                  </h2>
                </div>
                <button type="button" onClick={() => setAboutOpen(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                  <X size={15} />
                </button>
              </div>
              <p className="text-[13px] leading-relaxed" style={{ color: 'var(--ide-text-primary)' }}>
                {translate(settings.language, 'about_body')}
              </p>
              <div className="rounded-md border p-3 flex flex-col gap-1.5 text-[12px]" style={{ borderColor: 'var(--ide-border)', background: 'var(--ide-bg-editor)' }}>
                <div><strong>{settings.language === 'ar' ? 'المشروع:' : 'Platform:'}</strong> {settings.language === 'ar' ? 'منصة تعلم الطلاب' : 'Student Learning Platform'}</div>
                <div><strong>{settings.language === 'ar' ? 'المطوّر:' : 'Developer:'}</strong> Professor Mustafa Rahim Fandi</div>
                <a href="https://mustafa211r.github.io/" target="_blank" rel="noreferrer" className="text-sky-500 hover:underline">mustafa211r.github.io</a>
                <div className="pt-1 leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
                  <strong>{settings.language === 'ar' ? 'الهدف:' : 'Goal:'}</strong>{' '}
                  {settings.language === 'ar'
                    ? 'توفير بيئة تفاعلية تساعد الطلاب على فهم الرياضيات عبر تدوين المعادلات، والحلول خطوة بخطوة، والرسم والهندسة، والبرمجة التعليمية؛ لتحويل المفاهيم إلى تجارب قابلة للاستكشاف وبناء التفكير الحسابي.'
                    : 'To help students understand mathematics through editable notation, step-by-step solutions, graphing, geometry, and educational programming—turning concepts into experiments that build computational thinking.'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Toasts */}
        {toasts.length > 0 && (
          <div className="fixed end-3 bottom-8 z-50 flex flex-col gap-2 pointer-events-none">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2 rounded-[5px] border shadow-xl text-[12px]"
                style={{
                  backgroundColor: 'var(--ide-bg-dropdown)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text-bright)',
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor:
                      toast.type === 'success'
                        ? 'var(--ide-success)'
                        : toast.type === 'error'
                        ? 'var(--ide-danger)'
                        : toast.type === 'warning'
                        ? 'var(--ide-warning)'
                        : 'var(--ide-accent)',
                  }}
                />
                <span>{toast.message}</span>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== toast.id))}
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </I18nProvider>
  );
}
