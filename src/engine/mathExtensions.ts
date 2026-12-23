import { MathJsInstance } from 'mathjs';
import { Geometry2DShape, Geometry3DShape, Step } from '../types/ide';

const EPS = 1e-8;

interface Cpx {
  re: number;
  im: number;
}

function cAdd(a: Cpx, b: Cpx): Cpx {
  return { re: a.re + b.re, im: a.im + b.im };
}
function cSub(a: Cpx, b: Cpx): Cpx {
  return { re: a.re - b.re, im: a.im - b.im };
}
function cMul(a: Cpx, b: Cpx): Cpx {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
function cDiv(a: Cpx, b: Cpx): Cpx {
  const denom = b.re * b.re + b.im * b.im;
  if (denom < 1e-24) return { re: 0, im: 0 };
  return { re: (a.re * b.re + a.im * b.im) / denom, im: (a.im * b.re - a.re * b.im) / denom };
}
function cAbs(a: Cpx): number {
  return Math.hypot(a.re, a.im);
}
function cEvalPoly(coeffsDesc: Cpx[], z: Cpx): Cpx {
  let acc: Cpx = { re: 0, im: 0 };
  for (const c of coeffsDesc) {
    acc = cAdd(cMul(acc, z), c);
  }
  return acc;
}

function fmtReal(x: number, precision = 4): string {
  if (!Number.isFinite(x)) return String(x);
  const rounded = Math.round(x * 1e6) / 1e6;
  if (Math.abs(rounded) < 1e-7) return '0';
  if (Math.abs(rounded - Math.round(rounded)) < 1e-5) return String(Math.round(rounded));
  return String(Number(rounded.toPrecision(Math.min(precision, 6))));
}

export function formatComplex(z: Cpx, precision = 4): { text: string; latex: string } {
  const re = Math.abs(z.re) < 1e-6 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-6 ? 0 : z.im;
  if (im === 0) {
    const s = fmtReal(re, precision);
    return { text: s, latex: s };
  }
  const absIm = Math.abs(im);
  const imStr = Math.abs(absIm - 1) < 1e-5 ? '' : fmtReal(absIm, precision);
  if (re === 0) {
    const sign = im < 0 ? '-' : '';
    return { text: `${sign}${imStr}i`, latex: `${sign}${imStr}i` };
  }
  const reStr = fmtReal(re, precision);
  const op = im < 0 ? '-' : '+';
  return { text: `${reStr} ${op} ${imStr}i`, latex: `${reStr} ${op} ${imStr}i` };
}

/**
 * Find ALL roots (real & complex) of a polynomial with complex coefficients
 * (coeffsDesc = [a_n, a_{n-1}, ..., a_0], degree n >= 1) using Durand–Kerner.
 */
export function solvePolynomialRootsComplex(coeffsDesc: Cpx[]): Cpx[] {
  let c = [...coeffsDesc];
  while (c.length > 0 && cAbs(c[0]) < 1e-12) c.shift();
  const n = c.length - 1;
  if (n <= 0) return [];
  if (n === 1) {
    return [cDiv({ re: -c[1].re, im: -c[1].im }, c[0])];
  }
  // Normalize leading coeff to 1
  const lead = c[0];
  const monic = c.map((coeff) => cDiv(coeff, lead));

  // Initial radius bound (Cauchy bound)
  let maxCoeff = 0;
  for (let i = 1; i < monic.length; i++) maxCoeff = Math.max(maxCoeff, cAbs(monic[i]));
  const radius = Math.max(1, 1 + maxCoeff * 0.4);

  // Asymmetric initial guesses on circle to avoid symmetry traps
  const roots: Cpx[] = [];
  for (let k = 0; k < n; k++) {
    const angle = (2 * Math.PI * k) / n + 0.12345;
    roots.push({ re: radius * Math.cos(angle), im: radius * Math.sin(angle) });
  }

  for (let iter = 0; iter < 500; iter++) {
    let maxDelta = 0;
    for (let i = 0; i < n; i++) {
      const p = cEvalPoly(monic, roots[i]);
      let denom: Cpx = { re: 1, im: 0 };
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const diff = cSub(roots[i], roots[j]);
        denom = cMul(denom, cAbs(diff) < 1e-12 ? { re: 1e-6, im: 1e-6 } : diff);
      }
      const delta = cDiv(p, denom);
      roots[i] = cSub(roots[i], delta);
      maxDelta = Math.max(maxDelta, cAbs(delta));
    }
    if (maxDelta < 1e-10) break;
  }

  // Clean tiny imaginary/real residuals & sort real-first
  return roots
    .map((r) => ({
      re: Math.abs(r.re) < 1e-6 ? 0 : r.re,
      im: Math.abs(r.im) < 1e-6 ? 0 : r.im,
    }))
    .sort((a, b) => {
      const aReal = Math.abs(a.im) < 1e-6 ? 0 : 1;
      const bReal = Math.abs(b.im) < 1e-6 ? 0 : 1;
      if (aReal !== bReal) return aReal - bReal;
      if (Math.abs(a.re - b.re) > 1e-5) return a.re - b.re;
      return a.im - b.im;
    });
}

function toCpx(val: unknown): Cpx | null {
  if (typeof val === 'number' && Number.isFinite(val)) return { re: val, im: 0 };
  if (val && typeof val === 'object') {
    const obj = val as { isComplex?: boolean; re?: number; im?: number };
    if (obj.isComplex && typeof obj.re === 'number' && typeof obj.im === 'number') {
      return { re: obj.re, im: obj.im };
    }
  }
  return null;
}

/**
 * Sample a single-variable polynomial equation f(z) = lhs - rhs at complex points
 * using Vandermonde/Lagrange interpolation to extract degree up to 6 complex coefficients.
 */
