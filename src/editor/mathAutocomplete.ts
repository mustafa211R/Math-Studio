import { Completion, CompletionContext, CompletionResult, snippet } from '@codemirror/autocomplete';
import { FUNCTION_DOCS, FUNCTION_DOC_MAP, paramHelp, parseSignature } from './functionDocs';

const JS_MATH_FUNCTIONS = [
  'abs', 'acos', 'acosh', 'asin', 'asinh', 'atan', 'atan2', 'atanh', 'cbrt', 'ceil', 'clz32',
  'cos', 'cosh', 'exp', 'expm1', 'floor', 'fround', 'hypot', 'imul', 'log', 'log10', 'log1p',
  'log2', 'max', 'min', 'pow', 'random', 'round', 'sign', 'sin', 'sinh', 'sqrt', 'tan', 'tanh', 'trunc',
];
const JS_MATH_CONSTANTS = ['E', 'LN10', 'LN2', 'LOG10E', 'LOG2E', 'PI', 'SQRT1_2', 'SQRT2', 'e', 'pi'];
const JS_MATH_COMPLETIONS = [
  ...JS_MATH_FUNCTIONS.map((name) => ({
    label: `math.${name}(`, type: 'function', detail: `JavaScript Math.${name}`
  })),
  ...JS_MATH_CONSTANTS.map((name) => ({
    label: `math.${name}`, type: 'constant', detail: `JavaScript Math.${name}`
  })),
];

