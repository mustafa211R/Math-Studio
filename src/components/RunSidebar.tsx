import React from 'react';
import { Play, Eye, Printer, FileCode2, Download, LineChart } from 'lucide-react';
import { AngleMode, EditorSettings, NumberFormat } from '../types/ide';
import { useI18n } from '../i18n';
import { MS_JS_BRIDGE_POLICY } from '../data/javascriptBridgeManifest';

interface RunSidebarProps {
  settings: EditorSettings;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onEvaluateAll: () => void;
  onOpenPreview: () => void;
  onOpenGraph: () => void;
  onOpenSteps: () => void;
  onExportPdf: () => void;
  onExportLatex: () => void;
  onDownloadZip: () => void;
}

export const RunSidebar: React.FC<RunSidebarProps> = ({
  settings,
  onUpdateSettings,
  onEvaluateAll,
  onOpenPreview,
  onOpenGraph,
  onOpenSteps,
  onExportPdf,
  onExportLatex,
  onDownloadZip,
}) => {
  const { t, fd } = useI18n();

  return (
    <div
      className="h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-sidebar)', color: 'var(--ide-text-primary)' }}
    >
      <div className="h-9 shrink-0 flex items-center px-4 text-[11px] font-semibold tracking-wider uppercase">
        <span style={{ color: 'var(--ide-text-muted)' }}>{t('side_solve')}</span>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll px-3 pb-4 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={onEvaluateAll}
            className="w-full h-8 flex items-center justify-center gap-2 rounded-[4px] text-[12px] font-medium text-white cursor-pointer"
            style={{ backgroundColor: 'var(--ide-accent)' }}
          >
            <Play size={13} fill="currentColor" />
            {t('run_evalAll')}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onOpenSteps}
              className="h-7 flex items-center justify-center rounded-[3px] border text-[11.5px] cursor-pointer hover:bg-white/5"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              {t('tab_steps')}
            </button>
            <button
              type="button"
              onClick={onOpenGraph}
              className="h-7 flex items-center justify-center gap-1 rounded-[3px] border text-[11.5px] cursor-pointer hover:bg-white/5"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              <LineChart size={12} />
              {t('tab_graph')}
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenPreview}
            className="w-full h-7 flex items-center justify-center gap-1.5 rounded-[3px] border text-[11.5px] cursor-pointer hover:bg-white/5"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <Eye size={13} />
            {t('view_showPreview')}
          </button>
        </div>

        {/* Angle mode */}
        <section className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>
            {t('settings_angleMode')}
          </span>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[4px] border" style={{ borderColor: 'var(--ide-border)' }}>
            {(['deg', 'rad', 'grad'] as AngleMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateSettings({ angleMode: mode })}
                className="py-1 rounded-[3px] text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: settings.angleMode === mode ? 'var(--ide-accent)' : 'transparent',
                  color: settings.angleMode === mode ? '#ffffff' : 'var(--ide-text-primary)',
                }}
              >
                {mode === 'deg' ? t('status_deg') : mode === 'rad' ? t('status_rad') : t('status_grad')}
              </button>
            ))}
          </div>
        </section>

        {/* Precision */}
        <section className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>
              {t('settings_precision')}
            </span>
            <span className="font-mono-code tabular-nums">{fd(settings.precision)}</span>
          </div>
          <input
            type="range"
            min={2}
            max={12}
            value={settings.precision}
            onChange={(e) => onUpdateSettings({ precision: Number(e.target.value) })}
            className="w-full accent-[#007acc] cursor-pointer"
          />
        </section>

        {/* Number format */}
        <section className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>
            {t('settings_numberFormat')}
          </span>
          <select
            value={settings.numberFormat}
            onChange={(e) => onUpdateSettings({ numberFormat: e.target.value as NumberFormat })}
            className="h-8 px-2 rounded-[3px] border text-[12px] outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--ide-bg-input)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text-bright)',
            }}
          >
            <option value="auto">{t('tools_fmtAuto')}</option>
            <option value="fraction">{t('tools_fmtFraction')}</option>
            <option value="decimal">{t('tools_fmtDecimal')}</option>
            <option value="scientific">{t('tools_fmtScientific')}</option>
          </select>
        </section>

        {/* One-way JavaScript bridge information */}
        <section className="flex flex-col gap-1 rounded-[4px] border p-2" style={{ borderColor: 'var(--ide-border-subtle)' }}>
          <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>
            {t('js_bridge_policy_title')}
          </span>
          <p className="text-[10.5px] leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
            {t(MS_JS_BRIDGE_POLICY === 'strict-manifest' ? 'js_bridge_policy_note_strict' : 'js_bridge_policy_note')}
          </p>
        </section>

        {/* Export actions */}
        <section className="flex flex-col gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
          <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ide-text-muted)' }}>
            Export
          </span>
          <button
            type="button"
            onClick={onExportPdf}
            className="h-7 flex items-center gap-2 px-2.5 rounded-[3px] border text-[12px] cursor-pointer hover:bg-white/5"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <Printer size={13} />
            <span>{t('btn_exportPdf')}</span>
          </button>
          <button
            type="button"
            onClick={onExportLatex}
            className="h-7 flex items-center gap-2 px-2.5 rounded-[3px] border text-[12px] cursor-pointer hover:bg-white/5"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <FileCode2 size={13} />
            <span>{t('btn_exportLatex')}</span>
          </button>
          <button
            type="button"
            onClick={onDownloadZip}
            className="h-7 flex items-center gap-2 px-2.5 rounded-[3px] border text-[12px] cursor-pointer hover:bg-white/5"
            style={{ borderColor: 'var(--ide-border)' }}
          >
            <Download size={13} />
            <span>{t('btn_exportZip')}</span>
          </button>
        </section>
      </div>
    </div>
  );
};
