import { FileNode, GitCommit, EditorSettings } from '../types/ide';
import { createLearningLibraryFiles } from './learningCatalog';
import { mergeJavaScriptWorkspaceFiles } from './javascriptWorkspace';

const NOW = Date.now();

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'dark-plus',
  fontSize: 14,
  editorTextStyle: 'mathematical',
  tabSize: 2,
  wordWrap: false,
  lineNumbers: true,
  minimap: true,
  fontLigatures: true,
  autoSave: false,
  autoReloadPreview: true,
  bracketMatching: true,
  language: 'ar',
  direction: 'auto',
  uiFont: 'IBM Plex Sans Arabic',
  mathFont: 'JetBrains Mono',
  angleMode: 'deg',
  precision: 6,
  numberFormat: 'auto',
  unitSystem: 'SI',
  autoEvaluate: true,
  autoEvaluateDelayMs: 250,
  digitStyle: 'western',
  showStepExplanations: true,
  showInlineResults: true,
  showRibbon: true,
};

const projectMs = `# Math Studio — Student Learning Platform
// Project developer: Professor Mustafa Rahim Fandi
// Blog: https://mustafa211r.github.io/
// Goal: An interactive mathematics learning and problem-solving environment combining editable mathematical notation, step-by-step explanations, graphing, geometry, and a beginner-friendly programming language.
// It helps students explore concepts, model problems, visualize results, and build computational thinking through experimentation.

# مشروع الرياضيات الشامل — Math Studio (project.ms)
"ملف واحد متكامل يضم الدليل الكامل للصياغة، الرموز، الأوامر الجاهزة، وأمثلة تفاعلية قابلة للتشغيل مباشرة."

## دليل الاستخدام السريع والصياغة (Help & Syntax)
// • أي سطر يبدأ بـ # أو ## هو عنوان قسم قابل للطي.
// • أي سطر يبدأ بـ // أو يُكتب بين علامتي تنصيص "..." هو تعليق/شرح لا يُحسب.
// • اضغط على زر (x) أعلى المحرر لفتح نافذة الرموز والمعادلات الكاملة وإدراج أي رمز أو معادلة فيزياء/كيمياء مباشرة في المحرر.
// • اضغط على أيقونة المصباح (💡) بجانب أي نتيجة لفتح نافذة خطوات الحل التفصيلية من البداية للنهاية مع إمكانية التوسيع لرؤية المنطق الداخلي.
// • اضغط على أيقونة الحشرة (Debug) عند وجود أي خطأ لعرض شرح السبب وطريقة الإصلاح مع زر تصحيح سريع.
// • اختصارات مفيدة: Ctrl+M نافذة الرموز (x) | Ctrl+\` وحدة الأوامر | Ctrl+Shift+L تبديل العربية/الإنجليزية (بدون تغيير المحاذاة).
// • يمكن كتابة الأوامر بالعربية أو بالإنجليزية مباشرة:
//   - الحل:      solve <معادلة>        أو  حل <معادلة>
//   - التحليل:   factor(<تعبير>)       أو  حلل(<تعبير>)
//   - فك الأقواس: expand(<تعبير>)      أو  فك(<تعبير>)
//   - التبسيط:   simplify(<تعبير>)     أو  بسط(<تعبير>)
//   - القسمة المطولة: longdiv(a, b)    أو  قسمة_مطولة(a, b)
//   - قسمة مع باقٍ:   divmod(a, b)     أو  قسمة(a, b)
//   - العوامل الأولية: primeFactors(n) أو  عوامل_أولية(n)
//   - تحويل الأساس:   base(العدد, الهدف, المصدر) أو تحويل_أساس(...)
//   - الجذر النوني:   nroot(x, n)      أو  جذر_نوني(x, n)
//   - اللوغاريتم:     ln(x), log10(x), log2(x), log(x, الأساس)  أو  لن(x), لو(x), لو(x, الأساس)
//   - المشتقة:        diff(تعبير, متغير, الرتبة)  أو  اشتق(تعبير, متغير)
//   - التكامل:        integrate(تعبير, متغير[, أ, ب])  أو  كامل(...)
//   - النهاية:        lim(تعبير, متغير, قيمة)     أو  نهاية(...)
//   - المجموع/الجداء: sum(تعبير, ك, من, إلى) / prod(تعبير, ك, من, إلى)
//   - الرسم البياني:  plot تعبير, x = من..إلى      أو  ارسم ...
//   - تحويل الوحدات:  100 km/h to m/s

## ١. الأسس والقوى والجذور وتحويل الأنظمة العددية (Exponents, Roots & Bases)
// القوى والأسس:
2^10
(3^4) * (3^2)
10^-3
e^2
5^3

// الجذور (التربيعي، التكعيبي، والنوني ⁿ√x):
sqrt(144)
cbrt(27)
nroot(32, 5)
nroot(81, 4)

// التحويل بين الأنظمة العددية (ثنائي 2، ثماني 8، عشري 10، ست عشري 16):
base(255, 2)
base(255, 16)
base(110110, 10, 2)
base(FF, 10, 16)

## ٢. القسمة العادية والقسمة المطولة (Division & Long Division)
// القسمة العادية والباقي:
127 / 5
mod(127, 5)

// القسمة المطولة للأعداد الصحيحة (اضغط على النتيجة لعرض خطوات الطرح والباقي):
divmod(127, 5)
longdiv(1456, 12)

// القسمة المطولة لكثيرات الحدود (Polynomial Long Division):
longdiv(x^3 - 2*x^2 - 4, x - 3)
longdiv(2*x^3 + 3*x^2 - x + 5, x + 2)
longdiv(x^3 - 8, x - 2)

## ٣. التحليل الجبري وفك الأقواس والتبسيط (Factorization, Expand & Simplify)
// تحليل الفرق بين مربعين، الفرق/مجموع مكعبين، والعبارات التربيعية والتكعيبية:
factor(x^2 - 9)
factor(4*x^2 - 25)
factor(x^3 - 8)
factor(x^3 + 27)
factor(2*x^2 - 5*x + 3)
factor(6*x^2 + 9*x)
factor(x^3 - 6*x^2 + 11*x - 6)

// التحليل إلى العوامل الأولية للأعداد الصحيحة، والقاسم المشترك والمضاعف المشترك:
primeFactors(360)
gcd(48, 18)
lcm(12, 18)

// فك الأقواس والتبسيط الجبري:
expand((x + 3)^2)
expand((x - 2)*(x + 5))
expand((x + 1)^3)
simplify(2*x + 3*x - 4 + 1 + x^2)

## ٤. المتغيرات والدوال وحل المعادلات (Variables, Functions & Equations)
a = 2
b = -5
c = 3
f(x) = a*x^2 + b*x + c
f(3)

// حل المعادلات الخطية والتربيعية والمركبة مع الخطوات:
2*x + 7 = 19
solve 2*x^2 - 5*x + 3 = 0
solve x^2 + 2*x + 5 = 0

## ٥. اللوغاريتمات والدوال الأسية (Logarithms & Exponentials)
// اللوغاريتم الطبيعي (ln)، العشري (log10)، الثنائي (log2)، وأي أساس مخصص:
ln(e^3)
log10(1000)
log2(64)
log(81, 3)
log(125, 5)
// تحقق من قانون الضرب: log10(a*b) = log10(a) + log10(b):
log10(10 * 100)
log10(10) + log10(100)

## ٦. التفاضل والتكامل والنهايات والمتسلسلات (Calculus, Limits & Series)
// المشتقة الأولى والمشتقات العليا (الرتبة الثانية والثالثة):
diff(x^3 - 3*x + 2, x)
diff(sin(x) * x^2, x)
diff(x^4 - 2*x^2, x, 2)

// التكامل غير المحدد (رمزي مع ثابت التكامل + C):
integrate(x^2 + 3*x - 1, x)
integrate(sin(x), x)
integrate(exp(x), x)
integrate(1/x, x)

// التكامل المحدد (بالقيمة الدقيقة أو قاعدة سمبسون العددية):
integrate(x^2, x, 0, 3)
integrate(sin(x), x, 0, pi)

// النهايات (Limits): (ملاحظة: في وضع RAD تكون نهاية sin(x)/x تساوي 1، وفي وضع DEG تساوي π/180)
lim(sin(x)/x, x, 0)
lim((x^2 - 4)/(x - 2), x, 2)

// المجموع والجداء (Σ و Π):
sum(k^2, k, 1, 5)
prod(k, k, 1, 5)

## ٧. الدوال المثلثية (Trigonometry)
sin(30)
cos(60)
tan(45)
asin(0.5)
// ملاحظة: زاوية الوضع الحالي (DEG/RAD/GRAD) تظهر في الشريط السفلي ويمكن تغييرها بنقرة.

## ٨. المصفوفات والمتجهات والإحصاء والتباديل والتوافيق (Matrices, Stats & Combinatorics)
A = [4, 7; 2, 6]
det(A)
inv(A)
transpose(A)
dot([1, 2, 3], [4, 5, 6])
cross([1, 0, 0], [0, 1, 0])

// الإحصاء:
scores = [78, 84, 91, 88, 95, 72, 86]
mean(scores)
median(scores)
std(scores)

// المضروب والتوافيق والتباديل وفحص الأولية:
factorial(6)
nCr(10, 3)
nPr(5, 3)
isPrime(97)

## ٩. الفيزياء والوحدات والتحويل التلقائي (Physics & Equations)
// الحركة بتسارع ثابت (Kinematics):
v0 = 10 m/s
acc = 2.5 m/s^2
t = 6 s
v = v0 + acc * t
d = v0 * t + 0.5 * acc * t^2
v to km/h
100 km/h to m/s
// القوة والطاقة والزخم (Newton, Kinetic Energy, Momentum):
m = 4.5 kg
F = m * acc
KE = 0.5 * m * v^2
p = m * v
// قانون أوم والقدرة الكهربائية (Ohm's Law & Power):
I = 2.5 A
R = 12 ohm
V = I * R
P = V * I
// تكافؤ الكتلة والطاقة (Einstein):
E = 0.001 kg * c_0^2

## ١٠. الكيمياء والمعادلات الكيميائية (Chemistry & Reactions)
// قانون الغاز المثالي (Ideal Gas Law: PV = nRT):
n_mol = 2 mol
T_temp = 300 K
V_vol = 0.05 m^3
R_gas = 8.314 J/(mol*K)
P_gas = (n_mol * R_gas * T_temp) / V_vol
// التركيز المولاري (Molarity M = n / V) وعدد المولات (n = m / M):
mass_g = 58.44 g
molarMass = 58.44 g/mol
moles_NaCl = mass_g / molarMass
M_conc = moles_NaCl / 2
// الرقم الهيدروجيني (pH = -log10[H+]):
H_conc = 1e-4
pH = -log10(H_conc)
// طاقة غيبس الحرة (Gibbs Free Energy: ΔG = ΔH - T·ΔS):
dH = -92400 J
dS = -198.8 J/K
dG = dH - T_temp * dS
// معادلات كيميائية موزونة (Balanced Chemical Equations):
2H2 + O2 -> 2H2O
N2 + 3H2 <=> 2NH3
CH4 + 2O2 -> CO2 + 2H2O
HCl + NaOH -> NaCl + H2O

## ١١. أمثلة كاملة بالرموز والكلمات المفتاحية العربية (Arabic Math)
س = 5
2*س + 4
حل 2*س^2 - 6*س + 4 = 0
حلل(س^2 - 16)
فك((س + 2)^2)
قسمة_مطولة(س^3 - 1, س - 1)
اشتق(س^3 + 2*س, س)
كامل(س^2, س)
جا(30)
جتا(60)
ظا(45)
جذر(169)
لو(1000)
لو(8, 2)
لن(e^2)
عوامل_أولية(120)
تحويل_أساس(42, 2)

## ١٢. الرسم البياني التفاعلي (Interactive Graphs — Math & Physics)
plot x^2 - 4, x = -4..4
plot sin(x) * 3, x = -6..6
plot 10*x + 0.5*2.5*x^2, x = 0..10

## ١٣. المتباينات والقيمة الافتراضية للمتغير (!) والأعداد المركبة وكثيرات الحدود العليا
// المتباينات (عندما يكون المتغير x غير معرّف، يُفترض x = 1 تلقائياً وتظهر علامة ! بجانب السطر):
2x + 3 < 11
3x - 5 >= 4

// الأعداد المركبة والمعادلات المركبة (Complex Numbers):
(3 + 4i) * (2 - i)
sqrt(-16)
solve z^2 + 4 = 0
solve z^2 - 2*z + 5 = 0

// معادلات الدرجات العليا (Higher-Order Polynomials — 3rd, 4th, 5th Degree):
solve x^3 - 6*x^2 + 11*x - 6 = 0
solve x^4 - 5*x^2 + 4 = 0

## ١٤. المصفوفات متعددة الأبعاد وعمليات المجموعات (Tensors & Set Operations)
T = tensor([[[1, 2], [3, 4]], [[5, 6], [7, 8]]])
shape(T)
rank(T)

// عمليات المجموعات (اتحاد، تقاطع، فرق، انتماء):
{1, 2, 3} ∪ {3, 4, 5}
{1, 2, 3, 4} ∩ {2, 4, 6}
{1, 2, 3, 4} ∖ {2, 4}
3 ∈ {1, 2, 3}

## ١٥. الهندسة المستوية والإزاحة والمساحات (2D Geometry, Displacement & Area)
point(2, 3)
displacement(1, 1, 5, 4)
circle(0, 0, 3)
triangle(-3, -1, 3, -1, 0, 3)
rect(-2, -1, 4, 3)
polygon([0, 2], [2, 1], [1.5, -2], [-1.5, -2], [-2, 1])
areaCircle(5)
areaTriangle(6, 4)

## ١٦. الهندسة ثلاثية الأبعاد التفاعلية (3D Geometry — افتح تبويب 3D بالأسفل)
cube3d(3)
sphere3d(2.5)
cylinder3d(2, 4)
cone3d(2, 4)
pyramid3d(3.5, 4)
torus3d(2.5, 0.8)
vector3d(2, 3, 2)
surface3d(sin(sqrt(x^2 + y^2)), -6..6)

## ١٧. البرمجة الرياضية وتتبع التنفيذ (Math Programming & Execution Trace)
// افتح تبويب النتائج واضغط Trace بجانب السطر لمتابعة كل تكرار وتغيّر المتغيرات.
loopTotal = 0
for (loopIndex = 1; loopIndex <= 5; loopIndex++) {
  loopTotal = loopTotal + loopIndex
}

if (loopTotal = 15) {
  branchMessage = 1
} else {
  branchMessage = 0
}

whileCounter = 0
while (whileCounter < 3) {
  whileCounter = whileCounter + 1
}

doCounter = 0
do {
  doCounter = doCounter + 1
} while (doCounter < 2)

func squareValue(n) {
  return math.pow(n, 2)
}
squareResult = squareValue(5)

func sumTo(n) {
  total = 0
  for (j = 1; j <= n; j++) {
    total = total + j
  }
  return total
}
triangularResult = sumTo(5)
`;

export function createDefaultFiles(): FileNode[] {
  const project: FileNode = {
    id: 'file-project-ms',
    name: 'project.ms',
    type: 'file',
    parentId: null,
    language: 'mathstudio',
    content: projectMs,
    savedContent: projectMs,
    updatedAt: NOW,
  };
  return mergeJavaScriptWorkspaceFiles([project, ...createLearningLibraryFiles(NOW)]);
}

export function createInitialCommit(files: FileNode[]): GitCommit {
  const snapshot: Record<string, string> = {};
  const names: Record<string, string> = {};
  files.forEach((file) => {
    if (file.type === 'file') {
      snapshot[file.id] = file.content ?? '';
      names[file.id] = file.name;
    }
  });

  return {
    id: 'm1a2b3c',
    message: 'Initial project.ms (الدليل والأمثلة الشاملة)',
    timestamp: NOW - 1000 * 60 * 5,
    filesChanged: Object.keys(snapshot).length,
    snapshot,
    names,
  };
}
