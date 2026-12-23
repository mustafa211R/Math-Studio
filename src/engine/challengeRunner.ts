import { CHALLENGE_BY_ID, ChallengeAssertion, ChallengeDefinition, ChallengeTestCase } from '../data/challenges';
import { EvalOptions, evaluateWorksheet } from './evaluate';
import { FileNode } from '../types/ide';

export interface ChallengeAssertionResult {
  id: string;
  labelEn: string;
  labelAr: string;
  type: string;
  passed: boolean;
  expected: string;
  actual: string;
  detail?: string;
}

export interface ChallengeCaseResult {
  id: string;
  titleEn: string;
  titleAr: string;
  passed: boolean;
  assertions: ChallengeAssertionResult[];
  error?: string;
}

export interface ChallengeRunResult {
  challengeId: string;
  status: 'passed' | 'failed' | 'error' | 'locked';
  passed: boolean;
  passedAssertions: number;
  totalAssertions: number;
  cases: ChallengeCaseResult[];
  elapsedMs: number;
  executionError?: string;
  diagnostics: Array<{ severity: string; line: number; message: string }>;
}

export interface ChallengeWorkerRequest {
  challengeId: string;
  source: string;
  evalOptions: EvalOptions;
  workspaceFiles: FileNode[];
}

const safeStringify = (value: unknown): string => {
  const plain = toPlain(value);
  try {
    const text = JSON.stringify(plain);
    if (text !== undefined) return text.length > 420 ? `${text.slice(0, 417)}...` : text;
  } catch { /* fall through */ }
  const text = String(value);
  return text.length > 420 ? `${text.slice(0, 417)}...` : text;
};

function toPlain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toPlain);
  if (!value || typeof value !== 'object') return value;
  const candidate = value as Record<string, unknown> & {
    isMatrix?: boolean;
    toArray?: () => unknown;
    isUnit?: boolean;
    valueOf?: () => unknown;
  };
  if (candidate.isMatrix && typeof candidate.toArray === 'function') return toPlain(candidate.toArray());
  if (candidate.isUnit && typeof candidate.valueOf === 'function') {
    const primitive = candidate.valueOf();
    return typeof primitive === 'number' ? primitive : String(value);
  }
  if (ArrayBuffer.isView(value)) return Array.from(value as unknown as ArrayLike<unknown>).map(toPlain);
  const output: Record<string, unknown> = {};
  Object.keys(candidate).forEach((key) => {
    const item = candidate[key];
    if (typeof item !== 'function') output[key] = toPlain(item);
  });
  return output;
}

function numericValue(value: unknown, unit?: string): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object') {
    const candidate = value as { toNumber?: (unit: string) => number; valueOf?: () => unknown };
    if (unit && typeof candidate.toNumber === 'function') {
      try {
        const result = candidate.toNumber(unit);
        return Number.isFinite(result) ? result : undefined;
      } catch { return undefined; }
    }
    if (typeof candidate.valueOf === 'function') {
      try {
        const primitive = candidate.valueOf();
        return typeof primitive === 'number' && Number.isFinite(primitive) ? primitive : undefined;
      } catch { return undefined; }
    }
  }
  return undefined;
}

function atPath(value: unknown, path?: Array<string | number>): unknown {
  let current = toPlain(value);
  for (const part of path ?? []) {
    if (current === null || current === undefined) return undefined;
    const plain = current as Record<string | number, unknown>;
    current = plain[part];
  }
  return current;
}

function dimensions(value: unknown): number[] {
  const plain = toPlain(value);
  if (!Array.isArray(plain)) return [];
  if (plain.length === 0) return [0];
  const childShapes = plain.map((child) => dimensions(child));
  const first = childShapes[0];
  const same = childShapes.every((item) => item.length === first.length && item.every((n, i) => n === first[i]));
  return same ? [plain.length, ...first] : [plain.length];
}

// Rank is nesting depth, not the number of dimensions in a rectangular shape.
// A ragged list of lists is still rank 2 even though it has no single shape.
function tensorRank(value: unknown): number {
  const plain = toPlain(value);
  if (!Array.isArray(plain)) return 0;
  if (plain.length === 0) return 1;
  return 1 + Math.max(...plain.map(tensorRank));
}

