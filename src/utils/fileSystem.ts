import JSZip from 'jszip';
import { FileNode, LanguageId, SymbolItem, DiagnosticItem } from '../types/ide';

export function detectLanguage(filename: string): LanguageId {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.ms') || lower.endsWith('.math')) return 'mathstudio';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.tex') || lower.endsWith('.latex')) return 'latex';
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) return 'csv';
  if (lower.endsWith('.json') || lower.endsWith('.jsonc')) return 'json';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown';
  return 'plaintext';
}

export function getLanguageLabel(lang: LanguageId): string {
  switch (lang) {
    case 'mathstudio':
      return 'MathStudio';
    case 'latex':
      return 'LaTeX';
    case 'csv':
      return 'CSV';
    case 'json':
      return 'JSON';
    case 'markdown':
      return 'Markdown';
    case 'javascript':
      return 'JavaScript';
    default:
      return 'Plain Text';
  }
}

export function getNodePath(nodeId: string, files: FileNode[]): string {
  const byId = new Map(files.map((f) => [f.id, f]));
  const parts: string[] = [];
  let current = byId.get(nodeId);
  while (current) {
    parts.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return parts.join('/');
}

export function getNodePathParts(nodeId: string, files: FileNode[]): string[] {
  const byId = new Map(files.map((f) => [f.id, f]));
  const parts: string[] = [];
  let current = byId.get(nodeId);
  while (current) {
    parts.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return parts;
}

export function findNodeByPath(path: string, files: FileNode[]): FileNode | undefined {
  const clean = path.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!clean) return undefined;
  return files.find((f) => getNodePath(f.id, files) === clean);
}

export function sortNodes(nodes: FileNode[]): FileNode[] {
  return [...nodes].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

export function getDescendantIds(folderId: string, files: FileNode[]): string[] {
  const result: string[] = [];
  const children = files.filter((f) => f.parentId === folderId);
  for (const child of children) {
    result.push(child.id);
    if (child.type === 'folder') {
      result.push(...getDescendantIds(child.id, files));
    }
  }
  return result;
}

export function isDescendantOf(nodeId: string, potentialParentId: string | null, files: FileNode[]): boolean {
  if (!potentialParentId) return false;
  if (nodeId === potentialParentId) return true;
  const byId = new Map(files.map((f) => [f.id, f]));
  let current = byId.get(potentialParentId);
  while (current) {
    if (current.id === nodeId) return true;
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return false;
}

export function makeUniqueId(prefix = 'node'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function downloadSingleFile(file: FileNode): void {
  const blob = new Blob([file.content ?? ''], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportLatexDocument(file: FileNode): void {
  const lines = (file.content ?? '').split('\n');
  const body = lines
    .map((raw) => {
      const trimmed = raw.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('## ')) return `\\subsection*{${trimmed.slice(3)}}`;
      if (trimmed.startsWith('# ')) return `\\section*{${trimmed.slice(2)}}`;
      if (trimmed.startsWith('//')) return `% ${trimmed.slice(2).trim()}`;
      if (trimmed.startsWith('"') && trimmed.endsWith('"')) return trimmed.slice(1, -1);
      return `\\[\n  ${trimmed.replace(/\*/g, ' \\cdot ')}\n\\]`;
    })
    .filter(Boolean)
    .join('\n\n');

  const tex = `\\documentclass[11pt]{article}
\\usepackage{amsmath, amssymb}
\\usepackage[margin=1in]{geometry}
\\begin{document}
${body}
\\end{document}
`;
  const blob = new Blob([tex], { type: 'application/x-tex;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name.replace(/\.[^.]+$/, '') + '.tex';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadWorkspaceZip(files: FileNode[], projectName = 'mathstudio-worksheets'): Promise<void> {
  const zip = new JSZip();
  files.forEach((node) => {
    const path = getNodePath(node.id, files);
    if (node.type === 'file') {
      zip.file(path, node.content ?? '');
      if (node.styles && node.styles.length > 0) {
        zip.file(`${path}.styles.json`, JSON.stringify({ styles: node.styles, lineStyles: node.lineStyles }, null, 2));
      }
    } else {
      zip.folder(path);
    }
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function extractSymbols(file: FileNode | undefined): SymbolItem[] {
  if (!file || file.type !== 'file') return [];
  const text = file.content ?? '';
  const lines = text.split('\n');
  const lang = file.language ?? detectLanguage(file.name);
  const symbols: SymbolItem[] = [];

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const line = rawLine.trim();

    if (lang === 'mathstudio' || lang === 'markdown') {
      const mdHeading = line.match(/^(#{1,3})\s+(.+)/);
      if (mdHeading) {
        symbols.push({ name: mdHeading[2], kind: 'heading', line: lineNum });
        return;
      }
    }

    if (lang === 'mathstudio') {
      const blockFnMatch = line.match(/^func\s+([A-Za-z_][\w]*)\s*\(([^)]*)\)/);
      if (blockFnMatch) {
        symbols.push({ name: `${blockFnMatch[1]}(${blockFnMatch[2]})`, kind: 'function', line: lineNum });
        return;
      }
      const fnMatch = line.match(/^([A-Za-z_][\w]*\s*\([^)]*\))\s*=/);
      if (fnMatch) {
        symbols.push({ name: fnMatch[1], kind: 'function', line: lineNum });
        return;
      }
      const varMatch = line.match(/^([A-Za-z_][\w]*|[\u0621-\u064A])\s*=/);
      if (varMatch) {
        symbols.push({ name: varMatch[1], kind: 'variable', line: lineNum });
      }
    } else if (lang === 'json') {
      const keyMatch = rawLine.match(/^\s{2}"([^"]+)"\s*:/);
      if (keyMatch) symbols.push({ name: keyMatch[1], kind: 'key', line: lineNum });
    }
  });

  return symbols;
}

export function scanWorkspaceDiagnostics(files: FileNode[]): DiagnosticItem[] {
  const diagnostics: DiagnosticItem[] = [];

  for (const file of files) {
    if (file.type !== 'file') continue;
    const content = file.content ?? '';
    const lang = file.language ?? detectLanguage(file.name);
    const filePath = getNodePath(file.id, files);

    if (lang === 'json') {
      try {
        JSON.parse(content);
      } catch (err) {
        diagnostics.push({
          id: `${file.id}-json`,
          fileId: file.id,
          filePath,
          line: 1,
          col: 1,
          severity: 'error',
          message: err instanceof Error ? err.message : 'Invalid JSON syntax',
          source: 'json',
        });
      }
    }
  }

  return diagnostics;
}

export interface DiffLine {
  type: 'context' | 'add' | 'del';
  oldLine?: number;
  newLine?: number;
  text: string;
}

export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split('\n');
  const b = newText.split('\n');
  const m = a.length;
  const n = b.length;

  if (m * n > 250000) {
    const out: DiffLine[] = [];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && a[i] === b[i]) {
        out.push({ type: 'context', oldLine: i + 1, newLine: i + 1, text: a[i] });
      } else {
        if (i < m) out.push({ type: 'del', oldLine: i + 1, text: a[i] });
        if (i < n) out.push({ type: 'add', newLine: i + 1, text: b[i] });
      }
    }
    return out;
  }

  const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'context', oldLine: i + 1, newLine: j + 1, text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'del', oldLine: i + 1, text: a[i] });
      i++;
    } else {
      result.push({ type: 'add', newLine: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: 'del', oldLine: i + 1, text: a[i] });
    i++;
  }
  while (j < n) {
    result.push({ type: 'add', newLine: j + 1, text: b[j] });
    j++;
  }
  return result;
}
