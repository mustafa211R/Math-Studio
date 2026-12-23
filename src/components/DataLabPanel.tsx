import React, { useEffect, useMemo, useRef, useState } from 'react';
import { VariableInfo } from '../types/ide';
import {
  DataTable, columnStats, downloadBlob, tableFromCsv, tableFromValue, tableToCsv, tableToXlsx, buildXlsx,
} from '../utils/dataTable';
import { ImageLabWindow } from './ImageLabWindow';
import { RelationsTab } from './RelationsTab';
import { ChartKind, drawChart } from '../utils/charts';
import { maxOf, minOf, sha256Hex, sha512Hex } from '../engine/dataFunctions';
import { evalSeries, usableNames, sanitizeIdentifier } from '../engine/seriesExpression';

type LabTab = 'relations' | 'table' | 'charts' | 'image' | 'crypto';

interface Props {
  variables: VariableInfo[];
  scope: Record<string, unknown>;
  lang: 'ar' | 'en';
  onInsertText: (text: string) => void;
}

const unwrap = (v: unknown): unknown => (v && typeof v === 'object' && typeof (v as { toArray?: () => unknown }).toArray === 'function' ? (v as { toArray: () => unknown }).toArray() : v);
const isNumVec = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number');
const isNumMat = (v: unknown): v is number[][] => Array.isArray(v) && v.length > 0 && v.every((r) => isNumVec(r)) && (v as number[][]).every((r) => r.length === (v as number[][])[0].length);

/** Numeric vectors/matrices available from the worksheet, including dictionary fields such as `tt.loss`. */
function collectData(variables: VariableInfo[], scope: Record<string, unknown>) {
  const vectors: Record<string, number[]> = {}, matrices: Record<string, number[][]> = {}, tables: Record<string, DataTable> = {};
  const visit = (name: string, raw: unknown, depth = 0) => {
    const v = unwrap(raw);
    if (isNumVec(v)) vectors[name] = v;
    else if (isNumMat(v)) { matrices[name] = v; }
    if (Array.isArray(v) && tableFromValue(v)) { const t = tableFromValue(v); if (t) tables[name] = t; }
    if (v && typeof v === 'object' && !Array.isArray(v) && depth < 1 && typeof (v as { _data?: unknown })._data === 'undefined') {
      const obj = v as Record<string, unknown>;
      Object.keys(obj).forEach((k) => visit(`${name}.${k}`, obj[k], depth + 1));
      const cols = Object.entries(obj).filter(([, x]) => isNumVec(unwrap(x)));
      if (cols.length > 1 && cols.every(([, x]) => (unwrap(x) as number[]).length === (unwrap(cols[0][1]) as number[]).length)) {
        const len = (unwrap(cols[0][1]) as number[]).length;
        const t = tableFromValue(Array.from({ length: len }, (_, i) => Object.fromEntries(cols.map(([k, x]) => [k, (unwrap(x) as number[])[i]]))));
        if (t) tables[name] = t;
      }
    }
  };
  variables.filter((x) => x.kind !== 'function').forEach((x) => visit(x.name, scope[x.name]));
  // matrices also work as 1-column tables; tableFromValue handled above
  return { vectors, matrices, tables };
}

const css = {
  box: { backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)', color: 'var(--ide-text-primary)' } as React.CSSProperties,
  btn: { backgroundColor: 'var(--ide-bg-hover)', color: 'var(--ide-text-bright)' } as React.CSSProperties,
};
const Btn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ children, ...p }) => (
  <button type="button" {...p} className="px-2 py-1 rounded-[3px] text-[11.5px] cursor-pointer disabled:opacity-40" style={css.btn}>{children}</button>
);
const Sel: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ children, ...p }) => (
  <select {...p} className="px-1.5 py-1 rounded-[3px] border text-[11.5px] max-w-[180px]" style={css.box}>{children}</select>
);

