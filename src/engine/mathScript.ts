import type { FileNode } from '../types/ide';

export type MathScriptStatement =
  | { type: 'line'; line: number; text: string }
  | { type: 'return'; line: number; expression: string }
  | { type: 'break' | 'continue'; line: number }
  | { type: 'if'; line: number; condition: string; body: MathScriptStatement[]; elseBody: MathScriptStatement[] }
  | { type: 'while'; line: number; condition: string; body: MathScriptStatement[] }
  | { type: 'doWhile'; line: number; condition: string; body: MathScriptStatement[] }
  | { type: 'for'; line: number; init: string; condition: string; update: string; body: MathScriptStatement[] }
  | { type: 'func'; line: number; name: string; params: string[]; body: MathScriptStatement[] }
  | { type: 'import'; line: number; path: string }
  | { type: 'jsImport'; line: number; path: string; alias: string };

function countLines(value: string): number {
  return (value.match(/\n/g) ?? []).length;
}

function splitTopLevel(value: string, separator: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let round = 0;
  let square = 0;
  let curly = 0;
  let quote = '';
  let escaped = false;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '(') round++;
    else if (ch === ')') round--;
    else if (ch === '[') square++;
    else if (ch === ']') square--;
    else if (ch === '{') curly++;
    else if (ch === '}') curly--;
    else if (ch === separator && round === 0 && square === 0 && curly === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts;
}

