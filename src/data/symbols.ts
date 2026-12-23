export interface PaletteSymbol {
  /** Pure mathematical display label (NO programming function names) */
  label: string;
  /** Textbook KaTeX preview rendered inside the (x) window button */
  tex: string;
  /** Word-style MathLive LaTeX template with fillable dotted placeholder boxes (#0 / #?) */
  latexTemplate?: string;
  /** Executable fallback text for plain/source mode or complex multi-arg templates */
  insert: string;
  nameEn: string;
  nameAr: string;
}

export const SYMBOL_CATEGORIES: {
  id: string;
  labelEn: string;
  labelAr: string;
  items: PaletteSymbol[];
}[] = [
  {
    id: 'powers',
    labelEn: 'Powers & Roots',
    labelAr: 'الأسس والجذور',
    items: [
      { label: 'x²', tex: 'x^{2}', latexTemplate: '\\placeholder{}^{\\placeholder{2}}', insert: 'x^2', nameEn: 'Square', nameAr: 'تربيع' },
      { label: 'x³', tex: 'x^{3}', latexTemplate: '\\placeholder{}^{\\placeholder{3}}', insert: 'x^3', nameEn: 'Cube', nameAr: 'تكعيب' },
      { label: 'xⁿ', tex: 'x^{a}', latexTemplate: '\\placeholder{}^{\\placeholder{}}', insert: 'x^3', nameEn: 'Exponent', nameAr: 'أس / قوة' },
      { label: 'x⁻¹', tex: 'x^{-1}', latexTemplate: '\\placeholder{}^{\\placeholder{-1}}', insert: 'x^-1', nameEn: 'Reciprocal', nameAr: 'المقلوب' },
      { label: 'xₙ', tex: 'x_{n}', latexTemplate: '\\placeholder{}_{\\placeholder{}}', insert: 'x_1', nameEn: 'Subscript', nameAr: 'دليل سفلي' },
      { label: '√x', tex: '\\sqrt{x}', latexTemplate: '\\sqrt{\\placeholder{}}', insert: 'sqrt(144)', nameEn: 'Square Root', nameAr: 'جذر تربيعي' },
      { label: '∛x', tex: '\\sqrt[3]{x}', latexTemplate: '\\sqrt[\\placeholder{3}]{\\placeholder{}}', insert: 'cbrt(27)', nameEn: 'Cube Root', nameAr: 'جذر تكعيبي' },
      { label: 'ⁿ√x', tex: '\\sqrt[n]{x}', latexTemplate: '\\sqrt[\\placeholder{}]{\\placeholder{}}', insert: 'nroot(32, 5)', nameEn: 'Nth Root', nameAr: 'جذر نوني' },
      { label: 'eˣ', tex: 'e^{x}', latexTemplate: 'e^{\\placeholder{}}', insert: 'e^2', nameEn: 'Exponential', nameAr: 'الأس الطبيعي' },
      { label: '10ˣ', tex: '10^{x}', latexTemplate: '10^{\\placeholder{}}', insert: '10^3', nameEn: 'Power of Ten', nameAr: 'أس العشرة' },
      { label: '2ˣ', tex: '2^{x}', latexTemplate: '2^{\\placeholder{}}', insert: '2^10', nameEn: 'Power of Two', nameAr: 'أس الاثنين' },
      { label: '|x|', tex: '\\left|x\\right|', latexTemplate: '\\left|\\placeholder{}\\right|', insert: 'abs(-5)', nameEn: 'Absolute Value', nameAr: 'القيمة المطلقة' },
      { label: 'n!', tex: 'n!', latexTemplate: '\\placeholder{}!', insert: 'factorial(6)', nameEn: 'Factorial', nameAr: 'المضروب' },
      { label: '→₂', tex: '(n)_{2}', insert: 'base(255, 2)', nameEn: 'Binary Base', nameAr: 'تحويل إلى ثنائي' },
      { label: '→₁₆', tex: '(n)_{16}', insert: 'base(255, 16)', nameEn: 'Hex Base', nameAr: 'تحويل إلى ست عشري' },
    ],
  },
  {
    id: 'operators',
    labelEn: 'Arithmetic & Equality Operators',
    labelAr: 'عمليات الحساب والمساواة',
    items: [
      { label: '+', tex: 'a + b', insert: ' + ', nameEn: 'Addition', nameAr: 'جمع' },
      { label: '−', tex: 'a - b', insert: ' - ', nameEn: 'Subtraction', nameAr: 'طرح' },
      { label: '=', tex: 'a = b', insert: ' = ', nameEn: 'Equality', nameAr: 'مساواة' },
      { label: '×', tex: 'a \\times b', insert: ' * ', nameEn: 'Multiplication', nameAr: 'ضرب' },
      { label: '÷', tex: 'a \\div b', insert: ' / ', nameEn: 'Division', nameAr: 'قسمة' },
      { label: '≠', tex: 'a \\ne b', insert: ' != ', nameEn: 'Not equal', nameAr: 'لا يساوي' },
      { label: '≤', tex: 'a \\le b', insert: ' <= ', nameEn: 'Less than or equal', nameAr: 'أصغر أو يساوي' },
      { label: '≥', tex: 'a \\ge b', insert: ' >= ', nameEn: 'Greater than or equal', nameAr: 'أكبر أو يساوي' },
    ],
  },
  {
    id: 'grouping',
    labelEn: 'Grouping & Parentheses',
    labelAr: 'الأقواس والتجميع',
    items: [
      { label: '(x)', tex: '\\left(x\\right)', latexTemplate: '\\left(\\placeholder{}\\right)', insert: '(x)', nameEn: 'Parentheses / Grouping', nameAr: 'الأقواس والتجميع' },
    ],
  },
  {
    id: 'division',
    labelEn: 'Fractions, Algebra & Complex',
    labelAr: 'الكسور والجبر والأعداد المركبة',
    items: [
      { label: 'a/b', tex: '\\frac{a}{b}', latexTemplate: '\\frac{\\placeholder{}}{\\placeholder{}}', insert: '(1)/(2)', nameEn: 'Fraction (Numerator over Denominator)', nameAr: 'كسر اعتيادي (بسط فوق مقام)' },
      { label: 'a+b/c', tex: '\\frac{a + b}{c}', latexTemplate: '\\frac{\\placeholder{} + \\placeholder{}}{\\placeholder{}}', insert: '(a + b) / c', nameEn: 'Sum Fraction', nameAr: 'كسر مركّب' },
      { label: '÷', tex: 'a \\div b', latexTemplate: '\\div', insert: '127 / 5', nameEn: 'Division', nameAr: 'قسمة' },
      { label: 'R', tex: 'a \\div b\\;(R)', insert: 'divmod(127, 5)', nameEn: 'Long Division (Integer)', nameAr: 'قسمة مطولة للأعداد' },
      { label: 'P÷D', tex: '\\frac{P(x)}{D(x)}', insert: 'longdiv(x^3 - 2*x^2 - 4, x - 3)', nameEn: 'Polynomial Long Division', nameAr: 'قسمة مطولة لكثيرات الحدود' },
      { label: '×', tex: 'a \\times b', latexTemplate: '\\cdot ', insert: ' * ', nameEn: 'Multiply', nameAr: 'ضرب' },
      { label: '±', tex: 'a \\pm b', latexTemplate: '\\pm ', insert: ' +- ', nameEn: 'Plus or Minus', nameAr: 'زائد أو ناقص' },
      { label: '≤', tex: '2x + 3 < 11', latexTemplate: '2x + 3 < 11', insert: '2x + 3 < 11', nameEn: 'Inequality', nameAr: 'متباينة' },
      { label: 'i', tex: 'a + bi', latexTemplate: '\\placeholder{} + \\placeholder{}i', insert: '(3 + 4i) * (2 - i)', nameEn: 'Complex Number', nameAr: 'عدد مركب' },
      { label: 'z²+4', tex: 'z^{2} + 4 = 0', latexTemplate: 'z^{2} + 4 = 0', insert: 'solve z^2 + 4 = 0', nameEn: 'Complex Equation', nameAr: 'معادلة مركبة' },
      { label: 'x³', tex: 'x^{3} - 6x^{2} + 11x - 6 = 0', latexTemplate: 'x^{3} - 6x^{2} + 11x - 6 = 0', insert: 'solve x^3 - 6*x^2 + 11*x - 6 = 0', nameEn: 'Cubic Equation', nameAr: 'معادلة تكعيبية' },
      { label: 'x⁴', tex: 'x^{4} - 5x^{2} + 4 = 0', latexTemplate: 'x^{4} - 5x^{2} + 4 = 0', insert: 'solve x^4 - 5*x^2 + 4 = 0', nameEn: 'Quartic Equation', nameAr: 'معادلة من الدرجة الرابعة' },
      { label: 'ax²', tex: 'ax^{2} + bx + c = 0', insert: 'solve 2*x^2 - 5*x + 3 = 0', nameEn: 'Quadratic Equation', nameAr: 'معادلة تربيعية' },
      { label: '(x-a)(x+a)', tex: 'x^{2} - 9', insert: 'factor(x^2 - 9)', nameEn: 'Factorize', nameAr: 'التحليل الجبري' },
      { label: '(x+a)²', tex: '(x + 3)^{2}', insert: 'expand((x + 3)^2)', nameEn: 'Expand', nameAr: 'فك الأقواس' },
      { label: 'C', tex: '\\binom{n}{r}', latexTemplate: '\\binom{\\placeholder{}}{\\placeholder{}}', insert: 'nCr(10, 3)', nameEn: 'Combinations', nameAr: 'التوافيق' },
      { label: 'P', tex: 'P(n,r)', insert: 'nPr(5, 3)', nameEn: 'Permutations', nameAr: 'التباديل' },
      { label: '2³·3²', tex: '2^{3} \\cdot 3^{2} \\cdot 5', insert: 'primeFactors(360)', nameEn: 'Prime Factors', nameAr: 'العوامل الأولية' },
    ],
  },
  {
    id: 'calculus',
    labelEn: 'Calculus',
    labelAr: 'التفاضل والتكامل',
    items: [
      { label: 'd/dx', tex: '\\frac{d}{dx}f(x)', latexTemplate: '\\frac{d}{d\\placeholder{x}}\\left(\\placeholder{}\\right)', insert: 'diff(x^3 - 3*x + 2, x)', nameEn: 'First Derivative', nameAr: 'المشتقة الأولى' },
      { label: 'd²/dx²', tex: '\\frac{d^{2}}{dx^{2}}f(x)', latexTemplate: '\\frac{d^{2}}{d\\placeholder{x}^{2}}\\left(\\placeholder{}\\right)', insert: 'diff(x^4 - 2*x^2, x, 2)', nameEn: 'Second Derivative', nameAr: 'المشتقة الثانية' },
      { label: '∫', tex: '\\int f(x)\\,dx', latexTemplate: '\\int \\placeholder{}\\,d\\placeholder{x}', insert: 'integrate(x^2 + 3*x, x)', nameEn: 'Indefinite Integral', nameAr: 'تكامل غير محدد' },
      { label: '∫ₐᵇ', tex: '\\int_{a}^{b} f(x)\\,dx', latexTemplate: '\\int_{\\placeholder{}}^{\\placeholder{}} \\placeholder{}\\,d\\placeholder{x}', insert: 'integrate(x^2, x, 0, 3)', nameEn: 'Definite Integral', nameAr: 'تكامل محدد' },
      { label: 'lim', tex: '\\lim_{x \\to a} f(x)', latexTemplate: '\\lim_{\\placeholder{x}\\to \\placeholder{}} \\placeholder{}', insert: 'lim((x^2 - 4)/(x - 2), x, 2)', nameEn: 'Limit', nameAr: 'النهاية' },
      { label: 'Σ', tex: '\\sum_{k=1}^{n} a_k', latexTemplate: '\\sum_{\\placeholder{k}=\\placeholder{1}}^{\\placeholder{}} \\placeholder{}', insert: 'sum(k^2, k, 1, 5)', nameEn: 'Summation', nameAr: 'المجموع' },
      { label: 'Π', tex: '\\prod_{k=1}^{n} a_k', latexTemplate: '\\prod_{\\placeholder{k}=\\placeholder{1}}^{\\placeholder{}} \\placeholder{}', insert: 'prod(k, k, 1, 5)', nameEn: 'Product', nameAr: 'الجداء' },
      { label: '∞', tex: '\\infty', latexTemplate: '\\infty', insert: 'Infinity', nameEn: 'Infinity', nameAr: 'ما لا نهاية' },
      { label: 'f(x)', tex: 'f(x) = x^{2} - 4', latexTemplate: 'f\\left(\\placeholder{x}\\right) = \\placeholder{}', insert: 'f(x) = x^2 - 4', nameEn: 'Function', nameAr: 'دالة رياضية' },
      { label: 'y=f(x)', tex: 'y = \\sin(x)', insert: 'plot sin(x) * 3, x = -6..6', nameEn: '2D Curve Graph', nameAr: 'رسم منحنى' },
      { label: 'ODE', tex: '\\frac{dy}{dx} + 2y = 0', insert: 'dsolve(diff(y, x) + 2*y = 0, y, x)', nameEn: 'First-order differential equation', nameAr: 'معادلة تفاضلية من الرتبة الأولى' },
      { label: 'ODE₂', tex: '\\frac{d^{2}y}{dx^{2}} + 3\\frac{dy}{dx} + 2y = 0', insert: 'dsolve(diff(y, x, 2) + 3*diff(y, x) + 2*y = 0, y, x)', nameEn: 'Second-order differential equation', nameAr: 'معادلة تفاضلية من الرتبة الثانية' },
    ],
  },
  {
    id: 'logs-trig',
    labelEn: 'Logs & Trig',
    labelAr: 'اللوغاريتمات والمثلثات',
    items: [
      { label: 'ln', tex: '\\ln(x)', latexTemplate: '\\ln\\left(\\placeholder{}\\right)', insert: 'ln(e^3)', nameEn: 'Natural Log', nameAr: 'اللوغاريتم الطبيعي' },
      { label: 'log₁₀', tex: '\\log_{10}(x)', latexTemplate: '\\log_{10}\\left(\\placeholder{}\\right)', insert: 'log10(1000)', nameEn: 'Base-10 Log', nameAr: 'اللوغاريتم العشري' },
      { label: 'log₂', tex: '\\log_{2}(x)', latexTemplate: '\\log_{2}\\left(\\placeholder{}\\right)', insert: 'log2(64)', nameEn: 'Base-2 Log', nameAr: 'اللوغاريتم الثنائي' },
      { label: 'log_b', tex: '\\log_{b}(x)', latexTemplate: '\\log_{\\placeholder{}}\\left(\\placeholder{}\\right)', insert: 'log(81, 3)', nameEn: 'Custom Base Log', nameAr: 'لوغاريتم بأساس مخصص' },
      { label: 'sin', tex: '\\sin(x)', latexTemplate: '\\sin\\left(\\placeholder{}\\right)', insert: 'sin(30)', nameEn: 'Sine', nameAr: 'جيب الزاوية' },
      { label: 'cos', tex: '\\cos(x)', latexTemplate: '\\cos\\left(\\placeholder{}\\right)', insert: 'cos(60)', nameEn: 'Cosine', nameAr: 'جيب التمام' },
      { label: 'tan', tex: '\\tan(x)', latexTemplate: '\\tan\\left(\\placeholder{}\\right)', insert: 'tan(45)', nameEn: 'Tangent', nameAr: 'الظل' },
      { label: 'sin⁻¹', tex: '\\arcsin(x)', latexTemplate: '\\arcsin\\left(\\placeholder{}\\right)', insert: 'asin(0.5)', nameEn: 'Arcsine', nameAr: 'معكوس الجيب' },
      { label: 'cos⁻¹', tex: '\\arccos(x)', latexTemplate: '\\arccos\\left(\\placeholder{}\\right)', insert: 'acos(0.5)', nameEn: 'Arccosine', nameAr: 'معكوس جيب التمام' },
      { label: 'tan⁻¹', tex: '\\arctan(x)', latexTemplate: '\\arctan\\left(\\placeholder{}\\right)', insert: 'atan(1)', nameEn: 'Arctangent', nameAr: 'معكوس الظل' },
      { label: 'π', tex: '\\pi', latexTemplate: '\\pi', insert: 'pi', nameEn: 'Pi', nameAr: 'باي π' },
      { label: 'e', tex: 'e', latexTemplate: 'e', insert: 'e', nameEn: 'Euler Number', nameAr: 'العدد النيبيري' },
    ],
  },
  {
    id: 'sets',
    labelEn: 'Sets & Logic',
    labelAr: 'المجموعات والمنطق',
    items: [
      { label: '∪', tex: 'A \\cup B', latexTemplate: '\\cup ', insert: '{1, 2, 3} ∪ {3, 4, 5}', nameEn: 'Union', nameAr: 'الاتحاد' },
      { label: '∩', tex: 'A \\cap B', latexTemplate: '\\cap ', insert: '{1, 2, 3, 4} ∩ {3, 4, 5}', nameEn: 'Intersection', nameAr: 'التقاطع' },
      { label: '∖', tex: 'A \\setminus B', latexTemplate: '\\setminus ', insert: '{1, 2, 3, 4} ∖ {2, 4}', nameEn: 'Set Difference', nameAr: 'الفرق بين مجموعتين' },
      { label: '△', tex: 'A \\triangle B', insert: '{1, 2, 3} △ {2, 3, 4}', nameEn: 'Symmetric Difference', nameAr: 'الفرق المتماثل' },
      { label: '⊆', tex: 'A \\subseteq B', latexTemplate: '\\subseteq ', insert: '{1, 2} ⊆ {1, 2, 3, 4}', nameEn: 'Subset', nameAr: 'مجموعة جزئية' },
      { label: '∈', tex: 'x \\in A', latexTemplate: '\\in ', insert: '3 ∈ {1, 2, 3, 4}', nameEn: 'Element Of', nameAr: 'ينتمي إلى' },
      { label: '∉', tex: 'x \\notin A', latexTemplate: '\\notin ', insert: '9 ∉ {1, 2, 3, 4}', nameEn: 'Not Element Of', nameAr: 'لا ينتمي إلى' },
      { label: '∅', tex: '\\emptyset', latexTemplate: '\\emptyset', insert: '{}', nameEn: 'Empty Set', nameAr: 'المجموعة الخالية' },
      { label: '∀', tex: '\\forall x', latexTemplate: '\\forall ', insert: ' ∀ ', nameEn: 'For All', nameAr: 'لكل' },
      { label: '∃', tex: '\\exists x', latexTemplate: '\\exists ', insert: ' ∃ ', nameEn: 'There Exists', nameAr: 'يوجد' },
      { label: '⇒', tex: 'P \\Rightarrow Q', latexTemplate: '\\Rightarrow ', insert: ' ⇒ ', nameEn: 'Implies', nameAr: 'يقتضي' },
    ],
  },
  {
    id: 'geometry',
    labelEn: 'Geometry 2D & 3D',
    labelAr: 'الهندسة ٢D و ٣D',
    items: [
      { label: 'P', tex: 'P(x, y)', insert: 'point(2, 3)', nameEn: '2D Point', nameAr: 'نقطة في المستوى' },
      { label: '→d', tex: '\\vec{d} = P_2 - P_1', insert: 'displacement(1, 1, 5, 4)', nameEn: 'Displacement Vector', nameAr: 'متجه الإزاحة والمسافة' },
      { label: '—', tex: '\\overline{AB}', insert: 'segment(-2, -1, 4, 3)', nameEn: 'Line Segment', nameAr: 'قطعة مستقيمة' },
      { label: '○', tex: '(x-h)^{2}+(y-k)^{2}=r^{2}', insert: 'circle(0, 0, 3)', nameEn: 'Circle (2D + Area)', nameAr: 'دائرة مع المساحة' },
      { label: '△', tex: '\\triangle ABC', insert: 'triangle(-3, -1, 3, -1, 0, 3)', nameEn: 'Triangle (2D + Area)', nameAr: 'مثلث مع المساحة' },
      { label: '▭', tex: 'A = w \\cdot h', insert: 'rect(-2, -1, 4, 3)', nameEn: 'Rectangle (2D + Area)', nameAr: 'مستطيل مع المساحة' },
      { label: '⬠', tex: '\\text{Polygon}', insert: 'polygon([0, 2], [2, 1], [1.5, -2], [-1.5, -2], [-2, 1])', nameEn: 'Polygon (2D + Area)', nameAr: 'مضلع مع المساحة' },
      { label: 'A○', tex: 'A = \\pi r^{2}', insert: 'areaCircle(5)', nameEn: 'Circle Area', nameAr: 'مساحة الدائرة' },
      { label: 'A△', tex: 'A = \\frac{1}{2} b h', insert: 'areaTriangle(6, 4)', nameEn: 'Triangle Area', nameAr: 'مساحة المثلث' },
      { label: 'cube', tex: 'V = s^{3}', insert: 'cube3d(3)', nameEn: '3D Cube', nameAr: 'مكعب ثلاثي الأبعاد' },
      { label: 'box', tex: 'V = l \\cdot w \\cdot h', insert: 'box3d(4, 2, 3)', nameEn: '3D Box / Prism', nameAr: 'متوازي مستطيلات 3D' },
      { label: 'sphere', tex: 'V = \\frac{4}{3}\\pi r^{3}', insert: 'sphere3d(2.5)', nameEn: '3D Sphere', nameAr: 'كرة ثلاثية الأبعاد' },
      { label: 'cyl', tex: 'V = \\pi r^{2} h', insert: 'cylinder3d(2, 4)', nameEn: '3D Cylinder', nameAr: 'أسطوانة ثلاثية الأبعاد' },
      { label: 'cone', tex: 'V = \\frac{1}{3}\\pi r^{2} h', insert: 'cone3d(2, 4)', nameEn: '3D Cone', nameAr: 'مخروط ثلاثي الأبعاد' },
      { label: 'pyr', tex: 'V = \\frac{1}{3} b^{2} h', insert: 'pyramid3d(3.5, 4)', nameEn: '3D Pyramid', nameAr: 'هرم ثلاثي الأبعاد' },
      { label: 'torus', tex: 'V = 2\\pi^{2} R r^{2}', insert: 'torus3d(2.5, 0.8)', nameEn: '3D Torus', nameAr: 'حلقة ثلاثية الأبعاد' },
      { label: 'z(x,y)', tex: 'z = f(x, y)', insert: 'surface3d(sin(sqrt(x^2 + y^2)), -6..6)', nameEn: '3D Surface Plot', nameAr: 'سطح ثلاثي الأبعاد' },
      { label: '⃗v₃', tex: '\\vec{v} = (x,y,z)', insert: 'vector3d(2, 3, 2)', nameEn: '3D Vector', nameAr: 'متجه ثلاثي الأبعاد' },
    ],
  },
  {
    id: 'matrices',
    labelEn: 'Matrices & Arrays',
    labelAr: 'المصفوفات والمتجهات',
    items: [
      { label: '2×2', tex: '\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}', latexTemplate: '\\begin{bmatrix}\\placeholder{}&\\placeholder{}\\\\\\placeholder{}&\\placeholder{}\\end{bmatrix}', insert: 'A = [4, 7; 2, 6]', nameEn: '2×2 Matrix', nameAr: 'مصفوفة 2×2' },
      { label: '3×3', tex: '\\begin{bmatrix}1&0&2\\\\0&3&1\\\\4&2&5\\end{bmatrix}', latexTemplate: '\\begin{bmatrix}\\placeholder{}&\\placeholder{}&\\placeholder{}\\\\\\placeholder{}&\\placeholder{}&\\placeholder{}\\\\\\placeholder{}&\\placeholder{}&\\placeholder{}\\end{bmatrix}', insert: 'M = [1, 0, 2; 0, 3, 1; 4, 2, 5]', nameEn: '3×3 Matrix', nameAr: 'مصفوفة 3×3' },
      { label: '4×4', tex: '\\begin{bmatrix}1&0&0&0\\\\0&1&0&0\\\\0&0&1&0\\\\0&0&0&1\\end{bmatrix}', latexTemplate: '\\begin{bmatrix}\\placeholder{}&\\placeholder{}&\\placeholder{}&\\placeholder{}\\\\\\placeholder{}&\\placeholder{}&\\placeholder{}&\\placeholder{}\\\\\\placeholder{}&\\placeholder{}&\\placeholder{}&\\placeholder{}\\\\\\placeholder{}&\\placeholder{}&\\placeholder{}&\\placeholder{}\\end{bmatrix}', insert: 'A = [1, 0, 0, 0; 0, 1, 0, 0; 0, 0, 1, 0; 0, 0, 0, 1]', nameEn: '4×4 Matrix', nameAr: 'مصفوفة 4×4' },
      { label: '3D', tex: 'T_{2\\times 2\\times 2}', insert: 'T = [[[1, 2], [3, 4]], [[5, 6], [7, 8]]]', nameEn: '3D Multidimensional Array', nameAr: 'مصفوفة ثلاثية الأبعاد' },
      { label: '4D', tex: 'T_{2\\times 2\\times 2\\times 2}', insert: 'T4 = [[[[1, 2], [3, 4]], [[5, 6], [7, 8]]], [[[9, 10], [11, 12]], [[13, 14], [15, 16]]]]', nameEn: '4D Multidimensional Tensor', nameAr: 'موتر رباعي الأبعاد' },
      { label: '|A|', tex: '\\det(A)', latexTemplate: '\\det\\left(\\placeholder{}\\right)', insert: 'det(A)', nameEn: 'Determinant', nameAr: 'المحدد' },
      { label: 'A⁻¹', tex: 'A^{-1}', insert: 'inv(A)', nameEn: 'Inverse Matrix', nameAr: 'معكوس المصفوفة' },
      { label: 'Aᵀ', tex: 'A^{T}', insert: 'transpose(A)', nameEn: 'Transpose', nameAr: 'مدوّر المصفوفة' },
      { label: '·', tex: '\\vec{u} \\cdot \\vec{v}', insert: 'dot([1, 2, 3], [4, 5, 6])', nameEn: 'Dot Product', nameAr: 'الضرب القياسي' },
      { label: '×', tex: '\\vec{u} \\times \\vec{v}', insert: 'cross([1, 0, 0], [0, 1, 0])', nameEn: 'Cross Product', nameAr: 'الضرب الاتجاهي' },
      { label: 'x̄', tex: '\\bar{x}', insert: 'mean([78, 84, 91, 88, 95])', nameEn: 'Average / Mean', nameAr: 'المتوسط الحسابي' },
      { label: 'σ', tex: '\\sigma', insert: 'std([78, 84, 91, 88, 95])', nameEn: 'Standard Deviation', nameAr: 'الانحراف المعياري' },
    ],
  },
  {
    id: 'physics',
    labelEn: 'Physics',
    labelAr: 'الفيزياء',
    items: [
      { label: 'F=ma', tex: 'F = m \\cdot a', insert: 'F = 5 kg * 9.8 m/s^2', nameEn: "Newton's Second Law", nameAr: 'قانون نيوتن الثاني' },
      { label: 'v', tex: 'v = v_0 + a t', insert: 'v = 10 m/s + 2 m/s^2 * 5 s', nameEn: 'Final Velocity', nameAr: 'السرعة النهائية' },
      { label: 'Δx', tex: '\\Delta x = v_0 t + \\frac{1}{2} a t^{2}', insert: 'd = 10 m/s * 5 s + 0.5 * 2 m/s^2 * (5 s)^2', nameEn: 'Displacement', nameAr: 'الإزاحة' },
      { label: 'KE', tex: 'KE = \\frac{1}{2} m v^{2}', insert: 'KE = 0.5 * 4 kg * (12 m/s)^2', nameEn: 'Kinetic Energy', nameAr: 'الطاقة الحركية' },
      { label: 'PE', tex: 'PE = m g h', insert: 'PE = 4 kg * g_0 * 10 m', nameEn: 'Potential Energy', nameAr: 'طاقة الوضع' },
      { label: 'E=mc²', tex: 'E = m c^{2}', insert: 'E = 0.001 kg * c_0^2', nameEn: 'Mass-Energy', nameAr: 'تكافؤ الكتلة والطاقة' },
      { label: 'I', tex: 'I = \\frac{V}{R}', insert: 'I = 12 V / 4 ohm', nameEn: "Ohm's Law", nameAr: 'قانون أوم' },
      { label: 'P', tex: 'P = V \\cdot I', insert: 'P = 12 V * 3 A', nameEn: 'Electric Power', nameAr: 'القدرة الكهربائية' },
      { label: 'p', tex: 'p = m \\cdot v', insert: 'p = 5 kg * 8 m/s', nameEn: 'Momentum', nameAr: 'الزخم' },
      { label: 'Fg', tex: 'F = G \\frac{m_1 m_2}{r^{2}}', insert: 'F_g = G_N * (5.97e24 kg) * (70 kg) / (6.371e6 m)^2', nameEn: 'Gravitation', nameAr: 'الجذب العام' },
      { label: 'Δ', tex: '\\Delta', latexTemplate: '\\Delta ', insert: 'Delta', nameEn: 'Delta', nameAr: 'التغيّر Δ' },
      { label: 'λ', tex: '\\lambda', latexTemplate: '\\lambda ', insert: 'lambda', nameEn: 'Wavelength', nameAr: 'الطول الموجي' },
      { label: 'ω', tex: '\\omega', latexTemplate: '\\omega ', insert: 'omega', nameEn: 'Angular Velocity', nameAr: 'السرعة الزاوية' },
      { label: 'Ω', tex: '\\Omega', insert: ' ohm', nameEn: 'Ohm', nameAr: 'أوم' },
    ],
  },
  {
    id: 'chemistry',
    labelEn: 'Chemistry',
    labelAr: 'الكيمياء',
    items: [
      { label: 'H₂O', tex: '\\mathrm{2H_2 + O_2 \\rightarrow 2H_2O}', insert: '2H2 + O2 -> 2H2O', nameEn: 'Water Synthesis', nameAr: 'تكوين الماء' },
      { label: 'NH₃', tex: '\\mathrm{N_2 + 3H_2 \\rightleftharpoons 2NH_3}', insert: 'N2 + 3H2 <=> 2NH3', nameEn: 'Haber Equilibrium', nameAr: 'اتزان الأمونيا' },
      { label: 'CH₄', tex: '\\mathrm{CH_4 + 2O_2 \\rightarrow CO_2 + 2H_2O}', insert: 'CH4 + 2O2 -> CO2 + 2H2O', nameEn: 'Combustion', nameAr: 'احتراق الميثان' },
      { label: 'NaCl', tex: '\\mathrm{HCl + NaOH \\rightarrow NaCl + H_2O}', insert: 'HCl + NaOH -> NaCl + H2O', nameEn: 'Neutralization', nameAr: 'التعادل' },
      { label: 'P', tex: 'P = \\frac{n R T}{V}', insert: 'P_gas = (1 * 8.314 * 300) / 0.025', nameEn: 'Ideal Gas Law', nameAr: 'الغاز المثالي' },
      { label: 'M', tex: 'M = \\frac{n}{V}', insert: 'M_conc = 0.5 / 2', nameEn: 'Molarity', nameAr: 'المولارية' },
      { label: 'pH', tex: '\\mathrm{pH} = -\\log_{10}[H^+]', insert: 'pH = -log10(0.001)', nameEn: 'pH', nameAr: 'الأس الهيدروجيني' },
      { label: 'n', tex: 'n = \\frac{m}{M}', insert: 'n_mol = 36 / 18', nameEn: 'Moles', nameAr: 'عدد المولات' },
      { label: 'ΔG', tex: '\\Delta G = \\Delta H - T\\Delta S', insert: 'dG = -92400 - 298 * (-198)', nameEn: 'Gibbs Energy', nameAr: 'طاقة غيبس الحرة' },
      { label: '→', tex: '\\rightarrow', latexTemplate: '\\rightarrow ', insert: ' -> ', nameEn: 'Reaction Arrow', nameAr: 'سهم التفاعل' },
      { label: '⇌', tex: '\\rightleftharpoons', latexTemplate: '\\rightleftharpoons ', insert: ' <=> ', nameEn: 'Equilibrium Arrow', nameAr: 'سهم الاتزان' },
    ],
  },
  {
    id: 'relations-greek',
    labelEn: 'Relations & Greek',
    labelAr: 'العلاقات واليونانية',
    items: [
      { label: '=', tex: '=', latexTemplate: '=', insert: ' = ', nameEn: 'Equals', nameAr: 'يساوي' },
      { label: '≠', tex: '\\neq', latexTemplate: '\\neq ', insert: ' != ', nameEn: 'Not Equal', nameAr: 'لا يساوي' },
      { label: '<', tex: '<', latexTemplate: '<', insert: ' < ', nameEn: 'Less Than', nameAr: 'أصغر من' },
      { label: '>', tex: '>', latexTemplate: '>', insert: ' > ', nameEn: 'Greater Than', nameAr: 'أكبر من' },
      { label: '≤', tex: '\\leq', latexTemplate: '\\leq ', insert: ' <= ', nameEn: 'Less or Equal', nameAr: 'أصغر أو يساوي' },
      { label: '≥', tex: '\\geq', latexTemplate: '\\geq ', insert: ' >= ', nameEn: 'Greater or Equal', nameAr: 'أكبر أو يساوي' },
      { label: '≈', tex: '\\approx', latexTemplate: '\\approx ', insert: ' ≈ ', nameEn: 'Approximately', nameAr: 'تقريبًا' },
      { label: '∠', tex: '\\angle ABC', latexTemplate: '\\angle ', insert: ' ∠ ', nameEn: 'Angle', nameAr: 'زاوية' },
      { label: '⊥', tex: 'AB \\perp CD', latexTemplate: '\\perp ', insert: ' ⊥ ', nameEn: 'Perpendicular', nameAr: 'عمودي' },
      { label: '∥', tex: 'AB \\parallel CD', latexTemplate: '\\parallel ', insert: ' ∥ ', nameEn: 'Parallel', nameAr: 'موازي' },
      { label: 'α', tex: '\\alpha', latexTemplate: '\\alpha ', insert: 'alpha', nameEn: 'Alpha', nameAr: 'ألفا' },
      { label: 'β', tex: '\\beta', latexTemplate: '\\beta ', insert: 'beta', nameEn: 'Beta', nameAr: 'بيتا' },
      { label: 'θ', tex: '\\theta', latexTemplate: '\\theta ', insert: 'theta', nameEn: 'Theta', nameAr: 'ثيتا' },
      { label: 'μ', tex: '\\mu', latexTemplate: '\\mu ', insert: 'mu', nameEn: 'Mu', nameAr: 'ميو' },
      { label: 'φ', tex: '\\phi', latexTemplate: '\\phi ', insert: 'phi', nameEn: 'Phi', nameAr: 'فاي' },
    ],
  },
  {
    id: 'arabic',
    labelEn: 'Arabic',
    labelAr: 'أوامر عربية',
    items: [
      { label: 'س', tex: '\\text{س}', insert: 'س', nameEn: 'Variable x', nameAr: 'المتغير س' },
      { label: 'ص', tex: '\\text{ص}', insert: 'ص', nameEn: 'Variable y', nameAr: 'المتغير ص' },
      { label: 'ع', tex: '\\text{ع}', insert: 'ع', nameEn: 'Variable z', nameAr: 'المتغير ع' },
      { label: 'حل', tex: '2\\text{س}^{2} - 6\\text{س} + 4 = 0', insert: 'حل 2*س^2 - 6*س + 4 = 0', nameEn: 'Solve', nameAr: 'حل معادلة' },
      { label: 'حلل', tex: '\\text{س}^{2} - 16', insert: 'حلل(س^2 - 16)', nameEn: 'Factor', nameAr: 'تحليل جبري' },
      { label: 'فك', tex: '(\\text{س} + 2)^{2}', insert: 'فك((س + 2)^2)', nameEn: 'Expand', nameAr: 'فك الأقواس' },
      { label: '÷', tex: '\\frac{P(\\text{س})}{D(\\text{س})}', insert: 'قسمة_مطولة(س^3 - 1, س - 1)', nameEn: 'Long Division', nameAr: 'قسمة مطولة' },
      { label: 'd/dس', tex: '\\frac{d}{d\\text{س}}', insert: 'اشتق(س^3 + 2*س, س)', nameEn: 'Derivative', nameAr: 'اشتقاق' },
      { label: '∫', tex: '\\int d\\text{س}', insert: 'كامل(س^2, س)', nameEn: 'Integral', nameAr: 'تكامل' },
      { label: 'جا', tex: '\\sin(30^{\\circ})', insert: 'جا(30)', nameEn: 'Sine', nameAr: 'جيب الزاوية' },
      { label: 'جتا', tex: '\\cos(60^{\\circ})', insert: 'جتا(60)', nameEn: 'Cosine', nameAr: 'جيب التمام' },
      { label: '√', tex: '\\sqrt{169}', insert: 'جذر(169)', nameEn: 'Root', nameAr: 'جذر تربيعي' },
      { label: 'لو', tex: '\\log_{10}(1000)', insert: 'لو(1000)', nameEn: 'Logarithm', nameAr: 'لوغاريتم' },
    ],
  },
];

