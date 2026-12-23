import React, { useMemo } from 'react';
import { X, ArrowLeft } from 'lucide-react';
import { computeLineDiff } from '../utils/fileSystem';
import { FileIcon } from './FileIcon';

interface DiffViewerProps {
  filePath: string;
  fileName: string;
  oldContent: string;
  newContent: string;
  onClose: () => void;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  filePath,
  fileName,
  oldContent,
  newContent,
  onClose,
}) => {
  const diffLines = useMemo(() => computeLineDiff(oldContent, newContent), [oldContent, newContent]);
  const added = diffLines.filter((l) => l.type === 'add').length;
  const removed = diffLines.filter((l) => l.type === 'del').length;

  return (
    <div
      className="flex-1 flex flex-col min-h-0 overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg-editor)', color: 'var(--ide-text-primary)' }}
    >
      <div
        className="h-9 shrink-0 flex items-center justify-between px-3 border-b text-[12px]"
        style={{ backgroundColor: 'var(--ide-bg-tab-bar)', borderColor: 'var(--ide-border)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            title="Close Diff"
          >
            <ArrowLeft size={14} />
          </button>
          <FileIcon name={fileName} size={14} />
          <span className="truncate font-medium" style={{ color: 'var(--ide-text-bright)' }}>
            {filePath}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
            (Working Tree vs. HEAD)
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[11.5px] font-mono-code tabular-nums" style={{ color: 'var(--ide-diff-add-text)' }}>
            +{added}
          </span>
          <span className="text-[11.5px] font-mono-code tabular-nums" style={{ color: 'var(--ide-diff-del-text)' }}>
            -{removed}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            title="Close Diff"
            aria-label="Close Diff"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto font-mono-code text-[13px] leading-[1.55]">
        {diffLines.length === 0 ? (
          <div className="p-6 text-[13px]" style={{ color: 'var(--ide-text-muted)' }}>
            Files are identical.
          </div>
        ) : (
          <table className="w-full border-collapse">
            <tbody>
              {diffLines.map((line, idx) => {
                const bg =
                  line.type === 'add'
                    ? 'var(--ide-diff-add-bg)'
                    : line.type === 'del'
                    ? 'var(--ide-diff-del-bg)'
                    : 'transparent';
                const textColor =
                  line.type === 'add'
                    ? 'var(--ide-diff-add-text)'
                    : line.type === 'del'
                    ? 'var(--ide-diff-del-text)'
                    : 'var(--ide-text-primary)';
                const prefix = line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' ';

                return (
                  <tr key={idx} style={{ backgroundColor: bg }}>
                    <td
                      className="w-11 px-2 text-right select-none text-[11.5px] tabular-nums opacity-55 border-r"
                      style={{ borderColor: 'var(--ide-border-subtle)' }}
                    >
                      {line.oldLine ?? ''}
                    </td>
                    <td
                      className="w-11 px-2 text-right select-none text-[11.5px] tabular-nums opacity-55 border-r"
                      style={{ borderColor: 'var(--ide-border-subtle)' }}
                    >
                      {line.newLine ?? ''}
                    </td>
                    <td
                      className="w-5 text-center select-none font-semibold"
                      style={{ color: textColor }}
                    >
                      {prefix}
                    </td>
                    <td className="px-2 whitespace-pre" style={{ color: textColor }}>
                      {line.text || ' '}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
