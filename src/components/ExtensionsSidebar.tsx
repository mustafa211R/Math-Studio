import React from 'react';
import { Check } from 'lucide-react';
import { EditorSettings, ThemeId } from '../types/ide';
import { THEME_METADATA } from '../utils/codeMirrorTheme';
import { useI18n } from '../i18n';

interface ExtensionsSidebarProps {
  settings: EditorSettings;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
}

export const ExtensionsSidebar: React.FC<ExtensionsSidebarProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const { t, lang } = useI18n();
  const themeIds = Object.keys(THEME_METADATA) as ThemeId[];

  const toggleItems: { key: keyof EditorSettings; label: string; descEn: string; descAr: string }[] = [
    { key: 'autoEvaluate', label: t('settings_autoEval'), descEn: 'Recompute equations automatically as you type.', descAr: 'إعادة حساب المعادلات تلقائيًا أثناء الكتابة.' },
    { key: 'showInlineResults', label: t('settings_inlineResults'), descEn: 'Display live computed values beside each line.', descAr: 'إظهار الناتج مباشرة بجانب كل سطر.' },
    { key: 'showStepExplanations', label: t('settings_stepExplanations'), descEn: 'Show human-readable rule prose for each step.', descAr: 'عرض شرح نصي لكل خطوة حل.' },
    { key: 'showRibbon', label: t('format_ribbonToggle'), descEn: 'Display Word-like formatting ribbon under menus.', descAr: 'إظهار شريط التنسيق أسفل القوائم.' },
    { key: 'minimap', label: t('settings_minimap'), descEn: 'Overview strip along the editor edge.', descAr: 'خريطة مصغرة على جانب المحرر.' },
    { key: 'wordWrap', label: t('settings_wordWrap'), descEn: 'Wrap long equations and notes.', descAr: 'التفاف الأسطر الطويلة تلقائيًا.' },
    { key: 'lineNumbers', label: t('settings_lineNumbers'), descEn: 'Display gutter line numbers.', descAr: 'إظهار أرقام الأسطر.' },
    { key: 'fontLigatures', label: t('settings_ligatures'), descEn: 'Enable JetBrains Mono ligatures.', descAr: 'تفعيل ربط الرموز.' },
  ];

  return (
    <div
      className="h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-sidebar)', color: 'var(--ide-text-primary)' }}
    >
      <div className="h-9 shrink-0 flex items-center px-4 text-[11px] font-semibold tracking-wider uppercase">
        <span style={{ color: 'var(--ide-text-muted)' }}>{t('side_packs')}</span>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll px-3 pb-4 flex flex-col gap-5">
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wide mb-2 px-1" style={{ color: 'var(--ide-text-muted)' }}>
            {t('settings_theme')}
          </h3>
          <div className="flex flex-col gap-1.5">
            {themeIds.map((id) => {
              const meta = THEME_METADATA[id];
              const active = settings.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: id })}
                  className="w-full text-start p-2.5 rounded-[5px] border cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--ide-accent-soft)' : 'var(--ide-bg-editor)',
                    borderColor: active ? 'var(--ide-border-focus)' : 'var(--ide-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[12.5px] font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
                      {meta.name}
                    </span>
                    {active && <Check size={14} style={{ color: 'var(--ide-accent)' }} />}
                  </div>
                  <div className="flex items-center gap-1 mt-1.5">
                    {meta.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-4 h-2.5 rounded-[1px] border border-white/10"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <span className="ms-auto text-[10.5px]" style={{ color: 'var(--ide-text-muted)' }}>
                      {meta.kind}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wide mb-2 px-1" style={{ color: 'var(--ide-text-muted)' }}>
            {lang === 'ar' ? 'خيارات المحرر' : 'Workbench Features'}
          </h3>
          <div className="flex flex-col divide-y" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            {toggleItems.map((item) => {
              const enabled = Boolean(settings[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onUpdateSettings({ [item.key]: !enabled } as Partial<EditorSettings>)}
                  className="flex items-start justify-between gap-3 py-2.5 px-1 text-start cursor-pointer hover:bg-white/5"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium" style={{ color: 'var(--ide-text-primary)' }}>
                      {item.label}
                    </div>
                    <div className="text-[11px] leading-snug mt-0.5" style={{ color: 'var(--ide-text-muted)' }}>
                      {lang === 'ar' ? item.descAr : item.descEn}
                    </div>
                  </div>
                  <span
                    className={`mt-0.5 shrink-0 w-8 h-[18px] rounded-full p-0.5 flex items-center transition-colors ${
                      enabled ? 'justify-end' : 'justify-start'
                    }`}
                    style={{ backgroundColor: enabled ? 'var(--ide-accent)' : 'var(--ide-border)' }}
                    aria-hidden="true"
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
