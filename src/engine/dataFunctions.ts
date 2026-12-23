/**
 * Extended worksheet functions: machine learning, statistics, economics,
 * text, classical/modern cryptography and CSV helpers.
 *
 * Design rules (see MATH_STUDIO_EXTENDED_CAPABILITIES_SPEC):
 *  - Open data: nothing here clips ranges or truncates rows. Ranges always come
 *    from the data itself.
 *  - Invalid input throws an explicit error instead of silently clamping.
 *  - Classical ciphers are educational only and are labelled as such.
 */

import { blake3 as nobleBlake3 } from '@noble/hashes/blake3.js';
import { gcm } from '@noble/ciphers/aes.js';

export const maxOf = (a: ArrayLike<number>): number => { let m = -Infinity; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; };
export const minOf = (a: ArrayLike<number>): number => { let m = Infinity; for (let i = 0; i < a.length; i++) if (a[i] < m) m = a[i]; return m; };

type Num = number;
type Dict = Record<string, unknown>;

// ───────────────────────────── helpers ─────────────────────────────

const unwrap = (x: unknown): unknown => {
  if (x && typeof x === 'object' && typeof (x as { toArray?: () => unknown }).toArray === 'function') {
    return (x as { toArray: () => unknown }).toArray();
  }
  return x;
};

const toNum = (x: unknown, what = 'value'): Num => {
  const v = unwrap(x);
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v && typeof v === 'object' && typeof (v as { valueOf?: () => unknown }).valueOf === 'function') {
    const p = (v as { valueOf: () => unknown }).valueOf();
    if (typeof p === 'number') return p;
  }
  throw new Error(`Expected a number for ${what}, received ${String(v)}.`);
};

/** Flat numeric vector; NaN is allowed through only when `allowNaN`. */
const vec = (x: unknown, what = 'data', allowNaN = false): Num[] => {
  const v = unwrap(x);
  if (!Array.isArray(v)) return [toNum(v, what)];
  const flat: unknown[] = [];
  const walk = (a: unknown) => (Array.isArray(a) ? a.forEach(walk) : flat.push(unwrap(a)));
  v.forEach(walk);
  const out = flat.map((e) => (e === null || e === undefined ? NaN : toNum(e, what)));
  if (!allowNaN && out.some((n) => Number.isNaN(n))) throw new Error(`${what} contains missing values (NaN). Use dropna() or fillna() first.`);
  return out;
};

const mat = (x: unknown, what = 'matrix'): Num[][] => {
  const v = unwrap(x);
  if (!Array.isArray(v)) throw new Error(`${what} must be a list or matrix.`);
  return v.map((row) => (Array.isArray(unwrap(row)) ? vec(row, what) : [toNum(row, what)]));
};

/** Apply f to a scalar or element-wise over (nested) arrays. */
const mapDeep = (x: unknown, f: (n: Num) => Num): unknown => {
  const v = unwrap(x);
  if (Array.isArray(v)) return v.map((e) => mapDeep(e, f));
  return f(toNum(v));
};

const sum = (a: Num[]) => a.reduce((s, v) => s + v, 0);
const meanOf = (a: Num[]) => {
  if (!a.length) throw new Error('At least one value is required.');
  return sum(a) / a.length;
};
const sameLength = (a: Num[], b: Num[], fn: string) => {
  if (a.length !== b.length) throw new Error(`${fn}: both inputs must have the same length (${a.length} vs ${b.length}).`);
};

const mulberry32 = (seed: number) => {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
};

// ───────────────────────────── ML / AI ─────────────────────────────

const sigmoid = (x: unknown) => mapDeep(x, (n) => 1 / (1 + Math.exp(-n)));
const relu = (x: unknown) => mapDeep(x, (n) => Math.max(0, n));
const leaky_relu = (x: unknown, alpha: unknown = 0.01) => { const a = toNum(alpha); return mapDeep(x, (n) => (n >= 0 ? n : a * n)); };
const elu = (x: unknown, alpha: unknown = 1) => { const a = toNum(alpha); return mapDeep(x, (n) => (n >= 0 ? n : a * (Math.exp(n) - 1))); };
const gelu = (x: unknown) => mapDeep(x, (n) => 0.5 * n * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (n + 0.044715 * n ** 3))));
const softmax = (x: unknown) => {
  const v = vec(x, 'softmax input');
  const m = maxOf(v); // subtract max for numerical stability
  const e = v.map((n) => Math.exp(n - m));
  const s = sum(e);
  return e.map((n) => n / s);
};

const pair = (a: unknown, b: unknown, fn: string) => {
  const y = vec(a, `${fn} actual`);
  const p = vec(b, `${fn} predicted`);
  sameLength(y, p, fn);
  return [y, p] as const;
};
const mse = (a: unknown, b: unknown) => { const [y, p] = pair(a, b, 'mse'); return meanOf(y.map((v, i) => (v - p[i]) ** 2)); };
const mae = (a: unknown, b: unknown) => { const [y, p] = pair(a, b, 'mae'); return meanOf(y.map((v, i) => Math.abs(v - p[i]))); };
const huber = (a: unknown, b: unknown, delta: unknown = 1) => {
  const d = toNum(delta, 'delta');
  const [y, p] = pair(a, b, 'huber');
  return meanOf(y.map((v, i) => { const r = Math.abs(v - p[i]); return r <= d ? 0.5 * r * r : d * (r - 0.5 * d); }));
};
const EPS = 1e-12;
const bce = (a: unknown, b: unknown) => {
  const [y, p] = pair(a, b, 'bce');
  return -meanOf(y.map((v, i) => v * Math.log(Math.min(1 - EPS, Math.max(EPS, p[i]))) + (1 - v) * Math.log(Math.min(1 - EPS, Math.max(EPS, 1 - p[i])))));
};
/** Categorical cross-entropy for one-hot target vector(s) and probabilities. */
const cross_entropy = (a: unknown, b: unknown) => {
  const ua = unwrap(a), ub = unwrap(b);
  if (Array.isArray(ua) && Array.isArray(ua[0])) {
    const Y = mat(ua), P = mat(ub);
    sameLength(Y.flat(), P.flat(), 'cross_entropy');
    return meanOf(Y.map((row, i) => -sum(row.map((v, j) => v * Math.log(Math.max(EPS, P[i][j]))))));
  }
  const [y, p] = pair(a, b, 'cross_entropy');
  return -sum(y.map((v, i) => v * Math.log(Math.max(EPS, p[i]))));
};

const normalize = (x: unknown) => {
  const v = vec(x, 'normalize input');
  const lo = minOf(v), hi = maxOf(v);
  if (hi === lo) throw new Error('normalize: all values are equal (zero range).');
  return v.map((n) => (n - lo) / (hi - lo));
};
const standardize = (x: unknown) => {
  const v = vec(x, 'standardize input');
  const m = meanOf(v);
  const sd = Math.sqrt(meanOf(v.map((n) => (n - m) ** 2)));
  if (sd === 0) throw new Error('standardize: standard deviation is zero.');
  return v.map((n) => (n - m) / sd);
};