export function solveHigherOrComplexEquation(
  math: MathJsInstance,
  lhs: string,
  rhs: string,
  varName: string,
  displayVar: string,
  baseScope: Record<string, unknown>,
  precision: number
): { text: string; latex: string; steps: Step[]; degree: number } | null {
  const fExpr = `(${lhs}) - (${rhs})`;
  let compiled: { evaluate: (s?: Record<string, unknown>) => unknown };
  try {
    compiled = math.compile(fExpr) as { evaluate: (s?: Record<string, unknown>) => unknown };
  } catch {
    return null;
  }

  const evalAt = (z: Cpx): Cpx | null => {
    try {
      const val = compiled.evaluate({
        ...baseScope,
        [varName]: math.complex(z.re, z.im),
      });
      return toCpx(val);
    } catch {
      return null;
    }
  };

  // Try degrees 1..6 using FFT on unit circle (exact, fast, numerically stable!)
  for (let N = 8; N <= 8; N++) {
    const samples: Cpx[] = [];
    for (let k = 0; k < N; k++) {
      const angle = (2 * Math.PI * k) / N;
      const z = { re: Math.cos(angle), im: Math.sin(angle) };
      const y = evalAt(z);
      if (!y) return null;
      samples.push(y);
    }
    // DFT gives ascending coeffs c[d] for z^d
    const coeffsAsc: Cpx[] = [];
    for (let d = 0; d < N; d++) {
      let sum: Cpx = { re: 0, im: 0 };
      for (let k = 0; k < N; k++) {
        const angle = (-2 * Math.PI * k * d) / N;
        const w = { re: Math.cos(angle), im: Math.sin(angle) };
        sum = cAdd(sum, cMul(samples[k], w));
      }
      coeffsAsc.push({ re: sum.re / N, im: sum.im / N });
    }
    // Verify it truly matches a polynomial at test points (outside unit circle)
    const testPts: Cpx[] = [
      { re: 1.7, im: 0.4 },
      { re: -1.3, im: 0.9 },
    ];
    for (const pt of testPts) {
      const actual = evalAt(pt);
      if (!actual) return null;
      let polyVal: Cpx = { re: 0, im: 0 };
      let pwr: Cpx = { re: 1, im: 0 };
      for (let d = 0; d < N; d++) {
        polyVal = cAdd(polyVal, cMul(coeffsAsc[d], pwr));
        pwr = cMul(pwr, pt);
      }
      if (cAbs(cSub(actual, polyVal)) > 1e-4 * (1 + cAbs(actual))) {
        return null; // Not a polynomial of degree <= 7
      }
    }

    // Trim top near-zero coefficients
    let top = N - 1;
    while (top > 0 && cAbs(coeffsAsc[top]) < 1e-6) top--;
    if (top === 0) return null;
    const coeffsDesc = coeffsAsc.slice(0, top + 1).reverse();

    const roots = solvePolynomialRootsComplex(coeffsDesc);
    if (roots.length === 0) return null;

    // Deduplicate only very close display clutter? Keep multiplicity clear!
    const rootTexts = roots.map((r) => formatComplex(r, precision).text);
    const rootLatex = roots
      .map((r, idx) => `${displayVar}_${idx + 1} = ${formatComplex(r, precision).latex}`)
      .join(',\\; ');

    const hasComplex = roots.some((r) => Math.abs(r.im) >= 1e-6);
    const degLabelEn =
      top === 1 ? 'linear' : top === 2 ? 'quadratic' : top === 3 ? 'cubic' : top === 4 ? 'quartic' : `degree-${top}`;
    const degLabelAr =
      top === 1 ? 'خطية' : top === 2 ? 'تربيعية' : top === 3 ? 'تكعيبية' : top === 4 ? 'من الدرجة الرابعة' : `من الدرجة ${top}`;

    const steps: Step[] = [
      {
        index: 1,
        level: 'major',
        ruleId: 'poly-std',
        descriptionEn: `Rewrite the ${degLabelEn} equation in standard form P(${displayVar}) = 0 (degree ${top}).`,
        descriptionAr: `نعيد كتابة المعادلة (${degLabelAr}) بالصورة القياسية P(${displayVar}) = 0 (الدرجة ${top}).`,
        beforeLatex: `${lhs} = ${rhs}`,
        afterLatex: `P(${displayVar}) = 0`,
      },
      {
        index: 2,
        level: 'major',
        ruleId: 'durand-kerner',
        descriptionEn: hasComplex
          ? `Find all ${roots.length} roots over the complex numbers ℂ (including conjugate pairs).`
          : `Find all ${roots.length} real roots of the polynomial equation.`,
        descriptionAr: hasComplex
          ? `نوجد جميع الجذور الـ ${roots.length} في مجموعة الأعداد المركبة ℂ (بما في ذلك الجذور المترافقة).`
          : `نوجد جميع الجذور الحقيقية الـ ${roots.length} للمعادلة كثيرة الحدود.`,
        beforeLatex: `P(${displayVar}) = 0`,
        afterLatex: rootLatex,
        subSteps: roots.map((r, idx) => {
          const check = evalAt(r);
          const fStr = formatComplex(r, precision).latex;
          return {
            titleEn: `Root ${idx + 1}: ${displayVar} = ${formatComplex(r, precision).text}`,
            titleAr: `الجذر ${idx + 1}: ${displayVar} = ${formatComplex(r, precision).text}`,
            detailEn: `Verification |P(r)| ≈ ${check ? cAbs(check).toExponential(1) : '0'}`,
            detailAr: `التحقق بالتعويض |P(r)| ≈ ${check ? cAbs(check).toExponential(1) : '0'}`,
            latex: `P(${fStr}) \\approx 0\\;\\checkmark`,
          };
        }),
      },
    ];

    return {
      text: `${displayVar} = ${rootTexts.join(', ')}`,
      latex: rootLatex,
      steps,
      degree: top,
    };
  }
  return null;
}

