import type { FileNode } from '../types/ide';

const JS_STARTER_FILES: Array<{ name: string; content: string }> = [
  {
    name: 'app.js',
    content: `// JavaScript module: keep JavaScript exports in this file only.
export function add(a, b) {
  return a + b;
}
`,
  },
  {
    name: 'run.ms',
    content: `# Math Studio worksheet: call the sibling app.js module
import js "./app.js" as app

answer = app.add(2, 40)
// Expected visible result: 42
`,
  },
  {
    name: 'JavaScript Quick Start.js',
    content: `// JavaScript in Math Studio runs in an isolated browser Worker.\n// The browser provides the JavaScript engine (JIT); this is not Node.js.\n\nconst greeting = "Hello from JavaScript";\nconst numbers = [1, 2, 3, 4];\n\nexport function double(value) {\n  return value * 2;\n}\n\nconsole.log(greeting);\nconsole.log(numbers.map(double));\n\nexport function main() {\n  return { greeting, doubled: numbers.map(double) };\n}\n`,
  },
  {
    name: 'Variables Functions and Scope.js',
    content: `// Variables, closures, arrow functions, and lexical scope.\nconst base = 10;\nlet counter = 0;\n\nexport const addBase = (value) => value + base;\n\nexport function makeCounter(start = 0) {\n  let current = start;\n  return () => ++current;\n}\n\nconst next = makeCounter(2);\nconsole.log(addBase(5), next(), next());\n`,
  },
  {
    name: 'Arrays Objects and Destructuring.js',
    content: `const values = [2, 4, 6];\nconst doubled = values.map((value) => value * 2);\nconst profile = { name: "Ada", scores: doubled };\nconst { name, scores } = profile;\nconst extended = [...scores, 16];\n\nexport function summarize(items) {\n  return { count: items.length, total: items.reduce((sum, value) => sum + value, 0) };\n}\n\nconsole.log(name, summarize(extended));\n`,
  },
  {
    name: 'Classes and Instances.js',
    content: `export class Calculator {\n  constructor(initial = 0) {\n    this.value = initial;\n  }\n  add(amount) { this.value += amount; return this.value; }\n  square() { return this.value * this.value; }\n}\n\nexport function squareWithCalculator(value) {\n  const calculator = new Calculator(value);\n  return calculator.square();\n}\n\nconst calculator = new Calculator(3);\nconsole.log(calculator.add(2), calculator.square());\n`,
  },
  {
    name: 'Modules and Exports.js',
    content: `// Named exports are available to other JavaScript modules.\n// In workspace-direct mode, named synchronous function exports are callable from MS.
// Strict-manifest builds use the host-owned javascriptBridgeManifest.ts instead.\nexport function triple(value) {\n  return value * 3;\n}\n\nexport class Calculator {\n  square(value) { return value * value; }\n}\n\n// A plain-data wrapper is safe to expose; a live class instance is not.\nexport function squareViaCalculator(value) {\n  return new Calculator().square(value);\n}\n`,
  },
  {
    name: 'Async and Promises.js',
    content: `export async function delayedValue(value) {\n  return Promise.resolve(value * 2);\n}\n\nexport async function main() {\n  const value = await delayedValue(21);\n  try {\n    await Promise.reject(new Error("Example rejection"));\n  } catch (error) {\n    console.log("Handled rejection:", error.message);\n  }\n  return value;\n}\n\n// Async functions are supported by the JavaScript runner.\n// Promise-returning functions are rejected by the synchronous MS bridge.\n`,
  },
  {
    name: 'Error Handling.js',
    content: `export function parseNumber(text) {\n  try {\n    const value = Number(text);\n    if (!Number.isFinite(value)) throw new TypeError("Expected a finite number");\n    return { ok: true, value };\n  } catch (error) {\n    return { ok: false, message: error.message };\n  } finally {\n    console.log("parseNumber finished");\n  }\n}\n\nconsole.log(parseNumber("42"));\nconsole.log(parseNumber("not a number"));\n`,
  },
  {
    name: 'External Library Example.js',
    content: `// mathjs is bundled with Math Studio and is the only v1 third-party\n// package exposed by the JavaScript sandbox allowlist. Remote packages are blocked.\nimport { mean } from "mathjs";\n\nexport function averageWithMathJs(values) {\n  return mean(values);\n}\n\nconsole.log(averageWithMathJs([2, 4, 6, 8]));\n`,
  },
  {
    name: 'ms-js-bridge.json',
    content: `{
  "version": 1,
  "note": "Informational only. The default workspace-direct policy does not require per-file manifest entries. Strict-manifest builds use the host-owned src/data/javascriptBridgeManifest.ts list.",
  "modules": {
    "Learning Library/12 - JavaScript Programming/Modules and Exports.js": ["triple", "squareViaCalculator"],
    "Learning Library/12 - JavaScript Programming/External Library Example.js": ["averageWithMathJs"],
    "Learning Library/13 - Challenges and Tests/07 - JavaScript/01 - Synchronous MS JS Bridge.js": ["add"],
    "Learning Library/13 - Challenges and Tests/07 - JavaScript/02 - Allowed JavaScript Package.js": ["addWithMathJs"]
  }
}
`
  },
  {
    name: 'Personal Helper.js',
    content: `// This file is deliberately absent from javascriptBridgeManifest.ts.\n// Its named synchronous function exports are available to MS in workspace-direct mode.\nexport function add(left, right) {\n  return left + right;\n}\n\nexport function multiply(left, right) {\n  return left * right;\n}\n\nexport class Calculator {\n  square(value) { return value * value; }\n}\n\nexport function squareWithCalculator(value) {\n  return new Calculator().square(value);\n}\n\nexport const version = "1.0"; // Constants are not callable bridge exports.\n`,
  },
  {
    name: 'MS Calls New JavaScript File.ms',
    content: `# Call a newly created JavaScript file without a manifest entry\n// The relative path is resolved from this worksheet's folder.\nimport js "./Personal Helper.js" as helper\n\nanswer = helper.add(2, 40)\nproduct = helper.multiply(6, 7)\n// Expected: answer = 42, product = 42\n`,
  },
  {
    name: 'MS Calls JavaScript.ms',
    content: `# MS calls JavaScript (one-way synchronous bridge)\n// No JSON manifest entry is required in the default workspace-direct mode.\nimport js "./Modules and Exports.js" as tools\n\ntripleResult = tools.triple(7)\nsquareResult = tools.squareViaCalculator(9)\n\n// Expected: tripleResult = 21, squareResult = 81\n`,
  },
  {
    name: 'MS Calls Allowed Package.ms',
    content: `# MS calls an allowlisted JavaScript package wrapper
// JavaScript imports allowlisted mathjs internally; MS sees this synchronous wrapper.
import js "./External Library Example.js" as stats
average = stats.averageWithMathJs([2, 4, 6, 8])
// Expected: average = 5
`,
  },
];

