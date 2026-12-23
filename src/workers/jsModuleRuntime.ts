import type { FileNode } from '../types/ide';
import { MS_VISIBLE_JAVASCRIPT_EXPORTS } from '../data/javascriptBridgeManifest';

export interface JavaScriptRuntimeFile {
  id: string;
  name: string;
  type: 'file' | 'folder';
  parentId: string | null;
  content?: string;
  language?: string;
}

export interface JavaScriptRuntimeResult {
  logs: Array<{ level: 'log' | 'info' | 'warn' | 'error'; text: string }>;
  value?: unknown;
  exports?: string[];
  diagnostics: Array<{ filePath: string; message: string; line?: number; col?: number; severity: 'error' | 'warning' }>;
  durationMs: number;
}

// Captured at module-load time. The JavaScript Worker later replaces the global
// `Function` with a non-constructible arrow function (to block dynamic code),
// which makes `Function.prototype` undefined. Never read it lazily.
const nativeFunctionToString: (this: unknown) => string = Function.prototype.toString;

function isClassConstructor(value: unknown): boolean {
  try { return /^class[\s{]/.test(nativeFunctionToString.call(value)); }
  catch { return false; }
}

const MAX_MODULES = 40;
const MAX_SOURCE_LENGTH = 1_000_000;
const MAX_VALUE_DEPTH = 40;
const RESERVED_EXPORT_NAMES = new Set(['await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'let', 'new', 'null', 'package', 'private', 'protected', 'public', 'return', 'static', 'super', 'switch', 'this', 'throw', 'then', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield']);

interface ModuleToken {
  type: 'identifier' | 'string' | 'punctuation';
  value: string;
  start: number;
  end: number;
  line: number;
}

function skipQuotedSource(source: string, start: number, quote: string): number {
  let index = start + 1;
  let escaped = false;
  while (index < source.length) {
    const current = source[index++];
    if (escaped) escaped = false;
    else if (current === '\\') escaped = true;
    else if (current === quote) break;
  }
  return index;
}

function findTemplateExpressionEnd(source: string, start: number): number {
  let depth = 1;
  let index = start;
  while (index < source.length) {
    const current = source[index];
    if (current === '"' || current === "'") { index = skipQuotedSource(source, index, current); continue; }
    if (source.startsWith('//', index)) {
      index += 2;
      while (index < source.length && source[index] !== '\n') index++;
      continue;
    }
    if (source.startsWith('/*', index)) {
      index += 2;
      while (index < source.length && !source.startsWith('*/', index)) index++;
      index = Math.min(source.length, index + 2);
      continue;
    }
    if (current === '`') { index = skipTemplateSource(source, index); continue; }
    if (current === '{') depth++;
    else if (current === '}' && --depth === 0) return index;
    index++;
  }
  return source.length;
}

function skipTemplateSource(source: string, start: number): number {
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === '\\') { index += 2; continue; }
    if (source[index] === '`') return index + 1;
    if (source.startsWith('${', index)) {
      const end = findTemplateExpressionEnd(source, index + 2);
      index = Math.min(source.length, end + 1);
      continue;
    }
    index++;
  }
  return source.length;
}

