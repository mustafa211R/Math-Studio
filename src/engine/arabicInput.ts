const EASTERN_TO_WESTERN: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

const ARABIC_VAR_TO_LATIN: Record<string, string> = {
  'س': '_ar_x',
  'ص': '_ar_y',
  'ع': '_ar_z',
  'ل': '_ar_l',
  'م': '_ar_m',
  'ن': '_ar_n',
  'ك': '_ar_k',
  'هـ': '_ar_h',
  'ق': '_ar_q',
  'ف': '_ar_f',
  'ط': '_ar_t',
  'ب': '_ar_b',
  'أ': '_ar_a',
  'ج': '_ar_c',
  'د': '_ar_d',
};

const LATIN_TO_ARABIC_VAR: Record<string, string> = Object.fromEntries(
  Object.entries(ARABIC_VAR_TO_LATIN).map(([ar, lat]) => [lat, ar])
);

const KEYWORD_MAP: [RegExp, string][] = [
  // Line-start commands (space or parenthesis form)
  [/^حل\s+/, 'solve '],
  [/^حلل\s*\(/, 'factor('],
  [/^حلل\s+/, 'factor '],
  [/^فك\s*\(/, 'expand('],
  [/^فك\s+/, 'expand '],
  [/^بسط\s*\(/, 'simplify('],
  [/^بسّط\s*\(/, 'simplify('],
  [/^تبسيط\s*\(/, 'simplify('],
  [/^قسمة_مطولة\s*\(/, 'longdiv('],
  [/^قسمة\s*\(/, 'divmod('],
  [/^اشتق\s*\(/, 'diff('],
  [/^اشتق\s+/, 'diff '],
  [/^كامل\s*\(/, 'integrate('],
  [/^كامل\s+/, 'integrate '],
  [/^نهاية\s*\(/, 'lim('],
  [/^ارسم\s+/, 'plot '],
  [/^عوامل_أولية\s*\(/, 'primeFactors('],
  [/^تحويل_أساس\s*\(/, 'base('],
  // Inline function keywords (Unicode-aware boundaries)
  [/(?<![\u0600-\u06FF])جذر_نوني\s*\(/g, 'nroot('],
  [/(?<![\u0600-\u06FF])جذر_تكعيبي\s*\(/g, 'cbrt('],
  [/(?<![\u0600-\u06FF])جذر\s*\(/g, 'sqrt('],
  [/(?<![\u0600-\u06FF])جا\s*\(/g, 'sin('],
  [/(?<![\u0600-\u06FF])جتا\s*\(/g, 'cos('],
  [/(?<![\u0600-\u06FF])ظا\s*\(/g, 'tan('],
  [/(?<![\u0600-\u06FF])قا\s*\(/g, 'sec('],
  [/(?<![\u0600-\u06FF])قتا\s*\(/g, 'csc('],
  [/(?<![\u0600-\u06FF])ظتا\s*\(/g, 'cot('],
  [/(?<![\u0600-\u06FF])لو_2\s*\(/g, 'log2('],
  [/(?<![\u0600-\u06FF])لو2\s*\(/g, 'log2('],
  [/(?<![\u0600-\u06FF])لن\s*\(/g, 'ln('],
  [/(?<![\u0600-\u06FF])مطلق\s*\(/g, 'abs('],
  [/(?<![\u0600-\u06FF])قوة\s*\(/g, 'pow('],
  [/(?<![\u0600-\u06FF])باقي\s*\(/g, 'mod('],
  [/(?<![\u0600-\u06FF])مضروب\s*\(/g, 'factorial('],
  [/(?<![\u0600-\u06FF])توافيق\s*\(/g, 'combinations('],
  [/(?<![\u0600-\u06FF])تباديل\s*\(/g, 'permutations('],
  [/(?<![\u0600-\u06FF])ق_م_أ\s*\(/g, 'gcd('],
  [/(?<![\u0600-\u06FF])م_م_أ\s*\(/g, 'lcm('],
  [/(?<![\u0600-\u06FF])مجموع\s*\(/g, 'sum('],
  [/(?<![\u0600-\u06FF])جداء\s*\(/g, 'prod('],
  [/(?<![\u0600-\u06FF])متوسط\s*\(/g, 'mean('],
  [/(?<![\u0600-\u06FF])وسيط\s*\(/g, 'median('],
  [/(?<![\u0600-\u06FF])انحراف\s*\(/g, 'std('],
  [/(?<![\u0600-\u06FF])محدد\s*\(/g, 'det('],
  [/(?<![\u0600-\u06FF])معكوس\s*\(/g, 'inv('],
  [/(?<![\u0600-\u06FF])مدور\s*\(/g, 'transpose('],
];

export function normalizeDigitsAndSeparators(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => EASTERN_TO_WESTERN[d] ?? d)
    .replace(/٫/g, '.')
    .replace(/،/g, ',')
    .replace(/؛/g, ';')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/∛\s*\(/g, 'cbrt(');
}

/** Map لو(x, b) -> log(x, b) and لو(x) -> log10(x) by inspecting balanced parentheses */
function normalizeArabicLog(input: string): string {
  let out = input;
  const re = /(?<![\u0600-\u06FF])لو\s*\(/;
  let guard = 0;
  while (guard < 20) {
    guard++;
    const match = re.exec(out);
    if (!match) break;
    const start = match.index;
    const openIdx = start + match[0].length - 1;
    let depth = 0;
    let hasTopComma = false;
    let closeIdx = -1;
    for (let i = openIdx; i < out.length; i++) {
      if (out[i] === '(') depth++;
      else if (out[i] === ')') {
        depth--;
        if (depth === 0) {
          closeIdx = i;
          break;
        }
      } else if (out[i] === ',' && depth === 1) {
        hasTopComma = true;
      }
    }
    if (closeIdx === -1) {
      out = out.slice(0, start) + 'log10(' + out.slice(openIdx + 1);
      break;
    }
    const fnName = hasTopComma ? 'log' : 'log10';
    out = out.slice(0, start) + fnName + '(' + out.slice(openIdx + 1);
  }
  return out;
}

export function normalizeArabicMath(input: string): {
  normalized: string;
  usedArabicVars: boolean;
} {
  let out = normalizeDigitsAndSeparators(input.trim());
  out = normalizeArabicLog(out);

  // Replace Arabic command keywords
  for (const [regex, replacement] of KEYWORD_MAP) {
    out = out.replace(regex, replacement);
  }

  // Replace Arabic single-letter variables with internal ASCII identifiers
  let usedArabicVars = false;
  const sortedKeys = Object.keys(ARABIC_VAR_TO_LATIN).sort((a, b) => b.length - a.length);
  for (const arVar of sortedKeys) {
    const escaped = arVar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const varRegex = new RegExp(`(?<![\\u0600-\\u06FF])${escaped}(?![\\u0600-\\u06FF])`, 'g');
    const beforeDigit = new RegExp(`(\\d)\\s*(?<![\\u0600-\\u06FF])${escaped}(?![\\u0600-\\u06FF])`, 'g');
    if (varRegex.test(out)) {
      usedArabicVars = true;
      out = out.replace(beforeDigit, `$1*${ARABIC_VAR_TO_LATIN[arVar]}`);
      out = out.replace(varRegex, ARABIC_VAR_TO_LATIN[arVar]);
    }
  }

  return { normalized: out, usedArabicVars };
}

export function restoreArabicVars(text: string): string {
  let out = text;
  for (const [lat, ar] of Object.entries(LATIN_TO_ARABIC_VAR)) {
    out = out.split(lat).join(ar);
  }
  return out;
}

export function restoreArabicVarName(name: string): string {
  return LATIN_TO_ARABIC_VAR[name] ?? name;
}

export function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}
