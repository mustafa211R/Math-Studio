import { MathJsInstance, MathNode } from 'mathjs';
import { Step } from '../types/ide';

const EPS = 1e-9;

export type Poly = number[]; // coeffs[d] is coefficient of x^d

export function trimPoly(p: Poly): Poly {
  const out = [...p];
  while (out.length > 0 && Math.abs(out[out.length - 1]) < EPS) {
    out.pop();
  }
  return out;
}

export function polyDeg(p: Poly): number {
  const t = trimPoly(p);
  return t.length - 1;
}

export function polyAdd(a: Poly, b: Poly): Poly {
  const len = Math.max(a.length, b.length);
  const out = new Array<number>(len).fill(0);
  for (let i = 0; i < len; i++) {
    out[i] = (a[i] ?? 0) + (b[i] ?? 0);
  }
  return trimPoly(out);
}

export function polySub(a: Poly, b: Poly): Poly {
  const len = Math.max(a.length, b.length);
  const out = new Array<number>(len).fill(0);
  for (let i = 0; i < len; i++) {
    out[i] = (a[i] ?? 0) - (b[i] ?? 0);
  }
  return trimPoly(out);
}

export function polyScale(a: Poly, k: number): Poly {
  return trimPoly(a.map((c) => c * k));
}

export function polyMul(a: Poly, b: Poly): Poly {
  if (a.length === 0 || b.length === 0) return [];
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] += a[i] * b[j];
    }
  }
  return trimPoly(out);
}

export function polyPow(a: Poly, exp: number): Poly {
  if (exp === 0) return [1];
  let result: Poly = [1];
  let base = trimPoly(a);
  let e = exp;
  while (e > 0) {
    if (e & 1) result = polyMul(result, base);
    e >>= 1;
    if (e > 0) base = polyMul(base, base);
  }
  return trimPoly(result);
}

export function polyEval(p: Poly, x: number): number {
  let acc = 0;
  for (let i = p.length - 1; i >= 0; i--) {
    acc = acc * x + (p[i] ?? 0);
  }
  return acc;
}

function fmtCoeff(val: number): string {
  const rounded = Math.round(val * 1e6) / 1e6;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) {
    return String(Math.round(rounded));
  }
  return String(Number(rounded.toFixed(4)));
}

export function polyToText(p: Poly, variable = 'x'): string {
  const t = trimPoly(p);
  if (t.length === 0) return '0';
  const parts: string[] = [];
  for (let d = t.length - 1; d >= 0; d--) {
    const c = t[d];
    if (Math.abs(c) < EPS) continue;
    const abs = Math.abs(c);
    const sign = c < 0 ? '-' : '+';
    const showCoeff = d === 0 || Math.abs(abs - 1) > EPS;
    const coeffStr = showCoeff ? fmtCoeff(abs) : '';
    const varStr = d === 0 ? '' : d === 1 ? variable : `${variable}^${d}`;
    const term = coeffStr && varStr ? `${coeffStr}*${varStr}` : `${coeffStr}${varStr}`;
    if (parts.length === 0) {
      parts.push(c < 0 ? `-${term}` : term);
    } else {
      parts.push(`${sign} ${term}`);
    }
  }
  return parts.join(' ') || '0';
}

export function polyToLatex(p: Poly, variable = 'x'): string {
  const t = trimPoly(p);
  if (t.length === 0) return '0';
  const texVar = /[\u0600-\u06FF]/.test(variable) ? `\\text{${variable}}` : variable;
  const parts: string[] = [];
  for (let d = t.length - 1; d >= 0; d--) {
    const c = t[d];
    if (Math.abs(c) < EPS) continue;
    const abs = Math.abs(c);
    const sign = c < 0 ? '-' : '+';
    const showCoeff = d === 0 || Math.abs(abs - 1) > EPS;
    const coeffStr = showCoeff ? fmtCoeff(abs) : '';
    const varStr = d === 0 ? '' : d === 1 ? texVar : `${texVar}^{${d}}`;
    const term = `${coeffStr}${varStr}`;
    if (parts.length === 0) {
      parts.push(c < 0 ? `-${term}` : term);
    } else {
      parts.push(`${sign} ${term}`);
    }
  }
  return parts.join(' ') || '0';
}

export function detectPolyVariable(node: MathNode, skip: Set<string>): string | null {
  const found = new Set<string>();
  node.traverse((n) => {
    if (n.type === 'SymbolNode') {
      const name = (n as unknown as { name: string }).name;
      if (!skip.has(name)) {
        found.add(name);
      }
    }
  });
  if (found.size === 0) return null;
  if (found.has('x')) return 'x';
  if (found.has('_ar_x')) return '_ar_x';
  return Array.from(found)[0];
}