export const FUNCTION_REFERENCE: {
  syntax: string;
  descEn: string;
  descAr: string;
  example: string;
  mathExample?: string;
  usage?: string;
}[] = [
  { syntax: 'sum(f(k), k, a, b)', descEn: 'Summation of a term over an inclusive integer range', descAr: 'حساب مجموع حدود ضمن مجال صحيح شامل', example: 'sum(k^2, k, 1, 5)', mathExample: '\\sum_{k=1}^{5} k^2 = 55', usage: 'sum(k^2, k, 1, 5)' },
  { syntax: 'sum([values])', descEn: 'Sum all values in an array or list', descAr: 'جمع عناصر مصفوفة أو قائمة', example: 'sum([10, 20, 30])', mathExample: '10 + 20 + 30 = 60', usage: 'sum([10, 20, 30])' },
  { syntax: 'prod(f(k), k, a, b)', descEn: 'Product of a term over an inclusive integer range', descAr: 'حاصل ضرب الحدود ضمن مجال صحيح شامل', example: 'prod(k, k, 1, 5)', mathExample: '\\prod_{k=1}^{5} k = 120', usage: 'prod(k, k, 1, 5)' },
  { syntax: 'mean([values])', descEn: 'Arithmetic mean (average)', descAr: 'المتوسط الحسابي', example: 'mean([2, 4, 6, 8])', mathExample: '\\bar{x} = \\frac{2+4+6+8}{4} = 5', usage: 'mean([2, 4, 6, 8])' },
  { syntax: 'median([values])', descEn: 'Middle value of an ordered data set', descAr: 'الوسيط لمجموعة بيانات مرتبة', example: 'median([1, 3, 5, 7, 9])', mathExample: '\\operatorname{median}(1,3,5,7,9)=5', usage: 'median([1, 3, 5, 7, 9])' },
  { syntax: 'std([values])', descEn: 'Standard deviation of a data set', descAr: 'الانحراف المعياري لمجموعة بيانات', example: 'std([2, 4, 4, 4, 5, 5, 7, 9])', mathExample: '\\sigma = \\sqrt{\\frac{1}{N}\\sum_{i=1}^{N}(x_i-\\bar{x})^2}', usage: 'std([2, 4, 4, 4, 5, 5, 7, 9])' },
  { syntax: 'variance([values])', descEn: 'Variance of a data set', descAr: 'تباين مجموعة بيانات', example: 'variance([2, 4, 6, 8])', mathExample: '\\sigma^2 = \\frac{1}{N}\\sum_{i=1}^{N}(x_i-\\bar{x})^2', usage: 'variance([2, 4, 6, 8])' },
  { syntax: 'mode([values])', descEn: 'Most frequent value or values in a data set', descAr: 'القيمة الأكثر تكراراً في مجموعة البيانات', example: 'mode([1, 2, 2, 3, 4])', mathExample: '\\operatorname{mode}(1,2,2,3,4)=2', usage: 'mode([1, 2, 2, 3, 4])' },
  { syntax: 'quantile([values], p)', descEn: 'Quantile at probability p (0 to 1), using linear interpolation', descAr: 'القيمة الكمية عند احتمال p بين صفر وواحد', example: 'quantile([10, 20, 30, 40], 0.5)', mathExample: 'Q_{0.5}=25', usage: 'quantile([10, 20, 30, 40], 0.5)' },
  { syntax: 'cumsum([values])', descEn: 'Cumulative sums of a sequence', descAr: 'المجاميع التراكمية لعناصر متتالية', example: 'cumsum([2, 3, 5])', mathExample: '[2, 5, 10]', usage: 'cumsum([2, 3, 5])' },
  { syntax: 'min(...) / max(...)', descEn: 'Smallest or largest value in a data set', descAr: 'أصغر أو أكبر قيمة في مجموعة بيانات', example: 'min([4, 2, 9, 1])', mathExample: '\\min(4,2,9,1)=1, \\quad \\max(4,2,9,1)=9', usage: 'min([4, 2, 9, 1])' },
  { syntax: 'diff(expr, x, n)', descEn: 'Nth symbolic derivative with respect to x', descAr: 'المشتقة الرمزية من الرتبة n بالنسبة إلى x', example: 'diff(x^3 - 3*x, x, 2)', mathExample: '\\frac{d^2}{dx^2}(x^3-3x)=6x', usage: 'diff(x^3 - 3*x, x, 2)' },
  { syntax: 'integrate(expr, x)', descEn: 'Symbolic indefinite integral', descAr: 'التكامل غير المحدد بصورة رمزية', example: 'integrate(x^2, x)', mathExample: '\\int x^2\\,dx = \\frac{x^3}{3}+C', usage: 'integrate(x^2, x)' },
  { syntax: 'integrate(expr, x, a, b)', descEn: 'Definite integral over an interval', descAr: 'التكامل المحدد ضمن فترة', example: 'integrate(x^2, x, 0, 3)', mathExample: '\\int_0^3 x^2\\,dx=9', usage: 'integrate(x^2, x, 0, 3)' },
  { syntax: 'lim(expr, x, a)', descEn: 'Limit of an expression as x approaches a', descAr: 'نهاية تعبير عندما يقترب x من a', example: 'lim((x^2-4)/(x-2), x, 2)', mathExample: '\\lim_{x\\to 2}\\frac{x^2-4}{x-2}=4', usage: 'lim((x^2-4)/(x-2), x, 2)' },
  { syntax: 'dsolve(diff(y,x) = y, y, x)', descEn: 'Solve a supported first- or second-order ordinary differential equation', descAr: 'حل بعض المعادلات التفاضلية الاعتيادية من الرتبة الأولى أو الثانية', example: 'dsolve(diff(y, x) = y, y, x)', mathExample: "y^{\\prime} = y \\Longrightarrow y = C_1 e^x", usage: 'dsolve(diff(y, x) = y, y, x)' },
  { syntax: 'dsolve(diff(y,x,2) + 3*diff(y,x) + 2*y = 0, y, x)', descEn: 'Solve a homogeneous second-order ODE with constant coefficients', descAr: 'حل معادلة تفاضلية متجانسة من الرتبة الثانية بمعاملات ثابتة', example: 'dsolve(diff(y, x, 2) + 3*diff(y, x) + 2*y = 0, y, x)', mathExample: '\\frac{d^2y}{dx^2}+3\\frac{dy}{dx}+2y=0 \\Longrightarrow y=C_1e^{-x}+C_2e^{-2x}', usage: 'dsolve(diff(y, x, 2) + 3*diff(y, x) + 2*y = 0, y, x)' },
  { syntax: 'sqrt(x)', descEn: 'Principal square root of x', descAr: 'الجذر التربيعي الرئيسي للعدد x', example: 'sqrt(144)', mathExample: '\\sqrt{144}=12', usage: 'sqrt(144)' },
  { syntax: 'abs(x)', descEn: 'Absolute value (distance from zero)', descAr: 'القيمة المطلقة (المسافة عن الصفر)', example: 'abs(-7)', mathExample: '|-7|=7', usage: 'abs(-7)' },
  { syntax: 'sin(x) / cos(x) / tan(x)', descEn: 'Trigonometric functions (respect the selected angle mode)', descAr: 'الدوال المثلثية وفق نمط الزاوية المحدد', example: 'sin(30)', mathExample: '\\sin(30^\\circ)=\\frac{1}{2}', usage: 'sin(30)  // with angle mode set to degrees' },
  { syntax: 'log(x, base) / ln(x)', descEn: 'Logarithm with a chosen base or natural logarithm', descAr: 'لوغاريتم بأساس محدد أو اللوغاريتم الطبيعي', example: 'log(81, 3)', mathExample: '\\log_3(81)=4', usage: 'log(81, 3)  // or ln(e^2)' },
  { syntax: 'exp(x)', descEn: 'Natural exponential function e raised to x', descAr: 'الدالة الأسية الطبيعية e مرفوعة للقوة x', example: 'exp(2)', mathExample: '\\exp(2)=e^2', usage: 'exp(2)' },
  { syntax: 'det(A) / inv(A) / transpose(A)', descEn: 'Matrix determinant, inverse, and transpose', descAr: 'محدد المصفوفة ومعكوسها ومنقولها', example: 'det([[1, 2], [3, 4]])', mathExample: '\\det\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}=-2', usage: 'det([[1, 2], [3, 4]])' },
  { syntax: 'gcd(a,b) / lcm(a,b)', descEn: 'Greatest common divisor and least common multiple', descAr: 'القاسم المشترك الأكبر والمضاعف المشترك الأصغر', example: 'gcd(24, 36)', mathExample: '\\gcd(24,36)=12', usage: 'gcd(24, 36)' },
  { syntax: 'nCr(n,r) / nPr(n,r)', descEn: 'Combinations and permutations', descAr: 'التوافيق والتباديل', example: 'nCr(5, 2)', mathExample: '\\binom{5}{2}=10', usage: 'nCr(5, 2)' },
  { syntax: 'factorial(n)', descEn: 'Factorial of a non-negative integer', descAr: 'مضروب عدد صحيح غير سالب', example: 'factorial(5)', mathExample: '5! = 5\\cdot4\\cdot3\\cdot2\\cdot1=120', usage: 'factorial(5)' },
  { syntax: '2x + 3 < 11', descEn: 'Symbolic inequality with an unbound variable', descAr: 'متباينة رمزية تحتوي على متغير غير معرّف', example: '2x + 3 < 11', mathExample: '2x+3<11' },
  { syntax: 'solve z^2 + 4 = 0', descEn: 'Complex & higher-order polynomial equations', descAr: 'معادلات الأعداد المركبة والدرجات العليا', example: 'solve z^2 + 4 = 0' },
  { syntax: '{1,2,3} ∪ {3,4,5}', descEn: 'Set union, intersection, difference, subset', descAr: 'عمليات المجموعات (اتحاد، تقاطع، فرق)', example: '{1, 2, 3} ∪ {3, 4, 5}' },
  { syntax: 'circle / triangle / polygon', descEn: 'Draw 2D shapes with computed area & perimeter', descAr: 'رسم أشكال هندسية مع المساحة والمحيط', example: 'triangle(-3, -1, 3, -1, 0, 3)' },
  { syntax: 'cube3d / sphere3d / surface3d', descEn: 'Interactive 3D geometry & surfaces (Three.js)', descAr: 'مجسمات وأسطح ثلاثية الأبعاد تفاعلية', example: 'surface3d(sin(sqrt(x^2 + y^2)), -6..6)' },
  { syntax: '2H2 + O2 -> 2H2O', descEn: 'Balanced chemical reaction equations', descAr: 'معادلات كيميائية موزونة', example: '2H2 + O2 -> 2H2O' },
];

export const FORMULA_TEMPLATES: {
  id: string;
  titleEn: string;
  titleAr: string;
  category: string;
  snippet: string;
}[] = [
  {
    id: 'tpl-geometry-3d',
    titleEn: 'Geometry 2D & 3D Shapes',
    titleAr: 'هندسة: أشكال ٢D ومجسمات ٣D',
    category: 'Geometry',
    snippet: `## الهندسة\ncircle(0, 0, 3)\ntriangle(-3, -1, 3, -1, 0, 3)\ndisplacement(1, 1, 5, 4)\nsphere3d(2.5)\nsurface3d(sin(sqrt(x^2 + y^2)), -6..6)\n`,
  },
  {
    id: 'tpl-complex-sets',
    titleEn: 'Complex Equations & Sets',
    titleAr: 'الأعداد المركبة والمجموعات',
    category: 'Algebra',
    snippet: `## المركبة والمجموعات\nsolve z^2 + 4 = 0\nsolve x^3 - 6*x^2 + 11*x - 6 = 0\n{1, 2, 3} ∪ {3, 4, 5}\n{1, 2, 3, 4} ∩ {2, 4, 6}\n`,
  },
];
