import { JavaScriptWorkspaceRuntime, createWorkerSafeScope } from '../src/workers/jsModuleRuntime';
import { evaluateWorksheet } from '../src/engine/evaluate';
import type { FileNode } from '../src/types/ide';

class TestBlob { source: string; constructor(p: BlobPart[]) { this.source = p.map(x => typeof x === 'string' ? x : String(x)).join(''); } }
Object.defineProperty(globalThis, 'Blob', { configurable: true, writable: true, value: TestBlob });
Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: (b: any) => `data:text/javascript;base64,${Buffer.from(b.source).toString('base64')}` });
Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => undefined });

/** Regression: MS->JS bridge under the SAME global hardening javascriptRuntime.worker.ts applies
 *  (eval/Function replaced). Previously: "Cannot read properties of undefined (reading 'toString')". */
// Mirror the Worker's hardening (applied after module imports are evaluated).
function denyDynamicCode(): never { throw new Error('disabled'); }
Object.defineProperty(denyDynamicCode, 'prototype', { value: Function.prototype, writable: false, enumerable: false, configurable: false });
for (const key of ['eval', 'Function']) Object.defineProperty(globalThis, key, { value: denyDynamicCode, writable: false, configurable: false });
const js = `
export function add(a, b) { return a + b; }
export function hello(n) { return "Hello " + n; }
export function arr(n) { return [1,2,n]; }
export function obj(n) { return {a:n, b:[1,2]}; }
export function nothing() { }
export function sq(x) { return x*x; }
export function mat() { return [[1,2],[3,4]]; }
export function bool(x) { return x > 1; }
export function noargs() { return 7; }
`;
const cases: string[] = [
  'answer = app.add(2, 40)',
  'app.add(2, 40)',
  'x = app.add(2, 40) + 1',
  'x = 2 * app.sq(5)',
  'x = app.sq(app.add(1,2))',
  'x = app.hello("Ali")',
  'x = app.arr(3)',
  'x = app.obj(3)',
  'x = app.nothing()',
  'app.nothing()',
  'x = app.mat()',
  'x = app.bool(3)',
  'x = app.noargs()',
  'y = 3\nx = app.add(y, 4)',
  'f(x) = app.sq(x)\nz = f(3)',
  'for i = 1:3 {\n  v = app.sq(i)\n}',
  'if (true) {\n  t = app.add(1,2)\n}',
  'x = [app.add(1,2), app.sq(3)]',
  'x = app.missing(3)',
  'x = app.add',
  'x = app',
  'print(app.add(1,2))',
  'plot(app.sq(2))',
  'x = app.add(2, 40);\ny = x + 1',
  'x = app.add( 2 , 40 )',
  'x = app . add(2,40)',
];
const failures: string[] = [];
async function main() {
  const appFile: FileNode = { id: 'a', name: 'app.js', type: 'file', parentId: null, content: js, updatedAt: 0, language: 'javascript' };
  const rt = new JavaScriptWorkspaceRuntime([appFile], {});
  const ex = await rt.loadBridgeExports('app.js');
  for (const src of cases) {
    const full = 'import js "./app.js" as app\n' + src;
    try {
      const s = evaluateWorksheet(full, { angleMode: 'rad', precision: 10, numberFormat: 'auto', unitSystem: 'SI', fileId: 'm', filePath: 'm.ms', workspaceFiles: [appFile], jsBridgeModules: { 'app.js': ex } } as any);
      const errs = s.results.filter(r => r.status !== 'ok' && r.kind !== 'empty' && r.status).map(r => `L${r.line}:${r.status}:${r.error ?? ''}`);
      const diag = s.diagnostics.filter(d => d.severity === 'error').map(d => d.message);
      // emulate structured clone
      let clone = 'ok';
      try { structuredClone({ ...s, scope: createWorkerSafeScope(s.scope) }); } catch (e: any) { clone = 'CLONE FAIL ' + e.message; }
      const expectError = /missing|app\.add'?$|^x = app\.add$|print\(|plot\(/.test(src);
      if (clone !== 'ok') failures.push(`${src}: ${clone}`);
      if (!expectError && (errs.length || diag.length)) failures.push(`${src}: ${errs.join('|')} ${diag.join('|')}`);
    } catch (e: any) { console.log(JSON.stringify(src), '=> THROW', e.message, '\n', e.stack?.split('\n').slice(1,5).join('\n')); }
  }
  rt.dispose();
  if (failures.length) { console.error('FAILED:\n' + failures.join('\n')); process.exit(1); }
  console.log(`worker-sandbox bridge: ${cases.length} cases passed`);
}
main();
