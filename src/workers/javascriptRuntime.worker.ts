import * as mathjs from 'mathjs';
import { MS_JS_BRIDGE_POLICY } from '../data/javascriptBridgeManifest';
import { evaluateWorksheet } from '../engine/evaluate';
import type { EvalOptions } from '../engine/evaluate';
import type { FileNode, WorksheetEvalSummary } from '../types/ide';
import { CHALLENGE_BY_ID } from '../data/challenges';
import { gradeChallengeValue, runChallenge, type ChallengeRunResult } from '../engine/challengeRunner';
import {
  bridgeManifestFromFiles,
  createWorkerSafeScope,
  findFileByWorkspacePath,
  findJavaScriptImports,
  getWorkspaceFilePath,
  JavaScriptWorkspaceRuntime,
} from './jsModuleRuntime';

interface RuntimeRequestBase {
  requestId: string;
  workspaceFiles: FileNode[];
}
interface RunJavaScriptRequest extends RuntimeRequestBase {
  kind: 'run-javascript';
  fileId: string;
  filePath: string;
}
interface RunJavaScriptChallengeRequest extends RuntimeRequestBase {
  kind: 'run-javascript-challenge';
  challengeId: string;
  source: string;
  evalOptions: EvalOptions;
}
interface EvaluateMathWithJavaScriptRequest extends RuntimeRequestBase {
  kind: 'evaluate-math-with-javascript';
  source: string;
  evalOptions: EvalOptions;
}
type RuntimeRequest = RunJavaScriptRequest | EvaluateMathWithJavaScriptRequest | RunJavaScriptChallengeRequest;

type RuntimeResponse =
  | { requestId: string; kind: 'javascript-result'; result: Awaited<ReturnType<JavaScriptWorkspaceRuntime['run']>> }
  | { requestId: string; kind: 'math-result'; summary: WorksheetEvalSummary }
  | { requestId: string; kind: 'challenge-result'; result: ChallengeRunResult }
  | { requestId: string; kind: 'runtime-error'; message: string; filePath?: string };

const packageRegistry = { mathjs: mathjs as unknown as Record<string, unknown> };
Object.defineProperty(globalThis, '__mathStudioAllowedPackages', {
  value: packageRegistry,
  writable: false,
  configurable: false,
  enumerable: false,
});

// Worker has no DOM or access to the React host. Network and remote loading are
// explicitly disabled before any learner module is evaluated.
const networkBlocked = (): never => { throw new Error('Network access is disabled in the Math Studio JavaScript sandbox.'); };
try { Object.defineProperty(globalThis, 'fetch', { value: networkBlocked, writable: false, configurable: false }); } catch { /* unavailable in a constrained browser */ }
for (const key of ['WebSocket', 'WebSocketStream', 'WebTransport', 'RTCPeerConnection', 'webkitRTCPeerConnection', 'XMLHttpRequest', 'EventSource']) {
  try { Object.defineProperty(globalThis, key, { value: undefined, writable: false, configurable: false }); } catch { /* API unavailable or immutable */ }
}
try { Object.defineProperty(globalThis, 'importScripts', { value: networkBlocked, writable: false, configurable: false }); } catch { /* module worker may not expose it */ }
// Dynamic code generation is not needed for the supported language features and
// would bypass the static module/network policy (for example eval('import(...)')).
function denyDynamicCode(): never { throw new Error('eval and Function-based code generation are disabled in the Math Studio JavaScript sandbox.'); }
// The replacement for the global `Function` MUST keep the native
// `Function.prototype`. mathjs reads `Function.prototype` at run time
// (isSafeMethod: `method in Function.prototype`) and the bridge uses
// `Function.prototype.toString`; an arrow function has no `prototype`, which
// made every operator and every bridge export fail with
// "Cannot read properties of undefined (reading 'toString')".
const NativeFunctionPrototype = Function.prototype;
Object.defineProperty(denyDynamicCode, 'prototype', { value: NativeFunctionPrototype, writable: false, enumerable: false, configurable: false });
for (const key of ['eval', 'Function']) {
  try { Object.defineProperty(globalThis, key, { value: denyDynamicCode, writable: false, configurable: false }); } catch { /* immutable in a constrained browser */ }
}
for (const constructor of [
  Object.getPrototypeOf(function () {}).constructor,
  Object.getPrototypeOf(async function () {}).constructor,
  Object.getPrototypeOf(function* () {}).constructor,
  Object.getPrototypeOf(async function* () {}).constructor,
]) {
  try { Object.defineProperty(constructor.prototype, 'constructor', { value: denyDynamicCode, writable: false, configurable: false }); } catch { /* immutable in a constrained browser */ }
}

