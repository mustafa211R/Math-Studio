import React from 'react';
import { GitBranch, AlertCircle, AlertTriangle, WrapText, Globe } from 'lucide-react';
import { CursorPosition, EditorSettings, LanguageId } from '../types/ide';
import { getLanguageLabel } from '../utils/fileSystem';
import { useI18n } from '../i18n';

interface StatusBarProps {
  branchName: string;
  errorCount: number;
  warningCount: number;
  cursor: CursorPosition;
  language: LanguageId | null;
  settings: EditorSettings;
  evalDurationMs: number;
  onClickBranch: () => void;
  onClickProblems: () => void;
  onCycleAngleMode: () => void;
  onToggleTabSize: () => void;
  onToggleWordWrap: () => void;
  onToggleLanguage: () => void;
  onCycleTheme: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  branchName,
  errorCount,
  warningCount,
  cursor,
  language,
  settings,
  evalDurationMs,
  onClickBranch,
  onClickProblems,
  onCycleAngleMode,
  onToggleTabSize,
  onToggleWordWrap,
  onToggleLanguage,
  onCycleTheme,
}) => {
  const { t, fd, lang } = useI18n();

  const angleLabel =
    settings.angleMode === 'deg'
      ? t('status_deg')
      : settings.angleMode === 'rad'
      ? t('status_rad')
      : t('status_grad');

  const themeLabel =
    settings.theme === 'dark-plus'
      ? 'Dark+'
      : settings.theme === 'light-plus'
      ? 'Light+'
      : settings.theme === 'github-dark'
      ? 'GitHub Dark'
      : settings.theme === 'monokai'
      ? 'Monokai'
      : settings.theme === 'ios-light'
      ? 'iOS Light'
      : 'iOS Dark';

  return (
    <footer
      className="h-[24px] shrink-0 flex items-center justify-between px-2 text-[11px] select-none border-t"
      style={{
        backgroundColor: 'var(--ide-bg-status)',
        borderColor: 'rgba(0,0,0,0.1)',
        color: 'var(--ide-text-status)',
      }}
    >
      {/* Left / Start */}
      <div className="flex items-center gap-0.5 min-w-0">
        <button
          type="button"
          onClick={onClickBranch}
          className="flex items-center gap-1 px-2 h-[22px] rounded-[2px] cursor-pointer hover:bg-white/15 whitespace-nowrap shrink-0"
        >
          <GitBranch size={11} />
          <span>{branchName}</span>
        </button>

        <button
          type="button"
          onClick={onClickProblems}
          className="flex items-center gap-2 px-2 h-[22px] rounded-[2px] cursor-pointer hover:bg-white/15 whitespace-nowrap shrink-0 tabular-nums"
          title={t('tab_problems')}
        >
          <span className="flex items-center gap-1">
            <AlertCircle size={11} />
            {fd(errorCount)}
          </span>
          <span className="flex items-center gap-1">
            <AlertTriangle size={11} />
            {fd(warningCount)}
          </span>
        </button>

        <span className="hidden sm:flex items-center px-2 h-[22px] opacity-90 whitespace-nowrap tabular-nums">
          {errorCount > 0 ? t('status_error') : `${t('status_ready')} · ${fd(evalDurationMs)}ms`}
        </span>
      </div>

      {/* Right / End */}
      <div className="flex items-center gap-0.5 min-w-0">
        {language && (
          <>
            <span className="hidden sm:flex items-center px-2 h-[22px] whitespace-nowrap tabular-nums">
              {t('status_line')} {fd(cursor.line)}, {t('status_col')} {fd(cursor.col)}
              {cursor.selectionLength > 0 ? ` (${fd(cursor.selectionLength)} ${t('status_selected')})` : ''}
            </span>
            <button
              type="button"
              onClick={onCycleAngleMode}
              className="flex items-center px-2 h-[22px] rounded-[2px] cursor-pointer hover:bg-white/15 whitespace-nowrap font-semibold"
              title={t('settings_angleMode')}
            >
              {angleLabel}
            </button>
            <span className="hidden md:flex items-center px-2 h-[22px] whitespace-nowrap tabular-nums">
              {t('status_precision')}: {fd(settings.precision)}
            </span>
            <button
              type="button"
              onClick={onToggleTabSize}
              className="hidden lg:flex items-center px-2 h-[22px] rounded-[2px] cursor-pointer hover:bg-white/15 whitespace-nowrap tabular-nums"
            >
              {t('status_spaces')}: {fd(settings.tabSize)}
            </button>
            <button
              type="button"
              onClick={onToggleWordWrap}
              className="hidden lg:flex items-center gap-1 px-2 h-[22px] rounded-[2px] cursor-pointer hover:bg-white/15 whitespace-nowrap"
            >
              <WrapText size={11} />
              {settings.wordWrap ? t('status_wrapOn') : t('status_wrapOff')}
            </button>
            <span className="hidden md:flex items-center px-2 h-[22px] whitespace-nowrap">
              {getLanguageLabel(language)}
            </span>
          </>
        )}

        <button
          type="button"
          onClick={onToggleLanguage}
          className="flex items-center gap-1 px-2 h-[22px] rounded-[2px] cursor-pointer hover:bg-white/15 whitespace-nowrap font-semibold"
          title="Switch Language (English / العربية)"
        >
          <Globe size={11} />
          <span>{lang === 'en' ? 'EN' : 'ع'}</span>
        </button>

        <button
          type="button"
          onClick={onCycleTheme}
          className="hidden sm:flex items-center px-2 h-[22px] rounded-[2px] cursor-pointer hover:bg-white/15 whitespace-nowrap"
          title={t('settings_theme')}
        >
          {themeLabel}
        </button>
      </div>
    </footer>
  );
};
