import { pretty, Relation } from './relations';

const g = (v: number) => String(Number(v.toPrecision(4)));

/** Plain-language description of the points, the formula and the behaviour, in one language. */
export function describeRelation(r: Relation, names: string[], cols: number[][], ar: boolean): string[] {
  const col = (n: string) => cols[names.indexOf(n)];
  const y = col(r.target), n = y.length;
  const stats = [r.target, ...r.vars].map((name) => {
    const v = col(name);
    const lo = v.reduce((a, b) => Math.min(a, b)), hi = v.reduce((a, b) => Math.max(a, b)), avg = v.reduce((a, b) => a + b, 0) / n;
    const range = ar ? `من ${g(lo)} إلى ${g(hi)} ومتوسطه ${g(avg)}` : `from ${g(lo)} to ${g(hi)}, mean ${g(avg)}`;
    return `${pretty(name)}: ${range}`;
  });
  const behaviour = r.vars.map((name) => {
    const x = col(name), order = x.map((_, i) => i).sort((a, b) => x[a] - x[b]);
    // compare averages of ten consecutive groups so that small noise does not hide the trend
    const size = Math.max(1, Math.floor(n / 10));
    const means: number[] = [];
    for (let s = 0; s + size <= n; s += size) means.push(order.slice(s, s + size).reduce((a, i) => a + y[i], 0) / size);
    const up = means.every((v, i) => !i || v >= means[i - 1]), down = means.every((v, i) => !i || v <= means[i - 1]);
    const X = pretty(name), Y = pretty(r.target);
    if (up) return ar ? `عند زيادة ${X} يتزايد ${Y} في الاتجاه العام.` : `As ${X} grows, ${Y} generally increases.`;
    if (down) return ar ? `عند زيادة ${X} يتناقص ${Y} في الاتجاه العام.` : `As ${X} grows, ${Y} generally decreases.`;
    return ar ? `لا يظهر لـ ${Y} اتجاه واحد ثابت مع ${X}.` : `${Y} shows no single steady direction against ${X}.`;
  });
  const far = y.filter((v, i) => Math.abs(v - r.predicted[i]) > 2 * r.rmse).length;
  const quality = r.exact
    ? (ar ? 'الصيغة تطابق جميع النقاط ضمن دقة الحساب.' : 'The formula matches all points within numerical precision.')
    : ar ? `الصيغة تقريبية وتفسّر ${(r.r2 * 100).toFixed(2)}% من التغيّر. متوسط الخطأ المطلق ${g(r.mae)}، وعدد النقاط التي يتجاوز خطؤها ضعف RMSE هو ${far}.`
      : `The formula is approximate and explains ${(r.r2 * 100).toFixed(2)}% of the variation. The mean absolute error is ${g(r.mae)}; ${far} points miss by more than twice the RMSE.`;
  return [
    ar ? `النقاط: ${n} نقطة. ${stats.join('، ')}.` : `Points: ${n}. ${stats.join('; ')}.`,
    ar ? `العلاقة: ${pretty(r.target)} يُقدَّر بدلالة ${r.vars.map(pretty).join(' و')} بالصيغة المعروضة أعلاه.` : `Relationship: ${pretty(r.target)} is estimated from ${r.vars.map(pretty).join(' and ')} by the formula above.`,
    `${ar ? 'السلوك' : 'Behaviour'}: ${behaviour.join(' ')}`,
    `${ar ? 'دقة الملاءمة' : 'Fit quality'}: ${quality}`,
    ar ? 'الحدود: الوصف يخص مدى البيانات المذكور، ولا يثبت أن أحد المتغيرات يسبب الآخر.' : 'Limits: this applies to the data range above and does not show that one variable causes another.',
  ];
}