const train_test_split = (data: unknown, ratio: unknown = 0.8, seed?: unknown) => {
  const arr = unwrap(data);
  if (!Array.isArray(arr)) throw new Error('train_test_split expects a list.');
  const r = toNum(ratio, 'ratio');
  if (!(r > 0 && r < 1)) throw new Error('train_test_split: ratio must be between 0 and 1.');
  const idx = arr.map((_, i) => i);
  if (seed !== undefined && seed !== null) {
    const rnd = mulberry32(toNum(seed, 'seed'));
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  }
  const cut = Math.round(arr.length * r);
  return [idx.slice(0, cut).map((i) => arr[i]), idx.slice(cut).map((i) => arr[i])];
};

const labelsOf = (a: Num[], b: Num[]) => [...new Set([...a, ...b])].sort((x, y) => x - y);
const confusion_matrix = (actual: unknown, predicted: unknown) => {
  const [y, p] = pair(actual, predicted, 'confusion_matrix');
  const labels = labelsOf(y, p);
  const index = new Map(labels.map((l, i) => [l, i]));
  const m = labels.map(() => labels.map(() => 0));
  y.forEach((v, i) => { m[index.get(v)!][index.get(p[i])!] += 1; });
  return m; // rows = actual, columns = predicted, labels sorted ascending
};
const accuracy = (a: unknown, b: unknown) => { const [y, p] = pair(a, b, 'accuracy'); return y.filter((v, i) => v === p[i]).length / y.length; };
const counts = (a: unknown, b: unknown, positive: unknown, fn: string) => {
  const [y, p] = pair(a, b, fn);
  const pos = toNum(positive, 'positive label');
  let tp = 0, fp = 0, fn_ = 0;
  y.forEach((v, i) => { if (p[i] === pos && v === pos) tp++; else if (p[i] === pos) fp++; else if (v === pos) fn_++; });
  return { tp, fp, fn: fn_ };
};
const precision = (a: unknown, b: unknown, positive: unknown = 1) => { const c = counts(a, b, positive, 'precision'); return c.tp + c.fp === 0 ? 0 : c.tp / (c.tp + c.fp); };
const recall = (a: unknown, b: unknown, positive: unknown = 1) => { const c = counts(a, b, positive, 'recall'); return c.tp + c.fn === 0 ? 0 : c.tp / (c.tp + c.fn); };
const f1 = (a: unknown, b: unknown, positive: unknown = 1) => {
  const p = precision(a, b, positive), r = recall(a, b, positive);
  return p + r === 0 ? 0 : (2 * p * r) / (p + r);
};

const olsCore = (xs: Num[], ys: Num[], ridge = 0) => {
  sameLength(xs, ys, 'linear_fit');
  const n = xs.length;
  if (n < 2) throw new Error('At least two points are required to fit a line.');
  const mx = meanOf(xs), my = meanOf(ys);
  const sxx = sum(xs.map((x) => (x - mx) ** 2));
  const sxy = sum(xs.map((x, i) => (x - mx) * (ys[i] - my)));
  if (sxx + ridge === 0) throw new Error('linear_fit: x values are all equal.');
  const slope = sxy / (sxx + ridge);
  const intercept = my - slope * mx;
  const pred = xs.map((x) => slope * x + intercept);
  const ssRes = sum(ys.map((y, i) => (y - pred[i]) ** 2));
  const ssTot = sum(ys.map((y) => (y - my) ** 2));
  return { slope, intercept, r2: ssTot === 0 ? 1 : 1 - ssRes / ssTot, n, ssRes, sxx };
};
const linear_fit = (x: unknown, y: unknown) => { const f = olsCore(vec(x, 'x'), vec(y, 'y')); return { slope: f.slope, intercept: f.intercept, r2: f.r2 }; };
const ridge_fit = (x: unknown, y: unknown, lambda: unknown = 1) => {
  const f = olsCore(vec(x, 'x'), vec(y, 'y'), toNum(lambda, 'lambda'));
  return { slope: f.slope, intercept: f.intercept, r2: f.r2, lambda: toNum(lambda) };
};
const ols_summary = (x: unknown, y: unknown) => {
  const f = olsCore(vec(x, 'x'), vec(y, 'y'));
  const dof = f.n - 2;
  const s2 = dof > 0 ? f.ssRes / dof : NaN;
  const seSlope = Math.sqrt(s2 / f.sxx);
  return { n: f.n, slope: f.slope, intercept: f.intercept, r2: f.r2, std_error_slope: seSlope, t_slope: f.slope / seSlope, residual_std: Math.sqrt(s2) };
};

const kmeans = (points: unknown, k: unknown, iterations: unknown = 100, seed: unknown = 1) => {
  const raw = unwrap(points);
  const P = Array.isArray(raw) && Array.isArray(unwrap(raw[0])) ? mat(raw, 'points') : vec(raw, 'points').map((v) => [v]);
  const K = Math.floor(toNum(k, 'k'));
  if (K < 1 || K > P.length) throw new Error(`kmeans: k must be between 1 and the number of points (${P.length}).`);
  const rnd = mulberry32(toNum(seed, 'seed'));
  const d2 = (a: Num[], b: Num[]) => sum(a.map((v, i) => (v - b[i]) ** 2));
  // k-means++ seeding (deterministic for a given seed)
  const centroids: Num[][] = [P[Math.floor(rnd() * P.length)].slice()];
  while (centroids.length < K) {
    const dist = P.map((p) => minOf(centroids.map((c) => d2(p, c))));
    const total = sum(dist);
    let r = rnd() * total, pick = 0;
    for (; pick < dist.length - 1; pick++) { r -= dist[pick]; if (r <= 0) break; }
    centroids.push(P[pick].slice());
  }
  let labels = new Array(P.length).fill(0);
  const maxIt = Math.floor(toNum(iterations, 'iterations'));
  for (let it = 0; it < maxIt; it++) {
    const next = P.map((p) => { let best = 0, bd = Infinity; centroids.forEach((c, i) => { const d = d2(p, c); if (d < bd) { bd = d; best = i; } }); return best; });
    const changed = next.some((l, i) => l !== labels[i]);
    labels = next;
    centroids.forEach((_, ci) => {
      const members = P.filter((_, i) => labels[i] === ci);
      if (members.length) centroids[ci] = members[0].map((_, dim) => meanOf(members.map((m) => m[dim])));
    });
    if (!changed && it > 0) break;
  }
  const inertia = sum(P.map((p, i) => d2(p, centroids[labels[i]])));
  return { centroids: centroids.map((c) => (c.length === 1 ? c[0] : c)), labels, inertia };
};

