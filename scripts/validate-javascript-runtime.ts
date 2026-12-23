import { javascriptLanguage } from '@codemirror/lang-javascript';
import { CHALLENGES, mergeChallengeFiles, getChallengeFilePath } from '../src/data/challenges';
import { mergeJavaScriptWorkspaceFiles } from '../src/data/javascriptWorkspace';
import { MS_JS_BRIDGE_POLICY, MS_VISIBLE_JAVASCRIPT_EXPORTS } from '../src/data/javascriptBridgeManifest';
import { parseMathScript, resolveJavaScriptImport } from '../src/engine/mathScript';
import { bridgeManifestFromFiles, findJavaScriptImports, getWorkspaceFilePath } from '../src/workers/jsModuleRuntime';
import { detectLanguage } from '../src/utils/fileSystem';
import type { FileNode } from '../src/types/ide';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function fullPath(file: FileNode, files: FileNode[]): string {
  return getWorkspaceFilePath(file, files);
}

const base = mergeChallengeFiles([]);
const files = mergeJavaScriptWorkspaceFiles(base);
const fileNodes = files.filter((file) => file.type === 'file');
const byPath = new Map(fileNodes.map((file) => [fullPath(file, files).toLowerCase(), file]));

// .js and .mjs must be recognized as JavaScript and seeded files must be additive.
assert(detectLanguage('module.js') === 'javascript', '.js detection failed');
assert(detectLanguage('module.mjs') === 'javascript', '.mjs detection failed');
const reseeded = mergeJavaScriptWorkspaceFiles(files);
assert(reseeded.length === files.length, 'JavaScript seeding is not idempotent');
const legacyJavaScript = mergeJavaScriptWorkspaceFiles([{
  id: 'legacy-js-file', name: 'legacy.js', type: 'file', parentId: null,
  language: 'plaintext', content: 'export const learnerValue = 7;', savedContent: 'export const learnerValue = 7;', updatedAt: 123,
}]);
const upgradedLegacyFile = legacyJavaScript.find((file) => file.id === 'legacy-js-file');
assert(upgradedLegacyFile?.language === 'javascript', 'Existing .js file was not upgraded to the JavaScript editor mode');
assert(upgradedLegacyFile?.content === 'export const learnerValue = 7;' && upgradedLegacyFile.savedContent === 'export const learnerValue = 7;', 'JavaScript metadata upgrade modified learner source');

// Every host-approved module/export pair must point at a real workspace module.
const manifest = bridgeManifestFromFiles(files);
for (const [path, names] of Object.entries(MS_VISIBLE_JAVASCRIPT_EXPORTS)) {
  const file = byPath.get(path.toLowerCase());
  assert(file, `Missing host-approved bridge module: ${path}`);
  const source = file.content ?? '';
  for (const name of names) {
    assert(new RegExp(`\\bexport\\s+(?:async\\s+)?function\\s+${name}\\b`).test(source), `Approved export '${name}' is not a named function in ${path}`);
    assert(manifest[path.toLowerCase()]?.includes(name), `Compiled bridge manifest omitted ${name}`);
  }
}

// Parse every JavaScript file with the same Lezer parser used by CodeMirror.
const parseErrors: string[] = [];
let javascriptFiles = 0;
for (const file of fileNodes.filter((item) => /\.(?:js|mjs)$/i.test(item.name))) {
  javascriptFiles++;
  const tree = javascriptLanguage.parser.parse(file.content ?? '');
  tree.iterate({ enter(node) {
    if (node.type.isError) parseErrors.push(`${fullPath(file, files)}:${node.from}: JavaScript syntax error`);
  } });
}
assert(parseErrors.length === 0, parseErrors.join('\n'));

// All JavaScript-to-MS challenge companions and starter lessons must parse.
let msFilesChecked = 0;
for (const file of fileNodes.filter((item) => /\.(?:ms|math)$/i.test(item.name))) {
  const statements = parseMathScript(file.content ?? '');
  if ((file.content ?? '').includes('import js ')) {
    assert(statements.some((statement) => statement.type === 'jsImport'), `JS import was not parsed in ${fullPath(file, files)}`);
  }
  msFilesChecked++;
}


// Default local/educational policy allows any relative workspace JS module;
// the manifest remains available only for strict published builds.
assert(MS_JS_BRIDGE_POLICY === 'workspace-direct' || MS_JS_BRIDGE_POLICY === 'strict-manifest', 'Unknown JavaScript bridge policy');
const directBridgeFile = fileNodes.find((file) => file.name === 'Personal Helper.js');
const directBridgeWorksheet = fileNodes.find((file) => file.name === 'MS Calls New JavaScript File.ms');
assert(directBridgeFile && directBridgeWorksheet, 'Missing direct/unmanifested bridge demonstration files');
const directBridgePath = getWorkspaceFilePath(directBridgeFile, files).toLowerCase();
assert(!Object.keys(MS_VISIBLE_JAVASCRIPT_EXPORTS).some((path) => path.toLowerCase() === directBridgePath), 'Direct bridge example must not be present in the strict manifest');
assert((directBridgeFile.content ?? '').includes('export function add('), 'Direct bridge fixture does not export a named function');
const directWorksheetImport = findJavaScriptImports(directBridgeWorksheet.content ?? '');
assert(directWorksheetImport.length === 1 && directWorksheetImport[0].path === './Personal Helper.js', 'Direct bridge worksheet import is invalid');
assert(parseMathScript(directBridgeWorksheet.content ?? '').some((statement) => statement.type === 'jsImport'), 'Direct bridge worksheet was not parsed');

// Relative bridge imports resolve from the importing .ms file and cannot escape the workspace.
const bridgeWorksheetFile = fileNodes.find((file) => file.name === 'MS Calls JavaScript.ms');
assert(bridgeWorksheetFile, 'Missing MS Calls JavaScript.ms starter worksheet');
const bridgeWorksheetPath = getWorkspaceFilePath(bridgeWorksheetFile, files);
assert(resolveJavaScriptImport('./Modules and Exports.js', bridgeWorksheetPath, files), 'Valid sibling JS bridge import did not resolve');
assert(!resolveJavaScriptImport('../../../outside.js', bridgeWorksheetPath, files), 'JS bridge resolver allowed path traversal outside the workspace');

// Bridge import parser must extract the relative module and local namespace.
const bridgeImport = findJavaScriptImports('import js "./helpers.js" as helpers\nanswer = helpers.double(21)');
assert(bridgeImport.length === 1 && bridgeImport[0].path === './helpers.js' && bridgeImport[0].alias === 'helpers', 'MS-to-JS import parser contract failed');

// Required challenge progressions are now assigned to runnable JS runtime routes.
for (const id of ['js-bridge-sync-basic', 'js-bridge-allowed-package', 'js-async-promises']) {
  const challenge = CHALLENGES.find((item) => item.id === id);
  assert(challenge?.runtime === 'javascript', `Missing JavaScript challenge ${id}`);
  const path = getChallengeFilePath(challenge);
  assert(byPath.has(path.toLowerCase()), `Missing JavaScript challenge file ${path}`);
  assert(challenge.tests.length > 0, `JavaScript challenge ${id} has no assertions`);
}

console.log(JSON.stringify({
  result: 'passed',
  javascriptFiles,
  msFilesChecked,
  bridgePolicy: MS_JS_BRIDGE_POLICY,
  bridgeModules: Object.keys(manifest).length,
  approvedBridgeExports: Object.values(manifest).reduce((sum, names) => sum + names.length, 0),
  javaScriptChallenges: 3,
  parserErrors: parseErrors.length,
}, null, 2));