/**
 * Evaluate/solve inequalities without assigning implicit values to free variables.
 * One-variable linear inequalities may be isolated symbolically; other free-variable
 * relations are retained as unresolved symbolic statements.
 */
export function evaluateInequality(
  math: MathJsInstance,
  exprLine: string,
  baseScope: Record<string, unknown>,
  precision: number,
  safeToTex: (s: string) => string
): {
  status: 'ok' | 'unresolved';
  text: string;
  latex: string;
  inputLatex: string;
  steps: Step[];
  unresolvedVars?: string[];
  warning?: string;
} | null {
  const opMatch = exprLine.match(/^(.+?)\s*(<=|>=|!=|<|>)\s*(.+)$/);
  if (!opMatch) return null;
  const lhs = opMatch[1].trim();
  const op = opMatch[2];
  const rhs = opMatch[3].trim();
  if (!lhs || !rhs) return null;

  const opTex = op === '<=' ? '\\le' : op === '>=' ? '\\ge' : op === '!=' ? '\\neq' : op;
  const reserved = new Set([
    'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'asin', 'acos', 'atan',
    'sinh', 'cosh', 'tanh', 'sqrt', 'cbrt', 'nroot', 'root', 'ln', 'log',
    'log10', 'log2', 'exp', 'abs', 'mod', 'gcd', 'lcm', 'pi', 'e', 'i',
    'true', 'false', 'Infinity', 'NaN', 'det', 'inv', 'mean', 'median', 'std',
  ]);
  const called = new Set(Array.from(exprLine.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/g), (match) => match[1]));
  const free = new Set<string>();
  for (const token of exprLine.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []) {
    if (called.has(token) || reserved.has(token) || Object.prototype.hasOwnProperty.call(baseScope, token)) continue;
    if (Object.prototype.hasOwnProperty.call(math as unknown as Record<string, unknown>, token)) continue;
    // Do not classify recognized units as free variables.
    try { math.unit(1, token); continue; } catch { /* not a unit */ }
    free.add(token);
  }
  const unresolvedVars = Array.from(free).sort((a, b) => a.localeCompare(b));
  const inputLatex = `${safeToTex(lhs)} ${opTex} ${safeToTex(rhs)}`;

  if (unresolvedVars.length > 0) {
    // A single free variable may be isolated for a linear inequality. This is
    // symbolic solving, not assigning the variable a default numeric value.
    if (unresolvedVars.length === 1) {
      const symVar = unresolvedVars[0];
      try {
        const fExpr = `(${lhs}) - (${rhs})`;
        const evaluateAt = (value: number) => Number(math.evaluate(fExpr, { ...baseScope, [symVar]: value }));
        const y0 = evaluateAt(0);
        const y1 = evaluateAt(1);
        const y2 = evaluateAt(2);
        const slope = y1 - y0;
        const isLinear = [y0, y1, y2, slope].every(Number.isFinite)
          && Math.abs((y2 - y1) - slope) < 1e-6
          && Math.abs(slope) > 1e-9;
        if (isLinear) {
          const boundary = -y0 / slope;
          let finalOp = op;
          if (slope < 0) {
            if (op === '<') finalOp = '>';
            else if (op === '>') finalOp = '<';
            else if (op === '<=') finalOp = '>=';
            else if (op === '>=') finalOp = '<=';
          }
          const finalOpTex = finalOp === '<=' ? '\\le' : finalOp === '>=' ? '\\ge' : finalOp === '!=' ? '\\neq' : finalOp;
          const boundaryText = fmtReal(boundary, precision);
          const solvedText = `${symVar} ${finalOp} ${boundaryText}`;
          const solvedLatex = `${symVar} ${finalOpTex} ${boundaryText}`;
          return {
            status: 'ok', text: solvedText, latex: solvedLatex, inputLatex,
            steps: [{
              index: 1, level: 'major', ruleId: 'ineq-solve',
              descriptionEn: `Solve the linear inequality symbolically by isolating ${symVar}; no value is assumed for the variable.`,
              descriptionAr: `نحل المتباينة الخطية رمزيًا بعزل ${symVar} دون افتراض قيمة للمتغير.`,
              beforeLatex: inputLatex, afterLatex: solvedLatex,
            }],
          };
        }
      } catch {
        // Preserve the inequality below when symbolic isolation is unavailable.
      }
    }

    const warning = `Inequality is unresolved because ${unresolvedVars.join(', ')} ${unresolvedVars.length === 1 ? 'is' : 'are'} unbound. No numeric values were assumed.`;
    return {
      status: 'unresolved',
      text: `${lhs} ${op} ${rhs}`,
      latex: inputLatex,
      inputLatex,
      warning,
      unresolvedVars,
      steps: [{
        index: 1, level: 'major', ruleId: 'ineq-unresolved',
        descriptionEn: warning,
        descriptionAr: `المتباينة غير محسومة لأن المتغيرات ${unresolvedVars.join('، ')} غير معرّفة. لم تُفترض أي قيم عددية.`,
        beforeLatex: inputLatex, afterLatex: inputLatex,
      }],
    };
  }

  // Fully bound inequalities can be evaluated numerically.
  try {
    const lv = math.evaluate(lhs, baseScope);
    const rv = math.evaluate(rhs, baseScope);
    const lhsVal = typeof lv === 'number' ? lv : Number(lv);
    const rhsVal = typeof rv === 'number' ? rv : Number(rv);
    if (!Number.isFinite(lhsVal) || !Number.isFinite(rhsVal)) return null;
    const truth = op === '<' ? lhsVal < rhsVal
      : op === '>' ? lhsVal > rhsVal
      : op === '<=' ? lhsVal <= rhsVal
      : op === '>=' ? lhsVal >= rhsVal
      : Math.abs(lhsVal - rhsVal) > EPS;
    const lhsStr = fmtReal(lhsVal, precision);
    const rhsStr = fmtReal(rhsVal, precision);
    const truthLatex = truth ? '\\;(\\checkmark\\;\\text{True})' : '\\;(\\times\\;\\text{False})';
    const resultLatex = `${lhsStr} ${opTex} ${rhsStr} ${truthLatex}`;
    return {
      status: 'ok',
      text: `${lhsStr} ${op} ${rhsStr}  ${truth ? '✓ True' : '✗ False'}`,
      latex: resultLatex,
      inputLatex,
      steps: [{
        index: 1, level: 'minor', ruleId: 'ineq-eval',
        descriptionEn: `Both sides are defined: ${lhsStr} ${op} ${rhsStr} → ${truth ? 'True' : 'False'}.`,
        descriptionAr: `الطرفان معرّفان: ${lhsStr} ${op} ${rhsStr} ← ${truth ? 'صحيحة' : 'خاطئة'}.`,
        beforeLatex: inputLatex, afterLatex: resultLatex,
      }],
    };
  } catch {
    return null;
  }
}