/** Gradient-descent trace for y = w*x + b: returns the epoch and loss series. */
const training_trace = (x: unknown, y: unknown, lr: unknown = 0.01, epochs: unknown = 100) => {
  const xs = vec(x, 'x'), ys = vec(y, 'y');
  sameLength(xs, ys, 'training_trace');
  const rate = toNum(lr, 'learning rate');
  const E = Math.floor(toNum(epochs, 'epochs'));
  let w = 0, b = 0;
  const epoch: number[] = [], loss: number[] = [];
  for (let e = 1; e <= E; e++) {
    const pred = xs.map((v) => w * v + b);
    const err = pred.map((p, i) => p - ys[i]);
    loss.push(meanOf(err.map((r) => r * r)));
    epoch.push(e);
    w -= rate * (2 / xs.length) * sum(err.map((r, i) => r * xs[i]));
    b -= rate * (2 / xs.length) * sum(err);
    if (!Number.isFinite(w) || !Number.isFinite(b)) throw new Error('training_trace diverged: lower the learning rate.');
  }
  return { epoch, loss, w, b };
};

// ───────────────────────── statistics / data science ─────────────────────────

const zscore = standardize;
const covariance = (x: unknown, y: unknown) => {
  const [a, b] = pair(x, y, 'covariance');
  if (a.length < 2) throw new Error('covariance needs at least two observations.');
  const ma = meanOf(a), mb = meanOf(b);
  return sum(a.map((v, i) => (v - ma) * (b[i] - mb))) / (a.length - 1);
};
const corr = (x: unknown, y: unknown) => {
  const [a, b] = pair(x, y, 'corr');
  const c = covariance(a, b);
  const sa = Math.sqrt(covariance(a, a)), sb = Math.sqrt(covariance(b, b));
  if (sa === 0 || sb === 0) throw new Error('corr: a series has zero variance.');
  return c / (sa * sb);
};
/** p in [0, 100], linear interpolation between order statistics. */
const percentile = (x: unknown, p: unknown) => {
  const v = vec(x, 'data').sort((a, b) => a - b);
  const q = toNum(p, 'p');
  if (q < 0 || q > 100) throw new Error('percentile: p must be between 0 and 100.');
  const pos = (q / 100) * (v.length - 1);
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
};
const moving_avg = (x: unknown, window: unknown) => {
  const v = vec(x, 'data');
  const w = Math.floor(toNum(window, 'window'));
  if (w < 1 || w > v.length) throw new Error(`moving_avg: window must be between 1 and ${v.length}.`);
  return Array.from({ length: v.length - w + 1 }, (_, i) => meanOf(v.slice(i, i + w)));
};
const ewma = (x: unknown, alpha: unknown = 0.3) => {
  const v = vec(x, 'data'); const a = toNum(alpha, 'alpha');
  if (!(a > 0 && a <= 1)) throw new Error('ewma: alpha must be in (0, 1].');
  const out: number[] = [];
  v.forEach((n, i) => out.push(i === 0 ? n : a * n + (1 - a) * out[i - 1]));
  return out;
};
const dropna = (x: unknown) => vec(x, 'data', true).filter((n) => !Number.isNaN(n));
const fillna = (x: unknown, how: unknown = 'mean') => {
  const v = vec(x, 'data', true);
  const clean = v.filter((n) => !Number.isNaN(n));
  if (!clean.length) throw new Error('fillna: every value is missing.');
  const mode = typeof how === 'string' ? how.toLowerCase() : null;
  const median = () => { const s = [...clean].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  let last = NaN;
  return v.map((n) => {
    if (!Number.isNaN(n)) { last = n; return n; }
    if (mode === 'mean') return meanOf(clean);
    if (mode === 'median') return median();
    if (mode === 'forward') return Number.isNaN(last) ? n : last;
    if (mode === null) return toNum(how, 'fill value');
    throw new Error('fillna: use "mean", "median", "forward" or a number.');
  });
};

// erf with series for small |x| and continued fraction otherwise (≈1e-15)
function erf(x: number): number {
  const ax = Math.abs(x);
  if (ax < 3) {
    let term = ax, s = ax;
    for (let n = 1; n < 200; n++) { term *= (-ax * ax) / n; const add = term / (2 * n + 1); s += add; if (Math.abs(add) < 1e-17) break; }
    return Math.sign(x) * (2 / Math.sqrt(Math.PI)) * s;
  }
  // erfc continued fraction (Lentz)
  let f = 0;
  for (let k = 60; k >= 1; k--) f = k / 2 / (ax + f);
  const erfc = Math.exp(-ax * ax) / Math.sqrt(Math.PI) / (ax + f);
  return Math.sign(x) * (1 - erfc);
}
const logFactorial = (n: number) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; };
const pdf = (dist: unknown, x: unknown, a: unknown = undefined, b: unknown = undefined) => {
  const d = String(dist).toLowerCase(); const v = toNum(x, 'x');
  if (d === 'normal') { const mu = a === undefined ? 0 : toNum(a), s = b === undefined ? 1 : toNum(b); if (s <= 0) throw new Error('normal: sigma must be positive.'); return Math.exp(-0.5 * ((v - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI)); }
  if (d === 'uniform') { const lo = toNum(a ?? 0), hi = toNum(b ?? 1); return v >= lo && v <= hi ? 1 / (hi - lo) : 0; }
  if (d === 'exponential') { const l = toNum(a ?? 1); return v < 0 ? 0 : l * Math.exp(-l * v); }
  if (d === 'poisson') { const l = toNum(a ?? 1); if (v < 0 || !Number.isInteger(v)) return 0; return Math.exp(v * Math.log(l) - l - logFactorial(v)); }
  throw new Error('pdf: distribution must be normal, uniform, exponential or poisson.');
};
const cdf = (dist: unknown, x: unknown, a: unknown = undefined, b: unknown = undefined) => {
  const d = String(dist).toLowerCase(); const v = toNum(x, 'x');
  if (d === 'normal') { const mu = a === undefined ? 0 : toNum(a), s = b === undefined ? 1 : toNum(b); if (s <= 0) throw new Error('normal: sigma must be positive.'); return 0.5 * (1 + erf((v - mu) / (s * Math.SQRT2))); }
  if (d === 'uniform') { const lo = toNum(a ?? 0), hi = toNum(b ?? 1); return v <= lo ? 0 : v >= hi ? 1 : (v - lo) / (hi - lo); }
  if (d === 'exponential') { const l = toNum(a ?? 1); return v < 0 ? 0 : 1 - Math.exp(-l * v); }
  if (d === 'poisson') { const l = toNum(a ?? 1); let s = 0; for (let k = 0; k <= Math.floor(v); k++) s += Math.exp(k * Math.log(l) - l - logFactorial(k)); return Math.min(1, s); }
  throw new Error('cdf: distribution must be normal, uniform, exponential or poisson.');
};

// ───────────────────────────── economics / finance ─────────────────────────────
// Sign convention follows spreadsheets: money you pay out is negative.

const fv = (rate: unknown, nper: unknown, pmtAmt: unknown, pvAmt: unknown = 0) => {
  const r = toNum(rate, 'rate'), n = toNum(nper, 'nper'), p = toNum(pmtAmt, 'pmt'), pv0 = toNum(pvAmt, 'pv');
  return r === 0 ? -(pv0 + p * n) : -(pv0 * (1 + r) ** n + p * (((1 + r) ** n - 1) / r));
};
const pv = (rate: unknown, nper: unknown, pmtAmt: unknown, fvAmt: unknown = 0) => {
  const r = toNum(rate, 'rate'), n = toNum(nper, 'nper'), p = toNum(pmtAmt, 'pmt'), f = toNum(fvAmt, 'fv');
  return r === 0 ? -(f + p * n) : -(f + p * (((1 + r) ** n - 1) / r)) / (1 + r) ** n;
};
const pmt = (rate: unknown, nper: unknown, pvAmt: unknown, fvAmt: unknown = 0) => {
  const r = toNum(rate, 'rate'), n = toNum(nper, 'nper'), p = toNum(pvAmt, 'pv'), f = toNum(fvAmt, 'fv');
  if (n === 0) throw new Error('pmt: nper must not be zero.');
  return r === 0 ? -(p + f) / n : (-(p * (1 + r) ** n + f) * r) / ((1 + r) ** n - 1);
};
/** Net present value; the FIRST cash flow is at time 0 (put the initial investment first). */
const npv = (rate: unknown, flows: unknown) => {
  const r = toNum(rate, 'rate'); const c = vec(flows, 'cash flows');
  return sum(c.map((cf, t) => cf / (1 + r) ** t));
};
const irr = (flows: unknown) => {
  const c = vec(flows, 'cash flows');
  if (!(c.some((v) => v > 0) && c.some((v) => v < 0))) throw new Error('irr: cash flows need at least one positive and one negative value.');
  const f = (r: number) => sum(c.map((cf, t) => cf / (1 + r) ** t));
  let lo = -0.999999, hi = 1;
  while (f(hi) > 0 && hi < 1e6) hi *= 2;
  if (f(lo) * f(hi) > 0) throw new Error('irr: no rate of return found.');
  for (let i = 0; i < 300; i++) { const mid = (lo + hi) / 2; if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
};
const cagr = (begin: unknown, end: unknown, years: unknown) => {
  const b = toNum(begin, 'begin'), e = toNum(end, 'end'), y = toNum(years, 'years');
  if (b <= 0 || y <= 0) throw new Error('cagr: begin value and years must be positive.');
  return (e / b) ** (1 / y) - 1;
};
/** Present value of an ordinary annuity: payment × (1 − (1+r)^−n) / r */
const annuity = (payment: unknown, rate: unknown, n: unknown) => {
  const p = toNum(payment, 'payment'), r = toNum(rate, 'rate'), k = toNum(n, 'n');
  return r === 0 ? p * k : (p * (1 - (1 + r) ** -k)) / r;
};
/** Midpoint (arc) price elasticity of demand. */
const elasticity = (q1: unknown, q2: unknown, p1: unknown, p2: unknown) => {
  const a = toNum(q1), b = toNum(q2), c = toNum(p1), d = toNum(p2);
  if (a + b === 0 || c + d === 0) throw new Error('elasticity: quantities and prices must not sum to zero.');
  return ((b - a) / ((a + b) / 2)) / ((d - c) / ((c + d) / 2));
};
const roi = (gain: unknown, cost: unknown) => { const c = toNum(cost, 'cost'); if (c === 0) throw new Error('roi: cost must not be zero.'); return (toNum(gain, 'gain') - c) / c; };
const break_even = (fixed: unknown, price: unknown, variable: unknown) => {
  const m = toNum(price, 'price') - toNum(variable, 'variable cost');
  if (m <= 0) throw new Error('break_even: price must exceed the variable cost per unit.');
  return toNum(fixed, 'fixed cost') / m;
};
const CPI_index = (basketNow: unknown, basketBase: unknown) => { const b = toNum(basketBase); if (b === 0) throw new Error('CPI_index: base basket cost must not be zero.'); return (toNum(basketNow) / b) * 100; };
const gini = (x: unknown) => {
  const v = vec(x, 'values').sort((a, b) => a - b);
  if (v.some((n) => n < 0)) throw new Error('gini: values must be non-negative.');
  const total = sum(v);
  if (total === 0) throw new Error('gini: total is zero.');
  const n = v.length;
  return sum(v.map((val, i) => (2 * (i + 1) - n - 1) * val)) / (n * total);
};
const lorenz_points = (x: unknown) => {
  const v = vec(x, 'values').sort((a, b) => a - b);
  const total = sum(v);
  if (total === 0) throw new Error('lorenz_points: total is zero.');
  let acc = 0;
  return [[0, 0], ...v.map((n, i) => { acc += n; return [(i + 1) / v.length, acc / total]; })];
};

// ───────────────────────────── text ─────────────────────────────

const str = (x: unknown, what = 'text'): string => {
  if (typeof x === 'string') return x;
  if (x === null || x === undefined) throw new Error(`${what} is missing.`);
  return String(unwrap(x));
};
const len = (x: unknown) => { const v = unwrap(x); return Array.isArray(v) ? v.length : [...str(v)].length; };
const lower = (s: unknown) => str(s).toLowerCase();
const upper = (s: unknown) => str(s).toUpperCase();
const trim = (s: unknown) => str(s).trim();
const split = (s: unknown, sep: unknown = ' ') => str(s).split(str(sep, 'separator'));
const join = (a: unknown, sep: unknown = '') => { const v = unwrap(a); if (!Array.isArray(v)) throw new Error('join expects a list.'); return v.map((e) => str(e)).join(str(sep, 'separator')); };
const substr = (s: unknown, start: unknown, length?: unknown) => { const chars = [...str(s)]; const i = Math.floor(toNum(start, 'start')); return chars.slice(i, length === undefined ? undefined : i + Math.floor(toNum(length, 'length'))).join(''); };
const replace = (s: unknown, a: unknown, b: unknown) => str(s).split(str(a, 'search')).join(str(b, 'replacement'));
const contains = (s: unknown, t: unknown) => { const v = unwrap(s); return Array.isArray(v) ? v.some((e) => e === unwrap(t) || JSON.stringify(e) === JSON.stringify(unwrap(t))) : str(s).includes(str(t)); };
const starts_with = (s: unknown, t: unknown) => str(s).startsWith(str(t));
const ends_with = (s: unknown, t: unknown) => str(s).endsWith(str(t));
const regex_match = (s: unknown, pattern: unknown, flags: unknown = '') => {
  try { return new RegExp(str(pattern, 'pattern'), str(flags, 'flags')).test(str(s)); }
  catch (e) { throw new Error(`regex_match: invalid pattern (${(e as Error).message}).`); }
};
const tokenize = (s: unknown) => str(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const word_freq = (s: unknown) => {
  const out: Dict = {};
  tokenize(s).forEach((w) => { out[w] = (out[w] as number | undefined ?? 0) + 1; });
  return out;
};
/** Documents → { vocab, matrix } with tf × smoothed idf, rows L2-normalised. */
const tfidf_vec = (docs: unknown) => {
  const d = unwrap(docs);
  if (!Array.isArray(d) || d.length === 0) throw new Error('tfidf_vec expects a list of text documents.');
  const toks = d.map((x) => tokenize(x));
  const vocab = [...new Set(toks.flat())].sort();
  const df = vocab.map((w) => toks.filter((t) => t.includes(w)).length);
  const matrix = toks.map((t) => {
    const row = vocab.map((w, j) => (t.filter((x) => x === w).length / Math.max(1, t.length)) * (Math.log((1 + toks.length) / (1 + df[j])) + 1));
    const norm = Math.sqrt(sum(row.map((v) => v * v))) || 1;
    return row.map((v) => v / norm);
  });
  return { vocab, matrix };
};

// ───────────────────────────── cryptography ─────────────────────────────
// Classical ciphers below are EDUCATIONAL ONLY and offer no real security.

const A = 'A'.charCodeAt(0), a0 = 'a'.charCodeAt(0);
const shiftLetters = (text: string, f: (idx: number, pos: number) => number) => {
  let pos = 0;
  return [...text].map((ch) => {
    const c = ch.charCodeAt(0);
    if (c >= A && c < A + 26) { const r = String.fromCharCode(A + ((f(c - A, pos++) % 26) + 26) % 26); return r; }
    if (c >= a0 && c < a0 + 26) { const r = String.fromCharCode(a0 + ((f(c - a0, pos++) % 26) + 26) % 26); return r; }
    return ch;
  }).join('');
};
const caesar_encrypt = (t: unknown, shift: unknown) => { const k = toNum(shift, 'shift'); return shiftLetters(str(t), (i) => i + k); };
const caesar_decrypt = (t: unknown, shift: unknown) => { const k = toNum(shift, 'shift'); return shiftLetters(str(t), (i) => i - k); };
const keyShifts = (key: unknown) => {
  const k = [...str(key, 'key')].filter((c) => /[A-Za-z]/.test(c)).map((c) => c.toLowerCase().charCodeAt(0) - a0);
  if (!k.length) throw new Error('The key must contain at least one letter.');
  return k;
};
const vigenere_encrypt = (t: unknown, key: unknown) => { const k = keyShifts(key); return shiftLetters(str(t), (i, p) => i + k[p % k.length]); };
const vigenere_decrypt = (t: unknown, key: unknown) => { const k = keyShifts(key); return shiftLetters(str(t), (i, p) => i - k[p % k.length]); };
const modInverseNum = (a: number, m: number) => {
  let [r0, r1, s0, s1] = [((a % m) + m) % m, m, 1, 0];
  while (r1 !== 0) { const q = Math.floor(r0 / r1); [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  if (r0 !== 1) throw new Error(`${a} has no inverse modulo ${m} (they must be coprime).`);
  return ((s0 % m) + m) % m;
};
const affine_encrypt = (t: unknown, a: unknown, b: unknown) => { const x = toNum(a, 'a'), y = toNum(b, 'b'); modInverseNum(x, 26); return shiftLetters(str(t), (i) => x * i + y); };
const affine_decrypt = (t: unknown, a: unknown, b: unknown) => { const x = toNum(a, 'a'), y = toNum(b, 'b'); const inv = modInverseNum(x, 26); return shiftLetters(str(t), (i) => inv * (i - y)); };

const utf8 = (s: string) => new TextEncoder().encode(s);
const fromUtf8 = (b: Uint8Array<ArrayBufferLike>) => new TextDecoder('utf-8', { fatal: true }).decode(b);
const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => {
  const clean = h.replace(/\s+/g, '');
  if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) throw new Error('Invalid hex string.');
  return Uint8Array.from(clean.match(/../g) ?? [], (x) => parseInt(x, 16));
};
const xor_cipher = (t: unknown, key: unknown) => {
  const k = utf8(str(key, 'key'));
  if (!k.length) throw new Error('xor_cipher: key must not be empty.');
  return toHex(utf8(str(t)).map((b, i) => b ^ k[i % k.length]));
};
const xor_decipher = (hex: unknown, key: unknown) => {
  const k = utf8(str(key, 'key'));
  if (!k.length) throw new Error('xor_decipher: key must not be empty.');
  return fromUtf8(fromHex(str(hex)).map((b, i) => b ^ k[i % k.length]));
};
const railPattern = (n: number, rails: number) => {
  if (!Number.isInteger(rails) || rails < 2) throw new Error('rail_fence: rails must be an integer ≥ 2.');
  const rows: number[] = []; let r = 0, dir = 1;
  for (let i = 0; i < n; i++) { rows.push(r); if (r === 0) dir = 1; else if (r === rails - 1) dir = -1; r += dir; }
  return rows;
};
const rail_fence_encrypt = (t: unknown, rails: unknown) => {
  const chars = [...str(t)]; const R = toNum(rails, 'rails'); const rows = railPattern(chars.length, R);
  return Array.from({ length: R }, (_, r) => chars.filter((_, i) => rows[i] === r).join('')).join('');
};
const rail_fence_decrypt = (t: unknown, rails: unknown) => {
  const chars = [...str(t)]; const R = toNum(rails, 'rails'); const rows = railPattern(chars.length, R);
  const order = rows.map((r, i) => [r, i]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out: string[] = new Array(chars.length);
  order.forEach(([, original], k) => { out[original] = chars[k]; });
  return out.join('');
};

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const base64_encode = (s: unknown) => {
  const b = utf8(str(s)); let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
  }
  return out;
};
const base64_decode = (s: unknown) => {
  const clean = str(s).replace(/\s+/g, '').replace(/=+$/, '');
  if (/[^A-Za-z0-9+/]/.test(clean)) throw new Error('Invalid base64 string.');
  const bytes: number[] = []; let acc = 0, bits = 0;
  for (const ch of clean) { acc = (acc << 6) | B64.indexOf(ch); bits += 6; if (bits >= 8) { bits -= 8; bytes.push((acc >> bits) & 255); acc &= (1 << bits) - 1; } }
  return fromUtf8(Uint8Array.from(bytes));
};
const hex_encode = (s: unknown) => toHex(utf8(str(s)));
const hex_decode = (s: unknown) => fromUtf8(fromHex(str(s)));

// SHA-2 implemented synchronously (worksheet functions cannot await Web Crypto).
const primes = (n: number) => { const p: number[] = []; for (let c = 2; p.length < n; c++) if (p.every((q) => c % q)) p.push(c); return p; };
const iroot = (n: bigint, k: bigint) => { // floor(n^(1/k))
  if (n < 2n) return n;
  let x = 1n << (BigInt(n.toString(2).length) / k + 1n);
  for (;;) { const y = ((k - 1n) * x + n / x ** (k - 1n)) / k; if (y >= x) return x; x = y; }
};
const frac64 = (p: number, k: bigint, bitsN: number) => (iroot(BigInt(p) << (BigInt(bitsN) * k), k)) & ((1n << BigInt(bitsN)) - 1n);
let K256: number[] | null = null, H256: number[] | null = null, K512: bigint[] | null = null, H512: bigint[] | null = null;

function sha256Bytes(msg: Uint8Array): Uint8Array {
  K256 ??= primes(64).map((p) => Number(frac64(p, 3n, 32)));
  H256 ??= primes(8).map((p) => Number(frac64(p, 2n, 32)));
  const l = msg.length, padLen = (((l + 9 + 63) >> 6) << 6);
  const buf = new Uint8Array(padLen); buf.set(msg); buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, Math.floor((l * 8) / 4294967296)); dv.setUint32(padLen - 4, (l * 8) >>> 0);
  const h = H256.slice(); const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const t1 = (hh + S1 + ((e & f) ^ (~e & g)) + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i] + v) >>> 0; });
  }
  const out = new Uint8Array(32); const odv = new DataView(out.buffer);
  h.forEach((v, i) => odv.setUint32(i * 4, v));
  return out;
}

