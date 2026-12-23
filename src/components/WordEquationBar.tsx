import React, { useEffect, useRef, useState } from 'react';
import { MathfieldElement } from 'mathlive';
import { CornerDownLeft, X } from 'lucide-react';
import { MathTex } from './MathTex';
import { latexToMathExpr } from '../engine/latexToExpr';
import { useI18n } from '../i18n';

// Configure MathLive to reuse bundled KaTeX fonts (zero CDN / 404 requests)
if (typeof window !== 'undefined') {
  MathfieldElement.fontsDirectory = null;
  MathfieldElement.soundsDirectory = null;
}

interface WordEquationBarProps {
  onInsert: (expr: string) => void;
  onClose?: () => void;
  initialLatex?: string;
  compact?: boolean;
}

interface RibbonTemplate {
  id: string;
  tex: string;
  latexInsert: string;
  rawInsert?: string;
  titleEn: string;
  titleAr: string;
}

const RIBBON_GROUPS: {
  id: string;
  labelEn: string;
  labelAr: string;
  items: RibbonTemplate[];
}[] = [
  {
    id: 'fraction-script',
    labelEn: 'Fraction / Script',
    labelAr: 'كسر / أس',
    items: [
      { id: 'frac', tex: '\\frac{a}{b}', latexInsert: '\\frac{#0}{#?}', titleEn: 'Fraction', titleAr: 'كسر اعتيادي' },
      { id: 'sup', tex: 'x^{n}', latexInsert: '#0^{#?}', titleEn: 'Superscript / Power', titleAr: 'أس / قوة' },
      { id: 'sq', tex: 'x^{2}', latexInsert: '#0^{2}', titleEn: 'Squared', titleAr: 'تربيع' },
      { id: 'cube', tex: 'x^{3}', latexInsert: '#0^{3}', titleEn: 'Cubed', titleAr: 'تكعيب' },
      { id: 'sub', tex: 'x_{n}', latexInsert: '#0_{#?}', titleEn: 'Subscript', titleAr: 'دليل سفلي' },
      { id: 'sqrt', tex: '\\sqrt{x}', latexInsert: '\\sqrt{#0}', titleEn: 'Square Root', titleAr: 'جذر تربيعي' },
      { id: 'cbrt', tex: '\\sqrt[3]{x}', latexInsert: '\\sqrt[3]{#0}', titleEn: 'Cube Root', titleAr: 'جذر تكعيبي' },
      { id: 'nroot', tex: '\\sqrt[n]{x}', latexInsert: '\\sqrt[#?]{#0}', titleEn: 'Nth Root', titleAr: 'جذر نوني' },
      { id: 'abs', tex: '|x|', latexInsert: '\\left|#0\\right|', titleEn: 'Absolute Value', titleAr: 'القيمة المطلقة' },
    ],
  },
  {
    id: 'calculus',
    labelEn: 'Calculus / Large Op',
    labelAr: 'تفاضل وتكامل',
    items: [
      { id: 'int-indef', tex: '\\int f\\,dx', latexInsert: '\\int #0\\,dx', titleEn: 'Indefinite Integral', titleAr: 'تكامل غير محدد' },
      { id: 'int-def', tex: '\\int_{a}^{b}', latexInsert: '\\int_{#?}^{#?} #0\\,dx', titleEn: 'Definite Integral', titleAr: 'تكامل محدد' },
      { id: 'deriv', tex: '\\frac{d}{dx}', latexInsert: '\\frac{d}{dx}\\left(#0\\right)', titleEn: 'Derivative', titleAr: 'المشتقة' },
      { id: 'deriv2', tex: '\\frac{d^2}{dx^2}', latexInsert: '\\frac{d^{2}}{dx^{2}}\\left(#0\\right)', titleEn: 'Second Derivative', titleAr: 'المشتقة الثانية' },
      { id: 'lim', tex: '\\lim_{x\\to a}', latexInsert: '\\lim_{x\\to #?} #0', titleEn: 'Limit', titleAr: 'النهاية' },
      { id: 'sum', tex: '\\sum_{k=a}^{b}', latexInsert: '\\sum_{k=1}^{#?} #0', titleEn: 'Summation', titleAr: 'المجموع' },
      { id: 'prod', tex: '\\prod_{k=a}^{b}', latexInsert: '\\prod_{k=1}^{#?} #0', titleEn: 'Product', titleAr: 'الجداء' },
    ],
  },
  {
    id: 'logs-trig',
    labelEn: 'Log / Trig',
    labelAr: 'لوغاريتم ومثلثات',
    items: [
      { id: 'ln', tex: '\\ln(x)', latexInsert: '\\ln\\left(#0\\right)', titleEn: 'Natural Log', titleAr: 'اللوغاريتم الطبيعي' },
      { id: 'log10', tex: '\\log_{10}', latexInsert: '\\log_{10}\\left(#0\\right)', titleEn: 'Log base 10', titleAr: 'اللوغاريتم العشري' },
      { id: 'log2', tex: '\\log_{2}', latexInsert: '\\log_{2}\\left(#0\\right)', titleEn: 'Log base 2', titleAr: 'اللوغاريتم الثنائي' },
      { id: 'logb', tex: '\\log_{b}(x)', latexInsert: '\\log_{#?}\\left(#0\\right)', titleEn: 'Log custom base', titleAr: 'لوغاريتم بأساس مخصص' },
      { id: 'sin', tex: '\\sin(\\theta)', latexInsert: '\\sin\\left(#0\\right)', titleEn: 'Sine', titleAr: 'جا' },
      { id: 'cos', tex: '\\cos(\\theta)', latexInsert: '\\cos\\left(#0\\right)', titleEn: 'Cosine', titleAr: 'جتا' },
      { id: 'tan', tex: '\\tan(\\theta)', latexInsert: '\\tan\\left(#0\\right)', titleEn: 'Tangent', titleAr: 'ظا' },
      { id: 'pi', tex: '\\pi', latexInsert: '\\pi', titleEn: 'Pi', titleAr: 'باي π' },
      { id: 'exp', tex: 'e^{x}', latexInsert: 'e^{#0}', titleEn: 'e to the x', titleAr: 'الدالة الأسية' },
    ],
  },
  {
    id: 'algebra-matrix',
    labelEn: 'Algebra / Matrix',
    labelAr: 'جبر ومصفوفات',
    items: [
      { id: 'mat2', tex: '\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}', latexInsert: '\\begin{bmatrix}#0&#?\\\\#?&#?\\end{bmatrix}', titleEn: '2x2 Matrix', titleAr: 'مصفوفة 2×2' },
      { id: 'mat3', tex: '\\begin{bmatrix}\\cdot&\\cdot&\\cdot\\\\\\cdot&\\cdot&\\cdot\\\\\\cdot&\\cdot&\\cdot\\end{bmatrix}', latexInsert: '\\begin{bmatrix}1&0&0\\\\0&1&0\\\\0&0&1\\end{bmatrix}', titleEn: '3x3 Matrix', titleAr: 'مصفوفة 3×3' },
      { id: 'mat4', tex: '\\begin{bmatrix}\\cdot&\\cdot&\\cdot&\\cdot\\\\\\cdot&\\cdot&\\cdot&\\cdot\\\\\\cdot&\\cdot&\\cdot&\\cdot\\\\\\cdot&\\cdot&\\cdot&\\cdot\\end{bmatrix}', latexInsert: '\\begin{bmatrix}#?&#?&#?&#?\\\\#?&#?&#?&#?\\\\#?&#?&#?&#?\\\\#?&#?&#?&#?\\end{bmatrix}', titleEn: '4x4 Matrix', titleAr: 'مصفوفة 4×4' },
      { id: 'binom', tex: '\\binom{n}{r}', latexInsert: '\\binom{#0}{#?}', titleEn: 'Combinations', titleAr: 'توافيق' },
      { id: 'longdiv', tex: 'P(x)\\div D(x)', latexInsert: '', rawInsert: 'longdiv(x^3 - 2*x^2 - 4, x - 3)', titleEn: 'Polynomial Long Division', titleAr: 'القسمة المطولة' },
      { id: 'divmod', tex: 'a\\div b\\;(\\text{R})', latexInsert: '', rawInsert: 'divmod(127, 5)', titleEn: 'Integer Long Division', titleAr: 'قسمة مطولة للأعداد' },
      { id: 'factor', tex: '\\text{factor}(P)', latexInsert: '', rawInsert: 'factor(x^2 - 9)', titleEn: 'Factorize', titleAr: 'تحليل جبري' },
      { id: 'expand', tex: '\\text{expand}(P)', latexInsert: '', rawInsert: 'expand((x + 3)^2)', titleEn: 'Expand', titleAr: 'فك الأقواس' },
      { id: 'base2', tex: '(n)_{2}', latexInsert: '', rawInsert: 'base(255, 2)', titleEn: 'Convert to Binary', titleAr: 'تحويل إلى ثنائي' },
      { id: 'base16', tex: '(n)_{16}', latexInsert: '', rawInsert: 'base(255, 16)', titleEn: 'Convert to Hex', titleAr: 'تحويل إلى ست عشري' },
    ],
  },
];