export function parsePolyNode(node: MathNode, variable: string): Poly | null {
  switch (node.type) {
    case 'ParenthesisNode': {
      const content = (node as unknown as { content: MathNode }).content;
      return parsePolyNode(content, variable);
    }
    case 'ConstantNode': {
      const v = Number((node as unknown as { value: unknown }).value);
      return Number.isFinite(v) ? [v] : null;
    }
    case 'SymbolNode': {
      const name = (node as unknown as { name: string }).name;
      if (name === variable) return [0, 1];
      if (name === 'pi') return [Math.PI];
      if (name === 'e') return [Math.E];
      return null;
    }
    case 'OperatorNode': {
      const op = (node as unknown as { op: string; args: MathNode[]; fn?: string }).op;
      const args = (node as unknown as { args: MathNode[] }).args;
      if (args.length === 1) {
        const inner = parsePolyNode(args[0], variable);
        if (!inner) return null;
        if (op === '-') return polyScale(inner, -1);
        if (op === '+') return inner;
        return null;
      }
      if (args.length === 2) {
        const left = parsePolyNode(args[0], variable);
        const right = parsePolyNode(args[1], variable);
        if (!left || !right) return null;
        if (op === '+') return polyAdd(left, right);
        if (op === '-') return polySub(left, right);
        if (op === '*') return polyMul(left, right);
        if (op === '/') {
          const rTrim = trimPoly(right);
          if (rTrim.length === 1 && Math.abs(rTrim[0]) > EPS) {
            return polyScale(left, 1 / rTrim[0]);
          }
          return null;
        }
        if (op === '^') {
          const rTrim = trimPoly(right);
          if (rTrim.length === 1) {
            const exp = rTrim[0];
            if (Number.isInteger(exp) && exp >= 0 && exp <= 12) {
              return polyPow(left, exp);
            }
          }
          return null;
        }
      }
      return null;
    }
    default:
      return null;
  }
}

export function parsePolynomial(
  math: MathJsInstance,
  expr: string,
  preferredVar?: string
): { poly: Poly; variable: string } | null {
  try {
    const node = math.parse(expr);
    const skip = new Set(['pi', 'e', 'i', 'true', 'false']);
    const variable = preferredVar || detectPolyVariable(node, skip) || 'x';
    const poly = parsePolyNode(node, variable);
    if (!poly) return null;
    return { poly: trimPoly(poly), variable };
  } catch {
    return null;
  }
}

function intGcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

function isNearInt(n: number): boolean {
  return Math.abs(n - Math.round(n)) < 1e-6;
}