function sha512Bytes(msg: Uint8Array): Uint8Array {
  K512 ??= primes(80).map((p) => frac64(p, 3n, 64));
  H512 ??= primes(8).map((p) => frac64(p, 2n, 64));
  const M = (1n << 64n) - 1n;
  const l = msg.length, padLen = (((l + 17 + 127) >> 7) << 7);
  const buf = new Uint8Array(padLen); buf.set(msg); buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setBigUint64(padLen - 8, BigInt(l) * 8n);
  const h = H512.slice();
  const rotr = (x: bigint, n: bigint) => ((x >> n) | (x << (64n - n))) & M;
  for (let off = 0; off < padLen; off += 128) {
    const w: bigint[] = [];
    for (let i = 0; i < 16; i++) w.push(dv.getBigUint64(off + i * 8));
    for (let i = 16; i < 80; i++) {
      const s0 = rotr(w[i - 15], 1n) ^ rotr(w[i - 15], 8n) ^ (w[i - 15] >> 7n);
      const s1 = rotr(w[i - 2], 19n) ^ rotr(w[i - 2], 61n) ^ (w[i - 2] >> 6n);
      w.push((w[i - 16] + s0 + w[i - 7] + s1) & M);
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 80; i++) {
      const S1 = rotr(e, 14n) ^ rotr(e, 18n) ^ rotr(e, 41n);
      const t1 = (hh + S1 + ((e & f) ^ (~e & M & g)) + K512[i] + w[i]) & M;
      const S0 = rotr(a, 28n) ^ rotr(a, 34n) ^ rotr(a, 39n);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) & M;
      hh = g; g = f; f = e; e = (d + t1) & M; d = c; c = b; b = a; a = (t1 + t2) & M;
    }
    [a, b, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i] + v) & M; });
  }
  const out = new Uint8Array(64); const odv = new DataView(out.buffer);
  h.forEach((v, i) => odv.setBigUint64(i * 8, v));
  return out;
}

