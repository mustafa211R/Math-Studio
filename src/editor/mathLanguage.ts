import { StreamLanguage } from '@codemirror/language';

const KEYWORDS = new Set([
  'solve', 'dsolve', 'ode', 'diff', 'integrate', 'plot', 'simplify', 'expand', 'factor', 'to', 'in',
  'if', 'else', 'for', 'while', 'do', 'func', 'import', 'js', 'return', 'break', 'continue',
  'longdiv', 'polydiv', 'divmod', 'lim', 'limit', 'primefactors', 'primeFactors', 'base', 'convertBase',
  'حل', 'حلل', 'فك', 'بسط', 'بسّط', 'تبسيط', 'قسمة_مطولة', 'قسمة',
  'اشتق', 'كامل', 'نهاية', 'ارسم', 'عوامل_أولية', 'تحويل_أساس',
]);

const FUNCTIONS = new Set([
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sec', 'csc', 'cot',
  'sinh', 'cosh', 'tanh', 'sqrt', 'cbrt', 'nroot', 'root', 'pow', 'abs',
  'log', 'log10', 'log2', 'ln', 'exp', 'mod', 'gcd', 'lcm', 'isPrime',
  'combinations', 'permutations', 'nCr', 'nPr', 'factorial',
  'mean', 'average', 'avg', 'median', 'mode', 'std', 'stddev', 'variance', 'sum', 'prod', 'min', 'max', 'quantile', 'cumsum', 'round', 'floor', 'ceil',
  'det', 'inv', 'transpose', 'dot', 'cross', 'norm',
  'جا', 'جتا', 'ظا', 'قا', 'قتا', 'ظتا', 'جذر', 'جذر_تكعيبي', 'جذر_نوني',
  'لو', 'لو2', 'لن', 'مطلق', 'قوة', 'باقي', 'مضروب', 'توافيق', 'تباديل',
  'ق_م_أ', 'م_م_أ', 'مجموع', 'جداء', 'متوسط', 'وسيط', 'انحراف', 'محدد', 'معكوس', 'مدور',
]);

const UNITS = new Set([
  'm', 'cm', 'mm', 'km', 's', 'ms', 'min', 'h', 'hr', 'kg', 'g', 'mg', 'N', 'kN',
  'J', 'kJ', 'W', 'kW', 'Pa', 'kPa', 'V', 'mV', 'A', 'mA', 'ohm', 'Hz', 'kHz', 'MHz',
  'm/s', 'km/h', 'deg', 'rad', 'grad', 'C', 'K', 'mol', 'L', 'mL', 'in', 'ft', 'lb',
]);

const CONSTANTS = new Set(['pi', 'e', 'i', 'g_0', 'c_0', 'h_p', 'k_B', 'G_N', 'e_0', 'N_A', 'Infinity']);

export const mathStudioLanguage = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null;

    // Heading lines (# Title / ## Section)
    if (stream.sol() && stream.peek() === '#') {
      stream.skipToEnd();
      return 'heading';
    }

    // Comments (// ...)
    if (stream.match(/^\/\/.*/)) {
      return 'comment';
    }

    // Quoted note strings ("...")
    if (stream.match(/^"(?:[^"\\]|\\.)*"/)) {
      return 'string';
    }

    // Numbers (Western and Eastern Arabic)
    if (stream.match(/^(?:[0-9٠-٩]+(?:\.[0-9٠-٩]+)?(?:e[+-]?[0-9]+)?|\.[0-9]+)/i)) {
      return 'number';
    }

    // Operators & ranges
    if (stream.match(/^(?:\.\.|<=|>=|!=|==|[+\-*/^=<>!,:;×÷−±≈])/)) {
      return 'operator';
    }

    // Brackets
    if (stream.match(/^[()[\]{}]/)) {
      return 'bracket';
    }

    // Identifiers (Latin + Greek + Arabic)
    if (stream.match(/^[A-Za-z_\u0370-\u03FF\u0621-\u064A][A-Za-z0-9_\u0370-\u03FF\u0621-\u064A]*/)) {
      const word = stream.current();
      if (KEYWORDS.has(word.toLowerCase()) || KEYWORDS.has(word)) return 'keyword';
      if (FUNCTIONS.has(word.toLowerCase()) || FUNCTIONS.has(word)) return 'function';
      if (CONSTANTS.has(word)) return 'atom';
      if (UNITS.has(word)) return 'unit';
      return 'variableName';
    }

    stream.next();
    return null;
  },
});