function divisors(n: number): number[] {
  const abs = Math.abs(Math.round(n));
  if (abs === 0) return [1];
  const limit = Math.min(abs, 10000);
  const out = new Set<number>();
  for (let i = 1; i * i <= limit; i++) {
    if (abs % i === 0) {
      out.add(i);
      out.add(abs / i);
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}

/** Numeric long division with integer quotient, remainder, and decimal steps */
export function numericLongDivision(aRaw: number, bRaw: number): {
  text: string;
  latex: string;
  steps: Step[];
  error?: string;
} {
  if (!Number.isFinite(aRaw) || !Number.isFinite(bRaw)) {
    return { text: '', latex: '', steps: [], error: 'Invalid numbers for long division.' };
  }
  if (Math.abs(bRaw) < EPS) {
    return { text: '', latex: '', steps: [], error: 'Division by zero is undefined / لا يمكن القسمة على صفر.' };
  }

  if (isNearInt(aRaw) && isNearInt(bRaw)) {
    const a = Math.round(aRaw);
    const b = Math.round(bRaw);
    const sign = (a < 0) !== (b < 0) ? -1 : 1;
    const absA = Math.abs(a);
    const absB = Math.abs(b);
    const q = Math.floor(absA / absB) * sign;
    const r = a - q * b;
    const decimal = a / b;
    const decimalStr = Number(decimal.toFixed(6)).toString();

    const steps: Step[] = [
      {
        index: 1,
        level: 'major',
        ruleId: 'num-ld-setup',
        descriptionEn: `Set up long division: ${a} ÷ ${b}.`,
        descriptionAr: `نجهز القسمة المطولة: ${a} ÷ ${b}.`,
        beforeLatex: `${a} \\div ${b}`,
        afterLatex: `\\frac{${a}}{${b}}`,
      },
    ];

    // Digit-by-digit steps for positive dividends
    const digits = String(absA).split('').map(Number);
    let current = 0;
    let stepIdx = 2;
    let builtQ = '';
    for (let i = 0; i < digits.length; i++) {
      current = current * 10 + digits[i];
      if (current < absB && builtQ.length === 0 && i < digits.length - 1) {
        continue;
      }
      const digitQ = Math.floor(current / absB);
      const product = digitQ * absB;
      const nextRem = current - product;
      builtQ += String(digitQ);
      steps.push({
        index: stepIdx++,
        level: 'minor',
        ruleId: 'num-ld-digit',
        descriptionEn: `${current} ÷ ${absB} = ${digitQ}, multiply ${digitQ} × ${absB} = ${product}, subtract to get ${nextRem}.`,
        descriptionAr: `نقسم ${current} على ${absB} فينتج ${digitQ}، نضرب ${digitQ} × ${absB} = ${product}، ثم نطرح فيبقى ${nextRem}.`,
        beforeLatex: `${current} - (${digitQ} \\times ${absB})`,
        afterLatex: `${current} - ${product} = ${nextRem}`,
      });
      current = nextRem;
    }

    steps.push({
      index: stepIdx,
      level: 'major',
      ruleId: 'num-ld-result',
      descriptionEn: `Verification: ${a} = ${b} × ${q} + ${r}. Decimal result: ${decimalStr}.`,
      descriptionAr: `التحقق: ${a} = ${b} × ${q} + ${r}. الناتج العشري: ${decimalStr}.`,
      beforeLatex: `${a} = ${b} \\times (${q}) + (${r})`,
      afterLatex: `${q}\\;\\text{R}\\;${r} \\;=\\; ${decimalStr}`,
    });

    const text = r === 0 ? `${q}` : `${q} (rem ${r}) = ${decimalStr}`;
    const latex = r === 0 ? `${q}` : `${q} + \\frac{${Math.abs(r)}}{${Math.abs(b)}} = ${decimalStr}`;
    return { text, latex, steps };
  }

  const decimal = aRaw / bRaw;
  const decimalStr = Number(decimal.toFixed(6)).toString();
  return {
    text: decimalStr,
    latex: decimalStr,
    steps: [
      {
        index: 1,
        level: 'major',
        ruleId: 'num-div',
        descriptionEn: `Compute exact quotient ${aRaw} ÷ ${bRaw}.`,
        descriptionAr: `نحسب ناتج القسمة ${aRaw} ÷ ${bRaw}.`,
        beforeLatex: `\\frac{${aRaw}}{${bRaw}}`,
        afterLatex: decimalStr,
      },
    ],
  };
}

/** Exact polynomial long division returning quotient, remainder, and step-by-step trace */
export function polynomialLongDivision(
  dividend: Poly,
  divisor: Poly,
  variable: string,
  displayVar: string
): {
  quotient: Poly;
  remainder: Poly;
  text: string;
  latex: string;
  steps: Step[];
  error?: string;
} {
  const divTrim = trimPoly(divisor);
  if (divTrim.length === 0) {
    return {
      quotient: [],
      remainder: [],
      text: '',
      latex: '',
      steps: [],
      error: 'Cannot divide by zero polynomial / لا يمكن القسمة على كثير حدود صفري.',
    };
  }

  let rem = trimPoly(dividend);
  const dDeg = polyDeg(divTrim);
  const dLead = divTrim[dDeg];
  const qLen = Math.max(0, polyDeg(rem) - dDeg + 1);
  const quotient = new Array<number>(qLen).fill(0);

  const steps: Step[] = [
    {
      index: 1,
      level: 'major',
      ruleId: 'poly-ld-setup',
      descriptionEn: `Set up polynomial long division: divide (${polyToText(rem, displayVar)}) by (${polyToText(divTrim, displayVar)}).`,
      descriptionAr: `نجهز القسمة المطولة لكثيرات الحدود: نقسم (${polyToText(rem, displayVar)}) على (${polyToText(divTrim, displayVar)}).`,
      beforeLatex: `\\frac{${polyToLatex(rem, displayVar)}}{${polyToLatex(divTrim, displayVar)}}`,
      afterLatex: `(${polyToLatex(rem, displayVar)}) \\div (${polyToLatex(divTrim, displayVar)})`,
    },
  ];

  let stepIdx = 2;
  let guard = 0;
  while (rem.length > 0 && polyDeg(rem) >= dDeg && guard < 20) {
    guard++;
    const rDeg = polyDeg(rem);
    const termDeg = rDeg - dDeg;
    const termCoeff = rem[rDeg] / dLead;
    if (Math.abs(termCoeff) < EPS) break;

    const termPoly = new Array<number>(termDeg + 1).fill(0);
    termPoly[termDeg] = termCoeff;
    quotient[termDeg] += termCoeff;

    const product = polyMul(termPoly, divTrim);
    const nextRem = polySub(rem, product);

    const termTex = polyToLatex(termPoly, displayVar);
    const leadRemTex = polyToLatex(
      Object.assign(new Array<number>(rDeg + 1).fill(0), { [rDeg]: rem[rDeg] }),
      displayVar
    );
    const leadDivTex = polyToLatex(
      Object.assign(new Array<number>(dDeg + 1).fill(0), { [dDeg]: dLead }),
      displayVar
    );

    steps.push({
      index: stepIdx++,
      level: 'minor',
      ruleId: 'poly-ld-step',
      descriptionEn: `Divide leading terms (${polyToText(Object.assign(new Array<number>(rDeg + 1).fill(0), { [rDeg]: rem[rDeg] }), displayVar)} ÷ ${polyToText(Object.assign(new Array<number>(dDeg + 1).fill(0), { [dDeg]: dLead }), displayVar)}) = ${polyToText(termPoly, displayVar)}, multiply by divisor and subtract.`,
      descriptionAr: `نقسم الحد الأعلى (${polyToText(Object.assign(new Array<number>(rDeg + 1).fill(0), { [rDeg]: rem[rDeg] }), displayVar)}) على (${polyToText(Object.assign(new Array<number>(dDeg + 1).fill(0), { [dDeg]: dLead }), displayVar)}) فنحصل على ${polyToText(termPoly, displayVar)}، نضرب في المقسوم عليه ثم نطرح.`,
      beforeLatex: `\\frac{${leadRemTex}}{${leadDivTex}} = ${termTex}`,
      afterLatex: `(${polyToLatex(rem, displayVar)}) - (${polyToLatex(product, displayVar)}) = ${polyToLatex(nextRem, displayVar)}`,
    });

    rem = nextRem;
  }

  const qTrim = trimPoly(quotient);
  const qText = polyToText(qTrim, displayVar);
  const rText = polyToText(rem, displayVar);
  const qTex = polyToLatex(qTrim, displayVar);
  const rTex = polyToLatex(rem, displayVar);
  const dTex = polyToLatex(divTrim, displayVar);

  const finalLatex =
    rem.length === 0 ? qTex : `${qTex} + \\frac{${rTex}}{${dTex}}`;
  const finalText =
    rem.length === 0 ? qText : `${qText}  (rem: ${rText})`;

  steps.push({
    index: stepIdx,
    level: 'major',
    ruleId: 'poly-ld-result',
    descriptionEn:
      rem.length === 0
        ? `Exact division! Quotient = ${qText} with zero remainder.`
        : `Final result: Quotient = ${qText}, Remainder = ${rText}. Check: P(${displayVar}) = (${polyToText(divTrim, displayVar)})(${qText}) + (${rText}).`,
    descriptionAr:
      rem.length === 0
        ? `قسمة تامة بدون باقٍ! الناتج = ${qText}.`
        : `النتيجة النهائية: خارج القسمة = ${qText}، الباقي = ${rText}. التحقق: المقسوم = (المقسوم عليه)(خارج القسمة) + الباقي.`,
    beforeLatex: `Q(${displayVar}) = ${qTex},\\quad R(${displayVar}) = ${rTex}`,
    afterLatex: finalLatex,
  });

  void variable;
  return { quotient: qTrim, remainder: rem, text: finalText, latex: finalLatex, steps };
}

function divideByLinear(p: Poly, pLead: number, pConst: number): Poly {
  // Divides p(x) by (pLead * x + pConst) using exact polynomial division
  const res = polynomialLongDivision(p, [pConst, pLead], 'x', 'x');
  return res.quotient;
}

function formatLinearFactor(a: number, b: number, v: string): { text: string; latex: string } {
  // Represents (a*v + b)
  const text = `(${polyToText([b, a], v)})`;
  const latex = `\\left(${polyToLatex([b, a], v)}\\right)`;
  return { text, latex };
}

/** Exact algebraic factorization over rationals/integers with Arabic & English steps */
export function factorPolynomial(
  polyInput: Poly,
  displayVar: string
): { text: string; latex: string; steps: Step[] } {
  const original = trimPoly(polyInput);
  const origTex = polyToLatex(original, displayVar);
  const steps: Step[] = [
    {
      index: 1,
      level: 'major',
      ruleId: 'factor-start',
      descriptionEn: `Start factoring the polynomial ${polyToText(original, displayVar)}.`,
      descriptionAr: `نبدأ بتحليل كثير الحدود إلى عوامله الأولية: ${polyToText(original, displayVar)}.`,
      beforeLatex: origTex,
      afterLatex: origTex,
    },
  ];

  if (original.length === 0) {
    return { text: '0', latex: '0', steps };
  }
  if (polyDeg(original) === 0) {
    return { text: fmtCoeff(original[0]), latex: fmtCoeff(original[0]), steps };
  }

  let stepIdx = 2;
  let working = [...original];

  // Factor out common power of variable
  let varPow = 0;
  while (varPow < working.length && Math.abs(working[varPow]) < EPS) {
    varPow++;
  }
  if (varPow > 0) {
    working = working.slice(varPow);
    steps.push({
      index: stepIdx++,
      level: 'major',
      ruleId: 'factor-var-gcd',
      descriptionEn: `Extract common variable factor ${varPow === 1 ? displayVar : `${displayVar}^${varPow}`}.`,
      descriptionAr: `نخرج العامل المشترك للمتغير ${varPow === 1 ? displayVar : `${displayVar}^${varPow}`}.`,
      beforeLatex: origTex,
      afterLatex: `${varPow === 1 ? displayVar : `${displayVar}^{${varPow}}`}\\left(${polyToLatex(working, displayVar)}\\right)`,
    });
  }

  // Factor out numeric GCD (if all coeffs are near integers)
  let numGcd = 1;
  let negOut = false;
  const allInts = working.every((c) => isNearInt(c));
  if (allInts) {
    const ints = working.map((c) => Math.round(c));
    numGcd = ints.reduce((acc, v) => (v === 0 ? acc : intGcd(acc, v)), 0);
    if (numGcd === 0) numGcd = 1;
    if (ints[ints.length - 1] < 0) {
      negOut = true;
    }
    const factor = negOut ? -numGcd : numGcd;
    if (factor !== 1) {
      working = working.map((c) => Math.round(c) / factor);
      const prefix = factor === -1 ? '-' : String(factor);
      steps.push({
        index: stepIdx++,
        level: 'major',
        ruleId: 'factor-num-gcd',
        descriptionEn: `Extract common numeric factor ${prefix}.`,
        descriptionAr: `نخرج العامل المشترك العددي (${prefix}).`,
        beforeLatex: polyToLatex(trimPoly(working.map((c) => c * factor)), displayVar),
        afterLatex: `${prefix}\\left(${polyToLatex(working, displayVar)}\\right)`,
      });
    }
  }

  // Collect linear factors (a*x + b) with multiplicity
  const factorList: { key: string; poly: Poly; text: string; latex: string; power: number }[] = [];
  const addFactor = (p: Poly, text: string, latex: string) => {
    const key = text;
    const existing = factorList.find((f) => f.key === key);
    if (existing) existing.power++;
    else factorList.push({ key, poly: p, text, latex, power: 1 });
  };

  // Special check for difference of squares or sum/diff of cubes before root search
  if (working.every((c) => isNearInt(c))) {
    // Repeat Rational Root Theorem extraction while degree >= 2
    let foundRoot = true;
    while (polyDeg(working) >= 2 && foundRoot) {
      foundRoot = false;
      const deg = polyDeg(working);
      const lead = Math.round(working[deg]);
      const constant = Math.round(working[0]);

      if (deg === 2) {
        const a = Math.round(working[2]);
        const b = Math.round(working[1]);
        const c = Math.round(working[0]);
        // Difference of squares check: a*x^2 - |c|
        if (b === 0 && c < 0) {
          const sa = Math.sqrt(a);
          const sc = Math.sqrt(-c);
          if (isNearInt(sa) && isNearInt(sc)) {
            const A = Math.round(sa);
            const C = Math.round(sc);
            const f1 = formatLinearFactor(A, -C, displayVar);
            const f2 = formatLinearFactor(A, C, displayVar);
            steps.push({
              index: stepIdx++,
              level: 'major',
              ruleId: 'diff-of-squares',
              descriptionEn: `Apply difference of squares: u² − v² = (u − v)(u + v).`,
              descriptionAr: `نطبق قاعدة الفرق بين مربعين: u² − v² = (u − v)(u + v).`,
              beforeLatex: polyToLatex(working, displayVar),
              afterLatex: `${f1.latex}${f2.latex}`,
            });
            addFactor([-C, A], f1.text, f1.latex);
            addFactor([C, A], f2.text, f2.latex);
            working = [1];
            break;
          }
        }
        // Discriminant check for rational factorization
        const disc = b * b - 4 * a * c;
        if (disc >= 0) {
          const sd = Math.sqrt(disc);
          if (isNearInt(sd)) {
            const s = Math.round(sd);
            const num1 = -b + s;
            const num2 = -b - s;
            const den = 2 * a;
            const g1 = intGcd(num1, den);
            const g2 = intGcd(num2, den);
            const q1 = den / g1;
            const p1 = -num1 / g1;
            const q2 = den / g2;
            const p2 = -num2 / g2;
            const f1 = formatLinearFactor(q1, p1, displayVar);
            const f2 = formatLinearFactor(q2, p2, displayVar);
            steps.push({
              index: stepIdx++,
              level: 'major',
              ruleId: 'factor-quadratic',
              descriptionEn: `Factor quadratic using discriminant Δ = ${disc} (perfect square: √Δ = ${s}).`,
              descriptionAr: `نحلل العبارة التربيعية باستخدام المميّز Δ = ${disc} (مربع كامل: √Δ = ${s}).`,
              beforeLatex: polyToLatex(working, displayVar),
              afterLatex: `${f1.latex}${f2.latex}`,
            });
            addFactor([p1, q1], f1.text, f1.latex);
            addFactor([p2, q2], f2.text, f2.latex);
            working = [1];
            break;
          }
        }
        break;
      }

      // Sum or difference of cubes: a^3 x^3 ± b^3
      if (deg === 3 && Math.abs(working[1]) < EPS && Math.abs(working[2]) < EPS) {
        const ca = Math.cbrt(Math.round(working[3]));
        const cb = Math.cbrt(Math.abs(Math.round(working[0])));
        if (isNearInt(ca) && isNearInt(cb)) {
          const A = Math.round(ca);
          const B = Math.round(cb);
          const isSum = working[0] > 0;
          const lin = formatLinearFactor(A, isSum ? B : -B, displayVar);
          const quad: Poly = [B * B, isSum ? -A * B : A * B, A * A];
          steps.push({
            index: stepIdx++,
            level: 'major',
            ruleId: isSum ? 'sum-of-cubes' : 'diff-of-cubes',
            descriptionEn: isSum
              ? `Apply sum of cubes: u³ + v³ = (u + v)(u² − uv + v²).`
              : `Apply difference of cubes: u³ − v³ = (u − v)(u² + uv + v²).`,
            descriptionAr: isSum
              ? `نطبق قاعدة مجموع مكعبين: u³ + v³ = (u + v)(u² − uv + v²).`
              : `نطبق قاعدة الفرق بين مكعبين: u³ − v³ = (u − v)(u² + uv + v²).`,
            beforeLatex: polyToLatex(working, displayVar),
            afterLatex: `${lin.latex}\\left(${polyToLatex(quad, displayVar)}\\right)`,
          });
          addFactor([isSum ? B : -B, A], lin.text, lin.latex);
          working = quad;
          break;
        }
      }

      // Rational Root Theorem
      const pDivs = divisors(constant);
      const qDivs = divisors(lead);
      outer: for (const p of pDivs) {
        for (const q of qDivs) {
          if (intGcd(p, q) !== 1) continue;
          for (const sign of [1, -1]) {
            const root = (sign * p) / q;
            if (Math.abs(polyEval(working, root)) < 1e-6) {
              const linConst = -sign * p;
              const lin = formatLinearFactor(q, linConst, displayVar);
              const nextWork = divideByLinear(working, q, linConst);
              if (nextWork.every((c) => isNearInt(c))) {
                steps.push({
                  index: stepIdx++,
                  level: 'minor',
                  ruleId: 'rational-root',
                  descriptionEn: `Found rational root ${displayVar} = ${sign * p}${q === 1 ? '' : `/${q}`}; divide out factor ${lin.text}.`,
                  descriptionAr: `وجدنا الجذر النسبي ${displayVar} = ${sign * p}${q === 1 ? '' : `/${q}`}، فنقسم على العامل ${lin.text}.`,
                  beforeLatex: polyToLatex(working, displayVar),
                  afterLatex: `${lin.latex}\\left(${polyToLatex(nextWork, displayVar)}\\right)`,
                });
                addFactor([linConst, q], lin.text, lin.latex);
                working = nextWork.map((c) => Math.round(c));
                foundRoot = true;
                break outer;
              }
            }
          }
        }
      }
    }
  }

  // Assemble final string & LaTeX
  const scalarFactor = negOut ? -numGcd : numGcd;
  const textParts: string[] = [];
  const latexParts: string[] = [];

  if (scalarFactor === -1) {
    textParts.push('-');
    latexParts.push('-');
  } else if (scalarFactor !== 1) {
    textParts.push(String(scalarFactor));
    latexParts.push(String(scalarFactor));
  }

  if (varPow > 0) {
    const vText = varPow === 1 ? displayVar : `${displayVar}^${varPow}`;
    const vTex = varPow === 1 ? displayVar : `${displayVar}^{${varPow}}`;
    textParts.push(vText);
    latexParts.push(vTex);
  }

  for (const f of factorList) {
    textParts.push(f.power > 1 ? `${f.text}^${f.power}` : f.text);
    latexParts.push(f.power > 1 ? `${f.latex}^{${f.power}}` : f.latex);
  }

  const wTrim = trimPoly(working);
  if (wTrim.length > 0 && !(wTrim.length === 1 && Math.abs(wTrim[0] - 1) < EPS)) {
    const needsParens = factorList.length > 0 || varPow > 0 || scalarFactor !== 1;
    textParts.push(needsParens ? `(${polyToText(wTrim, displayVar)})` : polyToText(wTrim, displayVar));
    latexParts.push(
      needsParens ? `\\left(${polyToLatex(wTrim, displayVar)}\\right)` : polyToLatex(wTrim, displayVar)
    );
  }

  const finalText = textParts.join('').replace(/^-\(/, '-(') || '1';
  const finalLatex = latexParts.join('') || '1';

  // Ensure multiplication readability in plain text: )( -> )*(, x( -> x*(
  const cleanText = finalText
    .replace(/\)\(/g, ')*(')
    .replace(/(\d)\(/g, '$1*(')
    .replace(/([A-Za-z\u0600-\u06FF])\(/g, '$1*(')
    .replace(/(\d)([A-Za-z\u0600-\u06FF])/g, '$1*$2');

  if (factorList.length === 0 && varPow === 0 && scalarFactor === 1) {
    steps.push({
      index: stepIdx,
      level: 'major',
      ruleId: 'irreducible',
      descriptionEn: `This polynomial is irreducible over the rational numbers.`,
      descriptionAr: `هذا الكثير الحدود غير قابل للتحليل في مجموعة الأعداد النسبية.`,
      beforeLatex: origTex,
      afterLatex: origTex,
    });
  } else {
    steps.push({
      index: stepIdx,
      level: 'major',
      ruleId: 'factor-done',
      descriptionEn: `Complete factored form: ${cleanText}.`,
      descriptionAr: `الصورة المحلّلة الكاملة: ${cleanText}.`,
      beforeLatex: origTex,
      afterLatex: finalLatex,
    });
  }

  return { text: cleanText, latex: finalLatex, steps };
}

/** Prime factorization of a positive integer */
export function primeFactorize(nRaw: number): {
  text: string;
  latex: string;
  steps: Step[];
  error?: string;
} {
  if (!isNearInt(nRaw) || nRaw < 2) {
    return {
      text: '',
      latex: '',
      steps: [],
      error: 'Enter an integer ≥ 2 / أدخل عددًا صحيحًا أكبر من أو يساوي 2.',
    };
  }
  const orig = Math.round(nRaw);
  let n = orig;
  const counts = new Map<number, number>();
  const steps: Step[] = [];
  let idx = 1;

  for (let d = 2; d * d <= n; d++) {
    while (n % d === 0) {
      steps.push({
        index: idx++,
        level: 'minor',
        ruleId: 'prime-div',
        descriptionEn: `${n} is divisible by prime ${d}: ${n} ÷ ${d} = ${n / d}.`,
        descriptionAr: `العدد ${n} يقبل القسمة على العدد الأولي ${d}: ${n} ÷ ${d} = ${n / d}.`,
        beforeLatex: `${n} \\div ${d}`,
        afterLatex: `${n / d}`,
      });
      counts.set(d, (counts.get(d) ?? 0) + 1);
      n /= d;
    }
  }
  if (n > 1) {
    counts.set(n, (counts.get(n) ?? 0) + 1);
    steps.push({
      index: idx++,
      level: 'minor',
      ruleId: 'prime-last',
      descriptionEn: `${n} is prime.`,
      descriptionAr: `${n} عدد أولي.`,
      beforeLatex: `${n}`,
      afterLatex: `${n}`,
    });
  }

  const partsText = Array.from(counts.entries()).map(([p, e]) => (e > 1 ? `${p}^${e}` : `${p}`));
  const partsTex = Array.from(counts.entries()).map(([p, e]) => (e > 1 ? `${p}^{${e}}` : `${p}`));
  const text = partsText.join(' × ');
  const latex = `${orig} = ${partsTex.join(' \\times ')}`;

  steps.push({
    index: idx,
    level: 'major',
    ruleId: 'prime-result',
    descriptionEn: `Prime factorization: ${orig} = ${text}.`,
    descriptionAr: `التحليل إلى العوامل الأولية: ${orig} = ${text}.`,
    beforeLatex: `${orig}`,
    afterLatex: latex,
  });

  return { text: `${orig} = ${text}`, latex, steps };
}

/** Number base conversion (bases 2..36) with step-by-step division explanation */
export function convertNumberBase(
  valueStr: string,
  toBaseRaw: number,
  fromBaseRaw = 10
): { text: string; latex: string; steps: Step[]; error?: string } {
  const fromBase = Math.round(fromBaseRaw);
  const toBase = Math.round(toBaseRaw);
  if (fromBase < 2 || fromBase > 36 || toBase < 2 || toBase > 36) {
    return {
      text: '',
      latex: '',
      steps: [],
      error: 'Base must be between 2 and 36 / يجب أن يكون الأساس بين 2 و 36.',
    };
  }
  const clean = valueStr.trim().replace(/^0x/i, '').replace(/^0b/i, '').replace(/^0o/i, '');
  const decimalVal = parseInt(clean, fromBase);
  if (!Number.isFinite(decimalVal)) {
    return {
      text: '',
      latex: '',
      steps: [],
      error: `Invalid base-${fromBase} number "${valueStr}".`,
    };
  }
  const converted = decimalVal.toString(toBase).toUpperCase();
  const baseName = (b: number) =>
    b === 2 ? 'Binary (2)' : b === 8 ? 'Octal (8)' : b === 10 ? 'Decimal (10)' : b === 16 ? 'Hex (16)' : `Base ${b}`;

  const steps: Step[] = [
    {
      index: 1,
      level: 'major',
      ruleId: 'base-dec',
      descriptionEn: `Value in decimal (base 10): ${clean}_${fromBase} = ${decimalVal}_10.`,
      descriptionAr: `القيمة في النظام العشري (أساس 10): ${clean}_${fromBase} = ${decimalVal}_10.`,
      beforeLatex: `(${clean})_{${fromBase}}`,
      afterLatex: `(${decimalVal})_{10}`,
    },
  ];

  // Repeated division steps for positive integers when converting away from base 10
  if (decimalVal > 0 && toBase !== 10 && decimalVal < 1e9) {
    let n = decimalVal;
    let idx = 2;
    const digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    while (n > 0 && idx <= 20) {
      const q = Math.floor(n / toBase);
      const r = n % toBase;
      steps.push({
        index: idx++,
        level: 'minor',
        ruleId: 'base-div',
        descriptionEn: `${n} ÷ ${toBase} = ${q}, remainder = ${digits[r]}.`,
        descriptionAr: `${n} ÷ ${toBase} = ${q}، الباقي = ${digits[r]}.`,
        beforeLatex: `${n} \\div ${toBase}`,
        afterLatex: `${q}\\;(\\text{R}=${digits[r]})`,
      });
      n = q;
    }
  }

  steps.push({
    index: steps.length + 1,
    level: 'major',
    ruleId: 'base-final',
    descriptionEn: `Read remainders bottom-to-top → ${baseName(toBase)}: ${converted}.`,
    descriptionAr: `نقرأ البواقي من الأسفل إلى الأعلى ← النظام ${toBase}: ${converted}.`,
    beforeLatex: `(${decimalVal})_{10}`,
    afterLatex: `(${converted})_{${toBase}}`,
  });

  const prefix = toBase === 2 ? '0b' : toBase === 16 ? '0x' : toBase === 8 ? '0o' : '';
  return {
    text: `${prefix}${converted} (base ${toBase})`,
    latex: `(${converted})_{${toBase}}`,
    steps,
  };
}
