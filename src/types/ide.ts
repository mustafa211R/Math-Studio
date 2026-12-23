export type NodeType = 'file' | 'folder';

export type LanguageId =
  | 'mathstudio'
  | 'latex'
  | 'csv'
  | 'markdown'
  | 'json'
  | 'javascript'
  | 'plaintext';

export type UiLanguage = 'en' | 'ar';
export type AngleMode = 'deg' | 'rad' | 'grad';
export type NumberFormat = 'auto' | 'fraction' | 'decimal' | 'scientific';
export type UnitSystem = 'SI' | 'US';
export type DigitStyle = 'western' | 'eastern-arabic';
export type EditorTextStyle = 'mathematical' | 'programming';

export interface StyleSpan {
  from: number;
  to: number;
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  background?: string;
}

export interface LineStyle {
  align?: 'left' | 'center' | 'right' | 'justify';
  dir?: 'ltr' | 'rtl' | 'auto';
}

export interface FileNode {
  id: string;
  name: string;
  type: NodeType;
  parentId: string | null;
  content?: string;
  savedContent?: string;
  language?: LanguageId;
  updatedAt: number;
  styles?: StyleSpan[];
  lineStyles?: Record<number, LineStyle>;
}

export type ThemeId =
  | 'dark-plus'
  | 'light-plus'
  | 'github-dark'
  | 'monokai'
  | 'ios-light'
  | 'ios-dark';

export type SidebarView =
  | 'explorer'
  | 'search'
  | 'variables'
  | 'symbols'
  | 'git'
  | 'run'
  | 'extensions';

export type BottomPanelTab =
  | 'results'
  | 'steps'
  | 'graph'
  | 'geom3d'
  | 'draw'
  | 'datalab'
  | 'problems'
  | 'console'
  | 'output'
  | 'tests';

export interface EditorSettings {
  theme: ThemeId;
  fontSize: number;
  editorTextStyle: EditorTextStyle;
  tabSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  minimap: boolean;
  fontLigatures: boolean;
  autoSave: boolean;
  autoReloadPreview: boolean;
  bracketMatching: boolean;
  // MathStudio settings
  language: UiLanguage;
  direction: 'auto' | 'ltr' | 'rtl';
  uiFont: string;
  mathFont: string;
  angleMode: AngleMode;
  precision: number;
  numberFormat: NumberFormat;
  unitSystem: UnitSystem;
  autoEvaluate: boolean;
  autoEvaluateDelayMs: number;
  digitStyle: DigitStyle;
  showStepExplanations: boolean;
  showInlineResults: boolean;
  showRibbon: boolean;
}

export interface CursorPosition {
  line: number;
  col: number;
  selectionLength: number;
  selectionFrom: number;
  selectionTo: number;
}

export interface EditorPaneState {
  id: 'primary' | 'secondary';
  openTabIds: string[];
  activeTabId: string | null;
}

export interface GitCommit {
  id: string;
  message: string;
  timestamp: number;
  filesChanged: number;
  snapshot: Record<string, string>;
  names: Record<string, string>;
}

export interface TerminalLine {
  id: string;
  type: 'input' | 'output' | 'error' | 'warn' | 'info' | 'success';
  text: string;
  latex?: string;
  cwd?: string;
  timestamp: number;
}

export interface OutputLogEntry {
  id: string;
  level: 'log' | 'warn' | 'error' | 'info' | 'system';
  source: string;
  message: string;
  timestamp: number;
}

export interface DiagnosticItem {
  id: string;
  fileId: string;
  filePath: string;
  line: number;
  col: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  source: string;
}

export interface SearchMatch {
  fileId: string;
  fileName: string;
  filePath: string;
  line: number;
  col: number;
  lineText: string;
  matchLength: number;
}

export interface SymbolItem {
  name: string;
  kind: 'function' | 'class' | 'variable' | 'heading' | 'selector' | 'key' | 'tag';
  line: number;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface CommandItem {
  id: string;
  label: string;
  labelAlt?: string;
  category: string;
  shortcut?: string;
  action: () => void;
}

// Math engine types
export interface SubStep {
  titleEn: string;
  titleAr: string;
  detailEn?: string;
  detailAr?: string;
  latex?: string;
}

export interface Step {
  index: number;
  descriptionEn: string;
  descriptionAr: string;
  beforeLatex: string;
  afterLatex: string;
  ruleId?: string;
  level: 'major' | 'minor';
  subSteps?: SubStep[];
}

export interface PlotSpec {
  id: string;
  expression: string;
  label: string;
  variable: string;
  min: number;
  max: number;
  color: string;
  sourceLine: number;
}

export type Geometry2DShape =
  | { id: string; type: 'point'; x: number; y: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'segment' | 'line' | 'vector'; x1: number; y1: number; x2: number; y2: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'circle'; cx: number; cy: number; r: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'polygon'; points: { x: number; y: number }[]; area?: number; perimeter?: number; label?: string; color: string; sourceLine: number };

export type Geometry3DShape =
  | { id: string; type: 'cube'; size: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'box'; w: number; h: number; d: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'sphere'; r: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'cylinder'; r: number; h: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'cone'; r: number; h: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'pyramid'; b: number; h: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'torus'; R: number; r: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'vector3d'; x: number; y: number; z: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'extruded'; points: { x: number; y: number }[]; depth: number; label?: string; color: string; sourceLine: number }
  | { id: string; type: 'surface'; expression: string; min: number; max: number; label?: string; color: string; sourceLine: number };

export interface VariableInfo {
  name: string;
  displayName: string;
  kind: 'number' | 'unit' | 'vector' | 'matrix' | 'function' | 'symbolic' | 'range';
  valueText: string;
  numericValue?: number;
  unit?: string;
  definedAtLine: number;
  slider?: { min: number; max: number; step: number };
  color?: string;
  usedBy: number[];
}

export interface ExecutionTraceVariable {
  name: string;
  value: string;
}

export interface ExecutionTraceOutput {
  line: number;
  source: string;
  /** Optional textbook rendering for mathematical sequence terms such as y_3. */
  sourceLatex?: string;
  text: string;
  latex?: string;
}

export interface ExecutionTraceEntry {
  id: string;
  controlLine: number;
  kind: 'if' | 'for' | 'while' | 'doWhile';
  iteration: number;
  condition: string;
  branch?: 'if' | 'else';
  variables: ExecutionTraceVariable[];
  outputs?: ExecutionTraceOutput[];
}

export interface EvalLineResult {
  line: number;
  source: string;
  kind: 'heading' | 'comment' | 'assignment' | 'function' | 'eval' | 'equation' | 'plot' | 'chemistry' | 'geometry' | 'empty';
  status: 'ok' | 'error' | 'unresolved';
  text?: string;
  latex?: string;
  inputLatex?: string;
  unit?: string;
  steps?: Step[];
  plot?: PlotSpec;
  geometry2d?: Geometry2DShape[];
  geometry3d?: Geometry3DShape[];
  /** Unbound symbols retained in a symbolic, non-numeric result. */
  unresolvedVars?: string[];
  /** Human-readable explanation for unresolved symbolic output. */
  warning?: string;
  chartValues?: number[];
  executionTrace?: ExecutionTraceEntry[];
  error?: string;
  durationMs: number;
}

export interface WorksheetEvalSummary {
  results: EvalLineResult[];
  variables: VariableInfo[];
  plots: PlotSpec[];
  geometry2d: Geometry2DShape[];
  geometry3d: Geometry3DShape[];
  diagnostics: DiagnosticItem[];
  scope: Record<string, unknown>;
  durationMs: number;
}
