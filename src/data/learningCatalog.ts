import { FileNode } from '../types/ide';
import { SYMBOL_CATEGORIES, FUNCTION_REFERENCE, FORMULA_TEMPLATES } from './symbols';
import { DATA_FUNCTIONS } from '../engine/dataFunctions';
import { FUNCTION_DOC_MAP } from '../editor/functionDocs';

export type LearningItemKind =
  | 'function'
  | 'operator'
  | 'symbol'
  | 'constant'
  | 'formula'
  | 'ms-language-feature'
  | 'javascript-feature';
export type LearningSupportStatus = 'implemented' | 'partial/limited' | 'not implemented';

export interface LearningCatalogItem {
  id: string;
  categoryId: string;
  kind: LearningItemKind;
  canonicalName: string;
  aliases: string[];
  sourceLocation: string;
  signature?: string;
  argumentDescription?: string;
  exampleFilePath: string;
  relatedExerciseIds: string[];
  supportStatus: LearningSupportStatus;
  titleEn: string;
  titleAr: string;
}

interface LessonDefinition {
  signature: string;
  expression: string;
  descriptionEn: string;
  descriptionAr: string;
  args: string;
  expected?: string;
  notes?: string;
}

const ROOT = 'Learning Library';
const path = (...parts: string[]) => [ROOT, ...parts].join('/');
const fileSlug = (value: string) => value
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^A-Za-z0-9_-]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .toLowerCase() || 'item';

const DATA_GROUPS: Record<string, string> = {
  sigmoid: '06 - Machine Learning and AI/Activation Functions', relu: '06 - Machine Learning and AI/Activation Functions',
  leaky_relu: '06 - Machine Learning and AI/Activation Functions', elu: '06 - Machine Learning and AI/Activation Functions',
  gelu: '06 - Machine Learning and AI/Activation Functions', softmax: '06 - Machine Learning and AI/Activation Functions',
  mse: '06 - Machine Learning and AI/Loss Functions', mae: '06 - Machine Learning and AI/Loss Functions',
  huber: '06 - Machine Learning and AI/Loss Functions', cross_entropy: '06 - Machine Learning and AI/Loss Functions', bce: '06 - Machine Learning and AI/Loss Functions',
  normalize: '06 - Machine Learning and AI/Normalization and Standardization', standardize: '06 - Machine Learning and AI/Normalization and Standardization',
  zscore: '06 - Machine Learning and AI/Normalization and Standardization', train_test_split: '06 - Machine Learning and AI/Train Test Split and Confusion Matrix',
  confusion_matrix: '06 - Machine Learning and AI/Train Test Split and Confusion Matrix', accuracy: '06 - Machine Learning and AI/Metrics Precision Recall F1 Accuracy',
  precision: '06 - Machine Learning and AI/Metrics Precision Recall F1 Accuracy', recall: '06 - Machine Learning and AI/Metrics Precision Recall F1 Accuracy',
  f1: '06 - Machine Learning and AI/Metrics Precision Recall F1 Accuracy', linear_fit: '06 - Machine Learning and AI/Linear Regression Ridge and OLS',
  ridge_fit: '06 - Machine Learning and AI/Linear Regression Ridge and OLS', ols_summary: '06 - Machine Learning and AI/Linear Regression Ridge and OLS',
  kmeans: '06 - Machine Learning and AI/K Means Clustering', training_trace: '06 - Machine Learning and AI/Training Trace and Loss Curves',
  loss_curve: '06 - Machine Learning and AI/Training Trace and Loss Curves',
  covariance: '07 - Statistics and Data Science/Covariance Correlation and Percentiles', corr: '07 - Statistics and Data Science/Covariance Correlation and Percentiles',
  percentile: '07 - Statistics and Data Science/Covariance Correlation and Percentiles', moving_avg: '07 - Statistics and Data Science/Moving Average and EWMA',
  ewma: '07 - Statistics and Data Science/Moving Average and EWMA', dropna: '07 - Statistics and Data Science/Missing Data',
  fillna: '07 - Statistics and Data Science/Missing Data', pdf: '07 - Statistics and Data Science/Probability Distributions PDF and CDF',
  cdf: '07 - Statistics and Data Science/Probability Distributions PDF and CDF',
  pv: '08 - Economics and Finance/Present and Future Value', fv: '08 - Economics and Finance/Present and Future Value',
  npv: '08 - Economics and Finance/Payment NPV and IRR', irr: '08 - Economics and Finance/Payment NPV and IRR',
  pmt: '08 - Economics and Finance/Payment NPV and IRR', cagr: '08 - Economics and Finance/CAGR Annuity and Elasticity',
  annuity: '08 - Economics and Finance/CAGR Annuity and Elasticity', elasticity: '08 - Economics and Finance/CAGR Annuity and Elasticity',
  roi: '08 - Economics and Finance/ROI Break Even and CPI', break_even: '08 - Economics and Finance/ROI Break Even and CPI',
  CPI_index: '08 - Economics and Finance/ROI Break Even and CPI', gini: '08 - Economics and Finance/Inequality Gini and Lorenz Curve',
  lorenz_points: '08 - Economics and Finance/Inequality Gini and Lorenz Curve',
  len: '09 - Text and CSV/String Functions', lower: '09 - Text and CSV/String Functions', upper: '09 - Text and CSV/String Functions',
  trim: '09 - Text and CSV/String Functions', split: '09 - Text and CSV/String Functions', join: '09 - Text and CSV/String Functions',
  substr: '09 - Text and CSV/String Functions', replace: '09 - Text and CSV/String Functions', contains: '09 - Text and CSV/String Functions',
  starts_with: '09 - Text and CSV/String Functions', ends_with: '09 - Text and CSV/String Functions', regex_match: '09 - Text and CSV/String Functions',
  tokenize: '09 - Text and CSV/Tokenization Word Frequency and TF IDF', word_freq: '09 - Text and CSV/Tokenization Word Frequency and TF IDF',
  tfidf_vec: '09 - Text and CSV/Tokenization Word Frequency and TF IDF', to_csv: '09 - Text and CSV/CSV Parsing and Export',
  parse_csv: '09 - Text and CSV/CSV Parsing and Export',
  caesar_encrypt: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only', caesar_decrypt: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only',
  vigenere_encrypt: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only', vigenere_decrypt: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only',
  affine_encrypt: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only', affine_decrypt: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only',
  xor_cipher: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only', xor_decipher: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only',
  rail_fence_encrypt: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only', rail_fence_decrypt: '10 - Cryptography and Encoding/Classical Ciphers - Educational Only',
  base64_encode: '10 - Cryptography and Encoding/Base64 and Hex Encoding', base64_decode: '10 - Cryptography and Encoding/Base64 and Hex Encoding',
  hex_encode: '10 - Cryptography and Encoding/Base64 and Hex Encoding', hex_decode: '10 - Cryptography and Encoding/Base64 and Hex Encoding',
  sha256: '10 - Cryptography and Encoding/Hashing and HMAC', sha512: '10 - Cryptography and Encoding/Hashing and HMAC',
  hmac_sha256: '10 - Cryptography and Encoding/Hashing and HMAC', blake3: '10 - Cryptography and Encoding/Hashing and HMAC',
  mod_pow: '10 - Cryptography and Encoding/Modular Arithmetic and RSA Demonstration', mod_inverse: '10 - Cryptography and Encoding/Modular Arithmetic and RSA Demonstration',
  rsa_keygen_demo: '10 - Cryptography and Encoding/Modular Arithmetic and RSA Demonstration', rsa_encrypt_demo: '10 - Cryptography and Encoding/Modular Arithmetic and RSA Demonstration',
  rsa_decrypt_demo: '10 - Cryptography and Encoding/Modular Arithmetic and RSA Demonstration',
  aes_gcm_encrypt: '10 - Cryptography and Encoding/AES GCM Demonstration', aes_gcm_decrypt: '10 - Cryptography and Encoding/AES GCM Demonstration',
  crop: '11 - Image and Matrix Processing/Crop Resize and Flip', resize: '11 - Image and Matrix Processing/Crop Resize and Flip',
  flip: '11 - Image and Matrix Processing/Crop Resize and Flip', threshold: '11 - Image and Matrix Processing/Threshold and Normalization',
  normalize_matrix: '11 - Image and Matrix Processing/Threshold and Normalization', convolution2d: '11 - Image and Matrix Processing/Convolution and Sobel Edges',
  edge_sobel: '11 - Image and Matrix Processing/Convolution and Sobel Edges', histogram: '11 - Image and Matrix Processing/Histograms',
};

