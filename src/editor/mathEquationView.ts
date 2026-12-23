import katex from 'katex';
import { RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import { Decoration, DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import { DiagnosticItem, EvalLineResult } from '../types/ide';
import { safeToTex } from '../engine/evaluate';

export interface WordEquationPayload {
  results: EvalLineResult[];
  enabled: boolean;
  showEquations: boolean;
  diagnostics?: DiagnosticItem[];
  onResultClick: (line: number) => void;
  onDebugClick: (line: number) => void;
  onEditClick?: (line: number) => void;
  formatDigits: (s: string) => string;
}

export const setWordEquationEffect = StateEffect.define<WordEquationPayload>();

const BULB_SVG = `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 2.25a5.65 5.65 0 0 0-3.72 9.9c.73.64 1.16 1.4 1.27 2.2h4.9c.12-.8.55-1.56 1.28-2.2A5.65 5.65 0 0 0 10 2.25Z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><path d="M7.8 14.55h4.4M8.2 16.25h3.6M8.8 18h2.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><path d="M10 4.7c-1.8 0-3.25 1.45-3.25 3.25" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" opacity=".7"/></svg>`;
function renderKatexHtml(latex: string): string {
  try {
    return katex.renderToString(latex, {
      displayMode: false,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return latex;
  }
}

class WordEquationWidget extends WidgetType {
  constructor(
    readonly inputLatex: string,
    readonly resultLatex: string | undefined,
    readonly resultText: string | undefined,
    readonly error: string | undefined,
    readonly isError: boolean,
    readonly isUnresolved: boolean,
    readonly isChemistry: boolean,
    readonly hasSteps: boolean,
    readonly lineNum: number,
    readonly onResultClick: (line: number) => void,
    readonly onDebugClick: (line: number) => void,
    readonly onEditClick: ((line: number) => void) | undefined,
    readonly formatDigits: (s: string) => string
  ) {
    super();
  }

  eq(other: WordEquationWidget) {
    return (
      this.inputLatex === other.inputLatex &&
      this.resultLatex === other.resultLatex &&
      this.resultText === other.resultText &&
      this.error === other.error &&
      this.isError === other.isError &&
      this.isUnresolved === other.isUnresolved &&
      this.isChemistry === other.isChemistry &&
      this.hasSteps === other.hasSteps &&
      this.lineNum === other.lineNum
    );
  }

  toDOM() {
    const wrap = document.createElement('span');
    wrap.className = 'cm-word-eq-line';
    wrap.setAttribute('dir', 'ltr');

    const exprSpan = document.createElement('span');
    exprSpan.className = 'cm-word-eq-expr';
    exprSpan.innerHTML = renderKatexHtml(this.inputLatex);
    if (this.onEditClick && !this.isChemistry) {
      wrap.style.cursor = 'pointer';
      wrap.title = 'Click to edit equation visually / اضغط لتعديل المعادلة بصريًا';
      wrap.onclick = (e) => {
        if ((e.target as HTMLElement)?.closest('.cm-word-eq-res, .cm-eq-bulb, .cm-eq-debug') ) return;
        e.stopPropagation();
        this.onEditClick?.(this.lineNum);
      };
    }
    wrap.appendChild(exprSpan);

    if (!this.isError && !this.isChemistry && (this.resultLatex || this.resultText)) {
      const resWrap = document.createElement('span');
      resWrap.className = 'cm-word-eq-res';
      resWrap.style.color = this.isUnresolved ? 'var(--ide-warning)' : 'var(--ide-inline-result)';
      resWrap.title = this.isUnresolved
        ? 'Unresolved symbolic expression: no numeric result was produced because one or more variables are unbound.'
        : 'Click for step-by-step derivation / اضغط لعرض خطوات الحل';
      resWrap.onclick = (e) => {
        e.stopPropagation();
        this.onResultClick(this.lineNum);
      };

      const arrow = document.createElement('span');
      arrow.className = 'cm-word-eq-arrow';
      // An unresolved equation shows a residual, not an equality/result badge.
      arrow.textContent = this.isUnresolved ? '  ⇢  ' : '  =  ';
      resWrap.appendChild(arrow);

      const valSpan = document.createElement('span');
      if (this.resultLatex) valSpan.innerHTML = renderKatexHtml(this.resultLatex);
      else valSpan.textContent = this.formatDigits(this.resultText ?? '');
      resWrap.appendChild(valSpan);
      wrap.appendChild(resWrap);
    }

    if (this.hasSteps) {
      const bulb = document.createElement('button');
      bulb.type = 'button';
      bulb.className = 'cm-eq-bulb';
      bulb.title = 'Show step-by-step derivation / عرض خطوات الحل التفصيلية';
      bulb.setAttribute('aria-label', 'Show step-by-step derivation');
      bulb.innerHTML = BULB_SVG;
      bulb.onclick = (e) => {
        e.stopPropagation();
        this.onResultClick(this.lineNum);
      };
      wrap.appendChild(bulb);
    }

    return wrap;
  }

  ignoreEvent(event: Event) {
    return (
      (event.type === 'mousedown' || event.type === 'click') &&
      (event.target as HTMLElement)?.closest('.cm-word-eq-line') !== null
    );
  }
}

type InlineAlert = { severity: 'error' | 'warning' | 'info'; message: string };

const ALERT_ICONS: Record<InlineAlert['severity'], string> = {
  error: '<svg viewBox="0 0 18 18" width="15" height="15" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="7.15" stroke="currentColor" stroke-width="1.45"/><path d="m6.4 6.4 5.2 5.2m0-5.2-5.2 5.2" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/></svg>',
  warning: '<svg viewBox="0 0 18 18" width="15" height="15" fill="none" aria-hidden="true"><path d="M8.03 2.65a1.12 1.12 0 0 1 1.94 0l6.1 10.7A1.12 1.12 0 0 1 15.1 15H2.9a1.12 1.12 0 0 1-.97-1.65l6.1-10.7Z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M9 6v4.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="9" cy="12.4" r=".8" fill="currentColor"/></svg>',
  info: '<svg viewBox="0 0 18 18" width="15" height="15" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="7.1" fill="currentColor" fill-opacity=".10" stroke="currentColor" stroke-width="1.2"/><path d="M9 8v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="9" cy="5.35" r=".85" fill="currentColor"/></svg>',
};

class InlineAlertWidget extends WidgetType {
  constructor(
    readonly alerts: InlineAlert[],
    readonly lineNum: number,
    readonly onDebugClick: (line: number) => void
  ) { super(); }

  eq(other: InlineAlertWidget) {
    return this.lineNum === other.lineNum && JSON.stringify(this.alerts) === JSON.stringify(other.alerts);
  }

  toDOM() {
    const group = document.createElement('span');
    group.className = 'cm-inline-alerts';
    group.style.display = 'inline-flex';
    group.style.alignItems = 'center';
    group.style.gap = '3px';
    group.style.marginInlineStart = '7px';
    group.style.verticalAlign = 'middle';

    this.alerts.forEach((alert) => {
      const color = alert.severity === 'error' ? '#f14c4c' : alert.severity === 'warning' ? '#d7a642' : '#3794ff';
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = `cm-inline-alert cm-inline-alert-${alert.severity}`;
      marker.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:19px;height:19px;padding:1px;border:0;border-radius:4px;background:transparent;color:${color};cursor:pointer;`;
      marker.innerHTML = ALERT_ICONS[alert.severity];
      marker.setAttribute('aria-label', `${alert.severity}: ${alert.message}`);
      marker.title = `${alert.severity[0].toUpperCase()}${alert.severity.slice(1)}: ${alert.message}`;
      marker.onclick = (event) => {
        event.stopPropagation();
        const existing = group.querySelector('.cm-inline-alert-popover');
        if (existing) {
          existing.remove();
          return;
        }
        const popover = document.createElement('span');
        popover.className = 'cm-inline-alert-popover';
        popover.setAttribute('role', 'status');
        const markerRect = marker.getBoundingClientRect();
        const popupLeft = Math.max(12, Math.min(markerRect.left, window.innerWidth - 332));
        const popupTop = Math.max(8, Math.min(markerRect.bottom + 7, window.innerHeight - 150));
        popover.style.cssText = `position:fixed;z-index:10000;top:${popupTop}px;left:${popupLeft}px;min-width:220px;width:min(320px,calc(100vw - 24px));padding:10px 12px;border:1px solid var(--ide-border, #454545);border-radius:7px;background:var(--ide-bg-panel, #252526);color:var(--ide-text-primary, #ddd);box-shadow:0 8px 24px rgba(0,0,0,.28);white-space:normal;font:12px/1.5 system-ui,sans-serif;`;
        const heading = document.createElement('div');
        heading.style.cssText = `display:flex;align-items:center;gap:6px;margin-bottom:4px;color:${color};font-weight:650;text-transform:capitalize;`;
        heading.innerHTML = ALERT_ICONS[alert.severity];
        const label = document.createElement('span');
        label.textContent = alert.severity;
        heading.appendChild(label);
        const body = document.createElement('div');
        body.textContent = alert.message;
        popover.append(heading, body);
        if (alert.severity === 'error') {
          const debug = document.createElement('button');
          debug.type = 'button';
          debug.textContent = 'Open debugger';
          debug.style.cssText = 'margin-top:8px;padding:4px 8px;border-radius:4px;border:1px solid var(--ide-border,#555);background:var(--ide-bg-hover,#333);color:inherit;cursor:pointer;';
          debug.onclick = (e) => { e.stopPropagation(); this.onDebugClick(this.lineNum); popover.remove(); };
          popover.appendChild(debug);
        }
        const close = document.createElement('button');
        close.type = 'button';
        close.textContent = '×';
        close.setAttribute('aria-label', 'Close notification');
        close.style.cssText = 'position:absolute;top:4px;right:6px;border:0;background:transparent;color:inherit;opacity:.7;cursor:pointer;font-size:16px;';
        close.onclick = (e) => { e.stopPropagation(); popover.remove(); };
        popover.appendChild(close);
        group.appendChild(popover);
      };
      group.appendChild(marker);
    });

    return group;
  }

  ignoreEvent(event: Event) {
    return (event.type === 'mousedown' || event.type === 'click') &&
      (event.target as HTMLElement)?.closest('.cm-inline-alerts') !== null;
  }
}

interface StoredPayload {
  payload: WordEquationPayload;
}

const wordEquationDataField = StateField.define<StoredPayload>({
  create: () => ({
    payload: {
      results: [],
      enabled: false,
      showEquations: false,
      diagnostics: [],
      onResultClick: () => {},
      onDebugClick: () => {},
      formatDigits: (s) => s,
    },
  }),
  update(val, tr) {
    for (const e of tr.effects) {
      if (e.is(setWordEquationEffect)) {
        return { payload: e.value };
      }
    }
    return val;
  },
});

function buildDecorations(state: import('@codemirror/state').EditorState): DecorationSet {
  const { payload } = state.field(wordEquationDataField);
  if (!payload.enabled) return Decoration.none;

  const resultMap = new Map<number, EvalLineResult>();
  for (const result of payload.results) resultMap.set(result.line, result);
  const diagnosticMap = new Map<number, DiagnosticItem[]>();
  for (const diagnostic of payload.diagnostics ?? []) {
    const current = diagnosticMap.get(diagnostic.line) ?? [];
    current.push(diagnostic);
    diagnosticMap.set(diagnostic.line, current);
  }

  const lineNumbers = [...new Set([
    ...payload.results.map((result) => result.line),
    ...Array.from(diagnosticMap.keys()),
  ])].sort((a, b) => a - b);
  const builder = new RangeSetBuilder<Decoration>();

  for (const lineNum of lineNumbers) {
    if (lineNum < 1 || lineNum > state.doc.lines) continue;
    const line = state.doc.line(lineNum);
    // JS bridge declarations are programming syntax. Keep their quotes and
    // whitespace literal even when Word View is enabled, while still showing
    // diagnostics attached to the declaration line.
    const isJsBridgeImport = /^\s*import\s+js\b/.test(line.text);
    const res = resultMap.get(lineNum);
    if (res && (res.kind === 'empty' || res.kind === 'heading' || res.kind === 'comment')) continue;

    const hasGraphArtifact = Boolean(res?.plot || res?.geometry2d?.length || res?.geometry3d?.length);

    // In Word View only, replace source text with textbook-quality KaTeX. Source mode
    // keeps the literal JetBrains Mono text while retaining diagnostic markers.
    const sourceHasStructuredMath = /\^|\/|\b(?:sqrt|cbrt|nroot|root|sum|prod|mean|average|avg|median|mode|std|stddev|variance|quantile|cumsum|min|max|abs|pow|factorial|diff|integrate|lim|limit|log|log10|log2|ln|exp|sin|cos|tan|asin|acos|atan|sec|csc|cot|sinh|cosh|tanh|det|inv|transpose|dot|cross|gcd|lcm|nCr|nPr)\s*\(|(?<!_)_(?:[A-Za-z0-9\u0600-\u06FF]+|\{[A-Za-z0-9\u0600-\u06FF]+\})/.test(line.text);
    const displayLatex = res?.inputLatex ?? (payload.showEquations && sourceHasStructuredMath ? safeToTex(line.text) : undefined);
    if (!isJsBridgeImport && payload.showEquations && displayLatex && line.from < line.to) {
      let resultTex = res?.latex;
      if (res?.kind === 'assignment' && resultTex && resultTex.includes('=')) {
        const idx = resultTex.indexOf('=');
        resultTex = resultTex.slice(idx + 1).trim();
      }
      builder.add(
        line.from,
        line.to,
        Decoration.replace({
          widget: new WordEquationWidget(
            displayLatex,
            resultTex,
            res?.text,
            res?.error,
            res?.status === 'error',
            res?.status === 'unresolved',
            res?.kind === 'chemistry',
            Boolean((res?.steps && res.steps.length > 0) || hasGraphArtifact),
            res?.line ?? lineNum,
            payload.onResultClick,
            payload.onDebugClick,
            payload.onEditClick,
            payload.formatDigits
          ),
        })
      );
    }

    const alerts: InlineAlert[] = [];
    for (const diagnostic of diagnosticMap.get(lineNum) ?? []) {
      if (!alerts.some((item) => item.severity === diagnostic.severity && item.message === diagnostic.message)) {
        alerts.push({ severity: diagnostic.severity, message: diagnostic.message });
      }
    }
    if (res?.unresolvedVars?.length) {
      const names = res.unresolvedVars.join(', ');
      const message = res.warning
        ?? `Undefined variable${res.unresolvedVars.length > 1 ? 's' : ''} ${names}. The expression remains symbolic; no numeric value has been assumed.`;
      if (!alerts.some((item) => item.severity === 'warning')) alerts.push({ severity: 'warning', message });
    }
    if (res?.status === 'error' && res.error && !alerts.some((item) => item.severity === 'error')) {
      alerts.push({ severity: 'error', message: res.error });
    }
    if (alerts.length && line.from <= line.to) {
      builder.add(
        line.to,
        line.to,
        Decoration.widget({
          widget: new InlineAlertWidget(alerts, lineNum, payload.onDebugClick),
          side: 1,
        })
      );
    }

  }

  return builder.finish();
}

export const wordEquationExtension = [
  wordEquationDataField,
  StateField.define<DecorationSet>({
    create: (state) => buildDecorations(state),
    update(deco, tr) {
      if (
        tr.docChanged ||
        tr.selection ||
        tr.effects.some((e) => e.is(setWordEquationEffect))
      ) {
        return buildDecorations(tr.state);
      }
      return deco;
    },
    provide: (field) => EditorView.decorations.from(field),
  }),
];