const BASE_COMPLETIONS = [
  { label: 'if (condition) {', apply: 'if (x == 6) {\n  \n}', type: 'keyword', detail: 'Conditional block' },
  { label: 'else {', apply: 'else {\n  \n}', type: 'keyword', detail: 'Alternative branch' },
  { label: 'for (init; condition; update) {', apply: 'for (i = 1; i <= 5; i = i + 1) {\n  \n}', type: 'keyword', detail: 'Counted loop' },
  { label: 'while (condition) {', apply: 'while (x < 5) {\n  \n}', type: 'keyword', detail: 'While loop' },
  { label: 'do {', apply: 'do {\n  \n} while (x < 5)', type: 'keyword', detail: 'Do-while loop' },
  { label: 'func name(args) {', apply: 'func f(x) {\n  return x\n}', type: 'keyword', detail: 'Function definition' },
  { label: 'import ', type: 'keyword', detail: 'Import a project Math file' },
  { label: 'return ', type: 'keyword', detail: 'Return a function value' },
  ...JS_MATH_COMPLETIONS,
  { label: 'solve ', type: 'keyword', detail: 'حل معادلة بالخطوات / Solve equation' },
  { label: 'factor(expr)', apply: 'factor(x^2 - 9)', type: 'keyword', detail: 'التحليل الجبري / Factorize' },
  { label: 'expand(expr)', apply: 'expand((x + 3)^2)', type: 'keyword', detail: 'فك الأقواس / Expand' },
  { label: 'longdiv(P, D)', apply: 'longdiv(x^3 - 2*x^2 - 4, x - 3)', type: 'keyword', detail: 'القسمة المطولة لكثيرات الحدود / Polynomial long division' },
  { label: 'divmod(a, b)', apply: 'divmod(127, 5)', type: 'keyword', detail: 'قسمة مطولة مع باقٍ / Integer long division' },
  { label: 'primeFactors(n)', apply: 'primeFactors(360)', type: 'keyword', detail: 'العوامل الأولية / Prime factors' },
  { label: 'base(val, to, from)', apply: 'base(255, 2)', type: 'keyword', detail: 'تحويل الأساس العددي / Convert base' },
  { label: 'diff(expr, x, n)', apply: 'diff(x^3 - 3*x, x)', type: 'keyword', detail: 'المشتقة / Derivative' },
  { label: 'integrate(expr, x)', apply: 'integrate(x^2 + 3*x, x)', type: 'keyword', detail: 'التكامل غير المحدد / Indefinite integral' },
  { label: 'integrate(expr, x, a, b)', apply: 'integrate(x^2, x, 0, 3)', type: 'keyword', detail: 'التكامل المحدد / Definite integral' },
  { label: 'lim(expr, x, a)', apply: 'lim((x^2 - 4)/(x - 2), x, 2)', type: 'keyword', detail: 'النهاية / Limit' },
  { label: 'sum(expr, k, a, b)', apply: 'sum(k^2, k, 1, 5)', type: 'function', detail: 'Summation Σ over an inclusive integer range' },
  { label: 'sum([values])', apply: 'sum([10, 20, 30])', type: 'function', detail: 'Sum values in an array' },
  { label: 'prod(expr, k, a, b)', apply: 'prod(k, k, 1, 5)', type: 'function', detail: 'Product Π over an inclusive integer range' },
  { label: 'mean([values])', apply: 'mean([2, 4, 6, 8])', type: 'function', detail: 'Arithmetic mean' },
  { label: 'median([values])', apply: 'median([1, 3, 5, 7, 9])', type: 'function', detail: 'Median' },
  { label: 'std([values])', apply: 'std([2, 4, 4, 4, 5, 5, 7, 9])', type: 'function', detail: 'Standard deviation' },
  { label: 'variance([values])', apply: 'variance([2, 4, 6, 8])', type: 'function', detail: 'Variance' },
  { label: 'mode([values])', apply: 'mode([1, 2, 2, 3, 4])', type: 'function', detail: 'Most frequent value(s)' },
  { label: 'quantile([values], p)', apply: 'quantile([10, 20, 30, 40], 0.5)', type: 'function', detail: 'Quantile for p between 0 and 1' },
  { label: 'cumsum([values])', apply: 'cumsum([2, 3, 5])', type: 'function', detail: 'Cumulative sum' },
  { label: 'min([values])', apply: 'min([4, 2, 9, 1])', type: 'function', detail: 'Minimum value' },
  { label: 'max([values])', apply: 'max([4, 2, 9, 1])', type: 'function', detail: 'Maximum value' },
  { label: 'dsolve(diff(y, x) = y, y, x)', apply: 'dsolve(diff(y, x) = y, y, x)', type: 'function', detail: 'Solve a supported ordinary differential equation' },
  { label: 'dsolve(diff(y, x, 2) + 3*diff(y, x) + 2*y = 0, y, x)', apply: 'dsolve(diff(y, x, 2) + 3*diff(y, x) + 2*y = 0, y, x)', type: 'function', detail: 'Solve a homogeneous second-order ODE with constant coefficients' },
  { label: 'simplify(expr)', apply: 'simplify(x^2 + 2*x + 1)', type: 'keyword', detail: 'التبسيط الجبري / Simplify' },
  { label: 'plot expr, x = a..b', apply: 'plot sin(x), x = -6..6', type: 'keyword', detail: 'رسم منحنى / Plot 2D curve' },
  { label: 'nroot(x, n)', apply: 'nroot(32, 5)', type: 'function', detail: 'الجذر النوني / Nth root' },
  { label: 'cbrt(', type: 'function', detail: 'الجذر التكعيبي / Cube root' },
  { label: 'sqrt(', type: 'function', detail: 'الجذر التربيعي / Square root' },
  { label: '□²', apply: 'x^2', type: 'operator', detail: 'تربيع / Square' },
  { label: '□³', apply: 'x^3', type: 'operator', detail: 'تكعيب / Cube' },
  { label: 'ln(', type: 'function', detail: 'اللوغاريتم الطبيعي / Natural log' },
  { label: 'log10(', type: 'function', detail: 'اللوغاريتم العشري / Base-10 log' },
  { label: 'log2(', type: 'function', detail: 'اللوغاريتم الثنائي / Base-2 log' },
  { label: 'log(x, b)', apply: 'log(81, 3)', type: 'function', detail: 'لوغاريتم بأساس مخصص / Custom base log' },
  { label: 'exp(', type: 'function', detail: 'الدالة الأسية eˣ / Exponential' },
  { label: 'gcd(', type: 'function', detail: 'القاسم المشترك الأكبر / GCD' },
  { label: 'lcm(', type: 'function', detail: 'المضاعف المشترك الأصغر / LCM' },
  { label: 'mod(', type: 'function', detail: 'باقي القسمة / Modulo' },
  { label: 'nCr(', type: 'function', detail: 'التوافيق / Combinations' },
  { label: 'nPr(', type: 'function', detail: 'التباديل / Permutations' },
  { label: 'factorial(', type: 'function', detail: 'المضروب / Factorial' },
  { label: 'isPrime(', type: 'function', detail: 'فحص العدد الأولي / Primality test' },
  { label: 'sin(', type: 'function', detail: 'جيب الزاوية / Sine' },
  { label: 'cos(', type: 'function', detail: 'جيب التمام / Cosine' },
  { label: 'tan(', type: 'function', detail: 'الظل / Tangent' },
  { label: 'abs(', type: 'function', detail: 'القيمة المطلقة / Absolute value' },
  { label: 'mean([', type: 'function', detail: 'المتوسط الحسابي / Average' },
  { label: 'median([', type: 'function', detail: 'الوسيط / Median' },
  { label: 'std([', type: 'function', detail: 'الانحراف المعياري / Standard deviation' },
  { label: 'det(', type: 'function', detail: 'محدد المصفوفة / Determinant' },
  { label: 'inv(', type: 'function', detail: 'معكوس المصفوفة / Inverse' },
  { label: 'transpose(', type: 'function', detail: 'مدوّر المصفوفة / Transpose' },
  { label: 'dot(', type: 'function', detail: 'الضرب القياسي / Dot product' },
  { label: 'cross(', type: 'function', detail: 'الضرب الاتجاهي / Cross product' },
  { label: 'pi', type: 'constant', detail: '3.14159...' },
  { label: 'g_0', type: 'constant', detail: '9.80665 m/s²' },
  { label: 'c_0', type: 'constant', detail: 'سرعة الضوء / Speed of light' },
  { label: 'h_p', type: 'constant', detail: 'ثابت بلانك / Planck constant' },
  { label: 'k_B', type: 'constant', detail: 'ثابت بولتزمان / Boltzmann constant' },
  { label: 'N_A', type: 'constant', detail: 'عدد أفوغادرو / Avogadro constant' },
  // Arabic autocomplete keywords
  { label: 'حل ', type: 'keyword', detail: 'حل معادلة بالخطوات' },
  { label: 'حلل(', type: 'keyword', detail: 'تحليل جبري' },
  { label: 'فك(', type: 'keyword', detail: 'فك الأقواس' },
  { label: 'قسمة_مطولة(', type: 'keyword', detail: 'قسمة مطولة لكثيرات الحدود' },
  { label: 'اشتق(', type: 'keyword', detail: 'المشتقة' },
  { label: 'كامل(', type: 'keyword', detail: 'التكامل المحدد أو غير المحدد' },
  { label: 'نهاية(', type: 'keyword', detail: 'حساب النهاية' },
  { label: 'عوامل_أولية(', type: 'keyword', detail: 'التحليل لعوامل أولية' },
  { label: 'تحويل_أساس(', type: 'keyword', detail: 'تحويل بين الأنظمة العددية' },
  { label: 'ارسم ', type: 'keyword', detail: 'رسم منحنى' },
  { label: 'جا(', type: 'function', detail: 'جيب الزاوية' },
  { label: 'جتا(', type: 'function', detail: 'جيب التمام' },
  { label: 'ظا(', type: 'function', detail: 'الظل' },
  { label: 'جذر(', type: 'function', detail: 'الجذر التربيعي' },
  { label: 'جذر_نوني(', type: 'function', detail: 'الجذر النوني' },
  { label: 'لو(', type: 'function', detail: 'اللوغاريتم العشري أو بأساس' },
  { label: 'لن(', type: 'function', detail: 'اللوغاريتم الطبيعي' },
];