const DATA_LESSONS: Record<string, LessonDefinition> = {
  sigmoid: { signature: 'sigmoid(x)', expression: 'sigmoid([-1, 0, 1])', descriptionEn: 'Element-wise logistic activation, 1 / (1 + exp(-x)).', descriptionAr: 'دالة التنشيط اللوجستية وتعمل عنصرًا عنصرًا على القوائم والمصفوفات.', args: 'x: a number or nested numeric list/matrix.', expected: 'For [−1, 0, 1], approximately [0.2689414, 0.5, 0.7310586].', notes: 'A scalar MS equivalent is also shown below.' },
  relu: { signature: 'relu(x)', expression: 'relu([-2, 0, 3])', descriptionEn: 'Rectified linear activation max(0, x), mapped element-wise.', descriptionAr: 'دالة التنشيط ReLU وتعيد الأكبر بين الصفر والمدخل.', args: 'x: scalar or nested numeric list/matrix.', expected: '[0, 0, 3].' },
  leaky_relu: { signature: 'leaky_relu(x, alpha = 0.01)', expression: 'leaky_relu([-2, 0, 3], 0.1)', descriptionEn: 'Leaky ReLU keeps a small slope alpha for negative inputs.', descriptionAr: 'نسخة ReLU ذات ميل صغير alpha للقيم السالبة.', args: 'x: scalar/nested numeric input; alpha: negative-side slope, default 0.01.', expected: '[-0.2, 0, 3].' },
  elu: { signature: 'elu(x, alpha = 1)', expression: 'elu([-1, 0, 2])', descriptionEn: 'Exponential linear unit; negative values use alpha*(exp(x)-1).', descriptionAr: 'دالة ELU الأسية للقيم السالبة.', args: 'x: scalar/nested numeric input; alpha: scale, default 1.' },
  gelu: { signature: 'gelu(x)', expression: 'gelu([-1, 0, 1])', descriptionEn: 'Gaussian Error Linear Unit using the tanh approximation.', descriptionAr: 'دالة GELU بتقريب tanh الشائع.', args: 'x: scalar or nested numeric list/matrix.' },
  softmax: { signature: 'softmax(scores)', expression: 'softmax([1, 2, 3])', descriptionEn: 'Turns a numeric vector of scores into normalized probabilities.', descriptionAr: 'تحول متجه الدرجات إلى احتمالات مجموعها واحد.', args: 'scores: flat numeric list; the implementation returns a flat probability vector.' },
  mse: { signature: 'mse(actual, predicted)', expression: 'mse([1, 2, 3], [1, 3, 2])', descriptionEn: 'Mean squared error for equal-length actual and predicted vectors.', descriptionAr: 'متوسط مربع الخطأ بين القيم الفعلية والمتوقعة.', args: 'actual, predicted: equal-length numeric lists.' },
  mae: { signature: 'mae(actual, predicted)', expression: 'mae([1, 2, 3], [1, 3, 2])', descriptionEn: 'Mean absolute error for equal-length vectors.', descriptionAr: 'متوسط الخطأ المطلق.', args: 'actual, predicted: equal-length numeric lists.' },
  huber: { signature: 'huber(actual, predicted, delta = 1)', expression: 'huber([1, 2, 3], [1, 4, 2], 1)', descriptionEn: 'Huber loss: quadratic for small residuals and linear for larger residuals.', descriptionAr: 'خسارة Huber تجمع بين المربع والخطأ المطلق.', args: 'actual, predicted: equal-length vectors; delta: positive threshold, default 1.' },
  cross_entropy: { signature: 'cross_entropy(target, probabilities)', expression: 'cross_entropy([1, 0, 0], [0.8, 0.1, 0.1])', descriptionEn: 'Categorical cross-entropy for a one-hot target and probability vector.', descriptionAr: 'خسارة الانتروبيا المتقاطعة للتصنيف متعدد الفئات.', args: 'target and probabilities: matching one-hot/probability vectors or matrices.' },
  bce: { signature: 'bce(actual, probabilities)', expression: 'bce([1, 0, 1], [0.9, 0.2, 0.7])', descriptionEn: 'Binary cross-entropy with probability clipping for numerical stability.', descriptionAr: 'خسارة الانتروبيا المتقاطعة الثنائية.', args: 'actual: binary labels; probabilities: same-length probabilities.' },
  normalize: { signature: 'normalize(values)', expression: 'normalize([10, 20, 30])', descriptionEn: 'Min-max scales a vector to [0, 1].', descriptionAr: 'تطبيع Min-Max إلى المجال [0, 1].', args: 'values: non-empty numeric list with non-zero range.' },
  standardize: { signature: 'standardize(values)', expression: 'standardize([10, 20, 30])', descriptionEn: 'Centers a vector and divides by its population standard deviation.', descriptionAr: 'توحيد البيانات بطرح المتوسط والقسمة على الانحراف المعياري السكاني.', args: 'values: numeric list with non-zero population standard deviation.' },
  train_test_split: { signature: 'train_test_split(data, ratio = 0.8, seed?)', expression: 'train_test_split([10, 20, 30, 40, 50], 0.6, 7)', descriptionEn: 'Returns training and test partitions; a supplied seed makes shuffling repeatable.', descriptionAr: 'تقسم البيانات إلى تدريب واختبار مع بذرة اختيارية لإعادة إنتاج التقسيم.', args: 'data: list; ratio: fraction in (0,1), default 0.8; seed: optional deterministic shuffle seed.' },
  confusion_matrix: { signature: 'confusion_matrix(actual, predicted)', expression: 'confusion_matrix([1, 0, 1, 1], [1, 0, 0, 1])', descriptionEn: 'Builds a matrix with rows=actual classes and columns=predicted classes.', descriptionAr: 'مصفوفة الالتباس؛ الصفوف للفئات الفعلية والأعمدة للفئات المتوقعة.', args: 'actual, predicted: equal-length numeric class labels.', notes: 'Labels are sorted ascending; rows represent actual classes and columns represent predicted classes.' },
  accuracy: { signature: 'accuracy(actual, predicted)', expression: 'accuracy([1, 0, 1, 1], [1, 0, 0, 1])', descriptionEn: 'Fraction of matching labels.', descriptionAr: 'نسبة التنبؤات الصحيحة من إجمالي التنبؤات.', args: 'actual, predicted: equal-length label lists.' },
  precision: { signature: 'precision(actual, predicted, positive = 1)', expression: 'precision([1, 0, 1, 1], [1, 0, 0, 1])', descriptionEn: 'Positive predictive value for the selected positive class.', descriptionAr: 'دقة الفئة الموجبة المحددة.', args: 'actual, predicted: equal-length labels; positive: class label, default 1.' },
  recall: { signature: 'recall(actual, predicted, positive = 1)', expression: 'recall([1, 0, 1, 1], [1, 0, 0, 1])', descriptionEn: 'True positive rate for the selected positive class.', descriptionAr: 'الاستدعاء أو الحساسية للفئة الموجبة.', args: 'actual, predicted: equal-length labels; positive: class label, default 1.' },
  f1: { signature: 'f1(actual, predicted, positive = 1)', expression: 'f1([1, 0, 1, 1], [1, 0, 0, 1])', descriptionEn: 'Harmonic mean of precision and recall.', descriptionAr: 'المتوسط التوافقي للدقة والاستدعاء.', args: 'actual, predicted: equal-length labels; positive: class label, default 1.' },
  linear_fit: { signature: 'linear_fit(x, y)', expression: 'linear_fit([1, 2, 3], [2, 4, 5])', descriptionEn: 'Fits y = slope*x + intercept by ordinary least squares.', descriptionAr: 'تلائم خطًا مستقيمًا بطريقة المربعات الصغرى.', args: 'x and y: equal-length numeric lists with at least two observations.' },
  ridge_fit: { signature: 'ridge_fit(x, y, lambda = 1)', expression: 'ridge_fit([1, 2, 3], [2, 4, 5], 0.5)', descriptionEn: 'Fits a regularized line using the supplied ridge penalty.', descriptionAr: 'انحدار خطي مع عقوبة Ridge.', args: 'x and y: equal-length lists; lambda: non-negative penalty, default 1.' },
  ols_summary: { signature: 'ols_summary(x, y)', expression: 'ols_summary([1, 2, 3, 4], [2, 4, 5, 8])', descriptionEn: 'Returns OLS fit statistics and slope diagnostics.', descriptionAr: 'ملخص إحصائي لانحدار المربعات الصغرى.', args: 'x and y: equal-length lists; at least three observations are needed for finite residual degrees of freedom.' },
  kmeans: { signature: 'kmeans(points, k, iterations = 100, seed = 1)', expression: 'kmeans([[0, 0], [0, 1], [9, 9], [9, 10]], 2, 20, 7)', descriptionEn: 'Partitions numeric points into k clusters using deterministic seeded k-means++ initialization.', descriptionAr: 'تجميع نقاط رقمية باستخدام K-Means++ وبذرة قابلة للتكرار.', args: 'points: list of scalar values or rectangular point rows; k: integer 1..number of points; iterations default 100; seed default 1.' },
  training_trace: { signature: 'training_trace(x, y, lr = 0.01, epochs = 100)', expression: 'training_trace([1, 2, 3], [2, 4, 6], 0.05, 8)', descriptionEn: 'Runs gradient descent for a simple y=w*x+b line and returns epoch/loss traces and final parameters.', descriptionAr: 'تتبع تدريب انحدار خطي بسيط بالمشتقات التدريجية؛ ليست مدرب شبكة عصبية عامة.', args: 'x and y: equal-length lists; lr: learning rate default 0.01; epochs default 100.', notes: 'loss_curve is an alias of this function. It returns a trace, not a general neural-network trainer.' },
  loss_curve: { signature: 'loss_curve(x, y, lr = 0.01, epochs = 100)', expression: 'loss_curve([1, 2, 3], [2, 4, 6], 0.05, 8)', descriptionEn: 'Alias of training_trace: records epoch/loss values for simple linear regression training.', descriptionAr: 'اسم بديل للدالة training_trace.', args: 'Same arguments and result as training_trace.', notes: 'This is an alias; it does not implement neural-network training.' },
  zscore: { signature: 'zscore(values)', expression: 'zscore([10, 20, 30])', descriptionEn: 'Alias for standardize.', descriptionAr: 'اسم بديل لتوحيد البيانات.', args: 'values: numeric list with non-zero population standard deviation.' },
  covariance: { signature: 'covariance(x, y)', expression: 'covariance([1, 2, 3], [2, 4, 6])', descriptionEn: 'Sample covariance; denominator is n−1.', descriptionAr: 'التغاير العيني ويستخدم المقام n−1.', args: 'x and y: equal-length numeric lists with at least two observations.', expected: 'For perfectly proportional [1,2,3] and [2,4,6], sample covariance is 2.' },
  corr: { signature: 'corr(x, y)', expression: 'corr([1, 2, 3], [2, 4, 6])', descriptionEn: 'Pearson correlation from sample covariance and sample standard deviations.', descriptionAr: 'معامل ارتباط بيرسون.', args: 'x and y: equal-length lists with at least two observations and non-zero variance.', expected: '1 for the shown perfectly increasing pair.' },
  percentile: { signature: 'percentile(values, p)', expression: 'percentile([10, 20, 30, 40], 50)', descriptionEn: 'Percentile with linear interpolation; p is on a 0..100 scale.', descriptionAr: 'النسبة المئوية مع الاستيفاء الخطي؛ p بين 0 و100.', args: 'values: numeric list; p: percentile from 0 to 100.' },
  moving_avg: { signature: 'moving_avg(values, window)', expression: 'moving_avg([2, 4, 6, 8, 10], 3)', descriptionEn: 'Trailing simple moving averages for each complete window.', descriptionAr: 'المتوسط المتحرك البسيط للنوافذ المكتملة.', args: 'values: numeric list; window: integer between 1 and list length.' },
  ewma: { signature: 'ewma(values, alpha = 0.3)', expression: 'ewma([10, 12, 11, 15], 0.4)', descriptionEn: 'Exponentially weighted moving average initialized from the first observation.', descriptionAr: 'المتوسط المتحرك الأسي يبدأ من أول قيمة.', args: 'values: numeric list; alpha in (0,1], default 0.3.' },
  dropna: { signature: 'dropna(values)', expression: 'dropna([1, null, 3])', descriptionEn: 'Removes null/missing values from a numeric list.', descriptionAr: 'تحذف القيم المفقودة من القائمة العددية.', args: 'values: list; null-like items are treated as missing.' },
  fillna: { signature: 'fillna(values, how = "mean")', expression: 'fillna([1, null, 3], "mean")', descriptionEn: 'Replaces missing values using a supported strategy.', descriptionAr: 'تملأ القيم المفقودة باستراتيجية مدعومة.', args: 'values: list; how: supported strategy, default "mean".' },
  pdf: { signature: 'pdf(distribution, x, a?, b?)', expression: 'pdf("normal", 0, 0, 1)', descriptionEn: 'Probability density/mass for normal, uniform, exponential, or Poisson distribution.', descriptionAr: 'دالة الكثافة أو الكتلة للتوزيعات المدعومة.', args: 'distribution: normal|uniform|exponential|poisson; x: point; a,b: distribution parameters (normal mean/sigma; uniform low/high; exponential/Poisson rate).' },
  cdf: { signature: 'cdf(distribution, x, a?, b?)', expression: 'cdf("normal", 0, 0, 1)', descriptionEn: 'Cumulative distribution function for normal, uniform, exponential, or Poisson distribution.', descriptionAr: 'دالة التوزيع التراكمي للتوزيعات المدعومة.', args: 'Same names and parameter meanings as pdf().' },
  pv: { signature: 'pv(rate, nper, pmt, fv = 0)', expression: 'pv(0.05, 12, -100, 0)', descriptionEn: 'Present value using spreadsheet cash-flow signs.', descriptionAr: 'القيمة الحالية وفق إشارة التدفقات النقدية الشائعة في الجداول.', args: 'rate: per-period rate; nper: number of periods; pmt: payment per period; fv default 0.', notes: 'Cash outflows are negative. The helper is educational, not accounting advice.' },
  fv: { signature: 'fv(rate, nper, pmt, pv = 0)', expression: 'fv(0.05, 12, -100, 0)', descriptionEn: 'Future value using spreadsheet cash-flow signs.', descriptionAr: 'القيمة المستقبلية وفق إشارة التدفقات النقدية في الجداول.', args: 'rate, nper, pmt; pv default 0.', notes: 'Cash outflows are negative. Educational calculation only.' },
  npv: { signature: 'npv(rate, cashFlows)', expression: 'npv(0.1, [-100, 60, 60])', descriptionEn: 'Discounts cash flows where the first flow is at t=0.', descriptionAr: 'صافي القيمة الحالية؛ التدفق الأول عند الزمن صفر.', args: 'rate: discount rate; cashFlows: ordered numeric list.', notes: 'The first cash flow is discounted at t=0 (not t=1); the initial investment is normally the first list value.' },
  irr: { signature: 'irr(cashFlows)', expression: 'irr([-100, 60, 60])', descriptionEn: 'Finds a rate that makes the time-zero NPV of the listed flows approximately zero.', descriptionAr: 'تبحث عن معدل يجعل صافي القيمة الحالية للتدفقات صفرًا تقريبًا.', args: 'cashFlows: list with at least one negative and one positive value; a solution may not exist.' },
  pmt: { signature: 'pmt(rate, nper, pv, fv = 0)', expression: 'pmt(0.05, 12, 1000, 0)', descriptionEn: 'Periodic payment using spreadsheet cash-flow signs.', descriptionAr: 'الدفعة الدورية وفق اصطلاح الإشارات في الجداول.', args: 'rate, nper, pv; fv default 0; nper cannot be zero.' },
  cagr: { signature: 'cagr(begin, end, years)', expression: 'cagr(100, 150, 3)', descriptionEn: 'Compound annual growth rate.', descriptionAr: 'معدل النمو السنوي المركب.', args: 'begin and years must be positive; end is the final amount.' },
  annuity: { signature: 'annuity(payment, rate, n)', expression: 'annuity(100, 0.05, 12)', descriptionEn: 'Present value of an ordinary annuity.', descriptionAr: 'القيمة الحالية لمعاش/دفعات عادية.', args: 'payment, periodic rate, number of payments.' },
  elasticity: { signature: 'elasticity(q1, q2, p1, p2)', expression: 'elasticity(100, 120, 10, 9)', descriptionEn: 'Midpoint/arc price elasticity of demand.', descriptionAr: 'مرونة الطلب السعرية بطريقة نقطة المنتصف.', args: 'q1,q2: quantities; p1,p2: corresponding prices; midpoint sums must not be zero.' },
  roi: { signature: 'roi(gain, cost)', expression: 'roi(150, 100)', descriptionEn: 'Return on investment as a ratio, not a percentage.', descriptionAr: 'العائد على الاستثمار كنسبة عشرية.', args: 'gain: final value/return amount; cost: initial cost, non-zero.' },
  break_even: { signature: 'break_even(fixedCost, price, variableCost)', expression: 'break_even(1000, 50, 30)', descriptionEn: 'Units needed to cover fixed cost at a contribution margin per unit.', descriptionAr: 'عدد الوحدات اللازم لتغطية التكلفة الثابتة.', args: 'fixed cost; unit price must exceed unit variable cost.' },
  CPI_index: { signature: 'CPI_index(currentBasketCost, baseBasketCost)', expression: 'CPI_index(125, 100)', descriptionEn: 'Consumer price index relative to a base basket.', descriptionAr: 'مؤشر أسعار المستهلك مقارنة بسلة الأساس.', args: 'current and base basket costs; base cannot be zero.' },
  gini: { signature: 'gini(values)', expression: 'gini([10, 20, 30, 40])', descriptionEn: 'Gini coefficient for non-negative values.', descriptionAr: 'معامل جيني لقيم غير سالبة.', args: 'values: non-negative numeric list with positive total.' },
  lorenz_points: { signature: 'lorenz_points(values)', expression: 'lorenz_points([10, 20, 30, 40])', descriptionEn: 'Returns cumulative population and income shares for a Lorenz curve.', descriptionAr: 'يعيد حصص السكان والدخل التراكمية لمنحنى لورنز.', args: 'values: non-negative numeric list with positive total.' },
  len: { signature: 'len(value)', expression: 'len("مرحبا Math Studio 👋")', descriptionEn: 'Length of a list or number of Unicode code points in a string.', descriptionAr: 'طول القائمة أو عدد نقاط Unicode النصية.', args: 'value: list or string; string length iterates Unicode code points, not UTF-16 units.' },
  lower: { signature: 'lower(text)', expression: 'lower("Math Studio")', descriptionEn: 'Converts text to lowercase using JavaScript Unicode casing.', descriptionAr: 'تحويل الأحرف إلى صغيرة وفق قواعد Unicode.', args: 'text: any value converted to a string.' },
  upper: { signature: 'upper(text)', expression: 'upper("Math Studio")', descriptionEn: 'Converts text to uppercase using JavaScript Unicode casing.', descriptionAr: 'تحويل الأحرف إلى كبيرة وفق قواعد Unicode.', args: 'text: any value converted to a string.' },
  trim: { signature: 'trim(text)', expression: 'trim("  مرحبا  ")', descriptionEn: 'Removes whitespace at both ends.', descriptionAr: 'تحذف الفراغات من بداية النص ونهايته.', args: 'text: string-like value.' },
  split: { signature: 'split(text, separator = " ")', expression: 'split("red,green,blue", ",")', descriptionEn: 'Splits a string by a literal separator.', descriptionAr: 'تقسم النص باستخدام فاصل حرفي.', args: 'text; separator defaults to a space.' },
  join: { signature: 'join(list, separator = "")', expression: 'join(["Math", "Studio"], " ")', descriptionEn: 'Joins list values into a string.', descriptionAr: 'تجمع عناصر القائمة في نص واحد.', args: 'list: array; separator defaults to empty string.' },
  substr: { signature: 'substr(text, start, length?)', expression: 'substr("أهلاً بالعالم", 0, 4)', descriptionEn: 'Slices by Unicode code points, with zero-based start index.', descriptionAr: 'تقتطع نصًا باستخدام فهرس يبدأ من الصفر ونقاط Unicode.', args: 'text; start: zero-based integer; length optional.' },
  replace: { signature: 'replace(text, search, replacement)', expression: 'replace("Math Studio", "Studio", "Lab")', descriptionEn: 'Replaces all literal occurrences of search text.', descriptionAr: 'تستبدل جميع مرات ظهور النص الحرفي.', args: 'text, search substring, replacement string.' },
  contains: { signature: 'contains(text, part)', expression: 'contains("Math Studio", "Studio")', descriptionEn: 'Tests whether a string contains a substring.', descriptionAr: 'تفحص احتواء النص على جزء آخر.', args: 'text and substring.' },
  starts_with: { signature: 'starts_with(text, prefix)', expression: 'starts_with("Math Studio", "Math")', descriptionEn: 'Tests a string prefix.', descriptionAr: 'تفحص بداية النص.', args: 'text and prefix.' },
  ends_with: { signature: 'ends_with(text, suffix)', expression: 'ends_with("Math Studio", "Studio")', descriptionEn: 'Tests a string suffix.', descriptionAr: 'تفحص نهاية النص.', args: 'text and suffix.' },
  regex_match: { signature: 'regex_match(text, pattern, flags = "")', expression: 'regex_match("Math Studio 16", "^Math.*16$", "i")', descriptionEn: 'Tests a regular expression pattern.', descriptionAr: 'تفحص النص باستخدام تعبير نمطي.', args: 'text, JavaScript regular-expression pattern, optional flags.' },
  tokenize: { signature: 'tokenize(text)', expression: 'tokenize("Math Studio — الرياضيات 2026")', descriptionEn: 'Unicode-aware tokenization over letters and numbers.', descriptionAr: 'تجزئة نصية تراعي حروف وأرقام Unicode بما فيها العربية.', args: 'text; returns lowercase tokens separated by non-letter/non-number characters.' },
  word_freq: { signature: 'word_freq(text)', expression: 'word_freq("math math studio رياضيات")', descriptionEn: 'Counts tokens from the Unicode-aware tokenizer.', descriptionAr: 'تحسب تكرار الكلمات بعد التجزئة.', args: 'text; returns a word-frequency object.' },
  tfidf_vec: { signature: 'tfidf_vec(documents)', expression: 'tfidf_vec(["math algebra", "math geometry"])', descriptionEn: 'Builds term-frequency/inverse-document-frequency vectors for a document list.', descriptionAr: 'تنشئ متجهات TF-IDF لمجموعة مستندات.', args: 'documents: list of strings.' },
  caesar_encrypt: { signature: 'caesar_encrypt(text, shift)', expression: 'caesar_encrypt("HELLO", 3)', descriptionEn: 'Educational Caesar shift over ASCII English letters.', descriptionAr: 'تشفير قيصر تعليمي لحروف الإنجليزية ASCII.', args: 'text; integer shift.' },
  caesar_decrypt: { signature: 'caesar_decrypt(text, shift)', expression: 'caesar_decrypt("KHOOR", 3)', descriptionEn: 'Reverses an educational Caesar shift.', descriptionAr: 'فك تشفير قيصر التعليمي.', args: 'ciphertext; same integer shift used for encryption.' },
  vigenere_encrypt: { signature: 'vigenere_encrypt(text, key)', expression: 'vigenere_encrypt("ATTACKATDAWN", "LEMON")', descriptionEn: 'Educational Vigenere polyalphabetic substitution.', descriptionAr: 'تشفير فيجينير تعليمي.', args: 'text; non-empty English-letter key.' },
  vigenere_decrypt: { signature: 'vigenere_decrypt(text, key)', expression: 'vigenere_decrypt("LXFOPVEFRNHR", "LEMON")', descriptionEn: 'Reverses an educational Vigenere cipher.', descriptionAr: 'فك تشفير فيجينير التعليمي.', args: 'ciphertext; same key.' },
  affine_encrypt: { signature: 'affine_encrypt(text, a, b)', expression: 'affine_encrypt("HELLO", 5, 8)', descriptionEn: 'Educational affine substitution; a must be invertible modulo 26.', descriptionAr: 'تشفير أفيني تعليمي ويتطلب أن يكون a قابلاً للعكس بترديد 26.', args: 'text; a coprime to 26; shift b.' },
  affine_decrypt: { signature: 'affine_decrypt(text, a, b)', expression: 'affine_decrypt("RCLLA", 5, 8)', descriptionEn: 'Decrypts an affine substitution.', descriptionAr: 'فك التشفير الأفيني التعليمي.', args: 'ciphertext; same valid a and b.' },
  xor_cipher: { signature: 'xor_cipher(text, key)', expression: 'xor_cipher("hello", "key")', descriptionEn: 'XOR demonstration that returns UTF-8 ciphertext encoded as hex.', descriptionAr: 'توضيح XOR يعيد النص المشفر بصيغة Hex.', args: 'text and key strings.' },
  xor_decipher: { signature: 'xor_decipher(hexCiphertext, key)', expression: 'xor_decipher(xor_cipher("hello", "key"), "key")', descriptionEn: 'Reverses xor_cipher from its hex output.', descriptionAr: 'يفك ناتج xor_cipher باستخدام المفتاح نفسه.', args: 'hex ciphertext produced by xor_cipher; key string.' },
  rail_fence_encrypt: { signature: 'rail_fence_encrypt(text, rails)', expression: 'rail_fence_encrypt("WEAREDISCOVERED", 3)', descriptionEn: 'Educational rail-fence transposition cipher.', descriptionAr: 'تشفير سياج السكك التعليمي.', args: 'text; integer rail count.' },
  rail_fence_decrypt: { signature: 'rail_fence_decrypt(ciphertext, rails)', expression: 'rail_fence_decrypt(rail_fence_encrypt("WEAREDISCOVERED", 3), 3)', descriptionEn: 'Decrypts rail-fence output.', descriptionAr: 'يفك تشفير سياج السكك.', args: 'ciphertext; same rail count.' },
  base64_encode: { signature: 'base64_encode(text)', expression: 'base64_encode("Math Studio")', descriptionEn: 'Encodes UTF-8 text as Base64.', descriptionAr: 'ترميز النص UTF-8 بصيغة Base64.', args: 'text.' },
  base64_decode: { signature: 'base64_decode(base64Text)', expression: 'base64_decode(base64_encode("مرحبا"))', descriptionEn: 'Decodes Base64 UTF-8 text.', descriptionAr: 'يفك ترميز Base64 إلى UTF-8.', args: 'valid Base64 string.' },
  hex_encode: { signature: 'hex_encode(text)', expression: 'hex_encode("مرحبا")', descriptionEn: 'Encodes UTF-8 bytes as lowercase hex.', descriptionAr: 'يرمز بايتات UTF-8 إلى Hex.', args: 'text.' },
  hex_decode: { signature: 'hex_decode(hexText)', expression: 'hex_decode(hex_encode("مرحبا"))', descriptionEn: 'Decodes UTF-8 hex bytes.', descriptionAr: 'يفك ترميز Hex إلى UTF-8.', args: 'even-length valid hex string.' },
  sha256: { signature: 'sha256(text)', expression: 'sha256("Math Studio")', descriptionEn: 'Returns a SHA-256 digest in hexadecimal.', descriptionAr: 'يعيد بصمة SHA-256 بصيغة Hex.', args: 'text.' },
  sha512: { signature: 'sha512(text)', expression: 'sha512("Math Studio")', descriptionEn: 'Returns a SHA-512 digest in hexadecimal.', descriptionAr: 'يعيد بصمة SHA-512 بصيغة Hex.', args: 'text.' },
  hmac_sha256: { signature: 'hmac_sha256(key, message)', expression: 'hmac_sha256("class-key", "message")', descriptionEn: 'Computes HMAC-SHA-256.', descriptionAr: 'يحسب HMAC باستخدام SHA-256.', args: 'key and message strings.' },
  blake3: { signature: 'blake3(text)', expression: 'blake3("Math Studio")', descriptionEn: 'Returns a BLAKE3 digest in hexadecimal.', descriptionAr: 'يعيد بصمة BLAKE3 بصيغة Hex.', args: 'text.' },
  mod_pow: { signature: 'mod_pow(base, exponent, modulus)', expression: 'mod_pow(7, 128, 13)', descriptionEn: 'Computes modular exponentiation using integer arithmetic.', descriptionAr: 'يحسب الأس بترديد باستخدام أعداد صحيحة.', args: 'integer base; non-negative integer exponent; positive integer modulus.' },
  mod_inverse: { signature: 'mod_inverse(a, modulus)', expression: 'mod_inverse(7, 26)', descriptionEn: 'Finds a modular inverse when it exists.', descriptionAr: 'يحسب المعكوس الضربي بترديد إذا كان موجودًا.', args: 'integers a and modulus; gcd(a, modulus) must be 1.' },
  rsa_keygen_demo: { signature: 'rsa_keygen_demo(p, q, e?)', expression: 'rsa_keygen_demo(61, 53, 17)', descriptionEn: 'Creates a tiny textbook RSA demonstration key from distinct small primes.', descriptionAr: 'ينشئ مفتاح RSA تعليميًا صغيرًا من عددين أوليين مختلفين.', args: 'p and q: distinct small primes; e optional and coprime to phi.', notes: 'Toy RSA only. Not production secure; real RSA needs modern 2048-bit or stronger implementation.' },
  rsa_encrypt_demo: { signature: 'rsa_encrypt_demo(message, e, n)', expression: 'rsa_encrypt_demo(65, 17, 3233)', descriptionEn: 'Encrypts a small integer with textbook RSA modular exponentiation.', descriptionAr: 'يشفر عددًا صغيرًا باستخدام RSA التعليمي.', args: 'message integer 0 <= m < n; public exponent e; modulus n.', notes: 'Educational toy only; no padding and not production-secure.' },
  rsa_decrypt_demo: { signature: 'rsa_decrypt_demo(ciphertext, d, n)', expression: 'rsa_decrypt_demo(2790, 2753, 3233)', descriptionEn: 'Decrypts a toy RSA integer.', descriptionAr: 'يفك تشفير عدد RSA التعليمي.', args: 'ciphertext; private exponent d; modulus n.', notes: 'Educational toy only.' },
  aes_gcm_encrypt: { signature: 'aes_gcm_encrypt(text, passphrase, nonceHex?)', expression: 'demoCipher = aes_gcm_encrypt("hello", "classroom passphrase")', descriptionEn: 'Worksheet AES-GCM demonstration with a key derived as SHA-256(passphrase).', descriptionAr: 'تجربة AES-GCM في ورقة العمل مع اشتقاق المفتاح من SHA-256 لكلمة المرور.', args: 'text; passphrase; optional 12-byte nonce encoded as 24 hex characters.', notes: 'When nonce is omitted it is deterministically derived from key and message for repeatable classroom output. The key is SHA-256(passphrase); this is not a production nonce strategy or password KDF.' },
  aes_gcm_decrypt: { signature: 'aes_gcm_decrypt(hexCiphertext, passphrase)', expression: 'aes_gcm_decrypt(aes_gcm_encrypt("hello", "classroom passphrase"), "classroom passphrase")', descriptionEn: 'Authenticates and decrypts the worksheet AES-GCM demo output.', descriptionAr: 'يتحقق من سلامة ويفك ناتج AES-GCM التجريبي.', args: 'hex output from aes_gcm_encrypt; same passphrase.', notes: 'Worksheet demo is separate from Data Lab Web Crypto AES-256-GCM/RSA-OAEP UI workflows.' },
  to_csv: { signature: 'to_csv(rows, delimiter = ",", bom = false)', expression: 'to_csv([["name", "score"], ["Ali", 90]], ",", true)', descriptionEn: 'Writes CSV with RFC-style quote escaping, CRLF endings and optional UTF-8 BOM.', descriptionAr: 'يصدر CSV مع تهريب علامات الاقتباس ونهايات CRLF وBOM اختياري.', args: 'rows: 2D list; delimiter default comma; bom optional boolean.' },
  parse_csv: { signature: 'parse_csv(text, delimiter = ",")', expression: 'parse_csv("name,score\\r\\n\\\"Ali, Jr.\\\",90")', descriptionEn: 'Parses quoted CSV fields, escaped quotes, CR/LF line endings and empty cells.', descriptionAr: 'يحلل حقول CSV المقتبسة والاقتباسات المضاعفة ونهايات الأسطر والخلايا الفارغة.', args: 'text; delimiter defaults to comma.', notes: 'The parser strips a UTF-8 BOM at the start. Numeric-looking non-empty fields become numbers; blank cells remain empty strings.' },
  crop: { signature: 'crop(matrix, top, left, height, width)', expression: 'crop([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]], 1, 1, 2, 2)', descriptionEn: 'Extracts a rectangular submatrix using zero-based row and column offsets.', descriptionAr: 'تقتطع مصفوفة فرعية بإزاحات صف وعمود تبدأ من الصفر.', args: 'rectangular matrix; top and left are zero-based; height and width must fit inside the matrix.', expected: '[[6, 7], [10, 11]].' },
  resize: { signature: 'resize(matrix, height, width)', expression: 'resize([[1, 2, 3], [4, 5, 6]], 3, 5)', descriptionEn: 'Bilinearly resizes a rectangular matrix to the requested output dimensions.', descriptionAr: 'تغير أبعاد مصفوفة مستطيلة باستخدام استيفاء ثنائي خطي.', args: 'rectangular matrix; output height and width are positive integers.', notes: 'Output is exactly height × width; the sample produces 3×5.' },
  flip: { signature: 'flip(matrix, direction = "h")', expression: 'flip([[1, 2, 3], [4, 5, 6]], "h")', descriptionEn: 'Flips a rectangular matrix horizontally or vertically.', descriptionAr: 'تعكس المصفوفة أفقيًا أو عموديًا.', args: 'rectangular matrix; direction h/horizontal (default) or v/vertical.' },
  threshold: { signature: 'threshold(matrix, threshold, high = 255)', expression: 'threshold([[0, 80], [160, 255]], 128)', descriptionEn: 'Maps each matrix value below threshold to 0 and values at/above it to high.', descriptionAr: 'تحول القيم الأقل من العتبة إلى صفر وما فوقها إلى القيمة العليا.', args: 'rectangular numeric matrix; threshold; high default 255.' },
  normalize_matrix: { signature: 'normalize_matrix(matrix, low = 0, high = 1)', expression: 'normalize_matrix([[0, 5], [10, 15]], 0, 1)', descriptionEn: 'Min-max normalizes a rectangular matrix into the requested range.', descriptionAr: 'تطبع المصفوفة إلى المجال المحدد بطريقة Min-Max.', args: 'rectangular matrix with non-constant values; low default 0, high default 1.' },
  convolution2d: { signature: 'convolution2d(matrix, kernel)', expression: 'convolution2d([[1, 2, 3], [4, 5, 6], [7, 8, 9]], [[0, 1, 0], [1, -4, 1], [0, 1, 0]])', descriptionEn: 'Same-size 2D cross-correlation with zero padding.', descriptionAr: 'ارتباط ثنائي الأبعاد بحجم الإدخال مع حشو صفري.', args: 'rectangular matrix and rectangular kernel; output keeps matrix dimensions.', notes: 'Despite its name, the implementation multiplies the kernel without reversing it (cross-correlation). Out-of-bounds samples are zero.' },
  edge_sobel: { signature: 'edge_sobel(matrix)', expression: 'edge_sobel([[0, 0, 0], [0, 255, 255], [0, 255, 255]])', descriptionEn: 'Computes Sobel x/y responses and combines their magnitudes.', descriptionAr: 'تحسب استجابتي Sobel في الاتجاهين وتجمع مقدار التدرج.', args: 'rectangular numeric matrix; output keeps the same dimensions.' },
  histogram: { signature: 'histogram(values, bins = 10)', expression: 'histogram([0, 1, 2, 3, 4, 5], 3)', descriptionEn: 'Builds counts and edges over the range of the supplied data.', descriptionAr: 'تنشئ حدود الفئات وعدد القيم لكل فئة ضمن مجال البيانات الفعلي.', args: 'numeric list; bins positive integer, default 10.', notes: 'It does not impose a fixed 0..255 clamp.' },
};