function tokenizeModule(source: string): ModuleToken[] {
  const tokens: ModuleToken[] = [];
  let i = 0;
  let line = 1;
  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) { if (ch === '\n') line++; i++; continue; }
    if (source.startsWith('//', i)) {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    if (source.startsWith('/*', i)) {
      i += 2;
      while (i < source.length && !source.startsWith('*/', i)) { if (source[i] === '\n') line++; i++; }
      i = Math.min(source.length, i + 2);
      continue;
    }
    if (ch === '"' || ch === "'") {
      const start = i;
      const quote = ch;
      i++;
      let escaped = false;
      while (i < source.length) {
        const current = source[i++];
        if (current === '\n') line++;
        if (escaped) escaped = false;
        else if (current === '\\') escaped = true;
        else if (current === quote) break;
      }
      const raw = source.slice(start, i);
      let value = raw.slice(1, raw.endsWith(quote) ? -1 : undefined);
      if (quote === '"') {
        try { value = JSON.parse(raw); } catch { /* Parser diagnostics will report malformed strings. */ }
      } else {
        value = value.replace(/\\'/g, "'").replace(/\\\\/g, '\\').replace(/\\n/g, '\n').replace(/\\r/g, '\r');
      }
      tokens.push({ type: 'string', value, start, end: i, line });
      continue;
    }
    if (ch === '`') {
      // Template text is not executable, but ${...} expressions are. Tokenize
      // those expressions recursively so import() cannot hide inside a template.
      i++;
      while (i < source.length) {
        const current = source[i];
        if (current === '\\') { i += 2; continue; }
        if (current === '`') { i++; break; }
        if (source.startsWith('${', i)) {
          const expressionStart = i + 2;
          const expressionEnd = findTemplateExpressionEnd(source, expressionStart);
          const expression = source.slice(expressionStart, expressionEnd);
          const baseLine = line;
          const nestedTokens = tokenizeModule(expression);
          tokens.push(...nestedTokens.map((nested) => ({
            ...nested,
            start: nested.start + expressionStart,
            end: nested.end + expressionStart,
            line: nested.line + baseLine - 1,
          })));
          line += (source.slice(expressionStart, expressionEnd + 1).match(/\n/g) ?? []).length;
          i = Math.min(source.length, expressionEnd + 1);
          continue;
        }
        if (current === '\n') line++;
        i++;
      }
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i++;
      while (i < source.length && /[A-Za-z0-9_$]/.test(source[i])) i++;
      tokens.push({ type: 'identifier', value: source.slice(start, i), start, end: i, line });
      continue;
    }
    tokens.push({ type: 'punctuation', value: ch, start: i, end: i + 1, line });
    i++;
  }
  return tokens;
}

function staticModuleSpecifiers(source: string): Array<{ start: number; end: number; specifier: string }> {
  const tokens = tokenizeModule(source);
  const found: Array<{ start: number; end: number; specifier: string }> = [];
  let curlyDepth = 0;

  const findFromSpecifier = (startIndex: number): ModuleToken | undefined => {
    let round = 0;
    let square = 0;
    let curly = 0;
    for (let cursor = startIndex; cursor < Math.min(tokens.length, startIndex + 200); cursor++) {
      const current = tokens[cursor];
      if (current.value === ';' && round === 0 && square === 0 && curly === 0) break;
      if (round === 0 && square === 0 && curly === 0
        && current.type === 'identifier' && current.value === 'from'
        && tokens[cursor + 1]?.type === 'string') return tokens[cursor + 1];
      if (current.value === '(') round++;
      else if (current.value === ')') round = Math.max(0, round - 1);
      else if (current.value === '[') square++;
      else if (current.value === ']') square = Math.max(0, square - 1);
      else if (current.value === '{') curly++;
      else if (current.value === '}') curly = Math.max(0, curly - 1);
    }
    return undefined;
  };

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token.value === '{') { curlyDepth++; continue; }
    if (token.value === '}') { curlyDepth = Math.max(0, curlyDepth - 1); continue; }
    if (token.value === 'import') {
      const previous = tokens[index - 1];
      if (previous?.value === '.') continue; // Property name, not the import operator.
      const next = tokens[index + 1];
      if (next?.value === '(') {
        // `import()` is also a valid object/class method name. A method
        // declaration has `(...) {` immediately after its parameter list;
        // a dynamic import expression does not.
        let depth = 0;
        let closeIndex = -1;
        for (let cursor = index + 1; cursor < tokens.length; cursor++) {
          if (tokens[cursor].value === '(') depth++;
          else if (tokens[cursor].value === ')' && --depth === 0) { closeIndex = cursor; break; }
        }
        if (closeIndex >= 0 && tokens[closeIndex + 1]?.value === '{') continue;
        throw new Error('Dynamic import() is disabled in the offline JavaScript sandbox. Use a static workspace import.');
      }
      if (next?.value === '.') continue; // import.meta
      if (curlyDepth !== 0) continue;
      if (next?.type === 'string') {
        found.push({ start: next.start, end: next.end, specifier: next.value });
        continue;
      }
      const specifier = findFromSpecifier(index + 1);
      if (specifier) found.push({ start: specifier.start, end: specifier.end, specifier: specifier.value });
      continue;
    }
    if (token.value === 'export' && curlyDepth === 0) {
      // Only `export * from` and `export { ... } from` are re-export forms.
      // Do not scan ordinary export declarations: their object literals may
      // legitimately contain a property named `from`.
      const next = tokens[index + 1];
      if (next?.value !== '{' && next?.value !== '*') continue;
      const specifier = findFromSpecifier(index + 1);
      if (specifier) found.push({ start: specifier.start, end: specifier.end, specifier: specifier.value });
    }
  }
  return found;
}

