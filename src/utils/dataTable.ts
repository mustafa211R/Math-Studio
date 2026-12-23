import JSZip from 'jszip';
import { maxOf, parseCsv, toCsv } from '../engine/dataFunctions';

export type ColumnType = 'number' | 'string' | 'boolean' | 'date' | 'vector';

export interface DataColumn {
  name: string;
  type: ColumnType;
  nullable: boolean;
  unit?: string;
}

/** Variable-length-safe table: short rows are padded with null, nothing is ever dropped. */
export interface DataTable {
  columns: DataColumn[];
  rows: unknown[][];
}

export interface ColumnStats {
  column: string;
  type: ColumnType;
  count: number;
  missing: number;
  mean?: number;
  std?: number;
  min?: number;
  q1?: number;
  median?: number;
  q3?: number;
  max?: number;
  unique?: number;
}

const isMissing = (v: unknown) => v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v));
const DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?/;

function inferType(values: unknown[]): ColumnType {
  const present = values.filter((v) => !isMissing(v));
  if (!present.length) return 'string';
  if (present.every((v) => Array.isArray(v))) return 'vector';
  if (present.every((v) => typeof v === 'boolean')) return 'boolean';
  if (present.every((v) => typeof v === 'number')) return 'number';
  if (present.every((v) => typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v)))) return 'date';
  return 'string';
}

export function makeTable(header: string[] | null, data: unknown[][]): DataTable {
  const width = Math.max(header?.length ?? 0, maxOf(data.map((r) => r.length)), 0);
  const rows = data.map((r) => Array.from({ length: width }, (_, i) => (i < r.length ? r[i] : null)));
  const columns: DataColumn[] = Array.from({ length: width }, (_, i) => {
    const col = rows.map((r) => r[i]);
    return { name: header?.[i]?.trim() || `col${i + 1}`, type: inferType(col), nullable: col.some(isMissing) };
  });
  return { columns, rows };
}

/** Accepts a worksheet value: a matrix, a list, or a list of dictionaries. */
export function tableFromValue(value: unknown): DataTable | null {
  const v = value && typeof value === 'object' && typeof (value as { toArray?: () => unknown }).toArray === 'function'
    ? (value as { toArray: () => unknown }).toArray() : value;
  if (!Array.isArray(v) || v.length === 0) return null;
  if (v.every((r) => r && typeof r === 'object' && !Array.isArray(r))) {
    const keys = [...new Set(v.flatMap((r) => Object.keys(r as object)))];
    return makeTable(keys, v.map((r) => keys.map((k) => (r as Record<string, unknown>)[k] ?? null)));
  }
  if (v.every((r) => Array.isArray(r))) return makeTable(null, v as unknown[][]);
  if (v.every((x) => typeof x !== 'object' || x === null)) return makeTable(['value'], v.map((x) => [x]));
  return null;
}

/** CSV text → table. The first row is used as the header when `header` is true. */
export function tableFromCsv(text: string, delimiter = ',', header = true): DataTable {
  const parsed = parseCsv(text, delimiter).map((r) => r.map((c) => {
    const t = c.trim();
    if (t === '') return null;
    if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
    return Number.isFinite(Number(t)) ? Number(t) : c;
  }));
  if (!parsed.length) return { columns: [], rows: [] };
  return header ? makeTable(parsed[0].map((h) => String(h ?? '')), parsed.slice(1)) : makeTable(null, parsed);
}

export function tableToCsv(table: DataTable, delimiter = ',', bom = false): string {
  return toCsv([table.columns.map((c) => c.name), ...table.rows.map((r) => r.map((c) => (Array.isArray(c) ? JSON.stringify(c) : c)))], { delimiter, bom });
}

export function columnStats(table: DataTable): ColumnStats[] {
  return table.columns.map((col, i) => {
    const all = table.rows.map((r) => r[i]);
    const present = all.filter((v) => !isMissing(v));
    const base: ColumnStats = { column: col.name, type: col.type, count: present.length, missing: all.length - present.length };
    if (col.type === 'number') {
      const n = (present as number[]).slice().sort((a, b) => a - b);
      if (!n.length) return base;
      const mean = n.reduce((s, v) => s + v, 0) / n.length;
      const std = n.length > 1 ? Math.sqrt(n.reduce((s, v) => s + (v - mean) ** 2, 0) / (n.length - 1)) : 0;
      const q = (p: number) => { const pos = p * (n.length - 1); const lo = Math.floor(pos), hi = Math.ceil(pos); return n[lo] + (n[hi] - n[lo]) * (pos - lo); };
      return { ...base, mean, std, min: n[0], q1: q(0.25), median: q(0.5), q3: q(0.75), max: n[n.length - 1] };
    }
    return { ...base, unique: new Set(present.map((v) => JSON.stringify(v))).size };
  });
}