const docInfo = (docName: string) => () => {
  const doc = FUNCTION_DOC_MAP.get(docName)!;
  const root = document.createElement('div');
  root.style.cssText = 'max-width:380px;white-space:normal;line-height:1.45;font-size:12px';
  doc.sigs.forEach((sig) => { const c = document.createElement('code'); c.textContent = sig; c.style.display = 'block'; c.style.fontWeight = '600'; root.append(c); });
  const en = document.createElement('div'); en.textContent = doc.en; en.style.marginTop = '4px'; root.append(en);
  const ar = document.createElement('div'); ar.textContent = doc.ar; ar.dir = 'rtl'; ar.style.opacity = '.85'; root.append(ar);
  const seen = new Set<string>();
  doc.sigs.forEach((sig) => parseSignature(sig).params.forEach((p) => {
    if (seen.has(p.name)) return; seen.add(p.name);
    const h = paramHelp(p.name); if (!h) return;
    const row = document.createElement('div'); row.style.marginTop = '2px';
    const b = document.createElement('b'); b.textContent = `${p.rest ? '…' : ''}${p.name}${p.optional ? '?' : ''}: `;
    row.append(b, document.createTextNode(h.en));
    root.append(row);
  }));
  const ex = document.createElement('code'); ex.textContent = doc.example; ex.style.cssText = 'display:block;margin-top:5px;opacity:.85;direction:ltr;text-align:left'; root.append(ex);
  return root;
};