const sha256 = (s: unknown) => toHex(sha256Bytes(utf8(str(s))));
const sha512 = (s: unknown) => toHex(sha512Bytes(utf8(str(s))));
const hmac_sha256 = (key: unknown, message: unknown) => {
  let k: Uint8Array = utf8(str(key, 'key'));
  if (k.length > 64) k = sha256Bytes(k);
  const pad = new Uint8Array(64); pad.set(k);
  const ipad = pad.map((b) => b ^ 0x36), opad = pad.map((b) => b ^ 0x5c);
  const inner = sha256Bytes(Uint8Array.from([...ipad, ...utf8(str(message))]));
  return toHex(sha256Bytes(Uint8Array.from([...opad, ...inner])));
};

const toBig = (x: unknown, what: string) => {
  const n = toNum(x, what);
  if (!Number.isInteger(n)) throw new Error(`${what} must be an integer.`);
  return BigInt(n);
};
const mod_pow = (base: unknown, exp: unknown, mod: unknown) => {
  let b = toBig(base, 'base'), e = toBig(exp, 'exponent'); const m = toBig(mod, 'modulus');
  if (m <= 0n) throw new Error('mod_pow: modulus must be positive.');
  if (e < 0n) throw new Error('mod_pow: exponent must be non-negative.');
  let r = 1n; b = ((b % m) + m) % m;
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return Number(r);
};
const mod_inverse = (a: unknown, m: unknown) => modInverseNum(toNum(a, 'a'), toNum(m, 'modulus'));

