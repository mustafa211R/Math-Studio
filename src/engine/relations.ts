type Term = { ms: string; tex: string; v: number[]; cost: number; vars: string[] };
export type Relation = { target: string; vars: string[]; ms: string; tex: string; text: string; r2: number; rmse: number; mae: number; exact: boolean; predicted: number[]; best: boolean; caution: boolean };
export type Report = { relations: Relation[]; notes: { name: string; status: 'constant' | 'partial' | 'none' }[] };

const GREEK: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', sigma: 'σ', phi: 'φ', omega: 'ω', pi: 'π', rho: 'ρ', tau: 'τ', epsilon: 'ε' };
const texName = (n: string) => (GREEK[n] ? `\\${n}` : `\\mathrm{${n.replace(/[\\{}]/g, '').replace(/[_%&#$^~]/g, ' ')}}`);
export const pretty = (ms: string) => ms.replace(/sqrt/g, '√').replace(/\^([2-5])/g, (_, p) => '²³⁴⁵'[p - 2]).replace(/\*/g, '·').replace(/[A-Za-z]+/g, (w) => GREEK[w] ?? w);
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const num = (v: number) => String(Number(v.toPrecision(Math.abs(v - Math.round(v * 1000) / 1000) < 1e-6 * Math.max(1, Math.abs(v)) ? 7 : 5)));

/** Least squares with intercept (modified Gram-Schmidt on centred columns). */
function fit(y: number[], xs: number[][]) {
  const n = y.length, k = xs.length, my = mean(y), mx = xs.map(mean);
  const q: number[][] = [], R = xs.map(() => new Array(k).fill(0)), c: number[] = [];
  const res = y.map((v) => v - my);
  const sst = res.reduce((s, v) => s + v * v, 0);
  for (let j = 0; j < k; j++) {
    const a = xs[j].map((v) => v - mx[j]);
    const before = Math.hypot(...a.slice(0, 5000));
    for (let i = 0; i < j; i++) { let d = 0; for (let t = 0; t < n; t++) d += q[i][t] * a[t]; R[i][j] = d; for (let t = 0; t < n; t++) a[t] -= d * q[i][t]; }
    let norm = 0; for (let t = 0; t < n; t++) norm += a[t] * a[t];
    norm = Math.sqrt(norm);
    if (!(norm > 1e-9 * before)) return null;
    R[j][j] = norm; q.push(a.map((v) => v / norm));
    let d = 0; for (let t = 0; t < n; t++) d += q[j][t] * res[t];
    c.push(d); for (let t = 0; t < n; t++) res[t] -= d * q[j][t];
  }
  const b = new Array(k).fill(0);
  for (let j = k - 1; j >= 0; j--) { let s = c[j]; for (let i = j + 1; i < k; i++) s -= R[j][i] * b[i]; b[j] = s / R[j][j]; }
  const b0 = my - b.reduce((s, v, j) => s + v * mx[j], 0);
  return { b, b0, loss: res.reduce((s, v) => s + v * v, 0) / sst };
}