/** Parse the block-oriented Math language while leaving arithmetic expressions to mathjs. */
export function parseMathScript(source: string, baseLine = 1): MathScriptStatement[] {
  let index = 0;
  const lineAt = (position: number) => baseLine + countLines(source.slice(0, position));
  const skipInline = () => { while (index < source.length && /[ \t\r]/.test(source[index])) index++; };
  const skipWhitespace = () => { while (index < source.length && /\s/.test(source[index])) index++; };
  const skipSeparators = () => {
    while (index < source.length) {
      skipInline();
      if (source[index] === '\n' || source[index] === ';') { index++; continue; }
      if (source.startsWith('//', index)) {
        while (index < source.length && source[index] !== '\n') index++;
        continue;
      }
      break;
    }
  };
  const readBalanced = (open: string, close: string): string => {
    skipWhitespace();
    if (source[index] !== open) throw new Error(`Expected '${open}' at line ${lineAt(index)}`);
    const start = ++index;
    let depth = 1;
    let quote = '';
    let escaped = false;
    while (index < source.length) {
      const ch = source[index++];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === quote) quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === open) depth++;
      else if (ch === close && --depth === 0) return source.slice(start, index - 1);
    }
    throw new Error(`Unclosed '${open}' starting at line ${lineAt(start - 1)}`);
  };
  const readBlock = (): MathScriptStatement[] => {
    skipWhitespace();
    if (source[index] !== '{') throw new Error(`Expected '{' at line ${lineAt(index)}`);
    const blockStart = index;
    const inner = readBalanced('{', '}');
    const innerBaseLine = lineAt(blockStart) + 0;
    return parseMathScript(inner, innerBaseLine);
  };
  const wordAt = (word: string) => {
    const rest = source.slice(index);
    return new RegExp(`^${word}\\b`).test(rest);
  };
  const consumeWord = (word: string) => { index += word.length; };
  const readSimple = (): string => {
    const start = index;
    let round = 0, square = 0, curly = 0;
    let quote = '';
    let escaped = false;
    while (index < source.length) {
      const ch = source[index];
      if (quote) {
        index++;
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === quote) quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; index++; continue; }
      if (ch === '(') round++;
      else if (ch === ')') round = Math.max(0, round - 1);
      else if (ch === '[') square++;
      else if (ch === ']') square = Math.max(0, square - 1);
      else if (ch === '{') curly++;
      else if (ch === '}') {
        if (curly === 0 && round === 0 && square === 0) break;
        curly = Math.max(0, curly - 1);
      } else if (source.startsWith('//', index) && round === 0 && square === 0 && curly === 0) break;
      else if ((ch === '\n' || ch === ';') && round === 0 && square === 0 && curly === 0) break;
      index++;
    }
    return source.slice(start, index).trim();
  };

  const parseIf = (): MathScriptStatement => {
    const line = lineAt(index);
    consumeWord('if');
    skipWhitespace();
    const condition = readBalanced('(', ')').trim();
    const body = readBlock();
    skipWhitespace();
    let elseBody: MathScriptStatement[] = [];
    if (wordAt('else')) {
      consumeWord('else');
      skipWhitespace();
      if (wordAt('if')) elseBody = [parseIf()];
      else elseBody = readBlock();
    }
    return { type: 'if', line, condition, body, elseBody };
  };

  const statements: MathScriptStatement[] = [];
  while (index < source.length) {
    skipSeparators();
    if (index >= source.length) break;
    if (source[index] === '}') throw new Error(`Unexpected '}' at line ${lineAt(index)}`);
    const start = index;
    const line = lineAt(start);

    if (wordAt('if')) { statements.push(parseIf()); continue; }
    if (wordAt('for')) {
      consumeWord('for'); skipWhitespace();
      const header = readBalanced('(', ')');
      const [init = '', condition = '', update = ''] = splitTopLevel(header, ';');
      statements.push({ type: 'for', line, init, condition, update, body: readBlock() });
      continue;
    }
    if (wordAt('while')) {
      consumeWord('while'); skipWhitespace();
      const condition = readBalanced('(', ')').trim();
      statements.push({ type: 'while', line, condition, body: readBlock() });
      continue;
    }
    if (wordAt('do')) {
      consumeWord('do');
      const body = readBlock();
      skipSeparators();
      if (!wordAt('while')) throw new Error(`Expected 'while' after do-block at line ${lineAt(index)}`);
      consumeWord('while'); skipWhitespace();
      const condition = readBalanced('(', ')').trim();
      if (source[index] === ';') index++;
      statements.push({ type: 'doWhile', line, condition, body });
      continue;
    }
    if (wordAt('func')) {
      consumeWord('func'); skipWhitespace();
      const nameMatch = source.slice(index).match(/^([A-Za-z_][A-Za-z0-9_]*)/);
      if (!nameMatch) throw new Error(`A function name is required after 'func' at line ${line}`);
      const name = nameMatch[1]; index += name.length; skipInline();
      const params = splitTopLevel(readBalanced('(', ')'), ',').filter(Boolean);
      if (params.some((p) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(p))) throw new Error(`Invalid parameter list for ${name} at line ${line}`);
      statements.push({ type: 'func', line, name, params, body: readBlock() });
      continue;
    }
    if (wordAt('import')) {
      consumeWord('import');
      skipInline();
      if (wordAt('js')) {
        consumeWord('js');
        // readSimple() preserves internal whitespace and quoted filenames, so
        // workspace paths such as "./Personal Helper.js" remain intact.
        const declaration = readSimple().trim();
        const match = declaration.match(/^(?:\"([^\"]+)\"|'([^']+)')\s+as\s+([A-Za-z_][A-Za-z0-9_]*)\s*$/);
        if (!match) throw new Error(`JavaScript import must use: import js \"./module.js\" as alias (line ${line}).`);
        statements.push({ type: 'jsImport', line, path: match[1] ?? match[2], alias: match[3] });
      } else {
        const rawPath = readSimple().trim();
        const path = rawPath.replace(/^(\"|')(.+)\1$/, '$2').replace(/\s+\/\/.*$/, '').trim();
        statements.push({ type: 'import', line, path });
      }
      continue;
    }
    if (wordAt('return')) {
      consumeWord('return');
      statements.push({ type: 'return', line, expression: readSimple() });
      continue;
    }
    if (wordAt('break')) {
      consumeWord('break');
      statements.push({ type: 'break', line });
      continue;
    }
    if (wordAt('continue')) {
      consumeWord('continue');
      statements.push({ type: 'continue', line });
      continue;
    }

    const text = readSimple();
    if (text) statements.push({ type: 'line', line, text });
    else if (index === start) index++;
  }
  return statements;
}

/** Turn parenthesized comma lists into array literals without touching function calls. */
export function convertParenthesizedLists(expression: string): string {
  const chars = expression.split('');
  const stack: Array<{ start: number; directComma: boolean }> = [];
  let squareDepth = 0;
  let curlyDepth = 0;
  let quote = '';
  let escaped = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '[') squareDepth++;
    else if (ch === ']') squareDepth = Math.max(0, squareDepth - 1);
    else if (ch === '{') curlyDepth++;
    else if (ch === '}') curlyDepth = Math.max(0, curlyDepth - 1);
    else if (ch === '(') stack.push({ start: i, directComma: false });
    else if (ch === ',' && stack.length && squareDepth === 0 && curlyDepth === 0) stack[stack.length - 1].directComma = true;
    else if (ch === ')' && stack.length) {
      const item = stack.pop()!;
      if (item.directComma) {
        let previous = item.start - 1;
        while (previous >= 0 && /\s/.test(chars[previous])) previous--;
        const before = chars[previous] ?? '';
        const isCall = /[A-Za-z0-9_$)\]]/.test(before);
        if (!isCall) {
          chars[item.start] = '[';
          chars[i] = ']';
        }
      }
    }
  }
  return chars.join('');
}