// ───────────────────────────── CSV (RFC 4180) ─────────────────────────────

export interface CsvOptions { delimiter?: string; bom?: boolean; }

export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === delimiter) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (quoted) throw new Error('CSV has an unterminated quoted field.');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export function toCsv(rows: unknown[][], options: CsvOptions = {}): string {
  const d = options.delimiter ?? ',';
  const cell = (v: unknown) => {
    if (v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))) return '';
    const s = String(v);
    return s.includes(d) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return (options.bom ? '\uFEFF' : '') + rows.map((r) => r.map(cell).join(d)).join('\r\n') + '\r\n';
}

const asRows = (x: unknown): unknown[][] => {
  const v = unwrap(x);
  if (!Array.isArray(v)) throw new Error('Expected a list or table.');
  return v.map((r) => { const u = unwrap(r); return Array.isArray(u) ? u : [u]; });
};
const to_csv = (rows: unknown, delimiter: unknown = ',', bom: unknown = false) => toCsv(asRows(rows), { delimiter: str(delimiter), bom: Boolean(bom) });
/** parse_csv(text) → table; numeric-looking cells become numbers, blanks stay "" (never dropped). */
const parse_csv = (text: unknown, delimiter: unknown = ',') =>
  parseCsv(str(text), str(delimiter)).map((r) => r.map((c) => (c.trim() !== '' && Number.isFinite(Number(c)) ? Number(c) : c)));


// ───────────────────────── blake3, AES-GCM, toy RSA ─────────────────────────

const blake3 = (s: unknown) => toHex(nobleBlake3(utf8(str(s))));

const keyFromPassphrase = (pass: unknown) => sha256Bytes(utf8(str(pass, 'passphrase')));
/**
 * AES-256-GCM demo. Key = SHA-256(passphrase) (demo only: use a real KDF such as PBKDF2/Argon2 in production).
 * The 12-byte nonce is derived from the message so worksheet results are repeatable; real systems use a random nonce.
 * Output: hex(nonce ‖ ciphertext ‖ 16-byte tag).
 */
const aes_gcm_encrypt = (text: unknown, passphrase: unknown, nonceHex: unknown = undefined) => {
  const key = keyFromPassphrase(passphrase);
  const msg = utf8(str(text));
  const nonce = nonceHex === undefined ? sha256Bytes(Uint8Array.from([...key, ...msg])).slice(0, 12) : fromHex(str(nonceHex));
  if (nonce.length !== 12) throw new Error('aes_gcm_encrypt: the nonce must be 12 bytes (24 hex characters).');
  const ct = gcm(key, nonce).encrypt(msg);
  return toHex(Uint8Array.from([...nonce, ...ct]));
};
const aes_gcm_decrypt = (hex: unknown, passphrase: unknown) => {
  const raw = fromHex(str(hex));
  if (raw.length < 28) throw new Error('aes_gcm_decrypt: input is too short.');
  try { return fromUtf8(gcm(keyFromPassphrase(passphrase), raw.slice(0, 12)).decrypt(raw.slice(12))); }
  catch { throw new Error('aes_gcm_decrypt: authentication failed (wrong passphrase or modified data).'); }
};