function terms(names: string[], cols: number[][], target: number): Term[] {
  const out: Term[] = [];
  const add = (ms: string, tex: string, v: number[], cost: number, ...vars: string[]) => { if (v.every((x) => Number.isFinite(x) && Math.abs(x) < 1e12)) out.push({ ms, tex, v, cost, vars }); };
  const others = names.map((_, i) => i).filter((i) => i !== target);
  const trig = (ms: string, tex: string, v: number[], cost: number, ...vars: string[]) => {
    for (const fn of ['sin', 'cos'] as const) add(`${fn}(${ms})`, `\\${fn}\\left(${tex}\\right)`, v.map(Math[fn]), cost, ...vars);
  };
  for (const i of others) {
    const a = names[i], A = texName(a), x = cols[i];
    add(a, A, x, 1, a);
    for (let p = 2; p <= 5; p++) add(`${a}^${p}`, `${A}^{${p}}`, x.map((v) => v ** p), p, a);
    add(`sqrt(${a})`, `\\sqrt{${A}}`, x.map(Math.sqrt), 3, a);
    add(`ln(${a})`, `\\ln ${A}`, x.map(Math.log), 3, a);
    add(`exp(${a})`, `e^{${A}}`, x.map(Math.exp), 3, a);
    add(`1/${a}`, `\\frac{1}{${A}}`, x.map((v) => 1 / v), 3, a);
    trig(a, A, x, 4, a);
    const logs = x.map((v) => Math.log(1 + v * v));
    add(`ln(1+${a}^2)`, `\\ln\\left(1+${A}^{2}\\right)`, logs, 5, a);
    for (const j of others) {
      if (j === i) continue;
      const b = names[j], B = texName(b), w = cols[j];
      for (const k of [0.01, 0.02, 0.05, 0.1, 0.5]) {
        add(`ln(1+${a}^2)*exp(-${k}*${b})`, `\\ln\\left(1+${A}^{2}\\right)e^{-${k}${B}}`, logs.map((v, t) => v * Math.exp(-k * w[t])), 7, a, b);
        add(`${a}*exp(-${k}*${b})`, `${A}\\,e^{-${k}${B}}`, x.map((v, t) => v * Math.exp(-k * w[t])), 6, a, b);
      }
      add(`${a}/${b}`, `\\frac{${A}}{${B}}`, x.map((v, t) => v / w[t]), 4, a, b);
      if (j > i) {
        trig(`${a}-${b}`, `${A}-${B}`, x.map((v, t) => v - w[t]), 5, a, b);
        const prod = x.map((v, t) => v * w[t]);
        add(`${a}*${b}`, `${A}\\,${B}`, prod, 3, a, b);
        trig(`${a}*${b}`, `${A}\\,${B}`, prod, 5, a, b);
        trig(`${a}+${b}`, `${A}+${B}`, x.map((v, t) => v + w[t]), 5, a, b);
      }
      const o = w.map((_, t) => t).sort((p, r) => w[p] - w[r]);
      if (o.some((t, s) => s > 0 && w[t] === w[o[s - 1]])) continue;
      const d = new Array(x.length), area = new Array(x.length);
      const slope = (p: number, r: number) => (x[o[r]] - x[o[p]]) / (w[o[r]] - w[o[p]]);
      let sum = 0;
      o.forEach((t, s) => {
        if (s > 0) sum += (x[t] + x[o[s - 1]]) / 2 * (w[t] - w[o[s - 1]]);
        area[t] = sum;
        const m = Math.min(Math.max(s, 1), o.length - 2);
        const h1 = w[o[m]] - w[o[m - 1]], h2 = w[o[m + 1]] - w[o[m]];
        const s1 = slope(m - 1, m), s2 = slope(m, m + 1);
        d[t] = (s1 * h2 + s2 * h1) / (h1 + h2) + 2 * (s2 - s1) / (h1 + h2) * (w[t] - w[o[m]]);
      });
      // only for a smooth integrand: a random column integrates into a misleading near-straight line
      const mx = mean(x), dev = o.map((t) => x[t] - mx);
      if (dev.reduce((s, v, k) => s + (k ? v * dev[k - 1] : 0), 0) < 0.9 * dev.reduce((s, v) => s + v * v, 0)) continue;
      add(`d(${a})/d(${b})`, `\\frac{d\\,${A}}{d\\,${B}}`, d, 8, a, b);
      add(`∫${a} d(${b})`, `\\int ${A}\\,d${B}`, area, 8, a, b);
    }
  }
  return out;
}

type Model = { set: Term[]; f: NonNullable<ReturnType<typeof fit>>; score: number };

/** Beam search over up to 5 terms; BIC-style score penalises extra terms. */
function search(y: number[], all: Term[]): Model[] {
  const n = y.length, seen = new Map<string, Model>();
  const score = (set: Term[]): Model | null => {
    if (n < set.length + 4) return null;
    const key = set.map((t) => t.ms).sort().join('|');
    const old = seen.get(key);
    if (old) return old;
    const f = fit(y, set.map((t) => t.v));
    if (!f) return null;
    const m = { set, f, score: n * Math.log(Math.max(f.loss, 1e-18)) + set.length * Math.log(n) * 2 + set.reduce((s, t) => s + t.cost, 0) * 0.5 };
    seen.set(key, m);
    return m;
  };
  const rank = (list: (Model | null)[]) => (list.filter(Boolean) as Model[]).sort((a, b) => a.score - b.score);
  let beam = rank(all.map((t) => score([t]))).slice(0, 40);
  for (let size = 2; size <= 5 && beam.length && beam[0].f.loss > 1e-9; size++) {
    beam = rank(beam.flatMap((m) => all.filter((t) => !m.set.includes(t)).map((t) => score([...m.set, t])))).slice(0, size < 3 ? 60 : 25);
  }
  return rank([...seen.values()]);
}

