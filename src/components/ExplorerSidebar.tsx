import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  FilePlus,
  FolderPlus,
  ChevronsDownUp,
  Upload,
  Download,
  Trash2,
  Pencil,
  Copy,
  Braces,
  Hash,
  Box,
  Code2,
} from 'lucide-react';
import { FileNode, SymbolItem } from '../types/ide';
import { sortNodes, extractSymbols, isDescendantOf } from '../utils/fileSystem';
import { FileIcon } from './FileIcon';

interface ExplorerSidebarProps {
  workspaceName: string;
  files: FileNode[];
  activeFileId: string | null;
  modifiedIds: Set<string>;
  expandedFolders: Set<string>;
  onToggleFolder: (folderId: string) => void;
  onCollapseAll: () => void;
  onOpenFile: (fileId: string) => void;
  onCreateNode: (parentId: string | null, type: 'file' | 'folder', name: string) => void;
  onRenameNode: (nodeId: string, newName: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onMoveNode: (nodeId: string, targetParentId: string | null) => void;
  onDuplicateFile: (fileId: string) => void;
  onDownloadFile: (fileId: string) => void;
  onUploadFiles: () => void;
  onDownloadZip: () => void;
  onJumpToLine: (line: number) => void;
  triggerCreate?: { type: 'file' | 'folder'; parentId: string | null; nonce: number } | null;
}

export const ExplorerSidebar: React.FC<ExplorerSidebarProps> = ({
  workspaceName,
  files,
  activeFileId,
  modifiedIds,
  expandedFolders,
  onToggleFolder,
  onCollapseAll,
  onOpenFile,
  onCreateNode,
  onRenameNode,
  onDeleteNode,
  onMoveNode,
  onDuplicateFile,
  onDownloadFile,
  onUploadFiles,
  onDownloadZip,
  onJumpToLine,
  triggerCreate,
}) => {
  const [sectionWorkspaceOpen, setSectionWorkspaceOpen] = useState(true);
  const [sectionOutlineOpen, setSectionOutlineOpen] = useState(true);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ parentId: string | null; type: 'file' | 'folder' } | null>(null);
  const [createValue, setCreateValue] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; node: FileNode | null } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const createInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (triggerCreate) {
      setSectionWorkspaceOpen(true);
      setCreating({ parentId: triggerCreate.parentId, type: triggerCreate.type });
      setCreateValue('');
    }
  }, [triggerCreate]);

  useEffect(() => {
    if (creating) {
      setTimeout(() => createInputRef.current?.focus(), 0);
    }
  }, [creating]);

  useEffect(() => {
    if (renamingId) {
      setTimeout(() => {
        renameInputRef.current?.focus();
        const dot = renameValue.lastIndexOf('.');
        if (dot > 0) renameInputRef.current?.setSelectionRange(0, dot);
        else renameInputRef.current?.select();
      }, 0);
    }
  }, [renamingId]);

  useEffect(() => {
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  const activeFile = files.find((f) => f.id === activeFileId);
  const symbols: SymbolItem[] = extractSymbols(activeFile);

  const commitCreate = () => {
    if (creating && createValue.trim()) {
      onCreateNode(creating.parentId, creating.type, createValue.trim());
    }
    setCreating(null);
    setCreateValue('');
  };

  const commitRename = () => {
    if (renamingId && renameValue.trim()) {
      onRenameNode(renamingId, renameValue.trim());
    }
    setRenamingId(null);
    setRenameValue('');
  };

  const renderSymbolIcon = (kind: SymbolItem['kind']) => {
    switch (kind) {
      case 'function':
        return <Box size={13} style={{ color: '#c586c0' }} className="shrink-0" />;
      case 'class':
        return <Braces size={13} style={{ color: '#ee9d28' }} className="shrink-0" />;
      case 'heading':
        return <Hash size={13} style={{ color: '#569cd6' }} className="shrink-0" />;
      default:
        return <Code2 size={13} style={{ color: '#4ec9b0' }} className="shrink-0" />;
    }
  };

  const renderCreateRow = (parentId: string | null, depth: number) => {
    if (!creating || creating.parentId !== parentId) return null;
    return (
      <div
        className="flex items-center gap-1.5 h-[24px] pr-2"
        style={{ paddingLeft: `${depth * 14 + 12}px` }}
      >
        <FileIcon name={createValue || 'file'} type={creating.type} size={14} />
        <input
          ref={createInputRef}
          value={createValue}
          onChange={(e) => setCreateValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitCreate();
            if (e.key === 'Escape') {
              setCreating(null);
              setCreateValue('');
            }
          }}
          onBlur={commitCreate}
          placeholder={creating.type === 'folder' ? 'folder-name' : 'filename.js'}
          className="flex-1 min-w-0 h-[20px] px-1.5 text-[12px] outline-none border"
          style={{
            backgroundColor: 'var(--ide-bg-input)',
            borderColor: 'var(--ide-border-focus)',
            color: 'var(--ide-text-bright)',
          }}
        />
      </div>
    );
  };

  const renderTree = (parentId: string | null, depth: number): React.ReactNode => {
    const children = sortNodes(files.filter((f) => f.parentId === parentId));
    return (
      <>
        {renderCreateRow(parentId, depth)}
        {children.map((node) => {
          const isFolder = node.type === 'folder';
          const isOpen = expandedFolders.has(node.id);
          const isActive = node.id === activeFileId;
          const isModified = modifiedIds.has(node.id);
          const isDirty = node.type === 'file' && node.content !== node.savedContent;
          const isDragOver = dragOverId === node.id;

          if (renamingId === node.id) {
            return (
              <div
                key={node.id}
                className="flex items-center gap-1.5 h-[24px] pr-2"
                style={{ paddingLeft: `${depth * 14 + (isFolder ? 8 : 22)}px` }}
              >
                <FileIcon name={renameValue || node.name} type={node.type} isOpen={isOpen} size={14} />
                <input
                  ref={renameInputRef}
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  onBlur={commitRename}
                  className="flex-1 min-w-0 h-[20px] px-1.5 text-[12px] outline-none border"
                  style={{
                    backgroundColor: 'var(--ide-bg-input)',
                    borderColor: 'var(--ide-border-focus)',
                    color: 'var(--ide-text-bright)',
                  }}
                />
              </div>
            );
          }

          return (
            <React.Fragment key={node.id}>
              <div
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/codestudio-node-id', node.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (isFolder) {
                    e.preventDefault();
                    setDragOverId(node.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === node.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOverId(null);
                  const draggedId = e.dataTransfer.getData('text/codestudio-node-id');
                  if (!draggedId || !isFolder) return;
                  if (!isDescendantOf(draggedId, node.id, files)) {
                    onMoveNode(draggedId, node.id);
                  }
                }}
                onClick={() => {
                  if (isFolder) {
                    setSelectedFolderId(node.id);
                    onToggleFolder(node.id);
                  } else {
                    setSelectedFolderId(node.parentId);
                    onOpenFile(node.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setContextMenu({ x: e.clientX, y: e.clientY, node });
                }}
                className="group flex items-center gap-1.5 h-[24px] pr-2 text-[12.5px] cursor-pointer select-none relative"
                style={{
                  paddingLeft: `${depth * 14 + (isFolder ? 8 : 22)}px`,
                  backgroundColor: isDragOver
                    ? 'var(--ide-accent-soft)'
                    : isActive
                    ? 'var(--ide-bg-selected-unfocused)'
                    : 'transparent',
                  color: isActive
                    ? 'var(--ide-text-bright)'
                    : isModified
                    ? 'var(--ide-warning)'
                    : 'var(--ide-text-primary)',
                  outline: isDragOver ? '1px solid var(--ide-border-focus)' : 'none',
                }}
                title={node.name}
              >
                {isFolder && (
                  <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0 opacity-80">
                    {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </span>
                )}
                <FileIcon name={node.name} type={node.type} isOpen={isOpen} size={14} />
                <span className="truncate flex-1">{node.name}</span>

                {confirmDeleteId === node.id ? (
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteNode(node.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-1.5 py-0.5 text-[10px] rounded-[2px] text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--ide-danger)' }}
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-1 py-0.5 text-[10px] cursor-pointer opacity-80"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                      {isFolder && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isOpen) onToggleFolder(node.id);
                            setCreating({ parentId: node.id, type: 'file' });
                            setCreateValue('');
                          }}
                          className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                          title="New File"
                        >
                          <FilePlus size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenamingId(node.id);
                          setRenameValue(node.name);
                        }}
                        className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                        title="Rename"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(node.id);
                        }}
                        className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    {(isDirty || isModified) && (
                      <span
                        className="group-hover:hidden text-[10.5px] font-semibold shrink-0 ml-1"
                        style={{ color: isDirty ? 'var(--ide-text-bright)' : 'var(--ide-warning)' }}
                        title={isDirty ? 'Unsaved changes' : 'Modified'}
                      >
                        {isDirty ? '●' : 'M'}
                      </span>
                    )}
                  </>
                )}
              </div>
              {isFolder && isOpen && renderTree(node.id, depth + 1)}
            </React.Fragment>
          );
        })}
      </>
    );
  };

  return (
    <div
      className="h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-sidebar)', color: 'var(--ide-text-primary)' }}
    >
      {/* Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-4 text-[11px] font-semibold tracking-wider uppercase">
        <span style={{ color: 'var(--ide-text-muted)' }}>Explorer</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onUploadFiles}
            className="p-1 rounded-[3px] cursor-pointer hover:bg-white/10"
            title="Import Local Files"
            aria-label="Import Local Files"
          >
            <Upload size={13} />
          </button>
          <button
            type="button"
            onClick={onDownloadZip}
            className="p-1 rounded-[3px] cursor-pointer hover:bg-white/10"
            title="Export Project as ZIP"
            aria-label="Export Project as ZIP"
          >
            <Download size={13} />
          </button>
        </div>
      </div>

      {/* Workspace Section */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <div
          className="h-6 shrink-0 flex items-center justify-between px-1.5 text-[11px] font-semibold tracking-wide cursor-pointer border-t"
          style={{ borderColor: 'var(--ide-border-subtle)' }}
          onClick={() => setSectionWorkspaceOpen((o) => !o)}
        >
          <div className="flex items-center gap-1 min-w-0 uppercase">
            {sectionWorkspaceOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span className="truncate">{workspaceName}</span>
          </div>
          <div
            className="flex items-center gap-0.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setSectionWorkspaceOpen(true);
                const targetParent = selectedFolderId && expandedFolders.has(selectedFolderId) ? selectedFolderId : null;
                setCreating({ parentId: targetParent, type: 'file' });
                setCreateValue('');
              }}
              className="p-1 rounded-[3px] hover:bg-white/10 cursor-pointer"
              title="New File"
              aria-label="New File"
            >
              <FilePlus size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                setSectionWorkspaceOpen(true);
                const targetParent = selectedFolderId && expandedFolders.has(selectedFolderId) ? selectedFolderId : null;
                setCreating({ parentId: targetParent, type: 'folder' });
                setCreateValue('');
              }}
              className="p-1 rounded-[3px] hover:bg-white/10 cursor-pointer"
              title="New Folder"
              aria-label="New Folder"
            >
              <FolderPlus size={13} />
            </button>
            <button
              type="button"
              onClick={onCollapseAll}
              className="p-1 rounded-[3px] hover:bg-white/10 cursor-pointer"
              title="Collapse Folders"
              aria-label="Collapse Folders"
            >
              <ChevronsDownUp size={13} />
            </button>
          </div>
        </div>

        {sectionWorkspaceOpen && (
          <div
            className="flex-1 overflow-y-auto thin-scroll py-0.5"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const draggedId = e.dataTransfer.getData('text/codestudio-node-id');
              if (draggedId) onMoveNode(draggedId, null);
              setDragOverId(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({ x: e.clientX, y: e.clientY, node: null });
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedFolderId(null);
            }}
          >
            {renderTree(null, 0)}
          </div>
        )}
      </div>

      {/* Outline Section */}
      <div
        className="shrink-0 flex flex-col border-t"
        style={{
          borderColor: 'var(--ide-border)',
          maxHeight: sectionOutlineOpen ? '190px' : undefined,
        }}
      >
        <button
          type="button"
          onClick={() => setSectionOutlineOpen((o) => !o)}
          className="h-6 shrink-0 flex items-center gap-1 px-1.5 text-[11px] font-semibold tracking-wide uppercase cursor-pointer"
        >
          {sectionOutlineOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span>Outline</span>
          {symbols.length > 0 && (
            <span className="ml-auto pr-2 text-[10px] font-normal tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
              {symbols.length}
            </span>
          )}
        </button>
        {sectionOutlineOpen && (
          <div className="overflow-y-auto thin-scroll pb-1.5">
            {symbols.length === 0 ? (
              <div className="px-5 py-2 text-[12px]" style={{ color: 'var(--ide-text-muted)' }}>
                No symbols found in active file.
              </div>
            ) : (
              symbols.map((sym, i) => (
                <button
                  key={`${sym.name}-${sym.line}-${i}`}
                  type="button"
                  onClick={() => onJumpToLine(sym.line)}
                  className="w-full flex items-center gap-2 h-[22px] px-4 text-[12px] text-left cursor-pointer hover:bg-white/5"
                >
                  {renderSymbolIcon(sym.kind)}
                  <span className="truncate flex-1">{sym.name}</span>
                  <span className="text-[10.5px] font-mono-code tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
                    {sym.line}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed min-w-[175px] py-1 rounded-[4px] border shadow-xl z-50 text-[12px]"
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 190),
            top: Math.min(contextMenu.y, window.innerHeight - 200),
            backgroundColor: 'var(--ide-bg-dropdown)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text-primary)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.node ? (
            <>
              {contextMenu.node.type === 'folder' && (
                <>
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#094771] hover:text-white cursor-pointer"
                    onClick={() => {
                      const folder = contextMenu.node!;
                      if (!expandedFolders.has(folder.id)) onToggleFolder(folder.id);
                      setCreating({ parentId: folder.id, type: 'file' });
                      setCreateValue('');
                      setContextMenu(null);
                    }}
                  >
                    <FilePlus size={13} /> New File...
                  </button>
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#094771] hover:text-white cursor-pointer"
                    onClick={() => {
                      const folder = contextMenu.node!;
                      if (!expandedFolders.has(folder.id)) onToggleFolder(folder.id);
                      setCreating({ parentId: folder.id, type: 'folder' });
                      setCreateValue('');
                      setContextMenu(null);
                    }}
                  >
                    <FolderPlus size={13} /> New Folder...
                  </button>
                  <div className="my-1 border-t" style={{ borderColor: 'var(--ide-border)' }} />
                </>
              )}
              <button
                type="button"
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#094771] hover:text-white cursor-pointer"
                onClick={() => {
                  setRenamingId(contextMenu.node!.id);
                  setRenameValue(contextMenu.node!.name);
                  setContextMenu(null);
                }}
              >
                <Pencil size={13} /> Rename
              </button>
              {contextMenu.node.type === 'file' && (
                <>
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#094771] hover:text-white cursor-pointer"
                    onClick={() => {
                      onDuplicateFile(contextMenu.node!.id);
                      setContextMenu(null);
                    }}
                  >
                    <Copy size={13} /> Duplicate
                  </button>
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#094771] hover:text-white cursor-pointer"
                    onClick={() => {
                      onDownloadFile(contextMenu.node!.id);
                      setContextMenu(null);
                    }}
                  >
                    <Download size={13} /> Download File
                  </button>
                </>
              )}
              <div className="my-1 border-t" style={{ borderColor: 'var(--ide-border)' }} />
              <button
                type="button"
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#cd3131] hover:text-white cursor-pointer"
                onClick={() => {
                  onDeleteNode(contextMenu.node!.id);
                  setContextMenu(null);
                }}
              >
                <Trash2 size={13} /> Delete
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#094771] hover:text-white cursor-pointer"
                onClick={() => {
                  setCreating({ parentId: null, type: 'file' });
                  setCreateValue('');
                  setContextMenu(null);
                }}
              >
                <FilePlus size={13} /> New File...
              </button>
              <button
                type="button"
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#094771] hover:text-white cursor-pointer"
                onClick={() => {
                  setCreating({ parentId: null, type: 'folder' });
                  setCreateValue('');
                  setContextMenu(null);
                }}
              >
                <FolderPlus size={13} /> New Folder...
              </button>
              <button
                type="button"
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#094771] hover:text-white cursor-pointer"
                onClick={() => {
                  onUploadFiles();
                  setContextMenu(null);
                }}
              >
                <Upload size={13} /> Import Files...
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
