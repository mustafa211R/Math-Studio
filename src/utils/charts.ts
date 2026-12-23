/** Canvas chart drawing. Axis ranges are always derived from the data (with padding), never fixed. */

export type ChartKind = 'scatter' | 'histogram' | 'residuals' | 'qq' | 'line' | 'heatmap';

export interface ChartInput {
  kind: ChartKind;
  title?: string;
  x?: number[];
  y?: number[];
  series?: { name: string; values: number[] }[];
  matrix?: number[][];
  labels?: string[];
  bins?: number;
  trendline?: boolean;
  xLabel?: string;
  yLabel?: string;
}

import { maxOf, minOf } from '../engine/dataFunctions';

const PALETTE = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0891b2'];
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

function ols(x: number[], y: number[]) {
  const mx = mean(x), my = mean(y);
  const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
  const slope = sxx === 0 ? 0 : x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / sxx;
  return { slope, intercept: my - slope * mx };
}

/** Inverse standard normal CDF (Acklam's rational approximation, rel. error < 1.2e-9). */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

const niceTicks = (lo: number, hi: number, n = 5) => {
  const span = hi - lo || 1; const raw = span / n; const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
};
const fmt = (v: number) => (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(1) : String(Number(v.toPrecision(4))));

export function drawChart(canvas: HTMLCanvasElement, input: ChartInput, dark: boolean, dpr = window.devicePixelRatio || 1): string | null {
  const W = canvas.clientWidth || 520, H = canvas.clientHeight || 300;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d'); if (!ctx) return 'Canvas is not available.';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const fg = dark ? '#d4d4d8' : '#27272a', grid = dark ? '#3f3f46' : '#e4e4e7';
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = dark ? '#18181b' : '#ffffff'; ctx.fillRect(0, 0, W, H);
  const m = { l: 52, r: 14, t: input.title ? 28 : 12, b: 38 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = fg; ctx.textBaseline = 'middle';
  if (input.title) { ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(input.title, W / 2, 13); ctx.font = '11px system-ui'; }

  const frame = (xr: [number, number], yr: [number, number]) => {
    const pad = (r: [number, number]): [number, number] => { const s = (r[1] - r[0]) || Math.abs(r[0]) || 1; return [r[0] - s * 0.06, r[1] + s * 0.06]; };
    const [x0, x1] = pad(xr), [y0, y1] = pad(yr);
    const tx = (v: number) => m.l + ((v - x0) / (x1 - x0)) * pw, ty = (v: number) => m.t + ph - ((v - y0) / (y1 - y0)) * ph;
    ctx.strokeStyle = grid; ctx.lineWidth = 1; ctx.textAlign = 'right';
    niceTicks(y0, y1).forEach((v) => { ctx.beginPath(); ctx.moveTo(m.l, ty(v)); ctx.lineTo(m.l + pw, ty(v)); ctx.stroke(); ctx.fillText(fmt(v), m.l - 5, ty(v)); });
    ctx.textAlign = 'center';
    niceTicks(x0, x1).forEach((v) => { ctx.beginPath(); ctx.moveTo(tx(v), m.t); ctx.lineTo(tx(v), m.t + ph); ctx.stroke(); ctx.fillText(fmt(v), tx(v), m.t + ph + 12); });
    ctx.strokeStyle = fg; ctx.strokeRect(m.l, m.t, pw, ph);
    if (input.xLabel) ctx.fillText(input.xLabel, m.l + pw / 2, H - 9);
    if (input.yLabel) { ctx.save(); ctx.translate(11, m.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(input.yLabel, 0, 0); ctx.restore(); }
    return { tx, ty };
  };
  const dots = (xs: number[], ys: number[], tx: (v: number) => number, ty: (v: number) => number, color: string) => {
    ctx.fillStyle = color + 'cc'; xs.forEach((x, i) => { ctx.beginPath(); ctx.arc(tx(x), ty(ys[i]), 3.2, 0, Math.PI * 2); ctx.fill(); });
  };
  const line = (x0: number, y0: number, x1: number, y1: number, tx: (v: number) => number, ty: (v: number) => number, color: string, dash: number[] = []) => {
    ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(tx(x0), ty(y0)); ctx.lineTo(tx(x1), ty(y1)); ctx.stroke(); ctx.setLineDash([]);
  };
  const finite = (a: number[]) => a.filter(Number.isFinite);

  switch (input.kind) {
    case 'scatter': case 'residuals': {
      const x = input.x, y = input.y;
      if (!x?.length || !y?.length) return 'Choose x and y data.';
      if (x.length !== y.length) return `x has ${x.length} values but y has ${y.length}.`;
      const f = ols(x, y);
      const ys = input.kind === 'residuals' ? y.map((v, i) => v - (f.slope * x[i] + f.intercept)) : y;
      const { tx, ty } = frame([minOf(x), maxOf(x)], [input.kind === 'residuals' ? Math.min(0, minOf(ys)) : minOf(ys), input.kind === 'residuals' ? Math.max(0, maxOf(ys)) : maxOf(ys)]);
      dots(x, ys, tx, ty, PALETTE[0]);
      const xmin = minOf(x), xmax = maxOf(x);
      if (input.kind === 'residuals') line(xmin, 0, xmax, 0, tx, ty, PALETTE[1], [5, 4]);
      else if (input.trendline) { line(xmin, f.slope * xmin + f.intercept, xmax, f.slope * xmax + f.intercept, tx, ty, PALETTE[1]); ctx.textAlign = 'left'; ctx.fillStyle = PALETTE[1]; ctx.fillText(`y = ${fmt(f.slope)}x + ${fmt(f.intercept)}`, m.l + 8, m.t + 10); }
      return null;
    }
    case 'histogram': {
      const v = finite(input.y ?? []);
      if (!v.length) return 'Choose a data series.';
      const B = Math.max(1, Math.floor(input.bins ?? Math.ceil(Math.log2(v.length) + 1)));
      const lo = minOf(v), hi = maxOf(v), span = hi - lo || 1;
      const counts = new Array(B).fill(0); v.forEach((n) => counts[Math.min(B - 1, Math.floor(((n - lo) / span) * B))]++);
      const { tx, ty } = frame([lo, lo + span], [0, maxOf(counts)]);
      ctx.fillStyle = PALETTE[0] + 'bb';
      counts.forEach((c, i) => { const a = tx(lo + (span * i) / B), b = tx(lo + (span * (i + 1)) / B); ctx.fillRect(a + 0.5, ty(c), b - a - 1, ty(0) - ty(c)); });
      return null;
    }
    case 'qq': {
      const v = finite(input.y ?? []).sort((a, b) => a - b);
      if (v.length < 3) return 'A QQ plot needs at least 3 values.';
      const th = v.map((_, i) => normInv((i + 0.5) / v.length));
      const { tx, ty } = frame([th[0], th[th.length - 1]], [v[0], v[v.length - 1]]);
      dots(th, v, tx, ty, PALETTE[0]);
      const sd = Math.sqrt(v.reduce((s, n) => s + (n - mean(v)) ** 2, 0) / (v.length - 1)), mu = mean(v);
      line(th[0], mu + sd * th[0], th[th.length - 1], mu + sd * th[th.length - 1], tx, ty, PALETTE[1], [5, 4]);
      return null;
    }
    case 'line': {
      const S = (input.series ?? []).filter((s) => s.values.length);
      if (!S.length) return 'Choose at least one series.';
      const all = S.flatMap((s) => finite(s.values));
      const { tx, ty } = frame([1, maxOf(S.map((s) => s.values.length))], [minOf(all), maxOf(all)]);
      S.forEach((s, k) => {
        ctx.strokeStyle = PALETTE[k % PALETTE.length]; ctx.lineWidth = 1.8; ctx.beginPath();
        let pen = false; s.values.forEach((val, i) => { if (!Number.isFinite(val)) { pen = false; return; } if (!pen) { ctx.moveTo(tx(i + 1), ty(val)); pen = true; } else ctx.lineTo(tx(i + 1), ty(val)); });
        ctx.stroke();
        ctx.fillStyle = PALETTE[k % PALETTE.length]; ctx.textAlign = 'left'; ctx.fillText(s.name, m.l + 8 + k * 90, m.t + 10);
      });
      return null;
    }
    case 'heatmap': {
      const M = input.matrix;
      if (!M?.length || !M[0]?.length) return 'Choose a matrix.';
      const flat = M.flat(); const lo = minOf(flat), hi = maxOf(flat);
      const rows = M.length, cols = M[0].length; const cw = pw / cols, ch = ph / rows;
      M.forEach((row, i) => row.forEach((v, j) => {
        const t = hi === lo ? 0.5 : (v - lo) / (hi - lo);
        ctx.fillStyle = `rgb(${Math.round(240 - 200 * t)},${Math.round(245 - 150 * t)},${Math.round(255 - 40 * t)})`;
        ctx.fillRect(m.l + j * cw, m.t + i * ch, cw - 1, ch - 1);
        ctx.fillStyle = t > 0.55 ? '#fff' : '#111'; ctx.textAlign = 'center'; ctx.fillText(fmt(v), m.l + j * cw + cw / 2, m.t + i * ch + ch / 2);
      }));
      ctx.fillStyle = fg; ctx.textAlign = 'center';
      input.labels?.forEach((l, j) => ctx.fillText(l, m.l + j * cw + cw / 2, m.t + ph + 12));
      ctx.textAlign = 'right'; input.labels?.forEach((l, i) => ctx.fillText(l, m.l - 5, m.t + i * ch + ch / 2));
      ctx.textAlign = 'center'; ctx.fillText(input.xLabel ?? 'predicted', m.l + pw / 2, H - 9);
      ctx.save(); ctx.translate(11, m.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(input.yLabel ?? 'actual', 0, 0); ctx.restore();
      return null;
    }
  }
}