function isRectangular(value: unknown): boolean {
  const plain = toPlain(value);
  if (!Array.isArray(plain)) return false;
  const walk = (node: unknown): boolean => {
    if (!Array.isArray(node)) return true;
    if (node.length === 0) return true;
    const childArrays = node.filter(Array.isArray) as unknown[][];
    if (childArrays.length !== 0 && childArrays.length !== node.length) return false;
    if (childArrays.length === 0) return true;
    const width = childArrays[0].length;
    return childArrays.every((child) => child.length === width && walk(child));
  };
  return walk(plain);
}

function canonicalize(value: unknown): unknown {
  const plain = toPlain(value);
  if (Array.isArray(plain)) return plain.map(canonicalize);
  if (plain && typeof plain === 'object') {
    const record = plain as Record<string, unknown>;
    return Object.keys(record).sort().reduce<Record<string, unknown>>((output, key) => {
      output[key] = canonicalize(record[key]);
      return output;
    }, {});
  }
  return plain;
}

function deepEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right));
}

function typeOfValue(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value) || Boolean((value as { isMatrix?: boolean } | null)?.isMatrix)) return 'array';
  if (typeof value === 'number' || numericValue(value) !== undefined) return 'number';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'function') return 'function';
  if (value && typeof value === 'object') return 'object';
  return typeof value;
}

const trustedPredicates: Record<string, (value: unknown) => boolean> = {
  isFiniteNumber: (value) => numericValue(value) !== undefined,
  allFiniteNumbers: (value) => {
    const visit = (item: unknown): boolean => Array.isArray(item) ? item.every(visit) : numericValue(item) !== undefined;
    return visit(toPlain(value));
  },
  isAscending: (value) => {
    const plain = toPlain(value);
    return Array.isArray(plain) && plain.every((item, index) => index === 0 || Number(plain[index - 1]) <= Number(item));
  },
  hasNoDuplicates: (value) => {
    const plain = toPlain(value);
    return Array.isArray(plain) && new Set(plain.map((item) => JSON.stringify(item))).size === plain.length;
  },
  isPartitionOfOneToTen: (value) => {
    const plain = toPlain(value);
    if (!Array.isArray(plain) || plain.length !== 2 || !Array.isArray(plain[0]) || !Array.isArray(plain[1])) return false;
    const train = plain[0] as unknown[];
    const test = plain[1] as unknown[];
    const combined = [...train, ...test];
    return combined.length === 10 && combined.every((item) => Number.isInteger(item) && Number(item) >= 1 && Number(item) <= 10) &&
      new Set(combined).size === 10 && Array.from({ length: 10 }, (_, i) => i + 1).every((item) => combined.includes(item));
  },
};

