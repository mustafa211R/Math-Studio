import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Info, PenTool, X } from 'lucide-react';
import { EvalLineResult, Geometry2DShape, Geometry3DShape } from '../types/ide';
import { samplePlotCurve } from '../engine/evaluate';
const Geometry3DView = React.lazy(() => import('./Geometry3DView').then(m => ({ default: m.Geometry3DView })));
import { useI18n } from '../i18n';

interface InlineEditorGraphCardProps {
  result: EvalLineResult;
  topPx: number;
  heightPx: number;
  scope: Record<string, unknown>;
  allowLive3D: boolean;
  /** Paper-friendly light palette (worksheet preview / print). */
  lightPalette?: boolean;
  /** Change to force the canvas to re-measure and redraw (e.g. just before printing). */
  redrawKey?: number | string;
  onEditInDrawer?: (result: EvalLineResult) => void;
  onRequestInteractive3D?: () => void;
}

function hexToRgba(hex: string, alpha: number): string {
  const m = hex.trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return `rgba(56, 189, 248, ${alpha})`;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
}

/** Computes geometric measurements (points, edges, faces, dimensions, area, volume) for Details popover */
function computeShapeDetails(res: EvalLineResult, is3D: boolean) {
  const g2 = res.geometry2d?.[0];
  const g3 = res.geometry3d?.[0];
  if (g3) {
    if (g3.type === 'cube') {
      return { points: 8, edges: 12, faces: 6, width: g3.size, height: g3.size, depth: g3.size, area: 6 * g3.size ** 2, volume: g3.size ** 3 };
    }
    if (g3.type === 'box') {
      return { points: 8, edges: 12, faces: 6, width: g3.w, height: g3.h, depth: g3.d, area: 2 * (g3.w * g3.h + g3.w * g3.d + g3.h * g3.d), volume: g3.w * g3.h * g3.d };
    }
    if (g3.type === 'sphere') {
      return { points: 1, edges: 0, faces: 1, width: g3.r * 2, height: g3.r * 2, depth: g3.r * 2, area: 4 * Math.PI * g3.r ** 2, volume: (4 / 3) * Math.PI * g3.r ** 3 };
    }
    if (g3.type === 'cylinder') {
      return { points: 2, edges: 2, faces: 3, width: g3.r * 2, height: g3.h, depth: g3.r * 2, area: 2 * Math.PI * g3.r * (g3.r + g3.h), volume: Math.PI * g3.r ** 2 * g3.h };
    }
    if (g3.type === 'cone') {
      const sl = Math.hypot(g3.r, g3.h);
      return { points: 1, edges: 1, faces: 2, width: g3.r * 2, height: g3.h, depth: g3.r * 2, area: Math.PI * g3.r * (g3.r + sl), volume: (1 / 3) * Math.PI * g3.r ** 2 * g3.h };
    }
    if (g3.type === 'pyramid') {
      const sl = Math.hypot(g3.b / 2, g3.h);
      return { points: 5, edges: 8, faces: 5, width: g3.b, height: g3.h, depth: g3.b, area: g3.b ** 2 + 2 * g3.b * sl, volume: (1 / 3) * g3.b ** 2 * g3.h };
    }
    if (g3.type === 'torus') {
      const d = (g3.R + g3.r) * 2;
      return { points: 0, edges: 0, faces: 1, width: d, height: g3.r * 2, depth: d, area: 4 * Math.PI ** 2 * g3.R * g3.r, volume: 2 * Math.PI ** 2 * g3.R * g3.r ** 2 };
    }
    if (g3.type === 'extruded') {
      const n = g3.points.length;
      const xs = g3.points.map((p) => p.x);
      const ys = g3.points.map((p) => p.y);
      let s = 0, perim = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        s += g3.points[i].x * g3.points[j].y - g3.points[j].x * g3.points[i].y;
        perim += Math.hypot(g3.points[j].x - g3.points[i].x, g3.points[j].y - g3.points[i].y);
      }
      const ba = Math.abs(s) / 2;
      return { points: n * 2, edges: n * 3, faces: n + 2, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys), depth: g3.depth, area: 2 * ba + perim * g3.depth, volume: ba * g3.depth };
    }
    if (g3.type === 'vector3d') {
      return { points: 2, edges: 1, faces: 0, width: Math.abs(g3.x), height: Math.abs(g3.y), depth: Math.abs(g3.z), length: Math.hypot(g3.x, g3.y, g3.z) };
    }
  }
  if (g2) {
    if (g2.type === 'polygon') {
      const n = g2.points.length;
      const xs = g2.points.map((p) => p.x);
      const ys = g2.points.map((p) => p.y);
      const w = Math.max(...xs) - Math.min(...xs);
      const h = Math.max(...ys) - Math.min(...ys);
      const depth = is3D ? 2 : 0;
      return {
        points: is3D ? n * 2 : n,
        edges: is3D ? n * 3 : n,
        faces: is3D ? n + 2 : 1,
        width: w,
        height: h,
        depth,
        perimeter: g2.perimeter ?? 0,
        area: g2.area ?? 0,
        volume: is3D ? (g2.area ?? 0) * depth : undefined,
      };
    }
    if (g2.type === 'circle') {
      const depth = is3D ? Math.max(1.5, g2.r) : 0;
      return {
        points: is3D ? 2 : 1,
        edges: is3D ? 2 : 1,
        faces: is3D ? 3 : 1,
        width: g2.r * 2,
        height: g2.r * 2,
        depth,
        perimeter: 2 * Math.PI * g2.r,
        area: Math.PI * g2.r ** 2,
        volume: is3D ? Math.PI * g2.r ** 2 * depth : undefined,
      };
    }
    if (g2.type === 'segment' || g2.type === 'line' || g2.type === 'vector') {
      const w = Math.abs(g2.x2 - g2.x1);
      const h = Math.abs(g2.y2 - g2.y1);
      return { points: 2, edges: 1, faces: 0, width: w, height: h, depth: 0, length: Math.hypot(w, h) };
    }
    if (g2.type === 'point') {
      return { points: 1, edges: 0, faces: 0, width: 0, height: 0, depth: 0 };
    }
  }
  return null;
}