export const WordEquationBar: React.FC<WordEquationBarProps> = ({
  onInsert,
  onClose,
  initialLatex = '',
  compact = false,
}) => {
  const { lang } = useI18n();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mfRef = useRef<MathfieldElement | null>(null);
  const onInsertRef = useRef(onInsert);
  onInsertRef.current = onInsert;
  const [group, setGroup] = useState<string>(RIBBON_GROUPS[0].id);
  const [latex, setLatex] = useState<string>(initialLatex);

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
    const handleInput = () => {
      setLatex(mf.getValue('latex'));
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        const expr = latexToMathExpr(mf.getValue('latex'));
        if (expr.trim()) {
          onInsertRef.current(expr);
          mf.setValue('', { silenceNotifications: true });
          setLatex('');
        }
      }
    };
    mf.addEventListener('input', handleInput);
    mf.addEventListener('keydown', handleKeyDown);
    host.innerHTML = '';
    host.appendChild(mf);
    mfRef.current = mf;

    return () => {
      mf.removeEventListener('input', handleInput);
      mf.removeEventListener('keydown', handleKeyDown);
      mf.remove();
      mfRef.current = null;
    };
  }, [initialLatex]);

  const handleInsertTemplate = (item: RibbonTemplate) => {
    if (item.rawInsert) {
      onInsert(item.rawInsert);
      return;
    }
    const mf = mfRef.current;
    if (!mf) return;
    mf.executeCommand(['insert', item.latexInsert]);
    mf.focus();
    setLatex(mf.getValue('latex'));
  };

  const handleSubmit = () => {
    const mf = mfRef.current;
    const expr = latexToMathExpr(mf ? mf.getValue('latex') : latex);
    if (!expr.trim()) return;
    onInsert(expr);
    if (mf) mf.setValue('', { silenceNotifications: true });
    setLatex('');
  };

  const activeGroup = RIBBON_GROUPS.find((g) => g.id === group) ?? RIBBON_GROUPS[0];
  const convertedExpr = latexToMathExpr(latex);

  return (
    <div
      className="word-eq-bar shrink-0 border-b flex flex-col gap-1.5 px-3 py-2 select-none"
      style={{
        backgroundColor: 'var(--ide-bg-sidebar)',
        borderColor: 'var(--ide-border)',
        color: 'var(--ide-text-primary)',
      }}
    >
      {/* Top row: group tabs + close */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto thin-scroll">
        <div className="flex items-center gap-1">
          <span
            className="text-[10.5px] font-semibold uppercase tracking-wide px-1.5 shrink-0"
            style={{ color: 'var(--ide-accent)' }}
          >
            {lang === 'ar' ? 'معادلة Word' : 'Equation'}
          </span>
          {RIBBON_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroup(g.id)}
              className="px-2 py-0.5 rounded-[3px] text-[11px] font-medium cursor-pointer shrink-0 transition-colors"
              style={{
                backgroundColor: group === g.id ? 'var(--ide-accent)' : 'transparent',
                color: group === g.id ? '#ffffff' : 'var(--ide-text-muted)',
              }}
            >
              {lang === 'ar' ? g.labelAr : g.labelEn}
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Close equation bar"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Ribbon of true KaTeX textbook buttons */}
      <div className="flex items-center gap-1 overflow-x-auto thin-scroll pb-0.5">
        {activeGroup.items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleInsertTemplate(item)}
            title={lang === 'ar' ? item.titleAr : item.titleEn}
            className="min-w-[44px] h-[34px] px-2 flex items-center justify-center rounded-[4px] border cursor-pointer shrink-0 hover:border-[#007fd4] transition-colors math-ltr"
            style={{
              backgroundColor: 'var(--ide-bg-editor)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text-bright)',
            }}
          >
            <MathTex latex={item.tex} className="text-[12.5px]" />
          </button>
        ))}
      </div>

      {/* Live MathLive Word Equation Input Box */}
      <div className="flex items-center gap-2">
        <div
          ref={hostRef}
          className={`flex-1 min-w-0 rounded-[4px] border px-2.5 flex items-center ${compact ? 'min-h-[38px]' : 'min-h-[44px]'}`}
          style={{
            backgroundColor: 'var(--ide-bg-editor)',
            borderColor: 'var(--ide-border-focus)',
          }}
          aria-label={lang === 'ar' ? 'اكتب المعادلة (جرّب x^2 أو / للكسر)' : 'Type equation (try x^2 or / for fraction)'}
        />
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!convertedExpr.trim()}
          className="h-[38px] px-3 rounded-[4px] text-white text-[12px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
          style={{ backgroundColor: 'var(--ide-accent)' }}
          title={lang === 'ar' ? 'إدراج في الورقة (Enter)' : 'Insert into worksheet (Enter)'}
        >
          <CornerDownLeft size={14} />
          <span>{lang === 'ar' ? 'إدراج' : 'Insert'}</span>
        </button>
      </div>
    </div>
  );
};
