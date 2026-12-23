import React, { useState } from 'react';
import { Check, Undo2, GitCommitHorizontal, ChevronDown, ChevronRight, FileDiff } from 'lucide-react';
import { FileNode, GitCommit } from '../types/ide';
import { getNodePath } from '../utils/fileSystem';
import { FileIcon } from './FileIcon';

export interface ChangedFileItem {
  id: string;
  name: string;
  path: string;
  status: 'M' | 'U' | 'D';
  file?: FileNode;
}

interface SourceControlSidebarProps {
  changes: ChangedFileItem[];
  commits: GitCommit[];
  onCommit: (message: string) => void;
  onDiscardChange: (change: ChangedFileItem) => void;
  onOpenDiff: (change: ChangedFileItem) => void;
  onOpenFile: (fileId: string) => void;
}

export const SourceControlSidebar: React.FC<SourceControlSidebarProps> = ({
  changes,
  commits,
  onCommit,
  onDiscardChange,
  onOpenDiff,
  onOpenFile,
}) => {
  const [message, setMessage] = useState('');
  const [changesOpen, setChangesOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(true);

  const handleCommit = () => {
    const trimmed = message.trim();
    if (!trimmed || changes.length === 0) return;
    onCommit(trimmed);
    setMessage('');
  };

  const formatTimeAgo = (ts: number) => {
    const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  return (
    <div
      className="h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-sidebar)', color: 'var(--ide-text-primary)' }}
    >
      <div className="h-9 shrink-0 flex items-center justify-between px-4 text-[11px] font-semibold tracking-wider uppercase">
        <span style={{ color: 'var(--ide-text-muted)' }}>Source Control</span>
        <span className="text-[10.5px] font-normal tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
          main
        </span>
      </div>

      {/* Commit box */}
      <div className="px-3 pb-3 flex flex-col gap-2">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              handleCommit();
            }
          }}
          placeholder="Message (Ctrl+Enter to commit)"
          rows={2}
          className="w-full resize-none rounded-[2px] border px-2 py-1.5 text-[12px] outline-none"
          style={{
            backgroundColor: 'var(--ide-bg-input)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text-bright)',
          }}
        />
        <button
          type="button"
          onClick={handleCommit}
          disabled={!message.trim() || changes.length === 0}
          className="w-full h-7 flex items-center justify-center gap-1.5 rounded-[2px] text-[12px] font-medium text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          style={{ backgroundColor: 'var(--ide-accent)' }}
        >
          <Check size={14} />
          Commit ({changes.length})
        </button>
      </div>

      {/* Changes list */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
        <button
          type="button"
          onClick={() => setChangesOpen((o) => !o)}
          className="h-6 shrink-0 flex items-center gap-1 px-1.5 text-[11px] font-semibold uppercase tracking-wide cursor-pointer"
        >
          {changesOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span>Changes</span>
          <span
            className="ml-auto mr-1.5 text-[10.5px] font-normal tabular-nums"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            {changes.length}
          </span>
        </button>

        {changesOpen && (
          <div className="flex-1 overflow-y-auto thin-scroll">
            {changes.length === 0 ? (
              <div className="px-4 py-3 text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>
                No uncommitted changes.
              </div>
            ) : (
              changes.map((ch) => (
                <div
                  key={`${ch.status}-${ch.id}`}
                  onClick={() => onOpenDiff(ch)}
                  className="group flex items-center gap-2 h-[24px] px-3 text-[12px] cursor-pointer hover:bg-white/5"
                  title={`Click to view diff for ${ch.path}`}
                >
                  <FileIcon name={ch.name} size={14} />
                  <span
                    className={`truncate flex-1 ${ch.status === 'D' ? 'line-through opacity-70' : ''}`}
                    style={{ color: 'var(--ide-text-primary)' }}
                  >
                    {ch.name}
                  </span>
                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                    {ch.status !== 'D' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenFile(ch.id);
                        }}
                        className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                        title="Open File"
                      >
                        <FileDiff size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDiscardChange(ch);
                      }}
                      className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                      title="Discard Changes"
                    >
                      <Undo2 size={12} />
                    </button>
                  </div>
                  <span
                    className="text-[11px] font-semibold font-mono-code shrink-0 w-3 text-center"
                    style={{
                      color:
                        ch.status === 'U'
                          ? 'var(--ide-success)'
                          : ch.status === 'D'
                          ? 'var(--ide-danger)'
                          : 'var(--ide-warning)',
                    }}
                  >
                    {ch.status}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Commit History */}
      <div
        className="shrink-0 flex flex-col border-t"
        style={{
          borderColor: 'var(--ide-border)',
          maxHeight: historyOpen ? '220px' : undefined,
        }}
      >
        <button
          type="button"
          onClick={() => setHistoryOpen((o) => !o)}
          className="h-6 shrink-0 flex items-center gap-1 px-1.5 text-[11px] font-semibold uppercase tracking-wide cursor-pointer"
        >
          {historyOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span>Commits</span>
          <span className="ml-auto mr-1.5 text-[10.5px] font-normal tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
            {commits.length}
          </span>
        </button>

        {historyOpen && (
          <div className="overflow-y-auto thin-scroll pb-2">
            {commits.map((commit) => (
              <div
                key={commit.id}
                className="flex items-start gap-2 px-3 py-1.5 text-[12px] border-b"
                style={{ borderColor: 'var(--ide-border-subtle)' }}
              >
                <GitCommitHorizontal size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium" style={{ color: 'var(--ide-text-primary)' }}>
                    {commit.message}
                  </div>
                  <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                    <span className="font-mono-code">{commit.id}</span>
                    <span>·</span>
                    <span>{formatTimeAgo(commit.timestamp)}</span>
                    <span>·</span>
                    <span className="tabular-nums">{commit.filesChanged} files</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export function computeGitChanges(files: FileNode[], latestCommit: GitCommit | undefined): ChangedFileItem[] {
  if (!latestCommit) return [];
  const changes: ChangedFileItem[] = [];
  const seen = new Set<string>();

  for (const file of files) {
    if (file.type !== 'file') continue;
    seen.add(file.id);
    const prevContent = latestCommit.snapshot[file.id];
    const currContent = file.content ?? '';
    const path = getNodePath(file.id, files);
    if (prevContent === undefined) {
      changes.push({ id: file.id, name: file.name, path, status: 'U', file });
    } else if (prevContent !== currContent) {
      changes.push({ id: file.id, name: file.name, path, status: 'M', file });
    }
  }

  for (const [id, prevPath] of Object.entries(latestCommit.names)) {
    if (!seen.has(id)) {
      const parts = prevPath.split('/');
      changes.push({ id, name: parts[parts.length - 1], path: prevPath, status: 'D' });
    }
  }

  return changes;
}
