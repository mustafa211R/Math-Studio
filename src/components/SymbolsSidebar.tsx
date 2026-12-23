import React, { useMemo, useState } from 'react';
import { Search, Info, X, BookOpen } from 'lucide-react';
import { FORMULA_TEMPLATES, FUNCTION_REFERENCE, SYMBOL_CATEGORIES } from '../data/symbols';
import { MathTex } from './MathTex';
import { useI18n } from '../i18n';

interface SymbolsSidebarProps {
  onInsertText: (text: string, latexTemplate?: string) => void;
}

export const SymbolsSidebar: React.FC<SymbolsSidebarProps> = ({ onInsertText }) => {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'symbols' | 'functions' | 'templates'>('symbols');
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState(SYMBOL_CATEGORIES[0].id);
  const [selectedFunction, setSelectedFunction] = useState<(typeof FUNCTION_REFERENCE)[number] | null>(null);

  const filteredSymbols = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return SYMBOL_CATEGORIES.flatMap((c) => c.items).filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.nameEn.toLowerCase().includes(q) ||
          item.nameAr.includes(q) ||
          item.insert.toLowerCase().includes(q)
      );
    }
    return SYMBOL_CATEGORIES.find((c) => c.id === activeCategory)?.items ?? [];
  }, [query, activeCategory]);

  const filteredFunctions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FUNCTION_REFERENCE;
    return FUNCTION_REFERENCE.filter(
      (f) =>
        f.syntax.toLowerCase().includes(q) ||
        f.descEn.toLowerCase().includes(q) ||
        f.descAr.includes(q)
    );
  }, [query]);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FORMULA_TEMPLATES;
    return FORMULA_TEMPLATES.filter(
      (tpl) =>
        tpl.titleEn.toLowerCase().includes(q) ||
        tpl.titleAr.includes(q) ||
        tpl.category.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div
      className="h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-sidebar)', color: 'var(--ide-text-primary)' }}
    >
      <div className="h-9 shrink-0 flex items-center px-4 text-[11px] font-semibold tracking-wider uppercase">
        <span style={{ color: 'var(--ide-text-muted)' }}>{t('side_symbols')}</span>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 px-2.5 pb-2">
        {(
          [
            ['symbols', lang === 'ar' ? 'الرموز' : 'Symbols'],
            ['functions', lang === 'ar' ? 'الدوال' : 'Functions'],
            ['templates', lang === 'ar' ? 'القوالب' : 'Templates'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className="flex-1 py-1 text-[11px] font-medium rounded-[3px] cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === id ? 'var(--ide-accent)' : 'var(--ide-bg-hover)',
              color: tab === id ? '#ffffff' : 'var(--ide-text-primary)',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="px-2.5 pb-2">
        <div
          className="flex items-center gap-1.5 h-7 px-2 rounded-[3px] border"
          style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }}
        >
          <Search size={12} style={{ color: 'var(--ide-text-muted)' }} className="shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('symbolSearchPlaceholder')}
            className="flex-1 min-w-0 bg-transparent text-[12px] outline-none"
            style={{ color: 'var(--ide-text-bright)' }}
          />
        </div>
      </div>

      {tab === 'symbols' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {!query && (
            <div className="flex flex-wrap gap-1 px-2.5 pb-2">
              {SYMBOL_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className="px-2 py-0.5 text-[10.5px] rounded-[3px] cursor-pointer border"
                  style={{
                    backgroundColor: activeCategory === cat.id ? 'var(--ide-accent-soft)' : 'transparent',
                    borderColor: activeCategory === cat.id ? 'var(--ide-border-focus)' : 'var(--ide-border)',
                    color: activeCategory === cat.id ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                  }}
                >
                  {lang === 'ar' ? cat.labelAr : cat.labelEn}
                </button>
              ))}
            </div>
          )}
          <div className="flex-1 overflow-y-auto thin-scroll px-2.5 pb-3">
            {/* Render actual textbook mathematical expressions as a clean vertical list — NOT a box grid */}
            <div className="flex flex-col divide-y" style={{ borderColor: 'var(--ide-border-subtle)' }}>
              {filteredSymbols.map((sym, idx) => (
                <button
                  key={`${sym.label}-${idx}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onInsertText(sym.insert, sym.latexTemplate)}
                  title={lang === 'ar' ? sym.nameAr : sym.nameEn}
                  className="w-full min-h-[38px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] cursor-pointer hover:bg-white/6 transition-colors text-start"
                  style={{ color: 'var(--ide-text-bright)' }}
                >
                  <span className="math-ltr text-[14px] flex items-center min-w-0 overflow-hidden shrink-0">
                    <MathTex latex={sym.tex} />
                  </span>
                  <span
                    className="text-[11px] truncate text-end"
                    style={{ color: 'var(--ide-text-muted)' }}
                  >
                    {lang === 'ar' ? sym.nameAr : sym.nameEn}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'functions' && (
        <div className="flex-1 overflow-y-auto thin-scroll px-2.5 pb-3 flex flex-col gap-1.5">
          {filteredFunctions.map((fn) => (
            <div
              key={fn.syntax}
              className="w-full flex items-stretch gap-1 rounded-[4px] border"
              style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsertText(fn.example)}
                className="flex-1 min-w-0 text-start p-2 rounded-[4px] cursor-pointer hover:bg-white/5 transition-colors"
                title={lang === 'ar' ? fn.descAr : fn.descEn}
              >
                <div className="font-mono-code text-[12px] font-semibold math-ltr" style={{ color: 'var(--ide-accent)' }}>
                  {fn.syntax}
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--ide-text-muted)' }}>
                  {lang === 'ar' ? fn.descAr : fn.descEn}
                </div>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSelectedFunction(fn)}
                className="self-center shrink-0 m-1.5 p-1.5 rounded-full cursor-pointer hover:bg-white/10"
                style={{ color: 'var(--ide-info)' }}
                title={lang === 'ar' ? 'شرح الدالة ومثال رياضي' : 'Function explanation and mathematical example'}
                aria-label={lang === 'ar' ? 'معلومات الدالة' : 'Function information'}
              >
                <Info size={16} strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'templates' && (
        <div className="flex-1 overflow-y-auto thin-scroll px-2.5 pb-3 flex flex-col gap-2">
          {filteredTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onInsertText(`\n${tpl.snippet}`)}
              className="w-full text-start p-2.5 rounded-[4px] border cursor-pointer hover:border-[#007fd4] transition-colors"
              style={{
                backgroundColor: 'var(--ide-bg-editor)',
                borderColor: 'var(--ide-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
                  {lang === 'ar' ? tpl.titleAr : tpl.titleEn}
                </span>
                <span className="text-[10px]" style={{ color: 'var(--ide-text-muted)' }}>
                  {tpl.category}
                </span>
              </div>
              <pre
                className="mt-1.5 text-[10.5px] font-mono-code math-ltr overflow-hidden text-ellipsis whitespace-pre opacity-75"
                style={{ color: 'var(--ide-text-primary)' }}
              >
                {tpl.snippet.trim().split('\n').slice(0, 3).join('\n')}
              </pre>
            </button>
          ))}
        </div>
      )}

      {selectedFunction && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/55"
          role="dialog"
          aria-modal="true"
          aria-label={selectedFunction.syntax}
          onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedFunction(null); }}
        >
          <div
            className="w-full max-w-[460px] max-h-[82dvh] overflow-y-auto rounded-xl border shadow-2xl p-4 flex flex-col gap-3"
            style={{ backgroundColor: 'var(--ide-bg-sidebar)', borderColor: 'var(--ide-border)', color: 'var(--ide-text-primary)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
                  <BookOpen size={16} style={{ color: 'var(--ide-accent)' }} />
                  {lang === 'ar' ? 'شرح الدالة الرياضية' : 'Mathematical function reference'}
                </div>
                <div className="mt-1 font-mono-code math-ltr text-[12px]" style={{ color: 'var(--ide-accent)' }}>{selectedFunction.syntax}</div>
              </div>
              <button type="button" onClick={() => setSelectedFunction(null)} className="p-1.5 rounded-md hover:bg-white/10" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p className="text-[12px] leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
              {lang === 'ar' ? selectedFunction.descAr : selectedFunction.descEn}
            </p>
            <div className="rounded-lg border p-3 flex flex-col gap-2" style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}>
              <div className="text-[10px] uppercase font-semibold tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>
                {lang === 'ar' ? 'مثال رياضي' : 'Mathematical example'}
              </div>
              {selectedFunction.mathExample ? (
                <div className="text-center py-2"><MathTex latex={selectedFunction.mathExample} display /></div>
              ) : <MathTex latex={selectedFunction.syntax} display />}
              <div className="text-[10px] uppercase font-semibold tracking-wide pt-1" style={{ color: 'var(--ide-text-muted)' }}>
                {lang === 'ar' ? 'طريقة الاستخدام في Math Studio' : 'Math Studio usage'}
              </div>
              <pre className="math-ltr whitespace-pre-wrap break-words text-[12px] font-mono-code rounded-md p-2" style={{ backgroundColor: 'var(--ide-bg-input)', color: 'var(--ide-text-bright)' }}>
                {selectedFunction.usage ?? selectedFunction.example}
              </pre>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { onInsertText(selectedFunction.example); setSelectedFunction(null); }} className="px-3 py-2 rounded-md text-[12px] font-semibold" style={{ backgroundColor: 'var(--ide-accent)', color: '#fff' }}>
                {lang === 'ar' ? 'إدراج المثال' : 'Insert example'}
              </button>
              <button type="button" onClick={() => setSelectedFunction(null)} className="px-3 py-2 rounded-md text-[12px] border" style={{ borderColor: 'var(--ide-border)' }}>
                {lang === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
