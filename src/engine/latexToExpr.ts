/** Read a balanced {...} group starting at `idx` (where str[idx] === '{'). Returns [content, nextIdx]. */
function readBraceGroup(str: string, idx: number): [string, number] {
  while (idx < str.length && str[idx] === ' ') idx++;
  if (idx >= str.length) return ['', idx];
  if (str[idx] !== '{') {
    // Single token (e.g. \frac12, x^2, \infty, \pi)
    if (str[idx] === '\\') {
      const m = str.slice(idx).match(/^\\[A-Za-z]+/);
      if (m) return [m[0], idx + m[0].length];
    }
    return [str[idx] ?? '', idx + 1];
  }
  let depth = 0;
  const start = idx + 1;
  for (let i = idx; i < str.length; i++) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}') {
      depth--;
      if (depth === 0) {
        return [str.slice(start, i), i + 1];
      }
    }
  }
  return [str.slice(start), str.length];
}

/** Read optional [...] group starting at `idx`. */
function readBracketGroup(str: string, idx: number): [string | null, number] {
  while (idx < str.length && str[idx] === ' ') idx++;
  if (str[idx] !== '[') return [null, idx];
  let depth = 0;
  const start = idx + 1;
  for (let i = idx; i < str.length; i++) {
    if (str[i] === '[') depth++;
    else if (str[i] === ']') {
      depth--;
      if (depth === 0) return [str.slice(start, i), i + 1];
    }
  }
  return [str.slice(start), str.length];
}

/**
 * Strip MathLive \placeholder[id]{content} wrappers using balanced brace matching,
 * so nested expressions like \placeholder{\frac{x^2-4}{x-2}} stay completely intact.
 */
function stripPlaceholders(input: string): string {
  let out = '';
  let i = 0;
  const marker = '\\placeholder';
  while (i < input.length) {
    if (input.startsWith(marker, i)) {
      let j = i + marker.length;
      if (input[j] === '[') {
        const [, afterBracket] = readBracketGroup(input, j);
        j = afterBracket;
      }
      while (j < input.length && input[j] === ' ') j++;
      if (input[j] === '{') {
        const [inner, next] = readBraceGroup(input, j);
        out += stripPlaceholders(inner);
        i = next;
        continue;
      }
      i = j;
      continue;
    }
    out += input[i];
    i++;
  }
  return out;
}

/** Read a single math argument (parenthesized group, braced group, or term up to operator/space boundary). */
function readMathArg(str: string, idx: number): [string, number] {
  let i = idx;
  while (i < str.length && str[i] === ' ') i++;
  if (i >= str.length) return ['', i];
  if (str[i] === '(') {
    let depth = 0;
    const start = i + 1;
    for (let j = i; j < str.length; j++) {
      if (str[j] === '(') depth++;
      else if (str[j] === ')') {
        depth--;
        if (depth === 0) return [str.slice(start, j), j + 1];
      }
    }
    return [str.slice(start), str.length];
  }
  if (str[i] === '{') {
    return readBraceGroup(str, i);
  }
  // Read rest of expression (for \lim, \sum, \prod, d/dx bodies without outer parens)
  return [str.slice(i).trim(), str.length];
}

/** Read optional _{...} / _x and ^{...} / ^x bounds in either order. */
function readSubSup(str: string, idx: number): { sub: string | null; sup: string | null; next: number } {
  let i = idx;
  let sub: string | null = null;
  let sup: string | null = null;
  for (let pass = 0; pass < 2; pass++) {
    while (i < str.length && str[i] === ' ') i++;
    if (str[i] === '_' && sub === null) {
      const [val, next] = readBraceGroup(str, i + 1);
      sub = val;
      i = next;
    } else if (str[i] === '^' && sup === null) {
      const [val, next] = readBraceGroup(str, i + 1);
      sup = val;
      i = next;
    } else {
      break;
    }
  }
  return { sub, sup, next: i };
}

/** Wrap an exponent base in parens if it contains multiple terms or factors. */
function wrapExponentBase(outSoFar: string): string {
  // Check trailing (...) group first
  if (outSoFar.endsWith(')')) return outSoFar;
  // Trailing identifier/number/single token
  const m = outSoFar.match(/([A-Za-z0-9_\u0600-\u06FF]+)$/);
  if (!m) return outSoFar;
  return outSoFar;
}

/**
 * Convert MathLive / Word-style LaTeX string into executable MathStudio expression syntax.
 * Uses balanced brace scanning so nested fractions, roots, exponents, limits, integrals,
 * sums, products, and matrices inside fillable placeholder boxes convert accurately.
 */