/** Text box with suggestions: type a list name (X) or an equation (Y = X[i]^2, X + 1, sin(X)). */
const SeriesInput: React.FC<{ value: string; onChange: (v: string) => void; names: string[]; placeholder: string; id: string; width?: number }> = ({ value, onChange, names, placeholder, id, width = 150 }) => (
  <>
    <input list={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck={false} dir="ltr"
      className="px-1.5 py-1 rounded-[3px] border text-[11.5px] font-mono" style={{ ...css.box, width, maxWidth: '100%' }} />
    <datalist id={id}>{names.map((n) => <option key={n} value={n} />)}</datalist>
  </>
);

const PAGE = 100;


// ───────────────────────────── Table ─────────────────────────────
const TableTab: React.FC<Props & { data: ReturnType<typeof collectData> }> = ({ data, lang, onInsertText, scope }) => {
  const ar = lang === 'ar';
  const [source, setSource] = useState('');
  const [table, setTable] = useState<DataTable | null>(null);
  const [label, setLabel] = useState('data');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [asc, setAsc] = useState(true);
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(0);
  const [delimiter, setDelimiter] = useState(',');
  const [bom, setBom] = useState(true);
  const [showStats, setShowStats] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [formula, setFormula] = useState('');

  /** Add a column computed from an equation, e.g. `Y = X[i]^2` or `Z = X + Y`.
   *  Works on the table's own numeric columns and on worksheet lists. With no table open, a new table is built from the lists the equation uses. */
  const addFormulaColumn = () => {
    const text = formula.trim(); if (!text) return;
    try {
      const vectors: Record<string, number[]> = { ...usableNames(data.vectors) };
      const colVec: Record<string, number[]> = {};
      if (table) table.columns.forEach((c, ci) => {
        if (c.type !== 'number') return;
        colVec[sanitizeIdentifier(c.name)] = table.rows.map((r) => (typeof r[ci] === 'number' ? (r[ci] as number) : NaN));
      });
      // Table columns shadow worksheet lists of the same name; if sizes differ the evaluator reports it.
      Object.assign(vectors, colVec);
      const scalars = Object.fromEntries(Object.entries(scope).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) as Record<string, number>;
      const r = evalSeries(text, vectors, scalars);
      const clean = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(15)) : null);
      let next: DataTable;
      if (table) {
        if (r.values.length !== table.rows.length) throw new Error(ar ? `طول النتيجة ${r.values.length} لا يساوي عدد الصفوف ${table.rows.length}.` : `Result has ${r.values.length} values but the table has ${table.rows.length} rows.`);
        let name = /=/.test(text) ? r.name : `f${table.columns.length + 1}`;
        if (table.columns.some((c) => c.name === name)) name = `${name}_${table.columns.length + 1}`;
        next = { columns: [...table.columns, { name, type: 'number', nullable: true }], rows: table.rows.map((row, i) => [...row, clean(r.values[i])]) };
      } else {
        const lead: { name: string; values: number[] }[] = [];
        if (r.xValues && r.xName) lead.push({ name: r.xName, values: r.xValues });
        else { lead.push({ name: r.indexName ?? 'i', values: r.values.map((_, i) => i) }); r.usedVectors.forEach((u) => lead.push({ name: u, values: vectors[u] })); }
        const resName = /=/.test(text) ? r.name : 'f';
        const cols = [...lead, { name: lead.some((l) => l.name === resName) ? `${resName}_out` : resName, values: r.values }];
        next = { columns: cols.map((c) => ({ name: c.name, type: 'number' as const, nullable: true })), rows: r.values.map((_, i) => cols.map((c) => clean(c.values[i]))) };
        setLabel(/=/.test(text) ? r.name : 'eq'); setSource('');
      }
      setTable(next); setPage(0);
      setMsg(ar ? `أُضيف العمود «${next.columns[next.columns.length - 1].name}» (${r.values.length} قيمة).` : `Added column “${next.columns[next.columns.length - 1].name}” (${r.values.length} values).`);
    } catch (e) { setMsg((e as Error).message); }
  };

  const loadVar = (name: string) => { setSource(name); const t = data.tables[name]; if (t) { setTable({ columns: t.columns.map((c) => ({ ...c })), rows: t.rows.map((r) => r.slice()) }); setLabel(name.replace(/\W+/g, '_')); setPage(0); setSortCol(null); setMsg(''); } };
  const importCsv = async (f: File) => {
    try {
      const text = await f.text();
      const t = tableFromCsv(text, delimiter === '\t' ? '\t' : delimiter);
      setTable(t); setLabel(f.name.replace(/\.[^.]+$/, '').replace(/\W+/g, '_') || 'data'); setSource(''); setPage(0); setSortCol(null);
      setMsg(ar ? `تم استيراد ${t.rows.length} صفاً و${t.columns.length} أعمدة.` : `Imported ${t.rows.length} rows × ${t.columns.length} columns.`);
    } catch (e) { setMsg((e as Error).message); }
  };

  const view = useMemo(() => {
    if (!table) return [] as { r: unknown[]; i: number }[];
    let rows = table.rows.map((r, i) => ({ r, i }));
    const q = filter.trim().toLowerCase();
    if (q) rows = rows.filter(({ r }) => r.some((c) => String(c ?? '').toLowerCase().includes(q)));
    if (sortCol !== null) {
      rows = rows.slice().sort((a, b) => {
        const x = a.r[sortCol], y = b.r[sortCol];
        if (x == null || x === '') return 1; if (y == null || y === '') return -1;
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return asc ? c : -c;
      });
    }
    return rows;
  }, [table, filter, sortCol, asc]);

  const pages = Math.max(1, Math.ceil(view.length / PAGE));
  const safePage = Math.min(page, pages - 1);
  const edit = (rowIdx: number, col: number, text: string) => {
    if (!table) return;
    const rows = table.rows.map((r) => r.slice());
    const t = text.trim();
    rows[rowIdx][col] = t === '' ? null : Number.isFinite(Number(t)) ? Number(t) : /^(true|false)$/i.test(t) ? t.toLowerCase() === 'true' : text;
    setTable({ ...table, rows });
  };
  const exportXlsx = async () => {
    if (!table) return;
    try { downloadBlob(await tableToXlsx(table, { source: source || label }), `${label}.xlsx`); setMsg(ar ? 'تم تصدير ملف Excel (البيانات، الإحصاءات، البيانات الوصفية).' : 'Exported workbook (Data, Summary Stats, Metadata).'); }
    catch (e) { setMsg((e as Error).message); }
  };
  const exportCsv = () => table && downloadBlob(new Blob([tableToCsv(table, delimiter, bom)], { type: 'text/csv;charset=utf-8' }), `${label}.csv`);
  const insert = () => {
    if (!table) return;
    const body = JSON.stringify(table.rows.map((r) => r.map((c) => (c === null ? null : c))));
    onInsertText(`${label || 'data'} = ${body}`);
  };
  const stats = table ? columnStats(table) : [];

  return (
    <div className="h-full flex flex-col min-h-0 text-[12px]">
      <div className="flex flex-wrap items-center gap-2 px-2 py-1.5 border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
        <Sel value={source} onChange={(e) => loadVar(e.target.value)} aria-label="source">
          <option value="">{ar ? 'اختر متغيراً…' : 'Pick a variable…'}</option>
          {Object.keys(data.tables).map((k) => <option key={k} value={k}>{k}</option>)}
        </Sel>
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCsv(f); e.target.value = ''; }} />
        <Btn onClick={() => fileRef.current?.click()}>{ar ? 'استيراد CSV' : 'Import CSV'}</Btn>
        <Sel value={delimiter} onChange={(e) => setDelimiter(e.target.value)} aria-label="delimiter">
          <option value=",">, </option><option value=";">;</option><option value={'\t'}>Tab</option><option value="|">|</option>
        </Sel>
        <label className="inline-flex items-center gap-1"><input type="checkbox" checked={bom} onChange={(e) => setBom(e.target.checked)} />{ar ? 'BOM لـ Excel' : 'UTF-8 BOM'}</label>
        <input value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }} placeholder={ar ? 'تصفية…' : 'Filter…'} className="px-1.5 py-1 rounded-[3px] border w-28 text-[11.5px]" style={css.box} />
        <SeriesInput id="dl-formula" value={formula} onChange={setFormula} names={Object.keys(usableNames(data.vectors))} placeholder={ar ? 'عمود من معادلة: Y = X[i]^2' : 'Equation column: Y = X[i]^2'} width={200} />
        <Btn disabled={!formula.trim()} onClick={addFormulaColumn}>{ar ? '+ عمود' : '+ Column'}</Btn>
        <Btn disabled={!table} onClick={() => setShowStats((s) => !s)}>{ar ? 'ملخص الأعمدة' : 'Column stats'}</Btn>
        <Btn disabled={!table} onClick={exportCsv}>CSV</Btn>
        <Btn disabled={!table} onClick={() => void exportXlsx()}>XLSX</Btn>
        <Btn disabled={!table} onClick={insert}>{ar ? 'إدراج في الورقة' : 'Insert in worksheet'}</Btn>
        {msg && <span style={{ color: 'var(--ide-text-muted)' }}>{msg}</span>}
      </div>
      {!table ? (
        <div className="p-3" style={{ color: 'var(--ide-text-muted)' }}>{ar ? 'اختر متغيراً (مصفوفة أو قائمة)، أو استورد CSV، أو اكتب معادلة مثل Y = X[i]^2 ثم «+ عمود» لإنشاء جدول منها.' : 'Pick a matrix/list variable, import a CSV, or type an equation such as Y = X[i]^2 and press “+ Column” to build a table from it.'}</div>
      ) : (
        <>
          {showStats && (
            <div className="overflow-auto max-h-[45%] border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
              <table className="w-full text-[11px] tabular-nums">
                <thead><tr>{['column', 'type', 'count', 'missing', 'mean', 'std', 'min', 'median', 'max'].map((h) => <th key={h} className="px-2 py-0.5 text-start">{h}</th>)}</tr></thead>
                <tbody>{stats.map((s) => <tr key={s.column}>{[s.column, s.type, s.count, s.missing, s.mean, s.std, s.min, s.median, s.max].map((c, i) => <td key={i} className="px-2 py-0.5">{typeof c === 'number' ? Number(c.toPrecision(5)) : (c ?? '')}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
          <div className="flex-1 overflow-auto min-h-0">
            <table className="text-[11.5px] tabular-nums border-collapse">
              <thead className="sticky top-0" style={{ backgroundColor: 'var(--ide-bg-panel)' }}>
                <tr><th className="px-2 py-0.5 opacity-60">#</th>{table.columns.map((c, i) => (
                  <th key={i} className="px-2 py-0.5 text-start cursor-pointer select-none whitespace-nowrap" onClick={() => { if (sortCol === i) setAsc(!asc); else { setSortCol(i); setAsc(true); } }}>
                    {c.name} <span className="opacity-50 text-[10px]">{c.type}{c.nullable ? '?' : ''}</span>{sortCol === i ? (asc ? ' ▲' : ' ▼') : ''}
                  </th>))}</tr>
              </thead>
              <tbody>
                {view.slice(safePage * PAGE, safePage * PAGE + PAGE).map(({ r, i }) => (
                  <tr key={i} className="border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                    <td className="px-2 opacity-50">{i + 1}</td>
                    {table.columns.map((_, c) => (
                      <td key={c} className="px-0">
                        <input defaultValue={r[c] === null || r[c] === undefined ? '' : Array.isArray(r[c]) ? JSON.stringify(r[c]) : String(r[c])} key={`${i}-${c}-${String(r[c])}`}
                          onBlur={(e) => { if (e.target.value !== String(r[c] ?? '')) edit(i, c, e.target.value); }}
                          className="bg-transparent px-2 py-0.5 w-full min-w-[72px] outline-none focus:bg-white/10" />
                      </td>))}
                  </tr>))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-2 px-2 py-1 border-t text-[11px]" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            <Btn disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>‹</Btn>
            <span>{ar ? `صفحة ${safePage + 1} من ${pages}` : `Page ${safePage + 1} / ${pages}`} · {view.length}{view.length !== table.rows.length ? ` / ${table.rows.length}` : ''} {ar ? 'صفاً' : 'rows'} · {table.columns.length} {ar ? 'أعمدة' : 'columns'}</span>
            <Btn disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>›</Btn>
          </div>
        </>
      )}
    </div>
  );
};

// ───────────────────────────── Charts ─────────────────────────────
const needXKind = (k: ChartKind) => k === 'scatter' || k === 'residuals';
const ChartsTab: React.FC<Props & { data: ReturnType<typeof collectData> }> = ({ data, lang, scope }) => {
  const ar = lang === 'ar';
  const names = Object.keys(data.vectors), mats = Object.keys(data.matrices);
  const [kind, setKind] = useState<ChartKind>('scatter');
  const [xv, setXv] = useState(''); const [yv, setYv] = useState(''); const [extra, setExtra] = useState<string[]>([]);
  const [mv, setMv] = useState(''); const [bins, setBins] = useState(0); const [trend, setTrend] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [extraText, setExtraText] = useState('');
  const cvs = useRef<HTMLCanvasElement>(null);
  const eqVectors = useMemo(() => usableNames(data.vectors), [data]);
  const scalars = useMemo(() => Object.fromEntries(Object.entries(scope).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) as Record<string, number>, [scope]);
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  useEffect(() => {
    if (!cvs.current) return;
    // A series is either an existing list or an equation evaluated over the lists
    // (e.g. `Y = X[i]^2`, `X + 1`, `sin(X)`).
    let evalError = '';
    const resolve = (text: string): { values: number[]; label: string; xValues?: number[]; xName?: string } | undefined => {
      const t = text.trim();
      if (!t) return undefined;
      if (data.vectors[t]) return { values: data.vectors[t], label: t };
      try {
        const r = evalSeries(t, eqVectors, scalars);
        return { values: r.values, label: /=/.test(t) ? r.name : t, xValues: r.xValues, xName: r.xName };
      } catch (e) { evalError = `${t}: ${(e as Error).message}`; return undefined; }
    };
    const ys = resolve(yv);
    const xs = needXKind(kind) ? resolve(xv) : undefined;
    const xVals = xs?.values ?? ys?.xValues;
    const xLabel = xs?.label ?? ys?.xName ?? xv;
    const input = kind === 'heatmap'
      ? { kind, matrix: data.matrices[mv], title: mv, labels: data.matrices[mv]?.map((_, i) => String(i)) }
      : kind === 'line'
        ? { kind, series: [yv, ...extra].filter(Boolean).map((n) => { const r = resolve(n); return { name: r?.label ?? n, values: r?.values ?? [] }; }), title: ar ? 'منحنى التدريب' : 'Series', xLabel: ar ? 'الحقبة / الخطوة' : 'epoch / step' }
        : kind === 'histogram' || kind === 'qq'
          ? { kind, y: ys?.values, bins: bins || undefined, title: ys?.label ?? yv, xLabel: ys?.label ?? yv }
          : { kind, x: xVals, y: ys?.values, trendline: trend, xLabel, yLabel: ys?.label ?? yv, title: kind === 'residuals' ? (ar ? 'البواقي' : 'Residuals') : `${ys?.label ?? yv} vs ${xLabel}` };
    const drawErr = drawChart(cvs.current, input as never, dark);
    setErr(evalError || drawErr);
  }, [kind, xv, yv, extra, mv, bins, trend, data, dark, ar, eqVectors, scalars]);

  const needX = kind === 'scatter' || kind === 'residuals';
  const kinds: [ChartKind, string, string][] = [
    ['scatter', 'نقاط + خط اتجاه', 'Scatter + trend'], ['residuals', 'البواقي', 'Residuals'], ['histogram', 'مدرج تكراري', 'Histogram'],
    ['qq', 'QQ', 'QQ plot'], ['line', 'منحنى تدريب / سلاسل', 'Loss / training curve'], ['heatmap', 'خريطة حرارية (confusion)', 'Heatmap (confusion matrix)'],
  ];
  const exportPng = () => cvs.current?.toBlob((b) => b && downloadBlob(b, `chart-${kind}.png`));
  return (
    <div className="h-full flex flex-col min-h-0 text-[12px]">
      <div className="flex flex-wrap items-center gap-2 px-2 py-1.5 border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
        <Sel value={kind} onChange={(e) => setKind(e.target.value as ChartKind)}>{kinds.map(([k, a, e]) => <option key={k} value={k}>{ar ? a : e}</option>)}</Sel>
        {kind === 'heatmap' ? (
          <Sel value={mv} onChange={(e) => setMv(e.target.value)}><option value="">{ar ? 'مصفوفة…' : 'matrix…'}</option>{mats.map((n) => <option key={n}>{n}</option>)}</Sel>
        ) : (<>
          {needX && <SeriesInput id="dl-x" value={xv} onChange={setXv} names={names} placeholder={ar ? 'x: قائمة أو معادلة' : 'x: list or equation'} />}
          <SeriesInput id="dl-y" value={yv} onChange={setYv} names={names} placeholder={needX ? (ar ? 'y: مثال Y = X[i]^2' : 'y: e.g. Y = X[i]^2') : (ar ? 'البيانات: قائمة أو معادلة' : 'data: list or equation')} width={190} />
        </>)}
        {kind === 'line' && <>
          <SeriesInput id="dl-extra" value={extraText} onChange={setExtraText} names={names} placeholder={ar ? '+ سلسلة (قائمة/معادلة)' : '+ series (list/equation)'} />
          <Btn disabled={!extraText.trim()} onClick={() => { setExtra([...extra, extraText.trim()]); setExtraText(''); }}>{ar ? 'إضافة' : 'Add'}</Btn>
        </>}
        {kind === 'line' && extra.length > 0 && <Btn onClick={() => setExtra([])}>{ar ? 'مسح السلاسل' : 'Clear extra'}</Btn>}
        {kind === 'histogram' && <input type="number" min={0} value={bins} onChange={(e) => setBins(Number(e.target.value))} className="w-16 px-1.5 py-1 border rounded-[3px] text-[11.5px]" style={css.box} title={ar ? 'عدد الحاويات (0 = تلقائي)' : 'bins (0 = auto)'} />}
        {kind === 'scatter' && <label className="inline-flex items-center gap-1"><input type="checkbox" checked={trend} onChange={(e) => setTrend(e.target.checked)} />{ar ? 'خط اتجاه' : 'Trendline'}</label>}
        <Btn onClick={exportPng}>PNG</Btn>
      </div>
      <div className="flex-1 min-h-0 p-2 relative">
        {names.length === 0 && mats.length === 0 && !yv.trim() && <div className="absolute inset-0 p-4" style={{ color: 'var(--ide-text-muted)' }}>{ar ? 'عرّف متغيرات رقمية في ورقة العمل (مثل x = [1,2,3] أو tt = training_trace(...)) لتظهر هنا.' : 'Define numeric variables in the worksheet (e.g. x = [1,2,3] or tt = training_trace(...)) and they appear here.'}</div>}
        <canvas ref={cvs} className="w-full h-full rounded border" style={{ borderColor: 'var(--ide-border)' }} />
        {err && <div className="absolute top-3 start-4 text-[11.5px] px-2 py-1 rounded" style={{ backgroundColor: 'var(--ide-bg-hover)' }}>{err}</div>}
      </div>
    </div>
  );
};


// ───────────────────────────── matrix export helpers ─────────────────────────────
interface MatrixChannel { label: string; m: number[][] }
const matrixToTxt = (chs: MatrixChannel[]) => chs.map((c) => `${chs.length > 1 ? `# ${c.label} (${c.m.length}x${c.m[0]?.length ?? 0})\n` : ''}${c.m.map((r) => r.join(' ')).join('\n')}`).join('\n\n') + '\n';
const matrixToCsv = (chs: MatrixChannel[]) => chs.map((c) => `${chs.length > 1 ? `# ${c.label}\r\n` : ''}${c.m.map((r) => r.join(',')).join('\r\n')}`).join('\r\n\r\n') + '\r\n';
const escHtml = (x: string) => x.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
function matrixToHtml(name: string, chs: MatrixChannel[]): string {
  const tint = (label: string, v: number, lo: number, hi: number) => {
    const g = Math.round(((v - lo) / (hi - lo || 1)) * 255);
    const [r, gg, b] = label === 'R' ? [g, 0, 0] : label === 'G' ? [0, g, 0] : label === 'B' ? [0, 0, g] : [g, g, g];
    return { bg: `rgb(${r},${gg},${b})`, fg: g > 140 && label !== 'B' ? '#000' : g > 200 ? '#000' : '#fff' };
  };
  const tables = chs.map((c) => {
    const flat = c.m.flat(); const lo = minOf(flat), hi = maxOf(flat);
    const rows = c.m.map((r, y) => `<tr><th>${y}</th>${r.map((v) => { const t = tint(c.label, v, lo, hi); return `<td style="background:${t.bg};color:${t.fg}">${v}</td>`; }).join('')}</tr>`).join('');
    const head = `<tr><th></th>${(c.m[0] ?? []).map((_, x) => `<th>${x}</th>`).join('')}</tr>`;
    return `<h2>${escHtml(c.label)} <small>${c.m.length}×${c.m[0]?.length ?? 0}</small></h2><div class="w"><table>${head}${rows}</table></div>`;
  }).join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(name)}</title>
<style>body{font:14px system-ui,sans-serif;margin:16px}.w{overflow:auto;max-width:100%}table{border-collapse:collapse;font:12px ui-monospace,monospace}td,th{border:1px solid #8884;padding:2px 6px;text-align:right}th{background:#8882}small{opacity:.6;font-weight:400}</style></head><body><h1>${escHtml(name)}</h1>${tables}</body></html>`;
}
/** Export bar for a matrix: show in the editor, TXT, Excel, CSV, HTML. */
const MatrixExportBar: React.FC<{ name: string; channels: () => MatrixChannel[] | null; ar: boolean; onShow: () => void; onDone: (m: string) => void }> = ({ name, channels, ar, onShow, onDone }) => {
  const go = async (kind: 'txt' | 'csv' | 'xlsx' | 'html') => {
    try {
      const chs = channels(); if (!chs || !chs.length) return;
      if (kind === 'txt') downloadBlob(new Blob([matrixToTxt(chs)], { type: 'text/plain;charset=utf-8' }), `${name}.txt`);
      else if (kind === 'csv') downloadBlob(new Blob(['\ufeff' + matrixToCsv(chs)], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
      else if (kind === 'html') downloadBlob(new Blob([matrixToHtml(name, chs)], { type: 'text/html;charset=utf-8' }), `${name}.html`);
      else downloadBlob(await buildXlsx(chs.map((c) => ({ name: c.label.slice(0, 31), rows: c.m as unknown[][] }))), `${name}.xlsx`);
      onDone(ar ? `تم تصدير ${kind.toUpperCase()}.` : `Exported ${kind.toUpperCase()}.`);
    } catch (e) { onDone((e as Error).message); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={ar ? 'تصدير المصفوفة' : 'Export matrix'}>
      <b>{ar ? 'تصدير المصفوفة:' : 'Export matrix:'}</b>
      <Btn onClick={onShow}>{ar ? 'عرض في المحرر' : 'Show in Editor'}</Btn>
      <Btn onClick={() => void go('txt')}>TXT</Btn>
      <Btn onClick={() => void go('xlsx')}>Excel</Btn>
      <Btn onClick={() => void go('csv')}>CSV</Btn>
      <Btn onClick={() => void go('html')}>HTML</Btn>
    </div>
  );
};

// ───────────────────────────── Image ─────────────────────────────
const IMG_WARN_PIXELS = 40000;
const ImageTab: React.FC<Props & { data: ReturnType<typeof collectData> }> = ({ data, lang, onInsertText }) => {
  const ar = lang === 'ar';
  const [info, setInfo] = useState<{ w: number; h: number; name: string } | null>(null);
  const [scale, setScale] = useState(100);
  const [mode, setMode] = useState<'gray' | 'rgb'>('gray');
  const [msg, setMsg] = useState('');
  const [mv, setMv] = useState('');
  const srcRef = useRef<HTMLImageElement | null>(null);
  const prev = useRef<HTMLCanvasElement>(null);
  const out = useRef<HTMLCanvasElement>(null);

  const dims = info ? { w: Math.max(1, Math.round((info.w * scale) / 100)), h: Math.max(1, Math.round((info.h * scale) / 100)) } : null;
  const pixels = dims ? dims.w * dims.h : 0;

  const load = (f: File) => {
    const url = URL.createObjectURL(f); const img = new Image();
    img.onload = () => { srcRef.current = img; setInfo({ w: img.naturalWidth, h: img.naturalHeight, name: f.name.replace(/\.[^.]+$/, '').replace(/\W+/g, '_') || 'img' }); setScale(100); URL.revokeObjectURL(url); setMsg(''); };
    img.onerror = () => setMsg(ar ? 'تعذّر قراءة الصورة (PNG/JPEG/WebP).' : 'Could not read the image (PNG/JPEG/WebP).');
    img.src = url;
  };
  const pixelsData = () => {
    if (!srcRef.current || !dims) return null;
    const c = document.createElement('canvas'); c.width = dims.w; c.height = dims.h;
    const ctx = c.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(srcRef.current, 0, 0, dims.w, dims.h);
    return ctx.getImageData(0, 0, dims.w, dims.h);
  };
  useEffect(() => {
    if (!prev.current || !srcRef.current || !dims) return;
    prev.current.width = dims.w; prev.current.height = dims.h;
    prev.current.getContext('2d')!.drawImage(srcRef.current, 0, 0, dims.w, dims.h);
  }, [dims?.w, dims?.h, info]); // eslint-disable-line react-hooks/exhaustive-deps

  const channels = () => {
    const d = pixelsData(); if (!d) return null;
    const mk = () => Array.from({ length: d.height }, () => new Array<number>(d.width).fill(0));
    const R = mk(), G = mk(), B = mk(), Y = mk();
    for (let y = 0; y < d.height; y++) for (let x = 0; x < d.width; x++) {
      const i = (y * d.width + x) * 4; R[y][x] = d.data[i]; G[y][x] = d.data[i + 1]; B[y][x] = d.data[i + 2];
      Y[y][x] = Math.round(0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2]);
    }
    return { R, G, B, Y };
  };
  const matText = (m: number[][]) => `[${m.map((r) => `[${r.join(',')}]`).join(',')}]`;
  const insert = () => {
    const ch = channels(); if (!ch || !info) return;
    if (mode === 'gray') onInsertText(`${info.name} = ${matText(ch.Y)}`);
    else onInsertText(`${info.name}_R = ${matText(ch.R)}\n${info.name}_G = ${matText(ch.G)}\n${info.name}_B = ${matText(ch.B)}`);
    setMsg(ar ? `أُدرجت المصفوفة (${dims!.h}×${dims!.w}).` : `Inserted ${dims!.h}×${dims!.w} matrix.`);
  };
  const summary = async (xlsx: boolean) => {
    const ch = channels(); if (!ch || !info) return;
    const st = (n: string, m: number[][]) => { const f = m.flat(); const mean = f.reduce((s, v) => s + v, 0) / f.length; return [n, f.length, minOf(f), maxOf(f), mean, Math.sqrt(f.reduce((s, v) => s + (v - mean) ** 2, 0) / f.length)]; };
    const rows: unknown[][] = [['channel', 'pixels', 'min', 'max', 'mean', 'std'], st('R', ch.R), st('G', ch.G), st('B', ch.B), st('gray', ch.Y)];
    if (xlsx) {
      const hist = Array.from({ length: 256 }, (_, v) => [v, ...['R', 'G', 'B', 'Y'].map((k) => (ch as Record<string, number[][]>)[k].flat().filter((x) => x === v).length)]);
      downloadBlob(await buildXlsx([{ name: 'Channel summary', rows }, { name: 'Histogram', rows: [['value', 'R', 'G', 'B', 'gray'], ...hist] }]), `${info.name}-channels.xlsx`);
    } else downloadBlob(new Blob([rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv' }), `${info.name}-channels.csv`);
  };
  const renderMatrix = () => {
    const m = data.matrices[mv]; if (!m || !out.current) return;
    const flat = m.flat(); const lo = minOf(flat), hi = maxOf(flat); const span = hi - lo || 1;
    out.current.width = m[0].length; out.current.height = m.length;
    const ctx = out.current.getContext('2d')!; const im = ctx.createImageData(m[0].length, m.length);
    m.forEach((row, y) => row.forEach((v, x) => { const g = Math.round(((v - lo) / span) * 255); const i = (y * m[0].length + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = g; im.data[i + 3] = 255; }));
    ctx.putImageData(im, 0, 0);
    setMsg(ar ? `رُسمت المصفوفة بعد تطبيع [${Number(lo.toPrecision(4))}, ${Number(hi.toPrecision(4))}] إلى 0–255.` : `Rendered with data range [${Number(lo.toPrecision(4))}, ${Number(hi.toPrecision(4))}] mapped to 0–255.`);
  };
  return (
    <div className="h-full overflow-auto p-2 text-[12px] flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="px-2 py-1 rounded-[3px] cursor-pointer text-[11.5px]" style={css.btn}>
          {ar ? 'اختر صورة' : 'Choose image'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = ''; }} />
        </label>
        {info && <>
          <span>{info.w}×{info.h}px → {dims!.w}×{dims!.h}</span>
          <label className="inline-flex items-center gap-1">{ar ? 'التحجيم' : 'Resize'} <input type="range" min={1} max={100} value={scale} onChange={(e) => setScale(Number(e.target.value))} /> {scale}%</label>
          <Sel value={mode} onChange={(e) => setMode(e.target.value as 'gray' | 'rgb')}><option value="gray">{ar ? 'تدرج رمادي (H×W)' : 'Grayscale (H×W)'}</option><option value="rgb">RGB ({ar ? '3 مصفوفات' : '3 matrices'})</option></Sel>
          <Btn onClick={insert}>{ar ? 'إدراج كمصفوفة في الورقة' : 'Insert matrix in worksheet'}</Btn>
          <Btn onClick={() => void summary(false)}>{ar ? 'ملخص القنوات CSV' : 'Channel CSV'}</Btn>
          <Btn onClick={() => void summary(true)}>{ar ? 'ملخص القنوات XLSX' : 'Channel XLSX'}</Btn>
        </>}
      </div>
      {info && <MatrixExportBar name={info.name} ar={ar} onShow={insert} onDone={setMsg}
        channels={() => { const ch = channels(); if (!ch) return null; return mode === 'gray' ? [{ label: 'gray', m: ch.Y }] : [{ label: 'R', m: ch.R }, { label: 'G', m: ch.G }, { label: 'B', m: ch.B }]; }} />}
      {info && pixels > IMG_WARN_PIXELS && <div className="px-2 py-1 rounded" style={{ backgroundColor: 'rgba(217,119,6,.18)' }}>{ar ? `تنبيه: ${pixels.toLocaleString()} بكسل — الإدراج في الورقة سيكون بطيئاً. لا يُقتطع أي جزء؛ قلّل التحجيم إن أردت.` : `Heads-up: ${pixels.toLocaleString()} pixels — inserting into the worksheet will be slow. Nothing is clipped; lower the resize if you prefer.`}</div>}
      <div className="flex flex-wrap gap-4 items-start">
        <canvas ref={prev} style={{ imageRendering: 'pixelated', maxWidth: 260, maxHeight: 200, border: '1px solid var(--ide-border)' }} className={info ? '' : 'hidden'} />
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Sel value={mv} onChange={(e) => setMv(e.target.value)}><option value="">{ar ? 'مصفوفة من الورقة…' : 'matrix from worksheet…'}</option>{Object.keys(data.matrices).map((n) => <option key={n}>{n}</option>)}</Sel>
            <Btn disabled={!mv} onClick={renderMatrix}>{ar ? 'عرض كصورة' : 'Render as image'}</Btn>
            <Btn disabled={!mv} onClick={() => out.current?.toBlob((b) => b && downloadBlob(b, `${mv}.png`))}>PNG</Btn>
          </div>
          {mv && data.matrices[mv] && <MatrixExportBar name={mv.replace(/\W+/g, '_')} ar={ar} onShow={() => onInsertText(`${mv.replace(/\W+/g, '_')}_copy = ${matText(data.matrices[mv])}`)} onDone={setMsg} channels={() => [{ label: mv.replace(/\W+/g, '_').slice(0, 31), m: data.matrices[mv] }]} />}
          <canvas ref={out} style={{ imageRendering: 'pixelated', maxWidth: 260, maxHeight: 200, border: '1px solid var(--ide-border)' }} />
        </div>
      </div>
      <div style={{ color: 'var(--ide-text-muted)' }}>{msg || (ar ? 'تُعالَج الصور محلياً في المتصفح ولا تُرسل إلى أي خادم. بعد الإدراج استعمل crop, resize, flip, threshold, convolution2d, edge_sobel, histogram.' : 'Images are processed locally in your browser and never uploaded. After inserting, use crop, resize, flip, threshold, convolution2d, edge_sobel, histogram.')}</div>
    </div>
  );
};

// ───────────────────────────── Crypto (Web Crypto) ─────────────────────────────
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b instanceof Uint8Array ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer : b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h: string) => Uint8Array.from(h.replace(/\s+/g, '').match(/../g) ?? [], (x) => parseInt(x, 16));
const b64 = (b: ArrayBuffer) => btoa(Array.from(new Uint8Array(b), (c) => String.fromCharCode(c)).join(''));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const CryptoTab: React.FC<Props> = ({ lang }) => {
  const ar = lang === 'ar';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const [text, setText] = useState('Hello Math Studio');
  const [aesKey, setAesKey] = useState<CryptoKey | null>(null);
  const [aesOut, setAesOut] = useState(''); const [aesPlain, setAesPlain] = useState('');
  const [rsaPair, setRsaPair] = useState<CryptoKeyPair | null>(null);
  const [rsaOut, setRsaOut] = useState(''); const [rsaInfo, setRsaInfo] = useState('');
  const [log, setLog] = useState('');
  const run = async (fn: () => Promise<void>) => { try { await fn(); } catch (e) { setLog(`${ar ? 'خطأ' : 'Error'}: ${(e as Error).message || 'operation failed (wrong key or modified data)'}`); } };
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
  if (!subtle) return <div className="p-3">{ar ? 'Web Crypto غير متاح (يتطلب HTTPS أو localhost).' : 'Web Crypto is unavailable (needs HTTPS or localhost).'}</div>;

  const genAes = () => run(async () => { const k = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']); setAesKey(k); setLog(`AES-256 key: ${hex(await subtle.exportKey('raw', k))}`); });
  const aesEnc = () => run(async () => {
    if (!aesKey) throw new Error(ar ? 'ولّد مفتاحاً أولاً.' : 'Generate a key first.');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, enc.encode(text));
    setAesOut(hex(iv) + hex(ct)); setLog(ar ? 'IV عشوائي (12 بايت) + نص مشفّر + وسم التوثيق (16 بايت).' : 'Random 12-byte IV + ciphertext + 16-byte auth tag.');
  });
  const aesDec = () => run(async () => {
    if (!aesKey) throw new Error(ar ? 'ولّد مفتاحاً أولاً.' : 'Generate a key first.');
    const raw = unhex(aesOut);
    setAesPlain(dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, aesKey, raw.slice(12))));
  });
  const genRsa = () => run(async () => {
    setLog(ar ? 'جارٍ توليد مفتاح RSA-2048…' : 'Generating RSA-2048 key…');
    const kp = await subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
    setRsaPair(kp);
    const jwk = await subtle.exportKey('jwk', kp.publicKey);
    setRsaInfo(`n (${ar ? 'أول 48 حرفاً' : 'first 48 chars'}): ${(jwk.n ?? '').slice(0, 48)}…  e = 65537`); setLog('RSA-OAEP 2048 / SHA-256');
  });
  const rsaEnc = () => run(async () => { if (!rsaPair) throw new Error(ar ? 'ولّد زوج مفاتيح أولاً.' : 'Generate a key pair first.'); setRsaOut(b64(await subtle.encrypt({ name: 'RSA-OAEP' }, rsaPair.publicKey, enc.encode(text)))); });
  const rsaDec = () => run(async () => { if (!rsaPair) throw new Error(ar ? 'ولّد زوج مفاتيح أولاً.' : 'Generate a key pair first.'); setLog(`${ar ? 'النص المفكوك' : 'Decrypted'}: ${dec.decode(await subtle.decrypt({ name: 'RSA-OAEP' }, rsaPair.privateKey, unb64(rsaOut)))}`); });
  const hashes = () => run(async () => {
    const d = enc.encode(text);
    setLog(`SHA-256 (Web Crypto): ${hex(await subtle.digest('SHA-256', d))}\nSHA-512 (Web Crypto): ${hex(await subtle.digest('SHA-512', d))}\nSHA-256 (worksheet): ${sha256Hex(text)}\nSHA-512 (worksheet): ${sha512Hex(text)}`);
  });
  return (
    <div className="h-full overflow-auto p-2 text-[12px] flex flex-col gap-2">
      <div className="px-2 py-1 rounded" style={{ backgroundColor: 'rgba(0,122,204,.15)' }}>{ar ? 'عروض تعليمية باستخدام Web Crypto القياسي في المتصفح. المفاتيح تبقى في الذاكرة فقط ولا تُحفظ. الشيفرات الكلاسيكية (قيصر، فيجنر…) تعليمية وغير آمنة.' : 'Educational demos on the browser’s standard Web Crypto API. Keys live in memory only and are never saved. Classical ciphers (Caesar, Vigenère…) are for teaching and are not secure.'}</div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} className="px-2 py-1 rounded border w-full" style={css.box} dir="auto" />
      <div className="flex flex-wrap gap-2 items-center"><b>AES-256-GCM</b><Btn onClick={() => void genAes()}>{ar ? 'توليد مفتاح' : 'Generate key'}</Btn><Btn onClick={() => void aesEnc()}>{ar ? 'تشفير' : 'Encrypt'}</Btn><Btn onClick={() => void aesDec()}>{ar ? 'فك التشفير' : 'Decrypt'}</Btn></div>
      <input value={aesOut} onChange={(e) => setAesOut(e.target.value)} placeholder="hex(iv ‖ ciphertext ‖ tag)" className="px-2 py-1 rounded border w-full font-mono text-[11px]" style={css.box} />
      {aesPlain && <div>{ar ? 'النص المفكوك' : 'Decrypted'}: <b dir="auto">{aesPlain}</b></div>}
      <div className="flex flex-wrap gap-2 items-center"><b>RSA-OAEP 2048</b><Btn onClick={() => void genRsa()}>{ar ? 'توليد زوج مفاتيح' : 'Generate key pair'}</Btn><Btn onClick={() => void rsaEnc()}>{ar ? 'تشفير بالمفتاح العام' : 'Encrypt (public)'}</Btn><Btn onClick={() => void rsaDec()}>{ar ? 'فك بالمفتاح الخاص' : 'Decrypt (private)'}</Btn></div>
      {rsaInfo && <div className="font-mono text-[11px] break-all">{rsaInfo}</div>}
      <input value={rsaOut} onChange={(e) => setRsaOut(e.target.value)} placeholder="base64 ciphertext" className="px-2 py-1 rounded border w-full font-mono text-[11px]" style={css.box} />
      <div className="flex gap-2 items-center"><b>SHA-2</b><Btn onClick={() => void hashes()}>{ar ? 'احسب التجزئة' : 'Hash text'}</Btn></div>
      {log && <pre className="whitespace-pre-wrap break-all font-mono text-[11px] p-2 rounded" style={{ backgroundColor: 'var(--ide-bg-hover)' }}>{log}</pre>}
    </div>
  );
};

// ───────────────────────────── shell ─────────────────────────────
export const DataLabPanel: React.FC<Props> = (props) => {
  const [tab, setTab] = useState<LabTab>('table');
  const data = useMemo(() => collectData(props.variables, props.scope), [props.variables, props.scope]);
  const ar = props.lang === 'ar';
  const tabs: [LabTab, string][] = [['table', ar ? 'الجدول' : 'Table'], ['relations', ar ? 'العلاقات' : 'Relationships'], ['charts', ar ? 'المخططات' : 'Charts'], ['image', ar ? 'الصور' : 'Image'], ['crypto', ar ? 'التشفير' : 'Crypto']];
  return (
    <div className="h-full flex flex-col min-h-0 datalab-root">
      <div className="flex gap-1 px-2 pt-1 shrink-0 datalab-tabs">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className="px-2.5 py-0.5 rounded-t text-[11.5px] cursor-pointer"
            style={{ backgroundColor: tab === id ? 'var(--ide-bg-hover)' : 'transparent', color: tab === id ? 'var(--ide-text-bright)' : 'var(--ide-text-muted)' }}>{label}</button>))}
      </div>
      <div className="flex-1 min-h-0">
        {tab === 'table' && <TableTab {...props} data={data} />}
        {tab === 'image' && <ImageLabWindow lang={props.lang} onInsertText={props.onInsertText} />}
        {tab === 'relations' && <RelationsTab lang={props.lang} onInsertText={props.onInsertText} />}
        {tab === 'charts' && <ChartsTab {...props} data={data} />}
        {tab === 'image' && <ImageTab {...props} data={data} />}
        {tab === 'crypto' && <CryptoTab {...props} />}
      </div>
    </div>
  );
};