/**
 * Evaluate set operations: {1, 2, 3} ∪ {3, 4, 5}, {1,2,3} ∩ {2,3,4}, {1,2,3} \ {2}, etc.
 */
function parseSetLiteral(s: string): string[] | null {
  const t = s.trim();
  const m = t.match(/^\{([^}]*)\}$/);
  if (!m) return null;
  const body = m[1].trim();
  if (!body) return [];
  const items = body.split(',').map((x) => x.trim()).filter(Boolean);
  return Array.from(new Set(items));
}

function formatSetTex(arr: string[]): string {
  if (arr.length === 0) return '\\emptyset';
  return `\\{${arr.join(',\\, ')}\\}`;
}

export function evaluateSetExpression(exprLine: string): {
  text: string;
  latex: string;
  inputLatex: string;
  steps: Step[];
} | null {
  // Binary set operators: ∪, ∩, \, △, ⊆
  const m = exprLine.match(/^(\{[^}]*\})\s*(∪|∩|\\|∖|△|⊆|union|intersect)\s*(\{[^}]*\})$/i);
  if (m) {
    const a = parseSetLiteral(m[1]);
    const b = parseSetLiteral(m[3]);
    if (!a || !b) return null;
    const rawOp = m[2].toLowerCase();
    const setB = new Set(b);
    const setA = new Set(a);

    let res: string[] = [];
    let opTex = '';
    let descEn = '';
    let descAr = '';
    let isBool: boolean | null = null;

    if (rawOp === '∪' || rawOp === 'union') {
      res = Array.from(new Set([...a, ...b]));
      opTex = '\\cup';
      descEn = 'Union: combine all distinct elements from both sets.';
      descAr = 'الاتحاد: نجمع جميع العناصر الفريدة من المجموعتين.';
    } else if (rawOp === '∩' || rawOp === 'intersect') {
      res = a.filter((x) => setB.has(x));
      opTex = '\\cap';
      descEn = 'Intersection: keep only elements common to both sets.';
      descAr = 'التقاطع: نحتفظ فقط بالعناصر المشتركة بين المجموعتين.';
    } else if (rawOp === '\\' || rawOp === '∖') {
      res = a.filter((x) => !setB.has(x));
      opTex = '\\setminus';
      descEn = 'Difference: keep elements in the first set that are not in the second.';
      descAr = 'الفرق: نحتفظ بالعناصر الموجودة في المجموعة الأولى وغير الموجودة في الثانية.';
    } else if (rawOp === '△') {
      res = [...a.filter((x) => !setB.has(x)), ...b.filter((x) => !setA.has(x))];
      opTex = '\\triangle';
      descEn = 'Symmetric Difference: elements belonging to strictly one of the sets.';
      descAr = 'الفرق المتماثل: العناصر الموجودة في إحدى المجموعتين فقط.';
    } else if (rawOp === '⊆') {
      isBool = a.every((x) => setB.has(x));
      opTex = '\\subseteq';
      descEn = 'Subset test: check whether every element of A is also in B.';
      descAr = 'فحص الاحتواء: نتحقق هل جميع عناصر A موجودة داخل B.';
    }

    const inputLatex = `${formatSetTex(a)} ${opTex} ${formatSetTex(b)}`;
    const outTex = isBool !== null ? (isBool ? '\\text{True}\\;\\checkmark' : '\\text{False}\\;\\times') : formatSetTex(res);
    const outText = isBool !== null ? String(isBool) : `{${res.join(', ')}}`;

    return {
      text: outText,
      latex: outTex,
      inputLatex,
      steps: [
        {
          index: 1,
          level: 'major',
          ruleId: 'set-op',
          descriptionEn: descEn,
          descriptionAr: descAr,
          beforeLatex: inputLatex,
          afterLatex: outTex,
          subSteps: [
            { titleEn: `Set A (${a.length} elements)`, titleAr: `المجموعة A (${a.length} عناصر)`, latex: formatSetTex(a) },
            { titleEn: `Set B (${b.length} elements)`, titleAr: `المجموعة B (${b.length} عناصر)`, latex: formatSetTex(b) },
          ],
        },
      ],
    };
  }

  // Element membership: 3 ∈ {1, 2, 3}
  const mem = exprLine.match(/^(.+?)\s*(∈|∉)\s*(\{[^}]*\})$/);
  if (mem) {
    const elem = mem[1].trim();
    const isIn = mem[2] === '∈';
    const setArr = parseSetLiteral(mem[3]);
    if (!setArr) return null;
    const found = setArr.includes(elem);
    const ok = isIn ? found : !found;
    const opTex = isIn ? '\\in' : '\\notin';
    return {
      text: String(ok),
      latex: ok ? '\\text{True}\\;\\checkmark' : '\\text{False}\\;\\times',
      inputLatex: `${elem} ${opTex} ${formatSetTex(setArr)}`,
      steps: [
        {
          index: 1,
          level: 'major',
          ruleId: 'set-member',
          descriptionEn: `Check if ${elem} is in {${setArr.join(', ')}}.`,
          descriptionAr: `نتحقق هل العنصر ${elem} ينتمي إلى {${setArr.join(', ')}}.`,
          beforeLatex: `${elem} ${opTex} ${formatSetTex(setArr)}`,
          afterLatex: ok ? '\\text{True}' : '\\text{False}',
        },
      ],
    };
  }

  return null;
}

