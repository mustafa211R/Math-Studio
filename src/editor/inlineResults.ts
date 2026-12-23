import {
  Decoration,
  DecorationSet,
  EditorView,
  WidgetType,
} from '@codemirror/view';
import { StateEffect, StateField, RangeSetBuilder } from '@codemirror/state';
import { EvalLineResult } from '../types/ide';

class InlineResultWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly isError: boolean,
    readonly line: number,
    readonly hasSteps: boolean,
    readonly kind: EvalLineResult['kind'],
    readonly onClick: (line: number) => void
  ) {
    super();
  }

  eq(other: InlineResultWidget): boolean {
    return (
      other.text === this.text &&
      other.isError === this.isError &&
      other.line === this.line &&
      other.hasSteps === this.hasSteps &&
      other.kind === this.kind
    );
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span');
    const hasAction = !this.isError && (this.kind === 'assignment' || this.hasSteps);
    span.className = [
      'cm-inline-result',
      this.isError ? 'cm-inline-result-error' : '',
      hasAction ? 'cm-inline-action-icon' : '',
    ].filter(Boolean).join(' ');

    if (this.isError) {
      span.textContent = `⚠ ${this.text}`;
    } else if (hasAction) {
      span.innerHTML = '<svg class="cm-inline-indicator-svg cm-inline-bulb-svg" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.25a5.65 5.65 0 0 0-3.72 9.9c.73.64 1.16 1.4 1.27 2.2h4.9c.12-.8.55-1.56 1.28-2.2A5.65 5.65 0 0 0 10 2.25Z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><path d="M7.8 14.55h4.4M8.2 16.25h3.6M8.8 18h2.4" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><path d="M10 4.7c-1.8 0-3.25 1.45-3.25 3.25" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" opacity=".7"/></svg>';
    } else {
      span.hidden = true;
    }

    span.title = this.isError
      ? this.text
      : this.kind === 'assignment'
      ? 'Show variable details'
      : 'Click to inspect in Results';
    span.setAttribute('role', 'button');
    span.setAttribute('tabindex', '0');
    span.setAttribute('aria-label', span.title);
    const activate = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      this.onClick(this.line);
    };
    span.addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    span.addEventListener('click', activate);
    span.addEventListener('keydown', (event) => {
      if (event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ')) activate(event);
    });
    return span;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

export const setInlineResultsEffect = StateEffect.define<{
  results: EvalLineResult[];
  enabled: boolean;
  onClick: (line: number) => void;
  formatDigits: (s: string) => string;
}>();

export const inlineResultsField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setInlineResultsEffect)) {
        const { results, enabled, onClick, formatDigits } = effect.value;
        if (!enabled) return Decoration.none;
        const builder = new RangeSetBuilder<Decoration>();
        const doc = tr.state.doc;

        for (const r of results) {
          if (r.kind === 'empty' || r.kind === 'heading' || r.kind === 'comment') continue;
          if (r.line < 1 || r.line > doc.lines) continue;
          const lineInfo = doc.line(r.line);
          // Warning and unresolved-symbol badges are rendered by the shared
          // VS Code-style diagnostic marker extension. This extension only adds
          // actions for successful assignments and derivations.
          if (r.status === 'ok' && (r.kind === 'assignment' || Boolean(r.steps?.length))) {
            builder.add(
              lineInfo.to,
              lineInfo.to,
              Decoration.widget({
                widget: new InlineResultWidget(
                  '', false, r.line, Boolean(r.steps && r.steps.length > 0), r.kind, onClick
                ),
                side: 1,
              })
            );
          }
        }
        return builder.finish();
      }
    }
    return decorations.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});
