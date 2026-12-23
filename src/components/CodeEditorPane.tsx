import React, { useEffect, useRef, useMemo, useState } from 'react';
import { EditorState, Compartment, Extension, Prec } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  dropCursor,
  highlightSpecialChars,
  rectangularSelection,
  crosshairCursor,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, insertNewlineAndIndent, undo, redo } from '@codemirror/commands';
import { bracketMatching, foldGutter, foldKeymap, indentOnInput, indentUnit } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap, closeCompletion, acceptCompletion, selectedCompletion } from '@codemirror/autocomplete';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript';
import { linter } from '@codemirror/lint';
import { X, ChevronRight, Play, Square, Columns2, Sigma, FilePlus, Search, Terminal, Code2, Bug, Undo2, Redo2, Copy, Scissors, ClipboardPaste, MessageSquare } from 'lucide-react';
import {
  CursorPosition,
  DiagnosticItem,
  EditorSettings,
  EvalLineResult,
  FileNode,
  Geometry2DShape,
  LanguageId,
  VariableInfo,
} from '../types/ide';
import { getCodeMirrorTheme } from '../utils/codeMirrorTheme';
import { detectLanguage, getNodePath, getNodePathParts } from '../utils/fileSystem';
import { mathStudioLanguage } from '../editor/mathLanguage';
import { createMathAutocomplete } from '../editor/mathAutocomplete';
import { mathSignatureHelp } from '../editor/signatureHelp';
import { createJavaScriptAutocomplete } from '../editor/javascriptAutocomplete';
import { inlineResultsField, setInlineResultsEffect } from '../editor/inlineResults';
import { setWordEquationEffect, wordEquationExtension } from '../editor/mathEquationView';
import { setStyleLayerEffect, styleLayerField } from '../editor/styleLayer';
import {
  MathTreeEditor,
  PendingTreeInsert,
} from './MathTreeEditor';
import {
  MathSlot,
  cloneMathTree,
  createNodeFromSymbol,
  exprToMathTree,
} from '../engine/mathTree';
import { FileIcon } from './FileIcon';
import { InlineEditorGraphCard } from './InlineEditorGraphCard';
import { useI18n } from '../i18n';

function hasOpenWorksheetDelimiter(value: string): boolean {
  const stack: string[] = [];
  let quote: string | null = null;
  let escaped = false;
  const closing: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  for (const char of value) {
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '\"' || char === "'") quote = char;
    else if (char === '(' || char === '[' || char === '{') stack.push(char);
    else if (char in closing && stack.length) stack.pop();
  }
  return Boolean(quote || stack.length);
}

function worksheetAssignmentCounts(source: string): Map<string, number> {
  const counts = new Map<string, number>();
  // Only count complete assignments. An unfinished `x =` must immediately
  // invalidate the previous value, but must never be treated as a new value.
  const assignmentPattern = /^\s*([A-Za-z_\u0621-\u064A][\w\u0621-\u064A]*)\s*(?:\([^=\n]*\))?\s*(?::=|=)(?!=)\s*(\S[\s\S]*)$/;
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//')) continue;
    const match = line.match(assignmentPattern);
    if (!match) continue;
    const rhs = match[2].trim();
    // Trailing operators and open delimiters are unfinished edits, not values.
    if (!rhs || /(?:\+|-|\*|\/|\^|,|:=|=|<|>|<=|>=)$/.test(rhs) || hasOpenWorksheetDelimiter(rhs)) continue;
    counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  }
  return counts;
}

