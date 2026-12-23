import { FileNode } from '../types/ide';

export type ChallengeDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type ChallengeRuntime = 'ms' | 'javascript';
export type ChallengeTarget =
  | { kind: 'variable'; name: string }
  | { kind: 'function'; name: string };

export type ChallengeAssertionType =
  | 'deepEqual'
  | 'approxEqual'
  | 'type'
  | 'length'
  | 'shape'
  | 'rectangular'
  | 'rank'
  | 'keys'
  | 'contains'
  | 'predicate'
  | 'errorExpected';

export interface ChallengeAssertion {
  type: ChallengeAssertionType;
  labelEn: string;
  labelAr: string;
  expected?: unknown;
  path?: Array<string | number>;
  absTol?: number;
  relTol?: number;
  unit?: string;
  predicateId?: 'isFiniteNumber' | 'allFiniteNumbers' | 'isAscending' | 'hasNoDuplicates' | 'isPartitionOfOneToTen';
  errorIncludes?: string;
}

export interface ChallengeTestCase {
  id: string;
  titleEn: string;
  titleAr: string;
  args?: unknown[];
  assertions: ChallengeAssertion[];
}

export interface ChallengeDefinition {
  id: string;
  number: number;
  titleEn: string;
  titleAr: string;
  promptEn: string;
  promptAr: string;
  topicEn: string;
  topicAr: string;
  difficulty: ChallengeDifficulty;
  runtime: ChallengeRuntime;
  folder: string;
  fileName: string;
  companionMsFileName?: string;
  target?: ChallengeTarget;
  instructionsEn: string;
  instructionsAr: string;
  hintsEn: string[];
  hintsAr: string[];
  starterCode: string;
  tests: ChallengeTestCase[];
  lockedReasonEn?: string;
  lockedReasonAr?: string;
}

const approx = (expected: number, labelEn: string, labelAr: string, path?: Array<string | number>, absTol = 1e-9, relTol = 1e-7): ChallengeAssertion => ({
  type: 'approxEqual', expected, labelEn, labelAr, path, absTol, relTol,
});
const deep = (expected: unknown, labelEn: string, labelAr: string, path?: Array<string | number>): ChallengeAssertion => ({
  type: 'deepEqual', expected, labelEn, labelAr, path,
});
const shape = (expected: number[], labelEn: string, labelAr: string, path?: Array<string | number>): ChallengeAssertion => ({
  type: 'shape', expected, labelEn, labelAr, path,
});
const type = (expected: string, labelEn: string, labelAr: string, path?: Array<string | number>): ChallengeAssertion => ({
  type: 'type', expected, labelEn, labelAr, path,
});
const length = (expected: number, labelEn: string, labelAr: string, path?: Array<string | number>): ChallengeAssertion => ({
  type: 'length', expected, labelEn, labelAr, path,
});

