import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Command, Search } from 'lucide-react';
import { CommandItem, FileNode } from '../types/ide';
import { getNodePath } from '../utils/fileSystem';
import { FileIcon } from './FileIcon';

interface CommandPaletteProps {
  mode: 'commands' | 'files';
  files: FileNode[];
  commands: CommandItem[];
  onOpenFile: (fileId: string) => void;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  mode: initialMode,
  files,
  commands,
  onOpenFile,
  onClose,
}) => {
  const [rawQuery, setRawQuery] = useState(initialMode === 'commands' ? '>' : '');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const isCommandMode = rawQuery.startsWith('>');
  const searchTerm = (isCommandMode ? rawQuery.slice(1) : rawQuery).trim().toLowerCase();

  const items = useMemo(() => {
    if (isCommandMode) {
      return commands
        .filter((c) => {
          if (!searchTerm) return true;
          return `${c.category}: ${c.label}`.toLowerCase().includes(searchTerm);
        })
        .map((c) => ({
          id: c.id,
          kind: 'command' as const,
          label: `${c.category}: ${c.label}`,
          shortcut: c.shortcut,
          run: () => {
            onClose();
            c.action();
          },
        }));
    }

    return files
      .filter((f) => f.type === 'file')
      .map((f) => ({
        file: f,
        path: getNodePath(f.id, files),
      }))
      .filter(({ file, path }) => {
        if (!searchTerm) return true;
        return file.name.toLowerCase().includes(searchTerm) || path.toLowerCase().includes(searchTerm);
      })
      .map(({ file, path }) => ({
        id: file.id,
        kind: 'file' as const,
        label: file.name,
        path,
        run: () => {
          onClose();
          onOpenFile(file.id);
        },
      }));
  }, [isCommandMode, searchTerm, commands, files, onOpenFile, onClose]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [rawQuery]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].run();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[6vh] px-4 bg-black/30"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isCommandMode ? 'Command Palette' : 'Quick Open'}
    >
      <div
        className="w-full max-w-[600px] rounded-[5px] border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-bg-dropdown)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3 py-2 border-b" style={{ borderColor: 'var(--ide-border)' }}>
          {isCommandMode ? (
            <Command size={14} style={{ color: 'var(--ide-accent)' }} className="shrink-0" />
          ) : (
            <Search size={14} style={{ color: 'var(--ide-text-muted)' }} className="shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={rawQuery}
            onChange={(e) => setRawQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isCommandMode
                ? 'Type a command to run...'
                : 'Search files by name (type > for commands)'
            }
            className="flex-1 min-w-0 bg-transparent outline-none text-[13px]"
            style={{ color: 'var(--ide-text-bright)' }}
          />
        </div>

        <div className="max-h-[340px] overflow-y-auto thin-scroll py-1">
          {items.length === 0 ? (
            <div className="px-4 py-5 text-[12.5px] text-center" style={{ color: 'var(--ide-text-muted)' }}>
              No matching {isCommandMode ? 'commands' : 'files'} found.
            </div>
          ) : (
            items.map((item, idx) => {
              const selected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={item.run}
                  className="w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left text-[12.5px] cursor-pointer"
                  style={{
                    backgroundColor: selected ? 'var(--ide-bg-active-row)' : 'transparent',
                    color: selected ? '#ffffff' : 'var(--ide-text-primary)',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {item.kind === 'file' && <FileIcon name={item.label} size={14} />}
                    <span className="truncate font-medium">{item.label}</span>
                    {item.kind === 'file' && item.path.includes('/') && (
                      <span className="truncate text-[11.5px] opacity-65">
                        {item.path.split('/').slice(0, -1).join('/')}
                      </span>
                    )}
                  </div>
                  {item.kind === 'command' && item.shortcut && (
                    <kbd className="text-[11px] font-mono-code opacity-75 shrink-0">{item.shortcut}</kbd>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