function to3DFrom2D(g2: Geometry2DShape): Geometry3DShape {
  if (g2.type === 'polygon') {
    return { id: `${g2.id}-3d`, type: 'extruded', points: g2.points, depth: 2, label: g2.label, color: g2.color, sourceLine: g2.sourceLine };
  }
  if (g2.type === 'circle') {
    return { id: `${g2.id}-3d`, type: 'cylinder', r: g2.r, h: Math.max(1.5, g2.r), label: g2.label, color: g2.color, sourceLine: g2.sourceLine };
  }
  if (g2.type === 'segment' || g2.type === 'line' || g2.type === 'vector') {
    return { id: `${g2.id}-3d`, type: 'vector3d', x: g2.x2 - g2.x1, y: g2.y2 - g2.y1, z: 1.5, label: g2.label, color: g2.color, sourceLine: g2.sourceLine };
  }
  return { id: `${g2.id}-3d`, type: 'sphere', r: 0.7, label: g2.label, color: g2.color, sourceLine: g2.sourceLine };
}

export const InlineEditorGraphCard: React.FC<InlineEditorGraphCardProps> = ({
  result,
  topPx,
  heightPx,
  scope,
  allowLive3D,
  lightPalette = false,
  redrawKey,
  onEditInDrawer,
  onRequestInteractive3D,
}) => {
  const { lang } = useI18n();
  const isAr = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [convert3D, setConvert3D] = useState(false);

  const hasNative3D = Boolean(result.geometry3d && result.geometry3d.length > 0);
  const has2DGeom = Boolean(result.geometry2d && result.geometry2d.length > 0);
  const hasPlot = Boolean(result.plot);
  const active3D = hasNative3D || (convert3D && has2DGeom);

  const shapes3D: Geometry3DShape[] = useMemo(() => {
    if (result.geometry3d && result.geometry3d.length > 0) return result.geometry3d;
    if (convert3D && result.geometry2d && result.geometry2d.length > 0) {
      return result.geometry2d.map(to3DFrom2D);
    }
    return [];
  }, [result.geometry3d, result.geometry2d, convert3D]);

  const details = useMemo(() => computeShapeDetails(result, active3D), [result, active3D]);

  // Draw crisp inline 2D canvas for plots or 2D geometry
  useEffect(() => {
    if (active3D) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.parentElement?.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect?.width ?? 420));
    const height = Math.max(120, Math.round(rect?.height ?? heightPx - 30));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const isLight = lightPalette || !document.documentElement.classList.contains('dark');
    const bg = isLight ? '#f9fafb' : '#18181b';
    const grid = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';
    const axis = isLight ? 'rgba(0,0,0,0.38)' : 'rgba(255,255,255,0.32)';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    let minX = -5, maxX = 5, minY = -4, maxY = 4;
    let curvePts: { x: number; y: number | null }[] = [];
    if (result.plot) {
      minX = result.plot.min;
      maxX = result.plot.max;
      const sampled = samplePlotCurve(result.plot, scope, 180);
      curvePts = sampled.points;
      if (Number.isFinite(sampled.minY) && Number.isFinite(sampled.maxY)) {
        const pad = (sampled.maxY - sampled.minY) * 0.16 || 1.5;
        minY = sampled.minY - pad;
        maxY = sampled.maxY + pad;
      }
    } else if (result.geometry2d?.length) {
      let gx0 = Infinity, gx1 = -Infinity, gy0 = Infinity, gy1 = -Infinity;
      const ext = (x: number, y: number) => {
        if (x < gx0) gx0 = x; if (x > gx1) gx1 = x;
        if (y < gy0) gy0 = y; if (y > gy1) gy1 = y;
      };
      // A combined print scene holds several shapes: fit all of them.
      const single = result.geometry2d.length === 1;
      for (const g of result.geometry2d) {
        if (g.type === 'point') { const r = single ? 2 : 0.6; ext(g.x - r, g.y - r); ext(g.x + r, g.y + r); }
        else if (g.type === 'circle') { ext(g.cx - g.r, g.cy - g.r); ext(g.cx + g.r, g.cy + g.r); }
        else if (g.type === 'polygon') g.points.forEach((p) => ext(p.x, p.y));
        else { ext(g.x1, g.y1); ext(g.x2, g.y2); }
      }
      // Keep the origin visible for multi-shape scenes so coordinates are readable.
      if (!single) ext(0, 0);
      const padX = Math.max(1.2, (gx1 - gx0) * 0.28);
      const padY = Math.max(1.2, (gy1 - gy0) * 0.28);
      const cx = (gx0 + gx1) / 2;
      const cy = (gy0 + gy1) / 2;
      const spanY = Math.max(3, gy1 - gy0 + padY * 2);
      const spanX = Math.max(gx1 - gx0 + padX * 2, spanY * (width / height));
      minX = cx - spanX / 2; maxX = cx + spanX / 2;
      const adjY = spanX / (width / height);
      minY = cy - adjY / 2; maxY = cy + adjY / 2;
    }

    const tx = (x: number) => ((x - minX) / (maxX - minX || 1)) * width;
    const ty = (y: number) => height - ((y - minY) / (maxY - minY || 1)) * height;
    const sx = width / (maxX - minX || 1);
    const sy = height / (maxY - minY || 1);

    // Subtle grid
    const step = Math.pow(10, Math.floor(Math.log10(Math.max(1, maxX - minX) / 6)));
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1;
    for (let x = Math.ceil(minX / step) * step; x <= maxX; x += step) {
      ctx.beginPath(); ctx.moveTo(tx(x), 0); ctx.lineTo(tx(x), height); ctx.stroke();
    }
    for (let y = Math.ceil(minY / step) * step; y <= maxY; y += step) {
      ctx.beginPath(); ctx.moveTo(0, ty(y)); ctx.lineTo(width, ty(y)); ctx.stroke();
    }
    ctx.strokeStyle = axis;
    if (minX <= 0 && maxX >= 0) { ctx.beginPath(); ctx.moveTo(tx(0), 0); ctx.lineTo(tx(0), height); ctx.stroke(); }
    if (minY <= 0 && maxY >= 0) { ctx.beginPath(); ctx.moveTo(0, ty(0)); ctx.lineTo(width, ty(0)); ctx.stroke(); }

    if (result.plot && curvePts.length > 0) {
      ctx.strokeStyle = result.plot.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      let started = false;
      for (const p of curvePts) {
        if (p.y === null || !Number.isFinite(p.y)) { started = false; continue; }
        if (!started) { ctx.moveTo(tx(p.x), ty(p.y)); started = true; }
        else ctx.lineTo(tx(p.x), ty(p.y));
      }
      ctx.stroke();
    } else if (result.geometry2d?.length) {
      for (const g of result.geometry2d) {
      if (g.type === 'polygon') {
        ctx.beginPath();
        g.points.forEach((p, idx) => (idx === 0 ? ctx.moveTo(tx(p.x), ty(p.y)) : ctx.lineTo(tx(p.x), ty(p.y))));
        ctx.closePath();
        ctx.fillStyle = hexToRgba(g.color, 0.2);
        ctx.fill();
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        g.points.forEach((p, i) => {
          ctx.beginPath(); ctx.arc(tx(p.x), ty(p.y), 3.3, 0, Math.PI * 2);
          ctx.fillStyle = g.color; ctx.fill();
          ctx.font = 'bold 10px "JetBrains Mono", monospace';
          ctx.fillStyle = isLight ? '#111827' : '#e5e7eb';
          ctx.fillText(String.fromCharCode(65 + i), tx(p.x) + 5, ty(p.y) - 4);
        });
      } else if (g.type === 'circle') {
        ctx.beginPath();
        ctx.ellipse(tx(g.cx), ty(g.cy), Math.max(1, g.r * sx), Math.max(1, g.r * sy), 0, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(g.color, 0.18);
        ctx.fill();
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath(); ctx.arc(tx(g.cx), ty(g.cy), 3.5, 0, Math.PI * 2);
        ctx.fillStyle = g.color; ctx.fill();
      } else if (g.type === 'point') {
        ctx.beginPath(); ctx.arc(tx(g.x), ty(g.y), 5, 0, Math.PI * 2);
        ctx.fillStyle = g.color; ctx.fill();
        ctx.font = '11px "JetBrains Mono", monospace';
        ctx.fillStyle = isLight ? '#111827' : '#e5e7eb';
        // One caption per point: `B(6, 7)`; avoids repeating the label elsewhere.
        const pointName = g.label && !/[()]/.test(g.label) ? g.label : '';
        ctx.fillText(`${pointName}(${g.x}, ${g.y})`, tx(g.x) + 8, ty(g.y) - 5);
      } else {
        const x1 = tx(g.x1), y1 = ty(g.y1), x2 = tx(g.x2), y2 = ty(g.y2);
        ctx.strokeStyle = g.color; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        if (g.type === 'vector') {
          const ang = Math.atan2(y2 - y1, x2 - x1);
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - 9 * Math.cos(ang - 0.5), y2 - 9 * Math.sin(ang - 0.5));
          ctx.lineTo(x2 - 9 * Math.cos(ang + 0.5), y2 - 9 * Math.sin(ang + 0.5));
          ctx.closePath();
          ctx.fillStyle = g.color;
          ctx.fill();
        }
        [[x1, y1], [x2, y2]].forEach(([px, py]) => {
          ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = g.color; ctx.fill();
        });
      }
      }
    }
  }, [active3D, result, scope, heightPx, lightPalette, redrawKey]);

  const titleLabel = result.plot
    ? `y = ${result.plot.label}`
    : shapes3D[0]?.label || ((result.geometry2d?.length ?? 0) > 1 ? (isAr ? 'مشهد هندسي' : 'Geometry scene') : result.geometry2d?.[0]?.label) || result.source;

  return (
    <div
      className={`inline-editor-graph-card absolute rounded-[6px] border overflow-hidden flex flex-col shadow-lg ${lightPalette ? 'left-0 right-0' : 'left-2 right-2 sm:left-14 sm:right-5'}`}
      style={{
        top: topPx + 6,
        height: heightPx - 12,
        backgroundColor: 'var(--ide-bg-sidebar)',
        borderColor: 'var(--ide-border)',
        maxWidth: '580px',
        ...(lightPalette ? ({
          '--ide-bg-sidebar': '#ffffff', '--ide-bg-editor': '#ffffff', '--ide-bg-tab-bar': '#f4f4f5',
          '--ide-border': '#d4d4d8', '--ide-border-subtle': '#e4e4e7',
          '--ide-text-bright': '#111827', '--ide-text-primary': '#374151', '--ide-text-muted': '#6b7280',
        } as React.CSSProperties) : {}),
      }}
      onMouseDown={(e) => e.stopPropagation()}
      dir="ltr"
    >
      {/* Card header */}
      <div
        className="h-7 shrink-0 flex items-center justify-between gap-2 px-2.5 border-b text-[11px] select-none"
        style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-tab-bar)' }}
      >
        <span className="font-mono-code truncate" style={{ color: 'var(--ide-text-bright)' }}>
          {titleLabel}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {has2DGeom && !hasNative3D && (
            <button
              type="button"
              onClick={() => setConvert3D((v) => !v)}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] cursor-pointer text-[10.5px] font-medium border"
              style={{
                backgroundColor: convert3D ? 'var(--ide-accent)' : 'transparent',
                borderColor: convert3D ? 'var(--ide-accent)' : 'var(--ide-border)',
                color: convert3D ? '#fff' : 'var(--ide-text-primary)',
              }}
              title={isAr ? 'تحويل إلى ثلاثي الأبعاد' : 'Convert to 3D'}
            >
              <Box size={11} />
              <span>3D</span>
            </button>
          )}
          {details && (
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] cursor-pointer text-[10.5px] border"
              style={{
                backgroundColor: showDetails ? 'var(--ide-accent-soft)' : 'transparent',
                borderColor: showDetails ? 'var(--ide-border-focus)' : 'var(--ide-border)',
                color: showDetails ? 'var(--ide-accent)' : 'var(--ide-text-primary)',
              }}
            >
              <Info size={11} />
              <span>{isAr ? 'تفاصيل' : 'Details'}</span>
            </button>
          )}
          {has2DGeom && onEditInDrawer && (
            <button
              type="button"
              onClick={() => onEditInDrawer(result)}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] cursor-pointer text-[10.5px] hover:bg-white/10"
              style={{ color: 'var(--ide-text-primary)' }}
              title={isAr ? 'تعديل في لوحة الرسم' : 'Edit in Drawing Panel'}
            >
              <PenTool size={11} />
              <span>{isAr ? 'تعديل' : 'Edit'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Canvas / 3D Viewport */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {active3D ? (
          allowLive3D ? (
            <React.Suspense fallback={null}><Geometry3DView shapes={shapes3D} scope={scope} /></React.Suspense>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center" style={{ backgroundColor: 'var(--ide-bg-editor)' }}>
              <Box size={28} style={{ color: 'var(--ide-accent)' }} />
              <div className="text-[12px] font-medium" style={{ color: 'var(--ide-text-bright)' }}>
                {shapes3D[0]?.label || (hasPlot ? result.plot?.label : '3D Geometry')}
              </div>
              {onRequestInteractive3D && (
                <button
                  type="button"
                  onClick={onRequestInteractive3D}
                  className="px-3 py-1 rounded-[4px] text-[11.5px] font-medium text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--ide-accent)' }}
                >
                  {isAr ? 'تفعيل العرض ثلاثي الأبعاد التفاعلي' : 'Activate Interactive 3D View'}
                </button>
              )}
            </div>
          )
        ) : (
          <canvas ref={canvasRef} className="block w-full h-full" />
        )}

        {/* Details overlay panel */}
        {showDetails && details && (
          <div
            className="absolute top-2 right-2 w-52 rounded-[5px] border p-2.5 text-[11px] shadow-xl z-10"
            style={{
              backgroundColor: 'var(--ide-bg-sidebar)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text-primary)',
            }}
          >
            <div className="flex items-center justify-between mb-1.5 pb-1 border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
              <span className="font-semibold" style={{ color: 'var(--ide-text-bright)' }}>
                {isAr ? 'تفاصيل الشكل الهندسي' : 'Shape Details'}
              </span>
              <button type="button" onClick={() => setShowDetails(false)} className="cursor-pointer opacity-70 hover:opacity-100">
                <X size={12} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-y-1 gap-x-2 font-mono-code tabular-nums">
              <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'النقاط:' : 'Points:'}</span>
              <span className="text-end">{details.points}</span>
              <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'الأضلاع:' : 'Edges:'}</span>
              <span className="text-end">{details.edges}</span>
              {details.faces !== undefined && details.faces > 0 && (
                <>
                  <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'الوجوه:' : 'Faces:'}</span>
                  <span className="text-end">{details.faces}</span>
                </>
              )}
              <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'العرض:' : 'Width:'}</span>
              <span className="text-end">{details.width.toFixed(2)}</span>
              <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'الارتفاع:' : 'Height:'}</span>
              <span className="text-end">{details.height.toFixed(2)}</span>
              {details.depth > 0 && (
                <>
                  <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'العمق:' : 'Depth:'}</span>
                  <span className="text-end">{details.depth.toFixed(2)}</span>
                </>
              )}
              {'perimeter' in details && details.perimeter !== undefined && details.perimeter > 0 && (
                <>
                  <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'المحيط:' : 'Perim:'}</span>
                  <span className="text-end">{details.perimeter.toFixed(2)}</span>
                </>
              )}
              {'area' in details && details.area !== undefined && details.area > 0 && (
                <>
                  <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'المساحة:' : 'Area:'}</span>
                  <span className="text-end">{details.area.toFixed(2)}</span>
                </>
              )}
              {'volume' in details && details.volume !== undefined && (
                <>
                  <span style={{ color: 'var(--ide-text-muted)' }}>{isAr ? 'الحجم:' : 'Volume:'}</span>
                  <span className="text-end">{details.volume.toFixed(2)}</span>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