async function preloadBridgeModules(source: string, filePath: string, files: FileNode[], runtime: JavaScriptWorkspaceRuntime) {
  const imports = findJavaScriptImports(source);
  const manifest = bridgeManifestFromFiles(files);
  const jsBridgeModules: NonNullable<EvalOptions['jsBridgeModules']> = Object.create(null);
  const currentFile = findFileByWorkspacePath(filePath, files);
  if (!currentFile && imports.length) throw new Error(`Cannot identify the importing worksheet '${filePath}'.`);

  for (const item of imports) {
    // Resolve only relative workspace files. The resolver rejects absolute,
    // remote, and root-escaping paths before any module source is evaluated.
    const currentParts = currentFile ? getWorkspaceFilePath(currentFile, files).split('/') : [];
    currentParts.pop();
    const resolvedParts = [...currentParts];
    for (const part of item.path.replace(/\\/g, '/').split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') {
        if (!resolvedParts.length) throw new Error(`JavaScript import '${item.path}' escapes the workspace root.`);
        resolvedParts.pop();
      } else resolvedParts.push(part);
    }
    const resolved = resolvedParts.join('/');
    const target = findFileByWorkspacePath(resolved, files);
    if (!target || !/\.(?:js|mjs)$/i.test(target.name)) {
      throw new Error(`Cannot resolve JavaScript module '${item.path}'. Use an existing relative .js/.mjs file inside this workspace.`);
    }

    const targetPath = getWorkspaceFilePath(target, files);
    const moduleKey = targetPath.toLowerCase();
    const strictExports = MS_JS_BRIDGE_POLICY === 'strict-manifest' ? manifest[moduleKey] : undefined;
    if (MS_JS_BRIDGE_POLICY === 'strict-manifest' && (!strictExports || strictExports.length === 0)) {
      throw new Error(`Strict JavaScript bridge policy does not allow '${targetPath}'. Add the required named functions to the host-owned javascriptBridgeManifest.ts.`);
    }
    if (!jsBridgeModules[moduleKey]) {
      jsBridgeModules[moduleKey] = await runtime.loadBridgeExports(targetPath, strictExports);
    }
  }
  return jsBridgeModules;
}

function makeChallengeError(challengeId: string, message: string): ChallengeRunResult {
  return { challengeId, status: 'error', passed: false, passedAssertions: 0, totalAssertions: 0, cases: [], elapsedMs: 0, executionError: message, diagnostics: [] };
}

async function handleRequest(request: RuntimeRequest): Promise<RuntimeResponse> {
  const runtime = new JavaScriptWorkspaceRuntime(request.workspaceFiles, packageRegistry);
  try {
    if (request.kind === 'run-javascript') {
      const file = request.workspaceFiles.find((candidate) => candidate.id === request.fileId && candidate.type === 'file');
      if (!file) throw new Error('The active JavaScript file no longer exists in the workspace.');
      const result = await runtime.run(request.filePath);
      return { requestId: request.requestId, kind: 'javascript-result', result };
    }

    if (request.kind === 'run-javascript-challenge') {
      const challenge = CHALLENGE_BY_ID.get(request.challengeId);
      if (!challenge || challenge.runtime !== 'javascript') {
        return { requestId: request.requestId, kind: 'challenge-result', result: makeChallengeError(request.challengeId, 'Unknown JavaScript challenge.') };
      }
      if (challenge.companionMsFileName) {
        const jsBridgeModules = await preloadBridgeModules(request.source, request.evalOptions.filePath, request.workspaceFiles, runtime);
        const result = runChallenge(challenge, request.source, { ...request.evalOptions, workspaceFiles: request.workspaceFiles, jsBridgeModules }, request.workspaceFiles);
        return { requestId: request.requestId, kind: 'challenge-result', result };
      }
      if (challenge.target?.kind !== 'function') {
        return { requestId: request.requestId, kind: 'challenge-result', result: makeChallengeError(request.challengeId, 'JavaScript async challenge requires an exported function target.') };
      }
      const testCases = challenge.tests;
      const cases = [];
      for (const testCase of testCases) {
        const value = await runtime.callAsyncExport(request.evalOptions.filePath, challenge.target.name, testCase.args ?? []);
        cases.push(gradeChallengeValue(challenge, testCase, value));
      }
      const totalAssertions = cases.reduce((total, item) => total + item.assertions.length, 0);
      const passedAssertions = cases.reduce((total, item) => total + item.assertions.filter((assertion) => assertion.passed).length, 0);
      const passed = totalAssertions > 0 && passedAssertions === totalAssertions;
      return {
        requestId: request.requestId, kind: 'challenge-result',
        result: { challengeId: challenge.id, status: passed ? 'passed' : 'failed', passed, passedAssertions, totalAssertions, cases, elapsedMs: 0, diagnostics: [] },
      };
    }

    const jsBridgeModules = await preloadBridgeModules(request.source, request.evalOptions.filePath, request.workspaceFiles, runtime);

    const summary = evaluateWorksheet(request.source, {
      ...request.evalOptions,
      workspaceFiles: request.workspaceFiles,
      jsBridgeModules,
    });
    const transferable: WorksheetEvalSummary = {
      ...summary,
      scope: createWorkerSafeScope(summary.scope),
    };
    return { requestId: request.requestId, kind: 'math-result', summary: transferable };
  } finally {
    // Bridge exports remain alive until the evaluator has completed. Runtime is
    // disposable per request; revoke every generated module URL immediately after.
    runtime.dispose();
  }
}