// ───────────────────────── minimal .xlsx writer (OOXML via JSZip) ─────────────────────────

const colLetter = (i: number) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
// eslint-disable-next-line no-control-regex
const xmlEscape = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface XlsxSheet { name: string; rows: unknown[][]; header?: boolean; }

const XLSX_MAX_ROWS = 1048576, XLSX_MAX_COLS = 16384;

function sheetXml(rows: unknown[][], header: boolean): string {
  if (rows.length > XLSX_MAX_ROWS) throw new Error(`Excel supports at most ${XLSX_MAX_ROWS} rows per sheet (this table has ${rows.length}). Export CSV instead.`);
  const body = rows.map((row, r) => {
    if (row.length > XLSX_MAX_COLS) throw new Error(`Excel supports at most ${XLSX_MAX_COLS} columns per sheet.`);
    const cells = row.map((v, c) => {
      const ref = `${colLetter(c)}${r + 1}`;
      const style = header && r === 0 ? ' s="1"' : '';
      if (isMissing(v)) return '';
      if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}"${style}><v>${v}</v></c>` : `<c r="${ref}"${style} t="inlineStr"><is><t>${v > 0 ? 'Infinity' : '-Infinity'}</t></is></c>`;
      if (typeof v === 'boolean') return `<c r="${ref}"${style} t="b"><v>${v ? 1 : 0}</v></c>`;
      const text = Array.isArray(v) || typeof v === 'object' ? JSON.stringify(v) : String(v);
      return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}">${cells}</row>`;
  }).join('');
  const cols = rows[0]?.length ? `<cols>${rows[0].map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(40, Math.max(10, ...rows.slice(0, 200).map((rw) => String(rw[i] ?? '').length + 2)))}" customWidth="1"/>`).join('')}</cols>` : '';
  const pane = header ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}${cols}<sheetData>${body}</sheetData></worksheet>`;
}

function safeSheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n, i) => {
    let base = n.replace(/[\[\]:*?/\\]/g, '_').trim().slice(0, 31) || `Sheet${i + 1}`;
    let name = base, k = 2;
    while (used.has(name.toLowerCase())) { const suffix = `_${k++}`; name = base.slice(0, 31 - suffix.length) + suffix; }
    used.add(name.toLowerCase());
    return name;
  });
}

export async function buildXlsx(sheets: XlsxSheet[]): Promise<Blob> {
  if (!sheets.length) throw new Error('A workbook needs at least one sheet.');
  const names = safeSheetNames(sheets.map((s) => s.name));
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xmlEscape(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.rows, s.header ?? true)));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Multi-sheet workbook: Data, Summary Stats, Metadata. */
export async function tableToXlsx(table: DataTable, meta: { source?: string; diagnostics?: string[] } = {}): Promise<Blob> {
  const stats = columnStats(table);
  const statHeader = ['column', 'type', 'count', 'missing', 'mean', 'std', 'min', 'q1', 'median', 'q3', 'max', 'unique'];
  return buildXlsx([
    { name: 'Data', rows: [table.columns.map((c) => c.name), ...table.rows] },
    { name: 'Summary Stats', rows: [statHeader, ...stats.map((s) => statHeader.map((h) => (s as unknown as Record<string, unknown>)[h] ?? null))] },
    { name: 'Metadata', rows: [
      ['column', 'type', 'nullable', 'unit'],
      ...table.columns.map((c) => [c.name, c.type, c.nullable, c.unit ?? null]),
      [], ['source', meta.source ?? 'Math Studio'], ['rows', table.rows.length], ['columns', table.columns.length], ['exported', new Date().toISOString()],
      ...(meta.diagnostics?.length ? [[], ['diagnostics'], ...meta.diagnostics.map((d) => [d])] : []),
    ], header: true },
  ]);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