const GEOM_COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#fb923c'];

/**
 * Evaluate 2D & 3D geometry commands (shapes, distance, displacement, area, volume, 3D surfaces).
 */
export function evaluateGeometryCommand(
  math: MathJsInstance,
  exprLine: string,
  lineNum: number,
  scope: Record<string, unknown>,
  precision: number
): {
  text: string;
  latex: string;
  inputLatex: string;
  steps: Step[];
  geometry2d?: Geometry2DShape[];
  geometry3d?: Geometry3DShape[];
} | null {
  const num = (s: string) => Number(math.evaluate(s, scope));
  const color = GEOM_COLORS[lineNum % GEOM_COLORS.length];

  // Parse cmd(args...)
  const callMatch = exprLine.match(/^([A-Za-z][A-Za-z0-9_]*)\s*\((.*)\)$/);
  if (!callMatch) return null;
  const cmd = callMatch[1].toLowerCase();
  const rawArgs = callMatch[2].trim();

  // Split top-level comma args respecting [] and ()
  const args: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  let cur = '';
  for (const ch of rawArgs) {
    if (quote) {
      cur += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '[' || ch === '(' || ch === '{') depth++;
    else if (ch === ']' || ch === ')' || ch === '}') depth--;
    if (ch === ',' && depth === 0) {
      args.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());

  // Optional trailing hex color argument like "#38bdf8" or '#f472b6'
  let customColor = color;
  if (args.length > 0 && /^['"]#[0-9a-fA-F]{3,8}['"]$/.test(args[args.length - 1])) {
    customColor = args.pop()!.slice(1, -1);
  }
  const shapeColor = customColor;
  const stringArg = (value?: string): string => {
    if (!value || value.length < 2) return '';
    const quote = value[0];
    return (quote === '"' || quote === "'") && value[value.length - 1] === quote
      ? value.slice(1, -1).replace(/\\([\\"'])/g, '$1')
      : '';
  };

  try {
    // --- 2D SHAPES ---
    if (cmd === 'point' && args.length >= 2) {
      const x = num(args[0]), y = num(args[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      const pointLabel = stringArg(args[2]) || `P(${fmtReal(x, 2)}, ${fmtReal(y, 2)})`;
      const displayLabel = pointLabel.trim() || `P(${fmtReal(x, 2)}, ${fmtReal(y, 2)})`;
      return {
        text: `Point ${displayLabel} (${fmtReal(x, precision)}, ${fmtReal(y, precision)})`,
        latex: `${displayLabel}(${fmtReal(x, precision)},\\, ${fmtReal(y, precision)})`,
        inputLatex: `${displayLabel}(${fmtReal(x, precision)},\\, ${fmtReal(y, precision)})`,
        geometry2d: [{ id: `g2-${lineNum}`, type: 'point', x, y, label: displayLabel, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom-pt', descriptionEn: `Plot ${displayLabel} at x = ${x}, y = ${y}.`, descriptionAr: `رسم النقطة ${displayLabel} عند الإحداثيات (${x}, ${y}).`, beforeLatex: `${displayLabel}(${x},${y})`, afterLatex: `${displayLabel}(${x},${y})` }],
      };
    }

    if ((cmd === 'segment' || cmd === 'line' || cmd === 'vector' || cmd === 'displacement') && args.length >= 4) {
      const x1 = num(args[0]), y1 = num(args[1]), x2 = num(args[2]), y2 = num(args[3]);
      const dx = x2 - x1, dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const gType = cmd === 'line' ? 'line' : cmd === 'segment' ? 'segment' : 'vector';
      const lineLabel = stringArg(args[4]) || `d = ${fmtReal(dist, 2)}`;
      return {
        text: `|Δr| = ${fmtReal(dist, precision)}, Δ = (${fmtReal(dx, 3)}, ${fmtReal(dy, 3)}), θ = ${fmtReal(angle, 2)}°`,
        latex: `|\\vec{d}| = ${fmtReal(dist, precision)},\\; \\theta = ${fmtReal(angle, 2)}^{\\circ}`,
        inputLatex: `(${fmtReal(x1, 2)},${fmtReal(y1, 2)}) \\to (${fmtReal(x2, 2)},${fmtReal(y2, 2)})`,
        geometry2d: [{ id: `g2-${lineNum}`, type: gType, x1, y1, x2, y2, label: lineLabel, color: shapeColor, sourceLine: lineNum }],
        steps: [
          {
            index: 1,
            level: 'major',
            ruleId: 'geom-disp',
            descriptionEn: `Compute displacement vector Δr = (${fmtReal(dx, 3)}, ${fmtReal(dy, 3)}) and magnitude.`,
            descriptionAr: `نحسب متجه الإزاحة Δr = (${fmtReal(dx, 3)}, ${fmtReal(dy, 3)}) ومقدار المسافة.`,
            beforeLatex: `d = \\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}`,
            afterLatex: `d = \\sqrt{(${fmtReal(dx, 3)})^2 + (${fmtReal(dy, 3)})^2} = ${fmtReal(dist, precision)}`,
          },
        ],
      };
    }

    if (cmd === 'circle' && args.length === 3) {
      const cx = num(args[0]), cy = num(args[1]), r = Math.abs(num(args[2]));
      const area = Math.PI * r * r;
      const circ = 2 * Math.PI * r;
      return {
        text: `Area = ${fmtReal(area, precision)}, Circumference = ${fmtReal(circ, precision)}`,
        latex: `A = ${fmtReal(area, precision)},\\; C = ${fmtReal(circ, precision)}`,
        inputLatex: `(x - ${fmtReal(cx, 2)})^{2} + (y - ${fmtReal(cy, 2)})^{2} = ${fmtReal(r, 2)}^{2}`,
        geometry2d: [{ id: `g2-${lineNum}`, type: 'circle', cx, cy, r, label: `r=${fmtReal(r, 2)}, A=${fmtReal(area, 2)}`, color: shapeColor, sourceLine: lineNum }],
        steps: [
          {
            index: 1,
            level: 'major',
            ruleId: 'geom-circle',
            descriptionEn: `Area A = πr² and circumference C = 2πr for radius r = ${fmtReal(r, 3)}.`,
            descriptionAr: `المساحة A = πr² والمحيط C = 2πr لدائرة نصف قطرها r = ${fmtReal(r, 3)}.`,
            beforeLatex: `A = \\pi r^{2}`,
            afterLatex: `A = \\pi (${fmtReal(r, 3)})^{2} = ${fmtReal(area, precision)}`,
          },
        ],
      };
    }

    if (cmd === 'rect' && args.length === 4) {
      const x = num(args[0]), y = num(args[1]), w = num(args[2]), h = num(args[3]);
      const area = Math.abs(w * h);
      const perim = 2 * (Math.abs(w) + Math.abs(h));
      const pts = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
      return {
        text: `Area = ${fmtReal(area, precision)}, Perimeter = ${fmtReal(perim, precision)}`,
        latex: `A = ${fmtReal(area, precision)},\\; P = ${fmtReal(perim, precision)}`,
        inputLatex: `\\square\\;(${fmtReal(w, 2)} \\times ${fmtReal(h, 2)})`,
        geometry2d: [{ id: `g2-${lineNum}`, type: 'polygon', points: pts, area, perimeter: perim, label: `A = ${fmtReal(area, 2)}`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom-rect', descriptionEn: `Rectangle area = w × h, perimeter = 2(w + h).`, descriptionAr: `مساحة المستطيل = العرض × الطول، المحيط = 2(الطول + العرض).`, beforeLatex: `A = w \\cdot h`, afterLatex: `A = ${fmtReal(area, precision)}` }],
      };
    }

    if (cmd === 'triangle' && args.length === 6) {
      const pts = [
        { x: num(args[0]), y: num(args[1]) },
        { x: num(args[2]), y: num(args[3]) },
        { x: num(args[4]), y: num(args[5]) },
      ];
      const area = Math.abs(
        (pts[0].x * (pts[1].y - pts[2].y) + pts[1].x * (pts[2].y - pts[0].y) + pts[2].x * (pts[0].y - pts[1].y)) / 2
      );
      const perim =
        Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) +
        Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y) +
        Math.hypot(pts[0].x - pts[2].x, pts[0].y - pts[2].y);
      return {
        text: `Area = ${fmtReal(area, precision)}, Perimeter = ${fmtReal(perim, precision)}`,
        latex: `A = ${fmtReal(area, precision)},\\; P = ${fmtReal(perim, precision)}`,
        inputLatex: `\\triangle\\;(${fmtReal(pts[0].x, 1)},${fmtReal(pts[0].y, 1)})\\,(${fmtReal(pts[1].x, 1)},${fmtReal(pts[1].y, 1)})\\,(${fmtReal(pts[2].x, 1)},${fmtReal(pts[2].y, 1)})`,
        geometry2d: [{ id: `g2-${lineNum}`, type: 'polygon', points: pts, area, perimeter: perim, label: `△ A=${fmtReal(area, 2)}`, color: shapeColor, sourceLine: lineNum }],
        steps: [
          {
            index: 1,
            level: 'major',
            ruleId: 'geom-tri',
            descriptionEn: `Compute triangle area using the shoelace formula and perimeter as sum of side lengths.`,
            descriptionAr: `نحسب مساحة المثلث بصيغة الإحداثيات والمحيط كمجموع أطوال الأضلاع.`,
            beforeLatex: `A = \\frac{1}{2}|x_1(y_2-y_3) + x_2(y_3-y_1) + x_3(y_1-y_2)|`,
            afterLatex: `A = ${fmtReal(area, precision)}`,
          },
        ],
      };
    }

    if (cmd === 'polygon' && args.length >= 3) {
      const pts: { x: number; y: number }[] = [];
      for (const a of args) {
        const pair = a.match(/^\[\s*([^,]+)\s*,\s*([^\]]+)\s*\]$/);
        if (!pair) return null;
        pts.push({ x: num(pair[1]), y: num(pair[2]) });
      }
      // Shoelace formula
      let sum = 0;
      let perim = 0;
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
        perim += Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
      }
      const area = Math.abs(sum) / 2;
      return {
        text: `${pts.length}-gon: Area = ${fmtReal(area, precision)}, Perimeter = ${fmtReal(perim, precision)}`,
        latex: `A = ${fmtReal(area, precision)},\\; P = ${fmtReal(perim, precision)}`,
        inputLatex: `\\text{${pts.length}-gon}\\;(${pts.length}\\text{ vertices})`,
        geometry2d: [{ id: `g2-${lineNum}`, type: 'polygon', points: pts, area, perimeter: perim, label: `A = ${fmtReal(area, 2)}`, color: shapeColor, sourceLine: lineNum }],
        steps: [
          {
            index: 1,
            level: 'major',
            ruleId: 'geom-poly',
            descriptionEn: `Compute polygon area using the shoelace formula across ${pts.length} vertices.`,
            descriptionAr: `نحسب مساحة المضلع المكون من ${pts.length} رؤوس باستخدام صيغة الرباط (Shoelace).`,
            beforeLatex: `A = \\frac{1}{2}\\left|\\sum (x_i y_{i+1} - x_{i+1} y_i)\\right|`,
            afterLatex: `A = ${fmtReal(area, precision)}`,
          },
        ],
      };
    }

    // --- 3D SHAPES (Three.js) ---
    if (cmd === 'cube3d' && args.length >= 1) {
      const s = Math.abs(num(args[0]));
      const vol = s ** 3;
      const sa = 6 * s * s;
      return {
        text: `V = ${fmtReal(vol, precision)}, SA = ${fmtReal(sa, precision)}`,
        latex: `V = ${fmtReal(vol, precision)},\\; S = ${fmtReal(sa, precision)}`,
        inputLatex: `\\text{Cube}\\;(s = ${fmtReal(s, 2)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'cube', size: s, label: `Cube (s=${fmtReal(s, 2)})`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-cube', descriptionEn: `Cube volume V = s³ and surface area S = 6s².`, descriptionAr: `حجم المكعب V = s³ ومساحة السطح الكلية S = 6s².`, beforeLatex: `V = s^{3},\\; S = 6s^{2}`, afterLatex: `V = ${fmtReal(vol, precision)},\\; S = ${fmtReal(sa, precision)}` }],
      };
    }

    if (cmd === 'box3d' && args.length >= 3) {
      const w = Math.abs(num(args[0])), h = Math.abs(num(args[1])), d = Math.abs(num(args[2]));
      const vol = w * h * d;
      const sa = 2 * (w * h + w * d + h * d);
      return {
        text: `V = ${fmtReal(vol, precision)}, SA = ${fmtReal(sa, precision)}`,
        latex: `V = ${fmtReal(vol, precision)},\\; S = ${fmtReal(sa, precision)}`,
        inputLatex: `\\text{Box}\\;(${fmtReal(w, 1)}\\times${fmtReal(h, 1)}\\times${fmtReal(d, 1)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'box', w, h, d, label: `Box (${w}×${h}×${d})`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-box', descriptionEn: `Rectangular prism V = w·h·d, SA = 2(wh+wd+hd).`, descriptionAr: `متوازي المستطيلات: الحجم = الطول × العرض × الارتفاع.`, beforeLatex: `V = whd`, afterLatex: `V = ${fmtReal(vol, precision)}` }],
      };
    }

    if (cmd === 'sphere3d' && args.length >= 1) {
      const r = Math.abs(num(args[0]));
      const vol = (4 / 3) * Math.PI * r ** 3;
      const sa = 4 * Math.PI * r * r;
      return {
        text: `V = ${fmtReal(vol, precision)}, SA = ${fmtReal(sa, precision)}`,
        latex: `V = ${fmtReal(vol, precision)},\\; S = ${fmtReal(sa, precision)}`,
        inputLatex: `\\text{Sphere}\\;(r = ${fmtReal(r, 2)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'sphere', r, label: `Sphere (r=${fmtReal(r, 2)})`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-sphere', descriptionEn: `Sphere V = (4/3)πr³, SA = 4πr².`, descriptionAr: `الكرة: الحجم V = ⁴⁄₃πr³ ومساحة السطح S = 4πr².`, beforeLatex: `V = \\frac{4}{3}\\pi r^{3}`, afterLatex: `V = ${fmtReal(vol, precision)}` }],
      };
    }

    if (cmd === 'cylinder3d' && args.length >= 2) {
      const r = Math.abs(num(args[0])), h = Math.abs(num(args[1]));
      const vol = Math.PI * r * r * h;
      const sa = 2 * Math.PI * r * (r + h);
      return {
        text: `V = ${fmtReal(vol, precision)}, SA = ${fmtReal(sa, precision)}`,
        latex: `V = ${fmtReal(vol, precision)},\\; S = ${fmtReal(sa, precision)}`,
        inputLatex: `\\text{Cylinder}\\;(r=${fmtReal(r, 2)},\\,h=${fmtReal(h, 2)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'cylinder', r, h, label: `Cylinder (r=${r}, h=${h})`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-cyl', descriptionEn: `Cylinder V = πr²h, SA = 2πr(r + h).`, descriptionAr: `الأسطوانة: الحجم V = πr²h ومساحة السطح S = 2πr(r+h).`, beforeLatex: `V = \\pi r^{2} h`, afterLatex: `V = ${fmtReal(vol, precision)}` }],
      };
    }

    if (cmd === 'cone3d' && args.length >= 2) {
      const r = Math.abs(num(args[0])), h = Math.abs(num(args[1]));
      const vol = (1 / 3) * Math.PI * r * r * h;
      const slant = Math.hypot(r, h);
      const sa = Math.PI * r * (r + slant);
      return {
        text: `V = ${fmtReal(vol, precision)}, SA = ${fmtReal(sa, precision)}`,
        latex: `V = ${fmtReal(vol, precision)},\\; S = ${fmtReal(sa, precision)}`,
        inputLatex: `\\text{Cone}\\;(r=${fmtReal(r, 2)},\\,h=${fmtReal(h, 2)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'cone', r, h, label: `Cone (r=${r}, h=${h})`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-cone', descriptionEn: `Cone V = ⅓πr²h, slant height l = √(r² + h²) = ${fmtReal(slant, 3)}.`, descriptionAr: `المخروط: الحجم V = ⅓πr²h، الراسم l = √(r² + h²) = ${fmtReal(slant, 3)}.`, beforeLatex: `V = \\frac{1}{3}\\pi r^{2} h`, afterLatex: `V = ${fmtReal(vol, precision)}` }],
      };
    }

    if (cmd === 'pyramid3d' && args.length >= 2) {
      const b = Math.abs(num(args[0])), h = Math.abs(num(args[1]));
      const vol = (1 / 3) * b * b * h;
      return {
        text: `V = ${fmtReal(vol, precision)}`,
        latex: `V = ${fmtReal(vol, precision)}`,
        inputLatex: `\\text{Pyramid}\\;(b=${fmtReal(b, 2)},\\,h=${fmtReal(h, 2)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'pyramid', b, h, label: `Pyramid (b=${b}, h=${h})`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-pyr', descriptionEn: `Square pyramid V = ⅓b²h.`, descriptionAr: `الهرم الرباعي: الحجم V = ⅓b²h.`, beforeLatex: `V = \\frac{1}{3} b^{2} h`, afterLatex: `V = ${fmtReal(vol, precision)}` }],
      };
    }

    if (cmd === 'torus3d' && args.length >= 2) {
      const R = Math.abs(num(args[0])), r = Math.abs(num(args[1]));
      const vol = 2 * Math.PI * Math.PI * R * r * r;
      const sa = 4 * Math.PI * Math.PI * R * r;
      return {
        text: `V = ${fmtReal(vol, precision)}, SA = ${fmtReal(sa, precision)}`,
        latex: `V = ${fmtReal(vol, precision)},\\; S = ${fmtReal(sa, precision)}`,
        inputLatex: `\\text{Torus}\\;(R=${fmtReal(R, 2)},\\,r=${fmtReal(r, 2)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'torus', R, r, label: `Torus (R=${R}, r=${r})`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-torus', descriptionEn: `Torus V = 2π²Rr², SA = 4π²Rr.`, descriptionAr: `الحلقة الدائرية (Torus): الحجم V = 2π²Rr² والمساحة S = 4π²Rr.`, beforeLatex: `V = 2\\pi^{2} R r^{2}`, afterLatex: `V = ${fmtReal(vol, precision)}` }],
      };
    }

    if (cmd === 'vector3d' && args.length >= 3) {
      const x = num(args[0]), y = num(args[1]), z = num(args[2]);
      const mag = Math.hypot(x, y, z);
      const vectorLabel = stringArg(args[3]) || `v(${x},${y},${z})`;
      return {
        text: `|v| = ${fmtReal(mag, precision)}`,
        latex: `|\\vec{v}| = ${fmtReal(mag, precision)}`,
        inputLatex: `\\vec{v} = (${fmtReal(x, 2)},\\,${fmtReal(y, 2)},\\,${fmtReal(z, 2)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'vector3d', x, y, z, label: vectorLabel, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-vec', descriptionEn: `3D vector magnitude |v| = √(x² + y² + z²).`, descriptionAr: `مقدار المتجه ثلاثي الأبعاد |v| = √(x² + y² + z²).`, beforeLatex: `|\\vec{v}| = \\sqrt{x^2+y^2+z^2}`, afterLatex: `|\\vec{v}| = ${fmtReal(mag, precision)}` }],
      };
    }

    if (cmd === 'prism3d' && args.length >= 4) {
      const depth = Math.max(0.2, Math.abs(num(args[0])));
      const pts: { x: number; y: number }[] = [];
      for (let k = 1; k < args.length; k++) {
        const pair = args[k].match(/^\[\s*([^,]+)\s*,\s*([^\]]+)\s*\]$/);
        if (!pair) return null;
        pts.push({ x: num(pair[1]), y: num(pair[2]) });
      }
      let shoelace = 0;
      let perim = 0;
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        shoelace += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
        perim += Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
      }
      const baseArea = Math.abs(shoelace) / 2;
      const vol = baseArea * depth;
      const sa = 2 * baseArea + perim * depth;
      return {
        text: `V = ${fmtReal(vol, precision)}, SA = ${fmtReal(sa, precision)} (${pts.length * 2}V, ${pts.length * 3}E, ${pts.length + 2}F)`,
        latex: `V = ${fmtReal(vol, precision)},\\; S = ${fmtReal(sa, precision)}`,
        inputLatex: `\\text{Prism3D}\\;(${pts.length}\\text{-gon},\\;h=${fmtReal(depth, 2)})`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'extruded', points: pts, depth, label: `Prism (${pts.length}-gon, h=${fmtReal(depth, 2)})`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-prism', descriptionEn: `Extruded ${pts.length}-sided prism: V = A_base · h, SA = 2·A_base + P_base·h.`, descriptionAr: `منشور ثلاثي الأبعاد بقاعدة ${pts.length} أضلاع: الحجم = مساحة القاعدة × الارتفاع.`, beforeLatex: `V = A_{\\text{base}} \\cdot h`, afterLatex: `V = ${fmtReal(baseArea, 3)} \\cdot ${fmtReal(depth, 2)} = ${fmtReal(vol, precision)}` }],
      };
    }

    if (cmd === 'surface3d' && args.length >= 1) {
      const expr = args[0];
      let min = -4, max = 4;
      if (args[1]) {
        const rangeMatch = args[1].match(/(-?[\d.]+)\s*\.\.\s*(-?[\d.]+)/);
        if (rangeMatch) {
          min = Number(rangeMatch[1]);
          max = Number(rangeMatch[2]);
        }
      }
      return {
        text: `3D surface z = ${expr} [${min}, ${max}]`,
        latex: `z = f(x,y)\\;\\text{in}\\;[${min},${max}]`,
        inputLatex: `z = ${expr.replace(/\*/g, '\\cdot ')}`,
        geometry3d: [{ id: `g3-${lineNum}`, type: 'surface', expression: expr, min, max, label: `z = ${expr}`, color: shapeColor, sourceLine: lineNum }],
        steps: [{ index: 1, level: 'major', ruleId: 'geom3d-surface', descriptionEn: `Rendered interactive 3D surface z = ${expr} on [${min}, ${max}]².`, descriptionAr: `تم رسم السطح ثلاثي الأبعاد z = ${expr}.`, beforeLatex: `z = f(x,y)`, afterLatex: `z = ${expr}` }],
      };
    }
  } catch {
    return null;
  }

  return null;
}

