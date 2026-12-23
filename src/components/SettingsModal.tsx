import React from 'react';
import { X, RotateCcw } from 'lucide-react';
import {
  AngleMode,
  DigitStyle,
  EditorSettings,
  EditorTextStyle,
  NumberFormat,
  ThemeId,
  UiLanguage,
} from '../types/ide';
import { THEME_METADATA } from '../utils/codeMirrorTheme';
import { useI18n } from '../i18n';

interface SettingsModalProps {
  settings: EditorSettings;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onResetWorkspace: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdateSettings,
  onResetWorkspace,
  onClose,
}) => {
  const { t, fd } = useI18n();
  const themes = Object.keys(THEME_METADATA) as ThemeId[];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('settings_title')}
    >
      <div
        className="w-full max-w-[580px] max-h-[86vh] flex flex-col rounded-[8px] border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-bg-sidebar)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-11 shrink-0 flex items-center justify-between px-5 border-b"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <h2 className="text-[14px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
            {t('settings_title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[3px] hover:bg-white/10 cursor-pointer"
            aria-label={t('btn_close')}
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4 text-[13px]">
          {/* Language */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium" style={{ color: 'var(--ide-text-bright)' }}>{t('settings_language')}</div>
              <div className="text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>{t('settings_languageDesc')}</div>
            </div>
            <select
              value={settings.language}
              onChange={(e) => onUpdateSettings({ language: e.target.value as UiLanguage })}
              className="h-8 px-2.5 rounded-[3px] border text-[12.5px] outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--ide-bg-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text-bright)',
              }}
            >
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </select>
          </div>

          {/* Editor text style */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium" style={{ color: 'var(--ide-text-bright)' }}>{t('settings_editorTextStyle')}</div>
              <div className="text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>{t('settings_editorTextStyleDesc')}</div>
            </div>
            <select
              value={settings.editorTextStyle}
              onChange={(e) => onUpdateSettings({ editorTextStyle: e.target.value as EditorTextStyle })}
              className="h-8 px-2.5 rounded-[3px] border text-[12.5px] outline-none cursor-pointer"
              style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)', color: 'var(--ide-text-bright)' }}
            >
              <option value="mathematical">{t('settings_styleMathematical')}</option>
              <option value="programming">{t('settings_styleProgramming')}</option>
            </select>
          </div>

          {/* Digit style */}
          <div className="flex items-center justify-between gap-4">
            <div className="font-medium" style={{ color: 'var(--ide-text-bright)' }}>{t('settings_digitStyle')}</div>
            <select
              value={settings.digitStyle}
              onChange={(e) => onUpdateSettings({ digitStyle: e.target.value as DigitStyle })}
              className="h-8 px-2.5 rounded-[3px] border text-[12.5px] outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--ide-bg-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text-bright)',
              }}
            >
              <option value="western">{t('settings_digitsWestern')}</option>
              <option value="eastern-arabic">{t('settings_digitsEastern')}</option>
            </select>
          </div>

          {/* Theme */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-medium" style={{ color: 'var(--ide-text-bright)' }}>{t('settings_theme')}</div>
              <div className="text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>{t('settings_themeDesc')}</div>
            </div>
            <select
              value={settings.theme}
              onChange={(e) => onUpdateSettings({ theme: e.target.value as ThemeId })}
              className="h-8 px-2.5 rounded-[3px] border text-[12.5px] outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--ide-bg-input)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text-bright)',
              }}
            >
              {themes.map((id) => (
                <option key={id} value={id}>
                  {THEME_METADATA[id].name}
                </option>
              ))}
            </select>
          </div>

          {/* Angle Mode */}
          <div className="flex items-center justify-between gap-4">
            <div className="font-medium" style={{ color: 'var(--ide-text-bright)' }}>{t('settings_angleMode')}</div>
            <div className="flex items-center gap-1 p-0.5 rounded-[4px] border" style={{ borderColor: 'var(--ide-border)' }}>
              {(['deg', 'rad', 'grad'] as AngleMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateSettings({ angleMode: m })}
                  className="px-3 py-1 rounded-[3px] text-[12px] cursor-pointer"
                  style={{
                    backgroundColor: settings.angleMode === m ? 'var(--ide-accent)' : 'transparent',
                    color: settings.angleMode === m ? '#ffffff' : 'var(--ide-text-primary)',
                  }}
                >
                  {m === 'deg' ? t('status_deg') : m === 'rad' ? t('status_rad') : t('status_grad')}
                </button>
              ))}
            </div>
          </div>

          {/* Number Format */}
          <div className="flex items-center justify-between gap-4">
            <div className="font-medium" style={{ color: 'var(--ide-text-bright)' }}>{t('settings_numberFormat')}</div>
            <select
              value={settings.numberFormat}
              onChange={(e) => onUpdateSettings({ numberFormat: e.target.value as NumberFormat })}
              className="h-8 px-2.5 rounded-[3px] border text-[12.5px] outline-none cursor-pointer"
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
          </div>

          {/* Precision & Font Size */}
          <div className="flex items-center justify-between gap-4">
            <div className="font-medium" style={{ color: 'var(--ide-text-bright)' }}>{t('settings_fontSize')}</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ fontSize: Math.max(11, settings.fontSize - 1) })}
                className="w-7 h-7 rounded-[3px] border cursor-pointer hover:bg-white/10"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                -
              </button>
              <span className="w-9 text-center font-mono-code tabular-nums">{fd(settings.fontSize)}</span>
              <button
                type="button"
                onClick={() => onUpdateSettings({ fontSize: Math.min(24, settings.fontSize + 1) })}
                className="w-7 h-7 rounded-[3px] border cursor-pointer hover:bg-white/10"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                +
              </button>
            </div>
          </div>

          {/* Toggles */}
          <div className="border-t pt-3 flex flex-col gap-2.5" style={{ borderColor: 'var(--ide-border)' }}>
            {(
              [
                ['autoEvaluate', t('settings_autoEval')],
                ['showInlineResults', t('settings_inlineResults')],
                ['showStepExplanations', t('settings_stepExplanations')],
                ['showRibbon', t('format_ribbonToggle')],
                ['wordWrap', t('settings_wordWrap')],
                ['lineNumbers', t('settings_lineNumbers')],
                ['minimap', t('settings_minimap')],
                ['fontLigatures', t('settings_ligatures')],
                ['autoSave', t('settings_autoSave')],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="font-medium" style={{ color: 'var(--ide-text-primary)' }}>{label}</span>
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) => onUpdateSettings({ [key]: e.target.checked })}
                  className="w-4 h-4 accent-[#007acc] cursor-pointer"
                />
              </label>
            ))}
          </div>

          {/* Reset */}
          <div className="border-t pt-3 flex items-center justify-between gap-4" style={{ borderColor: 'var(--ide-border)' }}>
            <div>
              <div className="font-medium" style={{ color: 'var(--ide-text-bright)' }}>{t('settings_resetTitle')}</div>
              <div className="text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>{t('settings_resetDesc')}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                onResetWorkspace();
                onClose();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] border text-[12px] cursor-pointer hover:bg-[#cd3131] hover:text-white hover:border-transparent transition-colors"
              style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-danger)' }}
            >
              <RotateCcw size={13} />
              {t('btn_reset')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