const beginner = '01 - Beginner';
const intermediate = '02 - Intermediate';
const advanced = '03 - Advanced';
const mathematics = '04 - Mathematics';
const physics = '05 - Physics and Chemistry';
const ml = '06 - ML and Data Science';
const javascript = '07 - JavaScript';

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'ms-beginner-numeric-expression', number: 1,
    titleEn: 'Calculate a numeric expression', titleAr: 'احسب تعبيرًا عدديًا',
    promptEn: 'Create a numeric variable named answer whose value is 42. You may use any valid MS expression.',
    promptAr: 'أنشئ متغيرًا عدديًا باسم answer تكون قيمته 42. يمكنك استخدام أي تعبير صالح في MS.',
    topicEn: 'Variables and expressions', topicAr: 'المتغيرات والتعبيرات', difficulty: 'beginner', runtime: 'ms', folder: beginner, fileName: '01 - Numeric Expression.ms',
    target: { kind: 'variable', name: 'answer' },
    instructionsEn: 'Write your solution in this worksheet, then choose Run Tests. The grader checks the value, not the expression you wrote.',
    instructionsAr: 'اكتب الحل في ورقة العمل ثم اختر تشغيل الاختبارات. يتحقق المصحح من القيمة وليس من طريقة كتابة التعبير.',
    hintsEn: ['An assignment uses the form answer = expression.'], hintsAr: ['يستخدم الإسناد الصيغة answer = expression.'],
    starterCode: '// Create answer = 42 using any valid MS expression.\n',
    tests: [{ id: 'value', titleEn: 'Required value', titleAr: 'القيمة المطلوبة', assertions: [approx(42, 'answer equals 42', 'قيمة answer تساوي 42')] }],
  },
  {
    id: 'ms-beginner-square-function', number: 2,
    titleEn: 'Write square(n)', titleAr: 'اكتب الدالة square(n)',
    promptEn: 'Define a public MS function named square(n). It must return n multiplied by itself. The required name and one-argument signature are part of the contract.',
    promptAr: 'عرّف دالة عامة في MS باسم square(n) تعيد n مضروبًا في نفسه. الاسم والمعامل الواحد جزء من المطلوب.',
    topicEn: 'Functions and return values', topicAr: 'الدوال والقيم المعادة', difficulty: 'beginner', runtime: 'ms', folder: beginner, fileName: '02 - Square Function.ms',
    target: { kind: 'function', name: 'square' },
    instructionsEn: 'The grader calls square with several values, including zero and a negative number.',
    instructionsAr: 'سيستدعي المصحح square بعدة قيم، منها الصفر وعدد سالب.',
    hintsEn: ['Use func square(n) { return ... }'], hintsAr: ['استخدم func square(n) { return ... }'],
    starterCode: '// Define func square(n) and return its square.\n',
    tests: [
      { id: 'zero', titleEn: 'Input 0', titleAr: 'المدخل 0', args: [0], assertions: [approx(0, 'square(0) = 0', 'square(0) = 0')] },
      { id: 'positive', titleEn: 'Input 5', titleAr: 'المدخل 5', args: [5], assertions: [approx(25, 'square(5) = 25', 'square(5) = 25')] },
      { id: 'negative', titleEn: 'Input -3', titleAr: 'المدخل -3', args: [-3], assertions: [approx(9, 'square(-3) = 9', 'square(-3) = 9')] },
    ],
  },
  {
    id: 'ms-beginner-matrix-3x5', number: 3,
    titleEn: 'Create a 3 × 5 matrix', titleAr: 'أنشئ مصفوفة 3 × 5',
    promptEn: 'Create a two-dimensional array or matrix named matrix with exactly 3 rows and 5 columns. Cell values are unrestricted; do not optimize for any particular values.',
    promptAr: 'أنشئ مصفوفة ثنائية الأبعاد باسم matrix تتكون من 3 صفوف و5 أعمدة بالضبط. القيم داخل الخلايا غير مقيدة.',
    topicEn: 'Arrays and matrix shape', topicAr: 'المصفوفات والأبعاد', difficulty: 'beginner', runtime: 'ms', folder: beginner, fileName: '03 - Matrix 3 by 5.ms',
    target: { kind: 'variable', name: 'matrix' },
    instructionsEn: 'Nested arrays and supported Math.js matrices are both accepted. Only rank, dimensions, and rectangular shape are checked.',
    instructionsAr: 'تُقبل المصفوفات المتداخلة ومصفوفات Math.js المدعومة. يتم فحص الرتبة والأبعاد والاستطالة المنتظمة فقط.',
    hintsEn: ['A nested list has an outer list of rows and an inner list of five values per row.'],
    hintsAr: ['القائمة المتداخلة تتكون من قائمة صفوف، وفي كل صف خمس قيم.'],
    starterCode: '// Create matrix with 3 rows and 5 columns. Any cell values are allowed.\n',
    tests: [{ id: 'shape', titleEn: 'Matrix dimensions', titleAr: 'أبعاد المصفوفة', assertions: [type('array', 'matrix is an array/matrix', 'matrix مصفوفة'), { type: 'rank', expected: 2, labelEn: 'rank is 2', labelAr: 'الرتبة تساوي 2' }, shape([3, 5], 'shape is 3 × 5', 'الأبعاد 3 × 5'), { type: 'rectangular', expected: true, labelEn: 'all rows have equal width', labelAr: 'كل الصفوف متساوية العرض' }] }],
  },
  {
    id: 'ms-beginner-list-length', number: 4,
    titleEn: 'Create a list of six items', titleAr: 'أنشئ قائمة من ستة عناصر',
    promptEn: 'Create a list named items containing exactly six elements. The values are unrestricted.',
    promptAr: 'أنشئ قائمة باسم items تحتوي على ستة عناصر بالضبط. القيم غير مقيدة.',
    topicEn: 'Lists', topicAr: 'القوائم', difficulty: 'beginner', runtime: 'ms', folder: beginner, fileName: '04 - List Length.ms',
    target: { kind: 'variable', name: 'items' },
    instructionsEn: 'The test checks only that the result is list-like and has six items.', instructionsAr: 'يتحقق الاختبار من أن الناتج قائمة بطول ستة عناصر فقط.',
    hintsEn: ['Use square brackets to create a list.'], hintsAr: ['استخدم الأقواس المربعة لإنشاء قائمة.'], starterCode: '// Create items with exactly six elements.\n',
    tests: [{ id: 'length', titleEn: 'List type and length', titleAr: 'نوع القائمة وطولها', assertions: [type('array', 'items is a list', 'items قائمة'), length(6, 'items has six elements', 'تحتوي items على ستة عناصر')] }],
  },
  {
    id: 'ms-beginner-conditional', number: 5,
    titleEn: 'Choose a result with a condition', titleAr: 'اختر نتيجة باستخدام شرط',
    promptEn: 'Create a variable named answer. Use any valid conditional logic so answer is 100 when score is 80 and 0 otherwise. You may define score yourself.',
    promptAr: 'أنشئ متغيرًا باسم answer باستخدام أي منطق شرطي صالح بحيث تكون قيمته 100 عندما score تساوي 80، وصفرًا خلاف ذلك.',
    topicEn: 'Conditions', topicAr: 'الشروط', difficulty: 'beginner', runtime: 'ms', folder: beginner, fileName: '05 - Conditional Result.ms',
    target: { kind: 'variable', name: 'answer' },
    instructionsEn: 'Only the observable result is graded. The exact condition syntax is up to you.', instructionsAr: 'يتم تصحيح النتيجة الظاهرة فقط، أما صياغة الشرط فهي اختيارك.',
    hintsEn: ['An if/else block can assign different values.'], hintsAr: ['يمكن لكتلة if/else إسناد قيم مختلفة.'],
    starterCode: 'score = 80\n// Set answer to 100 when score is 80, otherwise 0.\n',
    tests: [{ id: 'result', titleEn: 'Conditional output', titleAr: 'ناتج الشرط', assertions: [approx(100, 'answer equals 100', 'قيمة answer تساوي 100')] }],
  },
  {
    id: 'ms-beginner-loop-sum', number: 6,
    titleEn: 'Accumulate a sum', titleAr: 'احسب مجموعًا باستخدام حلقة',
    promptEn: 'Use any valid MS program to create total = 55, the sum of integers from 1 through 10. A loop is recommended, but the grader checks the result only.',
    promptAr: 'استخدم أي برنامج MS صالح لإنشاء total = 55، وهو مجموع الأعداد الصحيحة من 1 إلى 10. يفضّل استخدام حلقة، لكن المصحح يتحقق من الناتج فقط.',
    topicEn: 'Loops and accumulation', topicAr: 'الحلقات والتجميع', difficulty: 'beginner', runtime: 'ms', folder: beginner, fileName: '06 - Loop Sum.ms',
    target: { kind: 'variable', name: 'total' },
    instructionsEn: 'The engine applies its existing loop iteration safety limits.', instructionsAr: 'يطبق المحرك حدود الأمان الحالية لعدد تكرارات الحلقات.',
    hintsEn: ['Initialize total before adding values.'], hintsAr: ['ابدأ بتهيئة total قبل جمع القيم.'],
    starterCode: 'total = 0\n// Add the integers from 1 through 10.\n',
    tests: [{ id: 'sum', titleEn: 'Final sum', titleAr: 'المجموع النهائي', assertions: [approx(55, 'total equals 55', 'قيمة total تساوي 55')] }],
  },
  {
    id: 'ms-beginner-force-formula', number: 7,
    titleEn: 'Calculate force F = m × a', titleAr: 'احسب القوة F = m × a',
    promptEn: 'Calculate the force for mass = 2 kg and acceleration = 3 m/s^2. Store the result in F. Keep units if your expression supports them.',
    promptAr: 'احسب القوة لكتلة 2 kg وتسارع 3 m/s^2 وخزّن الناتج في F. احتفظ بالوحدات إن كانت الصياغة تدعمها.',
    topicEn: 'Physics: Newton’s second law', topicAr: 'الفيزياء: قانون نيوتن الثاني', difficulty: 'beginner', runtime: 'ms', folder: physics, fileName: '01 - Newton Second Law.ms',
    target: { kind: 'variable', name: 'F' },
    instructionsEn: 'The grader compares the numeric magnitude in newtons. A unit-aware result is accepted.', instructionsAr: 'يقارن المصحح المقدار العددي بوحدة نيوتن. تُقبل النتيجة ذات الوحدة.',
    hintsEn: ['Use F = m * a.'], hintsAr: ['استخدم F = m * a.'], starterCode: 'm = 2\na = 3\n// Calculate F.\n',
    tests: [{ id: 'force', titleEn: 'Force magnitude', titleAr: 'مقدار القوة', assertions: [approx(6, 'F equals 6 N', 'قيمة F تساوي 6 N', undefined, 1e-8, 1e-7)] }],
  },
  {
    id: 'ms-intermediate-cube-function', number: 8,
    titleEn: 'Build cube(n)', titleAr: 'أنشئ الدالة cube(n)',
    promptEn: 'Define a function named cube(n) that returns n cubed. The public name and one-argument signature are required; the internal method is free.',
    promptAr: 'عرّف دالة باسم cube(n) تعيد تكعيب n. الاسم والمعامل الواحد مطلوبان، أما طريقة التنفيذ فحرة.',
    topicEn: 'Functions and test cases', topicAr: 'الدوال وحالات الاختبار', difficulty: 'intermediate', runtime: 'ms', folder: intermediate, fileName: '01 - Cube Function.ms',
    target: { kind: 'function', name: 'cube' },
    instructionsEn: 'Three independent inputs are used to check the returned value.', instructionsAr: 'تستخدم ثلاثة مدخلات مستقلة للتحقق من القيمة المعادة.',
    hintsEn: ['The exponent operator is ^.'], hintsAr: ['عامل الأس هو ^.'], starterCode: '// Define func cube(n).\n',
    tests: [
      { id: 'one', titleEn: 'Input 1', titleAr: 'المدخل 1', args: [1], assertions: [approx(1, 'cube(1) = 1', 'cube(1) = 1')] },
      { id: 'two', titleEn: 'Input 2', titleAr: 'المدخل 2', args: [2], assertions: [approx(8, 'cube(2) = 8', 'cube(2) = 8')] },
      { id: 'minus', titleEn: 'Input -3', titleAr: 'المدخل -3', args: [-3], assertions: [approx(-27, 'cube(-3) = -27', 'cube(-3) = -27')] },
    ],
  },
  {
    id: 'ms-intermediate-sigmoid', number: 9,
    titleEn: 'Implement a sigmoid function', titleAr: 'نفّذ دالة Sigmoid',
    promptEn: 'Define sigmoidFromScratch(x) implementing 1 / (1 + exp(-x)). Do not call the built-in sigmoid in your implementation. The required function name is part of the task.',
    promptAr: 'عرّف sigmoidFromScratch(x) لتنفيذ 1 / (1 + exp(-x)). لا تستدعِ sigmoid الجاهزة داخل التنفيذ. اسم الدالة مطلوب.',
    topicEn: 'Machine learning: activation functions', topicAr: 'تعلم الآلة: دوال التنشيط', difficulty: 'intermediate', runtime: 'ms', folder: ml, fileName: '01 - Sigmoid From Scratch.ms',
    target: { kind: 'function', name: 'sigmoidFromScratch' },
    instructionsEn: 'The grader checks zero, a positive value, and a negative value with floating-point tolerance.', instructionsAr: 'يفحص المصحح الصفر وقيمة موجبة وأخرى سالبة مع سماحية للأعداد العشرية.',
    hintsEn: ['The native Math namespace is available as math.exp(x).', 'The mathematical formula is 1 / (1 + e^(-x)).'],
    hintsAr: ['تتوفر دالة math.exp(x) ضمن مساحة Math.', 'الصيغة الرياضية هي 1 / (1 + e^(-x)).'],
    starterCode: '// Define sigmoidFromScratch(x) using 1 / (1 + math.exp(-x)).\n',
    tests: [
      { id: 'zero', titleEn: 'At zero', titleAr: 'عند الصفر', args: [0], assertions: [approx(0.5, 'sigmoid(0) = 0.5', 'sigmoid(0) = 0.5')] },
      { id: 'positive', titleEn: 'Positive input', titleAr: 'مدخل موجب', args: [2], assertions: [approx(0.8807970779778823, 'sigmoid(2) is approximately 0.8807971', 'sigmoid(2) تقارب 0.8807971')] },
      { id: 'negative', titleEn: 'Negative input', titleAr: 'مدخل سالب', args: [-2], assertions: [approx(0.11920292202211755, 'sigmoid(-2) is approximately 0.1192029', 'sigmoid(-2) تقارب 0.1192029')] },
    ],
  },
  {
    id: 'ms-intermediate-list-transform', number: 10,
    titleEn: 'Transform every list item', titleAr: 'حوّل كل عنصر في القائمة',
    promptEn: 'Define doubleList(values) so each input element is doubled. Return a list-like value with the same length and corresponding order.',
    promptAr: 'عرّف doubleList(values) بحيث تضاعف كل عنصر في المدخل وتعيد قائمة بالطول والترتيب نفسيهما.',
    topicEn: 'List and array processing', topicAr: 'معالجة القوائم والمصفوفات', difficulty: 'intermediate', runtime: 'ms', folder: intermediate, fileName: '02 - Transform a List.ms',
    target: { kind: 'function', name: 'doubleList' },
    instructionsEn: 'The method may use Math.js array operations or another valid MS approach.', instructionsAr: 'يمكن استخدام عمليات المصفوفات في Math.js أو أي طريقة صالحة أخرى في MS.',
    hintsEn: ['Math.js supports element-wise multiplication of an array by a scalar.'], hintsAr: ['تدعم Math.js ضرب عناصر المصفوفة في قيمة عددية.'], starterCode: '// Define doubleList(values).\n',
    tests: [{ id: 'map', titleEn: 'Element-wise result', titleAr: 'الناتج عنصرًا بعنصر', args: [[1, -2, 3.5]], assertions: [type('array', 'result is list-like', 'الناتج قائمة'), length(3, 'result length is 3', 'طول الناتج 3'), deep([2, -4, 7], 'result values and order match', 'قيم الناتج وترتيبها صحيح')] }],
  },
  {
    id: 'ms-intermediate-tensor-index', number: 11,
    titleEn: 'Create and index a 3D tensor', titleAr: 'أنشئ موترًا ثلاثي الأبعاد وافهرسه',
    promptEn: 'Create a tensor named tensor with shape [2,2,2]. Read tensor[1][0][1] to demonstrate zero-based nested indexing.',
    promptAr: 'أنشئ موترًا باسم tensor بأبعاد [2,2,2] واقرأ tensor[1][0][1] لإظهار الفهرسة المتداخلة التي تبدأ من الصفر.',
    topicEn: 'Tensors and indexing', topicAr: 'الموترات والفهرسة', difficulty: 'intermediate', runtime: 'ms', folder: intermediate, fileName: '03 - Three Dimensional Tensor.ms',
    target: { kind: 'variable', name: 'tensor' },
    instructionsEn: 'The grader checks all three dimensions and a selected nested value.', instructionsAr: 'يتحقق المصحح من الأبعاد الثلاثة ومن قيمة متداخلة محددة.',
    hintsEn: ['Use three levels of nested lists.', 'The selected element is at indices 1, 0, 1.'], hintsAr: ['استخدم ثلاث مستويات من القوائم المتداخلة.', 'العنصر المحدد يقع عند الفهارس 1 و0 و1.'],
    starterCode: '// Create tensor with shape [2,2,2].\n// Then assign selected = tensor[1][0][1].\n',
    tests: [{ id: 'tensor', titleEn: 'Tensor structure and index', titleAr: 'بنية الموتر والفهرس', assertions: [shape([2, 2, 2], 'tensor shape is [2,2,2]', 'أبعاد tensor هي [2,2,2]'), { type: 'rank', expected: 3, labelEn: 'tensor rank is 3', labelAr: 'رتبة tensor تساوي 3' }, { type: 'rectangular', expected: true, labelEn: 'tensor is rectangular', labelAr: 'الموتر منتظم الأبعاد' }, { type: 'predicate', path: [], predicateId: 'allFiniteNumbers', expected: true, labelEn: 'all tensor leaves are finite numbers', labelAr: 'جميع عناصر الموتر أعداد منتهية' }, deep(6, 'selected nested element equals 6', 'العنصر المحدد يساوي 6', [1, 0, 1])] }],
  },
  {
    id: 'ms-intermediate-filter-count', number: 12,
    titleEn: 'Count values greater than five', titleAr: 'عدّ القيم الأكبر من خمسة',
    promptEn: 'Given values = [2, 7, 1, 9, 5, 8], produce count = 3 for values strictly greater than 5. Any valid implementation is accepted.',
    promptAr: 'للقائمة values = [2, 7, 1, 9, 5, 8] أنشئ count = 3 لعدد القيم الأكبر من 5 فقط. تُقبل أي طريقة صحيحة.',
    topicEn: 'Conditional loops', topicAr: 'الحلقات والشروط', difficulty: 'intermediate', runtime: 'ms', folder: intermediate, fileName: '04 - Filter and Count.ms',
    target: { kind: 'variable', name: 'count' },
    instructionsEn: 'The list is part of the task contract. Only the final count is graded.', instructionsAr: 'القائمة جزء من شروط المهمة، ويتم تصحيح العدد النهائي فقط.',
    hintsEn: ['A counter can be incremented when the condition is true.'], hintsAr: ['يمكن زيادة العداد عند تحقق الشرط.'], starterCode: 'values = [2, 7, 1, 9, 5, 8]\ncount = 0\n// Count values strictly greater than 5.\n',
    tests: [{ id: 'count', titleEn: 'Filtered count', titleAr: 'عدد القيم المطابقة', assertions: [approx(3, 'count equals 3', 'قيمة count تساوي 3')] }],
  },
  {
    id: 'ms-intermediate-statistics', number: 13,
    titleEn: 'Compute descriptive statistics', titleAr: 'احسب إحصاءات وصفية',
    promptEn: 'Create metrics = [mean([1,2,3,4]), median([1,2,3,4]), std([1,2,3,4]), corr([1,2,3],[2,4,6])]. You may use equivalent calculations. In this evaluator std is population standard deviation.',
    promptAr: 'أنشئ metrics = [mean([1,2,3,4]), median([1,2,3,4]), std([1,2,3,4]), corr([1,2,3],[2,4,6])]. يمكنك استخدام حسابات مكافئة. الدالة std هنا تحسب الانحراف المعياري السكاني.',
    topicEn: 'Statistics', topicAr: 'الإحصاء', difficulty: 'intermediate', runtime: 'ms', folder: mathematics, fileName: '01 - Descriptive Statistics.ms',
    target: { kind: 'variable', name: 'metrics' },
    instructionsEn: 'The test compares the four outputs numerically with tolerance.', instructionsAr: 'يقارن الاختبار النتائج الأربع عدديًا باستخدام السماحية.',
    hintsEn: ['For [1,2,3,4], the population variance is 1.25.'], hintsAr: ['التباين السكاني للقيم [1,2,3,4] يساوي 1.25.'],
    starterCode: '// Create metrics containing mean, median, population std, and correlation.\n',
    tests: [{ id: 'metrics', titleEn: 'Statistics outputs', titleAr: 'مخرجات الإحصاء', assertions: [type('array', 'metrics is a list', 'metrics قائمة'), length(4, 'four metrics are returned', 'تم إرجاع أربعة مقاييس'), approx(2.5, 'mean is 2.5', 'المتوسط 2.5', [0]), approx(2.5, 'median is 2.5', 'الوسيط 2.5', [1]), approx(Math.sqrt(1.25), 'population std is sqrt(1.25)', 'الانحراف السكاني يساوي جذر 1.25', [2]), approx(1, 'correlation is 1', 'الارتباط يساوي 1', [3])] }],
  },
  {
    id: 'ms-intermediate-kinematics', number: 14,
    titleEn: 'Solve a kinematics problem', titleAr: 'حل مسألة حركة',
    promptEn: 'For v0 = 10 m/s, a = 2 m/s^2, and t = 5 s, calculate final velocity v = v0 + a*t. Store the result in v. Unit-aware or equivalent SI numeric results are accepted.',
    promptAr: 'لـ v0 = 10 m/s و a = 2 m/s^2 و t = 5 s احسب السرعة النهائية v = v0 + a*t وخزّنها في v. تقبل النتيجة بوحدات أو بقيمة SI مكافئة.',
    topicEn: 'Physics: kinematics', topicAr: 'الفيزياء: الحركة', difficulty: 'intermediate', runtime: 'ms', folder: physics, fileName: '02 - Kinematics Final Velocity.ms',
    target: { kind: 'variable', name: 'v' },
    instructionsEn: 'The required magnitude is 20 m/s.', instructionsAr: 'المقدار المطلوب هو 20 m/s.',
    hintsEn: ['Keep the units consistent when using unit-aware expressions.'], hintsAr: ['حافظ على اتساق الوحدات عند استخدام تعبيرات الوحدات.'],
    starterCode: 'v0 = 10\na = 2\nt = 5\n// Calculate final velocity v.\n',
    tests: [{ id: 'velocity', titleEn: 'Final velocity', titleAr: 'السرعة النهائية', assertions: [approx(20, 'v has magnitude 20 m/s', 'مقدار v يساوي 20 m/s')] }],
  },
  {
    id: 'ms-intermediate-import-module', number: 15,
    titleEn: 'Import a reusable MS module', titleAr: 'استورد وحدة MS قابلة لإعادة الاستخدام',
    promptEn: 'Import "./Reusable Module.ms" and call its public function addTax(100). Store the returned result in answer. The helper module is provided in the same challenge folder.',
    promptAr: 'استورد "./Reusable Module.ms" واستدعِ الدالة العامة addTax(100)، ثم خزّن الناتج في answer. ملف الوحدة المساعدة موجود في مجلد التحدي نفسه.',
    topicEn: 'MS modules and imports', topicAr: 'وحدات MS والاستيراد', difficulty: 'intermediate', runtime: 'ms', folder: intermediate, fileName: '05 - Import a Reusable Module.ms',
    target: { kind: 'variable', name: 'answer' },
    instructionsEn: 'Do not copy the helper function into this file; the task is to import the workspace module.', instructionsAr: 'لا تنسخ الدالة المساعدة إلى هذا الملف؛ المطلوب استيراد وحدة مساحة العمل.',
    hintsEn: ['Imports are declared at file scope.', 'The import path is relative to this worksheet.'], hintsAr: ['يتم إعلان الاستيراد خارج الدوال.', 'مسار الاستيراد نسبي إلى ورقة العمل هذه.'],
    starterCode: 'import "./Reusable Module.ms"\nanswer = addTax(100)\n',
    tests: [{ id: 'import', titleEn: 'Imported function output', titleAr: 'ناتج الدالة المستوردة', assertions: [approx(115, 'addTax(100) returns 115', 'تعيد addTax(100) القيمة 115')] }],
  },
  {
    id: 'ms-intermediate-csv-arabic', number: 16,
    titleEn: 'Parse quoted CSV and Arabic text', titleAr: 'حلل CSV مقتبسًا ونصًا عربيًا',
    promptEn: 'Parse CSV containing Arabic text and a quoted field with an embedded comma. Store it in rows. Preserve the row and column structure and numeric score values.',
    promptAr: 'حلل CSV يحتوي على نص عربي وحقل مقتبس يتضمن فاصلة. خزّن النتيجة في rows مع الحفاظ على بنية الصفوف والأعمدة والقيم الرقمية.',
    topicEn: 'CSV and Unicode', topicAr: 'CSV ويونيكود', difficulty: 'intermediate', runtime: 'ms', folder: intermediate, fileName: '06 - CSV Arabic and Quotes.ms',
    target: { kind: 'variable', name: 'rows' },
    instructionsEn: 'The expected decoded table contains three rows; the quoted name remains one cell.', instructionsAr: 'يحتوي الجدول المتوقع على ثلاثة صفوف، ويبقى الاسم المقتبس خلية واحدة.',
    hintsEn: ['Use escaped double quotes inside the MS string.', 'parse_csv converts numeric-looking cells to numbers.'],
    hintsAr: ['استخدم علامات اقتباس مزدوجة مهربة داخل نص MS.', 'تحول parse_csv الخلايا الرقمية إلى أعداد.'],
    starterCode: 'csvText = \"name,score\\nAli,90\\n\\\"فاطمة, محمد\\\",95\"\n// Parse the CSV string and assign the decoded table to rows.\n',
    tests: [{ id: 'csv', titleEn: 'Decoded CSV table', titleAr: 'جدول CSV المفكوك', assertions: [shape([3, 2], 'table has 3 rows and 2 columns', 'الجدول 3 صفوف وعمودان'), deep('فاطمة, محمد', 'quoted Arabic name stays in one cell', 'يبقى الاسم العربي المقتبس في خلية واحدة', [2, 0]), deep(95, 'numeric score remains a number', 'تبقى الدرجة قيمة رقمية', [2, 1])] }],
  },
  {
    id: 'ms-advanced-matrix-correlation', number: 17,
    titleEn: 'Apply a 2D matrix filter', titleAr: 'طبّق مرشحًا على مصفوفة ثنائية الأبعاد',
    promptEn: 'Use convolution2d with the supplied 3×3 input and 3×3 kernel, storing the result in filtered. The implementation uses same-size cross-correlation with zero padding.',
    promptAr: 'استخدم convolution2d مع مصفوفة الإدخال والنواة 3×3 وخزّن الناتج في filtered. ينفذ المشروع ارتباطًا بالحجم نفسه مع حشو صفري.',
    topicEn: 'Image and matrix processing', topicAr: 'معالجة الصور والمصفوفات', difficulty: 'advanced', runtime: 'ms', folder: advanced, fileName: '01 - Matrix Convolution.ms',
    target: { kind: 'variable', name: 'filtered' },
    instructionsEn: 'The grader checks output dimensions and a known center value.', instructionsAr: 'يتحقق المصحح من أبعاد الناتج وقيمة المركز المعروفة.',
    hintsEn: ['The center result is the weighted sum at the center cell.'], hintsAr: ['قيمة المركز هي مجموع الخلايا الموزونة حول المركز.'],
    starterCode: 'input = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]\nkernel = [[0, 1, 0], [1, -4, 1], [0, 1, 0]]\n// Create filtered using convolution2d(input, kernel).\n',
    tests: [{ id: 'filter', titleEn: 'Convolution output', titleAr: 'ناتج الالتفاف', assertions: [shape([3, 3], 'filtered keeps the 3 × 3 dimensions', 'يحافظ filtered على أبعاد 3 × 3'), approx(0, 'center response is 0', 'استجابة المركز تساوي 0', [1, 1])] }],
  },
  {
    id: 'ms-advanced-train-test-split', number: 18,
    titleEn: 'Split data reproducibly', titleAr: 'قسّم البيانات بصورة قابلة للتكرار',
    promptEn: 'Use train_test_split(data, 0.8, 42) with data = [1,2,3,4,5,6,7,8,9,10]. Store the pair of partitions in split. The seed must make repeated runs deterministic.',
    promptAr: 'استخدم train_test_split(data, 0.8, 42) مع البيانات من 1 إلى 10 وخزّن جزأي البيانات في split. يجب أن تجعل البذرة النتائج قابلة للتكرار.',
    topicEn: 'Machine learning data preparation', topicAr: 'تهيئة بيانات تعلم الآلة', difficulty: 'advanced', runtime: 'ms', folder: ml, fileName: '02 - Reproducible Train Test Split.ms',
    target: { kind: 'variable', name: 'split' },
    instructionsEn: 'The implementation uses round(length × ratio) for the first partition. Test sizes are checked without requiring a particular shuffled order.',
    instructionsAr: 'يستخدم التنفيذ تقريب length × ratio للقسم الأول. يتم فحص الأحجام دون فرض ترتيب خلط محدد.',
    hintsEn: ['The function signature is train_test_split(data, ratio, seed).'], hintsAr: ['صيغة الدالة هي train_test_split(data, ratio, seed).'],
    starterCode: 'data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]\n// Create split with ratio 0.8 and seed 42.\n',
    tests: [{ id: 'split', titleEn: 'Deterministic partition sizes and contents', titleAr: 'أحجام ومحتويات التقسيم القابلة للتكرار', assertions: [length(2, 'split contains train and test partitions', 'يحتوي split على قسمي التدريب والاختبار'), length(8, 'training partition contains 8 items', 'قسم التدريب يحتوي 8 عناصر', [0]), length(2, 'test partition contains 2 items', 'قسم الاختبار يحتوي عنصرين', [1]), deep([[1, 8, 4, 6, 3, 2, 9, 10], [5, 7]], 'seed 42 produces the documented deterministic split', 'تنتج البذرة 42 التقسيم المحدد القابل للتكرار'), { type: 'predicate', expected: true, predicateId: 'isPartitionOfOneToTen', path: [], labelEn: 'each input item appears exactly once', labelAr: 'يظهر كل عنصر مدخل مرة واحدة فقط' }] }],
  },
  {
    id: 'ms-advanced-confusion-matrix', number: 19,
    titleEn: 'Build a confusion matrix', titleAr: 'أنشئ مصفوفة الالتباس',
    promptEn: 'Create cm = confusion_matrix(actual, predicted) for actual = [0,0,0,1] and predicted = [0,1,0,1]. Rows represent actual classes and columns represent predicted classes.',
    promptAr: 'أنشئ cm = confusion_matrix(actual, predicted) للقيم actual = [0,0,0,1] و predicted = [0,1,0,1]. الصفوف للفئات الحقيقية والأعمدة للفئات المتوقعة.',
    topicEn: 'Classification metrics', topicAr: 'مقاييس التصنيف', difficulty: 'advanced', runtime: 'ms', folder: ml, fileName: '03 - Confusion Matrix Orientation.ms',
    target: { kind: 'variable', name: 'cm' },
    instructionsEn: 'The matrix orientation is part of the documented contract and is tested explicitly.', instructionsAr: 'اتجاه المصفوفة جزء من العقد الموثق ويتم اختباره صراحةً.',
    hintsEn: ['The project orders class labels numerically ascending.'], hintsAr: ['يرتب المشروع تسميات الفئات تصاعديًا رقميًا.'],
    starterCode: 'actual = [0, 0, 0, 1]\npredicted = [0, 1, 0, 1]\n// Assign cm = confusion_matrix(actual, predicted).\n',
    tests: [{ id: 'orientation', titleEn: 'Actual-by-predicted orientation', titleAr: 'اتجاه الحقيقي مقابل المتوقع', assertions: [shape([2, 2], 'matrix is 2 × 2', 'المصفوفة 2 × 2'), deep([[2, 1], [0, 1]], 'rows are actual and columns are predicted', 'الصفوف للحقيقي والأعمدة للمتوقع')] }],
  },
  {
    id: 'ms-advanced-linear-regression', number: 20,
    titleEn: 'Fit a straight line', titleAr: 'لائم خطًا مستقيمًا',
    promptEn: 'Fit a line to x = [1,2,3] and y = [3,5,7]. Store linear_fit(x, y) in fit. Check slope, intercept, and R².',
    promptAr: 'لائم خطًا للقيم x = [1,2,3] و y = [3,5,7]. خزّن linear_fit(x, y) في fit وتحقق من الميل والجزء المقطوع وR².',
    topicEn: 'Regression and data analysis', topicAr: 'الانحدار وتحليل البيانات', difficulty: 'advanced', runtime: 'ms', folder: ml, fileName: '04 - Linear Regression Fit.ms',
    target: { kind: 'variable', name: 'fit' },
    instructionsEn: 'The output is an object. Additional fields are allowed; the grader requires the documented result fields.', instructionsAr: 'الناتج كائن. يسمح بوجود حقول إضافية، ويشترط المصحح حقول النتيجة الموثقة.',
    hintsEn: ['The expected model is y = 2x + 1.'], hintsAr: ['النموذج المتوقع هو y = 2x + 1.'],
    starterCode: 'x = [1, 2, 3]\ny = [3, 5, 7]\n// Assign fit = linear_fit(x, y).\n',
    tests: [{ id: 'fit', titleEn: 'Regression coefficients', titleAr: 'معاملات الانحدار', assertions: [type('object', 'fit is an object', 'fit كائن'), { type: 'keys', expected: ['slope', 'intercept', 'r2'], labelEn: 'fit has slope, intercept, and r2', labelAr: 'يحتوي fit على slope وintercept وr2' }, approx(2, 'slope is 2', 'الميل يساوي 2', ['slope']), approx(1, 'intercept is 1', 'الجزء المقطوع يساوي 1', ['intercept']), approx(1, 'R² is 1', 'R² يساوي 1', ['r2'])] }],
  },
  {
    id: 'ms-advanced-image-pipeline', number: 21,
    titleEn: 'Build an image-matrix pipeline', titleAr: 'أنشئ خط معالجة لمصفوفة صورة',
    promptEn: 'Use the existing matrix helpers to crop a 3×3 region, threshold it, and resize the output to exactly 2×2. Store the final matrix in result.',
    promptAr: 'استخدم مساعدات المصفوفات لاقتطاع منطقة 3×3 ثم تطبيق العتبة وتغيير الحجم إلى 2×2 بالضبط. خزّن المصفوفة النهائية في result.',
    topicEn: 'Image and matrix processing', topicAr: 'معالجة الصور والمصفوفات', difficulty: 'advanced', runtime: 'ms', folder: advanced, fileName: '02 - Image Matrix Pipeline.ms',
    target: { kind: 'variable', name: 'result' },
    instructionsEn: 'The test checks rank and exact output dimensions. Do not flatten the two-dimensional result.', instructionsAr: 'يفحص الاختبار الرتبة والأبعاد بدقة. لا تحوّل الناتج ثنائي الأبعاد إلى قائمة مسطحة.',
    hintsEn: ['crop(matrix, top, left, height, width)', 'threshold(matrix, threshold, high)', 'resize(matrix, height, width)'],
    hintsAr: ['crop(matrix, top, left, height, width)', 'threshold(matrix, threshold, high)', 'resize(matrix, height, width)'],
    starterCode: 'image = [[0, 20, 40, 60], [80, 100, 120, 140], [160, 180, 200, 220], [240, 255, 230, 210]]\n// Create a 2 × 2 result using crop, threshold, and resize.\n',
    tests: [{ id: 'pipeline', titleEn: 'Pipeline output shape and values', titleAr: 'أبعاد وقيم ناتج المعالجة', assertions: [shape([2, 2], 'result shape is 2 × 2', 'أبعاد result هي 2 × 2'), { type: 'rank', expected: 2, labelEn: 'result remains two-dimensional', labelAr: 'يبقى result ثنائي الأبعاد' }, { type: 'rectangular', expected: true, labelEn: 'result is rectangular', labelAr: 'result منتظم الأبعاد' }, deep([[0, 0], [255, 255]], 'crop → threshold → resize produces the documented corner values', 'تنتج عمليات القص والعتبة وتغيير الحجم القيم المحددة')] }] ,
  },
  {
    id: 'ms-advanced-crypto-roundtrip', number: 22,
    titleEn: 'Encode and decode a message', titleAr: 'رمّز رسالة ثم فك ترميزها',
    promptEn: 'Encode the text "Math Studio" with base64_encode, then decode it with base64_decode. Store the decoded original text in decoded. This is an encoding round trip, not encryption.',
    promptAr: 'رمّز النص "Math Studio" باستخدام base64_encode ثم فك ترميزه باستخدام base64_decode. خزّن النص الأصلي بعد فك الترميز في decoded. هذا ترميز وليس تشفيرًا.',
    topicEn: 'Encoding and round trips', topicAr: 'الترميز والاختبارات العكسية', difficulty: 'advanced', runtime: 'ms', folder: advanced, fileName: '03 - Base64 Round Trip.ms',
    target: { kind: 'variable', name: 'decoded' },
    instructionsEn: 'The grader checks exact decoded text. Do not describe Base64 as encryption.', instructionsAr: 'يتحقق المصحح من النص المفكوك بدقة. لا تصف Base64 بأنه تشفير.',
    hintsEn: ['Compose the two exported helper functions.'], hintsAr: ['استخدم الدالتين المصدرتين بالتتابع.'], starterCode: '// Assign decoded = base64_decode(base64_encode("Math Studio")).\n',
    tests: [{ id: 'roundtrip', titleEn: 'Original message restored', titleAr: 'استعادة الرسالة الأصلية', assertions: [type('string', 'decoded is text', 'decoded نص'), deep('Math Studio', 'decoded equals the original message', 'decoded يساوي الرسالة الأصلية')] }],
  },
  {
    id: 'js-bridge-sync-basic', number: 23,
    titleEn: 'Call a JavaScript export from MS', titleAr: 'استدعِ تصدير JavaScript من MS',
    promptEn: 'Create a JavaScript module that exports a synchronous function add(a, b), then call it through the approved MS-to-JS wrapper. The bridge is one-way and synchronous.',
    promptAr: 'أنشئ وحدة JavaScript تصدّر دالة متزامنة add(a, b)، ثم استدعها عبر غلاف MS المعتمد. الجسر أحادي الاتجاه ومتزامن.',
    topicEn: 'JavaScript and MS bridge', topicAr: 'جسر JavaScript وMS', difficulty: 'advanced', runtime: 'javascript', folder: javascript, fileName: '01 - Synchronous MS JS Bridge.js', companionMsFileName: '23 - Call JavaScript from MS.ms',
    target: { kind: 'variable', name: 'bridgeResult' },
    instructionsEn: 'Edit the JavaScript module and, when needed, its companion MS worksheet. The module export is exposed by the workspace bridge manifest; run tests to evaluate the MS result.', instructionsAr: 'حرر وحدة JavaScript وورقة MS المرافقة عند الحاجة. يتم إتاحة التصدير في بيان الجسر، ثم تشغّل الاختبارات ورقة MS للتحقق من الناتج.',
    hintsEn: ['Only host-exposed named synchronous exports may be called from MS.', 'The expected wrapper result is add(19, 23) = 42.'], hintsAr: ['لا يمكن لـ MS استدعاء سوى الصادرات المتزامنة ذات الأسماء التي يتيحها المضيف.', 'الناتج المتوقع هو add(19, 23) = 42.'],
    starterCode: `// A synchronous named export. The workspace manifest allows MS to call add.\nexport function add(a, b) {\n  return a + b;\n}\n`,
    tests: [{ id: 'bridge', titleEn: 'Synchronous bridge result', titleAr: 'ناتج الجسر المتزامن', assertions: [type('number', 'bridgeResult is numeric', 'bridgeResult قيمة رقمية'), approx(42, 'MS receives 42 from the JS export', 'تستقبل MS القيمة 42 من تصدير JS')] }],
  },
  {
    id: 'js-bridge-allowed-package', number: 24,
    titleEn: 'Use an explicitly allowed package', titleAr: 'استخدم حزمة مسموحًا بها صراحةً',
    promptEn: 'Import a package explicitly allowlisted by the Math Studio build, export a synchronous wrapper, and call that wrapper from MS. Network and runtime package installation are not available.',
    promptAr: 'استورد حزمة مدرجة صراحةً في قائمة سماح بناء Math Studio، وصدّر غلافًا متزامنًا ثم استدعه من MS. لا يتوفر اتصال شبكي أو تثبيت حزم أثناء التشغيل.',
    topicEn: 'JavaScript modules and dependencies', topicAr: 'وحدات JavaScript والاعتماديات', difficulty: 'advanced', runtime: 'javascript', folder: javascript, fileName: '02 - Allowed JavaScript Package.js', companionMsFileName: '24 - Call Allowed Package from MS.ms',
    target: { kind: 'variable', name: 'packageResult' },
    instructionsEn: 'Use the bundled mathjs package (the current build-time allowlist entry) from JavaScript, export a synchronous wrapper, and call it through the MS companion worksheet.', instructionsAr: 'استخدم حزمة mathjs المضمّنة والمسموح بها في البناء من JavaScript، وصدّر غلافًا متزامنًا ثم استدعه من ورقة MS المرافقة.',
    hintsEn: ['A dependency must be available at build time; do not use dynamic network imports.', 'The result contract is the number 42; the chosen allowed package and method must be documented in Batch 03.'], hintsAr: ['يجب أن تكون التبعية متاحة وقت البناء؛ لا تستخدم استيرادًا شبكيًا ديناميكيًا.', 'عقد النتيجة هو العدد 42؛ يجب توثيق الحزمة المسموح بها وطريقة استخدامها في الدفعة 03.'],
    starterCode: `// mathjs is bundled with Math Studio and is the only third-party package in the v1 allowlist.\nimport { mean } from \"mathjs\";\n\nexport function addWithMathJs() {\n  return mean([40, 44]); // 42\n}\n`,
    tests: [{ id: 'package', titleEn: 'Allowed package bridge result', titleAr: 'ناتج جسر الحزمة المسموح بها', assertions: [type('number', 'packageResult is numeric', 'packageResult قيمة رقمية'), approx(42, 'MS receives the expected value 42', 'تستقبل MS القيمة المتوقعة 42')] }],
  },
  {
    id: 'js-async-promises', number: 25,
    titleEn: 'Use async and Promise in JavaScript', titleAr: 'استخدم async وPromise في JavaScript',
    promptEn: 'Write and call an async JavaScript function that resolves to 42, then demonstrate rejection handling. This is a JavaScript-only task; it does not require the MS bridge to await promises.',
    promptAr: 'اكتب واستدعِ دالة JavaScript غير متزامنة تعيد 42، ثم أظهر معالجة الرفض. هذه مهمة JavaScript فقط ولا تتطلب من جسر MS انتظار الوعود.',
    topicEn: 'JavaScript async runtime', topicAr: 'بيئة JavaScript غير المتزامنة', difficulty: 'advanced', runtime: 'javascript', folder: javascript, fileName: '03 - Async and Promises.js',
    target: { kind: 'function', name: 'runAsyncChallenge' },
    instructionsEn: 'The JavaScript runner awaits this exported function and checks the resolved value plus handled Promise rejection. This challenge does not ask MS to await JavaScript.', instructionsAr: 'يجب أن ينتظر مشغل JS هذه الدالة داخل JavaScript. يتحقق من القيمة المحلولة ومن التقاط Promise مرفوضة. يبقى جسر MS متزامنًا فقط.',
    hintsEn: ['Use async function, await, and try/catch.', 'Return an object with resolved = 42 and rejectionHandled = true.'], hintsAr: ['استخدم async function وawait وtry/catch.', 'أعد كائنًا يحتوي resolved = 42 وrejectionHandled = true.'],
    starterCode: '// The standalone JavaScript runner awaits this function.\nexport async function runAsyncChallenge() {\n  const resolved = await Promise.resolve(42);\n  let rejectionHandled = false;\n  try { await Promise.reject(new Error("expected")); } catch { rejectionHandled = true; }\n  return { resolved, rejectionHandled };\n}\n',
    tests: [{ id: 'async-result', titleEn: 'Promise resolution and rejection handling', titleAr: 'حل الوعد ومعالجة الرفض', assertions: [{ type: 'keys', expected: ['resolved', 'rejectionHandled'], labelEn: 'result contains both required fields', labelAr: 'تحتوي النتيجة على الحقلين المطلوبين' }, approx(42, 'async function resolves to 42', 'الدالة غير المتزامنة تعيد 42', ['resolved']), { type: 'type', expected: 'boolean', path: ['rejectionHandled'], labelEn: 'rejectionHandled is boolean', labelAr: 'rejectionHandled قيمة منطقية' }, deep(true, 'rejected Promise is caught', 'يتم التقاط Promise المرفوضة', ['rejectionHandled'])] }],
  },
  {
    id: 'ms-extra-dictionary-keys', number: 26,
    titleEn: 'Create a dictionary', titleAr: 'أنشئ قاموسًا',
    promptEn: 'Create a dictionary named profile with at least the keys name and score. Values may be any values. Extra keys are allowed.',
    promptAr: 'أنشئ قاموسًا باسم profile يحتوي على الأقل على المفتاحين name وscore. القيم حرة ويمكن إضافة مفاتيح أخرى.',
    topicEn: 'Dictionaries and objects', topicAr: 'القواميس والكائنات', difficulty: 'intermediate', runtime: 'ms', folder: intermediate, fileName: '07 - Dictionary Keys.ms',
    target: { kind: 'variable', name: 'profile' }, instructionsEn: 'Required keys are checked without rejecting additional keys.', instructionsAr: 'يتم التحقق من المفاتيح المطلوبة دون رفض المفاتيح الإضافية.',
    hintsEn: ['Math.js object literals use braces and key-value pairs.'], hintsAr: ['تستخدم كائنات Math.js الأقواس المعقوفة وأزواج المفتاح والقيمة.'], starterCode: '// Create profile with name and score keys.\n',
    tests: [{ id: 'keys', titleEn: 'Required dictionary keys', titleAr: 'مفاتيح القاموس المطلوبة', assertions: [type('object', 'profile is an object', 'profile كائن'), { type: 'keys', expected: ['name', 'score'], labelEn: 'name and score keys exist', labelAr: 'المفتاحان name وscore موجودان' }] }],
  },
  {
    id: 'ms-extra-ideal-gas', number: 27,
    titleEn: 'Apply the ideal gas law', titleAr: 'طبّق قانون الغاز المثالي',
    promptEn: 'Calculate P = nRT/V using n = 2, R = 8.314, T = 300, and V = 0.05. Store the numeric result in pressure. This exercise checks the formula output, not a chemical-equilibrium solver.',
    promptAr: 'احسب P = nRT/V باستخدام n = 2 وR = 8.314 وT = 300 وV = 0.05، وخزّن الناتج العددي في pressure. لا تختبر هذه المهمة محلل اتزان كيميائي.',
    topicEn: 'Chemistry: ideal gas law', topicAr: 'الكيمياء: قانون الغاز المثالي', difficulty: 'intermediate', runtime: 'ms', folder: physics, fileName: '03 - Ideal Gas Law.ms',
    target: { kind: 'variable', name: 'pressure' }, instructionsEn: 'Use consistent units in a unit-aware solution; the expected numeric magnitude is 99768.', instructionsAr: 'استخدم وحدات متسقة في الحل المعتمد على الوحدات؛ المقدار العددي المتوقع 99768.',
    hintsEn: ['Rearrange PV = nRT to P = nRT/V.'], hintsAr: ['أعد ترتيب PV = nRT إلى P = nRT/V.'], starterCode: 'n = 2\nR = 8.314\nT = 300\nV = 0.05\n// Calculate pressure.\n',
    tests: [{ id: 'pressure', titleEn: 'Ideal gas pressure', titleAr: 'ضغط الغاز المثالي', assertions: [approx(99768, 'pressure equals 99768', 'قيمة pressure تساوي 99768')] }],
  },
  {
    id: 'ms-extra-npv', number: 28,
    titleEn: 'Calculate net present value', titleAr: 'احسب صافي القيمة الحالية',
    promptEn: 'Use npv(0.1, [100, 50, 50]) and store the result in value. In this project implementation the first cash flow is at t = 0.',
    promptAr: 'استخدم npv(0.1, [100, 50, 50]) وخزّن النتيجة في value. في هذا التنفيذ التدفق النقدي الأول عند t = 0.',
    topicEn: 'Economics and finance', topicAr: 'الاقتصاد والتمويل', difficulty: 'intermediate', runtime: 'ms', folder: mathematics, fileName: '02 - Net Present Value.ms',
    target: { kind: 'variable', name: 'value' }, instructionsEn: 'This is an educational numerical exercise, not investment or accounting advice.', instructionsAr: 'هذا تمرين عددي تعليمي وليس نصيحة استثمارية أو محاسبية.',
    hintsEn: ['The first element is not discounted.'], hintsAr: ['العنصر الأول لا يتم خصمه.'], starterCode: '// Calculate value = npv(0.1, [100, 50, 50]).\n',
    tests: [{ id: 'npv', titleEn: 'NPV output', titleAr: 'ناتج NPV', assertions: [approx(186.7768595041322, 'NPV equals approximately 190.9091', 'قيمة NPV تقارب 190.9091')] }],
  },
  {
    id: 'ms-extra-normalize-data', number: 29,
    titleEn: 'Normalize a data series', titleAr: 'طبّع سلسلة بيانات',
    promptEn: 'Normalize the values [10, 20, 30] with the project normalize function and store the result in normalized. The result must preserve list length and order.',
    promptAr: 'طبّع القيم [10, 20, 30] باستخدام دالة normalize في المشروع وخزّن الناتج في normalized مع الحفاظ على الطول والترتيب.',
    topicEn: 'Data science normalization', topicAr: 'تطبيع البيانات', difficulty: 'intermediate', runtime: 'ms', folder: ml, fileName: '05 - Normalize Data.ms',
    target: { kind: 'variable', name: 'normalized' }, instructionsEn: 'The implementation uses min-max normalization to [0,1].', instructionsAr: 'يستخدم التنفيذ تطبيع Min-Max إلى المجال [0,1].',
    hintsEn: ['The minimum maps to 0 and the maximum maps to 1.'], hintsAr: ['تتحول القيمة الصغرى إلى 0 والكبرى إلى 1.'], starterCode: '// Create normalized = normalize([10, 20, 30]).\n',
    tests: [{ id: 'normalize', titleEn: 'Normalized values', titleAr: 'القيم المطبّعة', assertions: [type('array', 'normalized is a list', 'normalized قائمة'), length(3, 'three values remain', 'تبقى ثلاث قيم'), approx(0, 'minimum maps to 0', 'القيمة الصغرى تصبح 0', [0]), approx(0.5, 'middle maps to 0.5', 'القيمة الوسطى تصبح 0.5', [1]), approx(1, 'maximum maps to 1', 'القيمة الكبرى تصبح 1', [2])] }],
  },
  {
    id: 'ms-extra-invalid-quantile', number: 30,
    titleEn: 'Reject an invalid quantile probability', titleAr: 'ارفض احتمالًا غير صالح للكمية',
    promptEn: 'Define a function named invalidQuantile() that attempts quantile([1,2,3], 2). The function must propagate the evaluator error rather than return a fabricated number. The test expects an error mentioning the valid probability range.',
    promptAr: 'عرّف دالة باسم invalidQuantile() تحاول تنفيذ quantile([1,2,3], 2). يجب أن تمرر الدالة خطأ المقيم بدل إرجاع رقم غير حقيقي. يتوقع الاختبار خطأ يشير إلى مجال الاحتمال الصحيح.',
    topicEn: 'Mathematics: input validation and errors', topicAr: 'الرياضيات: التحقق من المدخلات والأخطاء', difficulty: 'advanced', runtime: 'ms', folder: mathematics, fileName: '03 - Invalid Quantile Probability.ms',
    target: { kind: 'function', name: 'invalidQuantile' },
    instructionsEn: 'The function is called by the grader. A thrown domain error is the required observable behavior.', instructionsAr: 'سيستدعي المصحح الدالة. السلوك المطلوب هو إطلاق خطأ خاص بمجال الإدخال.',
    hintsEn: ['quantile(values, p) requires p between 0 and 1.'], hintsAr: ['تتطلب quantile(values, p) أن يكون p بين 0 و1.'],
    starterCode: '// Define invalidQuantile() and return quantile([1, 2, 3], 2).\n',
    tests: [{ id: 'invalid-domain', titleEn: 'Invalid probability is rejected', titleAr: 'رفض الاحتمال غير الصالح', assertions: [{ type: 'errorExpected', expected: true, errorIncludes: 'between 0 and 1', labelEn: 'an input-domain error is raised', labelAr: 'يتم إطلاق خطأ خاص بمجال الإدخال' }] }],
  },
];

