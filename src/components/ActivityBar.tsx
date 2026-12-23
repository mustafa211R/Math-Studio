import React from 'react';
import {
  Files,
  Search,
  Variable,
  Sigma,
  GitBranch,
  Play,
  Blocks,
  Settings,
  Keyboard,
} from 'lucide-react';
import { SidebarView } from '../types/ide';
import { useI18n } from '../i18n';

interface ActivityBarProps {
  activeView: SidebarView;
  sidebarOpen: boolean;
  modifiedCount: number;
  variableCount: number;
  onSelectView: (view: SidebarView) => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

export const ActivityBar: React.FC<ActivityBarProps> = ({
  activeView,
  sidebarOpen,
  modifiedCount,
  variableCount,
  onSelectView,
  onOpenSettings,
  onOpenShortcuts,
}) => {
  const { t } = useI18n();

  const items: {
    id: SidebarView;
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    badge?: number;
  }[] = [
    { id: 'explorer', label: t('act_worksheets'), icon: Files },
    { id: 'search', label: t('act_search'), icon: Search },
    { id: 'variables', label: t('act_variables'), icon: Variable, badge: variableCount > 0 ? variableCount : undefined },
    { id: 'symbols', label: t('act_symbols'), icon: Sigma },
    { id: 'git', label: t('act_versions'), icon: GitBranch, badge: modifiedCount > 0 ? modifiedCount : undefined },
    { id: 'run', label: t('act_solve'), icon: Play },
    { id: 'extensions', label: t('act_packs'), icon: Blocks },
  ];

  return (
    <aside
      className="activity-bar-surface w-12 shrink-0 flex flex-col justify-between items-center py-1 select-none border-e"
      style={{
        backgroundColor: 'var(--ide-bg-activity)',
        borderColor: 'var(--ide-border-subtle)',
      }}
      aria-label="Activity Bar"
    >
      <div className="flex flex-col w-full">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = sidebarOpen && activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`activity-btn relative w-full h-11 flex items-center justify-center cursor-pointer transition-colors ${
                isActive ? 'activity-btn-active' : ''
              }`}
              style={{
                color: isActive ? 'var(--ide-text-bright)' : 'var(--ide-text-muted)',
              }}
            >
              {isActive && (
                <span
                  className="absolute start-0 top-1.5 bottom-1.5 w-[2px]"
                  style={{ backgroundColor: 'var(--ide-text-bright)' }}
                />
              )}
              <Icon size={20} strokeWidth={1.65} />
              {item.badge !== undefined && (
                <span
                  className="absolute end-1.5 bottom-1.5 min-w-[15px] h-[15px] px-1 rounded-full flex items-center justify-center text-[9.5px] font-semibold leading-none tabular-nums"
                  style={{
                    backgroundColor: 'var(--ide-bg-badge)',
                    color: '#ffffff',
                  }}
                >
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col w-full">
        <button
          type="button"
          onClick={onOpenShortcuts}
          title={t('act_shortcuts')}
          aria-label={t('act_shortcuts')}
          className="activity-btn w-full h-10 flex items-center justify-center cursor-pointer transition-colors"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          <Keyboard size={19} strokeWidth={1.6} />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          title={t('act_settings')}
          aria-label={t('act_settings')}
          className="activity-btn w-full h-11 flex items-center justify-center cursor-pointer transition-colors"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          <Settings size={20} strokeWidth={1.6} />
        </button>
      </div>
    </aside>
  );
};
