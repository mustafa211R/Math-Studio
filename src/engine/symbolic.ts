/**
 * Symbolic helpers with step output: Gauss-Jordan elimination (exact rationals),
 * partial fractions, Taylor/Maclaurin series, polynomial GCD / LCM.
 * Every function throws an Error with an explicit message when the input is
 * outside what it can solve in closed form (no invented answers).
 */
import { MathJsInstance } from 'mathjs';
import { Step } from '../types/ide';
import { Poly, parsePolynomial, polyMul, polyToLatex, polyToText, trimPoly } from './poly';
import { solvePolynomialRootsComplex } from './mathExtensions';

export interface SymbolicResult { text: string; latex: string; steps: Step[]; }

const mkStep = (index: number, en: string, ar: string, before: string, after: string): Step =>
  ({ index, descriptionEn: en, descriptionAr: ar, beforeLatex: before, afterLatex: after, level: 'major' });

// ───────────────────────── exact rationals (BigInt) ─────────────────────────

class Q {
  constructor(public n: bigint, public d: bigint = 1n) {
    if (d === 0n) throw new Error('Division by zero.');
    if (d < 0n) { this.n = -n; this.d = -d; }
    const g = Q.gcd(this.n < 0n ? -this.n : this.n, this.d);
    if (g > 1n) { this.n /= g; this.d /= g; }
  }
  static gcd(a: bigint, b: bigint): bigint { while (b) [a, b] = [b, a % b]; return a || 1n; }
  static from(math: MathJsInstance, x: unknown): Q {
    const num = typeof x === 'number' ? x : Number(x);
    if (!Number.isFinite(num)) throw new Error('Matrix entries must be finite numbers.');
    const f = math.fraction(num) as unknown as { s: number; n: number; d: number };
    if (f.d > 1e9) throw new Error('gauss needs rational entries (integers, fractions or finite decimals); an irrational entry was found.');
    return new Q(BigInt(f.s) * BigInt(f.n), BigInt(f.d));
  }
  add(o: Q) { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Q) { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Q) { return new Q(this.n * o.n, this.d * o.d); }
  div(o: Q) { return new Q(this.n * o.d, this.d * o.n); }
  get zero() { return this.n === 0n; }
  neg() { return new Q(-this.n, this.d); }
  text() { return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`; }
  latex() { return this.d === 1n ? `${this.n}` : `${this.n < 0n ? '-' : ''}\\frac{${this.n < 0n ? -this.n : this.n}}{${this.d}}`; }
}

const augLatex = (m: Q[][], cols: number) =>
  `\\left[\\begin{array}{${'c'.repeat(cols)}|c}${m.map((r) => r.map((v) => v.latex()).join(' & ')).join(' \\\\ ')}\\end{array}\\right]`;

function toMatrix(math: MathJsInstance, v: unknown, what: string): unknown[][] {
  const u = v && typeof (v as { toArray?: () => unknown }).toArray === 'function' ? (v as { toArray: () => unknown }).toArray() : v;
  if (!Array.isArray(u) || !u.length) throw new Error(`${what} must be a non-empty matrix.`);
  return u.map((r) => (Array.isArray(r) ? r : [r]));
}

export function gaussSolve(math: MathJsInstance, Araw: unknown, braw?: unknown): SymbolicResult {
  const A = toMatrix(math, Araw, 'A');
  let rows: Q[][];
  let cols: number;
  if (braw === undefined) {
    cols = A[0].length - 1;
    if (cols < 1) throw new Error('Augmented matrix needs at least 2 columns.');
    rows = A.map((r) => r.map((x) => Q.from(math, x)));
  } else {
    const b = toMatrix(math, braw, 'b').map((r) => r[0]);
    if (b.length !== A.length) throw new Error(`b has ${b.length} entries but A has ${A.length} rows.`);
    cols = A[0].length;
    rows = A.map((r, i) => [...r.map((x) => Q.from(math, x)), Q.from(math, b[i])]);
  }
  if (rows.some((r) => r.length !== cols + 1)) throw new Error('All rows must have the same length.');
  const m = rows.length;
  const steps: Step[] = [];
  let k = 1;
  steps.push(mkStep(k++, 'Write the augmented matrix [A | b].', 'نكتب المصفوفة الموسّعة [A | b].', '', augLatex(rows, cols)));
  let r = 0;
  const pivots: number[] = [];
  for (let c = 0; c < cols && r < m; c++) {
    let p = r;
    while (p < m && rows[p][c].zero) p++;
    if (p === m) continue;
    if (p !== r) {
      const before = augLatex(rows, cols);
      [rows[p], rows[r]] = [rows[r], rows[p]];
      steps.push(mkStep(k++, `Swap R${r + 1} ↔ R${p + 1} to get a non-zero pivot in column ${c + 1}.`, `نبدّل السطرين R${r + 1} ↔ R${p + 1} للحصول على محور غير صفري في العمود ${c + 1}.`, before, augLatex(rows, cols)));
    }
    const piv = rows[r][c];
    if (!(piv.n === 1n && piv.d === 1n)) {
      const before = augLatex(rows, cols);
      rows[r] = rows[r].map((v) => v.div(piv));
      steps.push(mkStep(k++, `Scale R${r + 1} by 1/(${piv.text()}) so the pivot becomes 1.`, `نضرب R${r + 1} في 1/(${piv.text()}) ليصبح المحور 1.`, before, augLatex(rows, cols)));
    }
    for (let i = 0; i < m; i++) {
      if (i === r || rows[i][c].zero) continue;
      const f = rows[i][c];
      const before = augLatex(rows, cols);
      rows[i] = rows[i].map((v, j) => v.sub(f.mul(rows[r][j])));
      steps.push(mkStep(k++, `Eliminate column ${c + 1} from R${i + 1}: R${i + 1} ← R${i + 1} − (${f.text()})·R${r + 1}.`, `نحذف العمود ${c + 1} من R${i + 1}: R${i + 1} ← R${i + 1} − (${f.text()})·R${r + 1}.`, before, augLatex(rows, cols)));
    }
    pivots.push(c);
    r++;
  }
  const names = Array.from({ length: cols }, (_, i) => `x_{${i + 1}}`);
  const plain = Array.from({ length: cols }, (_, i) => `x${i + 1}`);
  const bad = rows.findIndex((row) => row.slice(0, cols).every((v) => v.zero) && !row[cols].zero);
  if (bad >= 0) {
    const msg = `No solution: row ${bad + 1} reads 0 = ${rows[bad][cols].text()} (the system is inconsistent).`;
    steps.push(mkStep(k++, msg, `لا يوجد حل: السطر ${bad + 1} يعطي 0 = ${rows[bad][cols].text()} (النظام متناقض).`, augLatex(rows, cols), '\\text{no solution}'));
    return { text: msg, latex: '\\text{No solution (inconsistent system)}', steps };
  }
  const free = Array.from({ length: cols }, (_, i) => i).filter((i) => !pivots.includes(i));
  if (!free.length) {
    const sol = pivots.map((c, i) => rows[i][cols]);
    steps.push(mkStep(k++, 'The reduced matrix is the identity, so the solution is unique.', 'المصفوفة المختزلة هي مصفوفة الوحدة، إذن الحل وحيد.', augLatex(rows, cols), sol.map((v, i) => `${names[i]} = ${v.latex()}`).join(',\\; ')));
    return { text: sol.map((v, i) => `${plain[i]} = ${v.text()}`).join(', '), latex: sol.map((v, i) => `${names[i]} = ${v.latex()}`).join(',\\; '), steps };
  }
  // infinitely many solutions: express pivot variables with free parameters
  const params = free.map((_, i) => `t_{${i + 1}}`);
  const exprs = pivots.map((c, i) => {
    let tex = rows[i][cols].zero ? '' : rows[i][cols].latex();
    let txt = rows[i][cols].zero ? '' : rows[i][cols].text();
    free.forEach((fc, pi) => {
      const coef = rows[i][fc].neg();
      if (coef.zero) return;
      const sign = coef.n < 0n ? '-' : (tex ? '+' : '');
      const mag = new Q(coef.n < 0n ? -coef.n : coef.n, coef.d);
      tex += `${sign}${mag.n === 1n && mag.d === 1n ? '' : mag.latex()}${params[pi]}`;
      txt += `${sign}${mag.n === 1n && mag.d === 1n ? '' : mag.text() + '*'}t${pi + 1}`;
    });
    return { c, tex: tex || '0', txt: txt || '0' };
  });
  const tex = [...exprs.map((e) => `${names[e.c]} = ${e.tex}`), ...free.map((fc, i) => `${names[fc]} = ${params[i]}`)].join(',\\; ');
  const txt = [...exprs.map((e) => `${plain[e.c]} = ${e.txt}`), ...free.map((fc, i) => `${plain[fc]} = t${i + 1}`)].join(', ');
  steps.push(mkStep(k++, `Infinitely many solutions: ${free.length} free variable(s) become parameters.`, `عدد لا نهائي من الحلول: ${free.length} متغير(ات) حرة تصبح معاملات.`, augLatex(rows, cols), tex));
  return { text: `${txt} (t are free parameters)`, latex: tex, steps };
}

// ───────────────────────── number display ─────────────────────────

function ratText(math: MathJsInstance, x: number, maxDen = 2000): { text: string; latex: string } {
  if (Math.abs(x) < 1e-10) return { text: '0', latex: '0' };
  const raw = math.fraction(x) as unknown as { s: number | bigint; n: number | bigint; d: number | bigint };
  const f = { s: Number(raw.s), n: Number(raw.n), d: Number(raw.d) }; // fraction.js v5 uses BigInt fields
  if (f.d <= maxDen && Math.abs(f.s * f.n / f.d - x) < 1e-9 * Math.max(1, Math.abs(x))) {
    const sign = f.s < 0 ? '-' : '';
    return f.d === 1 ? { text: `${sign}${f.n}`, latex: `${sign}${f.n}` } : { text: `${sign}${f.n}/${f.d}`, latex: `${sign}\\frac{${f.n}}{${f.d}}` };
  }
  const s = String(Number(x.toPrecision(6)));
  return { text: s, latex: s };
}

// ───────────────────────── Taylor / Maclaurin ─────────────────────────

export function taylorSeries(math: MathJsInstance, expr: string, variable: string, aExpr: string, nRaw: string, scope: Record<string, unknown>): SymbolicResult {
  const n = Number(nRaw);
  if (!Number.isInteger(n) || n < 0 || n > 20) throw new Error('taylor: the order n must be an integer between 0 and 20.');
  const a = Number(math.evaluate(aExpr, { ...scope }));
  if (!Number.isFinite(a)) throw new Error('taylor: the expansion point must be a finite number.');
  const steps: Step[] = [];
  let node = math.parse(expr);
  let fact = 1;
  const terms: { c: number; k: number }[] = [];
  const v = variable;
  for (let k = 0; k <= n; k++) {
    if (k > 0) {
      try { node = math.derivative(node, v); } catch { throw new Error(`taylor: cannot differentiate the expression symbolically at order ${k}.`); }
      fact *= k;
    }
    const value = Number(math.evaluate(node.toString(), { ...scope, [v]: a }));
    if (!Number.isFinite(value)) throw new Error(`taylor: the derivative of order ${k} is undefined at ${v} = ${a}; no Taylor series exists there.`);
    const c = value / fact;
    terms.push({ c, k });
    const r = ratText(math, c);
    steps.push(mkStep(k + 1, `Order ${k}: f^(${k})(${a}) / ${k}! = ${r.text}.`, `الرتبة ${k}: f^(${k})(${a}) / ${k}! = ${r.text}.`, `f^{(${k})}(${v}) = ${safe(math, node.toString())}`, `\\frac{f^{(${k})}(${a})}{${k}!} = ${r.latex}`));
  }
  const base = a === 0 ? v : `(${v} - ${a})`;
  const baseTex = a === 0 ? v : `(${v}${a < 0 ? '+' : '-'}${Math.abs(a)})`;
  const live = terms.filter((t) => Math.abs(t.c) > 1e-12);
  if (!live.length) return { text: '0', latex: '0', steps };
  let text = '', latex = '';
  live.forEach((t, i) => {
    const r = ratText(math, Math.abs(t.c));
    const sign = t.c < 0 ? '-' : (i ? '+' : '');
    const isOne = r.text === '1';
    const pw = t.k === 0 ? '' : t.k === 1 ? base : `${base}^${t.k}`;
    const pwTex = t.k === 0 ? '' : t.k === 1 ? baseTex : `${baseTex}^{${t.k}}`;
    text += `${i ? ' ' : ''}${sign}${i ? ' ' : ''}${t.k === 0 ? r.text : isOne ? pw : `${r.text}*${pw}`}`;
    latex += `${sign}${t.k === 0 ? r.latex : isOne ? pwTex : `${r.latex}${pwTex}`}`;
  });
  text += ` + O(${base}^${n + 1})`;
  latex += `+O\\left(${baseTex}^{${n + 1}}\\right)`;
  return { text: text.replace(/\s+/g, ' ').trim(), latex, steps };
}

function safe(math: MathJsInstance, s: string): string { try { return math.parse(s).toTex(); } catch { return s; } }

// ───────────────────────── polynomial helpers ─────────────────────────

function polyDivRem(num: Poly, den: Poly): { q: Poly; r: Poly } {
  let r = trimPoly(num).slice();
  const d = trimPoly(den);
  if (!d.length) throw new Error('Division by the zero polynomial.');
  const q: Poly = new Array(Math.max(0, r.length - d.length + 1)).fill(0);
  while (r.length >= d.length && r.length > 0) {
    const coef = r[r.length - 1] / d[d.length - 1];
    const shift = r.length - d.length;
    q[shift] = coef;
    for (let i = 0; i < d.length; i++) r[shift + i] -= coef * d[i];
    r = trimPoly(r.slice(0, -1).concat([0]).slice(0, r.length - 1));
  }
  return { q: trimPoly(q), r: trimPoly(r) };
}

function toPoly(math: MathJsInstance, expr: string, variable?: string) {
  const p = parsePolynomial(math, expr, variable);
  if (!p) throw new Error(`"${expr}" is not a polynomial in ${variable ?? 'x'}.`);
  return p;
}

export function polyGcdLcm(math: MathJsInstance, aExpr: string, bExpr: string, variable: string | undefined, mode: 'gcd' | 'lcm'): SymbolicResult {
  const A = toPoly(math, aExpr, variable), B = toPoly(math, bExpr, variable || A.variable);
  const v = A.variable;
  const steps: Step[] = [];
  let a = A.poly.slice(), b = B.poly.slice();
  if (!a.length || !b.length) throw new Error('Polynomials must be non-zero.');
  steps.push(mkStep(1, 'Euclidean algorithm: repeatedly replace (a, b) by (b, a mod b).', 'خوارزمية إقليدس: نستبدل (a, b) بـ (b, a mod b) تكراراً.', `a = ${polyToLatex(a, v)},\\; b = ${polyToLatex(b, v)}`, ''));
  let guard = 0;
  while (b.length) {
    const { r } = polyDivRem(a, b);
    steps.push(mkStep(steps.length + 1, `Remainder of dividing by ${polyToText(b, v)}.`, `باقي القسمة على ${polyToText(b, v)}.`, `\\left(${polyToLatex(a, v)}\\right) \\bmod \\left(${polyToLatex(b, v)}\\right)`, r.length ? polyToLatex(r, v) : '0'));
    a = b; b = r;
    if (++guard > 100) throw new Error('Euclidean algorithm did not terminate (numerical issue).');
  }
  const lead = a[a.length - 1];
  const g = a.map((c) => c / lead); // monic
  if (mode === 'gcd') {
    return { text: polyToText(g, v), latex: polyToLatex(g, v), steps: [...steps, mkStep(steps.length + 1, 'Make the last non-zero remainder monic: this is the GCD.', 'نجعل آخر باقٍ غير صفري أحادياً: هذا هو القاسم المشترك الأكبر.', '', polyToLatex(g, v))] };
  }
  const prod = polyMul(A.poly, B.poly);
  const { q } = polyDivRem(prod, g);
  const ql = q[q.length - 1];
  const lcm = q.map((c) => c / ql);
  return { text: polyToText(lcm, v), latex: polyToLatex(lcm, v), steps: [...steps, mkStep(steps.length + 1, 'LCM = (a·b) / GCD, made monic.', 'المضاعف المشترك الأصغر = (a·b) / القاسم المشترك الأكبر.', `\\gcd = ${polyToLatex(g, v)}`, polyToLatex(lcm, v))] };
}

// ───────────────────────── partial fractions ─────────────────────────

export function partialFractions(math: MathJsInstance, numExpr: string, denExpr: string, variable?: string): SymbolicResult {
  const N = toPoly(math, numExpr, variable), D = toPoly(math, denExpr, variable || undefined);
  const v = D.variable === 'x' && N.variable !== 'x' ? N.variable : D.variable;
  let num = N.poly, den = D.poly;
  if (!den.length || den.length < 2) throw new Error('partfrac: the denominator must have degree ≥ 1.');
  const steps: Step[] = [];
  let k = 1;
  steps.push(mkStep(k++, 'Start with the rational function.', 'نبدأ بالدالة الكسرية.', '', `\\frac{${polyToLatex(num, v)}}{${polyToLatex(den, v)}}`));
  let polyPart: Poly = [];
  if (num.length >= den.length) {
    const { q, r } = polyDivRem(num, den);
    polyPart = q; num = r;
    steps.push(mkStep(k++, 'Degree of numerator ≥ degree of denominator: divide first (polynomial part + proper fraction).', 'درجة البسط ≥ درجة المقام: نقسم أولاً (جزء كثير حدود + كسر فعلي).', '', `${polyToLatex(q, v)} + \\frac{${num.length ? polyToLatex(num, v) : '0'}}{${polyToLatex(den, v)}}`));
  }
  const lead = den[den.length - 1];
  const monic = den.map((c) => c / lead);
  const roots = solvePolynomialRootsComplex(monic.slice().reverse().map((c) => ({ re: c, im: 0 })));
  const tol = 1e-5;
  const real: { r: number; m: number }[] = [];
  const cplx: { re: number; im: number; m: number }[] = [];
  const used = new Array(roots.length).fill(false);
  roots.forEach((z, i) => {
    if (used[i]) return;
    let m = 1; used[i] = true;
    roots.forEach((w, j) => { if (!used[j] && Math.hypot(z.re - w.re, z.im - w.im) < tol * 10) { used[j] = true; m++; } });
    if (Math.abs(z.im) < tol) real.push({ r: Math.abs(z.re) < 1e-9 ? 0 : z.re, m });
    else if (z.im > 0) cplx.push({ re: z.re, im: z.im, m });
  });
  if (real.reduce((s, x) => s + x.m, 0) + 2 * cplx.reduce((s, x) => s + x.m, 0) !== monic.length - 1) throw new Error('partfrac: could not factor the denominator reliably (numerical root clustering). No closed form is given.');
  const factors: { poly: Poly; m: number; label: string; tex: string; kind: 'lin' | 'quad' }[] = [
    ...real.map((x) => { const rr = ratText(math, x.r); return { poly: [-x.r, 1], m: x.m, kind: 'lin' as const, label: x.r === 0 ? v : `(${v}${x.r < 0 ? '+' : '-'}${ratText(math, Math.abs(x.r)).text})`, tex: x.r === 0 ? v : `\\left(${v}${x.r < 0 ? '+' : '-'}${ratText(math, Math.abs(x.r)).latex}\\right)` } ; }),
    ...cplx.map((x) => { const p = -2 * x.re, q = x.re ** 2 + x.im ** 2; const pl = polyToText([q, p, 1], v); return { poly: [q, p, 1], m: x.m, kind: 'quad' as const, label: `(${pl})`, tex: `\\left(${polyToLatex([q, p, 1], v)}\\right)` }; }),
  ];
  steps.push(mkStep(k++, 'Factor the denominator (roots found numerically and rounded to simple rationals when possible).', 'نحلل المقام (الجذور تُحسب عددياً وتُقرّب إلى كسور بسيطة عند الإمكان).', '', `${lead !== 1 ? ratText(math, lead).latex : ''}${factors.map((f) => f.m > 1 ? `${f.tex}^{${f.m}}` : f.tex).join('')}`));
  if (!num.length) return { text: polyToText(polyPart, v) || '0', latex: polyToLatex(polyPart, v) || '0', steps };
  // unknowns
  type Unknown = { f: number; k: number; kind: 'A' | 'B' | 'C' };
  const unknowns: Unknown[] = [];
  factors.forEach((f, fi) => { for (let kk = 1; kk <= f.m; kk++) { if (f.kind === 'lin') unknowns.push({ f: fi, k: kk, kind: 'A' }); else { unknowns.push({ f: fi, k: kk, kind: 'B' }); unknowns.push({ f: fi, k: kk, kind: 'C' }); } } });
  const powPoly = (p: Poly, e: number) => { let out: Poly = [1]; for (let i = 0; i < e; i++) out = polyMul(out, p); return out; };
  const columns = unknowns.map((u) => {
    // basis polynomial: den_monic / factor^k × (1 | x)
    let rest: Poly = [1];
    factors.forEach((f, fi) => { rest = polyMul(rest, powPoly(f.poly, fi === u.f ? f.m - u.k : f.m)); });
    return u.kind === 'B' ? polyMul(rest, [0, 1]) : rest;
  });
  const size = monic.length - 1;
  const target = num.map((c) => c / lead);
  const M = Array.from({ length: size }, (_, i) => columns.map((c) => c[i] ?? 0));
  const rhs = Array.from({ length: size }, (_, i) => target[i] ?? 0);
  let sol: number[];
  try { sol = (math.lusolve(M, rhs) as unknown as number[][]).map((r) => r[0]); }
  catch { throw new Error('partfrac: the coefficient system is singular; no decomposition was produced.'); }
  steps.push(mkStep(k++, 'Write the decomposition with unknown constants and match coefficients of equal powers (a linear system).', 'نكتب التحليل بثوابت مجهولة ونطابق معاملات القوى المتساوية (نظام خطي).', '', `\\text{${unknowns.length} unknowns}`));
  const termTex: string[] = [], termTxt: string[] = [];
  factors.forEach((f, fi) => {
    for (let kk = 1; kk <= f.m; kk++) {
      const den1 = kk > 1 ? `${f.tex}^{${kk}}` : f.tex;
      const den1t = kk > 1 ? `${f.label}^${kk}` : f.label;
      if (f.kind === 'lin') {
        const c = sol[unknowns.findIndex((u) => u.f === fi && u.k === kk && u.kind === 'A')];
        if (Math.abs(c) < 1e-10) continue;
        const r = ratText(math, c);
        termTex.push(`\\frac{${r.latex}}{${den1}}`); termTxt.push(`(${r.text})/${den1t}`);
      } else {
        const b = sol[unknowns.findIndex((u) => u.f === fi && u.k === kk && u.kind === 'B')];
        const c = sol[unknowns.findIndex((u) => u.f === fi && u.k === kk && u.kind === 'C')];
        const nt = polyToLatex([c, b], v), ntx = polyToText([c, b], v);
        if (Math.abs(b) < 1e-10 && Math.abs(c) < 1e-10) continue;
        termTex.push(`\\frac{${nt}}{${den1}}`); termTxt.push(`(${ntx})/${den1t}`);
      }
    }
  });
  const lc = lead === 1 ? '' : '';
  const pp = polyPart.length ? polyToText(polyPart, v) : '';
  const ppTex = polyPart.length ? polyToLatex(polyPart, v) : '';
  const text = [pp, ...termTxt].filter(Boolean).join(' + ').replace(/\+ -/g, '- ');
  const latex = [ppTex, ...termTex].filter(Boolean).join(' + ').replace(/\+ -/g, '- ') + lc;
  steps.push(mkStep(k++, 'Solve for the constants and substitute them back.', 'نحل لإيجاد الثوابت ونعوّضها.', '', latex));
  return { text, latex, steps };
}
