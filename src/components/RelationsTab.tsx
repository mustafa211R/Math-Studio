import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MathTex } from './MathTex';
import { findRelations, pretty, Report } from '../engine/relations';
import { describeRelation } from '../engine/describe';
import { tableFromCsv } from '../utils/dataTable';
import { readXlsx } from '../utils/readXlsx';

const CSS = `.rel-overlay{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px}
.rel-report{background:#fff;color:#111;width:min(760px,100%);max-height:100%;overflow:auto;border-radius:8px;padding:16px;font-size:13px}
.rel-report button{border:1px solid #888;border-radius:4px;padding:4px 12px;cursor:pointer}
@media print{body>*:not(.rel-overlay){display:none!important}.rel-overlay,.rel-overlay *{visibility:visible!important}.rel-overlay{display:block!important;position:static!important;background:none;padding:0}.rel-report canvas,.rel-report .border{break-inside:avoid}.rel-report canvas{margin-bottom:8px}.rel-report{max-height:none;overflow:visible;width:100%}.rel-noprint{display:none!important}}`;

export const RelationsTab: React.FC<{ lang: 'ar' | 'en'; onInsertText?: (text: string) => void }> = ({ lang, onInsertText }) => {
  const ar = lang === 'ar';
  const t = (a: string, e: string) => (ar ? a : e);
  const [data, setData] = useState<{ names: string[]; cols: number[][] } | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [target, setTarget] = useState('');
  const [sel, setSel] = useState(0);
  const [xName, setXName] = useState('');
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(false);
  const [printAlt, setPrintAlt] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

  const analyse = (names: string[], cols: number[][], goal: string) => {
    setMsg(t('جارٍ التحليل…', 'Analysing…'));
    setTimeout(() => {
      const next = findRelations(names, cols, goal);
      setReport(next); setSel(0); setXName(next.relations[0]?.vars[0] ?? ''); setOpen(true);
      setMsg(t(`تم تحليل ${cols[0].length} صفاً، ووُجدت ${next.relations.length} صيغة.`, `Analysed ${cols[0].length} rows, found ${next.relations.length} formulas.`));
    }, 30);
  };
  const load = async (file: File) => {
    try {
      setData(null); setReport(null); setOpen(false); setMsg(ar ? 'جارٍ التحليل…' : 'Analysing…');
      const rows: unknown[][] = /\.xlsx$/i.test(file.name) ? await readXlsx(file)
        : await file.text().then((text) => { const first = text.split('\n')[0]; const t = tableFromCsv(text, first.includes('\t') ? '\t' : first.includes(';') ? ';' : ','); return [t.columns.map((c) => c.name), ...t.rows]; });
      const [head = [], ...body] = rows;
      const isNum = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== '' && Number.isFinite(Number(v));
      const keep = head.map((_, i) => i).filter((i) => body.filter((r) => isNum(r[i])).length >= body.length * 0.8);
      const full = body.filter((r) => keep.every((i) => isNum(r[i])));
      if (keep.length < 2 || full.length < 5) throw new Error(ar ? 'يلزم عمودان رقميان و5 صفوف على الأقل.' : 'Need at least 2 numeric columns and 5 rows.');
      const names = keep.map((i) => String(head[i]));
      const cols = keep.map((i) => full.map((r) => Number(r[i])));
      await new Promise((done) => setTimeout(done, 30));
      setData({ names, cols }); setTarget('');
      analyse(names, cols, '');
    } catch (e) { setMsg((e as Error).message); }
  };


  const rel = report?.relations[sel];
  useEffect(() => {
    const g = canvas?.getContext('2d');
    if (!canvas || !g || !rel || !data) return;
    const x = data.cols[data.names.indexOf(xName)], y = data.cols[data.names.indexOf(rel.target)];
    if (!x) return;
    const W = 720, H = 450;
    canvas.width = W; canvas.height = H;
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const range = (a: number[]) => { const lo = a.reduce((p, q) => Math.min(p, q)), hi = a.reduce((p, q) => Math.max(p, q)); return [lo, hi === lo ? lo + 1 : hi]; };
    const [x0, x1] = range(x);
    const px = (v: number) => 70 + (v - x0) / (x1 - x0) * (W - 90);
    const panel = (top: number, h: number, values: number[], title: string) => {
      const [lo, hi] = range(values);
      g.fillStyle = g.strokeStyle = '#111'; g.lineWidth = 1; g.font = '12px sans-serif';
      g.strokeRect(70, top, W - 90, h); g.fillText(title, 74, top - 5);
      g.fillText(String(+hi.toPrecision(3)), 4, top + 10); g.fillText(String(+lo.toPrecision(3)), 4, top + h);
      return (v: number) => top + h - (v - lo) / (hi - lo) * h;
    };
    g.font = '14px sans-serif'; g.fillStyle = '#111'; g.fillText(rel.text, 10, 20, W - 20);
    const py = panel(45, 220, [...y, ...rel.predicted], pretty(rel.target));
    const err = y.map((v, i) => v - rel.predicted[i]);
    const pe = panel(295, 100, rel.exact ? [-1, 1] : err, t('البواقي', 'Residuals'));
    const dot = (cx: number, cy: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill(); };
    x.forEach((v, i) => { dot(px(v), py(y[i]), '#1d6fd1'); dot(px(v), pe(rel.exact ? 0 : err[i]), '#777'); });
    g.strokeStyle = '#d97706'; g.lineWidth = 2;
    if (rel.vars.length === 1 && rel.vars[0] === xName) {
      g.beginPath();
      x.map((_, i) => i).sort((a, b) => x[a] - x[b]).forEach((i, s) => (s ? g.lineTo(px(x[i]), py(rel.predicted[i])) : g.moveTo(px(x[i]), py(rel.predicted[i]))));
      g.stroke();
    } else x.forEach((v, i) => { g.beginPath(); g.arc(px(v), py(rel.predicted[i]), 5, 0, 7); g.stroke(); });
    g.fillStyle = '#111'; g.fillText(String(+x0.toPrecision(3)), 70, 413); g.fillText(String(+x1.toPrecision(3)), W - 55, 413); g.fillText(pretty(xName), W / 2, 435);
  }, [canvas, rel, data, xName, lang]);

  const card = (r: Report['relations'][number]) => {
    const i = report!.relations.indexOf(r);
    return (
      <div key={r.ms} onClick={() => { setSel(i); setXName(r.vars[0] ?? ''); }} className="border rounded p-2 mb-2 cursor-pointer" style={{ borderColor: i === sel ? '#1d6fd1' : '#ccc' }}>
        {r.best && <b>{t('أفضل ملاءمة', 'Best fit')}</b>}
        <div dir="ltr"><MathTex latex={r.tex} display /></div>
        <div>{r.exact ? t('مطابقة تامة', 'Exact fit') : t('تقريبية', 'Approximate')}</div>
        <div dir="ltr" style={{ display: 'flex', flexWrap: 'wrap', gap: 24, fontVariantNumeric: 'tabular-nums' }}>
          <span>R² = {r.r2.toFixed(5)}</span><span>RMSE = {r.rmse.toPrecision(3)}</span><span>MAE = {r.mae.toPrecision(3)}</span>
        </div>
        {r.caution && <div style={{ color: '#a14b00' }}>{t('تنبيه: صيغة معقدة أو تعتمد على مشتقة/تكامل، تحقق منها ببيانات جديدة.', 'Caution: complex or derivative/integral model; check it on new data.')}</div>}
        {onInsertText && <button type="button" className="rel-noprint mt-1" onClick={() => onInsertText(/[∫]|d\(/.test(r.ms) ? `# ${r.ms}\n` : `${r.ms}\n`)}>{t('إرسال إلى المحرر', 'Send to editor')}</button>}
      </div>
    );
  };

  const download = () => { const a = document.createElement('a'); a.href = canvas!.toDataURL('image/png'); a.download = 'relationship.png'; a.click(); };
  const status = { constant: t('قيمة ثابتة', 'constant value'), partial: t('يوجد ارتباط لكن لم تُعثر على صيغة كافية', 'some dependence, but no adequate formula found'), none: t('لم تُكتشف علاقة', 'no relationship detected') };

  return (
    <div className="h-full overflow-auto p-2 text-[12px] space-y-2" dir={ar ? 'rtl' : 'ltr'} style={{ color: 'var(--ide-text-primary)' }}>
      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" onClick={() => fileInput.current?.click()} className="px-3 py-1 rounded border cursor-pointer font-bold">{t('اختيار ملف Excel', 'Select Excel file')}</button>
        <input ref={fileInput} type="file" accept=".xlsx,.csv,.tsv,.txt" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ''; }} />
        {data && (<label>{t('العمود الناتج: ', 'Target column: ')}
          <select value={target} onChange={(e) => { setTarget(e.target.value); analyse(data.names, data.cols, e.target.value); }} style={{ backgroundColor: 'var(--ide-bg-editor)' }}>
            <option value="">{t('تلقائي (كل الأعمدة)', 'Auto (all columns)')}</option>{data.names.map((n) => <option key={n}>{n}</option>)}</select></label>)}
        {report && <button type="button" onClick={() => setOpen(true)} className="px-3 py-1 rounded border cursor-pointer">{t('عرض التقرير', 'Show report')}</button>}
      </div>
      <div role="status">{msg}</div>
      {open && report && data && createPortal(
        <div className="rel-overlay"><style>{CSS}</style>
          <div className="rel-report" role="dialog" aria-modal="true" dir={ar ? 'rtl' : 'ltr'}>
            <div className="rel-noprint flex flex-wrap gap-2 mb-3">
              {rel && <button type="button" onClick={download}>{t('حفظ الصورة', 'Save image')}</button>}
              <button type="button" onClick={() => window.print()}>{t('طباعة التقرير', 'Print report')}</button>
              <label><input type="checkbox" checked={printAlt} onChange={(e) => setPrintAlt(e.target.checked)} /> {t('طباعة الصيغ البديلة أيضاً', 'Also print alternatives')}</label>
              <button type="button" onClick={() => setOpen(false)}>{t('إغلاق', 'Close')}</button>
            </div>
            <h2 className="font-bold text-[16px] mb-2">{t('تقرير العلاقات', 'Relationship report')}</h2>
            <p className="mb-2">{t('هذه صيغ مرشحة تلائم النقاط، وليست دليلاً على القانون الذي ولّدها.', 'These are candidate formulas that fit the points, not proof of the law that produced them.')}</p>
            {!report.relations.length && <p>{t('لا توجد علاقة بين الأعمدة', 'No relationship exists between the columns')}</p>}
            {report.relations.filter((r) => r.best).map((main) => {
              const rest = report.relations.filter((r) => !r.best && r.target === main.target);
              return (<section key={main.target} style={{ breakInside: 'avoid' }}>
                {card(main)}
                {[true, false].map((arabic) => (
                  <div key={String(arabic)} lang={arabic ? 'ar' : 'en'} dir={arabic ? 'rtl' : 'ltr'} className="mb-3" style={{ breakInside: 'avoid' }}>
                    <b>{arabic ? 'الوصف بالعربية' : 'Description in English'}</b>
                    {describeRelation(main, data.names, data.cols, arabic).map((line) => <p key={line}>{line}</p>)}
                  </div>))}
                {rest.length > 0 && <details className={printAlt ? 'mb-3' : 'mb-3 rel-noprint'} open={printAlt || undefined}><summary className="cursor-pointer">{t(`صيغ بديلة (${rest.length})`, `Alternative models (${rest.length})`)}</summary>{rest.map(card)}</details>}
              </section>);
            })}
            {report.notes.map((n) => <p key={n.name}><bdi>{n.name}</bdi>: {status[n.status]}</p>)}
            {rel && (<>
              <label className="rel-noprint">{t('المحور الأفقي: ', 'Horizontal axis: ')}
                <select value={xName} onChange={(e) => setXName(e.target.value)}>{data.names.filter((n) => n !== rel.target).map((n) => <option key={n}>{n}</option>)}</select></label>
              <canvas ref={setCanvas} dir="ltr" style={{ width: '100%' }} />
            </>)}
          </div>
        </div>, document.body)}
    </div>
  );
};