function pathParts(value: string): string[] {
  return value.replace(/\\/g, '/').split('/').filter(Boolean);
}

function resolveRelativePath(fromPath: string, specifier: string): string {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    throw new Error(`Only relative workspace imports are supported here; received '${specifier}'.`);
  }
  const parts = pathParts(fromPath).slice(0, -1);
  for (const part of pathParts(specifier)) {
    if (part === '.') continue;
    if (part === '..') {
      if (!parts.length) throw new Error(`Import '${specifier}' escapes the workspace root.`);
      parts.pop();
    } else parts.push(part);
  }
  return parts.join('/');
}

function decodeBridgeValue(value: unknown, seen = new Set<object>(), depth = 0): unknown {
  if (depth > MAX_VALUE_DEPTH) throw new Error('JavaScript bridge value exceeds the maximum nesting depth.');
  if (value === null || value === undefined || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return value;
  if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
    throw new Error(`Unsupported JavaScript bridge value type: ${typeof value}. Return only data values.`);
  }
  if (typeof value !== 'object') throw new Error('Unsupported JavaScript bridge value.');
  const objectValue = value as object;
  if (seen.has(objectValue)) throw new Error('Cyclic objects cannot cross the JavaScript bridge.');
  seen.add(objectValue);
  try {
    if (ArrayBuffer.isView(value)) {
      const view = value as unknown as { length?: number; [index: number]: unknown };
      if (typeof view.length === 'number') return Array.from({ length: view.length }, (_, index) => decodeBridgeValue(view[index], seen, depth + 1));
      throw new Error('This typed array format is not supported by the bridge.');
    }
    if (Array.isArray(value)) return value.map((item) => decodeBridgeValue(item, seen, depth + 1));
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      const candidate = value as { isMatrix?: boolean; toArray?: () => unknown; isUnit?: boolean };
      if (candidate.isMatrix && typeof candidate.toArray === 'function') return decodeBridgeValue(candidate.toArray(), seen, depth + 1);
      if (candidate.isUnit) throw new Error('Math Studio units must be converted to a plain number or string before calling JavaScript.');
      throw new Error('Only plain objects, arrays, typed arrays, and primitive values can cross the JavaScript bridge.');
    }
    const result: Record<string, unknown> = Object.create(null);
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = decodeBridgeValue(item, seen, depth + 1);
    }
    return result;
  } finally {
    seen.delete(objectValue);
  }
}

function displayError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

export class JavaScriptWorkspaceRuntime {
  private readonly files: FileNode[];
  private readonly byPath = new Map<string, FileNode>();
  private readonly allowedPackages: Record<string, Record<string, unknown>>;
  private readonly packageUrls = new Map<string, string>();
  private readonly moduleUrls = new Map<string, string>();
  private readonly blobPaths = new Map<string, string>();
  private readonly activeStack = new Set<string>();
  private readonly createdUrls: string[] = [];