function toggleMathLineComment(view: EditorView): boolean {
  const selection = view.state.selection.main;
  const firstLine = view.state.doc.lineAt(selection.from).number;
  const endPos = selection.empty ? selection.to : Math.max(selection.from, selection.to - 1);
  const lastLine = view.state.doc.lineAt(endPos).number;
  const lines = Array.from({ length: lastLine - firstLine + 1 }, (_, index) => view.state.doc.line(firstLine + index));
  const nonEmpty = lines.filter((line) => line.text.trim().length > 0);
  const remove = nonEmpty.length > 0 && nonEmpty.every((line) => /^\s*\/\//.test(line.text));
  const changes = lines.filter((line) => line.text.trim().length > 0).map((line) => {
    const indent = line.text.match(/^\s*/)?.[0].length ?? 0;
    if (remove) {
      const marker = line.text.indexOf('//', indent);
      const removeEnd = line.text[marker + 2] === ' ' ? marker + 3 : marker + 2;
      return { from: line.from + marker, to: line.from + removeEnd, insert: '' };
    }
    return { from: line.from + indent, insert: '// ' };
  });
  if (changes.length) view.dispatch({ changes });
  view.focus();
  return true;
}

interface ActiveTreeEditor {
  line: number;
  topPx: number;
  leftPx: number;
  initialNodes: MathSlot;
  nonce: number;
}

interface CodeEditorPaneProps {
  paneId: 'primary' | 'secondary';
  isFocused: boolean;
  files: FileNode[];
  openTabIds: string[];
  activeTabId: string | null;
  settings: EditorSettings;
  evalResults: EvalLineResult[];
  diagnostics?: DiagnosticItem[];
  scope?: Record<string, unknown>;
  variableNames: string[];
  variables?: VariableInfo[];
  onCommitContent?: (fileId: string, content: string) => void;
  jumpTarget?: { fileId: string; line: number; nonce: number } | null;
  insertRequest?: { text: string; latexTemplate?: string; nonce: number } | null;
  onFocusPane: () => void;
  onSelectTab: (fileId: string) => void;
  onCloseTab: (fileId: string) => void;
  onChangeContent: (fileId: string, content: string) => void;
  onSaveFile: (fileId: string) => void;
  onCursorChange: (pos: CursorPosition) => void;
  onRunFile: (fileId: string) => void;
  onStopFile?: () => void;
  runningFileId?: string | null;
  onInlineResultClick: (line: number) => void;
  onOpenSymbolsWindow?: () => void;
  onOpenDerivation?: (line: number) => void;
  onOpenDebug?: (line?: number) => void;
  onEditShapeInDrawer?: (shape: Geometry2DShape) => void;
  errorCount?: number;
  onSplitEditor?: () => void;
  onOpenNewFile?: () => void;
  onOpenQuickOpen?: () => void;
  onOpenTerminal?: () => void;
}

function getLanguageExtension(lang: LanguageId): Extension {
  switch (lang) {
    case 'mathstudio':
      return mathStudioLanguage;
    case 'json':
      return json();
    case 'markdown':
      return markdown();
    case 'javascript':
      return [
        javascript(),
        linter((view) => {
          const tree = javascriptLanguage.parser.parse(view.state.doc.toString());
          const diagnostics: Array<{ from: number; to: number; severity: 'error'; message: string; source: string }> = [];
          tree.iterate({ enter(node) {
            if (node.type.isError) {
              diagnostics.push({ from: node.from, to: Math.min(view.state.doc.length, Math.max(node.to, node.from + 1)), severity: 'error', message: 'JavaScript syntax could not be parsed at this location.', source: 'JavaScript parser' });
            }
          } });
          return diagnostics;
        }),
      ];
    default:
      return [];
  }
}

function getEditorTextStyle(style: EditorSettings['editorTextStyle']): Extension {
  if (style === 'programming') {
    return EditorView.theme({
      '.cm-content': {
        fontFamily: '"JetBrains Mono", monospace',
        fontVariantLigatures: 'none',
        letterSpacing: 'normal',
      },
      '.cm-line': { fontFeatureSettings: 'normal' },
    });
  }
  return EditorView.theme({
    '.cm-content': {
      fontFamily: '"JetBrains Mono", monospace',
      fontVariantLigatures: 'none',
      fontFeatureSettings: 'normal',
      letterSpacing: 'normal',
    },
    '.cm-line': { lineHeight: '1.55' },
  });
}

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({
  paneId,
  isFocused,
  files,
  openTabIds,
  activeTabId,
  settings,
  evalResults,
  diagnostics = [],
  scope = {},
  variableNames,
  variables = [],
  onCommitContent,
  jumpTarget,
  insertRequest,
  onFocusPane,
  onSelectTab,
  onCloseTab,
  onChangeContent,
  onSaveFile,
  onCursorChange,
  onRunFile,
  onStopFile,
  runningFileId,
  onInlineResultClick,
  onOpenSymbolsWindow,
  onOpenDerivation,
  onOpenDebug,
  onEditShapeInDrawer,
  errorCount = 0,
  onSplitEditor,
  onOpenNewFile,
  onOpenQuickOpen,
  onOpenTerminal,
}) => {
  const { t, lang, fd } = useI18n();
  const [wordView, setWordView] = useState(true);
  const [boxEditor, setBoxEditor] = useState<ActiveTreeEditor | null>(null);
  const [pendingTreeInsert, setPendingTreeInsert] = useState<PendingTreeInsert | null>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const evalResultsRef = useRef<EvalLineResult[]>(evalResults);
  evalResultsRef.current = evalResults;
  const viewRef = useRef<EditorView | null>(null);
  const loadedFileIdRef = useRef<string | null>(null);
  // Remember exact Word-style recursive math tree per file+line so revisiting always reopens identical nested boxes
  const savedTreeRef = useRef<Record<string, { expr: string; nodes: MathSlot }>>({});
  const boxEditorRef = useRef<ActiveTreeEditor | null>(null);
  boxEditorRef.current = boxEditor;
  const openTreeEditorForLineRef = useRef<(line: number) => void>(() => {});
  const varNamesRef = useRef<string[]>(variableNames);
  const variableSuggestionsRef = useRef(variables.map((v) => ({ name: v.name, valueText: v.valueText, kind: v.kind })));
  const importFilesRef = useRef<string[]>([]);
  const javaScriptImportFilesRef = useRef<string[]>([]);
  const activeLanguageRef = useRef<LanguageId>('plaintext');
  const dirtySinceCommitRef = useRef(false);
  const onChangeRef = useRef(onChangeContent);
  const onCommitRef = useRef(onCommitContent);
  const onSaveRef = useRef(onSaveFile);
  const onCursorRef = useRef(onCursorChange);
  const onFocusRef = useRef(onFocusPane);
  const onInlineClickRef = useRef(onInlineResultClick);
  const onDerivationRef = useRef(onOpenDerivation);
  const onDebugRef = useRef(onOpenDebug);
  const fdRef = useRef(fd);

  varNamesRef.current = variableNames;
  variableSuggestionsRef.current = variables.map((v) => ({ name: v.name, valueText: v.valueText, kind: v.kind }));
  // Use activeTabId here: activeFile is declared by useMemo below, so referencing it
  // during this render would hit the temporal dead zone before initialization.
  importFilesRef.current = files
    .filter((file) => file.type === 'file' && (file.language === 'mathstudio' || /\.(ms|math)$/i.test(file.name)) && file.id !== activeTabId)
    .map((file) => getNodePath(file.id, files));
  javaScriptImportFilesRef.current = files
    .filter((file) => file.type === 'file' && (file.language === 'javascript' || /\.(js|mjs)$/i.test(file.name)) && file.id !== activeTabId)
    .map((file) => getNodePath(file.id, files));
  onChangeRef.current = onChangeContent;
  onCommitRef.current = onCommitContent;
  onSaveRef.current = onSaveFile;
  onCursorRef.current = onCursorChange;
  onFocusRef.current = onFocusPane;
  onInlineClickRef.current = onInlineResultClick;
  onDerivationRef.current = onOpenDerivation;
  onDebugRef.current = onOpenDebug;
  fdRef.current = fd;

  const themeCompRef = useRef(new Compartment());
  const langCompRef = useRef(new Compartment());
  const wrapCompRef = useRef(new Compartment());
  const lineNumCompRef = useRef(new Compartment());
  const tabSizeCompRef = useRef(new Compartment());
  const bracketCompRef = useRef(new Compartment());
  const fontSizeCompRef = useRef(new Compartment());
  const textStyleCompRef = useRef(new Compartment());

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeTabId && f.type === 'file'),
    [files, activeTabId]
  );
  activeLanguageRef.current = activeFile ? activeFile.language ?? detectLanguage(activeFile.name) : 'plaintext';

  const openFiles = useMemo(
    () =>
      openTabIds
        .map((id) => files.find((f) => f.id === id && f.type === 'file'))
        .filter((f): f is FileNode => Boolean(f)),
    [files, openTabIds]
  );

  const breadcrumbParts = useMemo(
    () => (activeFile ? getNodePathParts(activeFile.id, files) : []),
    [activeFile, files]
  );
  const activeLanguage = activeFile ? activeFile.language ?? detectLanguage(activeFile.name) : 'plaintext';
  const isMathActive = activeLanguage === 'mathstudio';
  const isJavaScriptActive = activeLanguage === 'javascript';
  const isActiveJavaScriptRunning = (isJavaScriptActive || isMathActive) && runningFileId === activeFile?.id;

  // Mount CodeMirror once
  useEffect(() => {
    if (!editorContainerRef.current || viewRef.current) return;

    const initialDoc = activeFile?.content ?? '';
    const initialLang = activeFile ? activeFile.language ?? detectLanguage(activeFile.name) : 'plaintext';

    const state = EditorState.create({
      doc: initialDoc,
      extensions: [
        EditorView.perLineTextDirection.of(true),
        highlightSpecialChars(),
        history(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        closeBrackets(),
        autocompletion({
          // Keep suggestions visible while typing, but do not preselect one.
          // Enter accepts only after an explicit ArrowUp/ArrowDown selection.
          selectOnOpen: false,
          override: [(context) => activeLanguageRef.current === 'javascript'
            ? createJavaScriptAutocomplete(() => javaScriptImportFilesRef.current)(context)
            : createMathAutocomplete(
              () => variableSuggestionsRef.current,
              () => importFilesRef.current,
            )(context)],
        }),
        mathSignatureHelp(() => activeLanguageRef.current !== 'javascript' && activeLanguageRef.current !== 'json' && activeLanguageRef.current !== 'markdown'),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        foldGutter(),
        inlineResultsField,
        wordEquationExtension,
        styleLayerField,
        themeCompRef.current.of(getCodeMirrorTheme(settings.theme)),
        langCompRef.current.of(getLanguageExtension(initialLang)),
        wrapCompRef.current.of(settings.wordWrap ? EditorView.lineWrapping : []),
        lineNumCompRef.current.of(settings.lineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []),
        tabSizeCompRef.current.of([
          EditorState.tabSize.of(settings.tabSize),
          indentUnit.of(' '.repeat(settings.tabSize)),
        ]),
        bracketCompRef.current.of(settings.bracketMatching ? bracketMatching() : []),
        fontSizeCompRef.current.of(
          EditorView.theme({
            '.cm-scroller': { fontSize: `${settings.fontSize}px` },
          })
        ),
        textStyleCompRef.current.of(getEditorTextStyle(settings.editorTextStyle)),
        // Enter always creates a new worksheet line. Completion acceptance is
        // deliberately explicit (Tab or mouse click), so a highlighted
        // suggestion can never append itself when the user simply moves down.
        Prec.highest(keymap.of([{
          key: 'Enter',
          run: (view) => {
            if (selectedCompletion(view.state)) return acceptCompletion(view);
            closeCompletion(view);
            return insertNewlineAndIndent(view);
          },
        }])),
        keymap.of([
          {
            key: 'Mod-s',
            run: () => {
              if (loadedFileIdRef.current) onSaveRef.current(loadedFileIdRef.current);
              return true;
            },
          },
          {
            key: 'Mod-Enter',
            run: (view) => {
              if (activeLanguageRef.current !== 'mathstudio' || boxEditorRef.current) return false;
              const lineNum = view.state.doc.lineAt(view.state.selection.main.head).number;
              const savedKey = loadedFileIdRef.current ? `${loadedFileIdRef.current}:${lineNum}` : '';
              const hasSavedTree = Boolean(savedKey && savedTreeRef.current[savedKey]);
              const res = evalResultsRef.current.find((r) => r.line === lineNum);
              const hasMathResult = Boolean(
                res?.inputLatex &&
                res.kind !== 'empty' &&
                res.kind !== 'comment' &&
                res.kind !== 'heading' &&
                res.kind !== 'chemistry'
              );
              if (hasSavedTree || hasMathResult) {
                openTreeEditorForLineRef.current(lineNum);
                return true;
              }
              return false;
            },
          },
          { key: 'Mod-/', run: (view) => toggleMathLineComment(view) },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && loadedFileIdRef.current) {
            const fileId = loadedFileIdRef.current;
            const content = update.state.doc.toString();
            onChangeRef.current(fileId, content);
            dirtySinceCommitRef.current = true;

            // A newline insertion/deletion is a committed structural edit.
            // Also commit when the cursor leaves the edited line.
            const lineStructureChanged = update.startState.doc.lines !== update.state.doc.lines;
            const oldCursorLine = update.startState.doc.lineAt(update.startState.selection.main.head).number;
            const newCursorLine = update.state.doc.lineAt(update.state.selection.main.head).number;
            const oldAssignments = worksheetAssignmentCounts(update.startState.doc.toString());
            const newAssignments = worksheetAssignmentCounts(content);
            const assignmentRemoved = [...oldAssignments].some(([name, count]) => (newAssignments.get(name) ?? 0) < count);
            const historyAction = update.transactions.some((transaction) =>
              transaction.isUserEvent('undo') || transaction.isUserEvent('redo')
            );

            // A removed variable/function declaration must invalidate the previous
            // evaluation immediately; otherwise its old value remains in completion
            // suggestions and can be mistaken for a live variable. Ordinary typing
            // still does not evaluate until the user commits the line.
            if (lineStructureChanged || oldCursorLine !== newCursorLine || assignmentRemoved || historyAction) {
              onCommitRef.current?.(fileId, content);
              dirtySinceCommitRef.current = false;
            }

            // Keep remembered math tree line numbers in sync when lines shift above them
            const filePrefix = `${fileId}:`;
            const entries = Object.entries(savedTreeRef.current).filter(([k]) => k.startsWith(filePrefix));
            if (entries.length > 0 && lineStructureChanged) {
              const oldDoc = update.startState.doc;
              const newDoc = update.state.doc;
              const nextMap = { ...savedTreeRef.current };
              for (const [key] of entries) delete nextMap[key];
              for (const [key, val] of entries) {
                const oldLine = Number(key.slice(filePrefix.length));
                if (oldLine < 1 || oldLine > oldDoc.lines) continue;
                const mappedFrom = Math.min(update.changes.mapPos(oldDoc.line(oldLine).from, 1), newDoc.length);
                const newLine = newDoc.lineAt(mappedFrom).number;
                nextMap[`${filePrefix}${newLine}`] = val;
              }
              savedTreeRef.current = nextMap;
            }
          } else if (update.selectionSet && dirtySinceCommitRef.current && loadedFileIdRef.current) {
            const oldCursorLine = update.startState.doc.lineAt(update.startState.selection.main.head).number;
            const newCursorLine = update.state.doc.lineAt(update.state.selection.main.head).number;
            if (oldCursorLine !== newCursorLine) {
              onCommitRef.current?.(loadedFileIdRef.current, update.state.doc.toString());
              dirtySinceCommitRef.current = false;
            }
          }
          if (update.focusChanged && !update.view.hasFocus && dirtySinceCommitRef.current && loadedFileIdRef.current) {
            onCommitRef.current?.(loadedFileIdRef.current, update.state.doc.toString());
            dirtySinceCommitRef.current = false;
          }
          if (update.selectionSet || update.docChanged || update.focusChanged) {
            const main = update.state.selection.main;
            const line = update.state.doc.lineAt(main.head);
            onCursorRef.current({
              line: line.number,
              col: main.head - line.from + 1,
              selectionLength: Math.abs(main.to - main.from),
              selectionFrom: main.from,
              selectionTo: main.to,
            });
          }
          if (update.focusChanged && update.view.hasFocus) {
            onFocusRef.current();
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: editorContainerRef.current });
    viewRef.current = view;
    loadedFileIdRef.current = activeFile?.id ?? null;

    return () => {
      view.destroy();
      viewRef.current = null;
      loadedFileIdRef.current = null;
    };
  }, [Boolean(activeFile)]);

  // Sync active file switch or external edits
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !activeFile) return;

    const targetLang = activeFile.language ?? detectLanguage(activeFile.name);
    const nextDoc = activeFile.content ?? '';

    if (loadedFileIdRef.current !== activeFile.id) {
      loadedFileIdRef.current = activeFile.id;
      dirtySinceCommitRef.current = false;
      setBoxEditor(null);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: nextDoc },
        effects: langCompRef.current.reconfigure(getLanguageExtension(targetLang)),
        selection: { anchor: 0 },
        scrollIntoView: true,
      });
    } else if (view.state.doc.toString() !== nextDoc) {
      const cursor = Math.min(view.state.selection.main.head, nextDoc.length);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: nextDoc },
        selection: { anchor: cursor },
      });
    } else {
      view.dispatch({
        effects: langCompRef.current.reconfigure(getLanguageExtension(targetLang)),
      });
    }
  }, [activeFile?.id, activeFile?.content, activeFile?.language, activeFile?.name]);

  // Apply inline results & Word Equation View decorations
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !activeFile) return;
    const isMath = (activeFile.language ?? detectLanguage(activeFile.name)) === 'mathstudio';
    view.dispatch({
      effects: [
        setInlineResultsEffect.of({
          results: evalResults,
          enabled: isMath && settings.showInlineResults && !wordView,
          onClick: (line) => onInlineClickRef.current(line),
          formatDigits: (s) => fdRef.current(s),
        }),
        setWordEquationEffect.of({
          results: evalResults,
          enabled: isMath,
          showEquations: isMath && wordView,
          diagnostics: diagnostics.filter((item) => item.fileId === activeFile.id),
          onResultClick: (line) => {
            if (onDerivationRef.current) onDerivationRef.current(line);
            else onInlineClickRef.current(line);
          },
          onDebugClick: (line) => {
            if (onDebugRef.current) onDebugRef.current(line);
            else onInlineClickRef.current(line);
          },
          onEditClick: (line) => {
            openTreeEditorForLineRef.current(line);
          },
          formatDigits: (s) => fdRef.current(s),
        }),
      ],
    });
  }, [evalResults, diagnostics, settings.showInlineResults, settings.digitStyle, wordView, activeFile?.id, activeFile?.language]);

  openTreeEditorForLineRef.current = (line: number) => {
    const v = viewRef.current;
    const s = surfaceRef.current;
    if (!v || !s || line < 1 || line > v.state.doc.lines) return;
    const info = v.state.doc.line(line);
    const block = v.lineBlockAt(info.from);
    const sRect = s.getBoundingClientRect();
    const cRect = v.contentDOM.getBoundingClientRect();
    const topPx = block.top - v.scrollDOM.scrollTop;
    const leftPx = Math.max(44, Math.round(cRect.left - sRect.left));
    const rawText = info.text.trim();
    const savedKey = loadedFileIdRef.current ? `${loadedFileIdRef.current}:${line}` : '';
    const saved = savedKey ? savedTreeRef.current[savedKey] : undefined;
    const initialNodes =
      saved && saved.expr === rawText
        ? cloneMathTree(saved.nodes)
        : exprToMathTree(rawText);
    setPendingTreeInsert(null);
    setBoxEditor({
      line,
      topPx,
      leftPx,
      initialNodes,
      nonce: Date.now(),
    });
  };

  // Apply Word-like style layer decorations
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !activeFile) return;
    view.dispatch({
      effects: setStyleLayerEffect.of({
        styles: activeFile.styles ?? [],
        lineStyles: activeFile.lineStyles ?? {},
      }),
    });
  }, [activeFile?.id, activeFile?.styles, activeFile?.lineStyles]);

  // Dynamic settings compartments
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        themeCompRef.current.reconfigure(getCodeMirrorTheme(settings.theme)),
        wrapCompRef.current.reconfigure(settings.wordWrap ? EditorView.lineWrapping : []),
        lineNumCompRef.current.reconfigure(
          settings.lineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []
        ),
        tabSizeCompRef.current.reconfigure([
          EditorState.tabSize.of(settings.tabSize),
          indentUnit.of(' '.repeat(settings.tabSize)),
        ]),
        bracketCompRef.current.reconfigure(settings.bracketMatching ? bracketMatching() : []),
        fontSizeCompRef.current.reconfigure(
          EditorView.theme({
            '.cm-scroller': { fontSize: `${settings.fontSize}px` },
          })
        ),
        textStyleCompRef.current.reconfigure(getEditorTextStyle(settings.editorTextStyle)),
      ],
    });
  }, [
    settings.theme,
    settings.wordWrap,
    settings.lineNumbers,
    settings.tabSize,
    settings.bracketMatching,
    settings.fontSize,
    settings.editorTextStyle,
  ]);

  // Jump to line
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpTarget || !activeFile || jumpTarget.fileId !== activeFile.id) return;
    const clampedLine = Math.max(1, Math.min(jumpTarget.line, view.state.doc.lines));
    const lineInfo = view.state.doc.line(clampedLine);
    view.dispatch({
      selection: { anchor: lineInfo.from, head: lineInfo.to },
      effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }),
    });
    view.focus();
  }, [jumpTarget, activeFile?.id]);

  // Insert symbol: if MathTreeEditor is ALREADY open, NEST inside its active slot; otherwise open a fresh MathTreeEditor
  useEffect(() => {
    const view = viewRef.current;
    const surface = surfaceRef.current;
    if (!view || !insertRequest || !activeFile || !isFocused) return;
    const isMath = (activeFile.language ?? detectLanguage(activeFile.name)) === 'mathstudio';
    const treeNodes = isMath ? createNodeFromSymbol(insertRequest.text, insertRequest.latexTemplate) : null;

    // 1. Active visual equation editor is open → NEST right inside the focused box!
    if (boxEditorRef.current && treeNodes && treeNodes.length > 0) {
      setPendingTreeInsert({ nodes: treeNodes, nonce: insertRequest.nonce });
      return;
    }

    // 2. Otherwise open a brand-new Word-style visual equation editor on the active line (or a new blank line)
    if (treeNodes && treeNodes.length > 0 && surface) {
      const mainPos = view.state.selection.main.head;
      let targetLine = view.state.doc.lineAt(mainPos).number;
      let lineInfo = view.state.doc.line(targetLine);
      const trimmed = lineInfo.text.trim();
      if (trimmed.length > 0) {
        view.dispatch({
          changes: { from: lineInfo.to, insert: '\n' },
          selection: { anchor: lineInfo.to + 1 },
          scrollIntoView: true,
        });
        targetLine += 1;
        lineInfo = view.state.doc.line(targetLine);
      }
      const block = view.lineBlockAt(lineInfo.from);
      const sRect = surface.getBoundingClientRect();
      const cRect = view.contentDOM.getBoundingClientRect();
      const topPx = block.top - view.scrollDOM.scrollTop;
      const leftPx = Math.max(44, Math.round(cRect.left - sRect.left));
      setPendingTreeInsert(null);
      setBoxEditor({
        line: targetLine,
        topPx,
        leftPx,
        initialNodes: treeNodes,
        nonce: insertRequest.nonce,
      });
      return;
    }

    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: insertRequest.text },
      selection: { anchor: from + insertRequest.text.length },
      scrollIntoView: true,
    });
    view.focus();
  }, [insertRequest]);


  // Minimap
  const inlineGraphResults = useMemo(
    () => evalResults.filter((result) => result.kind === 'plot' || Boolean(result.geometry2d?.length || result.geometry3d?.length)),
    [evalResults]
  );

  const minimapLines = useMemo(() => {
    if (!settings.minimap || !activeFile) return [];
    return (activeFile.content ?? '').split('\n').slice(0, 120);
  }, [settings.minimap, activeFile?.content]);

  const runUndo = () => { const view = viewRef.current; if (view) { undo(view); view.focus(); } };
  const runRedo = () => { const view = viewRef.current; if (view) { redo(view); view.focus(); } };
  const runComment = () => { const view = viewRef.current; if (view) toggleMathLineComment(view); };
  const editCurrentEquation = () => {
    const view = viewRef.current;
    if (!view || !activeFile) return;
    const isMath = (activeFile.language ?? detectLanguage(activeFile.name)) === 'mathstudio';
    if (!isMath) return;
    const line = view.state.doc.lineAt(view.state.selection.main.head).number;
    if (!view.state.doc.line(line).text.trim()) return;
    openTreeEditorForLineRef.current(line);
  };

  const getClipboardRange = () => {
    const view = viewRef.current;
    if (!view) return null;
    const selection = view.state.selection.main;
    if (!selection.empty) return { from: selection.from, to: selection.to, text: view.state.sliceDoc(selection.from, selection.to) };
    const line = view.state.doc.lineAt(selection.head);
    return { from: line.from, to: line.to, text: line.text };
  };

  const writeClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* Continue with the compatibility fallback below. */ }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { copied = false; }
    textarea.remove();
    return copied;
  };

  const runCopy = async (cut = false) => {
    const view = viewRef.current;
    const range = getClipboardRange();
    if (!view || !range) return;
    const copied = await writeClipboard(range.text);
    if (copied && cut) {
      view.dispatch({ changes: { from: range.from, to: range.to, insert: '' }, selection: { anchor: range.from } });
    }
    if (copied) view.focus();
  };

  const runPaste = async () => {
    const view = viewRef.current;
    if (!view || !navigator.clipboard?.readText) return;
    try {
      const text = await navigator.clipboard.readText();
      const selection = view.state.selection.main;
      view.dispatch({ changes: { from: selection.from, to: selection.to, insert: text }, selection: { anchor: selection.from + text.length } });
      view.focus();
    } catch { /* Clipboard permissions are controlled by the browser/device. */ }
  };

  const insertOperator = (operator: string) => {
    const view = viewRef.current;
    if (!view) return;
    const selection = view.state.selection.main;
    view.dispatch({
      changes: { from: selection.from, to: selection.to, insert: operator },
      selection: { anchor: selection.from + operator.length },
      scrollIntoView: true,
    });
    view.focus();
  };

  const handleMinimapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const view = viewRef.current;
    if (!view || !activeFile) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const targetLine = Math.max(1, Math.min(view.state.doc.lines, Math.round(ratio * view.state.doc.lines)));
    const lineInfo = view.state.doc.line(targetLine);
    view.dispatch({ effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }) });
  };

  return (
    <div
      className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-editor)' }}
      onMouseDown={onFocusPane}
      data-pane-id={paneId}
    >
      {/* Tab bar */}
      <div
        className="h-[35px] shrink-0 flex items-center justify-between border-b select-none"
        style={{
          backgroundColor: 'var(--ide-bg-tab-bar)',
          borderColor: 'var(--ide-border-subtle)',
        }}
      >
        <div className="flex-1 flex items-center overflow-x-auto thin-scroll min-w-0 h-full">
          {openFiles.map((file) => {
            const isActive = file.id === activeTabId;
            const isDirty = file.content !== file.savedContent;
            return (
              <div
                key={file.id}
                onClick={() => onSelectTab(file.id)}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onCloseTab(file.id);
                  }
                }}
                className="group relative flex items-center gap-2 h-full px-3 min-w-[105px] max-w-[200px] border-e text-[12.5px] cursor-pointer shrink-0 transition-colors"
                style={{
                  backgroundColor: isActive ? 'var(--ide-bg-tab-active)' : 'var(--ide-bg-tab-inactive)',
                  borderColor: 'var(--ide-border-subtle)',
                  color: isActive ? 'var(--ide-text-bright)' : 'var(--ide-text-muted)',
                }}
                title={file.name}
              >
                {isActive && (
                  <span
                    className="absolute top-0 start-0 end-0 h-[1.5px]"
                    style={{ backgroundColor: isFocused ? 'var(--ide-accent)' : 'var(--ide-border)' }}
                  />
                )}
                <FileIcon name={file.name} size={14} />
                <span className="truncate flex-1">{file.name}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(file.id);
                  }}
                  className={`w-5 h-5 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer shrink-0 ${
                    isDirty ? '' : isActive ? 'opacity-80 hover:opacity-100' : 'opacity-0 group-hover:opacity-80 hover:opacity-100'
                  }`}
                  aria-label={`Close ${file.name}`}
                >
                  {isDirty ? (
                    <>
                      <span className="w-2 h-2 rounded-full group-hover:hidden" style={{ backgroundColor: 'var(--ide-text-bright)' }} />
                      <X size={13} className="hidden group-hover:block" />
                    </>
                  ) : (
                    <X size={13} />
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="code-editor-top-actions flex items-center gap-0.5 px-2 shrink-0 h-full overflow-x-auto max-w-[65vw] sm:max-w-none">
          {activeFile && (
            <>
              <div className="flex items-center gap-0.5 border-e pe-1 me-1" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                <button type="button" onClick={runUndo} className="p-1.5 rounded-[3px] cursor-pointer hover:bg-white/10" title={lang === 'ar' ? 'تراجع (Ctrl+Z)' : 'Undo (Ctrl+Z)'} aria-label="Undo"><Undo2 size={14} /></button>
                <button type="button" onClick={runRedo} className="p-1.5 rounded-[3px] cursor-pointer hover:bg-white/10" title={lang === 'ar' ? 'إعادة (Ctrl+Shift+Z)' : 'Redo (Ctrl+Shift+Z)'} aria-label="Redo"><Redo2 size={14} /></button>
                <button type="button" onClick={() => void runCopy()} className="p-1.5 rounded-[3px] cursor-pointer hover:bg-white/10" title={lang === 'ar' ? 'نسخ' : 'Copy'} aria-label="Copy"><Copy size={14} /></button>
                <button type="button" onClick={() => void runCopy(true)} className="p-1.5 rounded-[3px] cursor-pointer hover:bg-white/10" title={lang === 'ar' ? 'قص' : 'Cut'} aria-label="Cut"><Scissors size={14} /></button>
                <button type="button" onClick={() => void runPaste()} className="p-1.5 rounded-[3px] cursor-pointer hover:bg-white/10" title={lang === 'ar' ? 'لصق' : 'Paste'} aria-label="Paste"><ClipboardPaste size={14} /></button>
                <button type="button" onClick={runComment} className="p-1.5 rounded-[3px] cursor-pointer hover:bg-white/10" title={lang === 'ar' ? 'تعليق / إلغاء التعليق (Ctrl+/)' : 'Toggle line comment (Ctrl+/)'} aria-label="Toggle comment"><MessageSquare size={14} /></button>
              </div>
              {(activeFile.language ?? detectLanguage(activeFile.name)) === 'mathstudio' && (
                <button
                  type="button"
                  onClick={editCurrentEquation}
                  className="flex items-center gap-1 px-2 py-1 rounded-[3px] cursor-pointer hover:bg-white/10 text-[11px] font-medium"
                  title={lang === 'ar' ? 'تعديل المعادلة في حقول قابلة للتحرير (Ctrl+Enter)' : 'Edit current equation in fillable fields (Ctrl+Enter)'}
                  aria-label={lang === 'ar' ? 'تعديل المعادلة' : 'Edit equation'}
                  style={{ color: 'var(--ide-accent)' }}
                >
                  <Sigma size={14} />
                  <span className="hidden lg:inline">{lang === 'ar' ? 'تعديل المعادلة' : 'Edit Math'}</span>
                </button>
              )}
              {isMathActive && <button
                type="button"
                onClick={() => setWordView((v) => !v)}
                className="flex items-center gap-1 px-2 py-1 rounded-[3px] cursor-pointer hover:bg-white/10 text-[11px] font-medium"
                title={
                  wordView
                    ? lang === 'ar' ? 'عرض النص المصدري' : 'Show Source Code'
                    : lang === 'ar' ? 'عرض المعادلات (أسلوب Word)' : 'Show Word Equation View'
                }
                style={{
                  backgroundColor: wordView ? 'var(--ide-accent-soft)' : 'transparent',
                  color: wordView ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                }}
              >
                <Code2 size={13} />
                <span className="hidden md:inline">
                  {wordView ? (lang === 'ar' ? 'معادلات' : 'Word View') : (lang === 'ar' ? 'مصدر' : 'Source')}
                </span>
              </button>}
              {isMathActive && onOpenSymbolsWindow && (
                <button
                  type="button"
                  onClick={onOpenSymbolsWindow}
                  className="flex items-center gap-1 px-2 py-1 rounded-[3px] cursor-pointer hover:bg-white/10 text-[12px] font-serif italic font-semibold border"
                  title={lang === 'ar' ? 'فتح نافذة الرموز والمعادلات (x)' : 'Open Symbols & Equations Window (x)'}
                  style={{
                    backgroundColor: 'var(--ide-accent-soft)',
                    borderColor: 'var(--ide-border-focus)',
                    color: 'var(--ide-accent)',
                  }}
                >
                  <span>(x)</span>
                </button>
              )}
              {isMathActive && onOpenDebug && (
                <button
                  type="button"
                  onClick={() => onOpenDebug()}
                  className="flex items-center gap-1 px-2 py-1 rounded-[3px] cursor-pointer hover:bg-white/10 text-[11px] font-medium"
                  title={lang === 'ar' ? 'تصحيح الأخطاء وشرحها' : 'Debug / Explain Errors'}
                  style={{
                    color: errorCount > 0 ? 'var(--ide-danger)' : 'var(--ide-text-muted)',
                    backgroundColor: errorCount > 0 ? 'rgba(241, 76, 76, 0.12)' : 'transparent',
                  }}
                >
                  <Bug size={13} />
                  {errorCount > 0 && <span className="tabular-nums font-semibold">{errorCount}</span>}
                </button>
              )}
              <button
                type="button"
                onClick={() => isActiveJavaScriptRunning ? onStopFile?.() : onRunFile(activeFile.id)}
                className="p-1.5 rounded-[3px] cursor-pointer hover:bg-white/10"
                title={isActiveJavaScriptRunning ? (lang === 'ar' ? 'إيقاف التنفيذ' : 'Stop') : isJavaScriptActive ? (lang === 'ar' ? 'تشغيل JavaScript' : 'Run JavaScript') : t('run_evalAll')}
                aria-label={isActiveJavaScriptRunning ? (lang === 'ar' ? 'إيقاف التنفيذ' : 'Stop') : isJavaScriptActive ? (lang === 'ar' ? 'تشغيل JavaScript' : 'Run JavaScript') : t('run_evalAll')}
                style={{ color: isActiveJavaScriptRunning ? 'var(--ide-danger)' : 'var(--ide-inline-result)' }}
              >
                {isActiveJavaScriptRunning ? <Square size={13} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              </button>
            </>
          )}
          {onSplitEditor && (
            <button
              type="button"
              onClick={onSplitEditor}
              className="hidden sm:flex p-1.5 rounded-[3px] cursor-pointer hover:bg-white/10"
              title={t('view_splitEditor')}
              aria-label={t('view_splitEditor')}
              style={{ color: 'var(--ide-text-primary)' }}
            >
              <Columns2 size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Breadcrumbs */}
      {activeFile && (
        <div
          className="h-[22px] shrink-0 flex items-center gap-1 px-4 text-[11.5px] select-none border-b overflow-hidden"
          style={{
            backgroundColor: 'var(--ide-bg-editor)',
            borderColor: 'var(--ide-border-subtle)',
            color: 'var(--ide-text-muted)',
          }}
        >
          {breadcrumbParts.map((part, idx) => (
            <React.Fragment key={`${part}-${idx}`}>
              {idx > 0 && <ChevronRight size={12} className="opacity-60 shrink-0 rtl:rotate-180" />}
              <span
                className="truncate flex items-center gap-1.5"
                style={{ color: idx === breadcrumbParts.length - 1 ? 'var(--ide-text-primary)' : 'var(--ide-text-muted)' }}
              >
                {idx === breadcrumbParts.length - 1 && <FileIcon name={part} size={13} />}
                {part}
              </span>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Editor Surface */}
      {activeFile ? (
        <div ref={surfaceRef} className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
          <div className="flex-1 flex min-h-0 overflow-hidden relative">
          <div
            ref={editorContainerRef}
            className={`flex-1 min-w-0 h-full overflow-hidden ${settings.fontLigatures ? 'cm-ligatures' : ''}`}
          />
          {boxEditor && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden z-20" style={{ right: settings.minimap ? '76px' : '0px' }}>
              {boxEditor && (
                <MathTreeEditor
                  key={`${activeFile.id}-${boxEditor.nonce}`}
                  topPx={boxEditor.topPx}
                  leftPx={boxEditor.leftPx}
                  initialNodes={boxEditor.initialNodes}
                  pendingInsert={pendingTreeInsert}
                  angleMode={settings.angleMode}
                  precision={settings.precision}
                  numberFormat={settings.numberFormat}
                  unitSystem={settings.unitSystem}
                  onCommit={(expr, treeNodes) => {
                    const v = viewRef.current;
                    if (v && boxEditor.line >= 1 && boxEditor.line <= v.state.doc.lines) {
                      const info = v.state.doc.line(boxEditor.line);
                      const isLastLine = boxEditor.line === v.state.doc.lines;
                      const insertText = isLastLine ? `${expr}\n` : expr;
                      const newDocLen = v.state.doc.length - (info.to - info.from) + insertText.length;
                      const nextAnchor = Math.min(info.from + expr.length, newDocLen);
                      v.dispatch({
                        changes: { from: info.from, to: info.to, insert: insertText },
                        selection: { anchor: nextAnchor },
                        scrollIntoView: true,
                      });
                      // A structured equation can be committed into an existing blank line,
                      // where no newline event occurs. Ensure the evaluator still refreshes.
                      if (dirtySinceCommitRef.current && loadedFileIdRef.current) {
                        onCommitRef.current?.(loadedFileIdRef.current, v.state.doc.toString());
                        dirtySinceCommitRef.current = false;
                      }
                      v.focus();
                    }
                    if (loadedFileIdRef.current) {
                      savedTreeRef.current[`${loadedFileIdRef.current}:${boxEditor.line}`] = {
                        expr: expr.trim(),
                        nodes: cloneMathTree(treeNodes),
                      };
                    }
                    // Structured symbol entry should commit in textbook notation by default.
                    // The Source toggle remains available to inspect/edit literal JetBrains Mono syntax.
                    setWordView(true);
                    setPendingTreeInsert(null);
                    setBoxEditor(null);
                  }}
                  onCancel={() => {
                    setPendingTreeInsert(null);
                    setBoxEditor(null);
                    viewRef.current?.focus();
                  }}
                />
              )}

            </div>
          )}
          {settings.minimap && (
            <div
              onClick={handleMinimapClick}
              className="hidden lg:flex flex-col w-[72px] shrink-0 py-2 px-2 overflow-hidden cursor-pointer select-none border-s"
              style={{
                backgroundColor: 'var(--ide-bg-editor)',
                borderColor: 'var(--ide-border-subtle)',
              }}
              aria-hidden="true"
            >
              {minimapLines.map((line, i) => {
                const trimmed = line.trim();
                const width = Math.min(52, Math.max(0, trimmed.length * 0.85));
                const isHeading = trimmed.startsWith('#');
                const isComment = trimmed.startsWith('//') || trimmed.startsWith('"');
                const color = isHeading ? '#569cd6' : isComment ? '#6a9955' : 'var(--ide-text-muted)';
                return (
                  <div key={i} className="h-[3px] flex items-center shrink-0">
                    {width > 0 && (
                      <div
                        className="h-[1.8px] rounded-[0.5px] opacity-45"
                        style={{ width: `${width}px`, backgroundColor: color }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
          {inlineGraphResults.length > 0 && (activeFile.language ?? detectLanguage(activeFile.name)) === 'mathstudio' && (
            <section className="inline-editor-visual-results shrink-0 max-h-[42%] overflow-y-auto border-t" style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-editor)' }} aria-label={lang === 'ar' ? 'الرسوم داخل ورقة العمل' : 'Worksheet graphs and geometry'}>
              {inlineGraphResults.map((result) => (
                <div key={`inline-graph-${activeFile.id}-${result.line}`} className="inline-editor-graph-frame relative w-full h-[220px] sm:h-[270px] border-b" style={{ borderColor: 'var(--ide-border-subtle)' }} data-source-line={result.line}>
                  <InlineEditorGraphCard result={result} topPx={0} heightPx={220} scope={scope ?? {}} allowLive3D />
                </div>
              ))}
            </section>
          )}
        </div>
      ) : (
        <div
          className="flex-1 flex flex-col items-center justify-center p-8 select-none"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          <Sigma size={52} strokeWidth={1.1} className="opacity-20 mb-5" />
          <div className="text-[14px] font-medium mb-5" style={{ color: 'var(--ide-text-primary)' }}>
            {t('empty_noFile')}
          </div>
          <div className="flex flex-col gap-2 text-[12.5px] w-full max-w-[260px]">
            {onOpenNewFile && (
              <button
                type="button"
                onClick={onOpenNewFile}
                className="flex items-center justify-between px-3 py-1.5 rounded-[3px] cursor-pointer hover:bg-white/5"
              >
                <span className="flex items-center gap-2" style={{ color: 'var(--ide-accent)' }}>
                  <FilePlus size={14} /> {t('file_newWorksheet')}
                </span>
                <kbd className="font-mono-code text-[11px] opacity-70 math-ltr">Ctrl+N</kbd>
              </button>
            )}
            {onOpenQuickOpen && (
              <button
                type="button"
                onClick={onOpenQuickOpen}
                className="flex items-center justify-between px-3 py-1.5 rounded-[3px] cursor-pointer hover:bg-white/5"
              >
                <span className="flex items-center gap-2" style={{ color: 'var(--ide-accent)' }}>
                  <Search size={14} /> {t('go_worksheet')}
                </span>
                <kbd className="font-mono-code text-[11px] opacity-70 math-ltr">Ctrl+P</kbd>
              </button>
            )}
            {onOpenTerminal && (
              <button
                type="button"
                onClick={onOpenTerminal}
                className="flex items-center justify-between px-3 py-1.5 rounded-[3px] cursor-pointer hover:bg-white/5"
              >
                <span className="flex items-center gap-2" style={{ color: 'var(--ide-accent)' }}>
                  <Terminal size={14} /> {t('console_toggle')}
                </span>
                <kbd className="font-mono-code text-[11px] opacity-70 math-ltr">Ctrl+`</kbd>
              </button>
            )}
          </div>
        </div>
      )}
      {activeFile && (
        <div className="code-editor-mobile-toolbar" role="toolbar" aria-label={lang === 'ar' ? 'أدوات التحرير' : 'Editor tools'}>
          <button type="button" onClick={runUndo} title="Undo" aria-label="Undo"><Undo2 size={17} /></button>
          <button type="button" onClick={runRedo} title="Redo" aria-label="Redo"><Redo2 size={17} /></button>
          <span className="mobile-toolbar-divider" />
          <button type="button" onClick={() => void runCopy()} title="Copy" aria-label="Copy"><Copy size={17} /></button>
          <button type="button" onClick={() => void runCopy(true)} title="Cut" aria-label="Cut"><Scissors size={17} /></button>
          <button type="button" onClick={() => void runPaste()} title="Paste" aria-label="Paste"><ClipboardPaste size={17} /></button>
          <button type="button" onClick={runComment} title="Comment" aria-label="Toggle comment"><MessageSquare size={17} /></button>
          <span className="mobile-toolbar-divider" />
          <button type="button" className="mobile-operator" onClick={() => insertOperator(' + ')} aria-label="Insert plus">+</button>
          <button type="button" className="mobile-operator" onClick={() => insertOperator(' - ')} aria-label="Insert minus">−</button>
          <button type="button" className="mobile-operator" onClick={() => insertOperator(' = ')} aria-label="Insert equality">=</button>
          <span className="mobile-toolbar-divider" />
          <button type="button" onClick={() => isActiveJavaScriptRunning ? onStopFile?.() : onRunFile(activeFile.id)} title={isActiveJavaScriptRunning ? (lang === 'ar' ? 'إيقاف التنفيذ' : 'Stop') : t('run_evalAll')} aria-label={isActiveJavaScriptRunning ? (lang === 'ar' ? 'إيقاف التنفيذ' : 'Stop') : t('run_evalAll')}>{isActiveJavaScriptRunning ? <Square size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
          {onOpenSymbolsWindow && <button type="button" onClick={onOpenSymbolsWindow} title={lang === 'ar' ? 'الرموز والدوال' : 'Symbols and functions'} aria-label="Symbols and functions"><Sigma size={18} /></button>}
        </div>
      )}
    </div>
  );
};
