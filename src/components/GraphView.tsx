import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Circle,
  Triangle,
  Square,
  Pentagon,
  MoveUpRight,
  Dot,
} from 'lucide-react';
import { Geometry2DShape, PlotSpec } from '../types/ide';
import { samplePlotCurve } from '../engine/evaluate';
import { useI18n } from '../i18n';

interface GraphViewProps {
  plots: PlotSpec[];
  geometry2d?: Geometry2DShape[];
  scope: Record<string, unknown>;
  onInsertGeometry?: (expr: string) => void;
}

type DrawTool = 'pan' | 'point' | 'circle';

function hexToRgba(hex: string, alpha: number): string {
  const m = hex.trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return `rgba(56, 189, 248, ${alpha})`;
  const r = parseInt(m[1], 16);
  const g = parseInt(m[2], 16);
  const b = parseInt(m[3], 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const GraphView: React.FC<GraphViewProps> = ({
  plots,
  geometry2d = [],
  scope,
  onInsertGeometry,
}) => {
  const { t, fd, lang } = useI18n();
  const isAr = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drawTool, setDrawTool] = useState<DrawTool>('pan');
  const [circleCenter, setCircleCenter] = useState<{ x: number; y: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 640, height: 220 });
  const [hoverPos, setHoverPos] = useState<{
    x: number;
    y: number;
    vals: { label: string; color: string; y: number }[];
  } | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Track container resize so circles and shapes stay crisp
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setCanvasSize({
        width: Math.max(200, el.clientWidth),
        height: Math.max(120, el.clientHeight),
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geomBounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const extend = (x: number, y: number) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    for (const s of geometry2d) {
      if (s.type === 'point') {
        extend(s.x - 1, s.y - 1);
        extend(s.x + 1, s.y + 1);
      } else if (s.type === 'segment' || s.type === 'line' || s.type === 'vector') {
        extend(s.x1, s.y1);
        extend(s.x2, s.y2);
      } else if (s.type === 'circle') {
        extend(s.cx - s.r, s.cy - s.r);
        extend(s.cx + s.r, s.cy + s.r);
      } else if (s.type === 'polygon') {
        for (const p of s.points) extend(p.x, p.y);
      }
    }
    if (!Number.isFinite(minX)) return null;
    return { minX, maxX, minY, maxY };
  }, [geometry2d]);

  const baseRange = useMemo(() => {
    let minX = plots.length > 0 ? Math.min(...plots.map((p) => p.min)) : Infinity;
    let maxX = plots.length > 0 ? Math.max(...plots.map((p) => p.max)) : -Infinity;
    if (geomBounds) {
      const padX = Math.max(1, (geomBounds.maxX - geomBounds.minX) * 0.18);
      minX = Math.min(minX, geomBounds.minX - padX);
      maxX = Math.max(maxX, geomBounds.maxX + padX);
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
      return { minX: -6, maxX: 6 };
    }
    return { minX, maxX: maxX > minX ? maxX : minX + 12 };
  }, [plots, geomBounds]);

  const sampled = useMemo(() => {
    const spanX = (baseRange.maxX - baseRange.minX) / zoom;
    const centerX = (baseRange.minX + baseRange.maxX) / 2 + pan.x;
    let minX = centerX - spanX / 2;
    let maxX = centerX + spanX / 2;

    let gMinY = Infinity;
    let gMaxY = -Infinity;
    const curves = plots.map((spec) => {
      const shifted: PlotSpec = { ...spec, min: minX, max: maxX };
      const data = samplePlotCurve(shifted, scope, 260);
      if (data.minY < gMinY) gMinY = data.minY;
      if (data.maxY > gMaxY) gMaxY = data.maxY;
      return { spec, ...data };
    });

    if (geomBounds) {
      const padY = Math.max(1, (geomBounds.maxY - geomBounds.minY) * 0.18);
      gMinY = Math.min(gMinY, geomBounds.minY - padY);
      gMaxY = Math.max(gMaxY, geomBounds.maxY + padY);
    }

    if (!Number.isFinite(gMinY) || !Number.isFinite(gMaxY)) {
      gMinY = -5;
      gMaxY = 5;
    }

    // When showing 2D geometry without plots (or when circles exist), enforce equal scale so circles stay circular
    const hasCircleOrGeomOnly =
      geometry2d.length > 0 && (plots.length === 0 || geometry2d.some((g) => g.type === 'circle'));
    let minY: number;
    let maxY: number;

    if (hasCircleOrGeomOnly && canvasSize.height > 0 && canvasSize.width > 0) {
      const centerY = (gMinY + gMaxY) / 2 + pan.y;
      const spanY = ((gMaxY - gMinY) * 1.15 || 8) / zoom;
      const aspect = canvasSize.width / canvasSize.height;
      const targetSpanX = spanY * aspect;
      const effectiveSpanX = Math.max(spanX, targetSpanX);
      const effectiveSpanY = effectiveSpanX / aspect;
      minX = centerX - effectiveSpanX / 2;
      maxX = centerX + effectiveSpanX / 2;
      minY = centerY - effectiveSpanY / 2;
      maxY = centerY + effectiveSpanY / 2;
    } else {
      const padY = (gMaxY - gMinY) * 0.14 || 2;
      const centerY = (gMinY + gMaxY) / 2 + pan.y;
      const halfY = (gMaxY - gMinY) / 2 + padY;
      minY = centerY - halfY;
      maxY = centerY + halfY;
    }

    return { curves, minX, maxX, minY, maxY };
  }, [plots, geometry2d, geomBounds, scope, baseRange, zoom, pan, canvasSize]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || (plots.length === 0 && geometry2d.length === 0)) return;

    const width = Math.max(200, container.clientWidth);
    const height = Math.max(120, container.clientHeight);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const isLight = !document.documentElement.classList.contains('dark');
    const bg = isLight ? '#ffffff' : '#161618';
    const gridColor = isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.07)';
    const axisColor = isLight ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.4)';
    const textColor = isLight ? '#4b5563' : '#9ca3af';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const toPxX = (x: number) => ((x - sampled.minX) / (sampled.maxX - sampled.minX)) * width;
    const toPxY = (y: number) => height - ((y - sampled.minY) / (sampled.maxY - sampled.minY)) * height;
    const scaleX = width / (sampled.maxX - sampled.minX);
    const scaleY = height / (sampled.maxY - sampled.minY);

    // Grid lines
    const niceStep = (range: number) => {
      const raw = Math.max(range, 1e-6) / 8;
      const pow = Math.pow(10, Math.floor(Math.log10(raw)));
      const norm = raw / pow;
      if (norm < 1.5) return pow;
      if (norm < 3.5) return 2 * pow;
      if (norm < 7.5) return 5 * pow;
      return 10 * pow;
    };

    const stepX = niceStep(sampled.maxX - sampled.minX);
    const stepY = niceStep(sampled.maxY - sampled.minY);

    ctx.font = '10.5px "JetBrains Mono", monospace';
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;

    for (let x = Math.ceil(sampled.minX / stepX) * stepX; x <= sampled.maxX; x += stepX) {
      const px = toPxX(x);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
      ctx.fillStyle = textColor;
      ctx.fillText(
        Number(x.toFixed(2)).toString(),
        px + 3,
        Math.min(height - 4, Math.max(12, toPxY(0) + 12))
      );
    }
    for (let y = Math.ceil(sampled.minY / stepY) * stepY; y <= sampled.maxY; y += stepY) {
      const py = toPxY(y);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
      ctx.stroke();
      if (Math.abs(y) > 1e-6) {
        ctx.fillStyle = textColor;
        ctx.fillText(
          Number(y.toFixed(2)).toString(),
          Math.max(4, Math.min(width - 34, toPxX(0) + 5)),
          py - 3
        );
      }
    }

    // Axes
    ctx.strokeStyle = axisColor;
    ctx.lineWidth = 1.4;
    if (sampled.minX <= 0 && sampled.maxX >= 0) {
      const ax = toPxX(0);
      ctx.beginPath();
      ctx.moveTo(ax, 0);
      ctx.lineTo(ax, height);
      ctx.stroke();
    }
    if (sampled.minY <= 0 && sampled.maxY >= 0) {
      const ay = toPxY(0);
      ctx.beginPath();
      ctx.moveTo(0, ay);
      ctx.lineTo(width, ay);
      ctx.stroke();
    }

    // 2D Geometry shapes (drawn behind function curves)
    geometry2d.forEach((shape) => {
      if (shape.type === 'polygon' && shape.points.length >= 2) {
        ctx.beginPath();
        shape.points.forEach((p, idx) => {
          const px = toPxX(p.x);
          const py = toPxY(p.y);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = hexToRgba(shape.color, 0.16);
        ctx.fill();
        ctx.strokeStyle = shape.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Vertices
        shape.points.forEach((p) => {
          const px = toPxX(p.x);
          const py = toPxY(p.y);
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = shape.color;
          ctx.fill();
          ctx.strokeStyle = bg;
          ctx.lineWidth = 1;
          ctx.stroke();
        });

        // Centroid label
        const cx = shape.points.reduce((a, p) => a + p.x, 0) / shape.points.length;
        const cy = shape.points.reduce((a, p) => a + p.y, 0) / shape.points.length;
        const lbl =
          shape.area !== undefined
            ? `A=${Number(shape.area.toFixed(2))}`
            : shape.label || '';
        if (lbl) {
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.fillStyle = isLight ? '#111827' : '#f3f4f6';
          ctx.textAlign = 'center';
          ctx.fillText(lbl, toPxX(cx), toPxY(cy) + 4);
          ctx.textAlign = 'left';
        }
      } else if (shape.type === 'circle') {
        const cx = toPxX(shape.cx);
        const cy = toPxY(shape.cy);
        const rx = Math.abs(shape.r * scaleX);
        const ry = Math.abs(shape.r * scaleY);
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(shape.color, 0.14);
        ctx.fill();
        ctx.strokeStyle = shape.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Dashed radius line
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + rx, cy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Center point
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = shape.color;
        ctx.fill();

        ctx.font = '10.5px "JetBrains Mono", monospace';
        ctx.fillStyle = shape.color;
        ctx.fillText(`r=${Number(shape.r.toFixed(2))}`, cx + rx / 2 - 12, cy - 5);
      } else if (shape.type === 'segment' || shape.type === 'line' || shape.type === 'vector') {
        const x1 = toPxX(shape.x1);
        const y1 = toPxY(shape.y1);
        const x2 = toPxX(shape.x2);
        const y2 = toPxY(shape.y2);

        ctx.strokeStyle = shape.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        if (shape.type === 'line') {
          const dx = shape.x2 - shape.x1;
          const dy = shape.y2 - shape.y1;
          if (Math.abs(dx) > 1e-9) {
            const slope = dy / dx;
            const ya = shape.y1 + slope * (sampled.minX - shape.x1);
            const yb = shape.y1 + slope * (sampled.maxX - shape.x1);
            ctx.moveTo(toPxX(sampled.minX), toPxY(ya));
            ctx.lineTo(toPxX(sampled.maxX), toPxY(yb));
          } else {
            ctx.moveTo(x1, 0);
            ctx.lineTo(x1, height);
          }
        } else {
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
        }
        ctx.stroke();

        // Arrowhead for vector
        if (shape.type === 'vector') {
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const head = 10;
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
          ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
          ctx.closePath();
          ctx.fillStyle = shape.color;
          ctx.fill();

          const mag = Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1);
          ctx.font = '10.5px "JetBrains Mono", monospace';
          ctx.fillStyle = shape.color;
          ctx.fillText(
            shape.label || `d=${Number(mag.toFixed(2))}`,
            (x1 + x2) / 2 + 6,
            (y1 + y2) / 2 - 6
          );
        }

        // Endpoints
        [
          [x1, y1],
          [x2, y2],
        ].forEach(([px, py]) => {
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fillStyle = shape.color;
          ctx.fill();
        });
      } else if (shape.type === 'point') {
        const px = toPxX(shape.x);
        const py = toPxY(shape.y);
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = shape.color;
        ctx.fill();
        ctx.strokeStyle = bg;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = '10.5px "JetBrains Mono", monospace';
        ctx.fillStyle = isLight ? '#111827' : '#e5e7eb';
        ctx.fillText(
          shape.label || `(${Number(shape.x.toFixed(2))}, ${Number(shape.y.toFixed(2))})`,
          px + 7,
          py - 5
        );
      }
    });

    // Live circle placement preview
    if (drawTool === 'circle' && circleCenter && hoverPos) {
      const cx = toPxX(circleCenter.x);
      const cy = toPxY(circleCenter.y);
      const r = Math.hypot(hoverPos.x - circleCenter.x, hoverPos.y - circleCenter.y);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, r * scaleX), Math.max(1, r * scaleY), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Curves & roots
    sampled.curves.forEach(({ spec, points, roots }) => {
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      let started = false;
      for (const pt of points) {
        if (pt.y === null || !Number.isFinite(pt.y)) {
          started = false;
          continue;
        }
        const px = toPxX(pt.x);
        const py = toPxY(pt.y);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();

      // Highlight real roots
      ctx.fillStyle = spec.color;
      roots.forEach((r) => {
        const px = toPxX(r.x);
        const py = toPxY(0);
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = bg;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
    });

    // Crosshair hover
    if (hoverPos) {
      const hx = toPxX(hoverPos.x);
      const hy = toPxY(hoverPos.y);
      ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.22)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, height);
      if (drawTool !== 'pan') {
        ctx.moveTo(0, hy);
        ctx.lineTo(width, hy);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [sampled, plots, geometry2d, hoverPos, canvasSize, drawTool, circleCenter]);

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mathstudio-graph.png';
    a.click();
  };

  const insertShape = (snippet: string) => {
    if (onInsertGeometry) {
      onInsertGeometry(`\n${snippet}`);
    }
  };

  const isEmpty = plots.length === 0 && geometry2d.length === 0;

  return (
    <div className="graph-view-root h-full flex flex-col overflow-hidden min-w-0">
      {/* Toolbar & legend */}
      <div
        className="graph-toolbar min-h-8 shrink-0 flex items-center justify-between gap-2 px-3 border-b text-[11.5px] select-none"
        style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-sidebar)' }}
      >
        <div className="flex items-center gap-2.5 overflow-x-auto thin-scroll min-w-0">
          {plots.map((p) => (
            <span key={p.id} className="flex items-center gap-1.5 whitespace-nowrap math-ltr font-mono-code">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
              <span>y = {p.label}</span>
            </span>
          ))}
          {geometry2d.length > 0 && (
            <span className="text-[11px] opacity-75 whitespace-nowrap math-ltr">
              {isAr ? `أشكال: ${fd(geometry2d.length)}` : `Shapes: ${geometry2d.length}`}
            </span>
          )}
          {drawTool !== 'pan' && (
            <span
              className="px-1.5 py-0.5 rounded text-[10.5px] whitespace-nowrap"
              style={{ backgroundColor: 'var(--ide-accent)', color: '#fff' }}
            >
              {drawTool === 'point'
                ? isAr
                  ? 'انقر لإضافة نقطة'
                  : 'Click to place point'
                : circleCenter
                ? isAr
                  ? 'انقر لتحديد نصف القطر'
                  : 'Click for radius'
                : isAr
                ? 'انقر لتحديد المركز'
                : 'Click for center'}
            </span>
          )}
          {hoverPos && (
            <span className="ms-1 font-mono-code tabular-nums opacity-80 whitespace-nowrap math-ltr">
              ({fd(hoverPos.x.toFixed(1))}, {fd(hoverPos.y.toFixed(1))})
              {hoverPos.vals.slice(0, 2).map((v, i) => (
                <span key={i} style={{ color: v.color }}>
                  {'  '}y={fd(v.y.toFixed(2))}
                </span>
              ))}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {onInsertGeometry && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCircleCenter(null);
                  setDrawTool((d) => (d === 'point' ? 'pan' : 'point'));
                }}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                style={{
                  backgroundColor: drawTool === 'point' ? 'var(--ide-accent)' : undefined,
                  color: drawTool === 'point' ? '#fff' : undefined,
                }}
                title={isAr ? 'رسم نقطة على الشبكة' : 'Place Point'}
              >
                <Dot size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCircleCenter(null);
                  setDrawTool((d) => (d === 'circle' ? 'pan' : 'circle'));
                }}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                style={{
                  backgroundColor: drawTool === 'circle' ? 'var(--ide-accent)' : undefined,
                  color: drawTool === 'circle' ? '#fff' : undefined,
                }}
                title={isAr ? 'رسم دائرة (انقر للمركز ثم نصف القطر)' : 'Draw Circle'}
              >
                <Circle size={12} />
              </button>
              <button
                type="button"
                onClick={() => insertShape('displacement(0, 0, 4, 3)')}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title={isAr ? 'إدراج متجه / إزاحة' : 'Insert Displacement Vector'}
              >
                <MoveUpRight size={12} />
              </button>
              <button
                type="button"
                onClick={() => insertShape('triangle(-3, -1, 3, -1, 0, 3)')}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title={isAr ? 'إدراج مثلث' : 'Insert Triangle'}
              >
                <Triangle size={12} />
              </button>
              <button
                type="button"
                onClick={() => insertShape('rect(-2, -1, 4, 3)')}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title={isAr ? 'إدراج مستطيل' : 'Insert Rectangle'}
              >
                <Square size={12} />
              </button>
              <button
                type="button"
                onClick={() => insertShape('polygon([0, 2.5], [2.4, 0.8], [1.5, -2], [-1.5, -2], [-2.4, 0.8])')}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title={isAr ? 'إدراج مضلع' : 'Insert Polygon'}
              >
                <Pentagon size={12} />
              </button>
              <span className="w-px h-3.5 mx-1 opacity-25 bg-current" />
            </>
          )}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(10, z * 1.3))}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.2, z / 1.3))}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              setDrawTool('pan');
              setCircleCenter(null);
            }}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            title="Reset View"
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-white/10 cursor-pointer text-[11px]"
            title="Export PNG"
            disabled={isEmpty}
          >
            <Download size={12} />
            <span className="hidden sm:inline">{t('btn_exportPng')}</span>
          </button>
        </div>
      </div>

      {isEmpty ? (
        <div
          className="flex-1 flex flex-col items-center justify-center gap-2 p-6 text-[12.5px] text-center"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          <span>{t('empty_noGraph')}</span>
          {onInsertGeometry && (
            <span className="text-[11.5px] opacity-80">
              {isAr
                ? 'استخدم أيقونات الرسم بالأعلى لإدراج نقطة، دائرة، متجه، مثلث، مستطيل أو مضلع.'
                : 'Use the toolbar icons above to insert a point, circle, vector, triangle, rectangle, or polygon.'}
            </span>
          )}
        </div>
      ) : (
        <div
          ref={containerRef}
          className="graph-canvas-area flex-1 relative min-h-0 overflow-hidden cursor-crosshair"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const fracX = (e.clientX - rect.left) / rect.width;
            const fracY = 1 - (e.clientY - rect.top) / rect.height;
            const xVal = sampled.minX + fracX * (sampled.maxX - sampled.minX);
            const yVal = sampled.minY + fracY * (sampled.maxY - sampled.minY);
            const rx = Number(xVal.toFixed(1));
            const ry = Number(yVal.toFixed(1));

            if (drawTool === 'point' && onInsertGeometry) {
              insertShape(`point(${rx}, ${ry})`);
              return;
            }
            if (drawTool === 'circle' && onInsertGeometry) {
              if (!circleCenter) {
                setCircleCenter({ x: rx, y: ry });
              } else {
                const rad = Math.max(0.5, Number(Math.hypot(rx - circleCenter.x, ry - circleCenter.y).toFixed(1)));
                insertShape(`circle(${circleCenter.x}, ${circleCenter.y}, ${rad})`);
                setCircleCenter(null);
              }
              return;
            }

            dragRef.current = {
              active: true,
              startX: e.clientX,
              startY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            };
          }}
          onPointerUp={(e) => {
            dragRef.current.active = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          onPointerLeave={() => {
            dragRef.current.active = false;
            setHoverPos(null);
          }}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (dragRef.current.active) {
              const dx = ((e.clientX - dragRef.current.startX) / rect.width) * (sampled.maxX - sampled.minX);
              const dy = ((e.clientY - dragRef.current.startY) / rect.height) * (sampled.maxY - sampled.minY);
              setPan({ x: dragRef.current.origX - dx, y: dragRef.current.origY + dy });
              return;
            }
            const fracX = (e.clientX - rect.left) / rect.width;
            const fracY = 1 - (e.clientY - rect.top) / rect.height;
            const xVal = sampled.minX + fracX * (sampled.maxX - sampled.minX);
            const yVal = sampled.minY + fracY * (sampled.maxY - sampled.minY);
            const vals = sampled.curves
              .map(({ spec, points }) => {
                const idx = Math.max(0, Math.min(points.length - 1, Math.round(fracX * (points.length - 1))));
                const y = points[idx]?.y;
                return y !== null && y !== undefined ? { label: spec.label, color: spec.color, y } : null;
              })
              .filter((v): v is { label: string; color: string; y: number } => Boolean(v));
            setHoverPos({ x: xVal, y: yVal, vals });
          }}
          onWheel={(e) => {
            e.preventDefault();
            setZoom((z) => Math.max(0.2, Math.min(12, z * (e.deltaY < 0 ? 1.12 : 0.89))));
          }}
        >
          <canvas ref={canvasRef} className="block w-full h-full" />
        </div>
      )}
    </div>
  );
};