export function getWorkspaceFilePath(file: FileNode, files: FileNode[]): string {
  const byId = new Map(files.map((item) => [item.id, item]));
  const parts: string[] = [];
  let current: FileNode | undefined = file;
  while (current) {
    parts.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return parts.join('/');
}

function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const part of path.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/').toLowerCase();
}

export function resolveMathImport(path: string, currentFilePath: string, files: FileNode[]): FileNode | undefined {
  const raw = path.replace(/^(["'])(.*)\1$/, '$2').trim();
  if (!raw) return undefined;
  const currentDir = currentFilePath.includes('/') ? currentFilePath.slice(0, currentFilePath.lastIndexOf('/')) : '';
  const candidates = [raw, `${raw}.ms`, `${raw}.math`];
  const resolved = candidates.flatMap((item) => [
    normalizePath(item.startsWith('/') ? item : `${currentDir}/${item}`),
    normalizePath(item),
  ]);
  const fileNodes = files.filter((file) => file.type === 'file' && (file.language === 'mathstudio' || /\.(ms|math)$/i.test(file.name)));
  for (const candidate of resolved) {
    const found = fileNodes.find((file) => normalizePath(getWorkspaceFilePath(file, files)) === candidate);
    if (found) return found;
  }
  const basename = raw.split(/[\\/]/).pop()?.toLowerCase().replace(/\.(ms|math)$/i, '');
  const matches = fileNodes.filter((file) => file.name.toLowerCase().replace(/\.(ms|math)$/i, '') === basename);
  return matches.length === 1 ? matches[0] : undefined;
}


/** Resolve a JavaScript workspace module without permitting traversal outside the workspace. */
export function resolveJavaScriptImport(path: string, currentFilePath: string, files: FileNode[]): FileNode | undefined {
  const raw = path.trim().replace(/\\/g, '/');
  if (!raw || /^(?:[a-z]+:|\/\/)/i.test(raw) || raw.startsWith('/')) return undefined;
  const base = currentFilePath.includes('/') ? currentFilePath.slice(0, currentFilePath.lastIndexOf('/')) : '';
  const parts = [...base.split('/').filter(Boolean)];
  for (const part of raw.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  const resolved = parts.join('/').toLowerCase();
  if (!/\.(?:js|mjs)$/.test(resolved)) return undefined;
  return files.find((file) => file.type === 'file'
    && /\.(?:js|mjs)$/i.test(file.name)
    && getWorkspaceFilePath(file, files).toLowerCase() === resolved);
}