  constructor(files: FileNode[], allowedPackages: Record<string, Record<string, unknown>>) {
    this.files = files;
    this.allowedPackages = allowedPackages;
    const byId = new Map(files.map((file) => [file.id, file]));
    for (const file of files) {
      if (file.type !== 'file' || !/\.(?:js|mjs)$/i.test(file.name)) continue;
      const path: string[] = [file.name];
      let parent = file.parentId ? byId.get(file.parentId) : undefined;
      while (parent) { path.unshift(parent.name); parent = parent.parentId ? byId.get(parent.parentId) : undefined; }
      this.byPath.set(path.join('/').toLowerCase(), file);
    }
  }

  private createBlob(source: string, path: string): string {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    this.createdUrls.push(url);
    this.blobPaths.set(url, path);
    return url;
  }

  private packageUrl(name: string): string {
    const cached = this.packageUrls.get(name);
    if (cached) return cached;
    const pkg = this.allowedPackages[name];
    if (!pkg) throw new Error(`Package '${name}' is not in the application's JavaScript dependency allowlist.`);
    const safeNames = Object.keys(pkg).filter((key) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) && !RESERVED_EXPORT_NAMES.has(key));
    const declarations = safeNames.map((key) => `export const ${key} = globalThis.__mathStudioAllowedPackages[${JSON.stringify(name)}][${JSON.stringify(key)}];`).join('\n');
    const source = `const __pkg = globalThis.__mathStudioAllowedPackages[${JSON.stringify(name)}];\nexport default __pkg;\n${declarations}`;
    const url = this.createBlob(source, `npm:${name}`);
    this.packageUrls.set(name, url);
    return url;
  }

  async loadModule(path: string): Promise<{ url: string; file: FileNode }> {
    const normalized = path.replace(/\\/g, '/').toLowerCase();
    const cached = this.moduleUrls.get(normalized);
    if (cached) {
      const file = this.byPath.get(normalized);
      if (!file) throw new Error(`Workspace module '${path}' disappeared during execution.`);
      return { url: cached, file };
    }
    if (this.activeStack.has(normalized)) throw new Error(`Circular JavaScript module import detected at '${path}'.`);
    if (this.moduleUrls.size >= MAX_MODULES) throw new Error(`JavaScript module limit (${MAX_MODULES}) exceeded.`);
    const file = this.byPath.get(normalized);
    if (!file) throw new Error(`Cannot resolve JavaScript workspace module '${path}'.`);
    const source = file.content ?? '';
    if (source.length > MAX_SOURCE_LENGTH) throw new Error(`JavaScript source '${path}' exceeds the 1 MB execution limit.`);
    this.activeStack.add(normalized);
    try {
      const specifiers = staticModuleSpecifiers(source);
      let rewritten = source;
      const replacements: Array<{ start: number; end: number; value: string }> = [];
      for (const spec of specifiers) {
        let url: string;
        if (spec.specifier.startsWith('./') || spec.specifier.startsWith('../')) {
          const resolvedPath = resolveRelativePath(path, spec.specifier);
          const resolvedKey = resolvedPath.toLowerCase();
          const candidatePath = this.byPath.has(resolvedKey)
            ? resolvedPath
            : this.byPath.has(`${resolvedKey}.js`)
              ? `${resolvedPath}.js`
              : this.byPath.has(`${resolvedKey}.mjs`)
                ? `${resolvedPath}.mjs`
                : resolvedPath;
          const child = await this.loadModule(candidatePath);
          url = child.url;
        } else {
          url = this.packageUrl(spec.specifier);
        }
        replacements.push({ start: spec.start, end: spec.end, value: JSON.stringify(url) });
      }
      replacements.sort((a, b) => b.start - a.start);
      for (const replacement of replacements) {
        rewritten = `${rewritten.slice(0, replacement.start)}${replacement.value}${rewritten.slice(replacement.end)}`;
      }
      const url = this.createBlob(rewritten, path);
      this.moduleUrls.set(normalized, url);
      return { url, file };
    } finally {
      this.activeStack.delete(normalized);
    }
  }

  async run(filePath: string): Promise<JavaScriptRuntimeResult> {
    const started = performance.now();
    const logs: JavaScriptRuntimeResult['logs'] = [];
    const diagnostics: JavaScriptRuntimeResult['diagnostics'] = [];
    const root = await this.loadModule(filePath);
    const nativeConsole = globalThis.console;
    const log = (level: JavaScriptRuntimeResult['logs'][number]['level'], values: unknown[]) => {
      const text = values.map((value) => {
        try { return typeof value === 'string' ? value : JSON.stringify(decodeBridgeValue(value)); }
        catch { return displayError(value); }
      }).join(' ');
      logs.push({ level, text });
    };
    try {
      globalThis.console = {
        ...nativeConsole,
        log: (...values: unknown[]) => log('log', values),
        info: (...values: unknown[]) => log('info', values),
        warn: (...values: unknown[]) => log('warn', values),
        error: (...values: unknown[]) => log('error', values),
      } as Console;
      const namespace = await import(/* @vite-ignore */ root.url) as Record<string, unknown>;
      let value: unknown;
      const entry = typeof namespace.main === 'function'
        ? namespace.main
        : typeof namespace.default === 'function'
          ? namespace.default
          : undefined;
      if (entry) value = await (entry as () => unknown)();
      const safeValue = value === undefined ? undefined : decodeBridgeValue(value);
      const exportedNames = Object.keys(namespace);
      return { logs, value: safeValue, exports: exportedNames, diagnostics, durationMs: performance.now() - started };
    } catch (error) {
      const rawMessage = displayError(error);
      const stack = error instanceof Error ? error.stack ?? '' : '';
      const stackMatch = [...stack.matchAll(/(blob:[^\s)]+):(\d+):(\d+)/g)].pop();
      const mappedPath = stackMatch ? this.blobPaths.get(stackMatch[1]) ?? filePath : filePath;
      const message = rawMessage.replace(/blob:[^\s)]+/g, (url) => this.blobPaths.get(url) ?? url);
      diagnostics.push({
        filePath: mappedPath,
        message,
        line: stackMatch ? Math.max(1, Number(stackMatch[2])) : undefined,
        col: stackMatch ? Math.max(1, Number(stackMatch[3])) : undefined,
        severity: 'error',
      });
      return { logs, diagnostics, durationMs: performance.now() - started };
    } finally {
      globalThis.console = nativeConsole;
      this.dispose();
    }
  }

  async callAsyncExport(filePath: string, exportName: string, args: unknown[] = []): Promise<unknown> {
    const { url } = await this.loadModule(filePath);
    const namespace = await import(/* @vite-ignore */ url) as Record<string, unknown>;
    const value = namespace[exportName];
    if (typeof value !== 'function') throw new Error(`JavaScript module does not export a function named '${exportName}'.`);
    const safeArgs = decodeBridgeValue(args) as unknown[];
    const result = await (value as (...values: unknown[]) => unknown)(...safeArgs);
    return decodeBridgeValue(result);
  }

  async loadBridgeExports(
    filePath: string,
    allowedExports?: readonly string[],
  ): Promise<Record<string, (...args: unknown[]) => unknown> & { readonly __msBridgeNonFunctionExports?: readonly string[] }> {
    const { url } = await this.loadModule(filePath);
    const namespace = await import(/* @vite-ignore */ url) as Record<string, unknown>;
    const candidateNames = allowedExports
      ? [...allowedExports]
      : Object.keys(namespace).filter((name) => name !== 'default');
    const result: Record<string, (...args: unknown[]) => unknown> = Object.create(null);
    const nonFunctionExports = new Set<string>();

    for (const name of candidateNames) {
      if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) || RESERVED_EXPORT_NAMES.has(name)
        || name === '__proto__' || name === '__msBridgeNonFunctionExports' || name === 'constructor' || name === 'prototype') {
        throw new Error(`JavaScript export name '${name}' is not allowed through the MS bridge.`);
      }
      const value = namespace[name];
      if (typeof value !== 'function') {
        if (allowedExports) throw new Error(`Strict bridge policy exposes '${name}', but '${filePath}' does not export a function with that name.`);
        nonFunctionExports.add(name);
        continue;
      }
      // ES classes are constructors, not callable functions. Require a named
      // wrapper function to keep values and invocation semantics predictable.
      if (isClassConstructor(value)) {
        nonFunctionExports.add(name);
        continue;
      }

      result[name] = (...args: unknown[]) => {
        const convertedArgs = decodeBridgeValue(args) as unknown[];
        const returned = (value as (...values: unknown[]) => unknown)(...convertedArgs);
        if (returned && (typeof returned === 'object' || typeof returned === 'function') && typeof (returned as { then?: unknown }).then === 'function') {
          throw new Error('Async JavaScript exports are not supported by the v1 MS bridge. Use a synchronous exported function.');
        }
        return decodeBridgeValue(returned);
      };
    }

    if (Object.keys(result).length === 0) {
      throw new Error(
        `JavaScript module '${filePath}' does not export any named synchronous functions usable from MS. ` +
        'Export a function (not only a class or constant), then call it with import js "./file.js" as alias.',
      );
    }
    Object.defineProperty(result, '__msBridgeNonFunctionExports', {
      value: [...nonFunctionExports], enumerable: false, configurable: false, writable: false,
    });
    return result;
  }

  describeBlob(url: string): string | undefined { return this.blobPaths.get(url); }
  dispose(): void {
    this.createdUrls.forEach((url) => URL.revokeObjectURL(url));
    this.createdUrls.length = 0;
    this.moduleUrls.clear();
    this.packageUrls.clear();
    this.blobPaths.clear();
  }
}

