import { create, all, type MathNode } from 'mathjs';

/**
 * Evaluate an equation over data lists, for the Data Lab (plots and table columns).
 *
 *   y = X[i]^2      → indexed access, zero-based like the MS language (`i` runs 0..N-1)
 *   y = X + 1       → element-wise over every list used without an index
 *   Y = sin(X)*2
 *   x^2 + 1         → unknown single variable is swept over a range (default -6..6)
 *
 * It is deliberately independent of the worksheet engine so thousands of points
 * evaluate in milliseconds (the expression is compiled once).
 */
const m = create(all, { number: 'number' });

export interface SeriesResult {
  /** Left-hand name when the input was `name = expression`. */
  name: string;
  values: number[];
  /** Present when an unknown variable was swept (e.g. `x`). */
  xName?: string;
  xValues?: number[];
  /** The zero-based index variable (usually `i`) when the expression used one. */
  indexName?: string;
  /** Lists the equation read from (in first-use order). */
  usedVectors: string[];
}

export interface SeriesOptions {
  angleMode?: 'rad' | 'deg';
  range?: [number, number];
  points?: number;
}

const IDENT = /^[A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A]*$/;

function normalize(raw: string): { name: string; expr: string } {
  const text = raw.trim().replace(/²/g, '^2').replace(/³/g, '^3').replace(/×/g, '*').replace(/÷/g, '/').replace(/·/g, '*');
  const lhs = text.match(/^([A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A]*)\s*=(?!=)\s*([\s\S]+)$/);
  return lhs ? { name: lhs[1], expr: lhs[2].trim() } : { name: 'f', expr: text };
}

/** Numeric constants only (pi, e, Infinity…). Units such as `W` or `cm` are NOT constants here: an unknown name must be reported as undefined. */
const isConstant = (name: string): boolean => {
  try { const v = m.evaluate(name); return typeof v === 'number' || (!!v && typeof v === 'object' && (v as { isComplex?: boolean }).isComplex === true); } catch { return false; }
};

export function evalSeries(
  raw: string,
  vectors: Record<string, number[]>,
  scalars: Record<string, number> = {},
  options: SeriesOptions = {},
): SeriesResult {
  const { name, expr } = normalize(raw);
  if (!expr) throw new Error('Empty expression.');
  let root: MathNode = m.parse(expr);

  // X[i] → __at(X, i): zero-based element access on known lists.
  root = root.transform((node: MathNode) => {
    const n = node as MathNode & { object?: MathNode & { name?: string }; index?: { dimensions: MathNode[] } };
    if (n.type === 'AccessorNode' && n.object?.type === 'SymbolNode' && n.object.name && vectors[n.object.name] && n.index?.dimensions.length === 1) {
      return new m.FunctionNode(new m.SymbolNode('__at'), [n.object, n.index.dimensions[0]]);
    }
    return node;
  });

  const elementwise = new Set<string>();
  const indexedVectors = new Set<string>();
  const unresolved = new Set<string>();
  const indexCandidates = new Set<string>();
  root.traverse((node: MathNode, path: string | null, parent: MathNode | null) => {
    if (node.type !== 'SymbolNode') return;
    const sym = (node as MathNode & { name: string }).name;
    if (parent?.type === 'FunctionNode' && path === 'fn') return;
    const inAt = parent?.type === 'FunctionNode' && (parent as MathNode & { fn: { name: string } }).fn.name === '__at';
    if (inAt && path === 'args[0]') { indexedVectors.add(sym); return; }
    if (vectors[sym]) { elementwise.add(sym); return; }
    if (sym in scalars) return;
    // A bare name in an index position (X[i], X[k-1]) is the index variable, even when mathjs also knows it (i = √−1).
    if (inAt && path === 'args[1]') { indexCandidates.add(sym); unresolved.add(sym); return; }
    if (isConstant(sym)) return;
    unresolved.add(sym);
  });

  // Any unresolved symbol that appears inside an index position is the index variable.
  const indexName = indexCandidates.size ? [...indexCandidates][0] : undefined;
  if (indexCandidates.size > 1) throw new Error(`More than one index variable: ${[...indexCandidates].join(', ')}.`);
  if (indexName) unresolved.delete(indexName);
  // `i` is accepted as the index even when only used element-wise (y = X*i).
  if (!indexName && unresolved.has('i') && (elementwise.size || indexedVectors.size)) unresolved.delete('i');
  const usesLooseIndex = !indexName && !unresolved.has('i') && /\bi\b/.test(expr) && (elementwise.size || indexedVectors.size) ? 'i' : undefined;
  const idx = indexName ?? usesLooseIndex;

  const used = [...elementwise, ...indexedVectors];
  let n: number;
  let xName: string | undefined;
  let xValues: number[] | undefined;
  if (used.length) {
    const lengths = used.map((v) => vectors[v].length);
    n = Math.min(...lengths);
    if (Math.max(...lengths) !== n) throw new Error(`Lists have different lengths: ${used.map((v) => `${v}(${vectors[v].length})`).join(', ')}.`);
    if (unresolved.size) throw new Error(`Undefined: ${[...unresolved].join(', ')}.`);
  } else {
    if (unresolved.size === 0) throw new Error('The expression uses no list; define a list such as X = [1,2,3] first.');
    if (unresolved.size > 1) throw new Error(`Undefined: ${[...unresolved].join(', ')}.`);
    xName = [...unresolved][0];
    const [lo, hi] = options.range ?? [-6, 6];
    n = Math.max(2, options.points ?? 101);
    xValues = Array.from({ length: n }, (_, k) => lo + ((hi - lo) * k) / (n - 1));
  }

  const code = root.compile();
  const deg = options.angleMode === 'deg';
  const rad = (v: number) => (deg ? (v * Math.PI) / 180 : v);
  const base: Record<string, unknown> = {
    ...scalars,
    __at: (list: number[], index: number) => {
      const k = Math.round(Number(index));
      return Number.isInteger(k) && k >= 0 && k < list.length ? list[k] : NaN;
    },
    ...(deg ? { sin: (v: number) => Math.sin(rad(v)), cos: (v: number) => Math.cos(rad(v)), tan: (v: number) => Math.tan(rad(v)) } : {}),
  };
  for (const v of indexedVectors) base[v] = vectors[v];

  const values: number[] = new Array(n);
  const scope: Record<string, unknown> = { ...base };
  for (let k = 0; k < n; k++) {
    for (const v of elementwise) scope[v] = vectors[v][k];
    if (idx) scope[idx] = k;
    if (xName && xValues) scope[xName] = xValues[k];
    let out: unknown = code.evaluate(scope);
    if (out && typeof out === 'object' && typeof (out as { toArray?: () => unknown }).toArray === 'function') out = (out as { toArray: () => unknown }).toArray();
    while (Array.isArray(out) && out.length === 1) out = out[0];
    if (out && typeof out === 'object' && 're' in (out as object)) out = (out as { re: number }).re;
    values[k] = typeof out === 'number' ? out : typeof out === 'boolean' ? Number(out) : NaN;
  }
  return { name, values, xName, xValues, indexName: idx, usedVectors: used };
}

/** Variable names that can be used inside an equation (identifier-safe list names only). */
export const usableNames = (vectors: Record<string, number[]>): Record<string, number[]> =>
  Object.fromEntries(Object.entries(vectors).filter(([k]) => IDENT.test(k)));

export const sanitizeIdentifier = (label: string): string => {
  const s = label.replace(/[^A-Za-z0-9_\u0621-\u064A]+/g, '_').replace(/^_+|_+$/g, '');
  return IDENT.test(s) ? s : `c_${s || 'col'}`;
};
