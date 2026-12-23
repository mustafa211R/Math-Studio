import { EditorState, StateField } from '@codemirror/state';
import { EditorView, showTooltip, type Tooltip } from '@codemirror/view';
import { FUNCTION_DOC_MAP, paramHelp, parseSignature, pickSignature } from './functionDocs';

export interface CallContext { name: string; argIndex: number; openPos: number }

/**
 * Find the function call the cursor is inside: `shape(`, `linspace(0, 1, |`.
 * Scans backwards over at most a few lines, balancing (), [] and {} and skipping strings.
 */
export function findCallContext(text: string, cursor: number): CallContext | null {
  let depth = 0;
  let commas = 0;
  let quote: string | null = null;
  const start = Math.max(0, cursor - 800);
  for (let i = cursor - 1; i >= start; i--) {
    const ch = text[i];
    if (quote) { if (ch === quote && text[i - 1] !== '\\') quote = null; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === ')' || ch === ']' || ch === '}') depth++;
    else if (ch === '[' || ch === '{') { if (depth === 0) commas = 0; else depth--; } // leaving a list literal: its commas are not call arguments
    else if (ch === '(') {
      if (depth === 0) {
        const m = text.slice(Math.max(0, i - 64), i).match(/([A-Za-z_][A-Za-z0-9_]*)\s*$/);
        return m ? { name: m[1], argIndex: commas, openPos: i } : null;
      }
      depth--;
    } else if (ch === ',' && depth === 0) commas++;
    else if (ch === '\n' && depth === 0 && cursor - i > 600) return null;
  }
  return null;
}

const el = (tag: string, cls?: string, text?: string): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

function buildTooltip(ctx: CallContext): Tooltip | null {
  const doc = FUNCTION_DOC_MAP.get(ctx.name);
  if (!doc) return null;
  return {
    pos: ctx.openPos + 1,
    above: true,
    strictSide: false,
    arrow: false,
    create() {
      const dom = el('div', 'cm-ms-sig');
      const sig = pickSignature(doc, ctx.argIndex);
      const { params } = parseSignature(sig);
      const head = el('div', 'cm-ms-sig-head');
      head.append(el('span', 'cm-ms-sig-name', doc.name), document.createTextNode('('));
      let activeIdx = Math.min(ctx.argIndex, Math.max(0, params.length - 1));
      const restIdx = params.findIndex((p) => p.rest);
      if (restIdx >= 0 && ctx.argIndex >= restIdx) activeIdx = restIdx;
      params.forEach((p, i) => {
        if (i) head.append(document.createTextNode(', '));
        const label = `${p.rest ? '…' : ''}${p.name}${p.optional ? '?' : ''}`;
        head.append(el('span', i === activeIdx ? 'cm-ms-sig-param cm-ms-sig-active' : 'cm-ms-sig-param', label));
      });
      head.append(document.createTextNode(')'));
      dom.append(head);
      const active = params[activeIdx];
      const help = active ? paramHelp(active.name) : undefined;
      if (active && help) {
        const row = el('div', 'cm-ms-sig-help');
        row.append(el('b', undefined, `${active.name}${active.optional ? ' (optional)' : ''}: `), document.createTextNode(help.en));
        dom.append(row);
        const ar = el('div', 'cm-ms-sig-help cm-ms-sig-ar', help.ar);
        ar.dir = 'rtl';
        dom.append(ar);
      }
      dom.append(el('div', 'cm-ms-sig-desc', doc.en));
      const arDesc = el('div', 'cm-ms-sig-desc cm-ms-sig-ar', doc.ar); arDesc.dir = 'rtl';
      dom.append(arDesc);
      dom.append(el('code', 'cm-ms-sig-ex', doc.example));
      return { dom };
    },
  };
}

/** Live signature tooltip for documented functions. `isActive` limits it to MathStudio files. */
export function mathSignatureHelp(isActive: () => boolean = () => true) {
  const compute = (state: EditorState): Tooltip | null => {
    if (!isActive()) return null;
    const sel = state.selection.main;
    if (!sel.empty) return null;
    const ctx = findCallContext(state.doc.sliceString(0, sel.head), sel.head);
    return ctx ? buildTooltip(ctx) : null;
  };
  const field = StateField.define<Tooltip | null>({
    create: compute,
    update(value, tr) {
      if (!tr.docChanged && !tr.selection) return value;
      return compute(tr.state);
    },
    provide: (f) => showTooltip.compute([f], (state) => state.field(f)),
  });
  return [field, signatureTheme];
}

const signatureTheme = EditorView.baseTheme({
  '.cm-tooltip.cm-ms-sig-wrap, .cm-tooltip:has(.cm-ms-sig)': { border: '1px solid var(--ide-border, #555)', backgroundColor: 'var(--ide-bg-panel, #252526)', borderRadius: '4px' },
  '.cm-ms-sig': { padding: '6px 9px', maxWidth: 'min(420px, 88vw)', fontSize: '12px', lineHeight: '1.45', color: 'var(--ide-text-primary, #ddd)', whiteSpace: 'normal' },
  '.cm-ms-sig-head': { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '12.5px', marginBottom: '3px' },
  '.cm-ms-sig-name': { color: 'var(--ide-accent, #4fc1ff)', fontWeight: '600' },
  '.cm-ms-sig-active': { fontWeight: '700', textDecoration: 'underline', color: 'var(--ide-text-bright, #fff)' },
  '.cm-ms-sig-help': { opacity: '.95' },
  '.cm-ms-sig-desc': { opacity: '.75', marginTop: '2px' },
  '.cm-ms-sig-ar': { fontFamily: 'inherit' },
  '.cm-ms-sig-ex': { display: 'block', marginTop: '4px', fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '11.5px', opacity: '.85', direction: 'ltr', textAlign: 'left' },
});