export function getWorkspaceFilePath(file: FileNode, files: FileNode[]): string {
  const byId = new Map(files.map((item) => [item.id, item]));
  const parts = [file.name];
  let parent = file.parentId ? byId.get(file.parentId) : undefined;
  while (parent) { parts.unshift(parent.name); parent = parent.parentId ? byId.get(parent.parentId) : undefined; }
  return parts.join('/');
}

export function findFileByWorkspacePath(path: string, files: FileNode[]): FileNode | undefined {
  const wanted = path.replace(/\\/g, '/').toLowerCase();
  const byId = new Map(files.map((file) => [file.id, file]));
  return files.find((file) => {
    if (file.type !== 'file') return false;
    return getWorkspaceFilePath(file, files).replace(/\\/g, '/').toLowerCase() === wanted;
  });
}

export function bridgeManifestFromFiles(_files: FileNode[]): Record<string, string[]> {
  // Used only when the build is configured for strict-manifest mode. In the
  // default workspace-direct mode any in-workspace module can expose named
  // synchronous function exports without editing this map or a JSON file.
  const result: Record<string, string[]> = Object.create(null);
  for (const [path, names] of Object.entries(MS_VISIBLE_JAVASCRIPT_EXPORTS)) {
    result[path.replace(/\\/g, '/').toLowerCase()] = [...names];
  }
  return result;
}

export function findJavaScriptImports(source: string): Array<{ path: string; alias: string }> {
  const found: Array<{ path: string; alias: string }> = [];
  const pattern = /^\s*import\s+js\s+(?:"([^"]+)"|'([^']+)')\s+as\s+([A-Za-z_][A-Za-z0-9_]*)\s*;?\s*(?:\/\/.*)?$/gm;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) found.push({ path: match[1] ?? match[2], alias: match[3] });
  return found;
}

export function createWorkerSafeScope(scope: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = Object.create(null);
  for (const [key, value] of Object.entries(scope)) {
    if (typeof value === 'function') continue;
    try { result[key] = decodeBridgeValue(value); } catch { /* Omit values that cannot be safely cloned. */ }
  }
  return result;
}

export function formatRuntimeException(error: unknown, blobPath: (url: string) => string | undefined): string {
  return displayError(error).replace(/blob:[^\s)]+/g, (url) => blobPath(url) ?? url);
}