function build(name: string, y: number[], { set, f }: Model, best: boolean): Relation {
  const scale = Math.max(...y.map(Math.abs), 1);
  let ms = '', tex = '';
  set.forEach((t, i) => {
    const b = f.b[i];
    if (Math.abs(b) * Math.max(...t.v.map(Math.abs)) < 1e-7 * scale) return;
    const mag = num(Math.abs(b)), sign = ms ? (b < 0 ? ' - ' : ' + ') : b < 0 ? '-' : '';
    ms += sign + (mag === '1' ? '' : `${mag}*`) + t.ms;
    tex += sign + (mag === '1' ? '' : `${mag}\\,`) + t.tex;
  });
  if (Math.abs(f.b0) > 1e-7 * scale || !ms) { const c = (f.b0 < 0 ? ' - ' : ms ? ' + ' : '') + num(Math.abs(f.b0)); ms += c; tex += c; }
  const predicted = y.map((_, r) => f.b0 + set.reduce((s, t, i) => s + f.b[i] * t.v[r], 0));
  const err = y.map((v, i) => v - predicted[i]);
  return {
    target: name, vars: [...new Set(set.flatMap((t) => t.vars))], ms: `${name} = ${ms}`, tex: `${texName(name)} = ${tex}`, text: pretty(`${name} = ${ms}`),
    r2: 1 - f.loss, rmse: Math.sqrt(mean(err.map((e) => e * e))), mae: mean(err.map(Math.abs)), exact: f.loss < 1e-9, predicted, best, caution: set.length > 3 || set.some((t) => /^(∫|d\()/.test(t.ms)),
  };
}

/** Every column (or the chosen target) as the result, with up to 4 alternative formulas each. */
export function findRelations(names: string[], cols: number[][], target = ''): Report {
  const report: Report = { relations: [], notes: [] };
  const varies = (i: number) => cols[i].some((v) => v !== cols[i][0]);
  names.filter((_, i) => !varies(i)).forEach((name) => report.notes.push({ name, status: 'constant' }));
  const active = names.map((_, i) => i).filter(varies);
  const n = active.map((i) => names[i]), c = active.map((i) => cols[i]);
  n.forEach((name, i) => {
    if (target && name !== target) return;
    const models = search(c[i], terms(n, c, i));
    const good = models.filter((m) => m.f.loss <= 0.05);
    if (!good.length) {
      report.notes.push({ name, status: models.some((m) => m.set.length <= 2 && m.f.loss < 0.7) ? 'partial' : 'none' });
      return;
    }
    // drop models containing a term that barely helps (removing it raises the error by under 5%)
    const useful = good.filter((m) => m.f.loss < 1e-9 || m.set.length === 1 || m.set.every((_, k) => (fit(c[i], m.set.filter((__, j) => j !== k).map((t) => t.v))?.loss ?? 1) > m.f.loss * 1.05));
    const pool = useful.length ? useful : good;
    const low = Math.min(...pool.map((m) => m.f.loss));
    // best fit: the fewest terms among models whose error is close to the lowest
    const main = pool.filter((m) => m.f.loss <= Math.max(1e-9, Math.min(low / 0.81, low + 0.005))).sort((a, b) => a.set.length - b.set.length || a.score - b.score)[0];
    const others = pool.filter((m) => m !== main && m.set.every((t) => t.vars.every((v) => main.set.some((u) => u.vars.includes(v)))) && m.set.length <= main.set.length && m.f.loss <= Math.max(1e-9, main.f.loss * 1.5));
    // keep the most accurate longer models as alternative candidates
    others.unshift(...pool.filter((m) => m.set.length > main.set.length && m.f.loss < main.f.loss && !others.includes(m)).sort((a, b) => a.f.loss - b.f.loss).slice(0, 12));
    const listed = new Set<string>();
    for (const m of [main, ...others]) {
      const rel = build(name, c[i], m, m === main);
      if (listed.has(rel.ms)) continue;
      listed.add(rel.ms);
      report.relations.push(rel);
    }
  });
  // an alternative may bring in another column only if that column takes part in a relationship of its own
  const best = report.relations.filter((r) => r.best);
  report.relations = report.relations.filter((r) => r.best || r.vars.every((v) =>
    best.some((b) => b.target === v || (b.target === r.target && b.vars.includes(v)))));
  const count: Record<string, number> = {};
  report.relations = report.relations.filter((r) => r.best || (count[r.target] = (count[r.target] ?? 0) + 1) <= 3);
  return report;
}