// Keep the host transport in a module-local closure, then remove worker
// messaging/termination APIs from the learner-visible global environment.
const hostPostMessage = self.postMessage.bind(self);
const hostAddEventListener = self.addEventListener.bind(self);
hostAddEventListener('message', (event: MessageEvent<RuntimeRequest>) => {
  const request = event.data;
  if (!request || typeof request.requestId !== 'string' || !Array.isArray(request.workspaceFiles)) return;
  void handleRequest(request)
    .then((response) => hostPostMessage(response))
    .catch((error) => {
      const response: RuntimeResponse = {
        requestId: request.requestId,
        kind: 'runtime-error',
        message: error instanceof Error ? error.message : String(error),
        filePath: request.kind === 'run-javascript' ? request.filePath : request.evalOptions.filePath,
      };
      hostPostMessage(response);
    });
});

const denyWorkerCapability = () => { throw new Error('This Worker capability is reserved by the Math Studio runtime.'); };
const restrictedWorkerProperties = [
  'postMessage', 'close', 'addEventListener', 'removeEventListener', 'dispatchEvent',
  'fetch', 'importScripts', 'WebSocket', 'WebSocketStream', 'WebTransport', 'RTCPeerConnection',
  'webkitRTCPeerConnection', 'XMLHttpRequest', 'EventSource', 'Worker', 'SharedWorker',
  'BroadcastChannel', 'MessageChannel', 'indexedDB', 'caches',
];
for (const key of restrictedWorkerProperties) {
  try { Object.defineProperty(globalThis, key, { value: denyWorkerCapability, writable: false, configurable: false }); } catch { /* unavailable or immutable in this browser */ }
}
// A learner could otherwise recover native WorkerGlobalScope/EventTarget methods
// through Object.getPrototypeOf(self), bypassing the own-property restrictions.
for (let prototype = Object.getPrototypeOf(globalThis); prototype && prototype !== Object.prototype; prototype = Object.getPrototypeOf(prototype)) {
  for (const key of restrictedWorkerProperties) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, key);
    if (!descriptor) continue;
    try {
      if ('value' in descriptor) {
        Object.defineProperty(prototype, key, { ...descriptor, value: denyWorkerCapability });
      } else {
        Object.defineProperty(prototype, key, {
          configurable: descriptor.configurable,
          enumerable: descriptor.enumerable,
          get: () => undefined,
          set: denyWorkerCapability,
        });
      }
    } catch { /* a browser may expose immutable native descriptors */ }
  }
}
for (const key of ['onmessage', 'onmessageerror', 'onerror', 'onunhandledrejection']) {
  try {
    Object.defineProperty(globalThis, key, {
      configurable: false,
      enumerable: false,
      get: () => undefined,
      set: denyWorkerCapability,
    });
  } catch { /* unavailable or immutable in this browser */ }
}
