import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  PanelLeft,
  PanelBottom,
  PanelRight,
  Columns2,
  Eye,
  Sigma,
  Check,
} from 'lucide-react';
import { EditorSettings, StyleSpan, UiLanguage } from '../types/ide';
import { useI18n } from '../i18n';
import { TranslationKey } from '../i18n/en';

interface MenuEntry {
  labelKey?: TranslationKey;
  rawLabel?: string;
  shortcut?: string;
  checked?: boolean;
  action?: () => void;
  separator?: boolean;
}

interface MenuDefinition {
  id: string;
  labelKey: TranslationKey;
  entries: MenuEntry[];
}

interface TitleBarProps {
  workspaceName: string;
  settings: EditorSettings;
  sidebarOpen: boolean;
  bottomPanelOpen: boolean;
  splitEditor: boolean;
  previewOpen: boolean;
  onToggleSidebar: () => void;
  onToggleBottomPanel: () => void;
  onToggleSplitEditor: () => void;
  onTogglePreview: () => void;
  onOpenQuickOpen: () => void;
  onOpenCommandPalette: () => void;
  onNewFile: () => void;
  onNewFolder: () => void;
  onSaveFile: () => void;
  onSaveAll: () => void;
  onCloseTab: () => void;
  onUploadFiles: () => void;
  onDownloadZip: () => void;
  onExportPdf: () => void;
  onExportLatex: () => void;
  onEvaluateAll: () => void;
  onOpenSteps: () => void;
  onOpenGraph: () => void;
  onOpenSearch: () => void;
  onOpenVariables: () => void;
  onOpenSymbols: () => void;
  onOpenFormulaBuilder: () => void;
  onInsertSnippet: (snippet: string) => void;
  onApplyStyle: (style: Partial<Omit<StyleSpan, 'from' | 'to'>>) => void;
  onClearFormatting: () => void;
  onAlignLine: (align: 'left' | 'center' | 'right') => void;
  onDirLine: (dir: 'ltr' | 'rtl') => void;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onClearConsole: () => void;
  onToggleConsole: () => void;
  onSetLanguage: (lang: UiLanguage) => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onOpenAbout: () => void;
  onResetWorkspace: () => void;
  onFormatDocument: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = (props) => {
  const { t } = useI18n();
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const menus: MenuDefinition[] = [
    {
      id: 'file',
      labelKey: 'menu_file',
      entries: [
        { labelKey: 'file_newWorksheet', shortcut: 'Ctrl+N', action: props.onNewFile },
        { labelKey: 'file_newFolder', action: props.onNewFolder },
        { separator: true },
        { labelKey: 'file_save', shortcut: 'Ctrl+S', action: props.onSaveFile },
        { labelKey: 'file_saveAll', action: props.onSaveAll },
        { separator: true },
        { labelKey: 'file_importFiles', action: props.onUploadFiles },
        { labelKey: 'file_exportPdf', action: props.onExportPdf },
        { labelKey: 'file_exportLatex', action: props.onExportLatex },
        { labelKey: 'file_exportZip', action: props.onDownloadZip },
        { separator: true },
        { labelKey: 'file_closeEditor', shortcut: 'Ctrl+W', action: props.onCloseTab },
        { labelKey: 'file_settings', shortcut: 'Ctrl+,', action: props.onOpenSettings },
        { separator: true },
        { labelKey: 'file_resetWorkspace', action: props.onResetWorkspace },
      ],
    },
    {
      id: 'edit',
      labelKey: 'menu_edit',
      entries: [
        { labelKey: 'edit_findInFiles', shortcut: 'Ctrl+Shift+F', action: props.onOpenSearch },
        { labelKey: 'edit_formatEquation', action: props.onFormatDocument },
        { separator: true },
        {
          labelKey: 'edit_toggleWrap',
          shortcut: 'Alt+Z',
          checked: props.settings.wordWrap,
          action: () => props.onUpdateSettings({ wordWrap: !props.settings.wordWrap }),
        },
      ],
    },
    {
      id: 'insert',
      labelKey: 'menu_insert',
      entries: [
        { labelKey: 'insert_equation', action: () => props.onInsertSnippet('\nsolve 2*x + 3 = 11\n') },
        { labelKey: 'insert_heading', action: () => props.onInsertSnippet('\n## New Section\n') },
        { labelKey: 'insert_note', action: () => props.onInsertSnippet('\n"Add your note here."\n') },
        { labelKey: 'insert_graph', action: () => props.onInsertSnippet('\nplot sin(x), x = -6..6\n') },
        { separator: true },
        { labelKey: 'insert_matrix', action: () => props.onInsertSnippet('\nA = [1, 2; 3, 4]\n') },
        { labelKey: 'insert_matrix3', action: () => props.onInsertSnippet('\nM = [1, 0, 2; 0, 3, 1; 4, 2, 5]\n') },
        { separator: true },
        { labelKey: 'insert_symbol', action: props.onOpenSymbols },
        { labelKey: 'insert_formulaBuilder', shortcut: 'Ctrl+M', action: props.onOpenFormulaBuilder },
        {
          labelKey: 'insert_template',
          action: () =>
            props.onInsertSnippet('\n## Kinematics\nv0 = 10 m/s\na = 2 m/s^2\nt = 5 s\nv = v0 + a * t\n'),
        },
      ],
    },
    {
      id: 'format',
      labelKey: 'menu_format',
      entries: [
        { labelKey: 'format_bold', action: () => props.onApplyStyle({ bold: true }) },
        { labelKey: 'format_italic', action: () => props.onApplyStyle({ italic: true }) },
        { labelKey: 'format_underline', action: () => props.onApplyStyle({ underline: true }) },
        { labelKey: 'format_strike', action: () => props.onApplyStyle({ strike: true }) },
        { separator: true },
        { labelKey: 'format_alignLeft', action: () => props.onAlignLine('left') },
        { labelKey: 'format_alignCenter', action: () => props.onAlignLine('center') },
        { labelKey: 'format_alignRight', action: () => props.onAlignLine('right') },
        { separator: true },
        { labelKey: 'format_dirLtr', action: () => props.onDirLine('ltr') },
        { labelKey: 'format_dirRtl', action: () => props.onDirLine('rtl') },
        { separator: true },
        { labelKey: 'format_clear', action: props.onClearFormatting },
        {
          labelKey: 'format_ribbonToggle',
          checked: props.settings.showRibbon,
          action: () => props.onUpdateSettings({ showRibbon: !props.settings.showRibbon }),
        },
      ],
    },
    {
      id: 'view',
      labelKey: 'menu_view',
      entries: [
        { labelKey: 'view_commandPalette', shortcut: 'Ctrl+Shift+P', action: props.onOpenCommandPalette },
        { separator: true },
        {
          labelKey: props.sidebarOpen ? 'view_hideSidebar' : 'view_showSidebar',
          shortcut: 'Ctrl+B',
          action: props.onToggleSidebar,
        },
        {
          labelKey: props.bottomPanelOpen ? 'view_hidePanel' : 'view_showPanel',
          shortcut: 'Ctrl+`',
          action: props.onToggleBottomPanel,
        },
        {
          labelKey: props.splitEditor ? 'view_closeSplit' : 'view_splitEditor',
          shortcut: 'Ctrl+\\',
          action: props.onToggleSplitEditor,
        },
        {
          labelKey: props.previewOpen ? 'view_hidePreview' : 'view_showPreview',
          action: props.onTogglePreview,
        },
        { separator: true },
        {
          labelKey: 'view_toggleMinimap',
          checked: props.settings.minimap,
          action: () => props.onUpdateSettings({ minimap: !props.settings.minimap }),
        },
      ],
    },
    {
      id: 'go',
      labelKey: 'menu_go',
      entries: [
        { labelKey: 'go_worksheet', shortcut: 'Ctrl+P', action: props.onOpenQuickOpen },
        { labelKey: 'go_variables', action: props.onOpenVariables },
        { labelKey: 'go_search', shortcut: 'Ctrl+Shift+F', action: props.onOpenSearch },
      ],
    },
    {
      id: 'run',
      labelKey: 'menu_run',
      entries: [
        { labelKey: 'run_evalAll', shortcut: 'Shift+Enter', action: props.onEvaluateAll },
        {
          labelKey: 'run_autoEval',
          checked: props.settings.autoEvaluate,
          action: () => props.onUpdateSettings({ autoEvaluate: !props.settings.autoEvaluate }),
        },
        { separator: true },
        { labelKey: 'run_showSteps', action: props.onOpenSteps },
        { labelKey: 'run_openGraph', action: props.onOpenGraph },
      ],
    },
    {
      id: 'console',
      labelKey: 'menu_console',
      entries: [
        { labelKey: 'console_toggle', shortcut: 'Ctrl+`', action: props.onToggleConsole },
        { labelKey: 'console_clear', action: props.onClearConsole },
      ],
    },
    {
      id: 'tools',
      labelKey: 'menu_tools',
      entries: [
        {
          labelKey: 'tools_deg',
          checked: props.settings.angleMode === 'deg',
          action: () => props.onUpdateSettings({ angleMode: 'deg' }),
        },
        {
          labelKey: 'tools_rad',
          checked: props.settings.angleMode === 'rad',
          action: () => props.onUpdateSettings({ angleMode: 'rad' }),
        },
        {
          labelKey: 'tools_grad',
          checked: props.settings.angleMode === 'grad',
          action: () => props.onUpdateSettings({ angleMode: 'grad' }),
        },
        { separator: true },
        {
          labelKey: 'tools_fmtAuto',
          checked: props.settings.numberFormat === 'auto',
          action: () => props.onUpdateSettings({ numberFormat: 'auto' }),
        },
        {
          labelKey: 'tools_fmtFraction',
          checked: props.settings.numberFormat === 'fraction',
          action: () => props.onUpdateSettings({ numberFormat: 'fraction' }),
        },
        {
          labelKey: 'tools_fmtDecimal',
          checked: props.settings.numberFormat === 'decimal',
          action: () => props.onUpdateSettings({ numberFormat: 'decimal' }),
        },
        {
          labelKey: 'tools_fmtScientific',
          checked: props.settings.numberFormat === 'scientific',
          action: () => props.onUpdateSettings({ numberFormat: 'scientific' }),
        },
      ],
    },
    {
      id: 'language',
      labelKey: 'menu_language',
      entries: [
        {
          rawLabel: 'English',
          checked: props.settings.language === 'en',
          action: () => props.onSetLanguage('en'),
        },
        {
          rawLabel: 'العربية',
          checked: props.settings.language === 'ar',
          action: () => props.onSetLanguage('ar'),
        },
      ],
    },
    {
      id: 'help',
      labelKey: 'menu_help',
      entries: [
        { labelKey: 'help_shortcuts', action: props.onOpenShortcuts },
        { labelKey: 'help_about', action: props.onOpenAbout },
      ],
    },
  ];

  return (
    <header
      className="h-9 shrink-0 flex items-center justify-between px-2.5 select-none border-b text-[12px]"
      style={{
        backgroundColor: 'var(--ide-bg-title)',
        borderColor: 'var(--ide-border-subtle)',
        color: 'var(--ide-text-primary)',
      }}
    >
      {/* Left/Start: Logo + bilingual menu bar */}
      <div className="flex items-center gap-1 min-w-0 shrink-0" ref={menuBarRef}>
        <div
          className="flex items-center justify-center w-6 h-6 rounded-sm shrink-0"
          style={{ color: 'var(--ide-accent)' }}
          title={t('appName')}
        >
          <Sigma size={17} strokeWidth={2.4} />
        </div>
        <nav className="hidden md:flex items-center" aria-label="Application menu">
          {menus.map((menu) => (
            <div key={menu.id} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenuId(openMenuId === menu.id ? null : menu.id)}
                onMouseEnter={() => {
                  if (openMenuId) setOpenMenuId(menu.id);
                }}
                className="px-1.5 py-1 rounded-[3px] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                style={{
                  backgroundColor: openMenuId === menu.id ? 'var(--ide-bg-hover)' : 'transparent',
                  color: openMenuId === menu.id ? 'var(--ide-text-bright)' : 'var(--ide-text-primary)',
                }}
              >
                {t(menu.labelKey)}
              </button>
              {openMenuId === menu.id && (
                <div
                  className="absolute start-0 top-full mt-0.5 min-w-[235px] py-1 rounded-[5px] border shadow-xl z-50 backdrop-blur-md"
                  style={{
                    backgroundColor: 'var(--ide-bg-dropdown)',
                    borderColor: 'var(--ide-border)',
                    color: 'var(--ide-text-primary)',
                  }}
                  role="menu"
                >
                  {menu.entries.map((entry, idx) =>
                    entry.separator ? (
                      <div
                        key={`sep-${idx}`}
                        className="my-1 border-t"
                        style={{ borderColor: 'var(--ide-border)' }}
                      />
                    ) : (
                      <button
                        key={entry.rawLabel ?? entry.labelKey ?? idx}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          entry.action?.();
                        }}
                        className="w-full flex items-center justify-between gap-5 px-3 py-1.5 text-start text-[12px] cursor-pointer transition-colors"
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = 'var(--ide-bg-active-row)';
                          e.currentTarget.style.color = '#ffffff';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                          e.currentTarget.style.color = 'var(--ide-text-primary)';
                        }}
                      >
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                            {entry.checked && <Check size={12} />}
                          </span>
                          <span>{entry.rawLabel ?? (entry.labelKey ? t(entry.labelKey) : '')}</span>
                        </span>
                        {entry.shortcut && (
                          <span className="text-[10.5px] opacity-70 font-mono-code math-ltr whitespace-nowrap">
                            {entry.shortcut}
                          </span>
                        )}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>

      {/* Center: Quick Open */}
      <button
        type="button"
        onClick={props.onOpenQuickOpen}
        className="flex items-center justify-center gap-2 h-6 w-full max-w-[300px] mx-2 px-3 rounded-[4px] border text-[11.5px] cursor-pointer transition-colors min-w-0"
        style={{
          backgroundColor: 'var(--ide-bg-hover)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text-muted)',
        }}
        title={t('go_worksheet')}
      >
        <Search size={12} className="shrink-0 opacity-80" />
        <span className="truncate">{props.workspaceName}</span>
        <span className="hidden xl:inline text-[10px] opacity-50 shrink-0">· Student Learning Platform</span>
        <span className="hidden lg:inline text-[10.5px] opacity-60 font-mono-code math-ltr shrink-0">
          Ctrl+P
        </span>
      </button>

      {/* Right/End: Layout controls */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={props.onToggleSidebar}
          className="p-1.5 rounded-[3px] cursor-pointer transition-colors"
          style={{
            backgroundColor: props.sidebarOpen ? 'var(--ide-bg-hover)' : 'transparent',
            color: props.sidebarOpen ? 'var(--ide-text-bright)' : 'var(--ide-text-muted)',
          }}
          title={t('view_showSidebar')}
          aria-label={t('view_showSidebar')}
        >
          <PanelLeft size={15} strokeWidth={1.7} />
        </button>
        <button
          type="button"
          onClick={props.onToggleBottomPanel}
          className="p-1.5 rounded-[3px] cursor-pointer transition-colors"
          style={{
            backgroundColor: props.bottomPanelOpen ? 'var(--ide-bg-hover)' : 'transparent',
            color: props.bottomPanelOpen ? 'var(--ide-text-bright)' : 'var(--ide-text-muted)',
          }}
          title={t('view_showPanel')}
          aria-label={t('view_showPanel')}
        >
          <PanelBottom className="hidden md:block" size={15} strokeWidth={1.7} />
          <PanelRight className="md:hidden" size={15} strokeWidth={1.7} />
        </button>
        <button
          type="button"
          onClick={props.onToggleSplitEditor}
          className="hidden sm:flex p-1.5 rounded-[3px] cursor-pointer transition-colors"
          style={{
            backgroundColor: props.splitEditor ? 'var(--ide-bg-hover)' : 'transparent',
            color: props.splitEditor ? 'var(--ide-text-bright)' : 'var(--ide-text-muted)',
          }}
          title={t('view_splitEditor')}
          aria-label={t('view_splitEditor')}
        >
          <Columns2 size={15} strokeWidth={1.7} />
        </button>
        <button
          type="button"
          onClick={props.onTogglePreview}
          className="flex items-center gap-1.5 px-2 py-1 ms-1 rounded-[3px] cursor-pointer transition-colors whitespace-nowrap shrink-0 text-[11.5px] font-medium"
          style={{
            backgroundColor: props.previewOpen ? 'var(--ide-accent)' : 'var(--ide-bg-hover)',
            color: props.previewOpen ? '#ffffff' : 'var(--ide-text-primary)',
          }}
          title={t('view_showPreview')}
        >
          <Eye size={13} strokeWidth={1.9} />
          <span className="hidden sm:inline">{t('btn_preview')}</span>
        </button>
      </div>
    </header>
  );
};