export const CHALLENGE_BY_ID = new Map(CHALLENGES.map((challenge) => [challenge.id, challenge]));

const ROOT = 'Learning Library/13 - Challenges and Tests';
const idForPath = (path: string) => `challenge-folder-${path.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
const fileId = (challenge: ChallengeDefinition) => `challenge-file-${challenge.id}`;

export function getChallengeFilePath(challenge: ChallengeDefinition): string {
  return `${ROOT}/${challenge.folder}/${challenge.fileName}`;
}

export function createChallengeFiles(): FileNode[] {
  const nodes: FileNode[] = [];
  const folderByPath = new Map<string, FileNode>();
  const ensureFolder = (path: string): FileNode => {
    const existing = folderByPath.get(path);
    if (existing) return existing;
    const parentPath = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    const parent = parentPath ? ensureFolder(parentPath) : undefined;
    const name = path.split('/').pop() ?? path;
    const folder: FileNode = {
      id: idForPath(path), name, type: 'folder', parentId: parent?.id ?? null, updatedAt: 0,
    };
    folderByPath.set(path, folder);
    nodes.push(folder);
    return folder;
  };

  // The parent folders already exist in the Batch 01 lesson tree. Recreate them
  // here with their stable paths; mergeChallengeFiles() reuses existing folders.
  ensureFolder('Learning Library');
  ensureFolder(`${ROOT}`);
  for (const challenge of CHALLENGES) {
    const folder = ensureFolder(`${ROOT}/${challenge.folder}`);
    nodes.push({
      id: fileId(challenge), name: challenge.fileName, type: 'file', parentId: folder.id,
      content: challenge.starterCode, savedContent: challenge.starterCode,
      language: challenge.runtime === 'ms' ? 'mathstudio' : 'javascript', updatedAt: 0,
    });
    if (challenge.companionMsFileName) {
      const companion = challenge.id === 'js-bridge-sync-basic'
        ? `# Call an approved synchronous JavaScript export\nimport js \"./${challenge.fileName}\" as tools\nbridgeResult = tools.add(19, 23)\n// Expected: bridgeResult = 42\n`
        : challenge.id === 'js-bridge-allowed-package'
          ? `# Call a wrapper from the bundled mathjs package\nimport js \"./${challenge.fileName}\" as tools\npackageResult = tools.addWithMathJs()\n// Expected: packageResult = 42\n`
          : `// Companion MS worksheet for JavaScript challenge ${challenge.number}.\n`;
      nodes.push({
        id: `${fileId(challenge)}-ms-companion`, name: challenge.companionMsFileName, type: 'file', parentId: folder.id,
        content: companion, savedContent: companion, language: 'mathstudio', updatedAt: 0,
      });
    }
  }
  const helperFolder = ensureFolder(`${ROOT}/${intermediate}`);
  const helper = '// Reusable module supplied for challenge ms-intermediate-import-module.\nfunc addTax(value) {\n  return value * 1.15\n}\n';
  nodes.push({
    id: 'challenge-file-ms-intermediate-import-module-helper', name: 'Reusable Module.ms', type: 'file',
    parentId: helperFolder.id, content: helper, savedContent: helper, language: 'mathstudio', updatedAt: 0,
  });
  return nodes;
}

