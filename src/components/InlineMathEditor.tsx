import React, { useEffect, useRef } from 'react';
import { MathfieldElement } from 'mathlive';
import { Check, X } from 'lucide-react';
import { latexToMathExpr } from '../engine/latexToExpr';
import { useI18n } from '../i18n';

// Configure MathLive to reuse bundled KaTeX fonts (zero CDN / 404 requests)
if (typeof window !== 'undefined') {
  MathfieldElement.fontsDirectory = null;
  MathfieldElement.soundsDirectory = null;
}

interface InlineMathEditorProps {
  topPx: number;
  initialLatex: string;
  initialTemplate?: string;
  pendingInsert?: { latexTemplate: string; nonce: number } | null;
  onLiveChange: (expr: string) => void;
  onCommit: (expr: string) => void;
  onClose: () => void;
}

/**
 * In-place Word-style visual equation editor mounted directly over the active line
 * inside CodeMirror (NOT a separate detached insertion bar). Supports live editing
 * of stacked fraction boxes, superscript exponents, nth roots, matrices, and integrals.
 */
export const InlineMathEditor: React.FC<InlineMathEditorProps> = ({
  topPx,
  initialLatex,
  initialTemplate,
  pendingInsert,
  onLiveChange,
  onCommit,
  onClose,
}) => {
  const { lang } = useI18n();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mfRef = useRef<MathfieldElement | null>(null);
  const handledNonceRef = useRef<number | null>(null);
  const onLiveRef = useRef(onLiveChange);
  const onCommitRef = useRef(onCommit);
  const onCloseRef = useRef(onClose);
  onLiveRef.current = onLiveChange;
  onCommitRef.current = onCommit;
  onCloseRef.current = onClose;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const mf = new MathfieldElement();
    mf.className = 'word-mathfield w-full math-ltr';
    mf.smartMode = false;
    mf.mathVirtualKeyboardPolicy = 'manual';

    if (initialLatex) {
      mf.setValue(initialLatex, { silenceNotifications: true });
    }
    if (initialTemplate) {
      mf.executeCommand(['insert', initialTemplate]);
      const expr = latexToMathExpr(mf.getValue('latex'));
      if (expr) onLiveRef.current(expr);
      if (pendingInsert) handledNonceRef.current = pendingInsert.nonce;
    } else if (pendingInsert) {
      mf.executeCommand(['insert', pendingInsert.latexTemplate]);
      const expr = latexToMathExpr(mf.getValue('latex'));
      if (expr) onLiveRef.current(expr);
      handledNonceRef.current = pendingInsert.nonce;
    }

    const handleInput = () => {
      const expr = latexToMathExpr(mf.getValue('latex'));
      onLiveRef.current(expr);
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        const expr = latexToMathExpr(mf.getValue('latex'));
        onCommitRef.current(expr);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        onCloseRef.current();
      }
    };
    mf.addEventListener('input', handleInput);
    mf.addEventListener('keydown', handleKeyDown);
    host.innerHTML = '';
    host.appendChild(mf);
    mfRef.current = mf;
    setTimeout(() => mf.focus(), 10);

    return () => {
      mf.removeEventListener('input', handleInput);
      mf.removeEventListener('keydown', handleKeyDown);
      mf.remove();
      mfRef.current = null;
    };
  }, []);

  useEffect(() => {
    const mf = mfRef.current;
    if (!mf || !pendingInsert || handledNonceRef.current === pendingInsert.nonce) return;
    handledNonceRef.current = pendingInsert.nonce;
    mf.executeCommand(['insert', pendingInsert.latexTemplate]);
    mf.focus();
    const expr = latexToMathExpr(mf.getValue('latex'));
    if (expr) onLiveRef.current(expr);
  }, [pendingInsert]);

  return (
    <div
      className="absolute left-12 right-4 z-30 flex items-center gap-2 px-3 py-1.5 rounded-[6px] border shadow-2xl"
      style={{
        top: Math.max(6, topPx),
        backgroundColor: 'var(--ide-bg-sidebar)',
        borderColor: 'var(--ide-border-focus)',
      }}
      onMouseDown={(e) => e.stopPropagation()}
      dir="ltr"
    >
      <div
        ref={hostRef}
        className="flex-1 min-w-0 min-h-[38px] flex items-center"
        aria-label={lang === 'ar' ? 'تحرير المعادلة بصيغة Word' : 'Edit Word-style equation inline'}
      />
      <button
        type="button"
        onClick={() => {
          const mf = mfRef.current;
          if (!mf) return;
          onCommit(latexToMathExpr(mf.getValue('latex')));
        }}
        className="w-7 h-7 rounded-[4px] flex items-center justify-center text-white cursor-pointer shrink-0"
        style={{ backgroundColor: 'var(--ide-accent)' }}
        title={lang === 'ar' ? 'اعتماد (Enter)' : 'Apply (Enter)'}
      >
        <Check size={14} />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="w-7 h-7 rounded-[4px] flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0"
        style={{ color: 'var(--ide-text-muted)' }}
        title={lang === 'ar' ? 'إغلاق (Esc)' : 'Close (Esc)'}
      >
        <X size={14} />
      </button>
    </div>
  );
};
