/**
 * Node smoke test for workspace-direct MS -> JS module loading.
 * It substitutes data: module URLs for browser Blob URLs, then exercises the
 * actual JavaScriptWorkspaceRuntime export loading and value guards.
 */
import { JavaScriptWorkspaceRuntime, findJavaScriptImports, getWorkspaceFilePath } from '../src/workers/jsModuleRuntime';
import { resolveJavaScriptImport } from '../src/engine/mathScript';
import { evaluateWorksheet, formatEvalValue, formatStepScopeValue } from '../src/engine/evaluate';
import { mergeJavaScriptWorkspaceFiles } from '../src/data/javascriptWorkspace';
import type { FileNode } from '../src/types/ide';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const originalBlob = globalThis.Blob;
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

class TestBlob {
  readonly source: string;
  constructor(parts: BlobPart[]) {
    this.source = parts.map((part) => typeof part === 'string' ? part : String(part)).join('');
  }
}

Object.defineProperty(globalThis, 'Blob', {
  configurable: true,
  writable: true,
  value: TestBlob as unknown as typeof Blob,
});
Object.defineProperty(URL, 'createObjectURL', {
  configurable: true,
  writable: true,
  value: (blob: Blob) => `data:text/javascript;base64,${Buffer.from((blob as unknown as TestBlob).source).toString('base64')}`,
});
Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => undefined });