export function mergeChallengeFiles(existing: FileNode[]): FileNode[] {
  const combined = [...existing];
  const pathFor = (node: FileNode, all: FileNode[]): string => {
    const byId = new Map(all.map((item) => [item.id, item]));
    const parts = [node.name];
    let parent = node.parentId ? byId.get(node.parentId) : undefined;
    const seen = new Set([node.id]);
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      parts.unshift(parent.name);
      parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    }
    return parts.join('/').toLowerCase();
  };
  const generatedNodes = createChallengeFiles();
  const generatedById = new Map(generatedNodes.map((node) => [node.id, node]));
  const existingPaths = new Set(existing.map((node) => pathFor(node, existing)));
  for (const generated of generatedNodes) {
    const wantedPath = pathFor(generated, generatedNodes);
    if (combined.some((node) => node.id === generated.id) || existingPaths.has(wantedPath)) continue;
    const parentPath = wantedPath.includes('/') ? wantedPath.slice(0, wantedPath.lastIndexOf('/')) : '';
    const parent = combined.find((node) => node.type === 'folder' && pathFor(node, combined) === parentPath);
    const generatedParent = generated.parentId ? generatedById.get(generated.parentId) : undefined;
    const addition = { ...generated, parentId: parent?.id ?? generatedParent?.id ?? generated.parentId };
    combined.push(addition);
    existingPaths.add(wantedPath);
  }
  return combined;
}