type CoreFunctionTuple = [string, string, string, string, string, string, LearningSupportStatus?];
const CORE_FUNCTIONS: Array<{ name: string; group: string; signature: string; expression: string; descEn: string; descAr: string; status?: LearningSupportStatus; notes?: string }> = ([
  ['sum','Statistics and Descriptive Analysis','sum(values) or sum(term, variable, start, end)','sum([10, 20, 30])','Sum values or an inclusive indexed series.','مجموع القيم أو متسلسلة بفهرس شامل.'],
  ['prod','Statistics and Descriptive Analysis','prod(values) or prod(term, variable, start, end)','prod(k, k, 1, 5)','Product of values or an inclusive indexed series.','جداء القيم أو متسلسلة بفهرس شامل.'],
  ['product','Statistics and Descriptive Analysis','product(values)','product([2, 3, 4])','Alias of product reduction.','اسم بديل لحاصل ضرب العناصر.'],
  ['mean','Statistics and Descriptive Analysis','mean(values)','mean([2, 4, 6, 8])','Arithmetic mean.','المتوسط الحسابي.'],
  ['average','Statistics and Descriptive Analysis','average(values)','average([2, 4, 6])','Alias for arithmetic mean.','اسم بديل للمتوسط.'],
  ['avg','Statistics and Descriptive Analysis','avg(values)','avg([2, 4, 6])','Alias for arithmetic mean.','اسم بديل للمتوسط.'],
  ['median','Statistics and Descriptive Analysis','median(values)','median([1, 3, 5, 7, 9])','Middle value of ordered data.','وسيط البيانات بعد ترتيبها.'],
  ['mode','Statistics and Descriptive Analysis','mode(values)','mode([1, 2, 2, 3])','Most frequent value(s).','القيمة أو القيم الأكثر تكرارًا.'],
  ['variance','Statistics and Descriptive Analysis','variance(values)','variance([2, 4, 6, 8])','Population variance in the evaluator scope.','التباين السكاني في نطاق المقيم.'],
  ['std','Statistics and Descriptive Analysis','std(values)','std([2, 4, 6, 8])','Population standard deviation in the evaluator scope.','الانحراف المعياري السكاني في نطاق المقيم.'],
  ['stddev','Statistics and Descriptive Analysis','stddev(values)','stddev([2, 4, 6, 8])','Alias for population standard deviation.','اسم بديل للانحراف المعياري السكاني.'],
  ['quantile','Statistics and Descriptive Analysis','quantile(values, p)','quantile([10, 20, 30, 40], 0.5)','Quantile where p is a probability in [0,1], with linear interpolation.','القيمة الكمية حيث p احتمال بين 0 و1 مع استيفاء خطي.'],
  ['cumsum','Statistics and Descriptive Analysis','cumsum(values)','cumsum([2, 3, 5])','Cumulative sum.','المجموع التراكمي.'],
  ['min','Arithmetic and Number Theory','min(values)','min([4, 2, 9, 1])','Smallest value.','أصغر قيمة.'],
  ['max','Arithmetic and Number Theory','max(values)','max([4, 2, 9, 1])','Largest value.','أكبر قيمة.'],
  ['mod','Arithmetic and Number Theory','mod(dividend, divisor)','mod(127, 5)','Remainder after division.','باقي القسمة.'],
  ['sqrt','Powers Roots and Absolute Values','sqrt(x)','sqrt(144)','Principal square root.','الجذر التربيعي الرئيسي.'],
  ['cbrt','Powers Roots and Absolute Values','cbrt(x)','cbrt(27)','Real cube root.','الجذر التكعيبي الحقيقي.'],
  ['nroot','Powers Roots and Absolute Values','nroot(x, n)','nroot(32, 5)','Nth root helper.','الجذر النوني.'],
  ['root','Powers Roots and Absolute Values','root(x, n)','root(81, 4)','Alias for nth root.','اسم بديل للجذر النوني.'],
  ['abs','Powers Roots and Absolute Values','abs(x)','abs(-7)','Absolute value.','القيمة المطلقة.'],
  ['factorial','Arithmetic and Number Theory','factorial(n)','factorial(5)','Factorial of a non-negative integer.','مضروب عدد صحيح غير سالب.'],
  ['nCr','Arithmetic and Number Theory','nCr(n, r)','nCr(5, 2)','Combinations.','التوافيق.'],
  ['nPr','Arithmetic and Number Theory','nPr(n, r)','nPr(5, 2)','Permutations.','التباديل.'],
  ['gcd','Arithmetic and Number Theory','gcd(a, b)','gcd(24, 36)','Greatest common divisor.','القاسم المشترك الأكبر.'],
  ['lcm','Arithmetic and Number Theory','lcm(a, b)','lcm(12, 18)','Least common multiple.','المضاعف المشترك الأصغر.'],
  ['isPrime','Arithmetic and Number Theory','isPrime(n)','isPrime(97)','Primality test for integer n.','اختبار أولية العدد الصحيح.'],
  ['primeFactors','Arithmetic and Number Theory','primeFactors(n)','primeFactors(360)','Prime factorization.','التحليل إلى عوامل أولية.'],
  ['base','Arithmetic and Number Theory','base(value, targetBase, sourceBase?)','base(255, 16)','Base conversion helper.','تحويل النظام العددي.'],
  ['divmod','Arithmetic and Number Theory','divmod(a, b)','divmod(127, 5)','Integer quotient/remainder helper.','قسمة صحيحة مع الباقي.'],
  ['longdiv','Algebra Polynomial and Equation Solvers','longdiv(dividend, divisor)','longdiv(x^3 - 8, x - 2)','Long division for supported numeric/polynomial inputs.','القسمة المطولة للمدخلات المدعومة.'],
  ['factor','Algebra Polynomial and Equation Solvers','factor(expression)','factor(x^2 - 9)','Polynomial factorization.','تحليل كثيرات الحدود.'],
  ['expand','Algebra Polynomial and Equation Solvers','expand(expression)','expand((x + 3)^2)','Expands algebraic products.','فك حاصل ضرب العبارات الجبرية.'],
  ['simplify','Algebra Polynomial and Equation Solvers','simplify(expression)','simplify(2*x + 3*x - 4 + 1)','Simplifies a symbolic expression.','تبسيط تعبير رمزي.'],
  ['diff','Calculus Limits and Series','diff(expression, variable, order?)','diff(x^3 - 3*x, x, 2)','Symbolic derivative.','اشتقاق رمزي.'],
  ['integrate','Calculus Limits and Series','integrate(expression, variable[, lower, upper])','integrate(x^2, x, 0, 3)','Symbolic/definite integral where supported.','تكامل رمزي أو محدد ضمن القدرات المدعومة.'],
  ['lim','Calculus Limits and Series','lim(expression, variable, value)','lim((x^2 - 4)/(x - 2), x, 2)','Limit helper.','حساب النهاية.'],
  ['dsolve','Differential Equations','dsolve(equation, dependentVariable, independentVariable)','dsolve(diff(y, x) + 2*y = 0, y, x)','Only the documented first-order and selected second-order constant-coefficient cases are supported.','يدعم حالات محددة من المعادلات التفاضلية فقط.', 'partial/limited'],
  ['ln','Logarithms and Exponentials','ln(x)','ln(e^3)','Natural logarithm.','اللوغاريتم الطبيعي.'],
  ['log','Logarithms and Exponentials','log(x, base)','log(81, 3)','Logarithm with the selected base.','لوغاريتم بأساس محدد.'],
  ['log10','Logarithms and Exponentials','log10(x)','log10(1000)','Base-10 logarithm.','اللوغاريتم العشري.'],
  ['log2','Logarithms and Exponentials','log2(x)','log2(64)','Base-2 logarithm.','اللوغاريتم الثنائي.'],
  ['exp','Logarithms and Exponentials','exp(x)','exp(2)','Natural exponential.','الدالة الأسية الطبيعية.'],
  ['sin','Trigonometry and Hyperbolic Functions','sin(angle)','sin(30)','Sine; interprets plain numeric angles using the editor angle mode.','جيب الزاوية حسب نمط الزوايا في المحرر.'],
  ['cos','Trigonometry and Hyperbolic Functions','cos(angle)','cos(60)','Cosine; respects DEG/RAD/GRAD.','جيب التمام وفق DEG/RAD/GRAD.'],
  ['tan','Trigonometry and Hyperbolic Functions','tan(angle)','tan(45)','Tangent; respects DEG/RAD/GRAD.','الظل وفق DEG/RAD/GRAD.'],
  ['asin','Trigonometry and Hyperbolic Functions','asin(x)','asin(0.5)','Inverse sine; returns according to selected angle mode.','جيب عكسي وفق نمط الزاوية.'],
  ['acos','Trigonometry and Hyperbolic Functions','acos(x)','acos(0.5)','Inverse cosine.','جيب تمام عكسي.'],
  ['atan','Trigonometry and Hyperbolic Functions','atan(x)','atan(1)','Inverse tangent.','ظل عكسي.'],
  ['sinh','Trigonometry and Hyperbolic Functions','sinh(x)','sinh(1)','Hyperbolic sine.','جيب زائد.'],
  ['cosh','Trigonometry and Hyperbolic Functions','cosh(x)','cosh(1)','Hyperbolic cosine.','جيب تمام زائد.'],
  ['tanh','Trigonometry and Hyperbolic Functions','tanh(x)','tanh(1)','Hyperbolic tangent.','ظل زائد.'],
  ['det','Matrices Vectors and Linear Algebra','det(matrix)','det([[1, 2], [3, 4]])','Matrix determinant.','محدد المصفوفة.'],
  ['inv','Matrices Vectors and Linear Algebra','inv(matrix)','inv([[4, 7], [2, 6]])','Matrix inverse for a nonsingular square matrix.','معكوس مصفوفة مربعة غير منفردة.'],
  ['transpose','Matrices Vectors and Linear Algebra','transpose(matrix)','transpose([[1, 2, 3], [4, 5, 6]])','Matrix transpose.','منقول المصفوفة.'],
  ['dot','Matrices Vectors and Linear Algebra','dot(vectorA, vectorB)','dot([1, 2, 3], [4, 5, 6])','Vector dot product.','الضرب القياسي للمتجهات.'],
  ['cross','Matrices Vectors and Linear Algebra','cross(vectorA, vectorB)','cross([1, 0, 0], [0, 1, 0])','3D vector cross product.','الضرب الاتجاهي للمتجهات ثلاثية الأبعاد.'],
  ['sec','Trigonometry and Hyperbolic Functions','sec(angle)','sec(60)','Secant; plain numeric input follows DEG/RAD/GRAD angle mode.','قاطع الزاوية وفق نمط DEG/RAD/GRAD.'],
  ['csc','Trigonometry and Hyperbolic Functions','csc(angle)','csc(30)','Cosecant; plain numeric input follows DEG/RAD/GRAD angle mode.','قاطع التمام وفق نمط الزاوية.'],
  ['cot','Trigonometry and Hyperbolic Functions','cot(angle)','cot(45)','Cotangent; plain numeric input follows DEG/RAD/GRAD angle mode.','ظل التمام وفق نمط الزاوية.'],
  ['distance','Area Perimeter and Distance','distance(x1, y1, x2, y2)','distance(0, 0, 3, 4)','Euclidean distance between two 2D points.','المسافة الإقليدية بين نقطتين في المستوى.'],
  ['areaCircle','Area Perimeter and Distance','areaCircle(radius)','areaCircle(5)','Circle area helper πr².','مساحة الدائرة πr².'],
  ['areaTriangle','Area Perimeter and Distance','areaTriangle(base, height)','areaTriangle(6, 4)','Triangle area helper base×height/2.','مساحة المثلث نصف حاصل ضرب القاعدة بالارتفاع.'],
  ['areaRect','Area Perimeter and Distance','areaRect(width, height)','areaRect(5, 3)','Rectangle area helper.','مساحة المستطيل.'],
  ['areaTrapezoid','Area Perimeter and Distance','areaTrapezoid(a, b, height)','areaTrapezoid(4, 8, 3)','Trapezoid area helper with parallel sides a and b.','مساحة شبه المنحرف.'],
  ['volumeSphere','3D Solids and Vectors','volumeSphere(radius)','volumeSphere(3)','Sphere volume helper.','حجم الكرة.'],
  ['volumeCylinder','3D Solids and Vectors','volumeCylinder(radius, height)','volumeCylinder(2, 5)','Cylinder volume helper.','حجم الأسطوانة.'],
  ['volumeCone','3D Solids and Vectors','volumeCone(radius, height)','volumeCone(2, 6)','Cone volume helper.','حجم المخروط.'],
  ['volumeCube','3D Solids and Vectors','volumeCube(side)','volumeCube(3)','Cube volume helper.','حجم المكعب.'],
  ['volumeBox','3D Solids and Vectors','volumeBox(length, width, height)','volumeBox(4, 2, 3)','Rectangular box volume helper.','حجم متوازي المستطيلات.'],
  ['surfaceAreaSphere','3D Solids and Vectors','surfaceAreaSphere(radius)','surfaceAreaSphere(3)','Sphere surface area helper.','المساحة السطحية للكرة.'],
  ['tensor','Matrices Vectors and Linear Algebra','tensor(nestedArray)','tensor([[[1, 2], [3, 4]]])','Converts nested arrays into a Math.js multidimensional matrix.','تحول القوائم المتداخلة إلى مصفوفة متعددة الأبعاد.'],
  ['tensorGet','Matrices Vectors and Linear Algebra','tensorGet(value, [i, j, ...])','tensorGet([[[1, 2], [3, 4]]], [0, 1, 0])','Reads nested tensor coordinates using zero-based indices.','تقرأ إحداثيات الموتر بفهرسة تبدأ من الصفر.'],
  ['sequenceGet','Matrices Vectors and Linear Algebra','sequenceGet(sequence, oneBasedIndex)','sequenceGet([10, 20, 30], 1)','Reads a one-based mathematical sequence index.','تقرأ حدًا من متتالية بفهرسة تبدأ من الواحد.'],
  ['shape','Matrices Vectors and Linear Algebra','shape(matrixOrTensor)','shape([[1, 2, 3], [4, 5, 6]])','Returns the dimensions of a matrix/tensor.','تعيد أبعاد المصفوفة أو الموتر.'],
  ['rank','Matrices Vectors and Linear Algebra','rank(matrixOrTensor)','rank([[[1, 2], [3, 4]]])','Returns the number of dimensions of a matrix/tensor.','تعيد رتبة الموتر (عدد أبعاده).'],
  ['plot','Surfaces and 2D 3D Plots','plot expression, x = start..end','plot sin(x), x = -pi..pi','Plots a two-dimensional expression across the specified variable range.','يرسم تعبيرًا ثنائي الأبعاد ضمن مجال المتغير المحدد.'],
] as CoreFunctionTuple[]).map(([name, group, signature, expression, descEn, descAr, status]) => ({ name, group, signature, expression, descEn, descAr, status }));

