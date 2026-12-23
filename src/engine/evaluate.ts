import { normalizeMatlab, registerMatlab } from './matlab';
import { create, all, MathJsInstance, MathNode } from 'mathjs';
import {
  AngleMode,
  DiagnosticItem,
  EvalLineResult,
  ExecutionTraceEntry,
  ExecutionTraceOutput,
  FileNode,
  Geometry2DShape,
  Geometry3DShape,
  NumberFormat,
  PlotSpec,
  Step,
  UnitSystem,
  VariableInfo,
  WorksheetEvalSummary,
} from '../types/ide';
import {
  normalizeArabicMath,
  restoreArabicVarName,
  restoreArabicVars,
} from './arabicInput';
import {
  convertNumberBase,
  factorPolynomial,
  numericLongDivision,
  parsePolynomial,
  polyEval,
  polynomialLongDivision,
  polyToLatex,
  polyToText,
  primeFactorize,
} from './poly';
import {
  evaluateGeometryCommand,
  evaluateInequality,
  evaluateSetExpression,
  solveHigherOrComplexEquation,
} from './mathExtensions';
import { DATA_FUNCTIONS, maxOf, minOf } from './dataFunctions';
import { gaussSolve, partialFractions, polyGcdLcm, taylorSeries } from './symbolic';
import {
  convertParenthesizedLists,
  getWorkspaceFilePath,
  MathScriptStatement,
  parseMathScript,
  resolveMathImport,
  resolveJavaScriptImport,
} from './mathScript';

const PLOT_COLORS = [
  '#38bdf8',
  '#f472b6',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#22d3ee',
  '#fb923c',
];

const math: MathJsInstance = create(all, {
  number: 'number',
  precision: 14,
});

// `X^2` on a plain list/vector means element-wise power (matrix power is only
// meaningful for square 2-D matrices, so those keep the mathjs behaviour).
const nativeMathPow = math.pow.bind(math) as (a: unknown, b: unknown) => unknown;
registerMatlab(math);

math.import({
  pow: (a: unknown, b: unknown) => {
    const isMat = !!a && typeof a === 'object' && (a as { isMatrix?: boolean }).isMatrix === true;
    const arr = isMat ? (a as { toArray: () => unknown }).toArray() : a;
    if (Array.isArray(arr) && arr.length > 0 && arr.every((v) => typeof v === 'number') && (typeof b === 'number')) {
      const out = arr.map((v) => nativeMathPow(v, b));
      return isMat ? math.matrix(out as number[]) : out;
    }
    return nativeMathPow(a, b);
  },
}, { override: true, silent: true });

/** Apply a scalar function element-wise to numbers, nested lists and mathjs matrices. */
function mapElements(x: unknown, fn: (v: unknown) => unknown): unknown {
  if (Array.isArray(x)) return x.map((item) => mapElements(item, fn));
  if (x && typeof x === 'object' && (x as { isMatrix?: boolean }).isMatrix === true) {
    return math.matrix(mapElements((x as { toArray: () => unknown }).toArray(), fn) as number[]);
  }
  return fn(x);
}

const JAVASCRIPT_MATH: Record<string, unknown> = Object.fromEntries(
  Object.getOwnPropertyNames(Math).map((name) => [name, (Math as unknown as Record<string, unknown>)[name]]),
);
JAVASCRIPT_MATH.pi = Math.PI;
JAVASCRIPT_MATH.e = Math.E;

// Register helpful physics constants without clobbering user variables
const PHYSICS_CONSTANTS: Record<string, string> = {
  g_0: '9.80665 m/s^2',
  c_0: '299792458 m/s',
  h_p: '6.62607015e-34 J*s',
  k_B: '1.380649e-23 J/K',
  G_N: '6.67430e-11 m^3/(kg*s^2)',
  e_0: '1.602176634e-19 C',
  N_A: '6.02214076e23 mol^-1',
};

/**
 * Read a zero-based element from a nested JavaScript array or mathjs Matrix.
 * mathjs can interpret chained AccessorNodes on a multidimensional Matrix as
 * one multi-dimensional index, which causes rank mismatches for expressions
 * such as `tensor[0][0][0]`. This helper deliberately applies each index to
 * the result of the previous index, matching normal JavaScript array semantics.
 */
function tensorGet(value: unknown, rawIndices: unknown): unknown {
  const toNativeArray = (candidate: unknown): unknown => {
    if (candidate && typeof candidate === 'object' &&
        (candidate as { isMatrix?: boolean }).isMatrix &&
        typeof (candidate as { toArray?: () => unknown }).toArray === 'function') {
      return (candidate as { toArray: () => unknown }).toArray();
    }
    return candidate;
  };
  // Depending on mathjs configuration, an ArrayNode argument can arrive as a
  // native array or a mathjs Matrix. Accept both forms for the index vector.
  const indices = toNativeArray(rawIndices);
  if (!Array.isArray(indices)) {
    throw new Error('Tensor indexing expects a list of indices.');
  }

  let current: unknown = value;
  for (const rawIndex of indices) {
    current = toNativeArray(current);

    const indexValue = rawIndex && typeof rawIndex === 'object' &&
      typeof (rawIndex as { valueOf?: () => unknown }).valueOf === 'function'
        ? (rawIndex as { valueOf: () => unknown }).valueOf()
        : rawIndex;
    if (Array.isArray(current)) {
      const numericIndex = Number(indexValue);
      if (!Number.isInteger(numericIndex) || numericIndex < 0) {
        throw new Error(`Array indices must be non-negative integers; received ${String(indexValue)}.`);
      }
      if (numericIndex >= current.length) {
        throw new Error(`Array index ${numericIndex} is out of range for dimension of size ${current.length}.`);
      }
      current = current[numericIndex];
      continue;
    }
    if (current && typeof current === 'object' && typeof indexValue === 'string') {
      if (!Object.prototype.hasOwnProperty.call(current, indexValue)) {
        throw new Error(`Dictionary key '${indexValue}' does not exist.`);
      }
      current = (current as Record<string, unknown>)[indexValue];
      continue;
    }
    throw new Error(`Cannot apply another tensor index to a scalar value (index ${String(indexValue)}).`);
  }
  return current;
}

/**
 * Rewrite chained indexing into explicit sequential tensor access. For example,
 * `y[z][r][c]` becomes `tensorGet(y, [z, r, c])`, and `y[z]` returns its
 * first-dimensional slice. This matches zero-based JavaScript array semantics.
 */
function rewriteChainedTensorIndexing(expression: string): string {
  return expression.replace(
    /(?<![A-Za-z0-9_$.])([A-Za-z_][A-Za-z0-9_]*)((?:\s*\[[^\[\]]+\]){1,})/g,
    (match, identifier: string, suffix: string) => {
      const indices = Array.from(suffix.matchAll(/\[([^\[\]]+)\]/g), (part) => part[1].trim());
      return indices.length >= 1
        ? `tensorGet(${identifier}, [${indices.join(', ')}])`
        : match;
    },
  );
}

const RESERVED_SUBSCRIPT_SYMBOLS = new Set([
  ...Object.keys(PHYSICS_CONSTANTS),
  ...Object.getOwnPropertyNames(Math).filter((name) => name.includes('_')),
]);

function asNativeSequence(value: unknown): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object' &&
      (value as { isMatrix?: boolean }).isMatrix &&
      typeof (value as { toArray?: () => unknown }).toArray === 'function') {
    const array = (value as { toArray: () => unknown }).toArray();
    return Array.isArray(array) ? array : null;
  }
  return null;
}

