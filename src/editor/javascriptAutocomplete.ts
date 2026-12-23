import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';

const JAVASCRIPT_GLOBALS = [
  'Array', 'ArrayBuffer', 'BigInt', 'Boolean', 'Date', 'Error', 'EvalError', 'FinalizationRegistry',
  'Float32Array', 'Float64Array', 'Int8Array', 'Int16Array', 'Int32Array', 'Intl', 'JSON', 'Map',
  'Math', 'Number', 'Object', 'Promise', 'Proxy', 'RangeError', 'ReferenceError', 'Reflect', 'RegExp',
  'Set', 'String', 'Symbol', 'SyntaxError', 'TypeError', 'URIError', 'URL', 'URLSearchParams',
  'WeakMap', 'WeakRef', 'WeakSet', 'console', 'globalThis', 'setTimeout', 'clearTimeout',
  'setInterval', 'clearInterval', 'queueMicrotask', 'structuredClone', 'TextEncoder', 'TextDecoder',
  'crypto', 'self',
];

const KEYWORDS = [
  'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
  'default', 'delete', 'do', 'else', 'export', 'extends', 'false', 'finally', 'for', 'from',
  'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'null', 'of', 'return', 'static',
  'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'undefined', 'var', 'void',
  'while', 'yield',
];

const SNIPPETS: Completion[] = [
  { label: 'function', type: 'keyword', detail: 'Function declaration', apply: 'function name(parameters) {\n  \n}' },
  { label: 'arrow', type: 'snippet', detail: 'Arrow function', apply: 'const name = (value) => {\n  return value;\n};' },
  { label: 'class', type: 'class', detail: 'Class with constructor', apply: 'class Name {\n  constructor(value) {\n    this.value = value;\n  }\n}' },
  { label: 'ifelse', type: 'snippet', detail: 'If / else conditional', apply: 'if (condition) {\n  // true branch\n} else {\n  // false branch\n}' },
  { label: 'forloop', type: 'snippet', detail: 'For loop', apply: 'for (let index = 0; index < count; index++) {\n  // work\n}' },
  { label: 'while', type: 'snippet', detail: 'While loop', apply: 'while (condition) {\n  // work\n}' },
  { label: 'forof', type: 'snippet', detail: 'For...of loop', apply: 'for (const item of items) {\n  console.log(item);\n}' },
  { label: 'trycatch', type: 'snippet', detail: 'Try / catch', apply: 'try {\n  // work\n} catch (error) {\n  console.error(error);\n} finally {\n  // cleanup\n}' },
  { label: 'async', type: 'snippet', detail: 'Async function', apply: 'async function main() {\n  const value = await Promise.resolve(42);\n  return value;\n}' },
  { label: 'import', type: 'keyword', detail: 'ES module import', apply: 'import { name } from "./module.js";' },
  { label: 'import namespace', type: 'snippet', detail: 'Namespace import', apply: 'import * as helpers from "./helpers.js";' },
  { label: 'export function', type: 'keyword', detail: 'Named module export', apply: 'export function name(value) {\n  return value;\n}' },
];

const MATHJS_EXPORTS = [
  'abs', 'add', 'ceil', 'combinations', 'cross', 'det', 'divide', 'dot', 'exp', 'factorial',
  'floor', 'log', 'matrix', 'mean', 'median', 'mod', 'multiply', 'norm', 'ones', 'pinv',
  'pow', 'prod', 'range', 'round', 'sin', 'sqrt', 'std', 'subtract', 'sum', 'transpose', 'variance', 'zeros',
];

export function createJavaScriptAutocomplete(getWorkspacePaths: () => string[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const beforeString = context.matchBefore(/["'][^"'\n]*$/);
    const beforeLine = context.state.doc.lineAt(context.pos).text.slice(0, context.pos - context.state.doc.lineAt(context.pos).from);
    if (beforeString && /(?:from|import)\s+["'][^"']*$/.test(beforeLine)) {
      const options = [
        ...getWorkspacePaths().map((path) => ({
          label: path,
          type: 'file' as const,
          apply: path,
          detail: 'Workspace module',
        })),
        { label: 'mathjs', type: 'namespace' as const, detail: 'Bundled and host-allowlisted package' },
      ];
      return { from: beforeString.from + 1, options, validFor: /[^"']*/ };
    }

    const word = context.matchBefore(/[A-Za-z_$][\w$]*/);
    if (!word && !context.explicit) return null;
    const source = context.state.doc.toString();
    const localNames = new Set<string>();
    const declarationPattern = /\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g;
    let match: RegExpExecArray | null;
    while ((match = declarationPattern.exec(source)) !== null) localNames.add(match[1]);
    const importPattern = /\bimport\s+(?:\{([^}]+)\}|([A-Za-z_$][\w$]*))\s+from/g;
    while ((match = importPattern.exec(source)) !== null) {
      const names = match[1] ? match[1].split(',').map((item) => item.trim().split(/\s+as\s+/).pop() ?? '') : [match[2] ?? ''];
      names.forEach((name) => { if (/^[A-Za-z_$][\w$]*$/.test(name)) localNames.add(name); });
    }

    const candidates: Completion[] = [
      ...KEYWORDS.map((label) => ({ label, type: 'keyword' as const })),
      ...JAVASCRIPT_GLOBALS.map((label) => ({ label, type: 'variable' as const, detail: 'ECMAScript / Worker global' })),
      ...[...localNames].map((label) => ({ label, type: 'variable' as const, detail: 'Workspace symbol' })),
      ...SNIPPETS,
    ];
    if (/\bfrom\s+["']mathjs["']/.test(source) || /\bimport\s+["']mathjs["']/.test(source)) {
      candidates.push(...MATHJS_EXPORTS.map((label) => ({ label, type: 'function' as const, detail: 'Bundled mathjs export' })));
    }
    const unique = new Map<string, Completion>();
    candidates.forEach((candidate) => unique.set(candidate.label, candidate));
    return {
      from: word?.from ?? context.pos,
      options: [...unique.values()],
      validFor: /^[\w$]*$/,
    };
  };
}