function fullPath(nodeId: string, byId: Map<string, FileNode>): string {
  const node = byId.get(nodeId);
  if (!node) return '';
  const parts = [node.name];
  let parent = node.parentId ? byId.get(node.parentId) : undefined;
  const seen = new Set<string>([node.id]);
  while (parent && !seen.has(parent.id)) {
    seen.add(parent.id);
    parts.unshift(parent.name);
    parent = parent.parentId ? byId.get(parent.parentId) : undefined;
  }
  return parts.join('/');
}

function stableId(path: string): string {
  return `javascript-${path.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

/** Add JS lessons and bridge manifest without replacing any existing workspace item. */
export function mergeJavaScriptWorkspaceFiles(existing: FileNode[]): FileNode[] {
  // Upgrade pre-existing JS/MJS file metadata without touching learner source,
  // saved content, timestamps, IDs, or workspace parent relationships.
  const result = existing.map((node) => node.type === 'file' && /\.(?:js|mjs)$/i.test(node.name) && node.language !== 'javascript'
    ? { ...node, language: 'javascript' as const }
    : node);
  const byId = new Map(result.map((node) => [node.id, node]));
  const byPath = new Map(result.map((node) => [fullPath(node.id, byId).toLowerCase(), node]));
  const now = Date.now();
  const ensureFolder = (path: string): FileNode => {
    const normalized = path.toLowerCase();
    const found = byPath.get(normalized);
    if (found?.type === 'folder') return found;
    const parts = path.split('/');
    const parentPath = parts.slice(0, -1).join('/');
    const parent = parentPath ? ensureFolder(parentPath) : undefined;
    const name = parts[parts.length - 1];
    const node: FileNode = {
      id: stableId(path), name, type: 'folder', parentId: parent?.id ?? null, updatedAt: now,
    };
    result.push(node); byId.set(node.id, node); byPath.set(normalized, node);
    return node;
  };
  const rootPath = 'Learning Library/12 - JavaScript Programming';
  ensureFolder('Learning Library');
  ensureFolder(rootPath);
  for (const file of JS_STARTER_FILES) {
    const path = `${rootPath}/${file.name}`;
    if (byPath.has(path.toLowerCase())) continue;
    const parent = ensureFolder(rootPath);
    const node: FileNode = {
      id: stableId(path), name: file.name, type: 'file', parentId: parent.id,
      language: file.name.endsWith('.ms') ? 'mathstudio' : file.name.endsWith('.json') ? 'json' : 'javascript',
      content: file.content, savedContent: file.content, updatedAt: now,
    };
    result.push(node); byId.set(node.id, node); byPath.set(path.toLowerCase(), node);
  }
  return result;
}