const isPrimeInt = (n: number) => { if (n < 2 || !Number.isInteger(n)) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
/** Textbook RSA with small primes (n < 2^53) for classroom exercises only. */
const rsa_keygen_demo = (p: unknown, q: unknown, e: unknown = undefined) => {
  const P = toNum(p, 'p'), Q = toNum(q, 'q');
  if (!isPrimeInt(P) || !isPrimeInt(Q)) throw new Error('rsa_keygen_demo: p and q must be prime.');
  if (P === Q) throw new Error('rsa_keygen_demo: p and q must be different.');
  const n = P * Q;
  if (n > 2 ** 26) throw new Error('rsa_keygen_demo: choose smaller primes (n must stay below 2^26 for exact classroom arithmetic). Real RSA needs 2048-bit keys.');
  const phi = (P - 1) * (Q - 1);
  const gcdN = (a: number, b: number): number => (b === 0 ? a : gcdN(b, a % b));
  const E = e === undefined ? [65537, 17, 5, 3].find((c) => c < phi && gcdN(c, phi) === 1) : toNum(e, 'e');
  if (E === undefined || gcdN(E, phi) !== 1) throw new Error('rsa_keygen_demo: e must be coprime with (p-1)(q-1).');
  return { n, e: E, d: modInverseNum(E, phi), phi, note: 'Educational toy key — not secure.' };
};
const rsa_encrypt_demo = (m: unknown, e: unknown, n: unknown) => { const M = toNum(m, 'message'), N = toNum(n, 'n'); if (M < 0 || M >= N) throw new Error('rsa_encrypt_demo: message must satisfy 0 ≤ m < n.'); return mod_pow(M, e, N); };
const rsa_decrypt_demo = (c: unknown, d: unknown, n: unknown) => mod_pow(c, d, n);

// ───────────────────── image / matrix operations (H×W numeric matrices) ─────────────────────

const rect = (x: unknown, what: string) => {
  const m = mat(x, what);
  if (!m.length || !m[0].length) throw new Error(`${what} is empty.`);
  const w = m[0].length;
  if (m.some((r) => r.length !== w)) throw new Error(`${what} must be rectangular (all rows the same length).`);
  return m;
};
const crop = (x: unknown, top: unknown, left: unknown, height: unknown, width: unknown) => {
  const m = rect(x, 'matrix'); const t = toNum(top), l = toNum(left), h = toNum(height), w = toNum(width);
  if (t < 0 || l < 0 || h < 1 || w < 1 || t + h > m.length || l + w > m[0].length) throw new Error(`crop: region is outside the ${m.length}×${m[0].length} matrix.`);
  return m.slice(t, t + h).map((r) => r.slice(l, l + w));
};
const resize = (x: unknown, height: unknown, width: unknown) => {
  const m = rect(x, 'matrix'); const H = Math.floor(toNum(height)), W = Math.floor(toNum(width));
  if (H < 1 || W < 1) throw new Error('resize: new size must be at least 1×1.');
  const h0 = m.length, w0 = m[0].length;
  return Array.from({ length: H }, (_, i) => Array.from({ length: W }, (_, j) => {
    const y = H === 1 ? 0 : (i * (h0 - 1)) / (H - 1), xx = W === 1 ? 0 : (j * (w0 - 1)) / (W - 1);
    const y0 = Math.floor(y), x0 = Math.floor(xx), y1 = Math.min(h0 - 1, y0 + 1), x1 = Math.min(w0 - 1, x0 + 1);
    const fy = y - y0, fx = xx - x0;
    return m[y0][x0] * (1 - fy) * (1 - fx) + m[y0][x1] * (1 - fy) * fx + m[y1][x0] * fy * (1 - fx) + m[y1][x1] * fy * fx;
  }));
};
const flip = (x: unknown, direction: unknown = 'h') => {
  const m = rect(x, 'matrix'); const d = String(direction).toLowerCase();
  if (d === 'h' || d === 'horizontal') return m.map((r) => r.slice().reverse());
  if (d === 'v' || d === 'vertical') return m.slice().reverse().map((r) => r.slice());
  throw new Error('flip: direction must be "h" (horizontal) or "v" (vertical).');
};
const threshold = (x: unknown, t: unknown, high: unknown = 255) => { const T = toNum(t, 'threshold'), H = toNum(high, 'high value'); return mapDeep(rect(x, 'matrix'), (n) => (n >= T ? H : 0)); };
const normalize_matrix = (x: unknown, lo: unknown = 0, hi: unknown = 1) => {
  const m = rect(x, 'matrix'); const flat = m.flat(); const a = minOf(flat), b = maxOf(flat);
  if (a === b) throw new Error('normalize_matrix: all values are equal.');
  const L = toNum(lo), Hh = toNum(hi);
  return m.map((r) => r.map((n) => L + ((n - a) / (b - a)) * (Hh - L)));
};
/** 'same'-size 2-D cross-correlation with zero padding (odd or even kernels). */
const convolution2d = (x: unknown, kernel: unknown) => {
  const m = rect(x, 'matrix'), k = rect(kernel, 'kernel'); const kh = k.length, kw = k[0].length;
  const oy = Math.floor(kh / 2), ox = Math.floor(kw / 2);
  return m.map((_, i) => m[0].map((__, j) => {
    let acc = 0;
    for (let a = 0; a < kh; a++) for (let b = 0; b < kw; b++) {
      const yy = i + a - oy, xx = j + b - ox;
      if (yy >= 0 && yy < m.length && xx >= 0 && xx < m[0].length) acc += m[yy][xx] * k[a][b];
    }
    return acc;
  }));
};
const edge_sobel = (x: unknown) => {
  const gx = convolution2d(x, [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]]), gy = convolution2d(x, [[-1, -2, -1], [0, 0, 0], [1, 2, 1]]);
  return gx.map((r, i) => r.map((v, j) => Math.hypot(v, gy[i][j])));
};
/** Histogram whose range comes from the data (no fixed 0..255 clamp). Returns { edges, counts }. */
const histogram = (x: unknown, bins: unknown = 10) => {
  const v = vec(x, 'data'); const B = Math.floor(toNum(bins, 'bins'));
  if (B < 1) throw new Error('histogram: bins must be at least 1.');
  const lo = minOf(v), hi = maxOf(v); const span = hi - lo || 1;
  const counts = new Array(B).fill(0);
  v.forEach((n) => { counts[Math.min(B - 1, Math.floor(((n - lo) / span) * B))]++; });
  return { edges: Array.from({ length: B + 1 }, (_, i) => lo + (span * i) / B), counts };
};


// ───────────────────────────── list / array helpers ─────────────────────────────
// Pure functions: they never modify their input, they return a new list.
// Write `a = append(a, 4)` to "grow" a list.

const asList = (x: unknown, fn: string): unknown[] => {
  const v = unwrap(x);
  if (!Array.isArray(v)) throw new Error(`${fn}: the first argument must be a list, for example [1, 2, 3].`);
  return v;
};
/** Zero-based position; negative counts from the end (-1 is the last element). */
const position = (raw: unknown, size: number, fn: string, allowEnd = false): number => {
  const k = Math.trunc(toNum(raw, 'index'));
  const i = k < 0 ? size + k : k;
  if (i < 0 || i > (allowEnd ? size : size - 1)) throw new Error(`${fn}: index ${k} is outside the list (length ${size}).`);
  return i;
};
const sameValue = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(unwrap(a)) === JSON.stringify(unwrap(b));

