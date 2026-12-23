import React from 'react';
import {
  FileText,
  Folder,
  FolderOpen,
  Sigma,
  Table2,
  FileJson,
  FileCode2,
} from 'lucide-react';

interface FileIconProps {
  name: string;
  type?: 'file' | 'folder';
  isOpen?: boolean;
  size?: number;
  className?: string;
}

export const FileIcon: React.FC<FileIconProps> = ({
  name,
  type = 'file',
  isOpen = false,
  size = 15,
  className = '',
}) => {
  if (type === 'folder') {
    const lower = name.toLowerCase();
    const color =
      lower === 'worksheets'
        ? '#38bdf8'
        : lower === 'notes' || lower === 'docs'
        ? '#c586c0'
        : lower === 'data'
        ? '#73c991'
        : '#dcb67a';
    const Icon = isOpen ? FolderOpen : Folder;
    return <Icon size={size} style={{ color }} className={`shrink-0 ${className}`} strokeWidth={1.8} />;
  }

  const lower = name.toLowerCase();
  if (lower.endsWith('.ms') || lower.endsWith('.math')) {
    return <Sigma size={size} style={{ color: '#4ec9b0' }} className={`shrink-0 ${className}`} strokeWidth={2.2} />;
  }
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) {
    return <FileCode2 size={size} style={{ color: '#e8c547' }} className={`shrink-0 ${className}`} strokeWidth={1.9} />;
  }
  if (lower.endsWith('.tex') || lower.endsWith('.latex')) {
    return <FileCode2 size={size} style={{ color: '#569cd6' }} className={`shrink-0 ${className}`} strokeWidth={1.8} />;
  }
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    return <Table2 size={size} style={{ color: '#73c991' }} className={`shrink-0 ${className}`} strokeWidth={1.8} />;
  }
  if (lower.endsWith('.json')) {
    return <FileJson size={size} style={{ color: '#cbcb41' }} className={`shrink-0 ${className}`} strokeWidth={1.8} />;
  }
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    return <FileText size={size} style={{ color: '#519aba' }} className={`shrink-0 ${className}`} strokeWidth={1.8} />;
  }
  return <FileText size={size} style={{ color: 'var(--ide-text-muted)' }} className={`shrink-0 ${className}`} strokeWidth={1.6} />;
};