function parseSubscriptedName(name: string): { base: string; index: string } | null {
  const match = name.match(/^([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*)_([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*|\d+)$/);
  return match ? { base: match[1], index: match[2] } : null;
}

/** Math sequence subscripts are one-based: x_1 is the first item of x. */
function resolveSequencePosition(indexExpression: string, scope: Record<string, unknown>): number {
  let raw: unknown;
  if (/^\d+$/.test(indexExpression)) raw = Number(indexExpression);
  else if (Object.prototype.hasOwnProperty.call(scope, indexExpression)) raw = scope[indexExpression];
  else raw = math.evaluate(indexExpression, scope);

  if (raw && typeof raw === 'object' && typeof (raw as { valueOf?: () => unknown }).valueOf === 'function') {
    raw = (raw as { valueOf: () => unknown }).valueOf();
  }
  const oneBased = Number(raw);
  if (!Number.isInteger(oneBased) || oneBased < 1) {
    throw new Error(`Sequence index '${indexExpression}' must resolve to a positive integer (1, 2, 3, ...).`);
  }
  return oneBased - 1;
}

function setSequenceItem(sequence: unknown, zeroBasedIndex: number, nextValue: unknown): unknown[] {
  // A scalar base is treated as a constant initial value for an indexed family.
  // The first indexed write promotes it to an array, preserving the scalar at index 1.
  const current = asNativeSequence(sequence) ?? (sequence === undefined ? [] : [sequence]);
  const next = [...current];
  while (next.length <= zeroBasedIndex) next.push(0);
  next[zeroBasedIndex] = nextValue;
  return next;
}

/** Read one-based mathematical sequence notation. Arrays are indexed by the
 * subscript; scalar bases broadcast as constant sequences (e.g. y=1 => y_i=1).
 */
function sequenceGet(sequence: unknown, rawIndex: unknown): unknown {
  const indexValue = rawIndex && typeof rawIndex === 'object' &&
    typeof (rawIndex as { valueOf?: () => unknown }).valueOf === 'function'
      ? (rawIndex as { valueOf: () => unknown }).valueOf()
      : rawIndex;
  const oneBased = Number(indexValue);
  if (!Number.isInteger(oneBased) || oneBased < 1) {
    throw new Error(`Mathematical subscripts must be positive integers; received ${String(indexValue)}.`);
  }
  const items = asNativeSequence(sequence);
  if (!items) return sequence;
  if (oneBased > items.length) {
    throw new Error(`Sequence index ${oneBased} is out of range for a sequence of ${items.length} elements.`);
  }
  return items[oneBased - 1];
}

/** Rewrite x_i to sequenceGet(x, i). The base and index remain separate identifiers. */
function rewriteSequenceSubscriptReads(expression: string): string {
  const stringLiterals: string[] = [];
  const protectedExpression = expression.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (literal) => {
    const token = `MATHSTRINGTOKEN${stringLiterals.length}XYZ`;
    stringLiterals.push(literal);
    return token;
  });
  let rewritten = protectedExpression.replace(
    /(?<![A-Za-z0-9_$.])([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*)_([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*|\d+)\b(?!\s*\()/g,
    (whole, base: string, index: string) => {
      if (RESERVED_SUBSCRIPT_SYMBOLS.has(whole)) return whole;
      // Every non-reserved subscripted identifier is a sequence access. Keep
      // the base and index as separate identifiers in the expression tree.
      // tensorGet reports a clear error if the base is not a list/tensor.
      return `sequenceGet(${base}, ${index})`;
    },
  );
  stringLiterals.forEach((literal, index) => {
    rewritten = rewritten.replace(`MATHSTRINGTOKEN${index}XYZ`, literal);
  });
  return rewritten;
}

function rewriteSequenceReadsOutsideAssignment(expression: string): string {
  const assignment = expression.match(/^(\s*[A-Za-z_\u0600-\u06FF][A-Za-z0-9_\u0600-\u06FF]*(?:_[A-Za-z0-9_\u0600-\u06FF]+)?\s*=(?!=)\s*)([\s\S]+)$/);
  if (assignment) return `${assignment[1]}${rewriteSequenceSubscriptReads(assignment[2])}`;
  return rewriteSequenceSubscriptReads(expression);
}

function assignSequenceSubscript(
  lhs: string,
  rhs: string,
  scope: Record<string, unknown>,
): { handled: boolean; value?: unknown; base?: string; index?: string } {
  const parsed = parseSubscriptedName(lhs.trim());
  if (!parsed || RESERVED_SUBSCRIPT_SYMBOLS.has(lhs.trim())) return { handled: false };
  if (!Object.prototype.hasOwnProperty.call(scope, parsed.base)) {
    throw new Error(`Sequence '${parsed.base}' is not defined. Define the base variable before assigning '${parsed.base}_${parsed.index}'.`);
  }

  const position = resolveSequencePosition(parsed.index, scope);
  const normalizedRhs = normalizeScriptExpression(rhs, false, scope);
  // Undefined symbols remain unresolved; sequence writes must never invent
  // numeric values for missing variables.
  const nextValue: unknown = math.evaluate(normalizedRhs, scope);
  scope[parsed.base] = setSequenceItem(scope[parsed.base], position, nextValue);
  return { handled: true, value: nextValue, base: parsed.base, index: String(position + 1) };
}

function makeAngleScope(angleMode: AngleMode): Record<string, unknown> {
  const factor =
    angleMode === 'deg' ? Math.PI / 180 : angleMode === 'grad' ? Math.PI / 200 : 1;
  const invFactor = 1 / factor;

  const numericValues = (inputs: unknown[]): number[] => {
    const flatten = (value: unknown): unknown[] => {
      const sequence = asNativeSequence(value);
      return sequence ? sequence.flatMap(flatten) : [value];
    };
    const values = inputs.flatMap(flatten).map((value) => {
      if (typeof value === 'number') return value;
      if (value && typeof value === 'object' && typeof (value as { valueOf?: () => unknown }).valueOf === 'function') {
        const primitive = (value as { valueOf: () => unknown }).valueOf();
        if (typeof primitive === 'number') return primitive;
      }
      throw new Error(`Statistical functions expect numeric values; received ${String(value)}.`);
    });
    if (values.length === 0) throw new Error('At least one numeric value is required.');
    if (values.some((value) => !Number.isFinite(value))) throw new Error('Statistical functions require finite values.');
    return values;
  };
  const sumValues = (...inputs: unknown[]) => numericValues(inputs).reduce((total, value) => total + value, 0);
  const productValues = (...inputs: unknown[]) => numericValues(inputs).reduce((total, value) => total * value, 1);
  const meanValue = (...inputs: unknown[]) => {
    const values = numericValues(inputs);
    return values.reduce((total, value) => total + value, 0) / values.length;
  };
  const medianValue = (...inputs: unknown[]) => {
    const values = numericValues(inputs).sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
  };
  const varianceValue = (...inputs: unknown[]) => {
    const values = numericValues(inputs);
    const average = values.reduce((total, value) => total + value, 0) / values.length;
    return values.reduce((total, value) => total + (value - average) ** 2, 0) / values.length;
  };
  const stdValue = (...inputs: unknown[]) => Math.sqrt(varianceValue(...inputs));
  const modeValue = (...inputs: unknown[]): number | number[] => {
    const values = numericValues(inputs);
    const frequencies = new Map<number, number>();
    values.forEach((value) => frequencies.set(value, (frequencies.get(value) ?? 0) + 1));
    const highest = Math.max(...frequencies.values());
    const modes = [...frequencies.entries()]
      .filter(([, count]) => count === highest)
      .map(([value]) => value)
      .sort((a, b) => a - b);
    return highest === 1 ? [] : modes.length === 1 ? modes[0] : modes;
  };
  const quantileValue = (valuesInput: unknown, probabilityInput: unknown): number => {
    const values = numericValues([valuesInput]).sort((a, b) => a - b);
    const probability = Number(probabilityInput);
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
      throw new Error('quantile(values, p) expects p between 0 and 1.');
    }
    const position = (values.length - 1) * probability;
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    return values[lower] + (values[upper] - values[lower]) * (position - lower);
  };
  const cumulativeSum = (...inputs: unknown[]): number[] => {
    let total = 0;
    return numericValues(inputs).map((value) => (total += value));
  };
  const toRad = (x: unknown): number => {
    if (typeof x === 'number') return x * factor;
    if (x && typeof (x as { toNumber?: (u: string) => number }).toNumber === 'function') {
      try {
        return (x as { toNumber: (u: string) => number }).toNumber('rad');
      } catch {
        return Number(x) * factor;
      }
    }
    return Number(x) * factor;
  };

  return {
    // The complete native JavaScript Math API is available as `math.*` by default.
    math: JAVASCRIPT_MATH,
    // ML, statistics, economics, text, cryptography and CSV helpers. Built-ins below win on name clashes.
    ...DATA_FUNCTIONS,
    // Common math/statistics functions are available without imports.
    sum: (...values: unknown[]) => sumValues(...values),
    prod: (...values: unknown[]) => productValues(...values),
    product: (...values: unknown[]) => productValues(...values),
    mean: (...values: unknown[]) => meanValue(...values),
    average: (...values: unknown[]) => meanValue(...values),
    avg: (...values: unknown[]) => meanValue(...values),
    median: (...values: unknown[]) => medianValue(...values),
    variance: (...values: unknown[]) => varianceValue(...values),
    std: (...values: unknown[]) => stdValue(...values),
    stddev: (...values: unknown[]) => stdValue(...values),
    mode: (...values: unknown[]) => modeValue(...values),
    quantile: (values: unknown, probability: unknown) => quantileValue(values, probability),
    cumsum: (...values: unknown[]) => cumulativeSum(...values),
    min: (...values: unknown[]) => minOf(numericValues(values)),
    max: (...values: unknown[]) => maxOf(numericValues(values)),
    sin: (x: unknown) => mapElements(x, (v) => Math.sin(toRad(v))),
    cos: (x: unknown) => mapElements(x, (v) => Math.cos(toRad(v))),
    tan: (x: unknown) => mapElements(x, (v) => Math.tan(toRad(v))),
    asin: (x: number) => mapElements(x, (v) => Math.asin(v as number) * invFactor) as number,
    acos: (x: number) => mapElements(x, (v) => Math.acos(v as number) * invFactor) as number,
    atan: (x: number) => mapElements(x, (v) => Math.atan(v as number) * invFactor) as number,
    ln: (x: number) => mapElements(x, (v) => Math.log(v as number)) as number,
    log10: (x: number) => mapElements(x, (v) => Math.log10(v as number)) as number,
    log2: (x: number) => mapElements(x, (v) => Math.log2(v as number)) as number,
    sec: (x: unknown) => 1 / Math.cos(toRad(x)),
    csc: (x: unknown) => 1 / Math.sin(toRad(x)),
    cot: (x: unknown) => 1 / Math.tan(toRad(x)),
    nroot: (x: number, n: number) => (x < 0 && Math.abs(n % 2) === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)),
    root: (x: number, n: number) => (x < 0 && Math.abs(n % 2) === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)),
    nCr: (n: number, r: number) => math.combinations(n, r),
    nPr: (n: number, r: number) => math.permutations(n, r),
    isPrime: (n: number) => {
      if (!Number.isInteger(n) || n < 2) return false;
      for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
      return true;
    },
    // Geometry, displacement, area & volume helpers
    distance: (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1),
    areaCircle: (r: number) => Math.PI * r * r,
    areaTriangle: (b: number, h: number) => 0.5 * b * h,
    areaRect: (w: number, h: number) => w * h,
    areaTrapezoid: (a: number, b: number, h: number) => 0.5 * (a + b) * h,
    volumeSphere: (r: number) => (4 / 3) * Math.PI * r * r * r,
    volumeCylinder: (r: number, h: number) => Math.PI * r * r * h,
    volumeCone: (r: number, h: number) => (1 / 3) * Math.PI * r * r * h,
    volumeCube: (s: number) => s * s * s,
    volumeBox: (l: number, w: number, h: number) => l * w * h,
    surfaceAreaSphere: (r: number) => 4 * Math.PI * r * r,
    // Multidimensional tensor helpers. Chained indexing is normalized to this
    // function so nested arrays keep their true rank during element access.
    tensor: (arr: unknown) => math.matrix(arr as math.MathArray),
    tensorGet,
    sequenceGet,
    shape: (arr: unknown) => math.size(arr as math.Matrix),
    rank: (arr: unknown) => {
      const sz = math.size(arr as math.Matrix);
      return Array.isArray(sz) ? sz.length : (sz as math.Matrix).size().length;
    },
    deg: Math.PI / 180,
    rad: 1,
    grad: Math.PI / 200,
    // Friendly shorthand constants
    g: math.unit(9.81, 'm/s^2'),
    ...Object.fromEntries(
      Object.entries(PHYSICS_CONSTANTS).map(([k, v]) => [k, math.unit(v)])
    ),
  };
}

function fmtNum(val: number, precision: number, numberFormat: NumberFormat): string {
  if (!Number.isFinite(val)) {
    if (Number.isNaN(val)) return 'NaN';
    return val > 0 ? '∞' : '-∞';
  }
  if (Math.abs(val) < 1e-12) return '0';

  if (numberFormat === 'scientific') {
    return val.toExponential(Math.max(1, precision - 1));
  }
  if (numberFormat === 'fraction') {
    try {
      const frac = math.fraction(val);
      const d = Number(frac.d);
      const n = Number(frac.n);
      const s = Number(frac.s);
      if (d <= 1000 && Math.abs(frac.valueOf() - val) < 1e-9) {
        if (d === 1) return `${s * n}`;
        return `${s < 0 ? '-' : ''}${n}/${d}`;
      }
    } catch {
      // fall back to decimal
    }
  }
  if (numberFormat === 'decimal') {
    const fixed = val.toFixed(Math.min(10, precision));
    return fixed.replace(/\.?0+$/, '');
  }
  // auto
  if (Math.abs(val) >= 1e7 || (Math.abs(val) > 0 && Math.abs(val) < 1e-4)) {
    return val.toExponential(Math.max(2, precision - 1));
  }
  return math.format(val, { precision: Math.min(12, precision) });
}

function numToLatex(val: number, precision: number, numberFormat: NumberFormat): string {
  if (!Number.isFinite(val)) {
    if (Number.isNaN(val)) return '\\text{NaN}';
    return val > 0 ? '\\infty' : '-\\infty';
  }
  if (Math.abs(val) < 1e-12) return '0';
  if (numberFormat === 'fraction') {
    try {
      const frac = math.fraction(val);
      const d = Number(frac.d);
      const n = Number(frac.n);
      const s = Number(frac.s);
      if (d <= 1000 && Math.abs(frac.valueOf() - val) < 1e-9) {
        if (d === 1) return `${s * n}`;
        return `${s < 0 ? '-' : ''}\\frac{${n}}{${d}}`;
      }
    } catch {
      // ignore
    }
  }
  const s = fmtNum(val, precision, numberFormat);
  if (s.includes('e')) {
    const [m, exp] = s.split('e');
    return `${m} \\times 10^{${exp.replace(/^\+/, '')}}`;
  }
  return s;
}

function formatArrayText(items: unknown[], precision: number, numberFormat: NumberFormat): string {
  const formatItem = (item: unknown): string => {
    if (Array.isArray(item)) return formatArrayText(item, precision, numberFormat);
    if (typeof item === 'number') return fmtNum(item, precision, numberFormat);
    if (typeof item === 'string') return item;
    if (typeof item === 'boolean' || item == null) return String(item);
    return math.format(item, { precision: Math.min(8, precision) });
  };
  return `[${items.map(formatItem).join(', ')}]`;
}

function formatArrayLatex(items: unknown[], precision: number, numberFormat: NumberFormat): string {
  const scalarLatex = (item: unknown): string => {
    if (typeof item === 'number') return numToLatex(item, precision, numberFormat);
    if (typeof item === 'boolean' || item == null) return `\\text{${String(item)}}`;
    if (typeof item === 'string') return `\\text{${item.replace(/[\\{}%#&_$]/g, (ch) => `\\${ch}`)}}`;
    return safeToTex(math.format(item, { precision: Math.min(8, precision) }));
  };

  if (items.length === 0) return '\\left[\\,\\right]';
  const childArrays = items.filter(Array.isArray) as unknown[][];
  const allChildrenAreArrays = childArrays.length === items.length;

  // Rectangular 2D arrays use a conventional matrix. Ragged rows retain their
  // own brackets so no implicit padding or missing cells are suggested.
  if (allChildrenAreArrays && childArrays.every((row) => row.every((cell) => !Array.isArray(cell)))) {
    const rowLengths = childArrays.map((row) => row.length);
    const rectangular = rowLengths.every((length) => length === rowLengths[0]);
    if (rectangular) {
      return `\\begin{bmatrix}${childArrays.map((row) => row.map(scalarLatex).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
    }
    return `\\left[\\begin{array}{l}${childArrays.map((row) => `\\left[${row.map(scalarLatex).join(', \\;')}\\right]`).join(' \\\\ ')}\\end{array}\\right]`;
  }

  // Higher-rank tensors are displayed as nested slices recursively (3D, 4D, ...).
  if (allChildrenAreArrays) {
    return `\\left[\\begin{array}{c}${childArrays.map((child) => formatArrayLatex(child, precision, numberFormat)).join(' \\\\[6pt] ')}\\end{array}\\right]`;
  }

  return `\\left[${items.map((item) => Array.isArray(item)
    ? formatArrayLatex(item, precision, numberFormat)
    : scalarLatex(item)).join(', \\;')}\\right]`;
}

export function formatEvalValue(
  value: unknown,
  precision: number,
  numberFormat: NumberFormat
): { text: string; latex: string; numericValue?: number; unit?: string } {
  // JavaScript bridge functions may intentionally return undefined (for
  // example, a side-effect-only helper). Do not pass undefined to math.format: some
  // mathjs formatting paths attempt to call toString() on the missing value.
  if (value === undefined) {
    return { text: 'undefined', latex: String.raw`\text{undefined}` };
  }
  if (value === null) {
    return { text: 'null', latex: String.raw`\text{null}` };
  }
  if (typeof value === 'number') {
    return {
      text: fmtNum(value, precision, numberFormat),
      latex: numToLatex(value, precision, numberFormat),
      numericValue: value,
    };
  }
  if (typeof value === 'boolean') {
    return { text: String(value), latex: `\\text{${value}}` };
  }
  if (typeof value === 'function') {
    return { text: '[Function]', latex: '\\text{function}' };
  }
  if (value && typeof value === 'object') {
    const obj = value as {
      isUnit?: boolean;
      isMatrix?: boolean;
      isComplex?: boolean;
      toTex?: (opts?: unknown) => string;
      format?: (opts?: unknown) => string;
      toArray?: () => unknown[];
      formatUnits?: () => string;
      toNumber?: () => number;
    };
    if (obj.isUnit) {
      const formatted = math.format(value as math.Unit, { precision: Math.min(8, precision) });
      const unitStr = obj.formatUnits ? obj.formatUnits() : '';
      let tex = formatted;
      try {
        tex = obj.toTex ? obj.toTex({ precision: Math.min(8, precision) }) : formatted;
      } catch {
        tex = `\\text{${formatted}}`;
      }
      return { text: formatted, latex: tex, unit: unitStr };
    }
    if (obj.isComplex) {
      const formatted = math.format(value as math.Complex, { precision: Math.min(8, precision) });
      return { text: formatted, latex: formatted.replace('i', '\\,i') };
    }
    if (obj.isMatrix) {
      const matrixArray = obj.toArray ? obj.toArray() : null;
      if (Array.isArray(matrixArray)) {
        return {
          text: formatArrayText(matrixArray, precision, numberFormat),
          latex: formatArrayLatex(matrixArray, precision, numberFormat),
        };
      }
      const formatted = math.format(value as math.Matrix, { precision: Math.min(6, precision) });
      let tex = formatted;
      try {
        tex = obj.toTex ? obj.toTex() : formatted;
      } catch {
        tex = formatted;
      }
      return { text: formatted, latex: tex };
    }
    if (Array.isArray(value)) {
      return {
        text: formatArrayText(value, precision, numberFormat),
        latex: formatArrayLatex(value, precision, numberFormat),
      };
    }
    if (isPlainDictionary(value)) {
      const entries = Object.entries(value).map(([key, item]) => ({ key, formatted: formatEvalValue(item, precision, numberFormat) }));
      const text = `{ ${entries.map(({ key, formatted }) => `${key}: ${formatted.text}`).join(', ')} }`;
      const rows = entries.map(({ key, formatted }) => `${String.raw`\text{${key.replace(/[\\{}%#&_$]/g, (ch) => `\\${ch}`)}}`}: ${formatted.latex}`);
      const latex = String.raw`\left\{\begin{array}{l}${rows.join(String.raw` \\ `)}\end{array}\right\}`;
      return { text, latex };
    }
  }
  const str = math.format(value, { precision: Math.min(10, precision) });
  return { text: str, latex: safeToTex(str) };
}

function wrapArabicVarTex(name: string): string {
  return /[\u0600-\u06FF]/.test(name) ? `\\text{${name}}` : name;
}

function restoreArabicVarsTex(tex: string): string {
  let out = tex;
  const restored = restoreArabicVars(out);
  if (restored === out) return out;
  // Replace each Arabic identifier inside LaTeX with \text{...} so KaTeX keeps superscripts/fractions intact
  const arTokens = ['س', 'ص', 'ع', 'ل', 'م', 'ن', 'ك', 'هـ', 'ق', 'ف', 'ط', 'ب', 'أ', 'ج', 'د'];
  out = restored;
  for (const ch of arTokens) {
    out = out.split(`\\mathrm{${ch}}`).join(`\\text{${ch}}`);
    // Avoid double-wrapping existing \text{...}
    out = out.replace(new RegExp(`(?<!\\\\text\\{)${ch}(?!\\})`, 'g'), `\\text{${ch}}`);
  }
  return out;
}

function splitMathCallArguments(input: string): string[] {
  const args: string[] = [];
  let start = 0;
  let round = 0;
  let square = 0;
  let curly = 0;
  let quote = '';
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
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
    else if (ch === ',' && round === 0 && square === 0 && curly === 0) {
      args.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = input.slice(start).trim();
  if (tail || args.length) args.push(tail);
  return args;
}

function findMathCallEnd(input: string, openIndex: number): number {
  let depth = 0;
  let quote = '';
  let escaped = false;
  for (let i = openIndex; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function mathFunctionLatex(name: string, args: string[], rawArgs: string[]): string | null {
  const a = args;
  const first = a[0] ?? '';
  const second = a[1] ?? '';
  const third = a[2] ?? '';
  const fourth = a[3] ?? '';
  const op = (operator: string, arg: string) => `\\${operator}\\left(${arg}\\right)`;
  switch (name.toLowerCase()) {
    case 'sqrt': return a.length === 1 ? `\\sqrt{${first}}` : null;
    case 'cbrt': return a.length === 1 ? `\\sqrt[3]{${first}}` : null;
    case 'nroot': case 'root': return a.length === 2 ? `\\sqrt[${second}]{${first}}` : null;
    case 'sum': case 'prod': {
      const symbol = name.toLowerCase() === 'sum' ? '\\sum' : '\\prod';
      if (a.length === 4) return `${symbol}\\limits_{${second}=${third}}^{${fourth}} ${first}`;
      if (a.length === 1) {
        const isSimpleName = /^[A-Za-z\u0370-\u03FF\u0621-\u064A][A-Za-z0-9_\u0370-\u03FF\u0621-\u064A]*$/.test(rawArgs[0] ?? '');
        if (isSimpleName) return `${symbol}_{i=1}^{n} ${first}_{i}`;
        return `${symbol}_{a\\in ${first}} a`;
      }
      return null;
    }
    case 'abs': return a.length === 1 ? `\\left|${first}\\right|` : null;
    case 'pow': return a.length === 2 ? `\\left(${first}\\right)^{${second}}` : null;
    case 'factorial': return a.length === 1 ? `{${first}}!` : null;
    case 'log10': return a.length === 1 ? `\\log_{10}\\left(${first}\\right)` : null;
    case 'log2': return a.length === 1 ? `\\log_{2}\\left(${first}\\right)` : null;
    case 'log': return a.length === 2 ? `\\log_{${second}}\\left(${first}\\right)` : a.length === 1 ? `\\log\\left(${first}\\right)` : null;
    case 'ln': return a.length === 1 ? `\\ln\\left(${first}\\right)` : null;
    case 'exp': return a.length === 1 ? `e^{${first}}` : null;
    case 'sin': case 'cos': case 'tan': case 'sec': case 'csc': case 'cot':
    case 'sinh': case 'cosh': case 'tanh': return a.length === 1 ? op(name.toLowerCase(), first) : null;
    case 'asin': return a.length === 1 ? `\\arcsin\\left(${first}\\right)` : null;
    case 'acos': return a.length === 1 ? `\\arccos\\left(${first}\\right)` : null;
    case 'atan': return a.length === 1 ? `\\arctan\\left(${first}\\right)` : null;
    case 'min': case 'max': return a.length >= 1 ? `\\${name.toLowerCase()}\\left\\{${a.join(',')}\\right\\}` : null;
    case 'gcd': return a.length >= 2 ? `\\gcd\\left(${a.join(',')}\\right)` : null;
    case 'lcm': return a.length >= 2 ? `\\operatorname{lcm}\\left(${a.join(',')}\\right)` : null;
    case 'ncr': case 'combinations': return a.length === 2 ? `\\binom{${first}}{${second}}` : null;
    case 'npr': case 'permutations': return a.length === 2 ? `\\frac{${first}!}{\\left(${first}-${second}\\right)!}` : null;
    case 'diff': {
      if (a.length < 1 || a.length > 3) return null;
      const variable = second || 'x';
      const order = third && /^\d+$/.test(rawArgs[2] ?? '') ? Number(rawArgs[2]) : 1;
      return order === 1
        ? `\\frac{d}{d${variable}}\\left(${first}\\right)`
        : `\\frac{d^{${order}}}{d${variable}^{${order}}}\\left(${first}\\right)`;
    }
    case 'integrate': case 'integral': {
      if (a.length === 1) return `\\int ${first}\\,d x`;
      if (a.length === 2) return `\\int ${first}\\,d${second}`;
      if (a.length >= 4) return `\\int_{${third}}^{${fourth}} ${first}\\,d${second}`;
      return null;
    }
    case 'lim': case 'limit': return a.length >= 3 ? `\\lim_{${second}\\to ${third}} ${first}` : null;
    case 'mean': case 'average': case 'avg': return a.length === 1 ? `\\bar{x}` : null;
    case 'median': return a.length === 1 ? `\\widetilde{x}` : null;
    case 'mode': return a.length === 1 ? `\\operatorname{Mo}` : null;
    case 'std': case 'stddev': return a.length === 1 ? `\\sigma` : null;
    case 'variance': return a.length === 1 ? `\\sigma^2` : null;
    case 'quantile': return a.length === 2 ? `Q_{${second}}\\left(${first}\\right)` : null;
    case 'cumsum': return a.length === 1 ? `S_i=\\sum_{j=1}^{i} a_j` : null;
    case 'det': return a.length === 1 ? `\\det\\left(${first}\\right)` : null;
    case 'inv': return a.length === 1 ? `${first}^{-1}` : null;
    case 'transpose': return a.length === 1 ? `${first}^{\\mathsf T}` : null;
    case 'dot': return a.length === 2 ? `${first}\\cdot ${second}` : null;
    case 'cross': return a.length === 2 ? `${first}\\times ${second}` : null;
    case 'mod': return a.length === 2 ? `${first}\\bmod ${second}` : null;
    case 'round': return a.length === 1 ? `\\operatorname{round}\\left(${first}\\right)` : null;
    case 'floor': return a.length === 1 ? `\\left\\lfloor ${first} \\right\\rfloor` : null;
    case 'ceil': return a.length === 1 ? `\\left\\lceil ${first} \\right\\rceil` : null;
    case 'isprime': return a.length === 1 ? `\\operatorname{Prime}\\left(${first}\\right)` : null;
    default: return null;
  }
}

/** Replace callable language names by TeX placeholders before MathJS formatting.
 * This keeps the executable .ms syntax intact while giving Word View standard
 * mathematical notation for operators such as sums, roots, derivatives, etc.
 */
function replaceMathCallsWithTexTokens(
  expression: string,
  replacements: Map<string, string>,
  depth = 0,
): string {
  if (depth > 12) return expression;
  let output = '';
  let index = 0;
  while (index < expression.length) {
    const ch = expression[index];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let end = index + 1;
      let escaped = false;
      while (end < expression.length) {
        const current = expression[end++];
        if (escaped) escaped = false;
        else if (current === '\\') escaped = true;
        else if (current === quote) break;
      }
      output += expression.slice(index, end);
      index = end;
      continue;
    }
    const identifierMatch = expression.slice(index).match(/^[A-Za-z][A-Za-z0-9_]*/);
    if (!identifierMatch) {
      output += ch;
      index++;
      continue;
    }
    const identifier = identifierMatch[0];
    const afterIdentifier = index + identifier.length;
    let openIndex = afterIdentifier;
    while (/\s/.test(expression[openIndex] ?? '') && openIndex < expression.length) openIndex++;
    if (expression[openIndex] !== '(') {
      output += identifier;
      index = afterIdentifier;
      continue;
    }
    const closeIndex = findMathCallEnd(expression, openIndex);
    if (closeIndex < 0) {
      output += expression.slice(index);
      break;
    }
    const inner = expression.slice(openIndex + 1, closeIndex);
    const rawArgs = splitMathCallArguments(inner);
    const knownLatexFunction = mathFunctionLatex(identifier, rawArgs.map((arg) => arg), rawArgs);
    if (knownLatexFunction !== null) {
      const renderedArgs = rawArgs.map((arg) => safeToTex(arg, depth + 1));
      const latex = mathFunctionLatex(identifier, renderedArgs, rawArgs) ?? knownLatexFunction;
      const token = `MATHSTUDIOFUNCTIONTOKEN${replacements.size}TOKEN`;
      replacements.set(token, latex);
      output += token;
    } else {
      output += `${identifier}(${replaceMathCallsWithTexTokens(inner, replacements, depth + 1)})`;
    }
    index = closeIndex + 1;
  }
  return output;
}

export function safeToTex(expr: string, depth = 0): string {
  try {
    const trimmed = expr.trim();
    if (!trimmed) return '';
    const functionTokens = new Map<string, string>();
    const callsRewritten = replaceMathCallsWithTexTokens(trimmed, functionTokens, depth);
    // MathJS treats x_i as a single escaped identifier. Replace subscripted
    // identifiers with temporary safe symbols before parsing, then restore them
    // as true TeX subscripts.
    const subscriptSymbols = new Map<string, { base: string; index: string }>();
    const texInput = callsRewritten.replace(
      /(?<![A-Za-z0-9_])([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*)_(?:\{([A-Za-z0-9\u0600-\u06FF]+)\}|([A-Za-z0-9\u0600-\u06FF]+))(?![A-Za-z0-9\u0600-\u06FF]|\s*\()/g,
      (_whole, base: string, bracedIndex: string | undefined, plainIndex: string | undefined) => {
        const index = bracedIndex || plainIndex || '';
        const placeholder = `MATHSTUDIOSUBSCRIPT${subscriptSymbols.size}TOKEN`;
        subscriptSymbols.set(placeholder, { base, index });
        return placeholder;
      },
    );
    const parsed = math.parse(texInput);
    let tex = parsed.toTex({ parenthesis: 'auto' });
    for (const [placeholder, parts] of subscriptSymbols) {
      const replacement = `${parts.base}_{${parts.index}}`;
      tex = tex.split(`\\mathrm{${placeholder}}`).join(replacement);
      tex = tex.split(placeholder).join(replacement);
    }
    for (const [placeholder, latex] of functionTokens) {
      tex = tex.split(`\\mathrm{${placeholder}}`).join(latex);
      tex = tex.split(placeholder).join(latex);
    }

    // Normalize a few MathJS aliases that aren't intercepted above.
    tex = tex.replace(/\\mathrm\{ln\}/g, '\\ln');
    tex = tex.replace(/\\mathrm\{log10\}/g, '\\log_{10}');
    tex = tex.replace(/\\mathrm\{log2\}/g, '\\log_{2}');
    tex = tex.replace(/\\mathrm\{gcd\}/g, '\\gcd');
    tex = tex.replace(/\\mathrm\{lcm\}/g, '\\operatorname{lcm}');
    tex = tex.replace(/\\mathrm\{det\}/g, '\\det');
    tex = tex.replace(/\\mathrm\{sec\}/g, '\\sec');
    tex = tex.replace(/\\mathrm\{csc\}/g, '\\csc');
    tex = tex.replace(/\\mathrm\{cot\}/g, '\\cot');
    tex = tex.replace(/\\mathrm\{asin\}/g, '\\arcsin');
    tex = tex.replace(/\\mathrm\{acos\}/g, '\\arccos');
    tex = tex.replace(/\\mathrm\{atan\}/g, '\\arctan');
    return restoreArabicVarsTex(tex);
  } catch {
    // Preserve mathematical function notation even when MathJS cannot parse a
    // partially typed/language-specific expression. Do not fall back to raw
    // programming names such as sqrt(), sum(), or diff().
    const fallbackTokens = new Map<string, string>();
    const fallbackCalls = replaceMathCallsWithTexTokens(expr, fallbackTokens, depth);
    let cleaned = restoreArabicVars(fallbackCalls).replace(
      /(?<![A-Za-z0-9_])([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*)_(?:\{([A-Za-z0-9\u0600-\u06FF]+)\}|([A-Za-z0-9\u0600-\u06FF]+))(?![A-Za-z0-9\u0600-\u06FF]|\s*\()/g,
      (_whole, base: string, bracedIndex: string | undefined, plainIndex: string | undefined) => `${base}_{${bracedIndex || plainIndex || ''}}`,
    );
    for (const [placeholder, latex] of fallbackTokens) {
      cleaned = cleaned.split(placeholder).join(latex);
    }
    return restoreArabicVarsTex(cleaned).replace(/</g, '\\lt ').replace(/>/g, '\\gt ');
  }
}

/** Split top-level comma-separated arguments respecting nested parens/brackets */
function splitTopArgs(str: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    if (ch === ',' && depth === 0) {
      args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim() || args.length > 0) args.push(current.trim());
  return args;
}

/** Match a single-call command like cmd(arg1, arg2, ...) covering the entire line */
function matchCommandCall(line: string, names: string[]): { name: string; args: string[] } | null {
  for (const name of names) {
    const re = new RegExp(`^${name}\\s*\\((.*)\\)$`, 'i');
    const m = line.match(re);
    if (!m) continue;
    // Verify the opening '(' actually pairs with the final ')'
    const openIdx = line.indexOf('(');
    let depth = 0;
    let balancedToEnd = true;
    for (let i = openIdx; i < line.length; i++) {
      if (line[i] === '(') depth++;
      else if (line[i] === ')') {
        depth--;
        if (depth === 0 && i < line.length - 1) {
          balancedToEnd = false;
          break;
        }
      }
    }
    if (balancedToEnd && depth === 0) {
      return { name: name.toLowerCase(), args: splitTopArgs(m[1]) };
    }
  }
  return null;
}

/** Symbolic indefinite integration for polynomials & common elementary forms */
function symbolicIntegrate(
  expr: string,
  variable: string,
  displayVar: string
): { text: string; latex: string; evalFn?: (x: number) => number; steps: Step[] } | null {
  const trimmed = expr.trim();
  // 1. Polynomial case (handles arbitrary linear combinations of x^n)
  const polyParsed = parsePolynomial(math, trimmed, variable);
  if (polyParsed) {
    const antiPoly = new Array<number>(polyParsed.poly.length + 1).fill(0);
    for (let d = 0; d < polyParsed.poly.length; d++) {
      antiPoly[d + 1] = polyParsed.poly[d] / (d + 1);
    }
    const text = `${polyToText(antiPoly, displayVar)} + C`;
    const latex = `${polyToLatex(antiPoly, displayVar)} + C`;
    const steps: Step[] = [
      {
        index: 1,
        level: 'major',
        ruleId: 'int-power-setup',
        descriptionEn: `Apply linearity and the power rule ∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + C to each term.`,
        descriptionAr: `نطبق الخطية وقاعدة القوة ∫ سⁿ دس = سⁿ⁺¹ / (ن + 1) + ث لكل حد.`,
        beforeLatex: `\\int \\left(${polyToLatex(polyParsed.poly, displayVar)}\\right) d${displayVar}`,
        afterLatex: latex,
      },
    ];
    return { text, latex, evalFn: (x: number) => polyEval(antiPoly, x), steps };
  }

  // 2. Common elementary functions
  const compact = trimmed.replace(/\s+/g, '');
  const v = variable;
  const dv = displayVar;
  if (compact === `sin(${v})`) {
    return {
      text: `-cos(${dv}) + C`,
      latex: `-\\cos(${dv}) + C`,
      evalFn: (x) => -Math.cos(x),
      steps: [
        {
          index: 1,
          level: 'major',
          ruleId: 'int-sin',
          descriptionEn: `Standard integral of sine: ∫ sin(${dv}) d${dv} = −cos(${dv}) + C.`,
          descriptionAr: `التكامل القياسي لجيب الزاوية: ∫ جا(${dv}) د${dv} = −جتا(${dv}) + ث.`,
          beforeLatex: `\\int \\sin(${dv})\\,d${dv}`,
          afterLatex: `-\\cos(${dv}) + C`,
        },
      ],
    };
  }
  if (compact === `cos(${v})`) {
    return {
      text: `sin(${dv}) + C`,
      latex: `\\sin(${dv}) + C`,
      evalFn: (x) => Math.sin(x),
      steps: [
        {
          index: 1,
          level: 'major',
          ruleId: 'int-cos',
          descriptionEn: `Standard integral of cosine: ∫ cos(${dv}) d${dv} = sin(${dv}) + C.`,
          descriptionAr: `التكامل القياسي لجيب التمام: ∫ جتا(${dv}) د${dv} = جا(${dv}) + ث.`,
          beforeLatex: `\\int \\cos(${dv})\\,d${dv}`,
          afterLatex: `\\sin(${dv}) + C`,
        },
      ],
    };
  }
  if (compact === `exp(${v})` || compact === `e^${v}` || compact === `e^(${v})`) {
    return {
      text: `e^${dv} + C`,
      latex: `e^{${dv}} + C`,
      evalFn: (x) => Math.exp(x),
      steps: [
        {
          index: 1,
          level: 'major',
          ruleId: 'int-exp',
          descriptionEn: `The exponential function is its own antiderivative: ∫ e^${dv} d${dv} = e^${dv} + C.`,
          descriptionAr: `الدالة الأسية تكاملها نفسها: ∫ هـ^${dv} د${dv} = هـ^${dv} + ث.`,
          beforeLatex: `\\int e^{${dv}}\\,d${dv}`,
          afterLatex: `e^{${dv}} + C`,
        },
      ],
    };
  }
  if (compact === `1/${v}` || compact === `${v}^-1` || compact === `${v}^(-1)`) {
    return {
      text: `ln|${dv}| + C`,
      latex: `\\ln\\left|${dv}\\right| + C`,
      steps: [
        {
          index: 1,
          level: 'major',
          ruleId: 'int-inv',
          descriptionEn: `Standard integral of reciprocal: ∫ (1/${dv}) d${dv} = ln|${dv}| + C.`,
          descriptionAr: `التكامل القياسي للمقلوب: ∫ (1/${dv}) د${dv} = لن|${dv}| + ث.`,
          beforeLatex: `\\int \\frac{1}{${dv}}\\,d${dv}`,
          afterLatex: `\\ln\\left|${dv}\\right| + C`,
        },
      ],
    };
  }
  if (compact === `sqrt(${v})` || compact === `${v}^0.5` || compact === `${v}^(1/2)`) {
    return {
      text: `(2/3)*${dv}^(3/2) + C`,
      latex: `\\frac{2}{3}${dv}^{3/2} + C`,
      evalFn: (x) => (2 / 3) * Math.pow(x, 1.5),
      steps: [
        {
          index: 1,
          level: 'major',
          ruleId: 'int-sqrt',
          descriptionEn: `Rewrite √${dv} as ${dv}^(1/2) and apply power rule.`,
          descriptionAr: `نعيد كتابة √${dv} بصورة ${dv}^(1/2) ونطبق قاعدة القوة.`,
          beforeLatex: `\\int \\sqrt{${dv}}\\,d${dv}`,
          afterLatex: `\\frac{2}{3}${dv}^{3/2} + C`,
        },
      ],
    };
  }
  return null;
}

/** Solve a useful, explicitly bounded subset of ordinary differential equations.
 * Supported forms are first-order linear ODEs with constant coefficients and
 * constant/polynomial forcing, plus second-order homogeneous constant-coefficient
 * ODEs. Unsupported forms fail with a clear diagnostic rather than guessing.
 */
function solveDifferentialEquation(
  equation: string,
  dependent: string,
  independent: string,
  scope: Record<string, unknown>,
): { text: string; latex: string; steps: Step[] } {
  const equals = equation.match(/(?<![<>=!])=(?!=)/);
  if (!equals || equation.indexOf('=', (equals.index ?? 0) + 1) >= 0) {
    throw new Error('Use dsolve(diff(y, x) = expression, y, x) with one equality.');
  }
  const splitAt = equals.index ?? -1;
  const left = equation.slice(0, splitAt).trim();
  const right = equation.slice(splitAt + 1).trim();
  const escapedDependent = dependent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedIndependent = independent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const derivativePattern = new RegExp(
    `diff\\s*\\(\\s*${escapedDependent}\\s*,\\s*${escapedIndependent}(?:\\s*,\\s*([12]))?\\s*\\)`,
    'gi',
  );
  const derivativeOrders: number[] = [];
  const replaceDerivatives = (source: string) => source.replace(derivativePattern, (_whole, orderRaw: string | undefined) => {
    const order = orderRaw ? Number(orderRaw) : 1;
    derivativeOrders.push(order);
    return order === 2 ? 'D2' : 'D1';
  });
  const replacedLeft = replaceDerivatives(left);
  const replacedRight = replaceDerivatives(right);
  if (derivativeOrders.length === 0) {
    throw new Error(`No derivative of ${dependent} with respect to ${independent} was found.`);
  }
  const maxOrder = Math.max(...derivativeOrders);
  if (derivativeOrders.some((order) => order !== 1 && order !== 2)) {
    throw new Error('dsolve currently supports first- and second-order derivatives.');
  }
  const residual = math.simplify(math.parse(`(${replacedLeft}) - (${replacedRight})`));
  const simplify = (node: MathNode) => math.simplify(node);
  const subtractTerm = (node: MathNode, symbol: string, coefficient: MathNode) =>
    simplify(math.parse(`(${node.toString()}) - ((${coefficient.toString()}) * ${symbol})`));
  const coefficientOf = (node: MathNode, symbol: string) => simplify(math.derivative(node, symbol));
  const asConstant = (node: MathNode): number | null => {
    try {
      const evaluated = math.evaluate(node.toString(), scope);
      const numeric = typeof evaluated === 'number'
        ? evaluated
        : evaluated && typeof (evaluated as { valueOf?: () => unknown }).valueOf === 'function'
          ? (evaluated as { valueOf: () => unknown }).valueOf()
          : NaN;
      return typeof numeric === 'number' && Number.isFinite(numeric) ? numeric : null;
    } catch {
      return null;
    }
  };
  const displayDependent = restoreArabicVarName(dependent);
  const displayIndependent = restoreArabicVarName(independent);
  const steps: Step[] = [{
    index: 1,
    level: 'major',
    ruleId: 'ode-identify',
    descriptionEn: `Identify the differential equation for ${displayDependent} as a function of ${displayIndependent}.`,
    descriptionAr: `تحديد المعادلة التفاضلية للمتغير ${displayDependent} بدلالة ${displayIndependent}.`,
    beforeLatex: safeToTex(equation),
    afterLatex: safeToTex(equation),
  }];

  if (maxOrder === 1) {
    const derivativeCoefficient = coefficientOf(residual, 'D1');
    const derivativeScale = asConstant(derivativeCoefficient);
    if (derivativeScale === null || Math.abs(derivativeScale) < 1e-12) {
      throw new Error('The first derivative must have a non-zero constant coefficient.');
    }
    const remainder = subtractTerm(residual, 'D1', derivativeCoefficient);
    const derivativeRhs = simplify(math.parse(`-(${remainder.toString()}) / (${derivativeScale})`));
    const linearCoefficient = coefficientOf(derivativeRhs, dependent);
    const a = asConstant(linearCoefficient);
    if (a === null) {
      throw new Error('This first-order solver requires a constant coefficient for the dependent variable.');
    }
    const forcing = simplify(math.parse(`(${derivativeRhs.toString()}) - ((${linearCoefficient.toString()}) * ${dependent})`));
    const dependentDerivative = coefficientOf(forcing, dependent);
    if (asConstant(dependentDerivative) !== 0) {
      throw new Error('The equation is not linear in the dependent variable.');
    }

    let solution: string;
    let solutionLatex: string;
    if (Math.abs(a) < 1e-12) {
      const anti = symbolicIntegrate(forcing.toString(), independent, displayIndependent);
      if (!anti) {
        throw new Error('Could not integrate the forcing term symbolically. Try a polynomial or a constant forcing term.');
      }
      solution = anti.text.replace(/\s*\+\s*C\s*$/, '') + ' + C_1';
      solutionLatex = anti.latex.replace(/\s*\+\s*C\s*$/, '') + ' + C_1';
      steps.push({
        index: 2, level: 'major', ruleId: 'ode-separable-integral',
        descriptionEn: 'The coefficient of the dependent variable is zero, so integrate the right-hand side with respect to the independent variable.',
        descriptionAr: 'معامل المتغير التابع يساوي صفرًا؛ لذلك نكامل الطرف الأيمن بالنسبة إلى المتغير المستقل.',
        beforeLatex: `\\frac{d${displayDependent}}{d${displayIndependent}} = ${safeToTex(forcing.toString())}`,
        afterLatex: solutionLatex,
      });
    } else {
      const forcingConstant = asConstant(forcing);
      if (forcingConstant === null) {
        throw new Error('For non-zero linear coefficients, this version supports constant forcing terms only.');
      }
      const exponential = `C_1*e^(${a}*${displayIndependent})`;
      const particular = Math.abs(forcingConstant) < 1e-12 ? '' : ` - (${forcingConstant})/(${a})`;
      solution = `${exponential}${particular}`;
      solutionLatex = `C_1 e^{${a === 1 ? '' : `${a}`} ${displayIndependent}}${Math.abs(forcingConstant) < 1e-12 ? '' : ` - \\frac{${forcingConstant}}{${a}}`}`;
      steps.push({
        index: 2, level: 'major', ruleId: 'ode-linear-first-order',
        descriptionEn: 'Use the integrating-factor result for a first-order linear equation with constant coefficients.',
        descriptionAr: 'استخدام عامل التكامل لمعادلة خطية من الرتبة الأولى ذات معاملات ثابتة.',
        beforeLatex: `\\frac{d${displayDependent}}{d${displayIndependent}} = ${a}${displayDependent} + ${forcingConstant}`,
        afterLatex: `${displayDependent} = ${solutionLatex}`,
      });
    }
    const latex = `${displayDependent}(${displayIndependent}) = ${solutionLatex}`;
    return { text: `${dependent}(${independent}) = ${solution}`, latex, steps };
  }

  // Second-order homogeneous equation: a2*y'' + a1*y' + a0*y = 0.
  const c2Node = coefficientOf(residual, 'D2');
  const c2 = asConstant(c2Node);
  if (c2 === null || Math.abs(c2) < 1e-12) {
    throw new Error('The second derivative must have a non-zero constant coefficient.');
  }
  const withoutD2 = subtractTerm(residual, 'D2', c2Node);
  const c1Node = coefficientOf(withoutD2, 'D1');
  const c1 = asConstant(c1Node);
  if (c1 === null) throw new Error('The coefficient of the first derivative must be constant.');
  const withoutD1 = subtractTerm(withoutD2, 'D1', c1Node);
  const c0Node = coefficientOf(withoutD1, dependent);
  const c0 = asConstant(c0Node);
  if (c0 === null) throw new Error('The coefficient of the dependent variable must be constant.');
  const constantNode = subtractTerm(withoutD1, dependent, c0Node);
  const constant = asConstant(constantNode);
  if (constant === null || Math.abs(constant) > 1e-10) {
    throw new Error('Second-order support currently requires a homogeneous equation (right-hand side zero).');
  }
  const discriminant = c1 * c1 - 4 * c2 * c0;
  let solution: string;
  let solutionLatex: string;
  if (discriminant > 1e-10) {
    const root1 = (-c1 + Math.sqrt(discriminant)) / (2 * c2);
    const root2 = (-c1 - Math.sqrt(discriminant)) / (2 * c2);
    solution = `C_1*e^(${root1}*${independent}) + C_2*e^(${root2}*${independent})`;
    solutionLatex = `C_1 e^{${root1}${displayIndependent}} + C_2 e^{${root2}${displayIndependent}}`;
  } else if (Math.abs(discriminant) <= 1e-10) {
    const root = -c1 / (2 * c2);
    solution = `(C_1 + C_2*${independent})*e^(${root}*${independent})`;
    solutionLatex = `\\left(C_1+C_2${displayIndependent}\\right)e^{${root}${displayIndependent}}`;
  } else {
    const alpha = -c1 / (2 * c2);
    const beta = Math.sqrt(-discriminant) / (2 * Math.abs(c2));
    solution = `e^(${alpha}*${independent})*(C_1*cos(${beta}*${independent}) + C_2*sin(${beta}*${independent}))`;
    solutionLatex = `e^{${alpha}${displayIndependent}}\\left(C_1\\cos(${beta}${displayIndependent})+C_2\\sin(${beta}${displayIndependent})\\right)`;
  }
  steps.push({
    index: 2, level: 'major', ruleId: 'ode-characteristic-equation',
    descriptionEn: 'Form and solve the characteristic quadratic equation for the constant-coefficient homogeneous ODE.',
    descriptionAr: 'تكوين وحل المعادلة المميزة التربيعية للمعادلة التفاضلية المتجانسة ذات المعاملات الثابتة.',
    beforeLatex: `${c2}r^2 + ${c1}r + ${c0} = 0`,
    afterLatex: `${displayDependent}(${displayIndependent}) = ${solutionLatex}`,
  });
  return { text: `${dependent}(${independent}) = ${solution}`, latex: `${displayDependent}(${displayIndependent}) = ${solutionLatex}`, steps };
}

// Evaluate f(x) numerically with a given scope
function evalNumericAt(
  expr: string,
  variable: string,
  x: number,
  baseScope: Record<string, unknown>
): number | null {
  try {
    const localScope = { ...baseScope, [variable]: x };
    const result = math.evaluate(normalizeScriptExpression(expr), localScope);
    if (typeof result === 'number' && Number.isFinite(result)) return result;
    if (result && typeof (result as { valueOf?: () => unknown }).valueOf === 'function') {
      const v = (result as { valueOf: () => unknown }).valueOf();
      if (typeof v === 'number' && Number.isFinite(v)) return v;
    }
    return null;
  } catch {
    return null;
  }
}

// Detect polynomial variable inside an equation
function detectUnknownVar(lhs: string, rhs: string, scope: Record<string, unknown>): string {
  const candidates = new Set<string>();
  const allVars = new Set<string>();
  const skip = new Set([
    'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sec', 'csc', 'cot',
    'sinh', 'cosh', 'tanh', 'log', 'log10', 'log2', 'ln', 'exp', 'sqrt', 'abs',
    'pi', 'e', 'i', 'true', 'false', 'diff', 'integrate', 'solve', 'cbrt', 'nroot',
  ]);
  for (const side of [lhs, rhs]) {
    try {
      const node = math.parse(side);
      node.traverse((n: MathNode) => {
        if (n.type === 'SymbolNode') {
          const name = (n as math.SymbolNode).name;
          if (!skip.has(name)) {
            allVars.add(name);
            if (!(name in scope)) {
              candidates.add(name);
            }
          }
        }
      });
    } catch {
      // ignore
    }
  }
  const pool = candidates.size > 0 ? candidates : allVars;
  if (pool.has('x')) return 'x';
  if (pool.has('_ar_x')) return '_ar_x';
  return Array.from(pool)[0] ?? 'x';
}

// Solve linear / quadratic equation symbolically with step-by-step explanations
function solveEquation(
  equationText: string,
  baseScope: Record<string, unknown>,
  precision: number,
  numberFormat: NumberFormat
): {
  text: string;
  latex: string;
  steps: Step[];
  error?: string;
} {
  const parts = equationText.split('=');
  if (parts.length !== 2) {
    return { text: '', latex: '', steps: [], error: 'Equation must contain exactly one "="' };
  }
  const lhs = parts[0].trim();
  const rhs = parts[1].trim();
  if (!lhs || !rhs) {
    return { text: '', latex: '', steps: [], error: 'Equation sides cannot be empty' };
  }

  const varName = detectUnknownVar(lhs, rhs, baseScope);
  const displayVar = restoreArabicVarName(varName);
  const fExpr = `(${lhs}) - (${rhs})`;

  // Evaluate f(0), f(1), f(-1), f(2) to identify constant / linear / quadratic coefficients
  const hasComplexCoeff = /(?<![A-Za-z_])i(?![A-Za-z_])/.test(fExpr);
  if (hasComplexCoeff) {
    const complexSolved = solveHigherOrComplexEquation(math, lhs, rhs, varName, displayVar, baseScope, precision);
    if (complexSolved) {
      return { text: complexSolved.text, latex: complexSolved.latex, steps: complexSolved.steps };
    }
  }

  const y0 = evalNumericAt(fExpr, varName, 0, baseScope);
  const y1 = evalNumericAt(fExpr, varName, 1, baseScope);
  const ym1 = evalNumericAt(fExpr, varName, -1, baseScope);
  const y2 = evalNumericAt(fExpr, varName, 2, baseScope);

  if (y0 === null || y1 === null || ym1 === null || y2 === null) {
    const complexSolved = solveHigherOrComplexEquation(math, lhs, rhs, varName, displayVar, baseScope, precision);
    if (complexSolved) {
      return { text: complexSolved.text, latex: complexSolved.latex, steps: complexSolved.steps };
    }
    return { text: '', latex: '', steps: [], error: `Could not evaluate equation for ${displayVar}` };
  }

  const c = y0;
  const a = (y1 + ym1 - 2 * y0) / 2;
  const b = (y1 - ym1) / 2;
  const check2 = a * 4 + b * 2 + c;
  const isQuadraticOrLinear = Math.abs(check2 - y2) < 1e-6;

  if (!isQuadraticOrLinear) {
    const highSolved = solveHigherOrComplexEquation(math, lhs, rhs, varName, displayVar, baseScope, precision);
    if (highSolved) {
      return { text: highSolved.text, latex: highSolved.latex, steps: highSolved.steps };
    }
  }

  const steps: Step[] = [
    {
      index: 1,
      level: 'major',
      ruleId: 'rewrite-zero',
      descriptionEn: `Move all terms to the left-hand side so the equation equals zero.`,
      descriptionAr: `ننقل جميع الحدود إلى الطرف الأيسر لتصبح المعادلة مساوية للصفر.`,
      beforeLatex: `${safeToTex(lhs)} = ${safeToTex(rhs)}`,
      afterLatex: `${safeToTex(lhs)} - (${safeToTex(rhs)}) = 0`,
    },
  ];

  // Linear case: a ≈ 0
  if (isQuadraticOrLinear && Math.abs(a) < 1e-9) {
    if (Math.abs(b) < 1e-9) {
      const text = Math.abs(c) < 1e-9 ? 'All real numbers (identity)' : 'No solution';
      const latex = Math.abs(c) < 1e-9 ? `\\forall ${displayVar} \\in \\mathbb{R}` : '\\text{No solution}';
      return { text, latex, steps };
    }
    const root = -c / b;
    const rootStr = fmtNum(root, precision, numberFormat);
    const rootTex = numToLatex(root, precision, numberFormat);

    steps.push(
      {
        index: 2,
        level: 'major',
        ruleId: 'linear-standard',
        descriptionEn: `Simplify into linear form ${displayVar === 'x' ? 'bx + c = 0' : 'b·v + c = 0'}.`,
        descriptionAr: `نبسّط المعادلة إلى الصورة الخطية.`,
        beforeLatex: `${safeToTex(lhs)} - (${safeToTex(rhs)}) = 0`,
        afterLatex: `${fmtNum(b, precision, numberFormat)}${displayVar} ${c >= 0 ? '+' : '-'} ${fmtNum(Math.abs(c), precision, numberFormat)} = 0`,
      },
      {
        index: 3,
        level: 'minor',
        ruleId: 'isolate-var',
        descriptionEn: `Isolate ${displayVar} by subtracting ${fmtNum(c, precision, numberFormat)} and dividing by ${fmtNum(b, precision, numberFormat)}.`,
        descriptionAr: `نعزل المتغير ${displayVar} بطرح الحد الثابت ثم القسمة على المعامل ${fmtNum(b, precision, numberFormat)}.`,
        beforeLatex: `${fmtNum(b, precision, numberFormat)}${displayVar} = ${fmtNum(-c, precision, numberFormat)}`,
        afterLatex: `${displayVar} = \\frac{${fmtNum(-c, precision, numberFormat)}}{${fmtNum(b, precision, numberFormat)}} = ${rootTex}`,
      }
    );

    const checkVal = evalNumericAt(fExpr, varName, root, baseScope);
    if (checkVal !== null) {
      steps.push({
        index: 4,
        level: 'minor',
        ruleId: 'verify',
        descriptionEn: `Verify by substituting ${displayVar} = ${rootStr} back into the equation.`,
        descriptionAr: `نتحقق بالتعويض عن ${displayVar} = ${rootStr} في المعادلة الأصلية.`,
        beforeLatex: `f(${rootTex})`,
        afterLatex: `\\approx ${fmtNum(checkVal, 4, 'auto')} = 0 \\; \\checkmark`,
      });
    }

    return {
      text: `${displayVar} = ${rootStr}`,
      latex: `${displayVar} = ${rootTex}`,
      steps,
    };
  }

  // Quadratic case
  if (isQuadraticOrLinear) {
    const aStr = fmtNum(a, precision, numberFormat);
    const bStr = fmtNum(b, precision, numberFormat);
    const cStr = fmtNum(c, precision, numberFormat);
    const disc = b * b - 4 * a * c;
    const discStr = fmtNum(disc, precision, numberFormat);

    steps.push(
      {
        index: 2,
        level: 'major',
        ruleId: 'quadratic-standard',
        descriptionEn: `Identify quadratic coefficients a = ${aStr}, b = ${bStr}, c = ${cStr}.`,
        descriptionAr: `نحدد معاملات المعادلة التربيعية: a = ${aStr} ، b = ${bStr} ، c = ${cStr}.`,
        beforeLatex: `a${displayVar}^2 + b${displayVar} + c = 0`,
        afterLatex: `(${aStr})${displayVar}^2 + (${bStr})${displayVar} + (${cStr}) = 0`,
      },
      {
        index: 3,
        level: 'major',
        ruleId: 'discriminant',
        descriptionEn: `Compute the discriminant Δ = b² - 4ac.`,
        descriptionAr: `نحسب المميّز Δ = b² - 4ac.`,
        beforeLatex: `\\Delta = b^2 - 4ac = (${bStr})^2 - 4(${aStr})(${cStr})`,
        afterLatex: `\\Delta = ${discStr}`,
      }
    );

    if (disc > 1e-12) {
      const sqrtD = Math.sqrt(disc);
      const r1 = (-b + sqrtD) / (2 * a);
      const r2 = (-b - sqrtD) / (2 * a);
      const sorted = [r1, r2].sort((u, v) => u - v);
      const s1 = fmtNum(sorted[0], precision, numberFormat);
      const s2 = fmtNum(sorted[1], precision, numberFormat);
      const t1 = numToLatex(sorted[0], precision, numberFormat);
      const t2 = numToLatex(sorted[1], precision, numberFormat);

      steps.push({
        index: 4,
        level: 'major',
        ruleId: 'quadratic-formula',
        descriptionEn: `Apply the quadratic formula to find both real roots.`,
        descriptionAr: `نطبق القانون العام للمعادلة التربيعية لإيجاد الجذرين الحقيقيين.`,
        beforeLatex: `${displayVar} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a} = \\frac{${fmtNum(-b, precision, numberFormat)} \\pm \\sqrt{${discStr}}}{${fmtNum(2 * a, precision, numberFormat)}}`,
        afterLatex: `${displayVar}_1 = ${t1}, \\quad ${displayVar}_2 = ${t2}`,
      });

      return {
        text: `${displayVar} = ${s1}, ${s2}`,
        latex: `${displayVar}_1 = ${t1}, \\; ${displayVar}_2 = ${t2}`,
        steps,
      };
    }

    if (Math.abs(disc) <= 1e-12) {
      const r = -b / (2 * a);
      const rs = fmtNum(r, precision, numberFormat);
      const rt = numToLatex(r, precision, numberFormat);
      steps.push({
        index: 4,
        level: 'major',
        ruleId: 'double-root',
        descriptionEn: `Since Δ = 0, there is one repeated real root.`,
        descriptionAr: `بما أن المميّز Δ = 0، يوجد جذر حقيقي واحد مكرر.`,
        beforeLatex: `${displayVar} = \\frac{-b}{2a}`,
        afterLatex: `${displayVar} = ${rt}`,
      });
      return { text: `${displayVar} = ${rs}`, latex: `${displayVar} = ${rt}`, steps };
    }

    // Complex roots
    const real = -b / (2 * a);
    const imag = Math.sqrt(Math.abs(disc)) / Math.abs(2 * a);
    const realStr = fmtNum(real, precision, numberFormat);
    const imagStr = fmtNum(imag, precision, numberFormat);
    steps.push({
      index: 4,
      level: 'major',
      ruleId: 'complex-roots',
      descriptionEn: `Since Δ < 0, the equation has two complex conjugate roots.`,
      descriptionAr: `بما أن المميّز Δ < 0، توجد جذران مركبان مترافقان.`,
      beforeLatex: `${displayVar} = \\frac{${fmtNum(-b, precision, numberFormat)} \\pm i\\sqrt{${fmtNum(Math.abs(disc), precision, numberFormat)}}}{${fmtNum(2 * a, precision, numberFormat)}}`,
      afterLatex: `${displayVar} = ${realStr} \\pm ${imagStr}i`,
    });
    return {
      text: `${displayVar} = ${realStr} ± ${imagStr}i`,
      latex: `${displayVar} = ${realStr} \\pm ${imagStr}i`,
      steps,
    };
  }

  // Fallback: numerical root scan using bisection across [-100, 100]
  const roots: number[] = [];
  const step = 0.25;
  let prevX = -50;
  let prevY = evalNumericAt(fExpr, varName, prevX, baseScope);
  for (let x = prevX + step; x <= 50; x += step) {
    const y = evalNumericAt(fExpr, varName, x, baseScope);
    if (prevY !== null && y !== null) {
      if (Math.abs(y) < 1e-10) {
        roots.push(x);
      } else if (prevY * y < 0) {
        let lo = prevX;
        let hi = x;
        let fLo = prevY;
        for (let iter = 0; iter < 40; iter++) {
          const mid = (lo + hi) / 2;
          const fMid = evalNumericAt(fExpr, varName, mid, baseScope);
          if (fMid === null) break;
          if (Math.abs(fMid) < 1e-12) {
            lo = hi = mid;
            break;
          }
          if (fLo * fMid < 0) hi = mid;
          else {
            lo = mid;
            fLo = fMid;
          }
        }
        const root = (lo + hi) / 2;
        if (!roots.some((r) => Math.abs(r - root) < 1e-3)) roots.push(root);
      }
    }
    prevX = x;
    prevY = y;
  }

  if (roots.length === 0) {
    return { text: 'No real roots found in [-50, 50]', latex: '\\text{No real roots found}', steps };
  }

  const rootText = roots.slice(0, 6).map((r) => fmtNum(r, precision, numberFormat)).join(', ');
  const rootLatex = roots.slice(0, 6).map((r) => numToLatex(r, precision, numberFormat)).join(',\\; ');

  steps.push({
    index: 2,
    level: 'major',
    ruleId: 'numeric-bisection',
    descriptionEn: `Used numerical sign-change search and bisection refinement on [-50, 50].`,
    descriptionAr: `تم استخدام البحث العددي وتنقية التنصيف لإيجاد الجذور في الفترة [-50, 50].`,
    beforeLatex: `f(${displayVar}) = 0`,
    afterLatex: `${displayVar} \\approx ${rootLatex}`,
  });

  return {
    text: `${displayVar} ≈ ${rootText}`,
    latex: `${displayVar} \\approx ${rootLatex}`,
    steps,
  };
}

/** Normalize coefficient juxtaposition without splitting multi-letter identifiers.
 * `3 z + 5 CB` becomes `3*z + 5*CB`; `CB` remains one identifier, not C*B.
 * Recognized physical units such as `5 m` remain unit expressions.
 */
const unitIdentifierCache = new Map<string, boolean>();
function isKnownUnitIdentifier(name: string): boolean {
  const cached = unitIdentifierCache.get(name);
  if (cached !== undefined) return cached;
  // All-uppercase multi-letter names such as CB are treated as identifiers,
  // not guessed to be compound unit spellings. Standard symbols like m, kg,
  // Hz, Pa and N are still recognized through MathJS.
  if (/^[A-Z]{2,}$/.test(name)) {
    unitIdentifierCache.set(name, false);
    return false;
  }
  let known = false;
  try {
    math.unit(1, name);
    known = true;
  } catch {
    known = false;
  }
  unitIdentifierCache.set(name, known);
  return known;
}

function normalizeImplicitCoefficientMultiplication(expression: string): string {
  const literals: string[] = [];
  const protectedExpression = expression.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (literal) => {
    const token = `MATHLITERAL${literals.length}TOKEN`;
    literals.push(literal);
    return token;
  });
  // Preserve scientific notation as a numeric token before handling ordinary
  // coefficient juxtaposition (e.g. 1e5x -> 1e5*x).
  const scientificNormalized = protectedExpression.replace(
    /(?<![A-Za-z0-9_.])(\d+(?:\.\d+)?[eE][+-]?\d+)([A-Za-z_][A-Za-z0-9_]*)/g,
    '$1*$2',
  );
  let normalized = scientificNormalized.replace(
    /(?<![A-Za-z0-9_.])(\d+(?:\.\d+)?)(\s*)([A-Za-z_][A-Za-z0-9_]*)/g,
    (whole, number: string, spacing: string, identifier: string, offset: number, source: string) => {
      // Preserve scientific notation such as 3e-8 and 2E+4.
      const tail = source.slice(offset + whole.length);
      if (/^e[+-]?\d+$/i.test(identifier) || (/^e$/i.test(identifier) && /^[+-]\d/.test(tail))) return whole;
      // Keep recognized unit syntax (5 m, 12 kg), but do not mistake an
      // arbitrary multi-letter variable such as CB for a unit.
      // `g` is the gravity shorthand, but next to other mass units (5 kg + 300 g)
      // the student means grams.
      if (identifier === 'g' && /\d\s*(?:kg|mg|lb|oz|ton)\b/.test(protectedExpression)) return `${number} gram`;
      if (isKnownUnitIdentifier(identifier)) return whole;
      return `${number}*${identifier}`;
    },
  );
  literals.forEach((literal, index) => {
    normalized = normalized.replace(`MATHLITERAL${index}TOKEN`, literal);
  });
  return normalized;
}

const EQUATION_RESERVED_IDENTIFIERS = new Set([
  'true', 'false', 'pi', 'e', 'i', 'Infinity', 'NaN', 'deg', 'rad', 'grad',
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh',
  'sec', 'csc', 'cot', 'sqrt', 'cbrt', 'nroot', 'root', 'ln', 'log',
  'log10', 'log2', 'exp', 'abs', 'min', 'max', 'mean', 'median', 'std',
  'floor', 'ceil', 'round', 'mod', 'gcd', 'lcm', 'pow', 'factorial',
]);

/** Extract free identifiers conservatively. Identifiers are atomic tokens:
 * CB stays CB, while 5 CB is explicitly normalized as 5*CB.
 */
function collectFreeEquationIdentifiers(
  expressions: string[],
  scope: Record<string, unknown>,
): string[] {
  const free = new Set<string>();
  const mathApi = math as unknown as Record<string, unknown>;
  for (const expression of expressions) {
    const withoutStrings = expression.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ')
      .replace(/\b\d+(?:\.\d+)?[eE][+-]?\d+\b/g, ' ');
    const tokens = withoutStrings.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    for (const name of tokens) {
      if (EQUATION_RESERVED_IDENTIFIERS.has(name)) continue;
      if (Object.prototype.hasOwnProperty.call(scope, name)) continue;
      if (Object.prototype.hasOwnProperty.call(mathApi, name)) continue;
      // Do not report known unit names as undefined symbols.
      if (isKnownUnitIdentifier(name)) continue;
      free.add(name);
    }
  }
  return Array.from(free).sort((a, b) => a.localeCompare(b));
}

/** Collect unbound variables in a normal expression. Names used as function
 * callees (foo in foo(x)) are not treated as variable values. */
function collectFreeExpressionIdentifiers(
  expressions: string[],
  scope: Record<string, unknown>,
): string[] {
  const calledNames = new Set<string>();
  for (const expression of expressions) {
    const withoutStrings = expression.replace(/\"(?:\\.|[^\"\\])*\"|'(?:\\.|[^'\\])*'/g, ' ');
    for (const match of withoutStrings.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)) {
      calledNames.add(match[1]);
    }
  }
  return collectFreeEquationIdentifiers(expressions, scope).filter((name) => !calledNames.has(name));
}

function simplifySymbolicExpression(expression: string, scope: Record<string, unknown>): { text: string; latex: string } {
  try {
    // Substitute already-defined worksheet variables while preserving free symbols.
    const simplified = math.simplify(expression, math.simplify.rules, scope);
    const text = simplified.toString();
    let latex = text;
    try { latex = safeToTex(text); } catch { latex = safeToTex(expression); }
    return { text, latex };
  } catch {
    return { text: expression, latex: safeToTex(expression) };
  }
}

function evaluateEquationRelation(
  lhs: string,
  rhs: string,
  scope: Record<string, unknown>,
  precision: number,
  numberFormat: NumberFormat,
): {
  status: 'ok' | 'unresolved' | 'error';
  text: string;
  latex: string;
  warning?: string;
  error?: string;
  unresolvedVars?: string[];
  steps?: Step[];
} {
  const freeSymbols = collectFreeEquationIdentifiers([lhs, rhs], scope);
  const inputLatex = `${safeToTex(lhs)} = ${safeToTex(rhs)}`;

  // No free identifiers: evaluate the relation itself. Never treat the RHS as
  // the result of an equation.
  if (freeSymbols.length === 0) {
    try {
      const truth = math.evaluate(`(${lhs}) == (${rhs})`, scope);
      const isTrue = Boolean(truth);
      const text = isTrue ? 'True' : 'False';
      const latex = isTrue ? '\\text{True}' : '\\text{False}';
      return {
        status: 'ok', text, latex,
        steps: [{
          index: 1, level: 'major', ruleId: 'equation-check',
          descriptionEn: 'Both sides are defined, so the equation is checked for equivalence.',
          descriptionAr: 'الطرفان معرفان، لذلك نتحقق من تكافؤ طرفي المعادلة.',
          beforeLatex: inputLatex, afterLatex: latex,
        }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not compare the equation sides.';
      return { status: 'error', text: '', latex: '', error: message };
    }
  }

  // One free symbol can be solved with the current polynomial solver.
  if (freeSymbols.length === 1) {
    const solved = solveEquation(`${lhs} = ${rhs}`, scope, precision, numberFormat);
    if (!solved.error) {
      return { status: 'ok', text: solved.text, latex: solved.latex, steps: solved.steps };
    }
  }

  // Multiple free variables do not define a unique numeric result. Preserve
  // the symbolic residual and make the unresolved state explicit.
  const residualExpression = `(${lhs}) - (${rhs})`;
  let residualText = residualExpression;
  let residualLatex = `${safeToTex(residualExpression)} = 0`;
  try {
    const simplified = math.simplify(residualExpression, math.simplify.rules, scope);
    residualText = simplified.toString();
    residualLatex = `${safeToTex(residualText)} = 0`;
  } catch {
    // A syntactically valid but unsupported expression still appears as a
    // symbolic residual; it is never replaced by its right-hand literal.
  }
  const warning = freeSymbols.length > 1
    ? `Equation is unresolved: free variables ${freeSymbols.join(', ')}. No numeric result was produced.`
    : `Equation could not be solved symbolically for ${freeSymbols[0]}. No numeric result was produced.`;
  return {
    status: 'unresolved',
    text: `${residualText} = 0`,
    latex: residualLatex,
    warning,
    unresolvedVars: freeSymbols,
    steps: [{
      index: 1, level: 'major', ruleId: 'equation-residual',
      descriptionEn: warning,
      descriptionAr: `المعادلة غير محسومة لوجود متغيرات حرة: ${freeSymbols.join('، ')}. لم يتم إنشاء نتيجة عددية.`,
      beforeLatex: inputLatex,
      afterLatex: residualLatex,
    }],
  };
}

function isAssignmentLeftHandSide(lhs: string): boolean {
  const value = lhs.trim();
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(value)
    || /^[A-Za-z_][A-Za-z0-9_]*\s*\([A-Za-z0-9_,\s]*\)$/.test(value)
    || /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*|\[\s*['"][^'"]+['"]\s*\])$/.test(value)
    || /^[A-Za-z_][A-Za-z0-9_]*(?:\s*\[[^\]]+\])+$/ .test(value)
    || Boolean(parseSubscriptedName(value) && !RESERVED_SUBSCRIPT_SYMBOLS.has(value));
}

// Numerical Simpson's rule integration
function integrateNumeric(
  expr: string,
  variable: string,
  a: number,
  b: number,
  scope: Record<string, unknown>
): number | null {
  const n = 200; // even
  const h = (b - a) / n;
  const f = (x: number) => evalNumericAt(expr, variable, x, scope);
  const fa = f(a);
  const fb = f(b);
  if (fa === null || fb === null) return null;
  let sum = fa + fb;
  for (let i = 1; i < n; i++) {
    const val = f(a + i * h);
    if (val === null) return null;
    sum += val * (i % 2 === 0 ? 2 : 4);
  }
  return (h / 3) * sum;
}

/** Format balanced chemical reaction equations into textbook KaTeX with drill-down atom/species steps */
function formatChemistryEquation(line: string): {
  inputLatex: string;
  latex: string;
  text: string;
  steps: Step[];
} | null {
  const arrowMatch = line.match(/^(.+?)\s*(<=>|⇌|->|→)\s*(.+)$/);
  if (!arrowMatch) return null;
  const [, leftRaw, arrowRaw, rightRaw] = arrowMatch;
  // Require at least one uppercase element letter on each side so we don't catch random syntax
  if (!/[A-Z]/.test(leftRaw) || !/[A-Z]/.test(rightRaw)) return null;

  const isEq = arrowRaw === '<=>' || arrowRaw === '⇌';
  const arrowTex = isEq ? '\\rightleftharpoons' : '\\rightarrow';

  const formatSpecies = (sp: string): string => {
    const trimmed = sp.trim();
    // Convert leading coeff + element subscripts (e.g. 2H2O -> 2\mathrm{H_{2}O})
    const m = trimmed.match(/^(\d*)(.+)$/);
    const coeff = m?.[1] ?? '';
    const formula = (m?.[2] ?? trimmed)
      .replace(/([A-Za-z\)])(\d+)/g, '$1_{$2}')
      .replace(/\^([+\-]\d*|\d*[+\-])/g, '^{$1}');
    return `${coeff}\\mathrm{${formula}}`;
  };

  const reactants = leftRaw.split('+').map((s) => s.trim()).filter(Boolean);
  const products = rightRaw.split('+').map((s) => s.trim()).filter(Boolean);
  const lhsTex = reactants.map(formatSpecies).join(' + ');
  const rhsTex = products.map(formatSpecies).join(' + ');
  const fullTex = `${lhsTex} ${arrowTex} ${rhsTex}`;

  const steps: Step[] = [
    {
      index: 1,
      level: 'major',
      ruleId: 'chem-identify',
      descriptionEn: isEq
        ? `Reversible chemical equilibrium with ${reactants.length} reactant(s) and ${products.length} product(s).`
        : `Irreversible chemical reaction with ${reactants.length} reactant(s) forming ${products.length} product(s).`,
      descriptionAr: isEq
        ? `تفاعل كيميائي عكسي (اتزان) يحتوي على ${reactants.length} مواد متفاعلة و ${products.length} نواتج.`
        : `تفاعل كيميائي يحتوي على ${reactants.length} مواد متفاعلة تُنتج ${products.length} نواتج.`,
      beforeLatex: fullTex,
      afterLatex: fullTex,
      subSteps: [
        {
          titleEn: 'Reactants (Left-hand side)',
          titleAr: 'المواد المتفاعلة (الطرف الأيسر)',
          latex: lhsTex,
        },
        {
          titleEn: 'Products (Right-hand side)',
          titleAr: 'المواد الناتجة (الطرف الأيمن)',
          latex: rhsTex,
        },
        {
          titleEn: 'Arrow meaning',
          titleAr: 'دلالة السهم',
          detailEn: isEq ? '⇌ indicates forward and reverse reactions occur at equal rates at equilibrium.' : '→ indicates reactants convert into products.',
          detailAr: isEq ? '⇌ يدل على تفاعل انعكاسي في حالة اتزان.' : '→ يدل على تحول المتفاعلات إلى نواتج.',
        },
      ],
    },
  ];

  return {
    inputLatex: fullTex,
    latex: fullTex,
    text: `${leftRaw.trim()} ${isEq ? '⇌' : '→'} ${rightRaw.trim()}`,
    steps,
  };
}

/** Generate step-by-step derivation with expandable drill-down sub-steps for standard math expressions */
/**
 * Convert a worksheet scope value into safe, human-readable substitution text.
 * Imported JavaScript namespaces are null-prototype Proxy objects on purpose:
 * they expose only validated exports and do not inherit Object.prototype.
 * Calling String(value) on such a namespace attempts to read its missing
 * `toString` method and throws. Keep object formatting non-coercive here.
 */
export function formatStepScopeValue(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value);
  if (typeof value === 'function') return '[Function]';
  if (Array.isArray(value)) return `[${value.map((item) => formatStepScopeValue(item)).join(', ')}]`;
  if (typeof value === 'object') {
    // Avoid implicit string coercion for arbitrary objects and Proxies. Only
    // inspect known Math Studio data types inside guarded property accesses.
    try {
      const candidate = value as { isUnit?: boolean; isMatrix?: boolean; isComplex?: boolean };
      if (candidate.isUnit) return math.format(value as math.Unit, { precision: 6 });
      if (candidate.isMatrix) return '[Matrix]';
      if (candidate.isComplex) return math.format(value as math.Complex, { precision: 6 });
    } catch {
      return '[Object]';
    }
    return '[Object]';
  }
  try { return String(value); } catch { return '[Value]'; }
}

function buildGenericSteps(
  exprLine: string,
  inputLatex: string,
  resultText: string,
  resultLatex: string,
  scope: Record<string, unknown>
): Step[] {
  const trimmed = exprLine.trim();
  const subSteps: {
    titleEn: string;
    titleAr: string;
    detailEn?: string;
    detailAr?: string;
    latex?: string;
  }[] = [];

  // Identify substituted variables from scope
  const usedVars = new Set<string>();
  const skip = new Set([
    'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sec', 'csc', 'cot', 'sqrt', 'cbrt',
    'nroot', 'root', 'ln', 'log', 'log10', 'log2', 'exp', 'abs', 'mod', 'gcd', 'lcm',
    'mean', 'median', 'std', 'det', 'inv', 'transpose', 'dot', 'cross', 'factorial',
    'nCr', 'nPr', 'pi', 'e', 'i', 'to', 'in', 'isPrime',
  ]);
  const tokens = trimmed.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  for (const tok of tokens) {
    if (!skip.has(tok) && tok in scope && typeof scope[tok] !== 'function') {
      usedVars.add(tok);
    }
  }
  if (usedVars.size > 0) {
    const subs = Array.from(usedVars).slice(0, 6).map((v) => {
      const val = scope[v];
      let valStr = formatStepScopeValue(val);
      if (typeof val === 'number' && Number.isFinite(val)) {
        valStr = Number(val.toFixed(6)).toString();
      }
      return `${restoreArabicVarName(v)} = ${valStr}`;
    });
    subSteps.push({
      titleEn: 'Substitute known variable values',
      titleAr: 'التعويض بقيم المتغيرات المعروفة',
      detailEn: subs.join(', '),
      detailAr: subs.join(' ، '),
    });
  }

  // Rule explanation based on operator/function pattern
  if (/\blog10\s*\(/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Common Logarithm (Base 10)',
      titleAr: 'القاعدة الأساسية: اللوغاريتم العشري (أساس 10)',
      latex: '\\log_{10}(x) = y \\iff 10^{y} = x',
    });
  } else if (/\blog2\s*\(/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Binary Logarithm (Base 2)',
      titleAr: 'القاعدة الأساسية: اللوغاريتم الثنائي (أساس 2)',
      latex: '\\log_{2}(x) = y \\iff 2^{y} = x',
    });
  } else if (/\bln\s*\(/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Natural Logarithm (Base e)',
      titleAr: 'القاعدة الأساسية: اللوغاريتم الطبيعي (أساس e)',
      latex: '\\ln(x) = y \\iff e^{y} = x',
    });
  } else if (/\blog\s*\([^,]+,/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Change of Base Formula',
      titleAr: 'القاعدة الأساسية: صيغة تغيير الأساس',
      latex: '\\log_{b}(x) = \\frac{\\ln(x)}{\\ln(b)}',
    });
  } else if (/\bsqrt\s*\(/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Square Root',
      titleAr: 'القاعدة الأساسية: الجذر التربيعي',
      latex: '\\sqrt{x} = y \\iff y^{2} = x \\;(y \\ge 0)',
    });
  } else if (/\bnroot\s*\(/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Nth Root',
      titleAr: 'القاعدة الأساسية: الجذر النوني',
      latex: '\\sqrt[n]{x} = x^{1/n}',
    });
  } else if (/\bcbrt\s*\(/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Cube Root',
      titleAr: 'القاعدة الأساسية: الجذر التكعيبي',
      latex: '\\sqrt[3]{x} = y \\iff y^{3} = x',
    });
  } else if (/\^/.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Exponentiation',
      titleAr: 'القاعدة الأساسية: الأسس والقوى',
      detailEn: 'Multiply the base by itself according to the exponent.',
      detailAr: 'ضرب الأساس في نفسه بعدد مرات الأس.',
      latex: 'a^{n} = \\underbrace{a \\cdot a \\cdots a}_{n\\text{ times}}',
    });
  } else if (/\s+to\s+/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Dimensional Unit Conversion',
      titleAr: 'القاعدة الأساسية: تحويل الوحدات الفيزيائية',
      detailEn: 'Multiply by the exact SI conversion factor preserving physical dimension.',
      detailAr: 'الضرب في معامل التحويل القياسي مع الحفاظ على البعد الفيزيائي.',
    });
  } else if (/\//.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Division as Fraction',
      titleAr: 'القاعدة الأساسية: القسمة (بسط على مقام)',
      latex: '\\frac{a}{b} = a \\div b',
    });
  } else if (/\b(sin|cos|tan)\s*\(/i.test(trimmed)) {
    subSteps.push({
      titleEn: 'Core rule: Trigonometric Function',
      titleAr: 'القاعدة الأساسية: الدوال المثلثية',
      detailEn: 'Evaluated using the active angle mode (DEG / RAD / GRAD) shown in the Status Bar.',
      detailAr: 'تم الحساب وفق وضع الزاوية النشط (DEG / RAD / GRAD) في الشريط السفلي.',
    });
  } else {
    subSteps.push({
      titleEn: 'Order of Operations (PEMDAS)',
      titleAr: 'أولوية العمليات الحسابية',
      detailEn: 'Evaluate parentheses, then exponents, then multiplication/division, then addition/subtraction.',
      detailAr: 'الأقواس أولًا، ثم الأسس، ثم الضرب والقسمة، ثم الجمع والطرح.',
    });
  }

  return [
    {
      index: 1,
      level: 'major',
      ruleId: 'eval-setup',
      descriptionEn: 'Parse the expression and apply mathematical rules / known variables.',
      descriptionAr: 'نحلّل التعبير ونطبّق القواعد الرياضية وقيم المتغيرات المعروفة.',
      beforeLatex: inputLatex,
      afterLatex: inputLatex,
      subSteps,
    },
    {
      index: 2,
      level: 'major',
      ruleId: 'eval-final',
      descriptionEn: `Simplify and compute the final value: ${resultText}.`,
      descriptionAr: `نبسّط ونحسب النتيجة النهائية: ${resultText}.`,
      beforeLatex: inputLatex,
      afterLatex: resultLatex,
    },
  ];
}

/**
 * Step explanations are supplementary UI metadata, never part of worksheet
 * execution. If an unusual user value/Proxy cannot be described, omit the
 * explanation rather than turning a successfully computed expression into an
 * evaluation error.
 */
function buildGenericStepsSafely(
  exprLine: string,
  inputLatex: string,
  resultText: string,
  resultLatex: string,
  scope: Record<string, unknown>,
): Step[] {
  try {
    return buildGenericSteps(exprLine, inputLatex, resultText, resultLatex, scope);
  } catch {
    return [];
  }
}

function extractNumericArray(value: unknown): number[] | undefined {
  if (Array.isArray(value) && value.length >= 2 && value.length <= 24 && value.every((v) => typeof v === 'number' && Number.isFinite(v))) {
    return value as number[];
  }
  if (value && typeof value === 'object' && (value as { isMatrix?: boolean; toArray?: () => unknown[] }).isMatrix) {
    try {
      const arr = (value as { toArray: () => unknown[] }).toArray();
      if (arr.length >= 2 && arr.length <= 24 && arr.every((v) => typeof v === 'number' && Number.isFinite(v))) {
        return arr as number[];
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

interface PreparedMathLine {
  /** Executable source (may be materialized per loop iteration). */
  rawLine: string;
  /** Original editor source, retained for Word View and inline diagnostics. */
  displayLine?: string;
  lineNum: number;
  special?: { type: 'function' | 'import' | 'jsImport'; name?: string; params?: string[]; path?: string; alias?: string };
}

function normalizeScriptExpression(expression: string, condition = false, scope?: Record<string, unknown>): string {
  const normalized = normalizeImplicitCoefficientMultiplication(normalizeArabicMath(expression.trim()).normalized)
    // Compound assignment: `x += 5` -> `x = x + (5)` (also -=, *=, /=, ^=)
    .replace(/^(\s*[A-Za-z_][A-Za-z0-9_]*(?:\s*\[[^\]]+\])*)\s*([+\-*/^])=(?!=)\s*([\s\S]+)$/, '$1 = $1 $2 ($3)')
    .replace(/([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*)_\{([A-Za-z0-9\u0600-\u06FF]+)\}/g, '$1_$2');
  // Preserve an indexed or property assignment target before rewriting array
  // reads. Otherwise `x[i] = 7` would become `tensorGet(x, [i]) = 7`.
  const targetAssignment = !condition
    ? normalized.match(/^(\s*[A-Za-z_][A-Za-z0-9_]*(?:_[A-Za-z0-9]+|(?:(?:\s*\[[^\]]+\])+|\.[A-Za-z_][A-Za-z0-9_]*))?\s*=(?!=)\s*)([\s\S]+)$/)
    : null;
  const normalizeBody = (body: string) => rewriteChainedTensorIndexing(convertParenthesizedLists(body))
    .replace(/^\s*(?:let|var|const)\s+/, '')
    .replace(/\+\+\s*([A-Za-z_][A-Za-z0-9_]*)/g, '$1 = $1 + 1')
    .replace(/--\s*([A-Za-z_][A-Za-z0-9_]*)/g, '$1 = $1 - 1')
    .replace(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\+\+/g, '$1 = $1 + 1')
    .replace(/\b([A-Za-z_][A-Za-z0-9_]*)\s*--/g, '$1 = $1 - 1');
  let value = targetAssignment
    ? `${targetAssignment[1]}${normalizeBody(targetAssignment[2])}`
    : normalizeBody(normalized);
  if (scope) value = condition
    ? rewriteSequenceSubscriptReads(value)
    : rewriteSequenceReadsOutsideAssignment(value);
  if (scope) {
    const assignmentParts = value.match(/^(\s*[A-Za-z_][A-Za-z0-9_]*(?:_[A-Za-z0-9]+|(?:(?:\s*\[[^\]]+\])+|\.[A-Za-z_][A-Za-z0-9_]*))?\s*=(?!=)\s*)([\s\S]+)$/);
    if (assignmentParts) value = `${assignmentParts[1]}${rewriteDictionaryMemberAccess(assignmentParts[2], scope)}`;
    else value = rewriteDictionaryMemberAccess(value, scope);
  }
  if (condition) {
    // In control headers Math language permits the familiar `if (x = 6)` spelling
    // as an equality test; assignments remain available in block statements.
    value = value.replace(/(?<![<>=!])=(?!=)/g, '==');
    value = value.replace(/&&/g, ' and ').replace(/\|\|/g, ' or ');
  }
  return value;
}

function getSizedArrayDeclaration(expression: string, scope: Record<string, unknown>): { name: string; size: number } | null {
  const match = expression.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)\s*\(\s*(\d+)\s*\)$/);
  if (!match) return null;
  const [, name, rawSize] = match;
  // Keep ordinary function calls intact. x(20) is a declaration only when x
  // is not already a user or math-library function.
  if (typeof scope[name] === 'function' || typeof (math as unknown as Record<string, unknown>)[name] === 'function') return null;
  const size = Number(rawSize);
  if (!Number.isSafeInteger(size) || size < 0 || size > 1_000_000) {
    throw new Error('Array size must be an integer between 0 and 1,000,000.');
  }
  return { name, size };
}

function splitDictionaryEntries(source: string): string[] {
  const entries: string[] = [];
  let start = 0, round = 0, square = 0, curly = 0;
  let quote = '', escaped = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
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
    else if ((ch === ',' || ch === ';' || ch === '\n') && round === 0 && square === 0 && curly === 0) {
      const part = source.slice(start, i).trim();
      if (part) entries.push(part);
      start = i + 1;
    }
  }
  const last = source.slice(start).trim();
  if (last) entries.push(last);
  return entries;
}

function findDictionaryColon(entry: string): number {
  let round = 0, square = 0, curly = 0, quote = '', escaped = false;
  for (let i = 0; i < entry.length; i++) {
    const ch = entry[i];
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
    else if (ch === ':' && round === 0 && square === 0 && curly === 0) return i;
  }
  return -1;
}

function isPlainDictionary(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as { isMatrix?: boolean; isUnit?: boolean; isComplex?: boolean };
  return !candidate.isMatrix && !candidate.isUnit && !candidate.isComplex;
}

// JavaScript bridge namespaces are deliberately null-prototype Proxies. Keep
// track of them so their exported functions can be bound to hidden worksheet
// identifiers before MathJS parses the expression. MathJS' property-accessor
// execution is not a safe/correct call boundary for these namespace objects.
const JAVASCRIPT_BRIDGE_NAMESPACES = new WeakSet<object>();

function bindBridgeFunctionForMathJs(
  scope: Record<string, unknown>,
  rootName: string,
  exportPath: string[],
  fn: (...args: unknown[]) => unknown,
): string {
  const safeRoot = rootName.replace(/[^A-Za-z0-9_]/g, '_');
  const safePath = exportPath.join('_').replace(/[^A-Za-z0-9_]/g, '_');
  const baseName = `__ms_internal_js_bridge_${safeRoot}_${safePath}`;
  let bindingName = baseName;
  let suffix = 1;
  while (Object.prototype.hasOwnProperty.call(scope, bindingName) && scope[bindingName] !== fn) {
    bindingName = `${baseName}_${suffix++}`;
  }
  if (!Object.prototype.hasOwnProperty.call(scope, bindingName)) {
    Object.defineProperty(scope, bindingName, {
      value: fn,
      enumerable: false,
      configurable: true,
      writable: true,
    });
  }
  return bindingName;
}

function evaluateDictionaryLiteral(source: string, scope: Record<string, unknown>): Record<string, unknown> {
  const trimmed = source.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) throw new Error('Invalid dictionary literal.');
  const body = trimmed.slice(1, -1);
  const result: Record<string, unknown> = {};
  for (const entry of splitDictionaryEntries(body)) {
    const colon = findDictionaryColon(entry);
    if (colon < 0) throw new Error(`Dictionary entry '${entry}' must use key: value syntax.`);
    const rawKey = entry.slice(0, colon).trim();
    const key = rawKey.replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/, (_all, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted ?? rawKey);
    if (!key) throw new Error('Dictionary keys cannot be empty.');
    const valueExpression = entry.slice(colon + 1).trim();
    if (!valueExpression) throw new Error(`Dictionary key '${key}' is missing a value.`);
    result[key] = evaluateScriptExpression(valueExpression, scope);
  }
  return result;
}

function rewriteDictionaryMemberAccess(expression: string, scope: Record<string, unknown>): string {
  // Protect quoted strings so text like "app.add(2, 40)" is never rewritten.
  const stringLiterals: string[] = [];
  const protectedExpression = expression.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (literal) => {
    const token = `MATHBRIDGE_STRING_${stringLiterals.length}_TOKEN`;
    stringLiterals.push(literal);
    return token;
  });

  let rewritten = protectedExpression.replace(
    /\b([A-Za-z_][A-Za-z0-9_]*)(?:\s*\.\s*[A-Za-z_][A-Za-z0-9_]*)+/g,
    (whole, root: string, offset: number, source: string) => {
      if (root === 'math' || !isPlainDictionary(scope[root])) return whole;
      const keys = Array.from(whole.matchAll(/\.\s*([A-Za-z_][A-Za-z0-9_]*)/g), (match) => match[1]);
      let member: unknown = scope[root];
      for (const key of keys) {
        if (!member || (typeof member !== 'object' && typeof member !== 'function')) {
          member = undefined;
          break;
        }
        try { member = (member as Record<string, unknown>)[key]; }
        catch { member = undefined; break; }
      }

      const isCall = /^\s*\(/.test(source.slice(offset + whole.length));
      const namespace = scope[root];
      if (isCall && keys.length > 0 && typeof member === 'function'
        && namespace !== null && typeof namespace === 'object'
        && JAVASCRIPT_BRIDGE_NAMESPACES.has(namespace)) {
        // Bind bridge exports as ordinary named functions in MathJS scope.
        // This avoids MathJS AccessorNode/property-call handling on the
        // null-prototype namespace Proxy (the source of the `.toString` crash).
        return bindBridgeFunctionForMathJs(scope, root, keys, member as (...args: unknown[]) => unknown);
      }

      // Other function-valued dictionary members retain their established
      // call behavior. Non-function dictionary/tensor access uses tensorGet.
      if (typeof member === 'function') return whole;
      return `tensorGet(${root}, [${keys.map((key) => JSON.stringify(key)).join(', ')}])`;
    },
  );

  stringLiterals.forEach((literal, index) => {
    rewritten = rewritten.replace(`MATHBRIDGE_STRING_${index}_TOKEN`, literal);
  });
  return rewritten;
}

function materializeSequenceSubscripts(expression: string, scope: Record<string, unknown>): { text: string; skip: boolean } {
  const pattern = /(?<![A-Za-z0-9_$.])([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*)_(?:\{([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*|\d+)\}|([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*|\d+))(?=$|[^A-Za-z0-9\u0600-\u06FF])(?!\s*\()/g;
  let skip = false;
  const text = expression.replace(pattern, (whole, base: string, bracedIndex: string | undefined, plainIndex: string | undefined) => {
    const indexExpression = bracedIndex ?? plainIndex ?? '';
    if (RESERVED_SUBSCRIPT_SYMBOLS.has(whole) || RESERVED_SUBSCRIPT_SYMBOLS.has(`${base}_${indexExpression}`) || base.endsWith('_')) return whole;
    let indexValue: unknown;
    try {
      indexValue = /^\d+$/.test(indexExpression)
        ? Number(indexExpression)
        : Object.prototype.hasOwnProperty.call(scope, indexExpression)
          ? scope[indexExpression]
          : math.evaluate(indexExpression, scope);
    } catch { return whole; }
    const value = Number(indexValue && typeof indexValue === 'object' && typeof (indexValue as { valueOf?: () => unknown }).valueOf === 'function'
      ? (indexValue as { valueOf: () => unknown }).valueOf() : indexValue);
    if (Number.isInteger(value) && value === 0 && !/^\d+$/.test(indexExpression)) {
      // Mathematical sequence subscripts are one-based. When a loop counter
      // starts at zero, skip that iteration for both reads and writes rather
      // than inventing a y_0 term. An explicit literal y_0 is left intact so
      // the evaluator can report the invalid subscript clearly.
      skip = true;
      return whole;
    }
    if (!Number.isInteger(value) || value < 1) return whole;
    return `${base}_${value}`;
  });
  return { text, skip };
}

function materializeIndexedAccesses(expression: string, scope: Record<string, unknown>): string {
  // Trace output displays the concrete element visited on this iteration
  // (x[0], x[1], ...) while the editor source remains x[i].
  return expression.replace(
    /(?<![A-Za-z0-9_$.])([A-Za-z_][A-Za-z0-9_]*)((?:\s*\[[^\[\]]+\])+)/g,
    (whole, name: string, suffix: string) => {
      const concreteSuffix = suffix.replace(/\[([^\[\]]+)\]/g, (part, indexExpression: string) => {
        try {
          const raw = readIndexExpression(indexExpression, scope);
          const value = raw && typeof raw === 'object' && typeof (raw as { valueOf?: () => unknown }).valueOf === 'function'
            ? (raw as { valueOf: () => unknown }).valueOf()
            : raw;
          return `[${typeof value === 'string' ? JSON.stringify(value) : String(value)}]`;
        } catch {
          return part;
        }
      });
      return `${name}${concreteSuffix}`;
    },
  );
}

function readIndexExpression(indexExpression: string, scope: Record<string, unknown>): unknown {
  const trimmed = indexExpression.trim();
  if ((trimmed.startsWith('\"') && trimmed.endsWith('\"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return math.evaluate(normalizeScriptExpression(trimmed, false, scope), scope);
}

function evaluateIndexedAssignment(expression: string, scope: Record<string, unknown>): { matched: boolean; value?: unknown } {
  const assignment = expression.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)((?:\s*\[[^\[\]]+\])+)?\s*=(?!=)\s*([\s\S]+)$/);
  if (!assignment || !assignment[2]) return { matched: false };
  const rootName = assignment[1];
  const suffix = assignment[2];
  const rhs = assignment[3];
  const indices = Array.from(suffix.matchAll(/\[([^\[\]]+)\]/g), (match) => readIndexExpression(match[1], scope));
  if (!indices.length) return { matched: false };
  const value = evaluateScriptExpression(rhs, scope);

  const updateAt = (container: unknown, depth: number): unknown => {
    const keyValue = indices[depth];
    const isArray = Array.isArray(container) || Boolean(container && typeof container === 'object' && (container as { isMatrix?: boolean }).isMatrix);
    const native = asNativeSequence(container);
    if (isArray || native) {
      const index = Number(keyValue);
      if (!Number.isInteger(index) || index < 0) throw new Error(`Array indices must be non-negative integers; received ${String(keyValue)}.`);
      if (!native || index >= native.length) throw new Error(`Array index ${index} is out of range.`);
      const copy = [...native];
      copy[index] = depth === indices.length - 1 ? value : updateAt(copy[index], depth + 1);
      return copy;
    }
    if (isPlainDictionary(container)) {
      const key = String(keyValue);
      const copy = { ...container };
      if (depth === indices.length - 1) copy[key] = value;
      else copy[key] = updateAt(copy[key], depth + 1);
      return copy;
    }
    throw new Error(`Cannot assign through index ${String(keyValue)} on a scalar value.`);
  };

  scope[rootName] = updateAt(scope[rootName], 0);
  return { matched: true, value };
}

function rewriteCompoundAssignment(expression: string): string {
  return expression.replace(
    /^(\s*[A-Za-z_][A-Za-z0-9_]*(?:\s*\[[^\]]+\])*)\s*([+\-*/^])=(?!=)\s*([\s\S]+)$/,
    '$1 = $1 $2 ($3)',
  );
}

function evaluateScriptExpression(expression: string, scope: Record<string, unknown>, condition = false): unknown {
  if (!condition) {
    expression = rewriteCompoundAssignment(expression);
    const indexedAssignment = evaluateIndexedAssignment(expression, scope);
    if (indexedAssignment.matched) return indexedAssignment.value;
    const sizedArray = getSizedArrayDeclaration(expression, scope);
    if (sizedArray) {
      const value = Array.from({ length: sizedArray.size }, () => 0);
      scope[sizedArray.name] = value;
      return value;
    }
    const propertyAssignment = expression.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)(?:\.([A-Za-z_][A-Za-z0-9_]*)|\[\s*(['"])(.*?)\3\s*\])\s*=(?!=)\s*([\s\S]+)$/);
    if (propertyAssignment && isPlainDictionary(scope[propertyAssignment[1]])) {
      const key = propertyAssignment[2] ?? propertyAssignment[4];
      const value = evaluateScriptExpression(propertyAssignment[5], scope);
      (scope[propertyAssignment[1]] as Record<string, unknown>)[key] = value;
      return value;
    }
    const dictionaryAssignment = expression.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)\s*(\{[\s\S]*\})\s*$/);
    if (dictionaryAssignment) {
      const value = evaluateDictionaryLiteral(dictionaryAssignment[2], scope);
      scope[dictionaryAssignment[1]] = value;
      return value;
    }
    if (expression.trim().startsWith('{') && expression.trim().endsWith('}')) {
      return evaluateDictionaryLiteral(expression, scope);
    }
  }
  const preparedExpression = scope ? rewriteDictionaryMemberAccess(expression, scope) : expression;
  const sequenceAssignment = !condition
    ? preparedExpression.match(/^\s*([A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*_[A-Za-z0-9\u0600-\u06FF]+|[A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF]*_\d+)\s*=(?!=)\s*([\s\S]+)$/)
    : null;
  if (sequenceAssignment) {
    const assigned = assignSequenceSubscript(sequenceAssignment[1], sequenceAssignment[2], scope);
    if (assigned.handled) return assigned.value;
  }
  const normalized = normalizeScriptExpression(preparedExpression, condition, scope);
  if (!normalized) return undefined;
  return math.evaluate(normalized, scope);
}

function testScriptCondition(expression: string, scope: Record<string, unknown>): boolean {
  if (!expression.trim()) return true;
  try {
    return Boolean(evaluateScriptExpression(expression, scope, true));
  } catch {
    return false;
  }
}

type ScriptLoopControl = 'break' | 'continue';
interface ScriptCallState {
  depth: number;
  trace?: (statement: MathScriptStatement, kind: ExecutionTraceEntry['kind'], iteration: number, condition: string, branch: 'if' | 'else' | undefined, scope: Record<string, unknown>, outputs?: ExecutionTraceOutput[]) => void;
}
interface ScriptExecutionResult { returned: boolean; value?: unknown; last?: unknown; control?: ScriptLoopControl; }

function executeFunctionStatements(
  statements: MathScriptStatement[],
  localScope: Record<string, unknown>,
  callState: ScriptCallState,
): ScriptExecutionResult {
  let last: unknown;
  for (const statement of statements) {
    if (statement.type === 'return') {
      return {
        returned: true,
        value: statement.expression ? evaluateScriptExpression(statement.expression, localScope) : last,
        last,
      };
    }
    if (statement.type === 'break' || statement.type === 'continue') {
      return { returned: false, last, control: statement.type };
    }
    if (statement.type === 'line') {
      const line = statement.text.trim();
      if (!line || line.startsWith('//') || line.startsWith('#')) continue;
      last = evaluateScriptExpression(line, localScope);
      continue;
    }
    if (statement.type === 'func') {
      localScope[statement.name] = createScriptFunction(statement, localScope, callState);
      continue;
    }
    if (statement.type === 'import' || statement.type === 'jsImport') {
      throw new Error('Imports must be declared at file scope, outside functions.');
    }
    if (statement.type === 'if') {
      const active = testScriptCondition(statement.condition, localScope);
      const result = executeFunctionStatements(active ? statement.body : statement.elseBody, localScope, callState);
      callState.trace?.(statement, 'if', 1, statement.condition, active ? 'if' : 'else', localScope);
      if (result.returned || result.control) return result;
      if (result.last !== undefined) last = result.last;
      continue;
    }
    if (statement.type === 'while') {
      let count = 0;
      while (testScriptCondition(statement.condition, localScope)) {
        ++count;
        const result = executeFunctionStatements(statement.body, localScope, callState);
        callState.trace?.(statement, 'while', count, statement.condition, undefined, localScope);
        if (result.returned) return result;
        if (result.control === 'break') break;
        if (result.last !== undefined) last = result.last;
      }
      if (count === 0) callState.trace?.(statement, 'while', 0, statement.condition, undefined, localScope);
      continue;
    }
    if (statement.type === 'doWhile') {
      let count = 0;
      do {
        ++count;
        const result = executeFunctionStatements(statement.body, localScope, callState);
        callState.trace?.(statement, 'doWhile', count, statement.condition, undefined, localScope);
        if (result.returned) return result;
        if (result.control === 'break') break;
        if (result.last !== undefined) last = result.last;
      } while (testScriptCondition(statement.condition, localScope));
      continue;
    }
    if (statement.type === 'for') {
      if (statement.init) evaluateScriptExpression(statement.init, localScope);
      let count = 0;
      while (testScriptCondition(statement.condition, localScope)) {
        ++count;
        const result = executeFunctionStatements(statement.body, localScope, callState);
        if (result.returned) return result;
        if (result.control === 'break') {
          callState.trace?.(statement, 'for', count, `${statement.init}; ${statement.condition}; ${statement.update}`, undefined, localScope);
          break;
        }
        if (statement.update) evaluateScriptExpression(statement.update, localScope);
        callState.trace?.(statement, 'for', count, `${statement.init}; ${statement.condition}; ${statement.update}`, undefined, localScope);
        if (result.last !== undefined) last = result.last;
      }
      if (count === 0) callState.trace?.(statement, 'for', 0, `${statement.init}; ${statement.condition}; ${statement.update}`, undefined, localScope);
    }
  }
  return { returned: false, last };
}

function createScriptFunction(
  statement: Extract<MathScriptStatement, { type: 'func' }>,
  capturedScope: Record<string, unknown>,
  callState: ScriptCallState = { depth: 0 },
): (...args: unknown[]) => unknown {
  const fn = (...args: unknown[]) => {
    if (callState.depth >= 100) throw new Error(`Maximum call depth exceeded in ${statement.name}().`);
    callState.depth++;
    try {
      // A shallow local frame allows reads from the defining scope while keeping
      // parameter and local assignments inside the function invocation.
      const localScope: Record<string, unknown> = { ...capturedScope };
      statement.params.forEach((name, index) => { localScope[name] = args[index]; });
      const result = executeFunctionStatements(statement.body, localScope, callState);
      if (result.control) throw new Error(`${result.control} can only be used inside a loop.`);
      return result.returned ? result.value : result.last;
    } finally {
      callState.depth--;
    }
  };
  Object.defineProperty(fn, 'name', { value: statement.name, configurable: true });
  return fn;
}

function tryApplyPlannerLine(lineText: string, scope: Record<string, unknown>): { ok: boolean; value?: unknown } {
  const line = rewriteCompoundAssignment(lineText.trim());
  if (!line || line.startsWith('//') || line.startsWith('#')) return { ok: false };
  const equality = line.match(/(?<![:<>=!])=(?![=])/);
  if (equality) {
    const lhs = line.slice(0, equality.index).trim();
    const rhs = line.slice((equality.index ?? 0) + 1).trim();
    if (rhs && !isAssignmentLeftHandSide(lhs)) return { ok: false };
  }
  if (/^(solve|plot|diff|integrate|factor|expand|longdiv|polydiv|base|convertBase)\b/i.test(line)) return { ok: false };
  try { return { ok: true, value: evaluateScriptExpression(line, scope) }; }
  catch { return { ok: false }; /* worksheet-specific expressions are evaluated by the full engine */ }
}

interface PreparedMathProgram {
  lines: PreparedMathLine[];
  executionTrace: ExecutionTraceEntry[];
}

function prepareMathProgram(
  content: string,
  options: EvalOptions,
  runtimeScope: Record<string, unknown>,
  diagnostics: DiagnosticItem[],
  importedVariables: VariableInfo[],
): PreparedMathProgram {
  const prepared: PreparedMathLine[] = [];
  const executionTrace: ExecutionTraceEntry[] = [];
  const planningScope: Record<string, unknown> = { ...runtimeScope };
  const workspaceFiles = options.workspaceFiles ?? [];
  const importStack = options.importStack?.length ? options.importStack : [options.fileId];
  const loadedImports = new Set<string>();
  const builtinScopeKeys = new Set(Object.keys(runtimeScope));
  // The worksheet planner evaluates simple lines to decide loop/branch expansion.
  // Bridge calls made during that planning pass are replayed during final evaluation
  // so an exported JS function (which may have side effects) is invoked exactly once.
  const bridgeReplayQueue: Array<{ key: string; argsKey: string; value?: unknown; error?: string }> = [];
  let isPlanningBridgeLine = false;
  let isReplayingBridgeLine = false;
  const bridgeArgsKey = (args: unknown[]) => {
    const canonicalize = (value: unknown): unknown => {
      if (value === undefined) return ['undefined'];
      if (value === null) return ['null'];
      if (typeof value === 'number') return ['number', Number.isNaN(value) ? 'NaN' : value === Infinity ? 'Infinity' : value === -Infinity ? '-Infinity' : value];
      if (typeof value === 'string' || typeof value === 'boolean') return [typeof value, value];
      if (Array.isArray(value)) return ['array', value.map(canonicalize)];
      if (value && typeof value === 'object') {
        return ['object', Object.keys(value as Record<string, unknown>).sort().map((key) => [key, canonicalize((value as Record<string, unknown>)[key])])];
      }
      return [typeof value, String(value)];
    };
    try { return JSON.stringify(canonicalize(args)); }
    catch { return '[unserializable-args]'; }
  };
  let traceSequence = 0;
  const traceIndexesByLine = new Map<number, number[]>();
  const formatTraceValue = (value: unknown): string => {
    // Never coerce an arbitrary object/Proxy with String(value): null-prototype
    // JS bridge namespaces intentionally have no toString() method.
    const text = formatStepScopeValue(value);
    return text.length > 100 ? `${text.slice(0, 97)}...` : text;
  };
  const outputCaptureStack: ExecutionTraceOutput[][] = [];
  const recordTrace = (
    statement: MathScriptStatement,
    kind: ExecutionTraceEntry['kind'],
    iteration: number,
    condition: string,
    branch?: 'if' | 'else',
    snapshotScope: Record<string, unknown> = planningScope,
    outputs?: ExecutionTraceOutput[],
  ) => {
    const variables = Object.entries(snapshotScope)
      .filter(([name, value]) => !builtinScopeKeys.has(name) && typeof value !== 'function')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, value]) => ({ name, value: formatTraceValue(value) }));
    const entry: ExecutionTraceEntry = {
      id: `trace-${++traceSequence}`, controlLine: statement.line, kind, iteration, condition, branch, variables,
      outputs: outputs?.length ? outputs : undefined,
    };
    const indexes = traceIndexesByLine.get(statement.line) ?? [];
    if (indexes.length < 1000) {
      indexes.push(executionTrace.length);
      executionTrace.push(entry);
      traceIndexesByLine.set(statement.line, indexes);
    } else {
      executionTrace[indexes[999]] = entry;
    }
  };

  const addLine = (text: string, lineNum: number, displayLine?: string) => {
    const line: PreparedMathLine = { rawLine: text, displayLine, lineNum };
    prepared.push(line);
    return line;
  };
  const addAndPlanLine = (text: string, lineNum: number, displayLine?: string, plannerText = text) => {
    const preparedLine = addLine(text, lineNum, displayLine);
    isPlanningBridgeLine = true;
    try {
      return tryApplyPlannerLine(plannerText, planningScope);
    } finally {
      isPlanningBridgeLine = false;
    }
  };
  const addSpecial = (lineNum: number, type: 'function' | 'import' | 'jsImport', extra: { name?: string; params?: string[]; path?: string; alias?: string } = {}) => {
    prepared.push({ rawLine: '', lineNum, special: { type, ...extra } });
  };
  const runNodes = (nodes: MathScriptStatement[], depth = 0, loopDepth = 0): ScriptLoopControl | undefined => {
    if (depth > 80) throw new Error('Maximum nested block depth exceeded.');
    for (const statement of nodes) {
      if (statement.type === 'break' || statement.type === 'continue') {
        if (loopDepth === 0) {
          diagnostics.push({
            id: `${options.fileId}-L${statement.line}-${statement.type}`, fileId: options.fileId, filePath: options.filePath,
            line: statement.line, col: 1, severity: 'error',
            message: `${statement.type} can only be used inside a loop.`, source: 'math-script',
          });
          continue;
        }
        return statement.type;
      }
      if (statement.type === 'line') {
        const materialized = materializeSequenceSubscripts(statement.text, planningScope);
        if (materialized.skip) continue;
        const applied = addAndPlanLine(materialized.text, statement.line, statement.text, statement.text);
        const isBareExpression = !/(?<![<>=!])=(?!=)/.test(statement.text);
        if (applied.ok && applied.value !== undefined && isBareExpression && outputCaptureStack.length > 0) {
          const formatted = formatEvalValue(applied.value, options.precision, options.numberFormat);
          const traceSource = materializeIndexedAccesses(materialized.text, planningScope);
          outputCaptureStack[outputCaptureStack.length - 1].push({
            line: statement.line, source: traceSource,
            sourceLatex: /(?<!_)_[A-Za-z0-9]+/.test(traceSource) ? safeToTex(traceSource) : undefined,
            text: formatted.text, latex: formatted.latex,
          });
        }
        continue;
      }
      if (statement.type === 'func') {
        const traceCallState: ScriptCallState = { depth: 0, trace: recordTrace };
        runtimeScope[statement.name] = createScriptFunction(statement, runtimeScope, traceCallState);
        planningScope[statement.name] = createScriptFunction(statement, planningScope, { depth: 0 });
        addSpecial(statement.line, 'function', { name: statement.name, params: statement.params });
        continue;
      }
      if (statement.type === 'jsImport') {
        const imported = resolveJavaScriptImport(statement.path, options.filePath, workspaceFiles);
        const importedPath = imported ? getWorkspaceFilePath(imported, workspaceFiles).toLowerCase() : '';
        const exportsForModule = importedPath ? options.jsBridgeModules?.[importedPath] : undefined;
        if (!imported || !exportsForModule || Object.keys(exportsForModule).length === 0) {
          diagnostics.push({
            id: `${options.fileId}-L${statement.line}-js-import`, fileId: options.fileId, filePath: options.filePath,
            line: statement.line, col: 1, severity: 'error',
            message: !imported
              ? `Cannot resolve JavaScript module '${statement.path}'. Use a relative .js/.mjs workspace path.`
              : `JavaScript module '${statement.path}' has no available synchronous function exports. In workspace-direct mode, export a named function; in strict-manifest mode, check the host-owned JavaScript bridge manifest.`,
            source: 'javascript-bridge',
          });
          addSpecial(statement.line, 'jsImport', { path: statement.path, alias: statement.alias });
          continue;
        }
        const namespaceTarget = Object.create(null) as Record<string, unknown>;
        const nonFunctionExports = new Set(exportsForModule.__msBridgeNonFunctionExports ?? []);
        const safeNamespace = new Proxy(namespaceTarget, {
          get(target, property, receiver) {
            if (typeof property === 'string' && nonFunctionExports.has(property)) {
              throw new Error(`JavaScript export '${property}' exists but is not a function. Only named synchronous function exports can be called from MS; add a wrapper function for classes or values.`);
            }
            return Reflect.get(target, property, receiver);
          },
        });
        JAVASCRIPT_BRIDGE_NAMESPACES.add(safeNamespace);
        Object.entries(exportsForModule).forEach(([name, value]) => {
          if (typeof value !== 'function') return;
          const replayKey = `${importedPath}:${name}`;
          namespaceTarget[name] = (...args: unknown[]) => {
            const argsKey = bridgeArgsKey(args);
            if (isPlanningBridgeLine) {
              try {
                const result = value(...args);
                bridgeReplayQueue.push({ key: replayKey, argsKey, value: result });
                return result;
              } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                bridgeReplayQueue.push({ key: replayKey, argsKey, error: message });
                throw error;
              }
            }
            if (isReplayingBridgeLine) {
              const next = bridgeReplayQueue[0];
              if (next && next.key === replayKey && next.argsKey === argsKey) {
                bridgeReplayQueue.shift();
                if (next.error) throw new Error(next.error);
                return next.value;
              }
            }
            return value(...args);
          };
        });
        runtimeScope[statement.alias] = safeNamespace;
        planningScope[statement.alias] = safeNamespace;
        addSpecial(statement.line, 'jsImport', { path: importedPath, alias: statement.alias });
        continue;
      }
      if (statement.type === 'import') {
        const imported = resolveMathImport(statement.path, options.filePath, workspaceFiles);
        if (!imported) {
          diagnostics.push({
            id: `${options.fileId}-L${statement.line}-import`, fileId: options.fileId, filePath: options.filePath,
            line: statement.line, col: 1, severity: 'error',
            message: `Cannot resolve import '${statement.path}'. Check the file name and project path.`, source: 'import',
          });
          addSpecial(statement.line, 'import', { path: statement.path });
          continue;
        }
        if (importStack.includes(imported.id)) {
          diagnostics.push({
            id: `${options.fileId}-L${statement.line}-cycle`, fileId: options.fileId, filePath: options.filePath,
            line: statement.line, col: 1, severity: 'error',
            message: `Circular import detected: ${getWorkspaceFilePath(imported, workspaceFiles)}.`, source: 'import',
          });
          addSpecial(statement.line, 'import', { path: statement.path });
          continue;
        }
        if (loadedImports.has(imported.id)) {
          addSpecial(statement.line, 'import', { path: statement.path });
          continue;
        }
        loadedImports.add(imported.id);
        Object.assign(runtimeScope, planningScope);
        const importedPath = getWorkspaceFilePath(imported, workspaceFiles);
        const importedSummary = evaluateWorksheet(imported.content ?? '', {
          ...options, fileId: imported.id, filePath: importedPath,
          initialScope: runtimeScope, importStack: [...importStack, imported.id],
        });
        Object.assign(runtimeScope, importedSummary.scope);
        Object.assign(planningScope, importedSummary.scope);
        importedVariables.push(...importedSummary.variables);
        diagnostics.push(...importedSummary.diagnostics);
        addSpecial(statement.line, 'import', { path: statement.path });
        continue;
      }
      if (statement.type === 'if') {
        const active = testScriptCondition(statement.condition, planningScope);
        const signal = runNodes(active ? statement.body : statement.elseBody, depth + 1, loopDepth);
        recordTrace(statement, 'if', 1, statement.condition, active ? 'if' : 'else');
        if (signal) return signal;
        continue;
      }
      if (statement.type === 'for') {
        if (statement.init) {
          const initLine = normalizeScriptExpression(statement.init, false, planningScope);
          addAndPlanLine(initLine, statement.line, undefined, statement.init);
        }
        let count = 0;
        while (testScriptCondition(statement.condition, planningScope)) {
          ++count;
          const iterationOutputs: ExecutionTraceOutput[] = [];
          outputCaptureStack.push(iterationOutputs);
          const signal = runNodes(statement.body, depth + 1, loopDepth + 1);
          outputCaptureStack.pop();
          recordTrace(statement, 'for', count, `${statement.init}; ${statement.condition}; ${statement.update}`, undefined, planningScope, iterationOutputs);
          if (signal === 'break') break;
          if (statement.update) {
            const updateLine = normalizeScriptExpression(statement.update, false, planningScope);
            addAndPlanLine(updateLine, statement.line, undefined, statement.update);
          }
        }
        if (count === 0) recordTrace(statement, 'for', 0, `${statement.init}; ${statement.condition}; ${statement.update}`);
        continue;
      }
      if (statement.type === 'while') {
        let count = 0;
        while (testScriptCondition(statement.condition, planningScope)) {
          ++count;
          const iterationOutputs: ExecutionTraceOutput[] = [];
          outputCaptureStack.push(iterationOutputs);
          const signal = runNodes(statement.body, depth + 1, loopDepth + 1);
          outputCaptureStack.pop();
          recordTrace(statement, 'while', count, statement.condition, undefined, planningScope, iterationOutputs);
          if (signal === 'break') break;
        }
        if (count === 0) recordTrace(statement, 'while', 0, statement.condition);
        continue;
      }
      if (statement.type === 'doWhile') {
        let count = 0;
        do {
          ++count;
          const iterationOutputs: ExecutionTraceOutput[] = [];
          outputCaptureStack.push(iterationOutputs);
          const signal = runNodes(statement.body, depth + 1, loopDepth + 1);
          outputCaptureStack.pop();
          recordTrace(statement, 'doWhile', count, statement.condition, undefined, planningScope, iterationOutputs);
          if (signal === 'break') break;
        } while (testScriptCondition(statement.condition, planningScope));
        continue;
      }
      if (statement.type === 'return') {
        diagnostics.push({
          id: `${options.fileId}-L${statement.line}-return`, fileId: options.fileId, filePath: options.filePath,
          line: statement.line, col: 1, severity: 'error', message: 'return can only be used inside a func block.', source: 'math-script',
        });
      }
    }
    return undefined;
  };

  try {
    runNodes(parseMathScript(content));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid Math language block syntax';
    const lines = content.split('\n');
    const errorLine = Number(message.match(/(?:starting at line|at line) (\d+)/)?.[1] ?? 1);
    const looksLikeOpenBlock = /Unclosed ['"{(]/.test(message)
      || /Expected ['"{(]/.test(message)
      || /Expected 'while' after do-block/.test(message);
    if (looksLikeOpenBlock) {
      // Do not execute the body of a block while the user is still typing it.
      // Keep all preceding complete worksheet lines live and report a gentle
      // informational hint instead of turning the draft into a syntax error.
      let blockStart = -1;
      for (let lineIndex = Math.min(errorLine - 1, lines.length - 1); lineIndex >= 0; lineIndex--) {
        if (/^\s*(?:if|else|for|while|do|func)\b/.test(lines[lineIndex])) {
          blockStart = lineIndex;
          break;
        }
      }
      if (blockStart >= 0) {
        const prefix = lines.slice(0, blockStart).join('\n');
        if (prefix.trim()) {
          try { runNodes(parseMathScript(prefix)); } catch { /* retain the prior diagnostics */ }
        }
        diagnostics.push({
          id: `${options.fileId}-script-incomplete-${blockStart + 1}`, fileId: options.fileId, filePath: options.filePath,
          line: blockStart + 1, col: 1, severity: 'info',
          message: 'This block is still being written. Complete its parentheses and closing brace to evaluate it.',
          source: 'math-script',
        });
        return { lines: prepared, executionTrace };
      }
    }
    diagnostics.push({
      id: `${options.fileId}-script-parse`, fileId: options.fileId, filePath: options.filePath,
      line: Math.max(1, errorLine), col: 1, severity: 'error', message, source: 'math-script',
    });
    // Keep ordinary one-line worksheets usable if the parser encounters an
    // unrelated invalid construct.
    return { lines: lines.map((rawLine, index) => ({ rawLine, lineNum: index + 1 })), executionTrace };
  }
  isReplayingBridgeLine = true;
  return { lines: prepared, executionTrace };
}


export interface EvalOptions {
  angleMode: AngleMode;
  precision: number;
  numberFormat: NumberFormat;
  unitSystem: UnitSystem;
  fileId: string;
  filePath: string;
  /** All project files, used to resolve Math-language imports. */
  workspaceFiles?: FileNode[];
  /** Shared mutable scope used when evaluating an imported module. */
  initialScope?: Record<string, unknown>;
  /** Import stack used to detect circular module references. */
  importStack?: string[];
  /** Preloaded, host-resolved synchronous JavaScript exports. Only bridge workers should provide this. */
  jsBridgeModules?: Record<string, Record<string, (...args: unknown[]) => unknown> & { readonly __msBridgeNonFunctionExports?: readonly string[] }>;
}

/** True while a worksheet line is an unfinished expression rather than a value. */
function isIncompleteWorksheetExpression(expression: string): boolean {
  const value = expression.trim();
  if (!value) return true;
  if (/(?:\:=|=|<=|>=|!=|==|<|>|\+|-|\*|\/|\^|,)\s*$/.test(value)) return true;
  if (/\d+\.\s*$/.test(value)) return true;

  const stack: string[] = [];
  let quote: string | null = null;
  let escaped = false;
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  for (const char of value) {
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '\"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(' || char === '[' || char === '{') stack.push(char);
    else if (char in pairs) {
      if (stack.pop() !== pairs[char]) return false; // mismatched bracket is a real syntax error
    }
  }
  return Boolean(quote || stack.length > 0);
}

/** Positions of single `=` signs (not ==, <=, >=, !=, :=) outside brackets and quotes. */
function findTopLevelEqualsPositions(line: string): number[] {
  const positions: number[] = [];
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '=' && depth === 0) {
      const prev = line[i - 1];
      const next = line[i + 1];
      if (next === '=' || (prev && ':<>=!'.includes(prev))) continue;
      positions.push(i);
    }
  }
  return positions;
}

export function evaluateWorksheet(content: string, options: EvalOptions): WorksheetEvalSummary {
  const startTotal = performance.now();
  const baseScope = makeAngleScope(options.angleMode);
  const scope: Record<string, unknown> = options.initialScope ?? { ...baseScope };
  Object.entries(baseScope).forEach(([key, value]) => { if (!(key in scope)) scope[key] = value; });
  const results: EvalLineResult[] = [];
  const diagnostics: DiagnosticItem[] = [];
  const plots: PlotSpec[] = [];
  const geometry2d: Geometry2DShape[] = [];
  const geometry3d: Geometry3DShape[] = [];
  const varMap = new Map<string, VariableInfo>();
  const lineTokens = new Map<number, string[]>();
  const importedVariables: VariableInfo[] = [];
  const preparedProgram = prepareMathProgram(content, options, scope, diagnostics, importedVariables);
  const preparedLines = preparedProgram.lines;
  importedVariables.forEach((variable) => { if (!varMap.has(variable.name)) varMap.set(variable.name, { ...variable, usedBy: [] }); });

  let plotColorIdx = 0;

  preparedLines.forEach(({ rawLine: sourceLine, displayLine, lineNum, special }) => {
    const rawLine = normalizeMatlab(sourceLine);
    const t0 = performance.now();
    const trimmed = rawLine.trim();
    const editorSourceLine = displayLine ?? rawLine;

    if (special?.type === 'function' && special.name) {
      const signature = `${special.name}(${(special.params ?? []).join(', ')})`;
      varMap.set(special.name, {
        name: special.name, displayName: restoreArabicVarName(special.name), kind: 'function',
        valueText: `func ${signature} { ... }`, definedAtLine: lineNum, usedBy: [],
      });
      results.push({ line: lineNum, source: `func ${signature} { ... }`, kind: 'function', status: 'ok',
        text: `Defined ${signature}`, latex: `\\text{func } ${safeToTex(signature)}`,
        inputLatex: `\\text{func } ${safeToTex(signature)}`, durationMs: performance.now() - t0 });
      return;
    }
    if (special?.type === 'import' || special?.type === 'jsImport') {
      const prefix = special.type === 'jsImport' ? 'import js ' : 'import ';
      results.push({ line: lineNum, source: `${prefix}${special.path ?? ''}`, kind: 'comment', status: 'ok',
        text: `Imported ${special.path ?? ''}`, durationMs: performance.now() - t0 });
      return;
    }

    if (!trimmed) {
      results.push({ line: lineNum, source: editorSourceLine, kind: 'empty', status: 'ok', durationMs: 0 });
      return;
    }

    if (trimmed.startsWith('#')) {
      results.push({ line: lineNum, source: editorSourceLine, kind: 'heading', status: 'ok', durationMs: 0 });
      return;
    }

    if (trimmed.startsWith('//') || (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2)) {
      results.push({ line: lineNum, source: editorSourceLine, kind: 'comment', status: 'ok', durationMs: 0 });
      return;
    }

    const { normalized } = normalizeArabicMath(trimmed);

    // Strip inline // comment
    const commentIdx = normalized.indexOf('//');
    let exprLine = (commentIdx >= 0 ? normalized.slice(0, commentIdx) : normalized).trim();
    if (!exprLine) {
      results.push({ line: lineNum, source: editorSourceLine, kind: 'comment', status: 'ok', durationMs: 0 });
      return;
    }

    // Normalize common typed math shorthand:
    //  • sin^2(30) -> (sin(30))^2
    //  • | -5 | -> abs( -5 )
    //  • d/dx(x^2) -> diff(x^2, x)
    //  • 2x(x + 1) -> 2*x*(x + 1)  (skip identifiers like cube3d(), log2(), log10())
    exprLine = exprLine
      .replace(/d\s*\/\s*d([A-Za-z_][A-Za-z0-9_]*)\s*\(([^()]+(?:\([^()]*\)[^()]*)*)\)/g, 'diff($2, $1)')
      .replace(/(?<![|])\|([^|]+)\|(?![|])/g, 'abs($1)')
      .replace(/(?<![A-Za-z0-9_])(\d+(?:\.\d+)?)([a-zA-Z])\s*\(/g, '$1*$2*(')
      .replace(/\b(sin|cos|tan|sec|csc|cot|sinh|cosh|tanh|ln|log10|log2)\^(\d+)\s*\(([^()]+(?:\([^()]*\)[^()]*)*)\)/g, '($1($3))^$2');
    // Percentages: `15% of 80` -> `(15/100)*(80)`
    exprLine = exprLine.replace(
      /(\d+(?:\.\d+)?)\s*%\s*(?:of|من)\s+([A-Za-z_][A-Za-z0-9_]*(?:\([^()]*\))?|\d+(?:\.\d+)?|\([^()]*\))/gi,
      '(($1)/100)*($2)',
    );
    exprLine = normalizeImplicitCoefficientMultiplication(exprLine);
    const displayExprLine = editorSourceLine.trim();
    exprLine = normalizeScriptExpression(exprLine, false, scope);

    // Do not evaluate half-written expressions on Enter, focus loss, or line
    // navigation. In particular, `x =`, `x = 10 +`, and `sqrt(` are drafts,
    // not errors and not assignments. This keeps the variable scope stable
    // until the user has entered a complete right-hand side.
    if (isIncompleteWorksheetExpression(exprLine)) {
      results.push({ line: lineNum, source: editorSourceLine, kind: 'empty', status: 'ok', durationMs: 0 });
      return;
    }

    const sizedArray = getSizedArrayDeclaration(exprLine, scope);
    if (sizedArray) {
      const value = Array.from({ length: sizedArray.size }, () => 0);
      scope[sizedArray.name] = value;
      const formatted = formatEvalValue(value, options.precision, options.numberFormat);
      varMap.set(sizedArray.name, {
        name: sizedArray.name, displayName: sizedArray.name, kind: 'vector',
        valueText: formatted.text, definedAtLine: lineNum, usedBy: [],
      });
      results.push({
        line: lineNum, source: editorSourceLine, kind: 'assignment', status: 'ok',
        text: `${sizedArray.name} (${sizedArray.size})`,
        latex: String.raw`${safeToTex(sizedArray.name)}\;\text{[${sizedArray.size} elements]}`,
        inputLatex: String.raw`${safeToTex(sizedArray.name)}\;\text{[${sizedArray.size} elements]}`,
        chartValues: extractNumericArray(value), durationMs: performance.now() - t0,
      });
      return;
    }

    // A function equation is also a graph declaration: `y = f(x)` creates a
    // 2D plot, while `z = f(x,y)` creates a 3D surface. Keep scalar assignments
    // such as `y = 5` unchanged.
    const explicit2DGraph = exprLine.match(/^y\s*=\s*(.+?)(?:,\s*x\s*=\s*(-?[\d.]+)\s*\.\.\s*(-?[\d.]+))?$/i);
    // When `x`/`X` is already a defined list/matrix, `y = X + 1` or `Y = X[i]^2`
    // is a data computation (y becomes a list), not a graph of a function y(x).
    const xIsData = explicit2DGraph
      ? ['x', 'X'].some((name) => Object.prototype.hasOwnProperty.call(scope, name) && (Array.isArray(scope[name]) || (scope[name] as { isMatrix?: boolean } | null)?.isMatrix === true))
      : false;
    if (explicit2DGraph && !xIsData && /\bx\b/i.test(explicit2DGraph[1])) {
      const expr = explicit2DGraph[1].trim();
      const min = explicit2DGraph[2] !== undefined ? Number(explicit2DGraph[2]) : -6;
      const max = explicit2DGraph[3] !== undefined ? Number(explicit2DGraph[3]) : 6;
      const color = PLOT_COLORS[plotColorIdx++ % PLOT_COLORS.length];
      const spec: PlotSpec = {
        id: `plot-${lineNum}`, expression: expr, label: restoreArabicVars(expr), variable: 'x',
        min: Number.isFinite(min) ? min : -6, max: Number.isFinite(max) && max > min ? max : 6,
        color, sourceLine: lineNum,
      };
      plots.push(spec);
      results.push({
        line: lineNum, source: editorSourceLine, kind: 'plot', status: 'ok',
        text: `Plotted y = ${spec.label} [${spec.min}, ${spec.max}]`,
        latex: `y = ${safeToTex(expr)}`, inputLatex: `y = ${safeToTex(expr)}`,
        plot: spec, durationMs: performance.now() - t0,
      });
      return;
    }

    const explicit3DSurface = exprLine.match(/^z\s*=\s*(.+)$/i);
    if (explicit3DSurface && /\bx\b/i.test(explicit3DSurface[1]) && /\by\b/i.test(explicit3DSurface[1])) {
      const geomRes = evaluateGeometryCommand(math, `surface3d(${explicit3DSurface[1].trim()})`, lineNum, scope, options.precision);
      if (geomRes) {
        if (geomRes.geometry2d) geometry2d.push(...geomRes.geometry2d);
        if (geomRes.geometry3d) geometry3d.push(...geomRes.geometry3d);
        results.push({
          line: lineNum, source: editorSourceLine, kind: 'geometry', status: 'ok',
          text: geomRes.text, latex: geomRes.latex, inputLatex: `z = ${safeToTex(explicit3DSurface[1].trim())}`,
          steps: geomRes.steps, geometry2d: geomRes.geometry2d, geometry3d: geomRes.geometry3d,
          durationMs: performance.now() - t0,
        });
        return;
      }
    }

    // Coordinate declarations are visual objects: A = (x,y) plots a 2D point;
    // P = (x,y,z) plots a 3D vector from the origin and also binds its tuple.
    const coordinateDeclaration = exprLine.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)(?:\s*,\s*(-?[\d.]+))?\s*\)$/);
    if (coordinateDeclaration) {
      const [, name, xRaw, yRaw, zRaw] = coordinateDeclaration;
      const x = Number(xRaw), y = Number(yRaw), z = zRaw === undefined ? undefined : Number(zRaw);
      const tuple = z === undefined ? [x, y] : [x, y, z];
      scope[name] = tuple;
      const geomRes = z === undefined
        ? evaluateGeometryCommand(math, `point(${x},${y},"${name}")`, lineNum, scope, options.precision)
        : evaluateGeometryCommand(math, `vector3d(${x},${y},${z},"${name}")`, lineNum, scope, options.precision);
      if (geomRes) {
        if (geomRes.geometry2d) geometry2d.push(...geomRes.geometry2d);
        if (geomRes.geometry3d) geometry3d.push(...geomRes.geometry3d);
        varMap.set(name, { name, displayName: name, kind: 'vector', valueText: `(${tuple.join(', ')})`, definedAtLine: lineNum, usedBy: [] });
        results.push({
          line: lineNum, source: editorSourceLine, kind: 'geometry', status: 'ok',
          text: geomRes.text, latex: geomRes.latex, inputLatex: `${safeToTex(name)} = (${tuple.join(', ')})`,
          steps: geomRes.steps, geometry2d: geomRes.geometry2d, geometry3d: geomRes.geometry3d,
          durationMs: performance.now() - t0,
        });
        return;
      }
    }

    // Equation statements are handled before any generic expression evaluator.
    // MathJS treats '=' as an assignment operator and can otherwise return the
    // RHS (e.g. `x + y = 2` -> 2). Only a simple identifier/function/property/
    // indexed target is an assignment; all other single '=' forms are equations.
    // Only a `=` at bracket depth 0 is a relation; `solve(x^2 = 4, x)` and
    // `dsolve(y' + y = 0, y, x)` keep their `=` as a function argument.
    const equalityPositions = findTopLevelEqualsPositions(exprLine);
    if (equalityPositions.length === 1) {
      const eqAt = equalityPositions[0];
      const relation = [exprLine.slice(0, eqAt), exprLine.slice(eqAt + 1)];
      const lhs = relation[0]?.trim() ?? '';
      const rhs = relation[1]?.trim() ?? '';
      if (lhs && rhs && !isAssignmentLeftHandSide(lhs)) {
        const equation = evaluateEquationRelation(lhs, rhs, scope, options.precision, options.numberFormat);
        if (equation.status === 'unresolved') {
          diagnostics.push({
            id: `${options.fileId}-L${lineNum}-equation`, fileId: options.fileId, filePath: options.filePath,
            line: lineNum, col: 1, severity: 'warning', message: equation.warning ?? 'Equation is unresolved.', source: 'math-equation',
          });
        } else if (equation.status === 'error') {
          diagnostics.push({
            id: `${options.fileId}-L${lineNum}-equation`, fileId: options.fileId, filePath: options.filePath,
            line: lineNum, col: 1, severity: 'error', message: equation.error ?? 'Equation evaluation failed.', source: 'math-equation',
          });
        }
        results.push({
          line: lineNum, source: editorSourceLine, kind: 'equation', status: equation.status,
          text: equation.text || undefined, latex: equation.latex || undefined,
          inputLatex: `${safeToTex(lhs)} = ${safeToTex(rhs)}`,
          steps: equation.steps, error: equation.error, warning: equation.warning, unresolvedVars: equation.unresolvedVars,
          durationMs: performance.now() - t0,
        });
        return;
      }
    }

    // A bare, undeclared identifier is a symbolic reference. Never assign it
    // an implicit value; show an unresolved warning until the user defines it.
    if (/^[A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A]*$/.test(exprLine) &&
        !(exprLine in scope) && typeof (math as unknown as Record<string, unknown>)[exprLine] !== 'function') {
      const warning = `Undefined variable '${exprLine}'. The expression is kept symbolic; define the variable to evaluate it numerically.`;
      diagnostics.push({
        id: `${options.fileId}-L${lineNum}-symbol`, fileId: options.fileId, filePath: options.filePath,
        line: lineNum, col: 1, severity: 'warning', message: warning, source: 'unresolved-symbol',
      });
      results.push({
        line: lineNum, source: editorSourceLine, kind: 'eval', status: 'unresolved',
        text: exprLine, latex: safeToTex(exprLine), inputLatex: safeToTex(exprLine),
        warning, unresolvedVars: [exprLine], durationMs: performance.now() - t0,
      });
      return;
    }

    // Track identifier usages for Variables panel
    const idMatches = exprLine.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
    lineTokens.set(lineNum, idMatches);

    // 0. Chemistry reaction equations: 2H2 + O2 -> 2H2O or N2 + 3H2 <=> 2NH3
    const chem = formatChemistryEquation(exprLine);
    if (chem) {
      results.push({
        line: lineNum,
        source: editorSourceLine,
        kind: 'chemistry',
        status: 'ok',
        text: chem.text,
        latex: chem.latex,
        inputLatex: chem.inputLatex,
        steps: chem.steps,
        durationMs: performance.now() - t0,
      });
      return;
    }

    // 0b. Set operations: {1, 2, 3} ∪ {3, 4, 5}, 3 ∈ {1, 2, 3}, etc.
    const setRes = evaluateSetExpression(exprLine);
    if (setRes) {
      results.push({
        line: lineNum,
        source: editorSourceLine,
        kind: 'eval',
        status: 'ok',
        text: setRes.text,
        latex: setRes.latex,
        inputLatex: setRes.inputLatex,
        steps: setRes.steps,
        durationMs: performance.now() - t0,
      });
      return;
    }

    // 0c. 2D & 3D Geometry commands (point, segment, vector, displacement, circle, rect, triangle, polygon, cube3d, sphere3d, surface3d, etc.)
    const geomRes = evaluateGeometryCommand(math, exprLine, lineNum, scope, options.precision);
    if (geomRes) {
      if (geomRes.geometry2d) geometry2d.push(...geomRes.geometry2d);
      if (geomRes.geometry3d) geometry3d.push(...geomRes.geometry3d);
      results.push({
        line: lineNum,
        source: editorSourceLine,
        kind: 'geometry',
        status: 'ok',
        text: geomRes.text,
        latex: geomRes.latex,
        inputLatex: geomRes.inputLatex,
        steps: geomRes.steps,
        geometry2d: geomRes.geometry2d,
        geometry3d: geomRes.geometry3d,
        durationMs: performance.now() - t0,
      });
      return;
    }

    // 0d. Inequalities: free variables are solved symbolically when possible,
    // otherwise retained as unresolved relations without inventing variable values.
    const ineqRes = evaluateInequality(math, exprLine, scope, options.precision, safeToTex);
    if (ineqRes) {
      if (ineqRes.status === 'unresolved') {
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}-inequality`, fileId: options.fileId, filePath: options.filePath,
          line: lineNum, col: 1, severity: 'warning',
          message: ineqRes.warning ?? 'Inequality contains unbound variables.', source: 'unresolved-symbol',
        });
      }
      results.push({
        line: lineNum, source: editorSourceLine, kind: 'equation', status: ineqRes.status,
        text: restoreArabicVars(ineqRes.text), latex: restoreArabicVars(ineqRes.latex),
        inputLatex: restoreArabicVars(ineqRes.inputLatex), warning: ineqRes.warning,
        unresolvedVars: ineqRes.unresolvedVars?.map((v) => restoreArabicVarName(v)),
        steps: ineqRes.steps.map((s) => ({
          ...s,
          descriptionEn: restoreArabicVars(s.descriptionEn),
          descriptionAr: restoreArabicVars(s.descriptionAr),
          beforeLatex: restoreArabicVars(s.beforeLatex),
          afterLatex: restoreArabicVars(s.afterLatex),
        })),
        durationMs: performance.now() - t0,
      });
      return;
    }

    // 1. plot command: plot expr, x = -5..5
    const plotMatch = exprLine.match(/^plot\s+(.+?)(?:,\s*([A-Za-z_]\w*)\s*=\s*(-?[\d.]+)\s*\.\.\s*(-?[\d.]+))?$/i);
    if (plotMatch) {
      const expr = plotMatch[1].trim();
      const variable = plotMatch[2] || 'x';
      const min = plotMatch[3] !== undefined ? Number(plotMatch[3]) : -6;
      const max = plotMatch[4] !== undefined ? Number(plotMatch[4]) : 6;
      const color = PLOT_COLORS[plotColorIdx++ % PLOT_COLORS.length];
      const spec: PlotSpec = {
        id: `plot-${lineNum}`,
        expression: expr,
        label: restoreArabicVars(expr),
        variable,
        min: Number.isFinite(min) ? min : -6,
        max: Number.isFinite(max) && max > min ? max : min + 12,
        color,
        sourceLine: lineNum,
      };
      plots.push(spec);
      results.push({
        line: lineNum,
        source: editorSourceLine,
        kind: 'plot',
        status: 'ok',
        text: `Plotted y = ${spec.label} [${spec.min}, ${spec.max}]`,
        latex: `y = ${safeToTex(expr)}`,
        inputLatex: `\\text{plot } ${safeToTex(expr)} \\quad (${wrapArabicVarTex(restoreArabicVarName(variable))} \\in [${spec.min},\\, ${spec.max}])`,
        plot: spec,
        durationMs: performance.now() - t0,
      });
      return;
    }

    // 2. solve command: solve 2x^2 - 5x + 3 = 0
    // Both `solve 2x+3 = 11` and the function form `solve(2x+3 = 11, x)` work.
    const solveCall = matchCommandCall(exprLine, ['solve']);
    const solveMatch = exprLine.match(/^solve\s+(.+)$/i) ?? (solveCall && solveCall.args[0] && /=/.test(solveCall.args[0]) ? [exprLine, solveCall.args[0]] : null);
    if (solveMatch) {
      const eq = solveMatch[1].trim();
      const solved = solveEquation(eq, scope, options.precision, options.numberFormat);
      if (solved.error) {
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}`,
          fileId: options.fileId,
          filePath: options.filePath,
          line: lineNum,
          col: 1,
          severity: 'error',
          message: solved.error,
          source: 'math',
        });
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'equation',
          status: 'error',
          error: solved.error,
          durationMs: performance.now() - t0,
        });
      } else {
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'equation',
          status: 'ok',
          text: solved.text,
          latex: solved.latex,
          inputLatex: safeToTex(eq),
          steps: solved.steps,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // dsolve(equation, dependentVariable, independentVariable)
    // Symbolic commands with steps: gauss, partfrac, taylor/maclaurin, polygcd, polylcm
    const symbolicCall = matchCommandCall(exprLine, ['gauss', 'partfrac', 'taylor', 'maclaurin', 'polygcd', 'polylcm']);
    if (symbolicCall) {
      try {
        const a = symbolicCall.args;
        let solved;
        if (symbolicCall.name === 'gauss') {
          if (a.length < 1 || a.length > 2) throw new Error('Syntax: gauss(A, b) or gauss(augmentedMatrix).');
          solved = gaussSolve(math, math.evaluate(a[0], { ...scope }), a[1] === undefined ? undefined : math.evaluate(a[1], { ...scope }));
        } else if (symbolicCall.name === 'partfrac') {
          if (a.length < 2) throw new Error('Syntax: partfrac(numerator, denominator[, x]).');
          solved = partialFractions(math, a[0], a[1], a[2]);
        } else if (symbolicCall.name === 'polygcd' || symbolicCall.name === 'polylcm') {
          if (a.length < 2) throw new Error(`Syntax: ${symbolicCall.name}(p, q[, x]).`);
          solved = polyGcdLcm(math, a[0], a[1], a[2], symbolicCall.name === 'polygcd' ? 'gcd' : 'lcm');
        } else if (symbolicCall.name === 'maclaurin') {
          if (a.length < 3) throw new Error('Syntax: maclaurin(f(x), x, n).');
          solved = taylorSeries(math, a[0], a[1], '0', a[2], scope);
        } else {
          if (a.length < 4) throw new Error('Syntax: taylor(f(x), x, a, n).');
          solved = taylorSeries(math, a[0], a[1], a[2], a[3], scope);
        }
        results.push({
          line: lineNum, source: editorSourceLine, kind: 'eval', status: 'ok',
          text: solved.text, latex: solved.latex, steps: solved.steps,
          durationMs: performance.now() - t0,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Symbolic solver error';
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}`, fileId: options.fileId, filePath: options.filePath,
          line: lineNum, col: 1, severity: 'error', message, source: 'math',
        });
        results.push({ line: lineNum, source: editorSourceLine, kind: 'eval', status: 'error', error: message, durationMs: performance.now() - t0 });
      }
      return;
    }

    const dsolveCall = matchCommandCall(exprLine, ['dsolve', 'ode']);
    if (dsolveCall) {
      try {
        if (dsolveCall.args.length < 3) {
          throw new Error('Syntax: dsolve(diff(y, x) = y, y, x).');
        }
        const solved = solveDifferentialEquation(
          dsolveCall.args[0], dsolveCall.args[1], dsolveCall.args[2], scope,
        );
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'ok',
          text: solved.text,
          latex: solved.latex,
          inputLatex: safeToTex(dsolveCall.args[0]),
          steps: solved.steps,
          durationMs: performance.now() - t0,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Differential equation solver error';
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}`,
          fileId: options.fileId,
          filePath: options.filePath,
          line: lineNum,
          col: 1,
          severity: 'error',
          message,
          source: 'math',
        });
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 3. diff(expr[, var[, order]]) — supports higher-order derivatives
    const diffCall = matchCommandCall(exprLine, ['diff']);
    if (diffCall && diffCall.args.length >= 1) {
      const inner = diffCall.args[0];
      const variable = diffCall.args[1] || 'x';
      const orderRaw = diffCall.args[2] ? Number(diffCall.args[2]) : 1;
      const order = Number.isInteger(orderRaw) && orderRaw >= 1 && orderRaw <= 6 ? orderRaw : 1;
      const displayVar = restoreArabicVarName(variable);
      try {
        let currentNode: MathNode = math.parse(inner);
        const steps: Step[] = [
          {
            index: 1,
            level: 'major',
            ruleId: 'diff-setup',
            descriptionEn: `Differentiate ${order === 1 ? 'once' : `${order} times`} with respect to ${displayVar}.`,
            descriptionAr: `نشتق التعبير ${order === 1 ? 'مرة واحدة' : `${order} مرات`} بالنسبة إلى المتغير ${displayVar}.`,
            beforeLatex:
              order === 1
                ? `\\frac{d}{d${displayVar}}\\left(${safeToTex(inner)}\\right)`
                : `\\frac{d^{${order}}}{d${displayVar}^{${order}}}\\left(${safeToTex(inner)}\\right)`,
            afterLatex:
              order === 1
                ? `\\frac{d}{d${displayVar}}\\left(${safeToTex(inner)}\\right)`
                : `\\frac{d^{${order}}}{d${displayVar}^{${order}}}\\left(${safeToTex(inner)}\\right)`,
          },
        ];
        let stepIdx = 2;
        for (let k = 1; k <= order; k++) {
          const rawDeriv = math.derivative(currentNode, variable);
          const simpDeriv = math.simplify(rawDeriv);
          steps.push({
            index: stepIdx++,
            level: k === order ? 'major' : 'minor',
            ruleId: `diff-order-${k}`,
            descriptionEn: `Order ${k} derivative using power, product, quotient, chain, and trig rules.`,
            descriptionAr: `المشتقة من الرتبة ${k} بتطبيق قواعد الاشتقاق (القوة، الضرب، القسمة، السلسلة، والمثلثية).`,
            beforeLatex: safeToTex(restoreArabicVars(currentNode.toString())),
            afterLatex: safeToTex(restoreArabicVars(simpDeriv.toString())),
          });
          currentNode = simpDeriv;
        }
        const text = restoreArabicVars(currentNode.toString());
        const latex = safeToTex(text);
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'ok',
          text,
          latex,
          inputLatex:
            order === 1
              ? `\\frac{d}{d${displayVar}}\\left(${safeToTex(inner)}\\right)`
              : `\\frac{d^{${order}}}{d${displayVar}^{${order}}}\\left(${safeToTex(inner)}\\right)`,
          steps,
          durationMs: performance.now() - t0,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Differentiation error';
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}`,
          fileId: options.fileId,
          filePath: options.filePath,
          line: lineNum,
          col: 1,
          severity: 'error',
          message,
          source: 'math',
        });
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 4. integrate(expr[, var[, a, b]]) — supports BOTH indefinite symbolic & definite integration
    const intCall = matchCommandCall(exprLine, ['integrate']);
    if (intCall && intCall.args.length >= 1) {
      const inner = intCall.args[0];
      const variable = intCall.args[1] || 'x';
      const displayVar = restoreArabicVarName(variable);
      const isDefinite = intCall.args.length >= 4;
      try {
        if (!isDefinite) {
          const sym = symbolicIntegrate(inner, variable, displayVar);
          if (!sym) {
            throw new Error(
              'Symbolic antiderivative supports polynomials, sin, cos, exp, 1/x, sqrt(x). Provide limits (a, b) for numerical integration.'
            );
          }
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'eval',
            status: 'ok',
            text: sym.text,
            latex: sym.latex,
            inputLatex: `\\int ${safeToTex(inner)} \\, d${displayVar}`,
            steps: sym.steps,
            durationMs: performance.now() - t0,
          });
        } else {
          const aRaw = intCall.args[2];
          const bRaw = intCall.args[3];
          const aVal = Number(math.evaluate(aRaw, scope));
          const bVal = Number(math.evaluate(bRaw, scope));
          const sym = symbolicIntegrate(inner, variable, displayVar);
          let area: number | null = null;
          const steps: Step[] = [
            {
              index: 1,
              level: 'major',
              ruleId: 'int-setup',
              descriptionEn: `Set up the definite integral from ${aRaw} to ${bRaw} with respect to ${displayVar}.`,
              descriptionAr: `نجهز التكامل المحدد من ${aRaw} إلى ${bRaw} بالنسبة إلى ${displayVar}.`,
              beforeLatex: `\\int_{${safeToTex(aRaw)}}^{${safeToTex(bRaw)}} ${safeToTex(inner)} \\, d${displayVar}`,
              afterLatex: `\\int_{${fmtNum(aVal, 4, 'auto')}}^{${fmtNum(bVal, 4, 'auto')}} ${safeToTex(inner)} \\, d${displayVar}`,
            },
          ];
          if (sym?.evalFn) {
            const Fa = sym.evalFn(aVal);
            const Fb = sym.evalFn(bVal);
            if (Number.isFinite(Fa) && Number.isFinite(Fb)) {
              area = Fb - Fa;
              steps.push({
                index: 2,
                level: 'major',
                ruleId: 'int-ftc',
                descriptionEn: `Find antiderivative F(${displayVar}) = ${sym.text.replace(' + C', '')} and evaluate F(${fmtNum(bVal, 4, 'auto')}) − F(${fmtNum(aVal, 4, 'auto')}).`,
                descriptionAr: `نوجد الدالة الأصلية F(${displayVar}) = ${sym.text.replace(' + C', '')} ثم نحسب F(${fmtNum(bVal, 4, 'auto')}) − F(${fmtNum(aVal, 4, 'auto')}).`,
                beforeLatex: `\\left[${sym.latex.replace(' + C', '')}\\right]_{${fmtNum(aVal, 4, 'auto')}}^{${fmtNum(bVal, 4, 'auto')}}`,
                afterLatex: `${fmtNum(Fb, options.precision, options.numberFormat)} - (${fmtNum(Fa, options.precision, options.numberFormat)}) = ${fmtNum(area, options.precision, options.numberFormat)}`,
              });
            }
          }
          if (area === null) {
            area = integrateNumeric(inner, variable, aVal, bVal, scope);
            if (area === null || !Number.isFinite(area)) {
              throw new Error('Could not compute definite integral on the specified interval.');
            }
            steps.push({
              index: 2,
              level: 'major',
              ruleId: 'int-simpson',
              descriptionEn: `Evaluate numerically using composite Simpson's rule (n = 200 subintervals).`,
              descriptionAr: `نحسب القيمة عدديًا باستخدام قاعدة سمبسون المركبة (n = 200 فترة جزئية).`,
              beforeLatex: `\\frac{b-a}{3n}\\left[f(x_0) + 4f(x_1) + 2f(x_2) + \\dots + f(x_n)\\right]`,
              afterLatex: `\\approx ${numToLatex(area, options.precision, options.numberFormat)}`,
            });
          }
          const fmt = fmtNum(area, options.precision, options.numberFormat);
          const tex = numToLatex(area, options.precision, options.numberFormat);
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'eval',
            status: 'ok',
            text: fmt,
            latex: tex,
            inputLatex: `\\int_{${safeToTex(aRaw)}}^{${safeToTex(bRaw)}} ${safeToTex(inner)} \\, d${displayVar}`,
            steps,
            durationMs: performance.now() - t0,
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Integration error';
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}`,
          fileId: options.fileId,
          filePath: options.filePath,
          line: lineNum,
          col: 1,
          severity: 'error',
          message,
          source: 'math',
        });
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 4b. longdiv(dividend, divisor) / polydiv(dividend, divisor) / divmod(a, b)
    const ldCall = matchCommandCall(exprLine, ['longdiv', 'polydiv', 'divmod']);
    if (ldCall && ldCall.args.length >= 2) {
      const aExpr = ldCall.args[0];
      const bExpr = ldCall.args[1];
      try {
        const pA = parsePolynomial(math, aExpr);
        const pB = parsePolynomial(math, bExpr, pA?.variable);
        const isNumeric =
          ldCall.name === 'divmod' ||
          ((!pA || pA.poly.length <= 1) && (!pB || pB.poly.length <= 1));

        if (isNumeric) {
          const aVal = Number(math.evaluate(aExpr, scope));
          const bVal = Number(math.evaluate(bExpr, scope));
          const ld = numericLongDivision(aVal, bVal);
          if (ld.error) throw new Error(ld.error);
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'eval',
            status: 'ok',
            text: ld.text,
            latex: ld.latex,
            inputLatex: `${safeToTex(aExpr)} \\div ${safeToTex(bExpr)}`,
            steps: ld.steps,
            durationMs: performance.now() - t0,
          });
        } else {
          if (!pA || !pB) {
            throw new Error('Could not parse polynomials for long division.');
          }
          const displayVar = restoreArabicVarName(pA.variable);
          const pld = polynomialLongDivision(pA.poly, pB.poly, pA.variable, displayVar);
          if (pld.error) throw new Error(pld.error);
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'eval',
            status: 'ok',
            text: pld.text,
            latex: pld.latex,
            inputLatex: `\\frac{${polyToLatex(pA.poly, displayVar)}}{${polyToLatex(pB.poly, displayVar)}}`,
            steps: pld.steps,
            durationMs: performance.now() - t0,
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Long division error';
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}`,
          fileId: options.fileId,
          filePath: options.filePath,
          line: lineNum,
          col: 1,
          severity: 'error',
          message,
          source: 'math',
        });
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 4c. factor(expr) or factor expr
    const factorCall = matchCommandCall(exprLine, ['factor']);
    const factorSpaceMatch = !factorCall ? exprLine.match(/^factor\s+(.+)$/i) : null;
    if ((factorCall && factorCall.args.length === 1) || factorSpaceMatch) {
      const target = (factorCall ? factorCall.args[0] : factorSpaceMatch![1]).trim();
      try {
        const parsed = parsePolynomial(math, target);
        if (parsed && parsed.poly.length > 1) {
          const displayVar = restoreArabicVarName(parsed.variable);
          const factored = factorPolynomial(parsed.poly, displayVar);
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'eval',
            status: 'ok',
            text: factored.text,
            latex: factored.latex,
            inputLatex: polyToLatex(parsed.poly, displayVar),
            steps: factored.steps,
            durationMs: performance.now() - t0,
          });
        } else {
          // Integer prime factorization fallback when factoring a pure integer!
          const val = Number(math.evaluate(target, scope));
          if (Number.isInteger(val) && val >= 2) {
            const pf = primeFactorize(val);
            if (pf.error) throw new Error(pf.error);
            results.push({
              line: lineNum,
              source: editorSourceLine,
              kind: 'eval',
              status: 'ok',
              text: pf.text,
              latex: pf.latex,
              steps: pf.steps,
              durationMs: performance.now() - t0,
            });
          } else {
            throw new Error('Could not factor expression. Try a polynomial like x^2 - 9 or an integer >= 2.');
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Factorization error';
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}`,
          fileId: options.fileId,
          filePath: options.filePath,
          line: lineNum,
          col: 1,
          severity: 'error',
          message,
          source: 'math',
        });
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 4d. expand(expr) or expand expr
    const expandCall = matchCommandCall(exprLine, ['expand']);
    const expandSpaceMatch = !expandCall ? exprLine.match(/^expand\s+(.+)$/i) : null;
    if ((expandCall && expandCall.args.length === 1) || expandSpaceMatch) {
      const target = (expandCall ? expandCall.args[0] : expandSpaceMatch![1]).trim();
      try {
        const parsed = parsePolynomial(math, target);
        if (!parsed) {
          throw new Error('Expand supports polynomial expressions such as (x + 2)^3 or (x - 1)*(x + 4).');
        }
        const displayVar = restoreArabicVarName(parsed.variable);
        const text = polyToText(parsed.poly, displayVar);
        const latex = polyToLatex(parsed.poly, displayVar);
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'ok',
          text,
          latex,
          inputLatex: safeToTex(target),
          steps: [
            {
              index: 1,
              level: 'major',
              ruleId: 'expand-poly',
              descriptionEn: 'Expand products and powers, then combine like terms.',
              descriptionAr: 'نفك الأقواس والقوى ثم نجمع الحدود المتشابهة.',
              beforeLatex: safeToTex(target),
              afterLatex: latex,
            },
          ],
          durationMs: performance.now() - t0,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Expand error';
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 4e. primeFactors(n)
    const pfCall = matchCommandCall(exprLine, ['primeFactors', 'primefactors']);
    if (pfCall && pfCall.args.length === 1) {
      try {
        const nVal = Number(math.evaluate(pfCall.args[0], scope));
        const pf = primeFactorize(nVal);
        if (pf.error) throw new Error(pf.error);
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'ok',
          text: pf.text,
          latex: pf.latex,
          inputLatex: `\\operatorname{primeFactors}\\left(${safeToTex(pfCall.args[0])}\\right)`,
          steps: pf.steps,
          durationMs: performance.now() - t0,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Prime factorization error';
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 4f. base(value, toBase[, fromBase])
    const baseCall = matchCommandCall(exprLine, ['base', 'convertBase', 'convertbase']);
    if (baseCall && baseCall.args.length >= 2) {
      try {
        const rawVal = baseCall.args[0].replace(/^['"]|['"]$/g, '').trim();
        const toB = Number(math.evaluate(baseCall.args[1], scope));
        const fromB = baseCall.args[2] ? Number(math.evaluate(baseCall.args[2], scope)) : 10;
        const conv = convertNumberBase(rawVal, toB, fromB);
        if (conv.error) throw new Error(conv.error);
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'ok',
          text: conv.text,
          latex: conv.latex,
          inputLatex: `(${rawVal})_{${fromB}} \\longrightarrow (\\;)_{${toB}}`,
          steps: conv.steps,
          durationMs: performance.now() - t0,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Base conversion error';
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 4g. lim(expr, var, target) / limit(expr, var, target)
    const limCall = matchCommandCall(exprLine, ['lim', 'limit']);
    if (limCall && limCall.args.length >= 3) {
      const inner = limCall.args[0];
      const variable = limCall.args[1];
      const targetRaw = limCall.args[2];
      const displayVar = restoreArabicVarName(variable);
      try {
        const target = Number(math.evaluate(targetRaw, scope));
        let leftVal: number | null = null;
        let rightVal: number | null = null;
        if (target === Infinity) {
          leftVal = evalNumericAt(inner, variable, 1e5, scope);
          rightVal = evalNumericAt(inner, variable, 1e6, scope);
        } else if (target === -Infinity) {
          leftVal = evalNumericAt(inner, variable, -1e5, scope);
          rightVal = evalNumericAt(inner, variable, -1e6, scope);
        } else {
          leftVal = evalNumericAt(inner, variable, target - 1e-6, scope);
          rightVal = evalNumericAt(inner, variable, target + 1e-6, scope);
        }
        if (leftVal === null || rightVal === null) {
          throw new Error('Could not evaluate limit numerically.');
        }
        const diff = Math.abs(leftVal - rightVal);
        if (diff > 1e-2) {
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'eval',
            status: 'ok',
            text: `Does not exist (L⁻ ≈ ${fmtNum(leftVal, 4, 'auto')}, L⁺ ≈ ${fmtNum(rightVal, 4, 'auto')})`,
            latex: `\\text{DNE}`,
            inputLatex: `\\lim_{${displayVar} \\to ${safeToTex(targetRaw)}} ${safeToTex(inner)}`,
            steps: [
              {
                index: 1,
                level: 'major',
                ruleId: 'lim-dne',
                descriptionEn: `Left-hand limit (${fmtNum(leftVal, 4, 'auto')}) and right-hand limit (${fmtNum(rightVal, 4, 'auto')}) do not match.`,
                descriptionAr: `النهاية من اليسار (${fmtNum(leftVal, 4, 'auto')}) لا تساوي النهاية من اليمين (${fmtNum(rightVal, 4, 'auto')}).`,
                beforeLatex: `\\lim_{${displayVar} \\to ${safeToTex(targetRaw)}} ${safeToTex(inner)}`,
                afterLatex: `\\text{DNE}`,
              },
            ],
            durationMs: performance.now() - t0,
          });
        } else {
          const avg = (leftVal + rightVal) / 2;
          const cleanVal = Math.abs(avg - Math.round(avg)) < 1e-4 ? Math.round(avg) : avg;
          const fmt = fmtNum(cleanVal, options.precision, options.numberFormat);
          const tex = numToLatex(cleanVal, options.precision, options.numberFormat);
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'eval',
            status: 'ok',
            text: fmt,
            latex: tex,
            inputLatex: `\\lim_{${displayVar} \\to ${safeToTex(targetRaw)}} ${safeToTex(inner)}`,
            steps: [
              {
                index: 1,
                level: 'major',
                ruleId: 'lim-sides',
                descriptionEn: `Evaluate left and right limits as ${displayVar} → ${targetRaw}: L⁻ ≈ ${fmtNum(leftVal, 6, 'auto')}, L⁺ ≈ ${fmtNum(rightVal, 6, 'auto')}.`,
                descriptionAr: `نحسب النهاية من اليسار واليمين عند اقتراب ${displayVar} من ${targetRaw}: من اليسار ≈ ${fmtNum(leftVal, 6, 'auto')} ومن اليمين ≈ ${fmtNum(rightVal, 6, 'auto')}.`,
                beforeLatex: `\\lim_{${displayVar} \\to ${safeToTex(targetRaw)}} ${safeToTex(inner)}`,
                afterLatex: tex,
              },
            ],
            durationMs: performance.now() - t0,
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Limit error';
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 4h. Symbolic sum(expr, k, a, b) and prod(expr, k, a, b)
    const seqCall = matchCommandCall(exprLine, ['sum', 'prod']);
    if (seqCall && seqCall.args.length === 4) {
      const inner = seqCall.args[0];
      const variable = seqCall.args[1];
      const start = Math.round(Number(math.evaluate(seqCall.args[2], scope)));
      const end = Math.round(Number(math.evaluate(seqCall.args[3], scope)));
      const displayVar = restoreArabicVarName(variable);
      try {
        if (!Number.isFinite(start) || !Number.isFinite(end) || end - start > 10000) {
          throw new Error('Range must be finite and have at most 10,000 terms.');
        }
        const isSum = seqCall.name === 'sum';
        let acc = isSum ? 0 : 1;
        for (let k = start; k <= end; k++) {
          const val = evalNumericAt(inner, variable, k, scope);
          if (val === null) throw new Error(`Failed evaluating term at ${displayVar} = ${k}`);
          acc = isSum ? acc + val : acc * val;
        }
        const fmt = fmtNum(acc, options.precision, options.numberFormat);
        const tex = numToLatex(acc, options.precision, options.numberFormat);
        const symOp = isSum ? '\\sum' : '\\prod';
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'ok',
          text: fmt,
          latex: tex,
          inputLatex: `${symOp}_{${displayVar}=${start}}^{${end}} ${safeToTex(inner)}`,
          steps: [
            {
              index: 1,
              level: 'major',
              ruleId: isSum ? 'symbolic-sum' : 'symbolic-prod',
              descriptionEn: `Evaluate ${isSum ? 'sum' : 'product'} for ${displayVar} from ${start} to ${end} (${end - start + 1} terms).`,
              descriptionAr: `نحسب ${isSum ? 'المجموع' : 'الجداء'} للمتغير ${displayVar} من ${start} إلى ${end} (${end - start + 1} حدود).`,
              beforeLatex: `${symOp}_{${displayVar}=${start}}^{${end}} ${safeToTex(inner)}`,
              afterLatex: tex,
            },
          ],
          durationMs: performance.now() - t0,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Series error';
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 5. simplify(expr)
    const simpCall = matchCommandCall(exprLine, ['simplify']);
    if (simpCall && simpCall.args.length === 1) {
      const inner = simpCall.args[0].trim();
      try {
        const simplified = math.simplify(inner);
        const text = restoreArabicVars(simplified.toString());
        const latex = safeToTex(text);
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'ok',
          text,
          latex,
          inputLatex: safeToTex(inner),
          steps: [
            {
              index: 1,
              level: 'major',
              ruleId: 'simplify',
              descriptionEn: 'Combine like terms and simplify algebraic structure.',
              descriptionAr: 'نجمع الحدود المتشابهة ونبسّط التعبير الجبري.',
              beforeLatex: safeToTex(inner),
              afterLatex: latex,
            },
          ],
          durationMs: performance.now() - t0,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Simplify error';
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'eval',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 6. Equation vs assignment check
    // `=` inside a text literal (e.g. Base64 "aGVsbG8=") is not an equation sign.
    const eqMasked = exprLine.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, (m) => '_'.repeat(m.length));
    const singleEqCount = (eqMasked.match(/(?<![:<>=!])=(?![=])/g) ?? []).length;
    if (singleEqCount === 1) {
      const eqPos = eqMasked.search(/(?<![<>=!])=(?![=])/);
      const lhsRaw = exprLine.slice(0, eqPos);
      const rhsRaw = exprLine.slice(eqPos + 1);
      const lhs = lhsRaw.trim();
      const rhs = rhsRaw.trim();

      const isVarAssign = /^[A-Za-z_][A-Za-z0-9_]*$/.test(lhs);
      const isFnAssign = /^[A-Za-z_][A-Za-z0-9_]*\s*\([A-Za-z0-9_,\s]+\)$/.test(lhs);
      const isPropertyAssign = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*|\[\s*['\"][^'\"]+['\"]\s*\])$/.test(lhs);
      const isIndexedAssign = /^[A-Za-z_][A-Za-z0-9_]*(?:\s*\[[^\]]+\])+$/ .test(lhs);
      const parsedSequenceLhs = parseSubscriptedName(lhs);
      const isSequenceAssign = Boolean(parsedSequenceLhs && !RESERVED_SUBSCRIPT_SYMBOLS.has(lhs));

      if (isVarAssign || isPropertyAssign || isIndexedAssign || isSequenceAssign) {
        const freeRhsSymbols = isFnAssign ? [] : collectFreeExpressionIdentifiers([rhs.includes('{') ? rhs.replace(/([{,]\s*)[A-Za-z_]\w*\s*:/g, '$1"key":') : rhs], scope);
        if (freeRhsSymbols.length > 0) {
          const symbolic = simplifySymbolicExpression(rhs, scope);
          const warning = `Undefined variable(s): ${freeRhsSymbols.join(', ')}. Assignment was not evaluated or bound; define these variables first.`;
          diagnostics.push({
            id: `${options.fileId}-L${lineNum}-symbolic-assignment`, fileId: options.fileId, filePath: options.filePath,
            line: lineNum, col: 1, severity: 'warning', message: warning, source: 'unresolved-symbol',
          });
          results.push({
            line: lineNum, source: editorSourceLine, kind: 'assignment', status: 'unresolved',
            text: `${lhs} = ${symbolic.text}`, latex: `${safeToTex(lhs)} = ${symbolic.latex}`,
            inputLatex: safeToTex(displayExprLine), warning, unresolvedVars: freeRhsSymbols,
            durationMs: performance.now() - t0,
          });
          return;
        }
      }

      if (!isVarAssign && !isFnAssign && !isPropertyAssign && !isIndexedAssign && !isSequenceAssign) {
        // Treat as equation to solve!
        const solved = solveEquation(exprLine, scope, options.precision, options.numberFormat);
        if (solved.error) {
          diagnostics.push({
            id: `${options.fileId}-L${lineNum}`,
            fileId: options.fileId,
            filePath: options.filePath,
            line: lineNum,
            col: 1,
            severity: 'error',
            message: solved.error,
            source: 'math',
          });
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'equation',
            status: 'error',
            error: solved.error,
            durationMs: performance.now() - t0,
          });
        } else {
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'equation',
            status: 'ok',
            text: solved.text,
            latex: solved.latex,
            inputLatex: safeToTex(exprLine),
            steps: solved.steps,
            durationMs: performance.now() - t0,
          });
        }
        return;
      }

      // Variable or function assignment evaluated only when its RHS symbols are bound.
      try {
        let value: unknown;

        const sequenceAssignment = assignSequenceSubscript(lhs, rhs, scope);
        if (sequenceAssignment.handled) {
          value = sequenceAssignment.value;
          const formattedItem = formatEvalValue(value, options.precision, options.numberFormat);
          const sequenceValue = formatEvalValue(scope[sequenceAssignment.base!], options.precision, options.numberFormat);
          const displayName = `${sequenceAssignment.base}_${sequenceAssignment.index}`;
          varMap.set(sequenceAssignment.base!, {
            name: sequenceAssignment.base!,
            displayName: restoreArabicVarName(sequenceAssignment.base!),
            kind: 'vector',
            valueText: sequenceValue.text,
            definedAtLine: lineNum,
            usedBy: [],
          });
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'assignment',
            status: 'ok',
            text: `${displayName} = ${formattedItem.text}`,
            latex: `${safeToTex(displayName)} = ${formattedItem.latex}`,
            inputLatex: safeToTex(displayExprLine),
            chartValues: extractNumericArray(scope[sequenceAssignment.base!]),
            steps: buildGenericStepsSafely(rhs, safeToTex(rhs), formattedItem.text, formattedItem.latex, scope),
            durationMs: performance.now() - t0,
          });
          return;
        }

        if (isFnAssign) {
          value = math.evaluate(exprLine, scope);
        } else {
          value = evaluateScriptExpression(exprLine, scope);
        }
        if (isPropertyAssign || isIndexedAssign) {
          const formatted = formatEvalValue(value, options.precision, options.numberFormat);
          const rootName = lhs.match(/^([A-Za-z_][A-Za-z0-9_]*)/)?.[1];
          if (rootName && Object.prototype.hasOwnProperty.call(scope, rootName)) {
            const rootFormatted = formatEvalValue(scope[rootName], options.precision, options.numberFormat);
            const previous = varMap.get(rootName);
            const rootItems = asNativeSequence(scope[rootName]);
            varMap.set(rootName, {
              name: rootName,
              displayName: restoreArabicVarName(rootName),
              kind: previous?.kind ?? (rootItems ? (rootItems.some((item) => Array.isArray(item)) ? 'matrix' : 'vector') : 'symbolic'),
              valueText: rootFormatted.text,
              definedAtLine: previous?.definedAtLine ?? lineNum,
              usedBy: previous?.usedBy ?? [],
            });
          }
          results.push({
            line: lineNum, source: editorSourceLine, kind: 'assignment', status: 'ok',
            text: `${lhs} = ${formatted.text}`,
            latex: `${safeToTex(lhs)} = ${formatted.latex}`,
            inputLatex: safeToTex(displayExprLine),
            durationMs: performance.now() - t0,
          });
          return;
        }
        if (isFnAssign) {
          const fnName = lhs.split('(')[0].trim();
          varMap.set(fnName, {
            name: fnName,
            displayName: restoreArabicVarName(fnName),
            kind: 'function',
            valueText: restoreArabicVars(exprLine),
            definedAtLine: lineNum,
            usedBy: [],
          });
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'function',
            status: 'ok',
            text: `Defined ${restoreArabicVars(lhs)}`,
            latex: `${safeToTex(lhs)} = ${safeToTex(rhs)}`,
            inputLatex: `${safeToTex(lhs)} = ${safeToTex(rhs)}`,
            durationMs: performance.now() - t0,
          });
        } else {
          const formatted = formatEvalValue(value, options.precision, options.numberFormat);
          const isUnit = Boolean(formatted.unit);
          const isMatrix = Boolean(value && typeof value === 'object' && (value as { isMatrix?: boolean }).isMatrix);
          const isRange = rhs.includes(':');
          const numVal = formatted.numericValue;
          const abs = numVal !== undefined ? Math.abs(numVal) : 10;
          const sliderMax = abs <= 5 ? 10 : Math.ceil(abs * 2);
          const sliderMin = numVal !== undefined && numVal < 0 ? -sliderMax : 0;

          varMap.set(lhs, {
            name: lhs,
            displayName: restoreArabicVarName(lhs),
            kind: isMatrix ? 'matrix' : isUnit ? 'unit' : isRange ? 'range' : 'number',
            valueText: formatted.text,
            numericValue: numVal,
            unit: formatted.unit,
            definedAtLine: lineNum,
            slider: numVal !== undefined ? { min: sliderMin, max: sliderMax, step: Math.abs(numVal) < 2 && numVal !== 0 ? 0.1 : 0.5 } : undefined,
            usedBy: [],
          });

          const inputTex = safeToTex(displayExprLine);
          const outTex = `${wrapArabicVarTex(restoreArabicVarName(lhs))} = ${formatted.latex}`;
          const steps = buildGenericStepsSafely(rhs, safeToTex(rhs), formatted.text, formatted.latex, scope);
          results.push({
            line: lineNum,
            source: editorSourceLine,
            kind: 'assignment',
            status: 'ok',
            text: formatted.text,
            latex: outTex,
            inputLatex: inputTex,
            unit: formatted.unit,
            chartValues: extractNumericArray(value),
            steps,
            durationMs: performance.now() - t0,
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Evaluation error';
        diagnostics.push({
          id: `${options.fileId}-L${lineNum}`,
          fileId: options.fileId,
          filePath: options.filePath,
          line: lineNum,
          col: 1,
          severity: 'error',
          message,
          source: 'math',
        });
        results.push({
          line: lineNum,
          source: editorSourceLine,
          kind: 'assignment',
          status: 'error',
          error: message,
          durationMs: performance.now() - t0,
        });
      }
      return;
    }

    // 7. Standard expression evaluation. Unbound identifiers are retained as
    // symbols; no implicit numeric value is ever injected.
    const freeSymbols = collectFreeExpressionIdentifiers([exprLine], scope);
    if (freeSymbols.length > 0) {
      const symbolic = simplifySymbolicExpression(exprLine, scope);
      const warning = `Unbound variable(s): ${freeSymbols.join(', ')}. The expression remains symbolic; define the variable(s) to obtain a numeric result.`;
      diagnostics.push({
        id: `${options.fileId}-L${lineNum}-symbolic`, fileId: options.fileId, filePath: options.filePath,
        line: lineNum, col: 1, severity: 'warning', message: warning, source: 'unresolved-symbol',
      });
      results.push({
        line: lineNum, source: editorSourceLine, kind: 'eval', status: 'unresolved',
        text: symbolic.text, latex: symbolic.latex, inputLatex: safeToTex(displayExprLine),
        warning, unresolvedVars: freeSymbols, durationMs: performance.now() - t0,
      });
      return;
    }

    try {
      const value = evaluateScriptExpression(exprLine, scope);
      const formatted = formatEvalValue(value, options.precision, options.numberFormat);
      const inTex = safeToTex(displayExprLine);
      const steps = buildGenericStepsSafely(exprLine, inTex, formatted.text, formatted.latex, scope);
      results.push({
        line: lineNum,
        source: editorSourceLine,
        kind: 'eval',
        status: 'ok',
        text: formatted.text,
        latex: formatted.latex,
        inputLatex: inTex,
        unit: formatted.unit,
        chartValues: extractNumericArray(value),
        steps,
        durationMs: performance.now() - t0,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Syntax error';
      diagnostics.push({
        id: `${options.fileId}-L${lineNum}`,
        fileId: options.fileId,
        filePath: options.filePath,
        line: lineNum,
        col: 1,
        severity: 'error',
        message,
        source: 'math',
      });
      results.push({
        line: lineNum,
        source: editorSourceLine,
        kind: 'eval',
        status: 'error',
        error: message,
        durationMs: performance.now() - t0,
      });
    }
  });

  // Populate usedBy references
  for (const info of varMap.values()) {
    const used: number[] = [];
    for (const [lNum, tokens] of lineTokens.entries()) {
      if (lNum !== info.definedAtLine && tokens.includes(info.name)) {
        used.push(lNum);
      }
    }
    info.usedBy = used;
  }

  // A loop can execute a source line many times. Keep one inline result per
  // editor line (the final iteration's result), so decorations remain stable.
  const finalResultsByLine = new Map<number, EvalLineResult>();
  results.forEach((result) => finalResultsByLine.set(result.line, result));
  const traceByLine = new Map<number, ExecutionTraceEntry[]>();
  preparedProgram.executionTrace.forEach((entry) => {
    const current = traceByLine.get(entry.controlLine) ?? [];
    current.push(entry);
    traceByLine.set(entry.controlLine, current);
  });
  const sourceLines = content.split('\n');
  traceByLine.forEach((entries, line) => {
    const loopEntries = entries.filter((entry) => entry.kind !== 'if');
    const last = entries[entries.length - 1];
    const finalState = last.variables.slice(0, 5).map((item) => `${item.name}=${item.value}`).join(', ') || 'no tracked variables';
    const summaryText = loopEntries.length > 0
      ? `${last.iteration} iteration(s) · final ${finalState}`
      : `Condition: ${last.branch === 'if' ? 'true' : 'false'} · ${last.branch === 'if' ? 'if' : 'else'} branch · final ${finalState}`;
    const row: EvalLineResult = {
      line,
      source: sourceLines[line - 1]?.trim() || `${last.kind} { ... }`,
      kind: 'eval',
      status: 'ok',
      text: summaryText,
      executionTrace: entries,
      durationMs: 0,
    };
    finalResultsByLine.set(line, row);
  });
  const traceResults = Array.from(finalResultsByLine.values()).sort((a, b) => a.line - b.line);
  const finalDiagnostics = Array.from(new Map(diagnostics.map((item) => [item.id, item])).values());

  return {
    results: traceResults,
    variables: Array.from(varMap.values()),
    plots,
    geometry2d,
    geometry3d,
    diagnostics: finalDiagnostics,
    scope,
    durationMs: Math.round((performance.now() - startTotal) * 10) / 10,
  };
}

export function samplePlotCurve(
  spec: PlotSpec,
  scope: Record<string, unknown>,
  samples = 240
): { points: { x: number; y: number | null }[]; roots: { x: number; y: number }[]; minY: number; maxY: number } {
  const { normalized } = normalizeArabicMath(spec.expression);
  const points: { x: number; y: number | null }[] = [];
  const roots: { x: number; y: number }[] = [];
  const dx = (spec.max - spec.min) / samples;

  let minY = Infinity;
  let maxY = -Infinity;
  let prevX: number | null = null;
  let prevY: number | null = null;

  for (let i = 0; i <= samples; i++) {
    const x = spec.min + i * dx;
    const y = evalNumericAt(normalized, spec.variable, x, scope);
    if (y !== null && Math.abs(y) < 1e6) {
      points.push({ x, y });
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (prevX !== null && prevY !== null && prevY * y <= 0 && Math.abs(prevY - y) < 50) {
        const rootX = prevY === y ? x : prevX - (prevY * (x - prevX)) / (y - prevY);
        if (!roots.some((r) => Math.abs(r.x - rootX) < dx * 2)) {
          roots.push({ x: rootX, y: 0 });
        }
      }
      prevX = x;
      prevY = y;
    } else {
      points.push({ x, y: null });
      prevX = null;
      prevY = null;
    }
  }

  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    minY = -5;
    maxY = 5;
  } else if (Math.abs(maxY - minY) < 1e-6) {
    minY -= 2;
    maxY += 2;
  }

  return { points, roots, minY, maxY };
}

export function evaluateSingleCommand(
  rawInput: string,
  options: Omit<EvalOptions, 'fileId' | 'filePath'>,
  existingScope: Record<string, unknown> = {}
): { text: string; latex?: string; error?: string; steps?: Step[]; plot?: PlotSpec } {
  const res = evaluateWorksheet(rawInput, {
    ...options,
    fileId: 'console',
    filePath: 'console',
  });
  const first = res.results[0];
  if (!first) return { text: '' };
  if (first.status === 'error') {
    // Retry using existing workspace scope so console can reference worksheet variables
    try {
      const { normalized } = normalizeArabicMath(rawInput);
      const val = math.evaluate(normalized, { ...existingScope });
      const fmt = formatEvalValue(val, options.precision, options.numberFormat);
      return { text: fmt.text, latex: fmt.latex };
    } catch {
      return { text: '', error: first.error };
    }
  }
  return {
    text: first.text ?? '',
    latex: first.latex,
    steps: first.steps,
    plot: first.plot,
  };
}