const append = (a: unknown, ...vals: unknown[]) => [...asList(a, 'append'), ...vals.map(unwrap)];
const prepend = (a: unknown, ...vals: unknown[]) => [...vals.map(unwrap), ...asList(a, 'prepend')];
const extend = (a: unknown, ...others: unknown[]) => [...asList(a, 'extend'), ...others.flatMap((o) => { const v = unwrap(o); return Array.isArray(v) ? v : [v]; })];
const insert = (a: unknown, index: unknown, value: unknown) => {
  const l = asList(a, 'insert'); const i = position(index, l.length, 'insert', true);
  return [...l.slice(0, i), unwrap(value), ...l.slice(i)];
};
const remove_at = (a: unknown, index: unknown) => { const l = asList(a, 'remove_at'); const i = position(index, l.length, 'remove_at'); return [...l.slice(0, i), ...l.slice(i + 1)]; };
const remove_value = (a: unknown, value: unknown) => { const l = asList(a, 'remove_value'); const i = l.findIndex((e) => sameValue(e, value)); return i < 0 ? l.slice() : [...l.slice(0, i), ...l.slice(i + 1)]; };
const pop = (a: unknown) => { const l = asList(a, 'pop'); if (!l.length) throw new Error('pop: the list is empty.'); return l.slice(0, -1); };
const shift = (a: unknown) => { const l = asList(a, 'shift'); if (!l.length) throw new Error('shift: the list is empty.'); return l.slice(1); };
const first = (a: unknown) => { const l = asList(a, 'first'); if (!l.length) throw new Error('first: the list is empty.'); return l[0]; };
const last = (a: unknown) => { const l = asList(a, 'last'); if (!l.length) throw new Error('last: the list is empty.'); return l[l.length - 1]; };
const unique = (a: unknown) => { const out: unknown[] = []; for (const e of asList(a, 'unique')) if (!out.some((o) => sameValue(o, e))) out.push(e); return out; };
const reverse = (a: unknown) => asList(a, 'reverse').slice().reverse();
const cmp = (x: unknown, y: unknown) => (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)));
const sort_asc = (a: unknown) => asList(a, 'sort_asc').slice().sort(cmp);
const sort_desc = (a: unknown) => asList(a, 'sort_desc').slice().sort((x, y) => cmp(y, x));
const index_of = (a: unknown, value: unknown) => asList(a, 'index_of').findIndex((e) => sameValue(e, value));
const count_of = (a: unknown, value: unknown) => asList(a, 'count_of').filter((e) => sameValue(e, value)).length;
const slice = (a: unknown, start: unknown = 0, end?: unknown) => {
  const l = asList(a, 'slice'); const n = l.length;
  const norm = (raw: unknown) => { const k = Math.trunc(toNum(raw, 'index')); return Math.min(n, Math.max(0, k < 0 ? n + k : k)); };
  return l.slice(norm(start), end === undefined ? n : norm(end));
};
const take = (a: unknown, count: unknown) => { const l = asList(a, 'take'); const k = Math.max(0, Math.trunc(toNum(count, 'count'))); return l.slice(0, k); };
const drop = (a: unknown, count: unknown) => { const l = asList(a, 'drop'); const k = Math.max(0, Math.trunc(toNum(count, 'count'))); return l.slice(k); };
const repeat = (value: unknown, count: unknown) => {
  const k = Math.trunc(toNum(count, 'count')); if (k < 0 || k > 1e7) throw new Error('repeat: count must be between 0 and 10,000,000.');
  const v = unwrap(value); return Array.from({ length: k }, () => v);
};
const arange = (start: unknown, stop?: unknown, step: unknown = 1) => {
  const [a, b] = stop === undefined ? [0, toNum(start, 'stop')] : [toNum(start, 'start'), toNum(stop, 'stop')];
  const st = toNum(step, 'step'); if (st === 0) throw new Error('arange: step cannot be 0.');
  const n = Math.max(0, Math.ceil((b - a) / st)); if (n > 1e7) throw new Error('arange: too many elements (limit 10,000,000).');
  return Array.from({ length: n }, (_, i) => a + i * st);
};
const linspace = (a: unknown, b: unknown, count: unknown = 50) => {
  const lo = toNum(a, 'start'), hi = toNum(b, 'stop'), n = Math.trunc(toNum(count, 'count'));
  if (n < 1 || n > 1e7) throw new Error('linspace: count must be between 1 and 10,000,000.');
  return n === 1 ? [lo] : Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));
};
const zip = (a: unknown, b: unknown) => {
  const x = asList(a, 'zip'), y = asList(b, 'zip');
  if (x.length !== y.length) throw new Error(`zip: lists have different lengths (${x.length} and ${y.length}).`);
  return x.map((e, i) => [e, y[i]]);
};

// ───────────────────────────── export ─────────────────────────────

/** Functions merged into the worksheet scope. Existing built-ins keep priority. */
export const DATA_FUNCTIONS: Record<string, (...args: never[]) => unknown> = {
  // ML / AI
  sigmoid, relu, leaky_relu, elu, gelu, softmax, mse, mae, huber, cross_entropy, bce,
  normalize, standardize, train_test_split, confusion_matrix, accuracy, precision, recall, f1,
  linear_fit, ridge_fit, kmeans, training_trace, loss_curve: training_trace,
  // statistics
  zscore, covariance, corr, percentile, moving_avg, ewma, ols_summary, dropna, fillna, pdf, cdf,
  // economics
  pv, fv, npv, irr, pmt, cagr, annuity, elasticity, roi, break_even, CPI_index, gini, lorenz_points,
  // text
  len, lower, upper, trim, split, join, substr, replace, contains, starts_with, ends_with, regex_match, tokenize, word_freq, tfidf_vec,
  // cryptography
  caesar_encrypt, caesar_decrypt, vigenere_encrypt, vigenere_decrypt, affine_encrypt, affine_decrypt,
  xor_cipher, xor_decipher, rail_fence_encrypt, rail_fence_decrypt,
  base64_encode, base64_decode, hex_encode, hex_decode, sha256, sha512, hmac_sha256, mod_pow, mod_inverse,
  // CSV
  to_csv, parse_csv,
  // lists
  append, push: append, array_add: append, prepend, extend, insert, remove_at, remove_value, pop, shift, first, last, unique, reverse,
  sort_asc, sort_desc, index_of, count_of, slice, take, drop, repeat, arange, linspace, zip,
  // blake3 / AES-GCM / toy RSA
  blake3, aes_gcm_encrypt, aes_gcm_decrypt, rsa_keygen_demo, rsa_encrypt_demo, rsa_decrypt_demo,
  // image / matrix
  crop, resize, flip, threshold, normalize_matrix, convolution2d, edge_sobel, histogram,
} as unknown as Record<string, (...args: never[]) => unknown>;

export const sha256Hex = sha256;
export const sha512Hex = sha512;