export function latexToMathExpr(rawLatex: string): string {
  let s = rawLatex.trim();
  if (!s) return '';

  // 1. Normalize MathLive semantic macros & sizing tokens BEFORE brace stripping
  s = s
    .replace(/\\differentialD\b/g, 'd')
    .replace(/\\exponentialE\b/g, 'e')
    .replace(/\\imaginaryI\b/g, 'i')
    .replace(/\\left\./g, '')
    .replace(/\\right\./g, '')
    .replace(/\\left\|/g, 'abs(')
    .replace(/\\right\|/g, ')')
    .replace(/\\left\(/g, '(')
    .replace(/\\right\)/g, ')')
    .replace(/\\left\[/g, '[')
    .replace(/\\right\]/g, ']')
    .replace(/\\left\\\{/g, '{')
    .replace(/\\right\\\}/g, '}')
    .replace(/\\,|\\;|\\:|\\!|\\quad|\\qquad|\\displaystyle|~+/g, ' ')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\operatorname\{([^}]*)\}/g, '$1');

  // 2. Preserve compound bases typed inside a \placeholder{...} directly before ^{...}
  //    e.g. \placeholder{x+1}^{2} -> (x+1)^{2}, \placeholder{2x}^{3} -> (2x)^{3}
  let withWrappedBases = '';
  {
    let i = 0;
    const marker = '\\placeholder';
    while (i < s.length) {
      if (s.startsWith(marker, i)) {
        let j = i + marker.length;
        if (s[j] === '[') {
          const [, afterBracket] = readBracketGroup(s, j);
          j = afterBracket;
        }
        while (j < s.length && s[j] === ' ') j++;
        if (s[j] === '{') {
          const [inner, afterBrace] = readBraceGroup(s, j);
          const cleanInner = stripPlaceholders(inner).trim();
          let k = afterBrace;
          while (k < s.length && s[k] === ' ') k++;
          if (s[k] === '^' && cleanInner.length > 1 && /[+\-*/]|^\d+[A-Za-z]/.test(cleanInner)) {
            withWrappedBases += `(${cleanInner})`;
            i = afterBrace;
            continue;
          }
          withWrappedBases += stripPlaceholders(inner);
          i = afterBrace;
          continue;
        }
        i = j;
        continue;
      }
      withWrappedBases += s[i];
      i++;
    }
  }
  s = withWrappedBases.trim();

  // 3. Convert matrices: \begin{bmatrix} a & b \\ c & d \end{bmatrix} -> [a, b; c, d]
  s = s.replace(
    /\\begin\{[pbvB]?matrix\}([\s\S]*?)\\end\{[pbvB]?matrix\}/g,
    (_, body: string) => {
      const rows = body
        .trim()
        .split(/\\\\/)
        .map((r) =>
          r
            .trim()
            .split('&')
            .map((cell) => latexToMathExpr(cell))
            .join(', ')
        )
        .filter(Boolean);
      return `[${rows.join('; ')}]`;
    }
  );

  // 4. Balanced recursive scan for \int, \lim, \sum, \prod, \frac, \sqrt, trig^n, ^, etc.
  let out = '';
  let i = 0;
  while (i < s.length) {
    // Integrals: \int_{a}^{b} body d x  OR  \int_0^3 body dx  OR  \int body dx
    if (s.startsWith('\\int', i) && !/[a-zA-Z]/.test(s[i + 4] ?? '')) {
      const { sub, sup, next } = readSubSup(s, i + 4);
      const rest = s.slice(next);
      // Find trailing differential `d<var>` (prefer last one at top level)
      const dMatch = rest.match(/([\s\S]*?)\bd\s*([A-Za-z\u0600-\u06FF])(?:\s|$)/);
      if (dMatch) {
        const bodyExpr = latexToMathExpr(dMatch[1].trim());
        const variable = dMatch[2];
        const advance = next + dMatch.index! + dMatch[0].length;
        if (sub !== null && sup !== null) {
          out += `integrate(${bodyExpr}, ${variable}, ${latexToMathExpr(sub)}, ${latexToMathExpr(sup)})`;
        } else {
          out += `integrate(${bodyExpr}, ${variable})`;
        }
        i = advance;
        continue;
      }
      // Incomplete integral while typing
      if (sub !== null || sup !== null) {
        out += `integrate(${latexToMathExpr(rest)}, x, ${latexToMathExpr(sub ?? '')}, ${latexToMathExpr(sup ?? '')})`;
      } else {
        out += `integrate(${latexToMathExpr(rest)}, x)`;
      }
      break;
    }

    // Limits: \lim_{x \to a} body
    if (s.startsWith('\\lim', i) && !/[a-zA-Z]/.test(s[i + 4] ?? '')) {
      const { sub, next } = readSubSup(s, i + 4);
      if (sub !== null) {
        const mLim = sub.match(/^\s*([A-Za-z\u0600-\u06FF]+)\s*(?:\\to|\\rightarrow|->)\s*([\s\S]*)$/);
        if (mLim) {
          const [body, afterBody] = readMathArg(s, next);
          out += `lim(${latexToMathExpr(body)}, ${mLim[1]}, ${latexToMathExpr(mLim[2])})`;
          i = afterBody;
          continue;
        }
      }
    }

    // Sum & Product: \sum_{k=a}^{b} body  /  \prod_{k=a}^b body
    if (
      (s.startsWith('\\sum', i) && !/[a-zA-Z]/.test(s[i + 4] ?? '')) ||
      (s.startsWith('\\prod', i) && !/[a-zA-Z]/.test(s[i + 5] ?? ''))
    ) {
      const isProd = s.startsWith('\\prod', i);
      const fnName = isProd ? 'prod' : 'sum';
      const cmdLen = isProd ? 5 : 4;
      const { sub, sup, next } = readSubSup(s, i + cmdLen);
      if (sub !== null && sup !== null) {
        const eqIdx = sub.indexOf('=');
        if (eqIdx > 0) {
          const v = sub.slice(0, eqIdx).trim();
          const a = sub.slice(eqIdx + 1).trim();
          const [body, afterBody] = readMathArg(s, next);
          out += `${fnName}(${latexToMathExpr(body)}, ${v}, ${latexToMathExpr(a)}, ${latexToMathExpr(sup)})`;
          i = afterBody;
          continue;
        }
      }
    }

    // Fractions & Derivatives: \frac{d}{dx}(...) or \frac{num}{den}
    if (s.startsWith('\\dfrac', i) || s.startsWith('\\frac', i)) {
      const cmdLen = s.startsWith('\\dfrac', i) ? 6 : 5;
      const [num, next1] = readBraceGroup(s, i + cmdLen);
      const [den, next2] = readBraceGroup(s, next1);
      const numTrim = num.trim();
      const denTrim = den.trim();

      // Derivative: \frac{d^n}{dx^n} body
      const dNumN = numTrim.match(/^d\^\{?(\d+)\}?$/);
      const dDenN = denTrim.match(/^d([A-Za-z\u0600-\u06FF])\^\{?\d+\}?$/);
      if (dNumN && dDenN) {
        const [body, afterBody] = readMathArg(s, next2);
        out += `diff(${latexToMathExpr(body)}, ${dDenN[1]}, ${dNumN[1]})`;
        i = afterBody;
        continue;
      }

      // First derivative: \frac{d}{dx} body
      const dDen = denTrim.match(/^d([A-Za-z\u0600-\u06FF])$/);
      if (numTrim === 'd' && dDen) {
        const [body, afterBody] = readMathArg(s, next2);
        out += `diff(${latexToMathExpr(body)}, ${dDen[1]})`;
        i = afterBody;
        continue;
      }

      const numExpr = latexToMathExpr(num);
      const denExpr = latexToMathExpr(den);
      const nWrap = /[+\-*/]/.test(numExpr) ? `(${numExpr})` : numExpr;
      const dWrap = /[+\-*/^]/.test(denExpr) ? `(${denExpr})` : denExpr;

      // Mixed number: standalone integer immediately followed by \frac{a}{b}, e.g. 2\frac{1}{2} -> (2 + 1 / 2)
      const mixedMatch = out.match(/(?:^|[+\-*/(=,\s])(\d+)$/);
      if (mixedMatch && numExpr && denExpr && !/[A-Za-z]/.test(numExpr) && !/[A-Za-z]/.test(denExpr)) {
        out += ` + (${nWrap} / ${dWrap})`;
      } else if (/[A-Za-z0-9)]$/.test(out)) {
        out += ` * (${nWrap} / ${dWrap})`;
      } else {
        out += `${nWrap} / ${dWrap}`;
      }
      i = next2;
      continue;
    }

    // Roots: \sqrt[n]{x} or \sqrt{x}
    if (s.startsWith('\\sqrt', i)) {
      const [optRoot, next1] = readBracketGroup(s, i + 5);
      const [radicand, next2] = readBraceGroup(s, next1);
      const inner = latexToMathExpr(radicand);
      if (optRoot !== null) {
        const n = latexToMathExpr(optRoot);
        if (n === '3') out += `cbrt(${inner})`;
        else out += `nroot(${inner}, ${n})`;
      } else {
        out += `sqrt(${inner})`;
      }
      i = next2;
      continue;
    }

    // Binomial: \binom{n}{r}
    if (s.startsWith('\\binom', i)) {
      const [n, next1] = readBraceGroup(s, i + 6);
      const [r, next2] = readBraceGroup(s, next1);
      out += `nCr(${latexToMathExpr(n)}, ${latexToMathExpr(r)})`;
      i = next2;
      continue;
    }

    // Trig/Log powers: \sin^{2}(30) -> (sin(30))^2
    const fnPowMatch = s
      .slice(i)
      .match(/^\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log)\s*\^/);
    if (fnPowMatch) {
      const rawFn = fnPowMatch[1];
      const fnName =
        rawFn === 'arcsin'
          ? 'asin'
          : rawFn === 'arccos'
          ? 'acos'
          : rawFn === 'arctan'
          ? 'atan'
          : rawFn === 'log'
          ? 'log10'
          : rawFn;
      const [exp, next1] = readBraceGroup(s, i + fnPowMatch[0].length);
      const [arg, next2] = readMathArg(s, next1);
      const expExpr = latexToMathExpr(exp);
      const expWrap = expExpr.length === 1 || /^\d+$/.test(expExpr) ? `^${expExpr}` : `^(${expExpr})`;
      out += `(${fnName}(${latexToMathExpr(arg)}))${expWrap}`;
      i = next2;
      continue;
    }

    // Logarithm with base: \log_{b}(x) or \log_2(x)
    if (s.startsWith('\\log', i) && !/[a-zA-Z]/.test(s[i + 4] ?? '')) {
      const { sub, next } = readSubSup(s, i + 4);
      if (sub !== null) {
        const [arg, next2] = readMathArg(s, next);
        const baseClean = latexToMathExpr(sub);
        const xClean = latexToMathExpr(arg);
        if (baseClean === '10') out += `log10(${xClean})`;
        else if (baseClean === '2') out += `log2(${xClean})`;
        else out += `log(${xClean}, ${baseClean})`;
        i = next2;
        continue;
      }
    }

    // Exponents: ^{expr} or ^x
    if (s[i] === '^') {
      const [exp, next1] = readBraceGroup(s, i + 1);
      const expExpr = latexToMathExpr(exp);
      out = wrapExponentBase(out);
      out += expExpr.length === 1 || /^\d+$/.test(expExpr) ? `^${expExpr}` : `^(${expExpr})`;
      i = next1;
      continue;
    }

    out += s[i];
    i++;
  }

  // 5. Standard LaTeX operators, relations & symbols
  out = out
    .replace(/\\cdot|\\times/g, ' * ')
    .replace(/\\div/g, ' / ')
    .replace(/\\pm/g, ' +- ')
    .replace(/\\neq|\\ne/g, ' != ')
    .replace(/\\leq|\\le/g, ' <= ')
    .replace(/\\geq|\\ge/g, ' >= ')
    .replace(/\\cup/g, ' ∪ ')
    .replace(/\\cap/g, ' ∩ ')
    .replace(/\\setminus/g, ' ∖ ')
    .replace(/\\infty/g, 'Infinity')
    .replace(/\\subseteq/g, ' ⊆ ')
    .replace(/\\in(?![a-zA-Z])/g, ' ∈ ')
    .replace(/\\notin(?![a-zA-Z])/g, ' ∉ ')
    .replace(/\\emptyset/g, '{}')
    .replace(/\\pi/g, 'pi')
    .replace(/\\theta/g, 'theta')
    .replace(/\\alpha/g, 'alpha')
    .replace(/\\beta/g, 'beta')
    .replace(/\\gamma/g, 'gamma')
    .replace(/\\Delta/g, 'Delta')
    .replace(/\\lambda/g, 'lambda')
    .replace(/\\mu/g, 'mu')
    .replace(/\\sigma/g, 'sigma')
    .replace(/\\omega/g, 'omega')
    .replace(/\\phi/g, 'phi')
    .replace(/\\arcsin/g, 'asin')
    .replace(/\\arccos/g, 'acos')
    .replace(/\\arctan/g, 'atan')
    .replace(/\\sinh/g, 'sinh')
    .replace(/\\cosh/g, 'cosh')
    .replace(/\\tanh/g, 'tanh')
    .replace(/\\sin/g, 'sin')
    .replace(/\\cos/g, 'cos')
    .replace(/\\tan/g, 'tan')
    .replace(/\\sec/g, 'sec')
    .replace(/\\csc/g, 'csc')
    .replace(/\\cot/g, 'cot')
    .replace(/\\ln/g, 'ln')
    .replace(/\\log/g, 'log10')
    .replace(/\\exp/g, 'exp')
    .replace(/\\gcd/g, 'gcd')
    .replace(/\\det/g, 'det')
    .replace(/\\bmod|\\mod/g, ' mod ')
    .replace(/\\to|\\rightarrow/g, ' -> ')
    .replace(/\\rightleftharpoons/g, ' <=> ')
    .replace(/\{|\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Implicit multiplication like "2x" -> "2*x" (skip function names like log10, log2)
  out = out.replace(/(\d)([a-zA-Z])(?![a-zA-Z0-9])/g, '$1*$2');

  return out;
}