function checkAssertion(assertion: ChallengeAssertion, rawValue: unknown): ChallengeAssertionResult {
  const actualValue = atPath(rawValue, assertion.path);
  const actualPlain = toPlain(actualValue);
  let passed = false;
  let detail: string | undefined;
  switch (assertion.type) {
    case 'deepEqual':
      passed = deepEqual(actualValue, assertion.expected);
      if (!passed) detail = 'The structure or one or more values differ.';
      break;
    case 'approxEqual': {
      const actualNumber = numericValue(actualValue, assertion.unit);
      const expectedNumber = Number(assertion.expected);
      const absTol = assertion.absTol ?? 1e-9;
      const relTol = assertion.relTol ?? 1e-7;
      passed = actualNumber !== undefined && Number.isFinite(expectedNumber) &&
        Math.abs(actualNumber - expectedNumber) <= absTol + relTol * Math.abs(expectedNumber);
      detail = `Tolerance: absTol=${absTol}, relTol=${relTol}.`;
      break;
    }
    case 'type':
      passed = typeOfValue(actualValue) === assertion.expected;
      if (!passed) detail = `Detected type: ${typeOfValue(actualValue)}.`;
      break;
    case 'length': {
      const list = toPlain(actualValue);
      const actualLength = Array.isArray(list) || typeof list === 'string' ? list.length : undefined;
      passed = actualLength === assertion.expected;
      if (!passed) detail = actualLength === undefined ? 'This value has no supported length.' : `Length found: ${actualLength}.`;
      break;
    }
    case 'shape':
      passed = deepEqual(dimensions(actualValue), assertion.expected);
      if (!passed) detail = `Detected dimensions: ${JSON.stringify(dimensions(actualValue))}.`;
      break;
    case 'rectangular':
      passed = isRectangular(actualValue) === Boolean(assertion.expected);
      if (!passed) detail = `Rectangular check returned ${isRectangular(actualValue)}.`;
      break;
    case 'rank':
      passed = tensorRank(actualValue) === assertion.expected;
      if (!passed) detail = `Detected rank: ${tensorRank(actualValue)}.`;
      break;
    case 'keys': {
      const value = toPlain(actualValue);
      const keys = value && typeof value === 'object' && !Array.isArray(value) ? Object.keys(value) : [];
      const required = Array.isArray(assertion.expected) ? assertion.expected.map(String) : [];
      passed = required.every((key) => keys.includes(key));
      if (!passed) detail = `Available keys: ${keys.join(', ') || '(none)'}.`;
      break;
    }
    case 'contains': {
      const value = toPlain(actualValue);
      passed = typeof value === 'string'
        ? value.includes(String(assertion.expected))
        : Array.isArray(value) && value.some((item) => deepEqual(item, assertion.expected));
      if (!passed) detail = 'The expected item or substring was not found.';
      break;
    }
    case 'predicate': {
      const predicate = assertion.predicateId ? trustedPredicates[assertion.predicateId] : undefined;
      passed = Boolean(predicate && predicate(actualValue) === Boolean(assertion.expected));
      if (!predicate) detail = 'Unknown application-owned predicate.';
      else if (!passed) detail = `Predicate ${assertion.predicateId} did not match.`;
      break;
    }
    case 'errorExpected':
      passed = false; // Set by the exception path in runChallenge().
      detail = 'No error was raised for this test case.';
      break;
  }
  return {
    id: assertion.type,
    labelEn: assertion.labelEn,
    labelAr: assertion.labelAr,
    type: assertion.type,
    passed,
    expected: assertion.type === 'predicate' ? String(assertion.expected) : safeStringify(assertion.expected),
    actual: safeStringify(actualPlain),
    detail,
  };
}

export function gradeChallengeValue(challenge: ChallengeDefinition, testCase: ChallengeTestCase, value: unknown): ChallengeCaseResult {
  const assertions = testCase.assertions.map((assertion, assertionIndex) => {
    const result = checkAssertion(assertion, value);
    return { ...result, id: `${testCase.id}-${assertionIndex}-${result.id}` };
  });
  return {
    id: testCase.id,
    titleEn: testCase.titleEn,
    titleAr: testCase.titleAr,
    passed: assertions.every((assertion) => assertion.passed),
    assertions,
  };
}

function checkCase(challenge: ChallengeDefinition, testCase: ChallengeTestCase, scope: Record<string, unknown>): ChallengeCaseResult {
  let value: unknown;
  let callError: unknown;
  if (challenge.target?.kind === 'function') {
    const candidate = scope[challenge.target.name];
    if (typeof candidate !== 'function') {
      callError = new Error(`Required function '${challenge.target.name}' was not defined.`);
    } else {
      try { value = (candidate as (...args: unknown[]) => unknown)(...(testCase.args ?? [])); }
      catch (error) { callError = error; }
    }
  } else if (challenge.target?.kind === 'variable') {
    value = scope[challenge.target.name];
  }

  const assertions = testCase.assertions.map((assertion, assertionIndex) => {
    if (assertion.type === 'errorExpected') {
      const text = callError instanceof Error ? callError.message : String(callError ?? '');
      const passed = Boolean(callError) && (!assertion.errorIncludes || text.includes(assertion.errorIncludes));
      return {
        id: `${testCase.id}-${assertionIndex}-${assertion.type}`, labelEn: assertion.labelEn, labelAr: assertion.labelAr, type: assertion.type, passed,
        expected: assertion.errorIncludes ? `error containing ${assertion.errorIncludes}` : 'an error',
        actual: callError ? text : 'No error', detail: passed ? undefined : 'The required error behavior was not observed.',
      };
    }
    if (callError) {
      return {
        id: `${testCase.id}-${assertionIndex}-${assertion.type}`, labelEn: assertion.labelEn, labelAr: assertion.labelAr, type: assertion.type,
        passed: false, expected: safeStringify(assertion.expected), actual: `Error: ${callError instanceof Error ? callError.message : String(callError)}`,
        detail: 'The candidate function could not be evaluated for this input.',
      };
    }
    const result = checkAssertion(assertion, value);
    return { ...result, id: `${testCase.id}-${assertionIndex}-${result.id}` };
  });
  return {
    id: testCase.id,
    titleEn: testCase.titleEn,
    titleAr: testCase.titleAr,
    passed: assertions.every((assertion) => assertion.passed),
    assertions,
    error: callError ? (callError instanceof Error ? callError.message : String(callError)) : undefined,
  };
}

