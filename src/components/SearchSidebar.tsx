import React, { useMemo, useState } from 'react';
import { ChevronRight, ChevronDown, ReplaceAll, X } from 'lucide-react';
import { FileNode, SearchMatch } from '../types/ide';
import { getNodePath } from '../utils/fileSystem';
import { FileIcon } from './FileIcon';

interface SearchSidebarProps {
  files: FileNode[];
  onOpenMatch: (fileId: string, line: number) => void;
  onReplaceAll: (query: string, replacement: string, options: { matchCase: boolean; wholeWord: boolean; useRegex: boolean }) => number;
}

export const SearchSidebar: React.FC<SearchSidebarProps> = ({
  files,
  onOpenMatch,
  onReplaceAll,
}) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [collapsedFiles, setCollapsedFiles] = useState<Set<string>>(new Set());
  const [lastReplaced, setLastReplaced] = useState<number | null>(null);

  const { grouped, totalMatches, regexError } = useMemo(() => {
    if (!query) return { grouped: [], totalMatches: 0, regexError: null as string | null };

    let regex: RegExp;
    try {
      const escaped = useRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = wholeWord ? `\\b${escaped}\\b` : escaped;
      regex = new RegExp(pattern, matchCase ? 'g' : 'gi');
    } catch (err) {
      return {
        grouped: [],
        totalMatches: 0,
        regexError: err instanceof Error ? err.message : 'Invalid regular expression',
      };
    }

    const byFile: { fileId: string; fileName: string; filePath: string; matches: SearchMatch[] }[] = [];
    let count = 0;

    for (const file of files) {
      if (file.type !== 'file') continue;
      const lines = (file.content ?? '').split('\n');
      const fileMatches: SearchMatch[] = [];
      const filePath = getNodePath(file.id, files);

      lines.forEach((lineText, idx) => {
        regex.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = regex.exec(lineText)) !== null) {
          if (m[0].length === 0) break;
          fileMatches.push({
            fileId: file.id,
            fileName: file.name,
            filePath,
            line: idx + 1,
            col: m.index + 1,
            lineText,
            matchLength: m[0].length,
          });
          count++;
          if (fileMatches.length > 200) break;
        }
      });

      if (fileMatches.length > 0) {
        byFile.push({
          fileId: file.id,
          fileName: file.name,
          filePath,
          matches: fileMatches,
        });
      }
    }

    return { grouped: byFile, totalMatches: count, regexError: null };
  }, [files, query, matchCase, wholeWord, useRegex]);

  const toggleGroup = (fileId: string) => {
    setCollapsedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  const renderHighlightedLine = (text: string, col: number, len: number) => {
    const start = col - 1;
    const before = text.slice(Math.max(0, start - 20), start);
    const match = text.slice(start, start + len);
    const after = text.slice(start + len, start + len + 45);
    return (
      <span className="truncate font-mono-code text-[11.5px]">
        {start > 20 ? '…' : ''}
        <span className="opacity-75">{before}</span>
        <mark
          className="px-0.5 rounded-[1px]"
          style={{ backgroundColor: 'rgba(234, 92, 0, 0.45)', color: 'var(--ide-text-bright)' }}
        >
          {match}
        </mark>
        <span className="opacity-75">{after}</span>
      </span>
    );
  };

  return (
    <div
      className="h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-sidebar)', color: 'var(--ide-text-primary)' }}
    >
      <div className="h-9 shrink-0 flex items-center justify-between px-4 text-[11px] font-semibold tracking-wider uppercase">
        <span style={{ color: 'var(--ide-text-muted)' }}>Search</span>
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setLastReplaced(null);
            }}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            title="Clear Search"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Inputs */}
      <div className="px-2.5 pb-2.5 flex items-start gap-1">
        <button
          type="button"
          onClick={() => setShowReplace((s) => !s)}
          className="mt-1 p-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
          title="Toggle Replace"
          aria-label="Toggle Replace"
        >
          {showReplace ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        <div className="flex-1 flex flex-col gap-1.5 min-w-0">
          <div
            className="flex items-center border rounded-[2px] h-[26px] pr-1"
            style={{
              backgroundColor: 'var(--ide-bg-input)',
              borderColor: regexError ? 'var(--ide-danger)' : 'var(--ide-border)',
            }}
          >
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLastReplaced(null);
              }}
              placeholder="Search"
              aria-label="Search query"
              className="flex-1 min-w-0 bg-transparent px-2 text-[12px] outline-none"
              style={{ color: 'var(--ide-text-bright)' }}
            />
            <button
              type="button"
              onClick={() => setMatchCase((v) => !v)}
              className="px-1 h-[20px] text-[10.5px] font-mono-code rounded-[2px] cursor-pointer"
              style={{
                backgroundColor: matchCase ? 'var(--ide-accent-soft)' : 'transparent',
                color: matchCase ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                border: matchCase ? '1px solid var(--ide-border-focus)' : '1px solid transparent',
              }}
              title="Match Case"
            >
              Aa
            </button>
            <button
              type="button"
              onClick={() => setWholeWord((v) => !v)}
              className="px-1 h-[20px] text-[10.5px] font-mono-code rounded-[2px] cursor-pointer"
              style={{
                backgroundColor: wholeWord ? 'var(--ide-accent-soft)' : 'transparent',
                color: wholeWord ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                border: wholeWord ? '1px solid var(--ide-border-focus)' : '1px solid transparent',
              }}
              title="Match Whole Word"
            >
              ab
            </button>
            <button
              type="button"
              onClick={() => setUseRegex((v) => !v)}
              className="px-1 h-[20px] text-[10.5px] font-mono-code rounded-[2px] cursor-pointer"
              style={{
                backgroundColor: useRegex ? 'var(--ide-accent-soft)' : 'transparent',
                color: useRegex ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                border: useRegex ? '1px solid var(--ide-border-focus)' : '1px solid transparent',
              }}
              title="Use Regular Expression"
            >
              .*
            </button>
          </div>

          {showReplace && (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="Replace"
                aria-label="Replacement text"
                className="flex-1 min-w-0 h-[26px] border rounded-[2px] px-2 text-[12px] outline-none"
                style={{
                  backgroundColor: 'var(--ide-bg-input)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text-bright)',
                }}
              />
              <button
                type="button"
                disabled={!query || totalMatches === 0}
                onClick={() => {
                  const count = onReplaceAll(query, replacement, { matchCase, wholeWord, useRegex });
                  setLastReplaced(count);
                }}
                className="p-1.5 rounded-[2px] cursor-pointer disabled:opacity-40 hover:bg-white/10"
                title="Replace All"
                aria-label="Replace All"
              >
                <ReplaceAll size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Summary */}
      {regexError ? (
        <div className="px-4 py-1 text-[11.5px]" style={{ color: 'var(--ide-danger)' }}>
          {regexError}
        </div>
      ) : query ? (
        <div className="px-4 pb-1.5 text-[11.5px] tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
          {totalMatches === 0
            ? 'No results found.'
            : `${totalMatches} result${totalMatches === 1 ? '' : 's'} in ${grouped.length} file${grouped.length === 1 ? '' : 's'}`}
        </div>
      ) : (
        <div className="px-4 py-2 text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>
          Type to search across all workspace files.
        </div>
      )}

      {lastReplaced !== null && (
        <div className="px-4 pb-1.5 text-[11.5px]" style={{ color: 'var(--ide-success)' }}>
          Replaced {lastReplaced} occurrence{lastReplaced === 1 ? '' : 's'}.
        </div>
      )}

      {/* Results */}
      <div className="flex-1 overflow-y-auto thin-scroll">
        {grouped.map((group) => {
          const isCollapsed = collapsedFiles.has(group.fileId);
          return (
            <div key={group.fileId}>
              <button
                type="button"
                onClick={() => toggleGroup(group.fileId)}
                className="w-full flex items-center gap-1.5 h-[24px] px-2 text-left text-[12px] cursor-pointer hover:bg-white/5"
              >
                {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                <FileIcon name={group.fileName} size={14} />
                <span className="font-medium truncate" style={{ color: 'var(--ide-text-bright)' }}>
                  {group.fileName}
                </span>
                <span className="text-[11px] truncate flex-1" style={{ color: 'var(--ide-text-muted)' }}>
                  {group.filePath.includes('/') ? group.filePath.split('/').slice(0, -1).join('/') : ''}
                </span>
                <span
                  className="text-[10.5px] tabular-nums px-1.5 py-0.5 rounded-full leading-none"
                  style={{ backgroundColor: 'var(--ide-bg-hover)', color: 'var(--ide-text-primary)' }}
                >
                  {group.matches.length}
                </span>
              </button>
              {!isCollapsed &&
                group.matches.map((m, idx) => (
                  <button
                    key={`${m.fileId}-${m.line}-${m.col}-${idx}`}
                    type="button"
                    onClick={() => onOpenMatch(m.fileId, m.line)}
                    className="w-full flex items-center gap-2 h-[22px] pl-7 pr-2 text-left cursor-pointer hover:bg-white/5"
                  >
                    {renderHighlightedLine(m.lineText, m.col, m.matchLength)}
                    <span className="ml-auto text-[10.5px] font-mono-code tabular-nums shrink-0 opacity-60">
                      :{m.line}
                    </span>
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