async function main(): Promise<void> {
  const nullPrototypeNamespace = new Proxy(Object.assign(Object.create(null), { add: (a: number, b: number) => a + b }), {
    get(target, property, receiver) { return Reflect.get(target, property, receiver); },
  });
  assert(formatStepScopeValue(nullPrototypeNamespace) === '[Object]',
    'Step formatting must not call toString() on the null-prototype namespace used for JavaScript bridge imports.');

  const files: FileNode[] = mergeJavaScriptWorkspaceFiles([]);
  const helper = files.find((file) => file.type === 'file' && file.name === 'Personal Helper.js');
  const asyncFile = files.find((file) => file.type === 'file' && file.name === 'Async and Promises.js');
  const starterApp = files.find((file) => file.type === 'file' && file.name === 'app.js');
  const starterRun = files.find((file) => file.type === 'file' && file.name === 'run.ms');
  assert(helper && asyncFile, 'The workspace-direct and async JavaScript fixtures must be seeded.');
  assert(starterApp?.content?.includes('export function add(a, b)'), 'app.js must contain a JavaScript export, not Math Studio import/evaluation code.');
  assert(starterRun?.content?.includes('import js "./app.js" as app') && starterRun.content.includes('answer = app.add(2, 40)'), 'run.ms must contain the worksheet-side import and function call.');

  const helperPath = getWorkspaceFilePath(helper, files);
  const asyncPath = getWorkspaceFilePath(asyncFile, files);
  const worksheet = files.find((file) => file.type === 'file' && file.name === 'MS Calls New JavaScript File.ms');
  assert(worksheet, 'The direct-import MS worksheet must be seeded.');
  const worksheetPath = getWorkspaceFilePath(worksheet, files);
  assert(resolveJavaScriptImport('./Personal Helper.js', worksheetPath, files)?.id === helper.id, 'Relative worksheet-to-JS path resolution failed.');
  assert(!resolveJavaScriptImport('../../../outside.js', worksheetPath, files), 'Workspace traversal was not rejected.');
  const parsedImport = findJavaScriptImports('import js "./Personal Helper.js" as helper // comment');
  assert(parsedImport.length === 1 && parsedImport[0].alias === 'helper', 'MS JavaScript import declaration was not recognized.');
  const runtime = new JavaScriptWorkspaceRuntime(files, {});
  try {
    // No manifest list is supplied: all named synchronous function exports
    // should be available, while classes/constants are classified as non-callable.
    const exports = await runtime.loadBridgeExports(helperPath);
    assert(exports.add(2, 40) === 42, 'add(2, 40) should return 42.');
    assert(exports.multiply(6, 7) === 42, 'multiply(6, 7) should return 42.');
    assert(exports.squareWithCalculator(9) === 81, 'Class wrapper should return 81.');
    assert(!Object.hasOwn(exports, 'Calculator') && !Object.hasOwn(exports, 'version'), 'Class/constants must not become callable bridge exports.');

    // End-to-end engine regression for the exact user-reported case. This uses
    // the real MS parser/evaluator and the actual loaded JS module export.
    const appFile: FileNode = {
      id: 'bridge-app-js', name: 'app.js', type: 'file', parentId: null,
      content: 'export function add(a, b) { return a + b; }',
      updatedAt: Date.now(), language: 'javascript',
    };
    const worksheetFile: FileNode = {
      id: 'bridge-abb-ms', name: 'abb.ms', type: 'file', parentId: null,
      content: 'import js "./app.js" as app\nanswer = app.add(2, 40)',
      updatedAt: Date.now(), language: 'mathstudio',
    };
    const evaluatorRuntime = new JavaScriptWorkspaceRuntime([...files, appFile, worksheetFile], {});
    try {
      const appExports = await evaluatorRuntime.loadBridgeExports('app.js');
      const summary = evaluateWorksheet(worksheetFile.content ?? '', {
        angleMode: 'rad', precision: 10, numberFormat: 'auto', unitSystem: 'SI',
        fileId: worksheetFile.id, filePath: 'abb.ms',
        workspaceFiles: [...files, appFile, worksheetFile],
        jsBridgeModules: { 'app.js': appExports },
      });
      assert(summary.scope.answer === 42, `MS should receive 42 from app.add(2, 40), got ${String(summary.scope.answer)}.`);
      const answerResult = summary.results.find((item) => item.line === 2);
      assert(answerResult?.status === 'ok' && answerResult.text === '42',
        `The worksheet assignment must finish as a visible successful result; got ${answerResult?.status ?? 'no result'} (${answerResult?.error ?? answerResult?.text ?? 'empty'}).`);
      assert(!summary.diagnostics.some((item) => item.severity === 'error'), `MS bridge produced diagnostics: ${summary.diagnostics.map((item) => item.message).join('; ')}`);

      // Control-flow tracing used to stringify every object in scope. An
      // imported JS namespace has a null prototype and must remain safe here.
      // Repeat the exact two-file sample seeded in the JavaScript lessons.
      const starterSummary = evaluateWorksheet(starterRun?.content ?? '', {
        angleMode: 'rad', precision: 10, numberFormat: 'auto', unitSystem: 'SI',
        fileId: starterRun?.id ?? worksheetFile.id,
        filePath: starterRun ? getWorkspaceFilePath(starterRun, files) : 'run.ms',
        workspaceFiles: files,
        jsBridgeModules: { 'learning library/12 - javascript programming/app.js': await evaluatorRuntime.loadBridgeExports(getWorkspaceFilePath(starterApp!, files)) },
      });
      assert(starterSummary.scope.answer === 42, `The seeded app.js/run.ms pair should return 42, got ${String(starterSummary.scope.answer)}.`);

      const tracedWorksheet = 'import js "./app.js" as app\nif (true) {\n  tracedAnswer = app.add(2, 40)\n}';
      const tracedSummary = evaluateWorksheet(tracedWorksheet, {
        angleMode: 'rad', precision: 10, numberFormat: 'auto', unitSystem: 'SI',
        fileId: worksheetFile.id, filePath: 'abb.ms',
        workspaceFiles: [...files, appFile, worksheetFile],
        jsBridgeModules: { 'app.js': appExports },
      });
      assert(tracedSummary.scope.tracedAnswer === 42,
        `A worksheet using a JS bridge inside if-block should return 42, got ${String(tracedSummary.scope.tracedAnswer)}.`);
      assert(!tracedSummary.diagnostics.some((item) => item.severity === 'error'),
        `Control-flow tracing caused a bridge error: ${tracedSummary.diagnostics.map((item) => item.message).join('; ')}`);
      // Step text is supplementary; it must never turn the computed 42 into an error.
      assert(answerResult.text === '42', 'Step generation must not affect the computed bridge result.');
      assert(formatEvalValue(undefined, 10, 'auto').text === 'undefined', 'Undefined return values should format safely instead of throwing.');
    } finally {
      evaluatorRuntime.dispose();
    }
    const nonFunctions = exports.__msBridgeNonFunctionExports ?? [];
    assert(nonFunctions.includes('Calculator') && nonFunctions.includes('version'), 'Non-function export names must be retained for clear evaluator diagnostics.');

    const asyncExports = await runtime.loadBridgeExports(asyncPath);
    let promiseRejected = false;
    try {
      asyncExports.delayedValue(21);
    } catch (error) {
      promiseRejected = error instanceof Error && error.message.includes('Async JavaScript exports are not supported');
    }
    assert(promiseRejected, 'Promise-returning exports must be rejected by the synchronous bridge.');

    const valueOnly: FileNode = {
      id: 'bridge-value-only', name: 'Value Only.js', type: 'file', parentId: null,
      content: 'export const answer = 42;', updatedAt: Date.now(), language: 'javascript',
    };
    const noFunctionsRuntime = new JavaScriptWorkspaceRuntime([...files, valueOnly], {});
    let noFunctionError = false;
    try {
      await noFunctionsRuntime.loadBridgeExports('Value Only.js');
    } catch (error) {
      noFunctionError = error instanceof Error && error.message.includes('does not export any named synchronous functions');
    } finally {
      noFunctionsRuntime.dispose();
    }
    assert(noFunctionError, 'A module with no callable function exports must fail with a clear diagnostic.');

    console.log(JSON.stringify({
      result: 'passed',
      directExports: { add: 42, multiply: 42, classWrapper: 81 },
      evaluatorIntegration: 'import js ./app.js; answer = app.add(2, 40) -> 42 (visible result, MathJS-safe callable binding, and step generation)',
      controlFlowTrace: 'imported namespace inside if-block -> 42 without toString errors',
      namespaceFormatting: 'null-prototype namespace -> [Object] without toString coercion',
      excludedExports: nonFunctions,
      promiseReturn: 'rejected',
      valueOnlyModule: 'clear error',
    }, null, 2));
  } finally {
    runtime.dispose();
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    Object.defineProperty(globalThis, 'Blob', { configurable: true, writable: true, value: originalBlob });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: originalCreateObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: originalRevokeObjectURL });
  });