export function runChallenge(challenge: ChallengeDefinition, source: string, evalOptions: EvalOptions, workspaceFiles: FileNode[]): ChallengeRunResult {
  const start = performance.now();
  if (challenge.runtime !== 'ms' && !evalOptions.jsBridgeModules) {
    return {
      challengeId: challenge.id, status: 'locked', passed: false, passedAssertions: 0, totalAssertions: 0,
      cases: [], elapsedMs: 0, executionError: challenge.lockedReasonEn ?? 'This runtime is not available yet.', diagnostics: [],
    };
  }

  try {
    // evaluateWorksheet creates a new scope by default on each call. Do not pass
    // initialScope: values from a previous evaluation must never satisfy a task.
    const summary = evaluateWorksheet(source, { ...evalOptions, workspaceFiles, initialScope: undefined, importStack: undefined });
    const diagnostics = summary.diagnostics.map((item) => ({ severity: item.severity, line: item.line, message: item.message }));
    const resultErrors = summary.results.filter((item) => item.status === 'error');
    const executionErrors = [
      ...diagnostics.filter((item) => item.severity === 'error'),
      ...resultErrors.map((item) => ({ severity: 'error', line: item.line, message: item.error ?? 'Worksheet execution failed.' })),
    ];
    if (executionErrors.length > 0) {
      return {
        challengeId: challenge.id, status: 'error', passed: false, passedAssertions: 0,
        totalAssertions: challenge.tests.reduce((total, item) => total + item.assertions.length, 0),
        cases: [], elapsedMs: performance.now() - start,
        executionError: executionErrors.map((item) => `Line ${item.line}: ${item.message}`).join('\n'), diagnostics,
      };
    }

    const cases = challenge.tests.map((testCase) => checkCase(challenge, testCase, summary.scope));
    const totalAssertions = cases.reduce((total, item) => total + item.assertions.length, 0);
    const passedAssertions = cases.reduce((total, item) => total + item.assertions.filter((assertion) => assertion.passed).length, 0);
    const passed = totalAssertions > 0 && passedAssertions === totalAssertions;
    return {
      challengeId: challenge.id,
      status: passed ? 'passed' : 'failed',
      passed,
      passedAssertions,
      totalAssertions,
      cases,
      elapsedMs: performance.now() - start,
      diagnostics,
    };
  } catch (error) {
    return {
      challengeId: challenge.id, status: 'error', passed: false, passedAssertions: 0,
      totalAssertions: challenge.tests.reduce((total, item) => total + item.assertions.length, 0),
      cases: [], elapsedMs: performance.now() - start,
      executionError: error instanceof Error ? error.message : String(error), diagnostics: [],
    };
  }
}

export function executeChallengeRequest(request: ChallengeWorkerRequest): ChallengeRunResult {
  const challenge = CHALLENGE_BY_ID.get(request.challengeId);
  if (!challenge) {
    return {
      challengeId: request.challengeId, status: 'error', passed: false, passedAssertions: 0,
      totalAssertions: 0, cases: [], elapsedMs: 0, executionError: 'Unknown challenge ID.', diagnostics: [],
    };
  }
  return runChallenge(challenge, request.source, request.evalOptions, request.workspaceFiles);
}
