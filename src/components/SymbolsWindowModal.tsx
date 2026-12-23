import React, { useMemo, useState } from 'react';
import { X, Search, Pin, Info, BookOpen } from 'lucide-react';
import { FUNCTION_REFERENCE, SYMBOL_CATEGORIES } from '../data/symbols';
import { MathTex } from './MathTex';
import { useI18n } from '../i18n';

interface SymbolsWindowModalProps {
  onInsert: (expr: string, latexTemplate?: string) => void;
  onClose: () => void;
}

/**
 * Single unified (x) Symbols & Equations Window.
 * NO separate insertion field: clicking any symbol/equation inserts it directly
 * into the main editor where it can be edited live (numerators, denominators, exponents, etc.).
 */
export const SymbolsWindowModal: React.FC<SymbolsWindowModalProps> = ({
  onInsert,
  onClose,
}) => {
  const { lang } = useI18n();
  const [activeCat, setActiveCat] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [pinned, setPinned] = useState(true);
  const [selectedFunction, setSelectedFunction] = useState<(typeof FUNCTION_REFERENCE)[number] | null>(null);

  const visibleGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base =
      activeCat === 'all'
        ? SYMBOL_CATEGORIES
        : activeCat === 'functions'
          ? []
          : SYMBOL_CATEGORIES.filter((c) => c.id === activeCat);
    if (!q) return base;
    return base
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.nameEn.toLowerCase().includes(q) ||
            item.nameAr.includes(q) ||
            item.label.toLowerCase().includes(q) ||
            item.insert.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [activeCat, query]);

  const visibleFunctions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FUNCTION_REFERENCE;
    return FUNCTION_REFERENCE.filter((fn) =>
      fn.syntax.toLowerCase().includes(q) || fn.descEn.toLowerCase().includes(q) || fn.descAr.includes(q)
    );
  }, [query]);

  const handleSelect = (insert: string, latexTemplate?: string) => {
    onInsert(insert, latexTemplate);
    if (!pinned) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'نافذة الرموز والمعادلات (x)' : 'Symbols & Equations Window (x)'}
    >
      <div
        className="symbols-window-modal w-full max-w-[860px] max-h-[82vh] rounded-[8px] border shadow-2xl overflow-hidden flex flex-col"
        style={{
          backgroundColor: 'var(--ide-bg-sidebar)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="h-11 shrink-0 flex items-center justify-between gap-3 px-4 border-b"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="px-2 py-0.5 rounded-[4px] font-serif italic font-semibold text-[13px]"
              style={{ backgroundColor: 'var(--ide-accent-soft)', color: 'var(--ide-accent)' }}
            >
              (x)
            </span>
            <h2 className="text-[13.5px] font-semibold truncate" style={{ color: 'var(--ide-text-bright)' }}>
              {lang === 'ar'
                ? 'جميع الرموز والمعادلات (اضغط للإدراج المباشر في المحرر)'
                : 'All Symbols & Equations (Click to insert directly into editor)'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              className="flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] border cursor-pointer"
              style={{
                backgroundColor: pinned ? 'var(--ide-accent-soft)' : 'transparent',
                borderColor: pinned ? 'var(--ide-border-focus)' : 'var(--ide-border)',
                color: pinned ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
              }}
              title={lang === 'ar' ? 'إبقاء النافذة مفتوحة بعد الإدراج' : 'Keep window open after inserting'}
            >
              <Pin size={12} />
              <span>{lang === 'ar' ? (pinned ? 'مثبتة' : 'إغلاق تلقائي') : pinned ? 'Pinned' : 'Auto-close'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
              aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Filter bar (search + category tabs) */}
        <div
          className="shrink-0 px-4 py-2.5 border-b flex flex-col gap-2"
          style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-tab-bar)' }}
        >
          <div
            className="flex items-center gap-2 h-8 px-2.5 rounded-[4px] border"
            style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }}
          >
            <Search size={13} style={{ color: 'var(--ide-text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'ابحث عن رمز أو معادلة (كسر، جذر، تكامل، فيزياء، كيمياء...)'
                  : 'Filter symbols (fraction, root, integral, physics, chemistry...)'
              }
              className="flex-1 bg-transparent text-[12.5px] outline-none"
              style={{ color: 'var(--ide-text-bright)' }}
            />
          </div>

          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setActiveCat('all')}
              className="px-2.5 py-1 rounded-[4px] text-[11.5px] font-medium cursor-pointer border transition-colors"
              style={{
                backgroundColor: activeCat === 'all' ? 'var(--ide-accent)' : 'var(--ide-bg-editor)',
                borderColor: activeCat === 'all' ? 'var(--ide-accent)' : 'var(--ide-border)',
                color: activeCat === 'all' ? '#ffffff' : 'var(--ide-text-primary)',
              }}
            >
              {lang === 'ar' ? 'الكل' : 'All'}
            </button>
            <button
              type="button"
              onClick={() => setActiveCat('functions')}
              className="px-2.5 py-1 rounded-[4px] text-[11.5px] font-medium cursor-pointer border transition-colors"
              style={{
                backgroundColor: activeCat === 'functions' ? 'var(--ide-accent)' : 'var(--ide-bg-editor)',
                borderColor: activeCat === 'functions' ? 'var(--ide-accent)' : 'var(--ide-border)',
                color: activeCat === 'functions' ? '#ffffff' : 'var(--ide-text-primary)',
              }}
            >
              {lang === 'ar' ? 'الدوال الرياضية' : 'Math Functions'}
            </button>
            {SYMBOL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCat(cat.id)}
                className="px-2.5 py-1 rounded-[4px] text-[11.5px] font-medium cursor-pointer border transition-colors"
                style={{
                  backgroundColor: activeCat === cat.id ? 'var(--ide-accent)' : 'var(--ide-bg-editor)',
                  borderColor: activeCat === cat.id ? 'var(--ide-accent)' : 'var(--ide-border)',
                  color: activeCat === cat.id ? '#ffffff' : 'var(--ide-text-primary)',
                }}
              >
                {lang === 'ar' ? cat.labelAr : cat.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Symbols grid — NO separate insertion field */}
        <div className="flex-1 overflow-y-auto thin-scroll p-4 flex flex-col gap-5">
          {(activeCat === 'functions' || (activeCat === 'all' && Boolean(query.trim()))) && (
            <section className="flex flex-col gap-2">
              <h3 className="text-[11.5px] font-semibold uppercase tracking-wide pb-1 border-b" style={{ color: 'var(--ide-accent)', borderColor: 'var(--ide-border-subtle)' }}>
                {lang === 'ar' ? 'الدوال الرياضية' : 'Mathematical Functions'}
              </h3>
              <div className="flex flex-col gap-1.5">
                {visibleFunctions.map((fn) => (
                  <div key={fn.syntax} className="flex items-stretch gap-1 rounded-[5px] border" style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}>
                    <button type="button" onClick={() => handleSelect(fn.example)} className="flex-1 min-w-0 text-start p-2.5 hover:bg-white/5 rounded-[5px]">
                      <div className="font-mono-code math-ltr text-[12px] font-semibold" style={{ color: 'var(--ide-accent)' }}>{fn.syntax}</div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--ide-text-muted)' }}>{lang === 'ar' ? fn.descAr : fn.descEn}</div>
                    </button>
                    <button type="button" onClick={() => setSelectedFunction(fn)} className="self-center shrink-0 p-2 m-1 rounded-full hover:bg-white/10" style={{ color: 'var(--ide-info)' }} title={lang === 'ar' ? 'شرح الدالة ومثال رياضي' : 'Function help'} aria-label="Function information">
                      <Info size={17} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
          {visibleGroups.map((group) => (
            <section key={group.id} className="flex flex-col gap-2">
              <h3
                className="text-[11.5px] font-semibold uppercase tracking-wide pb-1 border-b"
                style={{ color: 'var(--ide-accent)', borderColor: 'var(--ide-border-subtle)' }}
              >
                {lang === 'ar' ? group.labelAr : group.labelEn}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {group.items.map((item, idx) => (
                  <button
                    key={`${group.id}-${item.label}-${idx}`}
                    type="button"
                    onClick={() => handleSelect(item.insert, item.latexTemplate)}
                    title={lang === 'ar' ? item.nameAr : item.nameEn}
                    className="group min-h-[58px] px-2.5 py-2 flex flex-col items-center justify-center gap-1 rounded-[5px] border cursor-pointer hover:border-[#007fd4] transition-all overflow-hidden"
                    style={{
                      backgroundColor: 'var(--ide-bg-editor)',
                      borderColor: 'var(--ide-border)',
                      color: 'var(--ide-text-bright)',
                    }}
                  >
                    <div className="math-ltr text-[14.5px] flex items-center justify-center max-w-full overflow-hidden">
                      {item.tex ? (
                        <MathTex latex={item.tex} />
                      ) : (
                        <span className="font-medium">{item.label}</span>
                      )}
                    </div>
                    <span
                      className="text-[10.5px] leading-tight text-center truncate max-w-full"
                      style={{ color: 'var(--ide-text-muted)' }}
                    >
                      {lang === 'ar' ? item.nameAr : item.nameEn}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      {selectedFunction && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedFunction(null); }}>
          <div className="w-full max-w-[440px] max-h-[80dvh] overflow-y-auto rounded-xl border shadow-2xl p-4 flex flex-col gap-3" style={{ backgroundColor: 'var(--ide-bg-sidebar)', borderColor: 'var(--ide-border)', color: 'var(--ide-text-primary)' }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}><BookOpen size={16} style={{ color: 'var(--ide-accent)' }} />{lang === 'ar' ? 'شرح الدالة الرياضية' : 'Mathematical function reference'}</div>
                <div className="mt-1 font-mono-code math-ltr text-[12px]" style={{ color: 'var(--ide-accent)' }}>{selectedFunction.syntax}</div>
              </div>
              <button type="button" onClick={() => setSelectedFunction(null)} className="p-1.5 rounded-md hover:bg-white/10" aria-label="Close"><X size={16} /></button>
            </div>
            <p className="text-[12px] leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>{lang === 'ar' ? selectedFunction.descAr : selectedFunction.descEn}</p>
            <div className="rounded-lg border p-3 flex flex-col gap-2" style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}>
              <div className="text-[10px] uppercase font-semibold tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>{lang === 'ar' ? 'مثال رياضي' : 'Mathematical example'}</div>
              {selectedFunction.mathExample ? <div className="text-center py-2"><MathTex latex={selectedFunction.mathExample} display /></div> : <MathTex latex={selectedFunction.syntax} display />}
              <div className="text-[10px] uppercase font-semibold tracking-wide pt-1" style={{ color: 'var(--ide-text-muted)' }}>{lang === 'ar' ? 'طريقة الاستخدام' : 'Usage'}</div>
              <pre className="math-ltr whitespace-pre-wrap break-words text-[12px] font-mono-code rounded-md p-2" style={{ backgroundColor: 'var(--ide-bg-input)', color: 'var(--ide-text-bright)' }}>{selectedFunction.usage ?? selectedFunction.example}</pre>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { handleSelect(selectedFunction.example); setSelectedFunction(null); }} className="px-3 py-2 rounded-md text-[12px] font-semibold" style={{ backgroundColor: 'var(--ide-accent)', color: '#fff' }}>{lang === 'ar' ? 'إدراج المثال' : 'Insert example'}</button>
              <button type="button" onClick={() => setSelectedFunction(null)} className="px-3 py-2 rounded-md text-[12px] border" style={{ borderColor: 'var(--ide-border)' }}>{lang === 'ar' ? 'إغلاق' : 'Close'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
