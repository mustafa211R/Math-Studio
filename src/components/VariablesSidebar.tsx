import React from 'react';
import { VariableInfo } from '../types/ide';
import { useI18n } from '../i18n';

interface VariablesSidebarProps {
  variables: VariableInfo[];
  onJumpToLine: (line: number) => void;
  onUpdateVariableValue: (variable: VariableInfo, nextValue: number) => void;
}

export const VariablesSidebar: React.FC<VariablesSidebarProps> = ({
  variables,
  onJumpToLine,
  onUpdateVariableValue,
}) => {
  const { t, fd } = useI18n();

  return (
    <div
      className="h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-sidebar)', color: 'var(--ide-text-primary)' }}
    >
      <div className="h-9 shrink-0 flex items-center justify-between px-4 text-[11px] font-semibold tracking-wider uppercase">
        <span style={{ color: 'var(--ide-text-muted)' }}>{t('side_variables')}</span>
        <span className="tabular-nums text-[10.5px]" style={{ color: 'var(--ide-text-muted)' }}>
          {fd(variables.length)}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll px-2.5 pb-4 flex flex-col gap-2">
        {variables.length === 0 ? (
          <div className="px-2 py-4 text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>
            {t('empty_noVariables')}
          </div>
        ) : (
          variables.map((v) => (
            <div
              key={`${v.name}-${v.definedAtLine}`}
              className="p-2.5 rounded-[4px] border flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--ide-bg-editor)',
                borderColor: 'var(--ide-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToLine(v.definedAtLine)}
                  className="flex items-center gap-1.5 min-w-0 cursor-pointer hover:underline"
                  title={`${t('status_line')} ${v.definedAtLine}`}
                >
                  <span className="font-mono-code font-semibold text-[12.5px]" style={{ color: 'var(--ide-accent)' }}>
                    {v.displayName}
                  </span>
                  <span className="text-[10.5px]" style={{ color: 'var(--ide-text-muted)' }}>
                    {v.kind}
                  </span>
                </button>
                <span className="text-[10.5px] font-mono-code tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
                  L{fd(v.definedAtLine)}
                </span>
              </div>

              <div
                className="font-mono-code text-[12px] truncate math-ltr"
                style={{ color: 'var(--ide-text-bright)' }}
                title={v.valueText}
              >
                {fd(v.valueText)}
              </div>

              {v.slider && v.numericValue !== undefined && Number.isFinite(v.numericValue) && (
                <div className="pt-1 flex flex-col gap-1">
                  <input
                    type="range"
                    min={v.slider.min}
                    max={v.slider.max}
                    step={v.slider.step}
                    value={v.numericValue}
                    onChange={(e) => onUpdateVariableValue(v, Number(e.target.value))}
                    className="w-full h-1.5 accent-[#007acc] cursor-pointer"
                    aria-label={`Adjust ${v.displayName}`}
                  />
                  <div className="flex items-center justify-between text-[10px] font-mono-code tabular-nums opacity-60">
                    <span>{fd(v.slider.min)}</span>
                    <span>{fd(v.slider.max)}</span>
                  </div>
                </div>
              )}

              {v.usedBy.length > 0 && (
                <div className="text-[10.5px] flex items-center gap-1 flex-wrap" style={{ color: 'var(--ide-text-muted)' }}>
                  <span>used L:</span>
                  {v.usedBy.slice(0, 5).map((ln) => (
                    <button
                      key={ln}
                      type="button"
                      onClick={() => onJumpToLine(ln)}
                      className="font-mono-code underline cursor-pointer hover:text-white"
                    >
                      {fd(ln)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