const GEOMETRY_LESSONS: Array<{ name: string; signature: string; expression: string; description: string; args: string }> = [
  { name: 'point', signature: 'point(x, y[, label])', expression: 'point(2, 3, "P")', description: 'Draws a 2D point.', args: 'x and y coordinates; optional quoted label.' },
  { name: 'segment', signature: 'segment(x1, y1, x2, y2[, label])', expression: 'segment(-2, -1, 4, 3)', description: 'Draws a segment and reports displacement and length.', args: 'Two endpoint coordinates; optional label.' },
  { name: 'line', signature: 'line(x1, y1, x2, y2[, label])', expression: 'line(-2, 1, 3, 4)', description: 'Draws a line represented by two points.', args: 'Two point coordinates; optional label.' },
  { name: 'vector', signature: 'vector(x1, y1, x2, y2[, label])', expression: 'vector(0, 0, 3, 4)', description: 'Draws a 2D vector from its tail to head.', args: 'Start and end coordinates; optional label.' },
  { name: 'displacement', signature: 'displacement(x1, y1, x2, y2[, label])', expression: 'displacement(1, 1, 5, 4)', description: 'Draws a displacement vector and calculates its magnitude.', args: 'Initial and final coordinates; optional label.' },
  { name: 'circle', signature: 'circle(cx, cy, radius)', expression: 'circle(0, 0, 3)', description: 'Draws a 2D circle and reports area/circumference.', args: 'Center x, center y, radius.' },
  { name: 'rect', signature: 'rect(x, y, width, height)', expression: 'rect(-2, -1, 4, 3)', description: 'Draws a rectangle and computes area/perimeter.', args: 'Origin x/y and width/height.' },
  { name: 'triangle', signature: 'triangle(x1, y1, x2, y2, x3, y3)', expression: 'triangle(-3, -1, 3, -1, 0, 3)', description: 'Draws a triangle and computes area/perimeter.', args: 'Three ordered vertex coordinate pairs.' },
  { name: 'polygon', signature: 'polygon([x1,y1], [x2,y2], ...)', expression: 'polygon([0, 2], [2, 1], [1.5, -2], [-1.5, -2])', description: 'Draws a polygon and computes area/perimeter with the shoelace formula.', args: 'Three or more [x,y] point pairs.' },
  { name: 'cube3d', signature: 'cube3d(side)', expression: 'cube3d(3)', description: 'Draws a cube and reports volume/surface area.', args: 'Side length.' },
  { name: 'box3d', signature: 'box3d(width, height, depth)', expression: 'box3d(4, 2, 3)', description: 'Draws a rectangular prism.', args: 'Width, height, depth.' },
  { name: 'sphere3d', signature: 'sphere3d(radius)', expression: 'sphere3d(2.5)', description: 'Draws a sphere and reports volume/surface area.', args: 'Radius.' },
  { name: 'cylinder3d', signature: 'cylinder3d(radius, height)', expression: 'cylinder3d(2, 4)', description: 'Draws a cylinder.', args: 'Radius and height.' },
  { name: 'cone3d', signature: 'cone3d(radius, height)', expression: 'cone3d(2, 4)', description: 'Draws a cone.', args: 'Radius and height.' },
  { name: 'pyramid3d', signature: 'pyramid3d(baseSide, height)', expression: 'pyramid3d(3.5, 4)', description: 'Draws a square pyramid.', args: 'Base side length and height.' },
  { name: 'torus3d', signature: 'torus3d(majorRadius, minorRadius)', expression: 'torus3d(2.5, 0.8)', description: 'Draws a torus.', args: 'Major radius R and tube radius r.' },
  { name: 'vector3d', signature: 'vector3d(x, y, z[, label])', expression: 'vector3d(2, 3, 2)', description: 'Draws a 3D vector and reports its magnitude.', args: 'x, y, z components; optional label.' },
  { name: 'prism3d', signature: 'prism3d(depth, [x1,y1], [x2,y2], ...)', expression: 'prism3d(3, [0, 0], [2, 0], [1, 2])', description: 'Extrudes a 2D polygon into a prism.', args: 'Depth followed by three or more [x,y] pairs.' },
  { name: 'surface3d', signature: 'surface3d(expression[, min..max])', expression: 'surface3d(sin(sqrt(x^2 + y^2)), -6..6)', description: 'Renders a surface z=f(x,y) over a square domain.', args: 'Expression in x and y; optional numeric range.' },
];


interface ExtraLessonDefinition {
  name: string;
  group: string;
  signature: string;
  expression: string;
  descEn: string;
  descAr: string;
  sourceLocation: string;
  kind?: LearningItemKind;
  status?: LearningSupportStatus;
  note?: string;
}

const SYMBOLIC_COMMANDS: ExtraLessonDefinition[] = [
  { name: 'solve', group: 'Algebra Polynomial and Equation Solvers', signature: 'solve expression = 0 (standalone command)', expression: 'solve x^2 - 5*x + 6 = 0', descEn: 'Solves supported single-variable equations; unbound free variables remain unresolved rather than becoming numeric values.', descAr: 'تحل المعادلات المدعومة بمتغير واحد؛ تبقى المتغيرات الحرة غير المحلولة رمزية.', sourceLocation: 'src/engine/evaluate.ts#solveEquation' },
  { name: 'gauss', group: 'Algebra Polynomial and Equation Solvers', signature: 'gauss(A, b) or gauss(augmentedMatrix)', expression: 'gauss([[2, 1], [1, -1]], [5, 1])', descEn: 'Gaussian elimination for a linear system with rational entries.', descAr: 'الحذف الغاوسي لحل نظام خطي بمدخلات كسرية.', sourceLocation: 'src/engine/evaluate.ts#symbolicCall:gauss', note: 'Accepts gauss(A,b) or a single augmented matrix; irrational entries may be rejected by the rational solver.' },
  { name: 'partfrac', group: 'Algebra Polynomial and Equation Solvers', signature: 'partfrac(numerator, denominator[, variable])', expression: 'partfrac(1, x^2 - 1, x)', descEn: 'Partial-fraction decomposition for supported polynomial denominators.', descAr: 'تحليل كسر جبري إلى كسور جزئية للمقامات المدعومة.', sourceLocation: 'src/engine/evaluate.ts#symbolicCall:partfrac', note: 'The denominator must have degree at least one and factor reliably; otherwise a diagnostic is returned.' },
  { name: 'taylor', group: 'Calculus Limits and Series', signature: 'taylor(expression, variable, center, order)', expression: 'taylor(sin(x), x, 0, 5)', descEn: 'Taylor polynomial through the requested order at a finite center.', descAr: 'متعددة حدود تايلور حتى الرتبة المحددة حول نقطة مركزية.', sourceLocation: 'src/engine/evaluate.ts#symbolicCall:taylor', note: 'Order must be an integer from 0 through 20.' },
  { name: 'maclaurin', group: 'Calculus Limits and Series', signature: 'maclaurin(expression, variable, order)', expression: 'maclaurin(exp(x), x, 4)', descEn: 'Taylor series centered at zero.', descAr: 'متسلسلة تايلور حول الصفر.', sourceLocation: 'src/engine/evaluate.ts#symbolicCall:maclaurin', note: 'Order must be an integer from 0 through 20.' },
  { name: 'polygcd', group: 'Algebra Polynomial and Equation Solvers', signature: 'polygcd(p, q[, variable])', expression: 'polygcd(x^3 - x, x^2 - 1)', descEn: 'Greatest common polynomial divisor.', descAr: 'القاسم المشترك الأكبر لكثيرات الحدود.', sourceLocation: 'src/engine/evaluate.ts#symbolicCall:polygcd' },
  { name: 'polylcm', group: 'Algebra Polynomial and Equation Solvers', signature: 'polylcm(p, q[, variable])', expression: 'polylcm(x^2 - 1, x^2 - 4)', descEn: 'Least common polynomial multiple.', descAr: 'المضاعف المشترك الأصغر لكثيرات الحدود.', sourceLocation: 'src/engine/evaluate.ts#symbolicCall:polylcm' },
];

const CORE_CONSTANTS: ExtraLessonDefinition[] = [
  { name: 'g_0', group: 'Physical Constants and Units', signature: 'g_0 = 9.80665 m/s^2', expression: 'weight = 2 kg * g_0', descEn: 'Standard acceleration of gravity, 9.80665 m/s².', descAr: 'تسارع الجاذبية القياسي 9.80665 متر/ثانية².', sourceLocation: 'src/engine/evaluate.ts#PHYSICS_CONSTANTS.g_0', kind: 'constant' },
  { name: 'c_0', group: 'Physical Constants and Units', signature: 'c_0 = 299792458 m/s', expression: 'massEnergy = 0.001 kg * c_0^2', descEn: 'Speed of light in vacuum, exactly 299792458 m/s.', descAr: 'سرعة الضوء في الفراغ وقيمتها الدقيقة 299792458 متر/ثانية.', sourceLocation: 'src/engine/evaluate.ts#PHYSICS_CONSTANTS.c_0', kind: 'constant' },
  { name: 'h_p', group: 'Physical Constants and Units', signature: 'h_p = 6.62607015e-34 J*s', expression: 'photonEnergy = h_p * 5e14 Hz', descEn: 'Planck constant, 6.62607015×10⁻³⁴ J·s.', descAr: 'ثابت بلانك 6.62607015×10⁻³⁴ جول·ثانية.', sourceLocation: 'src/engine/evaluate.ts#PHYSICS_CONSTANTS.h_p', kind: 'constant' },
  { name: 'k_B', group: 'Physical Constants and Units', signature: 'k_B = 1.380649e-23 J/K', expression: 'thermalScale = k_B * 300 K', descEn: 'Boltzmann constant, 1.380649×10⁻²³ J/K.', descAr: 'ثابت بولتزمان 1.380649×10⁻²³ جول/كلفن.', sourceLocation: 'src/engine/evaluate.ts#PHYSICS_CONSTANTS.k_B', kind: 'constant' },
  { name: 'G_N', group: 'Physical Constants and Units', signature: 'G_N = 6.67430e-11 m^3/(kg*s^2)', expression: 'gravityForce = G_N * 5 kg * 10 kg / (2 m)^2', descEn: 'Newtonian gravitational constant, 6.67430×10⁻¹¹ m³/(kg·s²).', descAr: 'ثابت الجذب العام 6.67430×10⁻¹¹ متر³/(كغم·ثانية²).', sourceLocation: 'src/engine/evaluate.ts#PHYSICS_CONSTANTS.G_N', kind: 'constant' },
  { name: 'e_0', group: 'Physical Constants and Units', signature: 'e_0 = 1.602176634e-19 C', expression: 'charge = 3 * e_0', descEn: 'Elementary charge magnitude, 1.602176634×10⁻¹⁹ C.', descAr: 'مقدار الشحنة الأولية 1.602176634×10⁻¹⁹ كولوم.', sourceLocation: 'src/engine/evaluate.ts#PHYSICS_CONSTANTS.e_0', kind: 'constant' },
  { name: 'N_A', group: 'Physical Constants and Units', signature: 'N_A = 6.02214076e23 mol^-1', expression: 'particles = 0.5 mol * N_A', descEn: 'Avogadro constant, 6.02214076×10²³ mol⁻¹.', descAr: 'ثابت أفوجادرو 6.02214076×10²³ لكل مول.', sourceLocation: 'src/engine/evaluate.ts#PHYSICS_CONSTANTS.N_A', kind: 'constant' },
  { name: 'g', group: 'Physical Constants and Units', signature: 'g = 9.81 m/s^2', expression: 'weight = 5 kg * g', descEn: 'Convenience gravity approximation of 9.81 m/s².', descAr: 'قيمة تقريبية مختصرة لتسارع الجاذبية 9.81 متر/ثانية².', sourceLocation: 'src/engine/evaluate.ts#makeAngleScope.g', kind: 'constant', note: 'Use g_0 for the defined standard gravity constant; g is the rounded convenience constant.' },
  { name: 'deg', group: 'Units and Angle Modes', signature: 'deg = π/180', expression: 'radians = 90 * deg', descEn: 'Radians per degree conversion factor.', descAr: 'عامل تحويل الدرجة إلى راديان.', sourceLocation: 'src/engine/evaluate.ts#makeAngleScope.deg', kind: 'constant' },
  { name: 'rad', group: 'Units and Angle Modes', signature: 'rad = 1', expression: 'oneRadian = 1 * rad', descEn: 'Radian unit scale factor (identity multiplier).', descAr: 'عامل وحدة الراديان (يساوي واحدًا).', sourceLocation: 'src/engine/evaluate.ts#makeAngleScope.rad', kind: 'constant' },
  { name: 'grad', group: 'Units and Angle Modes', signature: 'grad = π/200', expression: 'radians = 100 * grad', descEn: 'Radians per gradian conversion factor.', descAr: 'عامل تحويل الغراد إلى راديان.', sourceLocation: 'src/engine/evaluate.ts#makeAngleScope.grad', kind: 'constant' },
];

