import React, { useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Sigma,
  Play,
  Highlighter,
  Type,
  Eraser,
  TrendingUp,
} from 'lucide-react';
import { AngleMode, EditorSettings, StyleSpan } from '../types/ide';
import { useI18n } from '../i18n';

interface FormatRibbonProps {
  settings: EditorSettings;
  onApplyStyle: (style: Partial<Omit<StyleSpan, 'from' | 'to'>>) => void;
  onClearFormatting: () => void;
  onAlignLine: (align: 'left' | 'center' | 'right') => void;
  onDirLine: (dir: 'ltr' | 'rtl') => void;
  onOpenSymbols: () => void;
  onOpenFormulaBuilder: () => void;
  onOpenPlotInsert?: () => void;
  onEvaluateAll: () => void;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
}

const TEXT_COLORS = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#a78bfa', '#f472b6', '#ffffff'];
const HIGHLIGHT_COLORS = [
  'rgba(250, 204, 21, 0.28)',
  'rgba(56, 189, 248, 0.28)',
  'rgba(74, 222, 128, 0.28)',
  'rgba(244, 114, 182, 0.28)',
  'rgba(167, 139, 250, 0.28)',
];

export const FormatRibbon: React.FC<FormatRibbonProps> = ({
  settings,
  onApplyStyle,
  onClearFormatting,
  onAlignLine,
  onDirLine,
  onOpenSymbols,
  onOpenFormulaBuilder,
  onOpenPlotInsert,
  onEvaluateAll,
  onUpdateSettings,
}) => {
  const { t, fd, lang } = useI18n();
  const [showColorMenu, setShowColorMenu] = useState<'text' | 'bg' | null>(null);

  const cycleAngle = () => {
    const order: AngleMode[] = ['deg', 'rad', 'grad'];
    const next = order[(order.indexOf(settings.angleMode) + 1) % order.length];
    onUpdateSettings({ angleMode: next });
  };

  return (
    <div
      className="h-[34px] shrink-0 flex items-center gap-1 px-2.5 overflow-x-auto thin-scroll border-b select-none text-[11.5px] relative"
      style={{
        backgroundColor: 'var(--ide-bg-sidebar)',
        borderColor: 'var(--ide-border-subtle)',
        color: 'var(--ide-text-primary)',
      }}
    >
      {/* Font size */}
      <div className="flex items-center gap-1 pe-2 border-e" style={{ borderColor: 'var(--ide-border)' }}>
        <select
          value={settings.fontSize}
          onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
          className="h-6 px-1.5 rounded-[3px] border bg-transparent text-[11.5px] outline-none cursor-pointer tabular-nums"
          style={{
            backgroundColor: 'var(--ide-bg-input)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text-primary)',
          }}
          aria-label={t('settings_fontSize')}
        >
          {[12, 13, 14, 15, 16, 18, 20, 22].map((sz) => (
            <option key={sz} value={sz}>
              {fd(sz)}px
            </option>
          ))}
        </select>
      </div>

      {/* Inline style buttons */}
      <div className="flex items-center gap-0.5 px-1.5 border-e" style={{ borderColor: 'var(--ide-border)' }}>
        <button
          type="button"
          onClick={() => onApplyStyle({ bold: true })}
          className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
          title={t('format_bold')}
          aria-label={t('format_bold')}
        >
          <Bold size={13} strokeWidth={2.3} />
        </button>
        <button
          type="button"
          onClick={() => onApplyStyle({ italic: true })}
          className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
          title={t('format_italic')}
          aria-label={t('format_italic')}
        >
          <Italic size={13} />
        </button>
        <button
          type="button"
          onClick={() => onApplyStyle({ underline: true })}
          className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
          title={t('format_underline')}
          aria-label={t('format_underline')}
        >
          <Underline size={13} />
        </button>
        <button
          type="button"
          onClick={() => onApplyStyle({ strike: true })}
          className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
          title={t('format_strike')}
          aria-label={t('format_strike')}
        >
          <Strikethrough size={13} />
        </button>

        {/* Text color picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowColorMenu(showColorMenu === 'text' ? null : 'text')}
            className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
            title={t('format_textColor')}
            aria-label={t('format_textColor')}
          >
            <Type size={13} />
          </button>
          {showColorMenu === 'text' && (
            <div
              className="fixed mt-1 p-2 rounded-[4px] border shadow-xl z-50 flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--ide-bg-dropdown)',
                borderColor: 'var(--ide-border)',
              }}
            >
              {TEXT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    onApplyStyle({ color: hex });
                    setShowColorMenu(null);
                  }}
                  className="w-5 h-5 rounded-sm border border-white/20 cursor-pointer"
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
            </div>
          )}
        </div>

        {/* Highlight picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowColorMenu(showColorMenu === 'bg' ? null : 'bg')}
            className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
            title={t('format_highlight')}
            aria-label={t('format_highlight')}
          >
            <Highlighter size={13} />
          </button>
          {showColorMenu === 'bg' && (
            <div
              className="fixed mt-1 p-2 rounded-[4px] border shadow-xl z-50 flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--ide-bg-dropdown)',
                borderColor: 'var(--ide-border)',
              }}
            >
              {HIGHLIGHT_COLORS.map((bg, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    onApplyStyle({ background: bg });
                    setShowColorMenu(null);
                  }}
                  className="w-5 h-5 rounded-sm border border-white/20 cursor-pointer"
                  style={{ backgroundColor: bg }}
                />
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClearFormatting}
          className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
          title={t('format_clear')}
          aria-label={t('format_clear')}
        >
          <Eraser size={13} />
        </button>
      </div>

      {/* Alignment & direction */}
      <div className="hidden md:flex items-center gap-0.5 px-1.5 border-e" style={{ borderColor: 'var(--ide-border)' }}>
        <button
          type="button"
          onClick={() => onAlignLine('left')}
          className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
          title={t('format_alignLeft')}
        >
          <AlignLeft size={13} />
        </button>
        <button
          type="button"
          onClick={() => onAlignLine('center')}
          className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
          title={t('format_alignCenter')}
        >
          <AlignCenter size={13} />
        </button>
        <button
          type="button"
          onClick={() => onAlignLine('right')}
          className="w-6 h-6 flex items-center justify-center rounded-[3px] hover:bg-white/10 cursor-pointer"
          title={t('format_alignRight')}
        >
          <AlignRight size={13} />
        </button>
        <button
          type="button"
          onClick={() => onDirLine('ltr')}
          className="px-1.5 h-6 rounded-[3px] hover:bg-white/10 cursor-pointer text-[10.5px] font-mono-code"
          title={t('format_dirLtr')}
        >
          LTR
        </button>
        <button
          type="button"
          onClick={() => onDirLine('rtl')}
          className="px-1.5 h-6 rounded-[3px] hover:bg-white/10 cursor-pointer text-[10.5px] font-mono-code"
          title={t('format_dirRtl')}
        >
          RTL
        </button>
      </div>

      {/* Math insert buttons */}
      <div className="flex items-center gap-1 px-1.5 border-e" style={{ borderColor: 'var(--ide-border)' }}>
        <button
          type="button"
          onClick={onOpenSymbols}
          className="flex items-center gap-1 px-2 h-6 rounded-[3px] hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
          title={t('insert_symbol')}
        >
          <Sigma size={13} style={{ color: 'var(--ide-accent)' }} />
          <span className="hidden sm:inline">{t('side_symbols')}</span>
        </button>
        <button
          type="button"
          onClick={onOpenFormulaBuilder}
          className="flex items-center gap-1 px-2 h-6 rounded-[3px] hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0 font-serif italic font-semibold"
          title={t('insert_formulaBuilder')}
          style={{ color: 'var(--ide-accent)', backgroundColor: 'var(--ide-accent-soft)' }}
        >
          <span>(x)</span>
          <span className="hidden lg:inline not-italic font-sans font-medium text-[11px]">{t('side_symbols')}</span>
        </button>
        {onOpenPlotInsert && (
          <button
            type="button"
            onClick={onOpenPlotInsert}
            className="flex items-center gap-1 px-2 h-6 rounded-[3px] hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0 font-medium border"
            title={lang === 'ar' ? 'إدراج رسم بياني أو شكل هندسي أو مصفوفة' : 'Insert Graph, Shape, Matrix, or 3D Object'}
            style={{ color: 'var(--ide-text-bright)', borderColor: 'var(--ide-border)' }}
          >
            <TrendingUp size={12} style={{ color: '#4ade80' }} />
            <span>{lang === 'ar' ? 'رسم / إدراج' : 'Graph / Plot'}</span>
          </button>
        )}
      </div>

      {/* Run / Auto-eval / Angle mode */}
      <div className="flex items-center gap-1.5 ms-auto shrink-0">
        <button
          type="button"
          onClick={cycleAngle}
          className="px-2 h-6 rounded-[3px] border text-[10.5px] font-mono-code font-semibold cursor-pointer whitespace-nowrap"
          style={{
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text-bright)',
          }}
          title={t('settings_angleMode')}
        >
          {settings.angleMode === 'deg'
            ? t('status_deg')
            : settings.angleMode === 'rad'
            ? t('status_rad')
            : t('status_grad')}
        </button>
        <button
          type="button"
          onClick={() => onUpdateSettings({ autoEvaluate: !settings.autoEvaluate })}
          className="px-2 h-6 rounded-[3px] text-[11px] cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: settings.autoEvaluate ? 'var(--ide-accent-soft)' : 'transparent',
            color: settings.autoEvaluate ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
          }}
          title={t('run_autoEval')}
        >
          {settings.autoEvaluate ? t('btn_auto') : t('btn_manual')}
        </button>
        <button
          type="button"
          onClick={onEvaluateAll}
          className="flex items-center gap-1 px-2.5 h-6 rounded-[3px] text-white text-[11.5px] font-medium cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: 'var(--ide-accent)' }}
          title={t('run_evalAll')}
        >
          <Play size={11} fill="currentColor" />
          <span>{t('btn_run')}</span>
        </button>
      </div>
    </div>
  );
};
