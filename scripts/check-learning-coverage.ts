import assert from 'node:assert/strict';
import { DATA_FUNCTIONS } from '../src/engine/dataFunctions';
import { SYMBOL_CATEGORIES, FUNCTION_REFERENCE, FORMULA_TEMPLATES } from '../src/data/symbols';
import {
  createLearningLibraryFiles,
  getLearningLibraryCoverage,
  LEARNING_CATALOG,
  mergeLearningLibraryFiles,
} from '../src/data/learningCatalog';
import type { FileNode } from '../src/types/ide';

const files = createLearningLibraryFiles();
const byId = new Map(files.map((node) => [node.id, node]));
const pathOf = (node: FileNode, lookup: Map<string, FileNode>): string => {
  const parts = [node.name];
  let parent = node.parentId ? lookup.get(node.parentId) : undefined;
  const seen = new Set([node.id]);
  while (parent && !seen.has(parent.id)) {
    seen.add(parent.id);
    parts.unshift(parent.name);
    parent = parent.parentId ? lookup.get(parent.parentId) : undefined;
  }
  return parts.join('/');
};
const filePaths = files.filter((node) => node.type === 'file').map((node) => pathOf(node, byId));
const filePathSet = new Set(filePaths);
const ids = LEARNING_CATALOG.map((item) => item.id);
const catalogPaths = LEARNING_CATALOG.map((item) => item.exampleFilePath);
const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
const duplicatePaths = catalogPaths.filter((path, index) => catalogPaths.indexOf(path) !== index);

assert.equal(SYMBOL_CATEGORIES.length, 13, 'Expected 13 source-defined palette categories in v16.');
assert.equal(SYMBOL_CATEGORIES.reduce((total, category) => total + category.items.length, 0), 160, 'Expected 160 source-defined palette items in v16.');
assert.equal(Object.keys(DATA_FUNCTIONS).length, 123, 'Expected 123 exported DATA_FUNCTIONS entries in v16.');
assert.equal(FUNCTION_REFERENCE.length, 32, 'Expected 32 Function Reference entries in v16.');
assert.equal(FORMULA_TEMPLATES.length, 2, 'Expected 2 Formula Template entries in v16.');
assert.equal(duplicateIds.length, 0, `Duplicate catalog IDs: ${duplicateIds.join(', ')}`);
assert.equal(duplicatePaths.length, 0, `Duplicate catalog paths: ${duplicatePaths.join(', ')}`);
assert.equal(LEARNING_CATALOG.filter((item) => !item.sourceLocation).length, 0, 'Every catalog entry must declare a source location.');

const missingCatalogPaths = LEARNING_CATALOG.filter((item) => !filePathSet.has(item.exampleFilePath));
assert.equal(missingCatalogPaths.length, 0, `Missing lesson files: ${missingCatalogPaths.map((item) => item.exampleFilePath).join('\n')}`);
const dataFunctionNames = new Set(LEARNING_CATALOG.filter((item) => item.id.startsWith('data-function-')).map((item) => item.canonicalName));
const missingDataFunctions = Object.keys(DATA_FUNCTIONS).filter((name) => !dataFunctionNames.has(name));
const extraDataFunctions = [...dataFunctionNames].filter((name) => !(name in DATA_FUNCTIONS));
assert.equal(missingDataFunctions.length + extraDataFunctions.length, 0, `DATA_FUNCTIONS catalog mismatch. Missing: ${missingDataFunctions.join(', ')}; extra: ${extraDataFunctions.join(', ')}`);
const paletteItems = SYMBOL_CATEGORIES.flatMap((category) => category.items);
const paletteCount = LEARNING_CATALOG.filter((item) => item.id.startsWith('symbol-')).length;
assert.equal(paletteCount, paletteItems.length, 'Every palette symbol must have its own catalog record.');

// Ensure the catalog covers every public property on the native Math object plus the evaluator's pi/e aliases.
const expectedMathNames = [...Object.getOwnPropertyNames(Math).map((name) => `math.${name}`), 'math.pi', 'math.e'];
const actualMathNames = new Set(LEARNING_CATALOG.filter((item) => item.id.startsWith('math-namespace-')).map((item) => item.canonicalName));
const missingMathNames = expectedMathNames.filter((name) => !actualMathNames.has(name));
const extraMathNames = [...actualMathNames].filter((name) => !expectedMathNames.includes(name));
assert.equal(missingMathNames.length + extraMathNames.length, 0, `Native Math lesson inventory mismatch. Missing: ${missingMathNames.join(', ')}; extra: ${extraMathNames.join(', ')}`);

const coverage = getLearningLibraryCoverage();
assert.equal(coverage.missingPaths.length, 0, 'The built-in coverage checker found missing lesson paths.');
assert.equal(coverage.paletteLessons, 160);
assert.equal(coverage.dataFunctionLessons, 123);
assert.equal(coverage.mathNamespaceLessons, expectedMathNames.length);
assert.equal(coverage.functionReferenceEntries, 32);
assert.equal(coverage.formulaTemplates, 2);

// Regression-check additive seeding: keep an edited existing lesson byte-for-byte and add missing lessons.
const firstLesson = files.find((node) => node.type === 'file');
assert.ok(firstLesson, 'Generated library must contain at least one lesson file.');
const existingSubset: FileNode[] = [];
let current: FileNode | undefined = firstLesson;
while (current) {
  existingSubset.unshift(current);
  current = current.parentId ? byId.get(current.parentId) : undefined;
}
const editedExisting = existingSubset.map((node) => node.id === firstLesson.id
  ? { ...node, content: '// learner edit must never be overwritten\n', savedContent: '// learner edit must never be overwritten\n' }
  : node);
const merged = mergeLearningLibraryFiles(editedExisting);
const mergedById = new Map(merged.map((node) => [node.id, node]));
assert.equal(mergedById.get(firstLesson.id)?.content, '// learner edit must never be overwritten\n', 'Library seeding overwrote an existing learner edit.');
assert.ok(merged.length > editedExisting.length, 'Library seeding should add missing folders and lessons.');
const mergedPaths = merged.filter((node) => node.type === 'file').map((node) => pathOf(node, mergedById));
assert.equal(new Set(mergedPaths.map((path) => path.toLowerCase())).size, mergedPaths.length, 'Library seeding created duplicate file paths.');
assert.equal(mergeLearningLibraryFiles(merged), merged, 'A second seed pass should be idempotent and return the existing workspace unchanged.');

console.log(JSON.stringify({
  status: 'PASS',
  categories: SYMBOL_CATEGORIES.length,
  paletteItems: paletteCount,
  dataFunctionExports: Object.keys(DATA_FUNCTIONS).length,
  functionReferenceEntries: FUNCTION_REFERENCE.length,
  formulaTemplates: FORMULA_TEMPLATES.length,
  nativeMathPropertiesAndAliases: expectedMathNames.length,
  catalogItems: LEARNING_CATALOG.length,
  generatedFolders: files.filter((node) => node.type === 'folder').length,
  generatedFiles: files.filter((node) => node.type === 'file').length,
  additiveMergePreservesLearnerEdits: true,
  mergeIsIdempotent: true,
  coverage,
}, null, 2));