/** One completion per documented function: inserts `name(param, …)` with the required parameters as Tab-able placeholders. */
const DOC_COMPLETIONS: Completion[] = FUNCTION_DOCS.map((doc) => {
  const { params } = parseSignature(doc.sigs[0]);
  const required = params.filter((p) => !p.optional);
  const template = `${doc.name}(${required.map((p, i) => `\${${i + 1}:${p.rest ? p.name : p.name}}`).join(', ')})`;
  return {
    label: doc.name,
    type: 'function',
    detail: `(${params.map((p) => `${p.rest ? '…' : ''}${p.name}${p.optional ? '?' : ''}`).join(', ')})`,
    info: docInfo(doc.name),
    apply: required.length ? snippet(template) : `${doc.name}()`,
    boost: 1,
  } as Completion;
});
const DOCUMENTED = new Set(FUNCTION_DOCS.map((f) => f.name));
// The hand-written call-shaped entries (`mean([values])`, `cbrt(`…) are replaced by the documented versions above.
const BASE_COMPLETIONS_DEDUPED = BASE_COMPLETIONS.filter((c) => { const m = /^([A-Za-z_][A-Za-z0-9_]*)\(/.exec(c.label); return !(m && DOCUMENTED.has(m[1])); });

export interface MathVariableSuggestion {
  name: string;
  valueText?: string;
  kind?: string;
}

export function createMathAutocomplete(
  getVariables: () => MathVariableSuggestion[],
  getImportFiles: () => string[] = () => [],
) {
  return (context: CompletionContext): CompletionResult | null => {
    const currentLine = context.state.doc.lineAt(context.pos);
    const beforeCursor = currentLine.text.slice(0, context.pos - currentLine.from);
    const importPrefix = beforeCursor.match(/^\s*import\s+([^\s]*)$/);
    if (importPrefix) {
      const typed = importPrefix[1] ?? '';
      const from = context.pos - typed.length;
      return {
        from,
        options: getImportFiles().map((path) => ({
          label: path, apply: `"${path}"`, type: 'file', detail: 'Math language module',
          boost: path.toLowerCase().startsWith(typed.toLowerCase()) ? 5 : 0,
        })),
      };
    }
    // A single underscore introduces a mathematical sequence subscript. The
    // identifier after it is the independent index variable, so completion
    // replaces only that suffix (for example, `y_n` suggests `n`, not one
    // scalar variable named `y_n`). Double underscore remains an ordinary name.
    const sequenceIndex = beforeCursor.match(/(?:^|[^A-Za-z0-9_])([A-Za-z\u0621-\u064A][A-Za-z0-9\u0621-\u064A]*)_([A-Za-z\u0621-\u064A][A-Za-z0-9\u0621-\u064A]*)?$/);
    const allVariables = getVariables();
    const toVariableItems = (items: MathVariableSuggestion[]) => items.map((variable) => ({
      label: variable.name,
      type: 'variable',
      detail: variable.valueText ? `${variable.name} = ${variable.valueText}` : (variable.kind === 'function' ? 'worksheet function' : 'worksheet variable'),
      boost: 2,
    }));
    if (sequenceIndex) {
      const typedIndex = sequenceIndex[2] ?? '';
      return {
        from: context.pos - typedIndex.length,
        options: toVariableItems(allVariables.filter((variable) => variable.kind !== 'function')),
      };
    }
    // A numeric subscript is already complete (x_5); do not offer a scalar
    // completion that could replace the mathematical index.
    if (/(?:^|[^A-Za-z0-9_])[A-Za-z\u0621-\u064A][A-Za-z0-9\u0621-\u064A]*_\d+$/.test(beforeCursor)) return null;

    // Suggestions belong to identifiers, never numeric literals. This avoids
    // offering names such as `log` immediately after a value like `10`.
    const word = context.matchBefore(/[A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A]*/);
    if (!word || (word.from === word.to && !context.explicit)) return null;

    return {
      from: word.from,
      options: [...toVariableItems(allVariables), ...DOC_COMPLETIONS, ...BASE_COMPLETIONS_DEDUPED],
    };
  };
}
