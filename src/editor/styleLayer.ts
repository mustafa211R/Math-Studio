import { Decoration, DecorationSet, EditorView } from '@codemirror/view';
import { StateEffect, StateField } from '@codemirror/state';
import { LineStyle, StyleSpan } from '../types/ide';

export const setStyleLayerEffect = StateEffect.define<{
  styles: StyleSpan[];
  lineStyles: Record<number, LineStyle>;
}>();

function spanToCss(s: StyleSpan): string {
  const parts: string[] = [];
  if (s.bold) parts.push('font-weight: 700');
  if (s.italic) parts.push('font-style: italic');
  const decos: string[] = [];
  if (s.underline) decos.push('underline');
  if (s.strike) decos.push('line-through');
  if (decos.length) parts.push(`text-decoration: ${decos.join(' ')}`);
  if (s.color) parts.push(`color: ${s.color}`);
  if (s.background) parts.push(`background-color: ${s.background}; border-radius: 2px; padding: 0 1px`);
  if (s.fontFamily) parts.push(`font-family: ${s.fontFamily}`);
  if (s.fontSize) parts.push(`font-size: ${s.fontSize}px`);
  return parts.join('; ');
}

export const styleLayerField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setStyleLayerEffect)) {
        const { styles, lineStyles } = effect.value;
        const docLen = tr.state.doc.length;
        const decs: { from: number; to: number; deco: Decoration }[] = [];

        // Line-level alignment and direction
        for (const [lineStr, ls] of Object.entries(lineStyles)) {
          const lineNum = Number(lineStr);
          if (lineNum >= 1 && lineNum <= tr.state.doc.lines) {
            const lineInfo = tr.state.doc.line(lineNum);
            const styleParts: string[] = [];
            if (ls.align) styleParts.push(`text-align: ${ls.align}`);
            if (ls.dir) styleParts.push(`direction: ${ls.dir}`);
            if (styleParts.length > 0) {
              decs.push({
                from: lineInfo.from,
                to: lineInfo.from,
                deco: Decoration.line({ attributes: { style: styleParts.join('; ') } }),
              });
            }
          }
        }

        // Inline spans
        for (const s of styles) {
          const from = Math.max(0, Math.min(s.from, docLen));
          const to = Math.max(from, Math.min(s.to, docLen));
          if (to > from) {
            const css = spanToCss(s);
            if (css) {
              decs.push({
                from,
                to,
                deco: Decoration.mark({ attributes: { style: css } }),
              });
            }
          }
        }

        decs.sort((a, b) => a.from - b.from || a.to - b.to);
        return Decoration.set(decs.map((d) => d.deco.range(d.from, d.to)), true);
      }
    }
    return decorations.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});