const MATH_NAMESPACE_LESSONS: ExtraLessonDefinition[] = [
  { name: 'math.abs', group: 'Powers Roots and Absolute Values', signature: 'math.abs(x)', expression: 'math.abs(-7)', descEn: 'Native JavaScript Math absolute value function, available through math.*.', descAr: 'القيمة المطلقة من واجهة Math الأصلية عبر math.*.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.abs' },
  { name: 'math.sqrt', group: 'Powers Roots and Absolute Values', signature: 'math.sqrt(x)', expression: 'math.sqrt(144)', descEn: 'Native JavaScript Math square root function.', descAr: 'الجذر التربيعي من واجهة Math الأصلية.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.sqrt' },
  { name: 'math.pow', group: 'Powers Roots and Absolute Values', signature: 'math.pow(base, exponent)', expression: 'math.pow(2, 10)', descEn: 'Raises a base to an exponent.', descAr: 'رفع الأساس إلى أس.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.pow' },
  { name: 'math.exp', group: 'Logarithms and Exponentials', signature: 'math.exp(x)', expression: 'math.exp(2)', descEn: 'Native exponential eˣ.', descAr: 'الدالة الأسية الطبيعية eˣ.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.exp' },
  { name: 'math.log', group: 'Logarithms and Exponentials', signature: 'math.log(x)', expression: 'math.log(math.E)', descEn: 'Natural logarithm from the native Math namespace.', descAr: 'اللوغاريتم الطبيعي من واجهة Math.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.log' },
  { name: 'math.sin', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.sin(radians)', expression: 'math.sin(math.PI / 2)', descEn: 'Native JavaScript Math sine; unlike MS sin(), this receives radians.', descAr: 'جيب الزاوية من Math الأصلية ويستقبل الراديان بخلاف sin في MS.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.sin' },
  { name: 'math.hypot', group: 'Matrices Vectors and Linear Algebra', signature: 'math.hypot(...components)', expression: 'math.hypot(3, 4)', descEn: 'Euclidean norm of a list of components.', descAr: 'المعيار الإقليدي لمجموعة من المركبات.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.hypot' },
  { name: 'math.round', group: 'Arithmetic and Number Theory', signature: 'math.round(x)', expression: 'math.round(3.6)', descEn: 'Rounds to the nearest integer.', descAr: 'تقريب إلى أقرب عدد صحيح.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.round' },
  { name: 'math.floor', group: 'Arithmetic and Number Theory', signature: 'math.floor(x)', expression: 'math.floor(3.9)', descEn: 'Rounds down toward negative infinity.', descAr: 'تقريب إلى الأسفل نحو سالب ما لا نهاية.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.floor' },
  { name: 'math.PI', group: 'Arithmetic and Number Theory', signature: 'math.PI', expression: 'circleCircumference = 2 * math.PI * 3', descEn: 'The native Math namespace PI constant.', descAr: 'ثابت باي من واجهة Math الأصلية.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.PI', kind: 'constant' },
  { name: 'math.E', group: 'Logarithms and Exponentials', signature: 'math.E', expression: 'eSquared = math.E^2', descEn: 'The native Math namespace Euler constant.', descAr: 'ثابت أويلر من واجهة Math الأصلية.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.E', kind: 'constant' },
  { name: 'math.acos', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.acos(x)', expression: 'math.acos(0.5)', descEn: 'Native inverse cosine; returns radians.', descAr: 'جيب التمام العكسي الأصلي ويعيد راديان.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.acos' },
  { name: 'math.acosh', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.acosh(x)', expression: 'math.acosh(2)', descEn: 'Inverse hyperbolic cosine for x >= 1.', descAr: 'جيب التمام الزائدي العكسي عندما x لا يقل عن واحد.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.acosh' },
  { name: 'math.asin', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.asin(x)', expression: 'math.asin(0.5)', descEn: 'Native inverse sine; returns radians.', descAr: 'جيب الزاوية العكسي الأصلي ويعيد راديان.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.asin' },
  { name: 'math.asinh', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.asinh(x)', expression: 'math.asinh(1)', descEn: 'Inverse hyperbolic sine.', descAr: 'جيب الزاوية الزائدي العكسي.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.asinh' },
  { name: 'math.atan', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.atan(x)', expression: 'math.atan(1)', descEn: 'Native inverse tangent; returns radians.', descAr: 'ظل الزاوية العكسي الأصلي ويعيد راديان.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.atan' },
  { name: 'math.atan2', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.atan2(y, x)', expression: 'math.atan2(1, 1)', descEn: 'Angle from the positive x-axis to the point (x,y), returned in radians.', descAr: 'زاوية المتجه (x,y) من محور x الموجب بوحدة الراديان.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.atan2' },
  { name: 'math.atanh', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.atanh(x)', expression: 'math.atanh(0.5)', descEn: 'Inverse hyperbolic tangent for |x| < 1.', descAr: 'ظل الزاوية الزائدي العكسي عندما تكون القيمة المطلقة أصغر من واحد.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.atanh' },
  { name: 'math.cbrt', group: 'Powers Roots and Absolute Values', signature: 'math.cbrt(x)', expression: 'math.cbrt(-27)', descEn: 'Native real cube root, including negative inputs.', descAr: 'الجذر التكعيبي الحقيقي ويقبل القيم السالبة.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.cbrt' },
  { name: 'math.ceil', group: 'Arithmetic and Number Theory', signature: 'math.ceil(x)', expression: 'math.ceil(3.1)', descEn: 'Rounds up toward positive infinity.', descAr: 'تقريب إلى الأعلى نحو موجب ما لا نهاية.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.ceil' },
  { name: 'math.clz32', group: 'Arithmetic and Number Theory', signature: 'math.clz32(x)', expression: 'math.clz32(1)', descEn: 'Counts leading zero bits in the 32-bit unsigned representation.', descAr: 'يحسب الأصفار البادئة في تمثيل 32 بت غير موقّع.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.clz32' },
  { name: 'math.cos', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.cos(radians)', expression: 'math.cos(math.PI)', descEn: 'Native cosine; unlike MS cos(), input is always radians.', descAr: 'جيب التمام الأصلي ويستقبل الراديان دائمًا.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.cos' },
  { name: 'math.cosh', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.cosh(x)', expression: 'math.cosh(1)', descEn: 'Hyperbolic cosine.', descAr: 'جيب التمام الزائدي.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.cosh' },
  { name: 'math.expm1', group: 'Logarithms and Exponentials', signature: 'math.expm1(x)', expression: 'math.expm1(0.01)', descEn: 'Computes exp(x)-1 accurately for small x.', descAr: 'يحسب exp(x)-1 بدقة أفضل للقيم الصغيرة.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.expm1' },
  { name: 'math.fround', group: 'Arithmetic and Number Theory', signature: 'math.fround(x)', expression: 'math.fround(1.337)', descEn: 'Rounds to the nearest 32-bit single-precision float.', descAr: 'يقرب إلى أقرب عدد عشري بدقة 32 بت.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.fround' },
  { name: 'math.imul', group: 'Arithmetic and Number Theory', signature: 'math.imul(a, b)', expression: 'math.imul(7, 6)', descEn: 'Performs 32-bit integer multiplication.', descAr: 'ينفذ ضرب أعداد صحيحة 32 بت.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.imul' },
  { name: 'math.log10', group: 'Logarithms and Exponentials', signature: 'math.log10(x)', expression: 'math.log10(1000)', descEn: 'Base-10 logarithm.', descAr: 'اللوغاريتم للأساس عشرة.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.log10' },
  { name: 'math.log1p', group: 'Logarithms and Exponentials', signature: 'math.log1p(x)', expression: 'math.log1p(0.01)', descEn: 'Computes ln(1+x) accurately for small x.', descAr: 'يحسب ln(1+x) بدقة أفضل للقيم الصغيرة.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.log1p' },
  { name: 'math.log2', group: 'Logarithms and Exponentials', signature: 'math.log2(x)', expression: 'math.log2(64)', descEn: 'Base-2 logarithm.', descAr: 'اللوغاريتم للأساس اثنين.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.log2' },
  { name: 'math.max', group: 'Arithmetic and Number Theory', signature: 'math.max(...values)', expression: 'math.max(4, 2, 9, 1)', descEn: 'Returns the largest of the supplied numeric arguments.', descAr: 'يعيد أكبر قيمة من الوسائط العددية.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.max' },
  { name: 'math.min', group: 'Arithmetic and Number Theory', signature: 'math.min(...values)', expression: 'math.min(4, 2, 9, 1)', descEn: 'Returns the smallest of the supplied numeric arguments.', descAr: 'يعيد أصغر قيمة من الوسائط العددية.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.min' },
  { name: 'math.random', group: 'Arithmetic and Number Theory', signature: 'math.random()', expression: 'randomValue = math.random()', descEn: 'Returns a pseudo-random number in [0, 1); results vary between runs.', descAr: 'يعيد عددًا شبه عشوائي ضمن [0,1) وتتغير النتيجة بين التشغيلات.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.random' },
  { name: 'math.sign', group: 'Arithmetic and Number Theory', signature: 'math.sign(x)', expression: 'math.sign(-12)', descEn: 'Returns -1, 0, or 1 according to the sign of x.', descAr: 'يعيد -1 أو 0 أو 1 وفق إشارة العدد.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.sign' },
  { name: 'math.sinh', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.sinh(x)', expression: 'math.sinh(1)', descEn: 'Hyperbolic sine.', descAr: 'جيب الزاوية الزائدي.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.sinh' },
  { name: 'math.tan', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.tan(radians)', expression: 'math.tan(math.PI / 4)', descEn: 'Native tangent; unlike MS tan(), input is always radians.', descAr: 'ظل الزاوية الأصلي ويستقبل الراديان دائمًا.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.tan' },
  { name: 'math.tanh', group: 'Trigonometry and Hyperbolic Functions', signature: 'math.tanh(x)', expression: 'math.tanh(1)', descEn: 'Hyperbolic tangent.', descAr: 'ظل الزاوية الزائدي.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.tanh' },
  { name: 'math.trunc', group: 'Arithmetic and Number Theory', signature: 'math.trunc(x)', expression: 'math.trunc(-3.9)', descEn: 'Removes the fractional part toward zero.', descAr: 'يحذف الجزء العشري باتجاه الصفر.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.trunc' },
  { name: 'math.LN10', group: 'Logarithms and Exponentials', signature: 'math.LN10', expression: 'constantValue = math.LN10', descEn: 'Natural logarithm of 10.', descAr: 'اللوغاريتم الطبيعي للعدد عشرة.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.LN10', kind: 'constant' },
  { name: 'math.LN2', group: 'Logarithms and Exponentials', signature: 'math.LN2', expression: 'constantValue = math.LN2', descEn: 'Natural logarithm of 2.', descAr: 'اللوغاريتم الطبيعي للعدد اثنين.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.LN2', kind: 'constant' },
  { name: 'math.LOG10E', group: 'Logarithms and Exponentials', signature: 'math.LOG10E', expression: 'constantValue = math.LOG10E', descEn: 'Base-10 logarithm of Euler’s number.', descAr: 'لوغاريتم العدد e للأساس عشرة.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.LOG10E', kind: 'constant' },
  { name: 'math.LOG2E', group: 'Logarithms and Exponentials', signature: 'math.LOG2E', expression: 'constantValue = math.LOG2E', descEn: 'Base-2 logarithm of Euler’s number.', descAr: 'لوغاريتم العدد e للأساس اثنين.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.LOG2E', kind: 'constant' },
  { name: 'math.SQRT1_2', group: 'Powers Roots and Absolute Values', signature: 'math.SQRT1_2', expression: 'constantValue = math.SQRT1_2', descEn: 'Square root of one half.', descAr: 'الجذر التربيعي لنصف.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.SQRT1_2', kind: 'constant' },
  { name: 'math.SQRT2', group: 'Powers Roots and Absolute Values', signature: 'math.SQRT2', expression: 'constantValue = math.SQRT2', descEn: 'Square root of two.', descAr: 'الجذر التربيعي لاثنين.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.SQRT2', kind: 'constant' },
  { name: 'math.pi', group: 'Arithmetic and Number Theory', signature: 'math.pi', expression: 'circumference = 2 * math.pi * 3', descEn: 'Lowercase alias of the native PI constant in the exposed namespace.', descAr: 'اسم بديل صغير الحروف لثابت باي ضمن النطاق.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.pi', kind: 'constant' },
  { name: 'math.e', group: 'Logarithms and Exponentials', signature: 'math.e', expression: 'eSquared = math.e^2', descEn: 'Lowercase alias of the native Euler constant in the exposed namespace.', descAr: 'اسم بديل صغير الحروف لثابت أويلر ضمن النطاق.', sourceLocation: 'src/engine/evaluate.ts#JAVASCRIPT_MATH.e', kind: 'constant' },
];

const DOMAIN_TOPIC_LESSONS: Array<{ path: string; name: string; content: string; sourceLocation?: string; kind?: LearningItemKind; supportStatus?: LearningSupportStatus }> = [
  { path: '04 - Physics/Physical Constants and Units', name: 'Physical Constants and Units.ms', content: `# Physical Constants and Units\n// Objective: use the physics constants registered by the evaluator.\n// الهدف: استخدام الثوابت الفيزيائية المعرفة في المقيم.\n// Values and units are defined in src/engine/evaluate.ts.\ngravityStandard = g_0\ngravityRounded = g\nspeedOfLight = c_0\nplanck = h_p\nboltzmann = k_B\ngravityConstant = G_N\nelementaryCharge = e_0\navogadro = N_A\n// The constants are unit-aware quantities; combine only dimensionally compatible terms.\nweight = 2 kg * g_0\n` },
  { path: '04 - Physics/Kinematics', name: 'Constant Acceleration.ms', content: `# Kinematics — Constant Acceleration\n// v = v0 + a*t and Δx = v0*t + 0.5*a*t^2.\n// السرعة النهائية والإزاحة عند تسارع ثابت.\nv0 = 10 m/s\na = 2 m/s^2\nt = 5 s\nfinalVelocity = v0 + a * t\ndisplacement = v0 * t + 0.5 * a * t^2\n// Expected: finalVelocity = 20 m/s; displacement = 75 m.\n` },
  { path: '04 - Physics/Forces and Newton Laws', name: 'Newton Second Law.ms', content: `# Forces and Newton's Laws\n// F = m*a.\n// قانون نيوتن الثاني: القوة تساوي الكتلة مضروبة بالتسارع.\nmass = 5 kg\nacceleration = 9.8 m/s^2\nforce = mass * acceleration\n// Expected force = 49 N.\n` },
  { path: '04 - Physics/Work Energy and Momentum', name: 'Energy and Momentum.ms', content: `# Work, Energy and Momentum\n// Kinetic energy, gravitational potential energy and momentum.\n// الطاقة الحركية وطاقة الوضع والزخم.\nmass = 4 kg\nvelocity = 12 m/s\nheight = 10 m\nkineticEnergy = 0.5 * mass * velocity^2\npotentialEnergy = mass * g_0 * height\nmomentum = mass * velocity\n// Expected: KE = 288 J; momentum = 48 kg*m/s.\n` },
  { path: '04 - Physics/Gravitation', name: 'Newtonian Gravitation.ms', content: `# Newtonian Gravitation\n// F = G_N*m1*m2/r^2.\n// قانون الجذب العام لنيوتن.\nm1 = 5 kg\nm2 = 70 kg\nr = 10 m\ngravityForce = G_N * m1 * m2 / r^2\n` },
  { path: '04 - Physics/Electricity and Power', name: 'Ohms Law and Power.ms', content: `# Electricity — Ohm's Law and Power\n// V = I*R and P = V*I.\n// قانون أوم والقدرة الكهربائية.\ncurrent = 2 A\nresistance = 12 ohm\nvoltage = current * resistance\npower = voltage * current\n// Expected: voltage = 24 V; power = 48 W.\n` },
  { path: '04 - Physics/Dimensional Analysis and Unit Conversion', name: 'Dimensional Analysis.ms', content: `# Dimensional Analysis and Unit Conversion\n// Equivalent conversions are unit-aware.\n// تحويل الوحدات وتحليل الأبعاد.\ndistanceKm = 100 km\ntimeHours = 2 h\naverageSpeed = distanceKm / timeHours\n// Convert a speed with an explicit target unit.\nspeedSI = 100 km/h to m/s\n` },
  { path: '05 - Chemistry/Reaction Equations', name: 'Reaction Equation Display.ms', content: `# Chemical Reaction Equation Display\n// Reaction equations are parsed/displayed by Math Studio; no stoichiometry or equilibrium solver is implied.\n// يعرض Math Studio المعادلة الكيميائية، ولا يعني ذلك وجود محلل ستوكيومتري أو اتزان.\n2H2 + O2 -> 2H2O\nN2 + 3H2 <=> 2NH3\nCH4 + 2O2 -> CO2 + 2H2O\n` },
  { path: '05 - Chemistry/Ideal Gas Law', name: 'Ideal Gas Law.ms', content: `# Ideal Gas Law\n// PV = nRT; the worksheet demonstrates the equation with consistent SI numeric values.\n// قانون الغاز المثالي.\nn = 1\nR = 8.314\nT = 300\nV = 0.025\npressure = n * R * T / V\n// Expected pressure = 99768 Pa.\n` },
  { path: '05 - Chemistry/Moles and Molarity', name: 'Moles and Molarity.ms', content: `# Moles and Molarity\n// n = mass / molar mass; M = amount of substance / solution volume.\n// عدد المولات والمولارية.\nmassG = 36\nmolarMassGPerMol = 18\namountMol = massG / molarMassGPerMol\nvolumeL = 2\nmolarity = 0.5 / volumeL\n// Expected: amountMol = 2; molarity = 0.25 mol/L.\n` },
  { path: '05 - Chemistry/pH and Gibbs Energy', name: 'pH and Gibbs Energy.ms', content: `# pH and Gibbs Free Energy\n// pH = -log10([H+]); ΔG = ΔH - T*ΔS.\n// الأس الهيدروجيني وطاقة غيبس.\nhydrogenConcentration = 0.001\npH = -log10(hydrogenConcentration)\ndeltaH = -92400\ntemperatureK = 298\ndeltaS = -198\ndeltaG = deltaH - temperatureK * deltaS\n// Expected pH = 3; all Gibbs terms must use consistent energy units.\n` },
  { path: '09 - Text and CSV/Unicode and Arabic Text', name: 'Unicode and Arabic Text.ms', content: `# Unicode and Arabic Text\n// len() and substr() count Unicode code points; tokenize() separates Unicode letters/numbers.\n// اختبار النص العربي وUnicode.\narabicText = \"مرحبا بالعالم\"\ncodePointLength = len(arabicText)\nfirstFourCodePoints = substr(arabicText, 0, 4)\ntokens = tokenize(\"مرحبا بالعالم Math Studio 123\")\n` },
  { path: '09 - Text and CSV/CSV Parsing and Export', name: 'CSV Quoting and BOM.ms', content: `# CSV Quoting and BOM\n// Quoted delimiters, escaped quotes, empty fields, CRLF and optional BOM are supported by the worksheet helpers.\n// معالجة CSV المقتبس وBOM.\ncsvText = to_csv([[\"name\", \"score\"], [\"Ali, Jr.\", 90], [\"empty\", \"\"]], \",\", true)\nparsedRows = parse_csv(csvText)\n` },
  { path: '09 - Text and CSV/CSV Parsing and Export', name: 'UI parseCsv Helper and MS Counterpart.ms', sourceLocation: 'src/engine/dataFunctions.ts#parseCsv', kind: 'function', supportStatus: 'partial/limited', content: `# UI parseCsv Helper and MS Counterpart\n// The camelCase parseCsv(text, delimiter?) helper is used by Data Lab UI code. It is not exposed as a worksheet global.\n// In a worksheet, use the registered snake_case counterpart parse_csv(text, delimiter?).\n// Both paths parse quoted fields and doubled quote escapes; parse_csv maps numeric-looking non-empty cells to numbers and preserves blank cells as empty strings.\nuiEquivalentRows = parse_csv("name|score|Ali|90", "|")\n` },
  { path: '09 - Text and CSV/CSV Parsing and Export', name: 'UI toCsv Helper and MS Counterpart.ms', sourceLocation: 'src/engine/dataFunctions.ts#toCsv', kind: 'function', supportStatus: 'partial/limited', content: `# UI toCsv Helper and MS Counterpart\n// The camelCase toCsv(rows, { delimiter, bom }) helper is used by Data Lab UI exports. It is not a worksheet global.\n// In a worksheet, use the registered to_csv(rows, delimiter, bom) counterpart.\n// The helper quotes cells containing delimiters, quotes or line breaks, doubles embedded quotes and writes CRLF row endings.\nuiEquivalentCsv = to_csv([[\"name\", \"score\"], [\"Ali, Jr.\", 90], [\"empty\", \"\"]], ",", true)\n` },
];

const SYMBOL_GROUPS: Record<string, string> = {
  powers: '01 - Symbols and Operators/Powers and Roots',
  operators: '01 - Symbols and Operators/Arithmetic Operators',
  grouping: '01 - Symbols and Operators/Grouping and Parentheses',
  division: '01 - Symbols and Operators/Fractions and Algebraic Notation',
  calculus: '02 - Core Mathematics Functions/Calculus Limits and Series',
  'logs-trig': '02 - Core Mathematics Functions/Logarithms and Exponentials',
  sets: '01 - Symbols and Operators/Sets and Logic',
  geometry: '03 - Geometry and Graphing/2D Points Lines and Shapes',
  matrices: '02 - Core Mathematics Functions/Matrices Vectors and Linear Algebra',
  physics: '04 - Physics/Physical Constants and Units',
  chemistry: '05 - Chemistry/Reaction Equations',
  'relations-greek': '01 - Symbols and Operators/Greek Letters and Relations',
  arabic: '01 - Symbols and Operators/Arabic Symbols and Commands',
};

function symbolExample(categoryId: string, index: number): { code: string; status: LearningSupportStatus; explanation: string } {
  const cases: Record<string, string[]> = {
    powers: [
      'baseValue = 5\nsymbolResult = baseValue^2',
      'baseValue = 3\nsymbolResult = baseValue^3',
      'baseValue = 2\nexponentValue = 5\nsymbolResult = baseValue^exponentValue',
      'symbolResult = 1 / 4',
      'sequenceValue = [10, 20, 30]\nfirstItem = sequenceValue[0] // Bracket indexing is zero-based.',
      'symbolResult = sqrt(144)', 'symbolResult = cbrt(27)', 'symbolResult = nroot(32, 5)',
      'symbolResult = exp(2)', 'symbolResult = 10^3', 'symbolResult = 2^10', 'symbolResult = abs(-5)',
      'symbolResult = factorial(6)', 'symbolResult = base(255, 2)', 'symbolResult = base(255, 16)',
    ],
    operators: [
      'leftValue = 8\nrightValue = 3\nsymbolResult = leftValue + rightValue',
      'leftValue = 8\nrightValue = 3\nsymbolResult = leftValue - rightValue',
      'leftValue = 8\nrightValue = 8\nsymbolResult = leftValue == rightValue',
      'leftValue = 8\nrightValue = 3\nsymbolResult = leftValue * rightValue',
      'leftValue = 8\nrightValue = 2\nsymbolResult = leftValue / rightValue',
      'leftValue = 8\nrightValue = 3\nsymbolResult = leftValue != rightValue',
      'leftValue = 3\nrightValue = 8\nsymbolResult = leftValue <= rightValue',
      'leftValue = 8\nrightValue = 3\nsymbolResult = leftValue >= rightValue',
    ],
    grouping: ['symbolResult = (2 + 3) * 4'],
    division: [
      'symbolResult = 1 / 2', 'symbolResult = (6 + 3) / 3', 'symbolResult = 127 / 5',
      'divmod(127, 5)', 'longdiv(x^3 - 2*x^2 - 4, x - 3)',
      'symbolResult = 6 * 7', 'plusCase = 5 + 2\nminusCase = 5 - 2',
      'symbolResult = 2*x + 3 < 11 // Symbolic inequality; x remains free unless assigned.',
      'symbolResult = (3 + 4i) * (2 - i)', 'solve z^2 + 4 = 0',
      'solve x^3 - 6*x^2 + 11*x - 6 = 0', 'solve x^4 - 5*x^2 + 4 = 0',
      'solve 2*x^2 - 5*x + 3 = 0', 'factor(x^2 - 9)',
      'expand((x + 3)^2)', 'symbolResult = nCr(10, 3)', 'symbolResult = nPr(5, 3)', 'symbolResult = primeFactors(360)',
    ],
    calculus: [
      'symbolResult = diff(x^3 - 3*x + 2, x)', 'symbolResult = diff(x^4 - 2*x^2, x, 2)',
      'symbolResult = integrate(x^2 + 3*x, x)', 'symbolResult = integrate(x^2, x, 0, 3)',
      'symbolResult = lim((x^2 - 4)/(x - 2), x, 2)', 'sum(k^2, k, 1, 5)',
      'prod(k, k, 1, 5)', 'symbolPreview = "Infinity (∞)"',
      'f(x) = x^2 - 4\nsymbolResult = f(3)', 'plot x^2 - 4, x = -4..4',
      'dsolve(diff(y, x) + 2*y = 0, y, x)', 'dsolve(diff(y, x, 2) + 3*diff(y, x) + 2*y = 0, y, x)',
    ],
    'logs-trig': [
      'symbolResult = ln(e^3)', 'symbolResult = log10(1000)', 'symbolResult = log2(64)', 'symbolResult = log(81, 3)',
      'symbolResult = sin(30) // Set Angle Mode to DEG for this example.', 'symbolResult = cos(60) // Set Angle Mode to DEG for this example.',
      'symbolResult = tan(45) // Set Angle Mode to DEG for this example.', 'symbolResult = asin(0.5)', 'symbolResult = acos(0.5)',
      'symbolResult = atan(1)', 'symbolResult = pi', 'symbolResult = e',
    ],
    sets: [
      '{1, 2, 3} ∪ {3, 4, 5}', '{1, 2, 3, 4} ∩ {3, 4, 5}',
      '{1, 2, 3, 4} ∖ {2, 4}', '{1, 2, 3} △ {2, 3, 4}',
      '{1, 2} ⊆ {1, 2, 3, 4}', '3 ∈ {1, 2, 3, 4}', '9 ∉ {1, 2, 3, 4}',
      'setNotation = "∅ represents the empty set."',
      'setNotation = "∀ means for all."',
      'setNotation = "∃ means there exists."',
      'setNotation = "⇒ means implication."',
    ],
    geometry: [
      'point(2, 3, "P")', 'displacement(1, 1, 5, 4)', 'segment(-2, -1, 4, 3)', 'circle(0, 0, 3)',
      'triangle(-3, -1, 3, -1, 0, 3)', 'rect(-2, -1, 4, 3)', 'polygon([0, 2], [2, 1], [1.5, -2], [-1.5, -2])',
      'symbolResult = areaCircle(5)',
      'symbolResult = areaTriangle(6, 4)',
      'cube3d(3)', 'box3d(4, 2, 3)', 'sphere3d(2.5)', 'cylinder3d(2, 4)', 'cone3d(2, 4)', 'pyramid3d(3.5, 4)', 'torus3d(2.5, 0.8)',
      'surface3d(sin(sqrt(x^2 + y^2)), -6..6)', 'vector3d(2, 3, 2)',
    ],
    matrices: [
      'A = [4, 7; 2, 6]\nsymbolResult = det(A)',
      'M = [1, 0, 2; 0, 3, 1; 4, 2, 5]\nsymbolResult = det(M)',
      'A4 = [1, 0, 0, 0; 0, 1, 0, 0; 0, 0, 1, 0; 0, 0, 0, 1]\nsymbolResult = det(A4)',
      'T = [[[1, 2], [3, 4]], [[5, 6], [7, 8]]]\ntensorRank = 3 // Three nested dimensions are preserved.',
      'T4 = [[[[1, 2], [3, 4]], [[5, 6], [7, 8]]], [[[9, 10], [11, 12]], [[13, 14], [15, 16]]]]\ntensorRank = 4 // Four nested dimensions are preserved.',
      'A = [4, 7; 2, 6]\nsymbolResult = det(A)', 'A = [4, 7; 2, 6]\nsymbolResult = inv(A)',
      'A = [1, 2, 3; 4, 5, 6]\nsymbolResult = transpose(A)', 'symbolResult = dot([1, 2, 3], [4, 5, 6])',
      'symbolResult = cross([1, 0, 0], [0, 1, 0])', 'symbolResult = mean([78, 84, 91, 88, 95])',
      'symbolResult = std([78, 84, 91, 88, 95])',
    ],
    physics: [
      'mass = 5 kg\nacceleration = 9.8 m/s^2\nforce = mass * acceleration',
      'initialVelocity = 10 m/s\nacceleration = 2 m/s^2\ntime = 5 s\nfinalVelocity = initialVelocity + acceleration * time',
      'initialVelocity = 10 m/s\nacceleration = 2 m/s^2\ntime = 5 s\ndisplacementValue = initialVelocity * time + 0.5 * acceleration * time^2',
      'mass = 4 kg\nvelocity = 12 m/s\nkineticEnergy = 0.5 * mass * velocity^2',
      'mass = 4 kg\nheight = 10 m\npotentialEnergy = mass * g_0 * height',
      'mass = 0.001 kg\nenergy = mass * c_0^2',
      'voltage = 12 V\nresistance = 4 ohm\ncurrent = voltage / resistance',
      'voltage = 12 V\ncurrent = 3 A\npower = voltage * current',
      'mass = 5 kg\nvelocity = 8 m/s\nmomentum = mass * velocity',
      'm1 = 5 kg\nm2 = 70 kg\nr = 10 m\ngravityForce = G_N * m1 * m2 / r^2',
      'symbolPreview = "Delta (Δ): change in a quantity."\nchangeValue = 12 - 7',
      'symbolPreview = "lambda (λ): wavelength symbol."\nwavelength = 0.5 m',
      'symbolPreview = "omega (ω): angular velocity symbol."\nangularVelocity = 2 rad/s',
      'symbolPreview = "ohm (Ω): resistance unit."\nresistanceValue = 12 ohm',
    ],
    chemistry: [
      '2H2 + O2 -> 2H2O // Balanced reaction display; this is not a stoichiometry solver.',
      'N2 + 3H2 <=> 2NH3 // Equilibrium reaction display; no equilibrium solver is implied.',
      'CH4 + 2O2 -> CO2 + 2H2O // Combustion reaction display.',
      'HCl + NaOH -> NaCl + H2O // Neutralization reaction display.',
      'amountMol = 1\ngasConstant = 8.314\ntemperatureK = 300\nvolumeM3 = 0.025\npressurePa = amountMol * gasConstant * temperatureK / volumeM3',
      'amountMol = 0.5\nsolutionVolumeL = 2\nmolarity = amountMol / solutionVolumeL',
      'hydrogenConcentration = 0.001\npH = -log10(hydrogenConcentration)',
      'sampleMassG = 36\nmolarMassGPerMol = 18\namountMol = sampleMassG / molarMassGPerMol',
      'deltaH = -92400\ntemperatureK = 298\ndeltaS = -198\ndeltaG = deltaH - temperatureK * deltaS // Use consistent J/mol and J/(mol*K) numerical units.',
      'reactionArrow = "-> means forward reaction." // Arrow notation is not a solver.',
      'equilibriumArrow = "<=> means reversible/equilibrium reaction." // No equilibrium solver is implied.',
    ],
    'relations-greek': [
      'leftValue = 8\nrightValue = 8\nsymbolResult = leftValue == rightValue',
      'leftValue = 8\nrightValue = 3\nsymbolResult = leftValue != rightValue',
      'symbolResult = 3 < 5', 'symbolResult = 5 > 3', 'symbolResult = 3 <= 3', 'symbolResult = 5 >= 3',
      'symbolPreview = "≈ means approximately equal."\nexampleDifference = abs(1.41421356 - sqrt(2))',
      'symbolPreview = "∠ represents an angle."\nangleInDegrees = 45 deg',
      'symbolPreview = "⊥ represents perpendicular lines."\ndotProduct = dot([1, 0], [0, 1])',
      'symbolPreview = "∥ represents parallel lines."\nparallelSlopes = [2, 2]',
      'symbolPreview = "α (alpha) is a Greek parameter."\nalphaValue = 0.5\nscaledValue = alphaValue * 8',
      'symbolPreview = "β (beta) is a Greek parameter."\nbetaValue = 0.25\nscaledValue = betaValue * 8',
      'symbolPreview = "θ (theta) commonly denotes an angle."\nthetaDegrees = 30 deg',
      'symbolPreview = "μ (mu) commonly denotes a mean or coefficient."\nmuValue = mean([2, 4, 6])',
      'symbolPreview = "φ (phi) is a Greek parameter."\nphiValue = 1.618',
    ],
    arabic: [
      'س = 5\nsymbolResult = س', 'ص = 8\nsymbolResult = ص', 'ع = 3\nsymbolResult = ع',
      'حل 2*س^2 - 6*س + 4 = 0', 'حلل(س^2 - 16)', 'فك((س + 2)^2)',
      'قسمة_مطولة(س^3 - 1, س - 1)', 'اشتق(س^3 + 2*س, س)',
      'كامل(س^2, س)', 'symbolResult = جا(30) // Set Angle Mode to DEG.',
      'symbolResult = جتا(60) // Set Angle Mode to DEG.', 'symbolResult = جذر(169)', 'symbolResult = لو(1000)',
    ],
  };
  const code = cases[categoryId]?.[index];
  if (code) {
    const notationOnly = (categoryId === 'sets' && index >= 7) || (categoryId === 'chemistry' && index >= 9) ||
      (categoryId === 'relations-greek' && index >= 6);
    return { code, status: notationOnly ? 'partial/limited' : 'implemented', explanation: notationOnly ? 'The symbol/formula is explained as notation; the worksheet example uses a separate supported expression rather than promising a domain solver.' : 'Executable example uses a supported Math Studio expression or geometry command.' };
  }
  return { code: 'symbolPreview = "Palette notation item"\nexampleValue = 2 + 3', status: 'partial/limited', explanation: 'Notation preview is retained as text; numeric evaluation depends on a supported surrounding expression.' };
}

function createSymbolLesson(categoryId: string, categoryName: string, categoryIndex: number, itemIndex: number, item: (typeof SYMBOL_CATEGORIES)[number]['items'][number]): string {
  const example = symbolExample(categoryId, itemIndex);
  return [
    `# ${item.nameEn} — ${item.label}`,
    `// Objective: understand the ${item.nameEn.toLowerCase()} notation and use it in a valid Math Studio context.`,
    `// الهدف: فهم الرمز ${item.nameAr} واستخدامه ضمن صياغة صحيحة في Math Studio.`,
    `// Source palette category: ${categoryName} (${categoryId}); source position: ${categoryIndex + 1}.${itemIndex + 1}.`,
    `// Mathematical preview: ${item.tex.replace(/\\/g, '\\\\')}`,
    `// Palette insertion text: ${item.insert.replace(/\r?\n/g, ' ')}`,
    `// Syntax/meaning: ${item.nameEn}. Use the palette insertion in the matching mathematical context.`,
    `// Support note: ${example.explanation}`,
    `// 1. Basic executable example`,
    `symbolName = "${item.nameEn.replace(/"/g, '\\"')}"`,
    `symbolPreview = "${item.label.replace(/"/g, '\\"')}"`,
    `// 2. Worked example`,
    example.code,
    `// 3. Boundary note: notation-only symbols do not necessarily create a numeric result by themselves.`,
    `// Related challenge: added in Batch 02 where an exercise is available.`,
  ].join('\n') + '\n';
}

function createDataFunctionLesson(name: string, definition: LessonDefinition, category: string): string {
  const isSigmoid = name === 'sigmoid';
  const note = definition.notes ? `\n// Implementation note: ${definition.notes}` : '';
  const expected = definition.expected ? `\n// Expected behavior: ${definition.expected}` : `\n// Expected output: inspect the returned scalar/list/matrix/object in Results and Variables; the validation script records the engine result for this exact input.`;
  const boundaryNotes: Record<string, string> = {
    covariance: 'Requires paired lists of equal length and at least two observations; uses sample denominator n−1.',
    corr: 'A constant series has zero variance and raises an error; requires paired equal-length inputs.',
    percentile: 'p must be between 0 and 100; values outside this interval raise an error.',
    moving_avg: 'Window must be an integer from 1 through the list length.',
    ewma: 'alpha must be in (0, 1]; alpha=0 or alpha>1 is rejected.',
    fillna: 'Supported strategies are mean, median, forward, or a numeric replacement; all-missing input is rejected.',
    pdf: 'Supported distributions are normal, uniform, exponential, and poisson; normal sigma must be positive.',
    cdf: 'Supported distributions are normal, uniform, exponential, and poisson; normal sigma must be positive.',
    pv: 'Rate is per period; spreadsheet cash-flow sign convention uses negative outflows.',
    fv: 'Rate is per period; spreadsheet cash-flow sign convention uses negative outflows.',
    pmt: 'nper cannot be zero; cash-flow signs follow spreadsheet convention.',
    npv: 'The first cash flow is at t=0; rate must not make a discount denominator zero.',
    irr: 'Cash flows must contain at least one negative and one positive value; a bracketed root must exist.',
    mod_inverse: 'No modular inverse exists unless gcd(a, modulus)=1.',
    rsa_keygen_demo: 'p and q must be distinct primes; this is textbook toy RSA only.',
    aes_gcm_encrypt: 'An explicit nonce must be exactly 12 bytes (24 hexadecimal characters); omitted nonce is deterministic for this demo only.',
    aes_gcm_decrypt: 'Wrong passphrase, truncated ciphertext, or modified data causes an authentication error.',
    parse_csv: 'An unterminated quoted field raises an error; a leading UTF-8 BOM is stripped.',
    crop: 'top/left are zero-based and the requested rectangle must fit the source matrix.',
    resize: 'The source must be rectangular and requested dimensions must be positive integers.',
    convolution2d: 'Input and kernel must be valid rectangular matrices; output uses same-size zero padding and cross-correlation (no kernel reversal).',
  };
  const boundary = boundaryNotes[name] ? `\n// Boundary / invalid-input behavior: ${boundaryNotes[name]}` : '';
  const sigmoidExtra = isSigmoid ? [
    '',
    '// Build the same scalar operation as a user-defined MS function.',
    'func sigmoidFromScratch(x) {',
    '  return 1 / (1 + math.exp(-x))',
    '}',
    'customZero = sigmoidFromScratch(0)',
    'customPositive = sigmoidFromScratch(2)',
    '// Built-in sigmoid maps element-wise over a list; this custom function is intentionally scalar.',
    'builtInVector = sigmoid([-1, 0, 1])',
    '// Expected: sigmoid(0)=0.5; sigmoid(2)≈0.88079707798; sigmoid(-2)≈0.11920292202.',
    '// Expected vector ≈ [0.26894142137, 0.5, 0.73105857863].',
  ] : [];
  const educationNote = /encrypt|decrypt|cipher|rsa|aes|sha|blake|hmac/i.test(name)
    ? '\n// Safety: cryptographic worksheet examples are educational demonstrations, not production security. Classical letter ciphers transform Latin A-Z/a-z and preserve other characters such as Arabic text.' : '';
  return [
    `# ${name} — Math Studio function lesson`,
    `// Objective: learn ${definition.signature} and inspect its actual return value.`,
    `// الهدف: تعلم الدالة ${name} وفهم القيمة التي تعيدها.`,
    `// Category: ${category}.`,
    `// Definition: ${definition.descriptionEn}`,
    `// الشرح: ${definition.descriptionAr}`,
    `// Signature: ${definition.signature}`,
    `// Arguments: ${definition.args}`,
    `// 1. Basic example`,
    (/^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(definition.expression) ? definition.expression : `exampleResult = ${definition.expression}`),
    `// 2. Expected behavior and boundary notes are documented below.`,
    expected,
    boundary,
    note,
    educationNote,
    ...sigmoidExtra,
    `// 3. Real use: assign the result and pass it to another supported MS expression when types allow.`,
    `// Related challenge IDs: ${name === 'sigmoid' ? 'ml-activation-sigmoid' : `function-${fileSlug(name)}`}.`,
  ].filter((line) => line !== '').join('\n') + '\n';
}

function createCoreFunctionLesson(def: (typeof CORE_FUNCTIONS)[number]): string {
  const angleNote = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan'].includes(def.name)
    ? '\n// Angle mode: plain numeric input/output follows the editor setting DEG, RAD, or GRAD. This example assumes DEG for sin(30), cos(60), tan(45); inverse functions return in the selected mode.' : '';
  return [
    `# ${def.name} — Core Math Studio reference`,
    `// Objective: use ${def.signature}.`,
    `// الهدف: استخدام ${def.name} ضمن العمليات الرياضية.`,
    `// Definition: ${def.descEn}`,
    `// الشرح: ${def.descAr}`,
    `// Signature: ${def.signature}`,
    `// Source: src/engine/evaluate.ts (worksheet scope / Math.js) and the related public extension where applicable.`,
    `// Basic example`,
    ['dsolve', 'diff', 'integrate', 'lim', 'factor', 'expand', 'longdiv', 'divmod', 'base', 'primeFactors', 'prod', 'plot'].includes(def.name)
      ? def.expression
      : `exampleResult = ${def.expression}`,
    angleNote,
    def.notes ? `// Limitation: ${def.notes}` : '',
    `// Boundary: invalid domains or unsupported symbolic forms are reported by the evaluator; unbound variables remain symbolic and are not numeric results.`,
  ].filter(Boolean).join('\n') + '\n';
}

function createExtraLesson(def: ExtraLessonDefinition): string {
  return [
    `# ${def.name} — Math Studio ${def.kind === 'constant' ? 'constant' : 'function'} lesson`,
    `// Objective: understand ${def.signature} and evaluate a valid worksheet example.`,
    `// الهدف: فهم ${def.signature} وتنفيذ مثال صحيح في ورقة العمل.`,
    `// Definition: ${def.descEn}`,
    `// الشرح: ${def.descAr}`,
    `// Source: ${def.sourceLocation}`,
    `// Example and expected observable output:`,
    def.kind === 'constant' ? `${def.name} // The value is supplied by the worksheet scope.` : def.expression,
    def.note ? `// Limitation: ${def.note}` : '',
    `// Invalid domains or unsupported inputs are reported by the evaluator; do not interpret an unresolved symbol as a numeric answer.`,
  ].filter(Boolean).join('\n') + '\n';
}

function createReferenceLesson(index: number, ref: (typeof FUNCTION_REFERENCE)[number]): string {
  const example = ref.example.replace(/\s*\/\/.*$/, '').trim();
  const isDisplayOnly = /<=>|->|∪|∩|⊆|∈|∉|△|∖/.test(example);
  return [
    `# Function reference ${String(index + 1).padStart(2, '0')} — ${ref.syntax}`,
    `// Objective: understand and run the existing Function Reference example.`,
    `// الهدف: فهم مثال مرجع الدوال وتشغيله عند دعم الصياغة.`,
    `// Definition: ${ref.descEn}`,
    `// الشرح: ${ref.descAr}`,
    `// Syntax: ${ref.syntax}`,
    isDisplayOnly ? `// This row is notation/display oriented. Its exact snippet is preserved as text rather than treated as a dedicated solver.` : `// Existing source example: ${example}`,
    `referenceSnippet = "${example.replace(/"/g, '\\"')}"`,
    isDisplayOnly ? 'referenceStatus = "notation/display example; not a numeric chemistry/set solver"' : `// Run the corresponding function/operation from its dedicated lesson in this same library.`,
  ].join('\n') + '\n';
}

function createFormulaLesson(index: number, formula: (typeof FORMULA_TEMPLATES)[number]): string {
  return [
    `# ${formula.titleEn}`,
    `// Objective: reuse the existing ${formula.category} formula template.`,
    `// الهدف: إعادة استخدام قالب ${formula.titleAr}.`,
    `// Existing template ID: ${formula.id}.`,
    `// The exact source snippet is preserved below as a string to keep editor/template notation separate from execution.`,
    `formulaTemplate = "${formula.snippet.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`,
    `// Open the relevant executable lessons in the neighboring subject folders for validated commands.`,
  ].join('\n') + '\n';
}

const START_HERE: Array<{ name: string; content: string }> = [
  { name: 'README.ms', content: `# Math Studio Learning Library\n// Welcome. This workspace folder contains executable .ms lessons generated from the current v16 source catalog.\n// مرحبًا. تحتوي المكتبة على دروس MS قابلة للتشغيل ومبنية من فهرس الإصدار الحالي.\n// Browse the numbered folders. Each function and palette item has its own short lesson.\n// Open a .ms file, press Run, inspect Results/Variables/Graphs, then edit or duplicate the lesson.\n// Notation-only palette items are clearly labelled; a palette button is not proof of a solver.\n// Start with the files in 00 - Start Here, then continue to 01 - Symbols and Operators.\n` },
  { name: 'MS Language Quick Start.ms', content: `# MS Language Quick Start\n// MS worksheets use Math.js expressions plus Math Studio's block statements and extensions.\n// Basic expression and assignment\nanswer = 2 + 3 * 4\n// Result: 14 (multiplication precedes addition).\n// The native math namespace is available as math.*\nexponential = math.exp(1)\n` },
  { name: 'Comments Variables and Values.ms', content: `# Comments, Variables and Values\n// A full-line or trailing // comment is ignored by evaluation.\n// Assign a number, then reuse it.\nwidth = 5\nheight = 3\narea = width * height\n// Strings and lists are values too.\nlabel = "Math Studio"\nvalues = [2, 4, 6]\n` },
  { name: 'Functions and Return Values.ms', content: `# Functions and Return Values\n// Define an MS function with func and return.\nfunc rectangleArea(width, height) {\n  return width * height\n}\narea = rectangleArea(5, 3)\n// Expected result: 15.\n` },
  { name: 'Conditions and Loops.ms', content: `# Conditions and Loops\n// Conditional branch\nscore = 82\nif (score >= 50) {\n  statusText = "pass"\n} else {\n  statusText = "retry"\n}\n// Counted loop\ntotal = 0\nfor (i = 1; i <= 5; i++) {\n  total = total + i\n}\n// Expected total: 15.\n` },
  { name: 'Imports and Reusable Modules.ms', content: `# Imports and Reusable Modules\n// Import a real module stored at Learning Library/Modules/geometry.ms.\n// يستورد هذا المثال وحدة فعلية من مجلد المكتبة.\nimport "../Modules/geometry.ms"\nareaFromModule = rectangleArea(5, 3)\n// Expected result: 15. The imported function is merged into the worksheet scope.\n` },
  { name: 'Arrays Matrices and Tensors.ms', content: `# Arrays, Matrices and Tensors\n// Bracket indexing is zero-based.\nvalues = [10, 20, 30]\nfirstValue = values[0]\n// Matrices use row separators; this is a 3×5 matrix.\nA = [1, 2, 3, 4, 5; 6, 7, 8, 9, 10; 11, 12, 13, 14, 15]\n// A nested tensor retains its rank and nested shape.\nT = [[[1, 2], [3, 4]], [[5, 6], [7, 8]]]\n` },
  { name: 'Dictionaries and Indexing.ms', content: `# Dictionaries and Indexing\n// Dictionary-style objects use key/value pairs.\nstudent = {name: "Ali", score: 95}\nscoreValue = student.score\n// Arrays are zero-based; sequence subscripts such as x_1 are one-based in MS.\nsequence = [10, 20, 30]\nfirstBracketItem = sequence[0]\nx = [0]\nx_1 = 10\n` },
  { name: 'Units and Angle Modes.ms', content: `# Units and Angle Modes\n// Unit-aware expressions use compatible physical dimensions.\ndistanceValue = 100 km\ntimeValue = 2 h\naverageSpeed = distanceValue / timeValue\n// Plain numeric trigonometric inputs follow the editor's DEG/RAD/GRAD setting.\n// This example assumes the editor Angle Mode is DEG.\nsineThirty = sin(30)\n` },
];


const MS_LANGUAGE_FEATURES: Array<{ name: string; content: string }> = [
  { name: 'Expressions and Assignment.ms', content: `# Expressions and Assignment
// Expressions are evaluated by the Math.js-backed worksheet engine.
// تُقيّم التعبيرات بواسطة محرك Math.js.
valueA = 8
valueB = 3
sumValue = valueA + valueB
productValue = valueA * valueB
` },
  { name: 'Comments and Section Headings.ms', content: `# Comments and Section Headings
// A line beginning with # is an editor section heading.
// A line beginning with // is a comment and is not evaluated.
visibleValue = 2 + 3 // A trailing comment is also ignored.
` },
  { name: 'User Functions and Return.ms', content: `# User Functions and Return
func rectangleArea(width, height) {
  return width * height
}
areaA = rectangleArea(5, 3)
areaB = rectangleArea(2.5, 4)
// Expected: 15 and 10.
` },
  { name: 'If Else If and Else.ms', content: `# If, Else If and Else
score = 82
if (score >= 90) {
  grade = "A"
} else if (score >= 70) {
  grade = "B"
} else {
  grade = "C or below"
}
// Expected grade: B.
` },
  { name: 'For Loops.ms', content: `# For Loops
sumValue = 0
for (i = 1; i <= 5; i++) {
  sumValue = sumValue + i
}
// Expected sumValue: 15.
` },
  { name: 'While and Do While Loops.ms', content: `# While and Do While Loops
counter = 0
while (counter < 3) {
  counter = counter + 1
}
do {
  counter = counter + 1
} while (counter < 5)
// Expected counter: 5.
` },
  { name: 'Break and Continue.ms', content: `# Break and Continue
sumBeforeBreak = 0
for (i = 1; i <= 10; i++) {
  if (i == 5) {
    break
  }
  sumBeforeBreak = sumBeforeBreak + i
}
sumSkipEven = 0
for (j = 1; j <= 5; j++) {
  if (mod(j, 2) == 0) {
    continue
  }
  sumSkipEven = sumSkipEven + j
}
// Expected: sumBeforeBreak = 10; sumSkipEven = 9.
` },
  { name: 'Arrays and Zero Based Indexing.ms', content: `# Arrays and Zero-Based Indexing
values = [10, 20, 30, 40]
firstItem = values[0]
thirdItem = values[2]
// Bracket indices begin at zero. Expected firstItem = 10 and thirdItem = 30.
` },
  { name: 'Rectangular Matrices and Shape.ms', content: `# Rectangular Matrices and Shape
// This is exactly a 3×5 matrix (3 rows, 5 columns).
A = [1, 2, 3, 4, 5; 6, 7, 8, 9, 10; 11, 12, 13, 14, 15]
matrixShape = shape(A)
// Expected matrixShape = [3, 5].
` },
  { name: 'Tensor Rank and Indexing.ms', content: `# Tensor Rank and Indexing
T = [[[1, 2], [3, 4]], [[5, 6], [7, 8]]]
tensorShape = shape(T)
tensorRank = rank(T)
selectedValue = tensorGet(T, [1, 0, 1])
// Expected shape [2, 2, 2], rank 3, selectedValue 6. All bracket/tensor indices are zero-based.
` },
  { name: 'Dictionaries and Keys.ms', content: `# Dictionaries and Keys
student = {name: "Ali", score: 95}
studentName = student.name
studentScore = student["score"]
// Expected studentName = Ali and studentScore = 95.
` },
  { name: 'Sequence Subscripts Are One Based.ms', content: `# Sequence Subscripts Are One-Based
sequence = [10, 20, 30]
firstSequenceValue = sequenceGet(sequence, 1)
secondSequenceValue = sequenceGet(sequence, 2)
// Unlike bracket indexing, mathematical sequence subscripts begin at one: x_1 is the first term.
` },
  { name: 'Unresolved Variables and Invalid Inputs.ms', content: `# Unresolved Variables and Invalid Inputs
// Free variables remain symbolic; an unresolved result is not a numeric answer.
symbolicExpression = x + 2
// Math.js supports complex numbers here, so sqrt(-1) can return the imaginary unit i rather than a real number.
complexBoundary = sqrt(-1)
` },
  { name: 'Combined Math Program.ms', content: `# Combined Math Program
func rectanglePerimeter(width, height) {
  return 2 * (width + height)
}
width = 5
height = 3
area = width * height
perimeter = rectanglePerimeter(width, height)
if (area > 10) {
  classification = "large"
} else {
  classification = "small"
}
// Expected area = 15; perimeter = 16; classification = large.
` },
];

const MS_MODULE_FILES: Array<{ name: string; content: string }> = [
  { name: 'geometry.ms', content: `# Reusable Geometry Module
// Imported by 00 - Start Here/Imports and Reusable Modules.ms.
func rectangleArea(width, height) {
  return width * height
}
func rectanglePerimeter(width, height) {
  return 2 * (width + height)
}
` },
];

const reservedFutureFolders = [
  { folder: '12 - JavaScript Programming', file: 'README.ms', content: '# JavaScript Programming — reserved for Batch 03\n// JavaScript .js lessons, runtime, debugger and the one-way MS bridge are implemented in a later batch.\n// This placeholder does not claim that JavaScript execution is enabled yet.\n' },
  { folder: '12 - JavaScript Programming/00 - Getting Started', file: 'README.ms', content: '# JavaScript Getting Started — Batch 03\n// JavaScript source files and runtime examples are added in Batch 03.\n' },
  { folder: '12 - JavaScript Programming/01 - Functions Objects and Classes', file: 'README.ms', content: '# JavaScript Functions, Objects and Classes — Batch 03\n// JavaScript language examples are added in Batch 03.\n' },
  { folder: '12 - JavaScript Programming/02 - Modules Async and Errors', file: 'README.ms', content: '# JavaScript Modules, Async and Errors — Batch 03\n// Modules, Promises, async/await and diagnostics examples are added in Batch 03.\n' },
  { folder: '12 - JavaScript Programming/03 - External Libraries and MS Bridge', file: 'README.ms', content: '# JavaScript Packages and MS Bridge — Batch 03\n// Only available allowlisted packages and host-exposed synchronous exports will be documented here.\n' },
  { folder: '13 - Challenges and Tests', file: 'README.ms', content: '# Challenges and Tests — reserved for Batch 02 and Batch 03\n// Result-based learner challenges are added in later batches.\n// This placeholder intentionally contains no simulated or fake tests.\n' },
  { folder: '13 - Challenges and Tests/01 - Beginner', file: 'README.ms', content: '# Beginner Challenges — Batch 02\n// Result-checked beginner exercises are added in Batch 02.\n' },
  { folder: '13 - Challenges and Tests/02 - Intermediate', file: 'README.ms', content: '# Intermediate Challenges — Batch 02\n// Result-checked intermediate exercises are added in Batch 02.\n' },
  { folder: '13 - Challenges and Tests/03 - Advanced', file: 'README.ms', content: '# Advanced Challenges — Batch 02\n// Result-checked advanced exercises are added in Batch 02.\n' },
  { folder: '13 - Challenges and Tests/04 - Mathematics', file: 'README.ms', content: '# Mathematics Challenges — Batch 02\n// Result-checked mathematics exercises are added in Batch 02.\n' },
  { folder: '13 - Challenges and Tests/05 - Physics and Chemistry', file: 'README.ms', content: '# Physics and Chemistry Challenges — Batch 02\n// Result-checked science exercises are added in Batch 02.\n' },
  { folder: '13 - Challenges and Tests/06 - ML and Data Science', file: 'README.ms', content: '# ML and Data Science Challenges — Batch 02\n// Result-checked ML and data-science exercises are added in Batch 02.\n' },
  { folder: '13 - Challenges and Tests/07 - JavaScript', file: 'README.ms', content: '# JavaScript Challenges — Batch 03\n// JavaScript runtime challenges are added in Batch 03.\n' },
];

const introCatalog = START_HERE.map((entry, index) => ({
  id: `start-here-${index + 1}`,
  categoryId: 'start-here', kind: 'ms-language-feature' as const,
  canonicalName: entry.name.replace(/\.ms$/i, ''), aliases: [], sourceLocation: 'src/data/learningCatalog.ts#START_HERE',
  signature: undefined, argumentDescription: undefined, exampleFilePath: path('00 - Start Here', entry.name), relatedExerciseIds: [],
  supportStatus: 'implemented' as const, titleEn: entry.name, titleAr: entry.name,
}));


const languageFeatureCatalog: LearningCatalogItem[] = MS_LANGUAGE_FEATURES.map((entry, index) => ({
  id: `ms-language-feature-${fileSlug(entry.name)}`,
  categoryId: 'MS Language Features', kind: 'ms-language-feature', canonicalName: entry.name.replace(/\.ms$/i, ''), aliases: [],
  sourceLocation: 'src/data/learningCatalog.ts#MS_LANGUAGE_FEATURES',
  exampleFilePath: path('00 - Start Here', 'Language Features', entry.name), relatedExerciseIds: [],
  supportStatus: 'implemented', titleEn: entry.name.replace(/\.ms$/i, ''), titleAr: entry.name.replace(/\.ms$/i, ''),
}));
const moduleCatalog: LearningCatalogItem[] = MS_MODULE_FILES.map((entry) => ({
  id: `ms-module-${fileSlug(entry.name)}`, categoryId: 'Reusable MS Modules', kind: 'ms-language-feature',
  canonicalName: entry.name, aliases: [], sourceLocation: 'src/data/learningCatalog.ts#MS_MODULE_FILES',
  exampleFilePath: path('Modules', entry.name), relatedExerciseIds: [], supportStatus: 'implemented',
  titleEn: entry.name, titleAr: entry.name,
}));

function symbolFolderFor(categoryId: string, itemIndex: number): string {
  if (categoryId === 'geometry') {
    if (itemIndex === 7 || itemIndex === 8) return '03 - Geometry and Graphing/Area Perimeter and Distance';
    if (itemIndex >= 9 && itemIndex !== 16) return '03 - Geometry and Graphing/3D Solids and Vectors';
    if (itemIndex === 16) return '03 - Geometry and Graphing/Surfaces and 2D 3D Plots';
  }
  if (categoryId === 'physics') {
    if (itemIndex === 0) return '04 - Physics/Forces and Newton Laws';
    if (itemIndex === 1 || itemIndex === 2) return '04 - Physics/Kinematics';
    if (itemIndex === 3 || itemIndex === 4 || itemIndex === 8) return '04 - Physics/Work Energy and Momentum';
    if (itemIndex === 5 || itemIndex >= 10) return '04 - Physics/Physical Constants and Units';
    if (itemIndex === 6 || itemIndex === 7 || itemIndex === 13) return '04 - Physics/Electricity and Power';
    if (itemIndex === 9) return '04 - Physics/Gravitation';
  }
  if (categoryId === 'chemistry') {
    if (itemIndex <= 3 || itemIndex >= 9) return '05 - Chemistry/Reaction Equations';
    if (itemIndex === 4) return '05 - Chemistry/Ideal Gas Law';
    if (itemIndex === 5 || itemIndex === 7) return '05 - Chemistry/Moles and Molarity';
    if (itemIndex === 6 || itemIndex === 8) return '05 - Chemistry/pH and Gibbs Energy';
  }
  if (categoryId === 'calculus' && itemIndex >= 10) return '02 - Core Mathematics Functions/Differential Equations';
  return SYMBOL_GROUPS[categoryId] ?? '01 - Symbols and Operators/Arabic Symbols and Commands';
}

const symbolCatalog: LearningCatalogItem[] = SYMBOL_CATEGORIES.flatMap((category, categoryIndex) => category.items.map((item, itemIndex) => ({
  id: `symbol-${category.id}-${String(itemIndex + 1).padStart(2, '0')}`,
  categoryId: category.id,
  kind: /constant/i.test(item.nameEn) ? 'constant' : /operator|equal|addition|subtraction|multiply|division/i.test(item.nameEn) ? 'operator' : 'symbol',
  canonicalName: item.nameEn,
  aliases: [item.label].filter(Boolean),
  sourceLocation: `src/data/symbols.ts#SYMBOL_CATEGORIES[${categoryIndex}].items[${itemIndex}]`,
  signature: item.insert,
  argumentDescription: `Palette label ${item.label}; KaTeX preview ${item.tex}; use the insertion text in the matching context.`,
  exampleFilePath: path(symbolFolderFor(category.id, itemIndex), `${String(itemIndex + 1).padStart(2, '0')} - ${fileSlug(item.nameEn)}.ms`),
  relatedExerciseIds: [],
  supportStatus: symbolExample(category.id, itemIndex).status,
  titleEn: item.nameEn,
  titleAr: item.nameAr,
})));

const dataFunctionCatalog: LearningCatalogItem[] = Object.keys(DATA_FUNCTIONS).sort((a, b) => a.localeCompare(b)).map((name) => {
  const lesson = DATA_LESSONS[name];
  const group = DATA_GROUPS[name] ?? '06 - Machine Learning and AI/Normalization and Standardization';
  return {
    id: `data-function-${name}`,
    categoryId: group.split('/').at(-1) ?? 'extended-functions',
    kind: 'function', canonicalName: name, aliases: name === 'loss_curve' ? ['training_trace'] : name === 'training_trace' ? ['loss_curve'] : [],
    sourceLocation: `src/engine/dataFunctions.ts#DATA_FUNCTIONS.${name}`,
    signature: lesson?.signature ?? `${name}(...)`,
    argumentDescription: lesson?.args ?? 'See the function implementation in src/engine/dataFunctions.ts; this exported name is registered in the worksheet scope.',
    exampleFilePath: path(group, `${name}.ms`), relatedExerciseIds: [`function-${fileSlug(name)}`],
    supportStatus: lesson ? 'implemented' : 'partial/limited',
    titleEn: name, titleAr: name,
  };
});

const ANGLE_SCOPE_FUNCTIONS = new Set([
  'sum', 'prod', 'product', 'mean', 'average', 'avg', 'median', 'variance', 'std', 'stddev', 'mode',
  'quantile', 'cumsum', 'min', 'max', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sec', 'csc', 'cot',
  'nroot', 'root', 'nCr', 'nPr', 'isPrime', 'distance', 'areaCircle', 'areaTriangle', 'areaRect',
  'areaTrapezoid', 'volumeSphere', 'volumeCylinder', 'volumeCone', 'volumeCube', 'volumeBox',
  'surfaceAreaSphere', 'tensor', 'tensorGet', 'sequenceGet', 'shape', 'rank',
]);
const SPECIAL_COMMAND_FUNCTIONS = new Set(['diff', 'integrate', 'lim', 'dsolve', 'factor', 'expand', 'longdiv', 'divmod', 'base', 'primeFactors', 'prod']);
const coreFunctionCatalog: LearningCatalogItem[] = CORE_FUNCTIONS.map((def) => ({
  id: `core-function-${def.name}`, categoryId: def.group,
  kind: 'function', canonicalName: def.name, aliases: [],
  sourceLocation: def.name === 'plot'
    ? 'src/engine/evaluate.ts#plot-expression dispatch'
    : ANGLE_SCOPE_FUNCTIONS.has(def.name)
      ? `src/engine/evaluate.ts#makeAngleScope.${def.name}`
      : SPECIAL_COMMAND_FUNCTIONS.has(def.name)
        ? `src/engine/evaluate.ts#special-command dispatch:${def.name}`
        : `src/engine/evaluate.ts#Math.js core namespace:${def.name}`,
  signature: def.signature, argumentDescription: def.descEn,
  exampleFilePath: path(
    ['Area Perimeter and Distance', '3D Solids and Vectors', 'Surfaces and 2D 3D Plots'].includes(def.group) ? '03 - Geometry and Graphing' : '02 - Core Mathematics Functions',
    def.group, `${def.name}.ms`),
  relatedExerciseIds: [`core-${fileSlug(def.name)}`], supportStatus: def.status ?? 'implemented',
  titleEn: def.name, titleAr: def.name,
}));

const geometryCatalog: LearningCatalogItem[] = GEOMETRY_LESSONS.map((def) => ({
  id: `geometry-command-${def.name}`, categoryId: 'Geometry and Graphing', kind: 'function', canonicalName: def.name,
  aliases: [], sourceLocation: `src/engine/mathExtensions.ts#evaluateGeometryCommand:${def.name}`,
  signature: def.signature, argumentDescription: def.args,
  exampleFilePath: path('03 - Geometry and Graphing', def.name === 'surface3d' || def.name.endsWith('3d') ? 'Surfaces and 2D 3D Plots' : '2D Points Lines and Shapes', `${def.name}.ms`),
  relatedExerciseIds: [`geometry-${def.name}`], supportStatus: 'implemented', titleEn: def.name, titleAr: def.name,
}));

const symbolicCommandCatalog: LearningCatalogItem[] = SYMBOLIC_COMMANDS.map((def) => ({
  id: `symbolic-command-${def.name}`, categoryId: def.group, kind: 'function', canonicalName: def.name,
  aliases: [], sourceLocation: def.sourceLocation, signature: def.signature, argumentDescription: def.descEn,
  exampleFilePath: path(
    def.group === 'Area Perimeter and Distance' || def.group === '3D Solids and Vectors' ? '03 - Geometry and Graphing' : '02 - Core Mathematics Functions',
    def.group, `${def.name}.ms`), relatedExerciseIds: [],
  supportStatus: 'implemented', titleEn: def.name, titleAr: def.name,
}));

const coreConstantCatalog: LearningCatalogItem[] = CORE_CONSTANTS.map((def) => ({
  id: `core-constant-${def.name}`, categoryId: def.group, kind: 'constant', canonicalName: def.name,
  aliases: [], sourceLocation: def.sourceLocation, signature: def.signature, argumentDescription: def.descEn,
  exampleFilePath: path('04 - Physics', def.group, `${def.name}.ms`), relatedExerciseIds: [],
  supportStatus: 'implemented', titleEn: def.name, titleAr: def.name,
}));

function mathNamespaceFileSlug(name: string): string {
  // Preserve separate lessons for case-sensitive native constants and lowercase evaluator aliases.
  const exactNames: Record<string, string> = {
    'math.PI': 'math-pi-constant', 'math.pi': 'math-pi-alias',
    'math.E': 'math-e-constant', 'math.e': 'math-e-alias',
  };
  return exactNames[name] ?? fileSlug(name);
}

const mathNamespaceCatalog: LearningCatalogItem[] = MATH_NAMESPACE_LESSONS.map((def) => ({
  id: `math-namespace-${def.name}`, categoryId: def.group, kind: def.kind ?? 'function', canonicalName: def.name,
  aliases: [], sourceLocation: def.sourceLocation, signature: def.signature, argumentDescription: def.descEn,
  exampleFilePath: path('02 - Core Mathematics Functions', def.group, `${mathNamespaceFileSlug(def.name)}.ms`), relatedExerciseIds: [],
  supportStatus: 'implemented', titleEn: def.name, titleAr: def.name,
}));

const domainTopicCatalog: LearningCatalogItem[] = DOMAIN_TOPIC_LESSONS.map((def) => ({
  id: `topic-${fileSlug(def.path + '/' + def.name)}`, categoryId: def.path.split('/').at(-1) ?? 'topic', kind: def.kind ?? 'formula',
  canonicalName: def.name.replace(/\.ms$/i, ''), aliases: [], sourceLocation: def.sourceLocation ?? 'src/data/learningCatalog.ts#DOMAIN_TOPIC_LESSONS',
  exampleFilePath: path(def.path, def.name), relatedExerciseIds: [], supportStatus: def.supportStatus ?? 'implemented', titleEn: def.name, titleAr: def.name,
}));

const referenceCatalog: LearningCatalogItem[] = FUNCTION_REFERENCE.map((ref, index) => ({
  id: `function-reference-${String(index + 1).padStart(2, '0')}`, categoryId: 'Function Reference', kind: 'formula',
  canonicalName: ref.syntax, aliases: [], sourceLocation: `src/data/symbols.ts#FUNCTION_REFERENCE[${index}]`,
  signature: ref.syntax, argumentDescription: ref.descEn,
  exampleFilePath: path('02 - Core Mathematics Functions', 'Function Reference', `${String(index + 1).padStart(2, '0')} - ${fileSlug(ref.syntax)}.ms`),
  relatedExerciseIds: [], supportStatus: /2H2|∪|∩|<=>/.test(ref.example) ? 'partial/limited' : 'implemented',
  titleEn: ref.syntax, titleAr: ref.syntax,
}));

const formulaCatalog: LearningCatalogItem[] = FORMULA_TEMPLATES.map((formula, index) => ({
  id: `formula-template-${formula.id}`, categoryId: formula.category, kind: 'formula', canonicalName: formula.titleEn,
  aliases: [formula.titleAr], sourceLocation: `src/data/symbols.ts#FORMULA_TEMPLATES[${index}]`,
  exampleFilePath: path('02 - Core Mathematics Functions', 'Formula Templates', `${formula.id}.ms`), relatedExerciseIds: [],
  supportStatus: 'partial/limited', titleEn: formula.titleEn, titleAr: formula.titleAr,
}));

export const LEARNING_CATALOG: LearningCatalogItem[] = [
  ...introCatalog, ...languageFeatureCatalog, ...moduleCatalog, ...symbolCatalog, ...dataFunctionCatalog, ...coreFunctionCatalog, ...geometryCatalog, ...symbolicCommandCatalog, ...coreConstantCatalog, ...mathNamespaceCatalog, ...domainTopicCatalog, ...referenceCatalog, ...formulaCatalog,
];

const folderLabels = [
  '00 - Start Here',
  '01 - Symbols and Operators/Powers and Roots', '01 - Symbols and Operators/Arithmetic Operators',
  '01 - Symbols and Operators/Equality and Relations', '01 - Symbols and Operators/Fractions and Algebraic Notation',
  '01 - Symbols and Operators/Grouping and Parentheses', '01 - Symbols and Operators/Sets and Logic',
  '01 - Symbols and Operators/Greek Letters and Relations', '01 - Symbols and Operators/Arabic Symbols and Commands',
  '02 - Core Mathematics Functions/Arithmetic and Number Theory', '02 - Core Mathematics Functions/Powers Roots and Absolute Values',
  '02 - Core Mathematics Functions/Logarithms and Exponentials', '02 - Core Mathematics Functions/Trigonometry and Hyperbolic Functions',
  '02 - Core Mathematics Functions/Algebra Polynomial and Equation Solvers', '02 - Core Mathematics Functions/Calculus Limits and Series',
  '02 - Core Mathematics Functions/Differential Equations', '02 - Core Mathematics Functions/Matrices Vectors and Linear Algebra',
  '02 - Core Mathematics Functions/Statistics and Descriptive Analysis', '02 - Core Mathematics Functions/Function Reference',
  '02 - Core Mathematics Functions/Formula Templates',
  '03 - Geometry and Graphing/2D Points Lines and Shapes', '03 - Geometry and Graphing/Area Perimeter and Distance',
  '03 - Geometry and Graphing/3D Solids and Vectors', '03 - Geometry and Graphing/Surfaces and 2D 3D Plots',
  '04 - Physics/Physical Constants and Units', '04 - Physics/Units and Angle Modes', '04 - Physics/Kinematics', '04 - Physics/Forces and Newton Laws',
  '04 - Physics/Work Energy and Momentum', '04 - Physics/Gravitation', '04 - Physics/Electricity and Power',
  '04 - Physics/Dimensional Analysis and Unit Conversion',
  '05 - Chemistry/Reaction Equations', '05 - Chemistry/Ideal Gas Law', '05 - Chemistry/Moles and Molarity', '05 - Chemistry/pH and Gibbs Energy',
  '06 - Machine Learning and AI/Activation Functions', '06 - Machine Learning and AI/Loss Functions',
  '06 - Machine Learning and AI/Normalization and Standardization', '06 - Machine Learning and AI/Train Test Split and Confusion Matrix',
  '06 - Machine Learning and AI/Metrics Precision Recall F1 Accuracy', '06 - Machine Learning and AI/Linear Regression Ridge and OLS',
  '06 - Machine Learning and AI/K Means Clustering', '06 - Machine Learning and AI/Training Trace and Loss Curves',
  '07 - Statistics and Data Science/Covariance Correlation and Percentiles', '07 - Statistics and Data Science/Moving Average and EWMA',
  '07 - Statistics and Data Science/Missing Data', '07 - Statistics and Data Science/Probability Distributions PDF and CDF',
  '07 - Statistics and Data Science/Histograms and Descriptive Statistics',
  '08 - Economics and Finance/Present and Future Value', '08 - Economics and Finance/Payment NPV and IRR',
  '08 - Economics and Finance/CAGR Annuity and Elasticity', '08 - Economics and Finance/ROI Break Even and CPI',
  '08 - Economics and Finance/Inequality Gini and Lorenz Curve',
  '09 - Text and CSV/Unicode and Arabic Text', '09 - Text and CSV/String Functions', '09 - Text and CSV/Tokenization Word Frequency and TF IDF',
  '09 - Text and CSV/CSV Parsing and Export',
  '10 - Cryptography and Encoding/Classical Ciphers - Educational Only', '10 - Cryptography and Encoding/Base64 and Hex Encoding',
  '10 - Cryptography and Encoding/Hashing and HMAC', '10 - Cryptography and Encoding/Modular Arithmetic and RSA Demonstration',
  '10 - Cryptography and Encoding/AES GCM Demonstration',
  '11 - Image and Matrix Processing/Image Matrix Basics', '11 - Image and Matrix Processing/Crop Resize and Flip',
  '11 - Image and Matrix Processing/Threshold and Normalization', '11 - Image and Matrix Processing/Convolution and Sobel Edges',
  '11 - Image and Matrix Processing/Histograms',
  '12 - JavaScript Programming', '12 - JavaScript Programming/00 - Getting Started',
  '12 - JavaScript Programming/01 - Functions Objects and Classes', '12 - JavaScript Programming/02 - Modules Async and Errors',
  '12 - JavaScript Programming/03 - External Libraries and MS Bridge',
  '13 - Challenges and Tests', '13 - Challenges and Tests/01 - Beginner', '13 - Challenges and Tests/02 - Intermediate',
  '13 - Challenges and Tests/03 - Advanced', '13 - Challenges and Tests/04 - Mathematics',
  '13 - Challenges and Tests/05 - Physics and Chemistry', '13 - Challenges and Tests/06 - ML and Data Science',
  '13 - Challenges and Tests/07 - JavaScript',
];

function addFolder(nodes: FileNode[], fullPath: string, now: number): string {
  const parts = fullPath.split('/');
  let parentId: string | null = `learning-folder-${fileSlug(ROOT)}`;
  let currentPath = ROOT;
  for (const part of parts) {
    currentPath += `/${part}`;
    const id = `learning-folder-${fileSlug(currentPath)}`;
    if (!nodes.some((node) => node.id === id)) {
      nodes.push({ id, name: part, type: 'folder', parentId, updatedAt: now });
    }
    parentId = id;
  }
  return parentId!;
}

export function createLearningLibraryFiles(now = Date.now()): FileNode[] {
  const nodes: FileNode[] = [{ id: `learning-folder-${fileSlug(ROOT)}`, name: ROOT, type: 'folder', parentId: null, updatedAt: now }];
  for (const folder of folderLabels) addFolder(nodes, folder, now);
  const filesByPath = new Map<string, string>();
  START_HERE.forEach((entry) => filesByPath.set(path('00 - Start Here', entry.name), entry.content));
  MS_LANGUAGE_FEATURES.forEach((entry) => filesByPath.set(path('00 - Start Here', 'Language Features', entry.name), entry.content));
  MS_MODULE_FILES.forEach((entry) => filesByPath.set(path('Modules', entry.name), entry.content));
  reservedFutureFolders.forEach((entry) => filesByPath.set(path(entry.folder, entry.file), entry.content));

  SYMBOL_CATEGORIES.forEach((category, categoryIndex) => {
    category.items.forEach((item, itemIndex) => {
      const catalogItem = symbolCatalog.find((entry) => entry.id === `symbol-${category.id}-${String(itemIndex + 1).padStart(2, '0')}`)!;
      filesByPath.set(catalogItem.exampleFilePath, createSymbolLesson(category.id, category.labelEn, categoryIndex, itemIndex, item));
    });
  });

  Object.keys(DATA_FUNCTIONS).forEach((name) => {
    const definition = DATA_LESSONS[name];
    const catalogItem = dataFunctionCatalog.find((item) => item.canonicalName === name)!;
    if (!definition) {
      // No hand-written lesson: build one from the editor documentation.
      const doc = FUNCTION_DOC_MAP.get(name);
      if (doc) filesByPath.set(catalogItem.exampleFilePath, `# ${name} — Math Studio function lesson\n// ${doc.en}\n// ${doc.ar}\nresult = ${doc.example}\n`);
      return;
    }
    filesByPath.set(catalogItem.exampleFilePath, createDataFunctionLesson(name, definition, catalogItem.categoryId));
  });
  CORE_FUNCTIONS.forEach((definition) => {
    const catalogItem = coreFunctionCatalog.find((item) => item.canonicalName === definition.name)!;
    filesByPath.set(catalogItem.exampleFilePath, createCoreFunctionLesson(definition));
  });
  SYMBOLIC_COMMANDS.forEach((definition) => {
    const catalogItem = symbolicCommandCatalog.find((item) => item.canonicalName === definition.name)!;
    filesByPath.set(catalogItem.exampleFilePath, createExtraLesson(definition));
  });
  CORE_CONSTANTS.forEach((definition) => {
    const catalogItem = coreConstantCatalog.find((item) => item.canonicalName === definition.name)!;
    filesByPath.set(catalogItem.exampleFilePath, createExtraLesson(definition));
  });
  MATH_NAMESPACE_LESSONS.forEach((definition) => {
    const catalogItem = mathNamespaceCatalog.find((item) => item.canonicalName === definition.name)!;
    filesByPath.set(catalogItem.exampleFilePath, createExtraLesson(definition));
  });
  DOMAIN_TOPIC_LESSONS.forEach((definition) => {
    const catalogItem = domainTopicCatalog.find((item) => item.exampleFilePath === path(definition.path, definition.name))!;
    filesByPath.set(catalogItem.exampleFilePath, definition.content);
  });
  GEOMETRY_LESSONS.forEach((definition) => {
    const catalogItem = geometryCatalog.find((item) => item.canonicalName === definition.name)!;
    filesByPath.set(catalogItem.exampleFilePath, [
      `# ${definition.name} — Geometry command`,
      `// Objective: learn the supported ${definition.name} visual geometry command.`,
      `// الهدف: تعلم أمر الهندسة ${definition.name}.`,
      `// Signature: ${definition.signature}`,
      `// Definition: ${definition.description}`,
      `// الشرح: ${definition.description}`,
      `// Arguments: ${definition.args}`,
      `// Use numeric coordinates and dimensions; invalid or non-finite arguments are reported by the geometry evaluator.`,
      `// Basic executable example`,
      definition.expression,
      `// Geometry visuals are sent to the existing 2D/3D result panels; this is not a separate simulator.`,
    ].join('\n') + '\n');
  });
  FUNCTION_REFERENCE.forEach((reference, index) => {
    const catalogItem = referenceCatalog[index];
    filesByPath.set(catalogItem.exampleFilePath, createReferenceLesson(index, reference));
  });
  FORMULA_TEMPLATES.forEach((formula, index) => {
    const catalogItem = formulaCatalog[index];
    filesByPath.set(catalogItem.exampleFilePath, createFormulaLesson(index, formula));
  });

  for (const [fullPath, content] of filesByPath) {
    const parts = fullPath.split('/');
    const name = parts.pop()!;
    const relativeFolder = parts.slice(1).join('/');
    const parentId = relativeFolder ? addFolder(nodes, relativeFolder, now) : `learning-folder-${fileSlug(ROOT)}`;
    const normalizedId = `learning-file-${fileSlug(fullPath)}`;
    if (nodes.some((node) => node.id === normalizedId)) continue;
    nodes.push({
      id: normalizedId, name, type: 'file', parentId, language: 'mathstudio', content,
      savedContent: content, updatedAt: now,
    });
  }
  return nodes;
}

/** Seed once. Existing learner files and already-present library nodes are never overwritten. */
export function mergeLearningLibraryFiles(existing: FileNode[]): FileNode[] {
  // Add newly introduced library folders/files without ever replacing learner content.
  // Existing paths win even if a user has renamed an ID or edited the lesson.
  const existingById = new Map(existing.map((node) => [node.id, node]));
  const existingPaths = new Set<string>();
  const getPath = (node: FileNode, byId: Map<string, FileNode>): string => {
    const parts = [node.name];
    let parent = node.parentId ? byId.get(node.parentId) : undefined;
    const seen = new Set<string>([node.id]);
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      parts.unshift(parent.name);
      parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    }
    return parts.join('/').toLowerCase();
  };
  existing.forEach((node) => existingPaths.add(getPath(node, existingById)));

  const generated = createLearningLibraryFiles();
  const generatedById = new Map(generated.map((node) => [node.id, node]));
  const additions: FileNode[] = [];
  for (const node of generated) {
    if (existingById.has(node.id)) continue;
    const fullPath = getPath(node, generatedById).toLowerCase();
    if (existingPaths.has(fullPath)) continue;
    additions.push(node);
    existingPaths.add(fullPath);
  }
  return additions.length ? [...existing, ...additions] : existing;
}

export function getLearningLibraryCoverage(): {
  paletteItems: number;
  paletteLessons: number;
  dataFunctionExports: number;
  dataFunctionLessons: number;
  coreFunctionLessons: number;
  geometryLessons: number;
  symbolicCommandLessons: number;
  coreConstantLessons: number;
  mathNamespaceLessons: number;
  domainTopicLessons: number;
  languageFeatureLessons: number;
  reusableModuleLessons: number;
  functionReferenceEntries: number;
  formulaTemplates: number;
  catalogItems: number;
  missingPaths: string[];
} {
  const generated = createLearningLibraryFiles();
  const generatedPaths = new Set<string>();
  const byId = new Map(generated.map((item) => [item.id, item]));
  const fullPathFor = (node: FileNode): string => {
    const parts = [node.name];
    let parent = node.parentId ? byId.get(node.parentId) : undefined;
    while (parent) { parts.unshift(parent.name); parent = parent.parentId ? byId.get(parent.parentId) : undefined; }
    return parts.join('/');
  };
  generated.filter((node) => node.type === 'file').forEach((node) => generatedPaths.add(fullPathFor(node)));
  const missingPaths = LEARNING_CATALOG.filter((item) => !generatedPaths.has(item.exampleFilePath)).map((item) => item.exampleFilePath);
  return {
    paletteItems: symbolCatalog.length,
    paletteLessons: symbolCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    dataFunctionExports: Object.keys(DATA_FUNCTIONS).length,
    dataFunctionLessons: dataFunctionCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    coreFunctionLessons: coreFunctionCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    geometryLessons: geometryCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    symbolicCommandLessons: symbolicCommandCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    coreConstantLessons: coreConstantCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    mathNamespaceLessons: mathNamespaceCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    domainTopicLessons: domainTopicCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    languageFeatureLessons: languageFeatureCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    reusableModuleLessons: moduleCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    functionReferenceEntries: referenceCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    formulaTemplates: formulaCatalog.filter((item) => generatedPaths.has(item.exampleFilePath)).length,
    catalogItems: LEARNING_CATALOG.length,
    missingPaths,
  };
}
