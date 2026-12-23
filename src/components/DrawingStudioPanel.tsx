import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dot,
  Minus,
  MoveUpRight,
  Triangle,
  Square,
  Pentagon,
  Circle,
  Box,
  Info,
  Plus,
  Trash2,
  X,
  CornerUpLeft,
  Ruler,
  MousePointer2,
  ArrowUpRight,
  Link2,
} from 'lucide-react';
import { Geometry2DShape, Geometry3DShape, VariableInfo } from '../types/ide';
const Geometry3DView = React.lazy(() => import('./Geometry3DView').then(m => ({ default: m.Geometry3DView })));
import { useI18n } from '../i18n';

export interface DrawPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  varX?: string;
  varY?: string;
}

interface DrawLine {
  id: string;
  label: string;
  fromId: string;
  toId: string;
  color: string;
}

type ShapeMode = 'select' | 'points' | 'segment' | 'vector' | 'polygon' | 'circle' | 'angle';

const PALETTE = ['#38bdf8', '#4ade80', '#fb923c', '#f472b6', '#a78bfa', '#facc15', '#f87171', '#2dd4bf'];

interface DrawingStudioPanelProps {
  variables: VariableInfo[];
  scope: Record<string, unknown>;
  initialShape?: Geometry2DShape | null;
  onInsertIntoEditor: (command: string) => void;
}

function makeId(prefix = 'p'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeDefaultPoints(preset: 'triangle' | 'rect' | 'pentagon' | 'segment' | 'circle' | 'point' | 'angle'): DrawPoint[] {
  if (preset === 'rect') {
    return [
      { id: 'p1', label: 'A', x: -2, y: -1.5 },
      { id: 'p2', label: 'B', x: 2, y: -1.5 },
      { id: 'p3', label: 'C', x: 2, y: 1.5 },
      { id: 'p4', label: 'D', x: -2, y: 1.5 },
    ];
  }
  if (preset === 'pentagon') {
    return [
      { id: 'p1', label: 'A', x: 0, y: 2.5 },
      { id: 'p2', label: 'B', x: 2.4, y: 0.8 },
      { id: 'p3', label: 'C', x: 1.5, y: -2 },
      { id: 'p4', label: 'D', x: -1.5, y: -2 },
      { id: 'p5', label: 'E', x: -2.4, y: 0.8 },
    ];
  }
  if (preset === 'segment') {
    return [
      { id: 'p1', label: 'A', x: -2, y: -1 },
      { id: 'p2', label: 'B', x: 3, y: 2 },
    ];
  }
  if (preset === 'circle') return [{ id: 'p1', label: 'O', x: 0, y: 0 }];
  if (preset === 'point') return [{ id: 'p1', label: 'P', x: 1, y: 2 }];
  if (preset === 'angle') {
    return [
      { id: 'p1', label: 'A', x: -2, y: 0 },
      { id: 'p2', label: 'B', x: 0, y: 0 },
      { id: 'p3', label: 'C', x: 0, y: 2 },
    ];
  }
  return [
    { id: 'p1', label: 'A', x: -2.5, y: -1 },
    { id: 'p2', label: 'B', x: 2.5, y: -1 },
    { id: 'p3', label: 'C', x: 0, y: 2.8 },
  ];
}

function hexToRgba(hex: string, alpha: number): string {
  const m = hex.trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return `rgba(56, 189, 248, ${alpha})`;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
}

function lineLength(a: DrawPoint, b: DrawPoint, scope: Record<string, unknown>): number {
  const ax = a.varX && typeof scope[a.varX] === 'number' ? Number(scope[a.varX]) : a.x;
  const ay = a.varY && typeof scope[a.varY] === 'number' ? Number(scope[a.varY]) : a.y;
  const bx = b.varX && typeof scope[b.varX] === 'number' ? Number(scope[b.varX]) : b.x;
  const by = b.varY && typeof scope[b.varY] === 'number' ? Number(scope[b.varY]) : b.y;
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Interactive 2D/3D drawing workspace. The canvas uses pointer events so the same
 * point-selection and dragging model works with a mouse, pen, or touchscreen.
 */
export const DrawingStudioPanel: React.FC<DrawingStudioPanelProps> = ({
  variables,
  scope,
  initialShape,
  onInsertIntoEditor,
}) => {
  const { lang } = useI18n();
  const isAr = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{ pointerId: number; pointId: string; moved: boolean; startX: number; startY: number } | null>(null);
  const wireDragRef = useRef<{ pointerId: number; fromId: string } | null>(null);
  const lineDragRef = useRef<{ pointerId: number; lineId: string; lastWorld: { x: number; y: number } } | null>(null);

  const [mode, setMode] = useState<ShapeMode>('select');
  const [geometryMode, setGeometryMode] = useState<ShapeMode>('points');
  const [points, setPoints] = useState<DrawPoint[]>([]);
  const [lines, setLines] = useState<DrawLine[]>([]);
  const [radius, setRadius] = useState(2.5);
  const [depth, setDepth] = useState(2.5);
  const [color, setColor] = useState(PALETTE[0]);
  const [is3D, setIs3D] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [drawFromId, setDrawFromId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; pointId: string } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 640, height: 260 });
  const [wirePreview, setWirePreview] = useState<{ fromId: string; x: number; y: number } | null>(null);

  const numericVars = useMemo(
    () => variables.filter((v) => v.kind === 'number' && typeof v.numericValue === 'number' && Number.isFinite(v.numericValue)),
    [variables]
  );

  useEffect(() => {
    if (!initialShape) return;
    setColor(initialShape.color || PALETTE[0]);
    setLines([]);
    setSelectedLineId(null);
    setDrawFromId(null);
    if (initialShape.type === 'polygon') {
      setMode('select');
      setGeometryMode('polygon');
      const next = initialShape.points.map((p, i) => ({ id: `init-${i}`, label: String.fromCharCode(65 + i), x: p.x, y: p.y }));
      setPoints(next);
      setSelectedPointId(null);
    } else if (initialShape.type === 'circle') {
      setMode('select');
      setGeometryMode('circle');
      setRadius(initialShape.r);
      setPoints([{ id: 'init-c', label: 'O', x: initialShape.cx, y: initialShape.cy }]);
      setSelectedPointId(null);
    } else if (initialShape.type === 'segment' || initialShape.type === 'line' || initialShape.type === 'vector') {
      setMode('select');
      setGeometryMode(initialShape.type === 'vector' ? 'vector' : 'segment');
      const next = [
        { id: 'init-1', label: 'A', x: initialShape.x1, y: initialShape.y1 },
        { id: 'init-2', label: 'B', x: initialShape.x2, y: initialShape.y2 },
      ];
      const line = { id: 'init-line', label: initialShape.label || 'AB', fromId: next[0].id, toId: next[1].id, color: initialShape.color || PALETTE[0] };
      setPoints(next);
      setLines([line]);
      setSelectedLineId(null);
      setSelectedPointId(null);
    } else if (initialShape.type === 'point') {
      setMode('select');
      setGeometryMode('points');
      setPoints([{ id: 'init-p', label: initialShape.label || 'P', x: initialShape.x, y: initialShape.y }]);
      setSelectedPointId(null);
    }
  }, [initialShape]);

  const resolvedPoints = useMemo(
    () => points.map((p) => ({
      ...p,
      rx: p.varX && typeof scope[p.varX] === 'number' ? Number(scope[p.varX]) : p.x,
      ry: p.varY && typeof scope[p.varY] === 'number' ? Number(scope[p.varY]) : p.y,
    })),
    [points, scope]
  );

  const pointById = useCallback((id: string) => points.find((p) => p.id === id), [points]);
  const selectedPoint = points.find((p) => p.id === selectedPointId) ?? null;
  const selectedLine = lines.find((line) => line.id === selectedLineId) ?? null;
  const selectedLineFrom = selectedLine ? pointById(selectedLine.fromId) : undefined;
  const selectedLineTo = selectedLine ? pointById(selectedLine.toId) : undefined;

  const metrics = useMemo<{ points: number; edges: number; faces: number; width: number; height: number; depth: number; perimeter: number; area: number; volume?: number; angle?: number }>(() => {
    const n = resolvedPoints.length;
    if (geometryMode === 'circle') {
      const d = radius * 2;
      const area = Math.PI * radius * radius;
      return {
        points: is3D ? 2 : 1,
        edges: is3D ? 2 : 1,
        faces: is3D ? 3 : 1,
        width: d,
        height: d,
        depth: is3D ? depth : 0,
        perimeter: 2 * Math.PI * radius,
        area,
        volume: is3D ? area * depth : undefined,
        angle: undefined as number | undefined,
      };
    }
    if (n === 0) {
      return { points: 0, edges: 0, faces: 0, width: 0, height: 0, depth: 0, perimeter: 0, area: 0, angle: undefined as number | undefined };
    }
    const xs = resolvedPoints.map((p) => p.rx);
    const ys = resolvedPoints.map((p) => p.ry);
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    let perimeter = 0;
    let shoelace = 0;
    if (geometryMode === 'polygon' && n >= 3) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        shoelace += resolvedPoints[i].rx * resolvedPoints[j].ry - resolvedPoints[j].rx * resolvedPoints[i].ry;
        perimeter += Math.hypot(resolvedPoints[j].rx - resolvedPoints[i].rx, resolvedPoints[j].ry - resolvedPoints[i].ry);
      }
      const area = Math.abs(shoelace) / 2;
      return { points: is3D ? n * 2 : n, edges: is3D ? n * 3 : n, faces: is3D ? n + 2 : 1, width, height, depth: is3D ? depth : 0, perimeter, area, volume: is3D ? area * depth : undefined, angle: undefined as number | undefined };
    }
    for (let i = 0; i < n - 1; i++) perimeter += Math.hypot(resolvedPoints[i + 1].rx - resolvedPoints[i].rx, resolvedPoints[i + 1].ry - resolvedPoints[i].ry);
    let angle: number | undefined;
    if (geometryMode === 'angle' && n >= 3) {
      const [a, vertex, c] = resolvedPoints;
      const v1 = { x: a.rx - vertex.rx, y: a.ry - vertex.ry };
      const v2 = { x: c.rx - vertex.rx, y: c.ry - vertex.ry };
      const denom = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
      if (denom > 0) angle = Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / denom))) * 180 / Math.PI;
    }
    const edgeCount = geometryMode === 'points' ? lines.length : geometryMode === 'angle' ? 2 : geometryMode === 'segment' || geometryMode === 'vector' ? (n >= 2 ? 1 : 0) : 0;
    return { points: n, edges: edgeCount, faces: 0, width, height, depth: is3D ? depth : 0, perimeter, area: 0, angle };
  }, [resolvedPoints, geometryMode, radius, depth, is3D, lines.length]);

  const preview3DShapes: Geometry3DShape[] = useMemo(() => {
    if (geometryMode === 'points' && lines.length > 0) {
      return lines.flatMap((line) => {
        const a = resolvedPoints.find((point) => point.id === line.fromId);
        const b = resolvedPoints.find((point) => point.id === line.toId);
        return a && b ? [{ id: `draw-3d-${line.id}`, type: 'vector3d' as const, x: b.rx - a.rx, y: b.ry - a.ry, z: 0, label: line.label, color: line.color, sourceLine: 0 }] : [];
      });
    }
    if ((geometryMode === 'segment' || geometryMode === 'vector') && resolvedPoints.length >= 2) {
      const a = resolvedPoints[0]; const b = resolvedPoints[1];
      return [{ id: 'draw-3d-segment', type: 'vector3d', x: b.rx - a.rx, y: b.ry - a.ry, z: 0, label: `${a.label}→${b.label}`, color: lines[0]?.color || color, sourceLine: 0 }];
    }
    if (geometryMode === 'circle') return [{ id: 'draw-3d-cyl', type: 'cylinder', r: radius, h: depth, label: `Cylinder (r=${radius}, h=${depth})`, color, sourceLine: 0 }];
    if (geometryMode === 'polygon' && resolvedPoints.length >= 3) {
      return [{ id: 'draw-3d-prism', type: 'extruded', points: resolvedPoints.map((p) => ({ x: p.rx, y: p.ry })), depth, label: `${resolvedPoints.length}-gon Prism (h=${depth})`, color, sourceLine: 0 }];
    }
    if (resolvedPoints.length >= 2) {
      const a = resolvedPoints[0], b = resolvedPoints[resolvedPoints.length - 1];
      return [{ id: 'draw-3d-vec', type: 'vector3d', x: b.rx - a.rx, y: b.ry - a.ry, z: geometryMode === 'angle' ? 0 : depth, label: `${a.label}→${b.label}`, color, sourceLine: 0 }];
    }
    return [{ id: 'draw-3d-pt', type: 'sphere', r: 0.6, label: resolvedPoints[0]?.label || 'P', color, sourceLine: 0 }];
  }, [geometryMode, resolvedPoints, radius, depth, color, lines]);

  // Keep the drawing surface in sync with orientation changes, resizing and mobile split layouts.
  useEffect(() => {
    const parent = canvasRef.current?.parentElement;
    if (!parent) return;
    const update = () => setCanvasSize({ width: Math.max(160, parent.clientWidth), height: Math.max(150, parent.clientHeight) });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [is3D]);

  const getTransform = useCallback((width: number, height: number) => {
    const minX = -6;
    const maxX = 6;
    const spanY = (maxX - minX) / Math.max(0.5, width / Math.max(1, height));
    const minY = -spanY / 2;
    const maxY = spanY / 2;
    return {
      toScreen: (x: number, y: number) => ({ x: ((x - minX) / (maxX - minX)) * width, y: height - ((y - minY) / (maxY - minY)) * height }),
      toWorld: (x: number, y: number) => ({ x: minX + (x / width) * (maxX - minX), y: spanY / 2 - (y / height) * spanY }),
      minY,
      maxY,
    };
  }, []);

  // Canvas rendering: points, connected segments, angles, polygons and circles.
  useEffect(() => {
    if (is3D) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = Math.max(160, canvasSize.width);
    const height = Math.max(150, canvasSize.height);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isLight = !document.documentElement.classList.contains('dark');
    const { toScreen, minY, maxY } = getTransform(width, height);
    ctx.fillStyle = isLight ? '#ffffff' : '#161618';
    ctx.fillRect(0, 0, width, height);

    // Grid and axes
    ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let x = -6; x <= 6; x++) {
      const px = toScreen(x, 0).x;
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, height); ctx.stroke();
    }
    for (let y = Math.ceil(minY); y <= maxY; y++) {
      const py = toScreen(0, y).y;
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(width, py); ctx.stroke();
    }
    ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.42)' : 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(toScreen(0, minY).x, 0); ctx.lineTo(toScreen(0, maxY).x, height); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, toScreen(0, 0).y); ctx.lineTo(width, toScreen(0, 0).y); ctx.stroke();

    const byId = new Map(resolvedPoints.map((p) => [p.id, p]));
    const strokeLine = (a: { rx: number; ry: number }, b: { rx: number; ry: number }, lineColor: string, selected = false, arrow = false) => {
      const pa = toScreen(a.rx, a.ry);
      const pb = toScreen(b.rx, b.ry);
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = selected ? 3.8 : 2.3;
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      if (arrow) {
        const angle = Math.atan2(pb.y - pa.y, pb.x - pa.x);
        ctx.fillStyle = lineColor;
        ctx.beginPath();
        ctx.moveTo(pb.x, pb.y);
        ctx.lineTo(pb.x - 11 * Math.cos(angle - 0.48), pb.y - 11 * Math.sin(angle - 0.48));
        ctx.lineTo(pb.x - 11 * Math.cos(angle + 0.48), pb.y - 11 * Math.sin(angle + 0.48));
        ctx.closePath(); ctx.fill();
      }
    };

    if (geometryMode === 'circle' && resolvedPoints[0]) {
      const center = toScreen(resolvedPoints[0].rx, resolvedPoints[0].ry);
      const scale = width / 12;
      ctx.beginPath(); ctx.arc(center.x, center.y, Math.max(2, radius * scale), 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(color, 0.18); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.stroke();
    } else if (geometryMode === 'polygon' && resolvedPoints.length >= 2) {
      ctx.beginPath();
      resolvedPoints.forEach((p, i) => { const pos = toScreen(p.rx, p.ry); i === 0 ? ctx.moveTo(pos.x, pos.y) : ctx.lineTo(pos.x, pos.y); });
      if (resolvedPoints.length >= 3) { ctx.closePath(); ctx.fillStyle = hexToRgba(color, 0.18); ctx.fill(); }
      ctx.strokeStyle = color; ctx.lineWidth = 2.3; ctx.stroke();
    } else if ((geometryMode === 'segment' || geometryMode === 'vector') && resolvedPoints.length >= 2) {
      const activeLine = lines[0];
      strokeLine(resolvedPoints[0], resolvedPoints[1], activeLine?.color || color, activeLine?.id === selectedLineId, geometryMode === 'vector');
    } else if (geometryMode === 'angle' && resolvedPoints.length >= 3) {
      const [a, vertex, c] = resolvedPoints;
      strokeLine(vertex, a, color);
      strokeLine(vertex, c, color);
      const v = toScreen(vertex.rx, vertex.ry);
      const pa = toScreen(a.rx, a.ry);
      const pc = toScreen(c.rx, c.ry);
      const start = Math.atan2(pa.y - v.y, pa.x - v.x);
      const end = Math.atan2(pc.y - v.y, pc.x - v.x);
      const diff = ((end - start + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      ctx.beginPath(); ctx.arc(v.x, v.y, 23, start, start + diff, diff < 0);
      ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.stroke();
    }

    // Extra segments created by double-click or Draw from the point context menu.
    for (const line of (geometryMode === 'points' ? lines : [])) {
      const a = byId.get(line.fromId);
      const b = byId.get(line.toId);
      if (a && b) strokeLine(a, b, line.color, line.id === selectedLineId, geometryMode === 'vector');
    }

    if (wirePreview) {
      const from = byId.get(wirePreview.fromId);
      if (from) {
        const start = toScreen(from.rx, from.ry);
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(wirePreview.x, wirePreview.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    resolvedPoints.forEach((p) => {
      const pos = toScreen(p.rx, p.ry);
      const isSelected = p.id === selectedPointId;
      ctx.beginPath(); ctx.arc(pos.x, pos.y, isSelected ? 6.5 : 4.8, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = isSelected ? '#fbbf24' : '#ffffff'; ctx.lineWidth = isSelected ? 2.2 : 1.4; ctx.stroke();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = isLight ? '#111827' : '#f3f4f6';
      const coordTag = `${p.label}(${p.varX || p.rx.toFixed(1)}, ${p.varY || p.ry.toFixed(1)})`;
      ctx.fillText(coordTag, pos.x + 8, pos.y - 7);
    });
  }, [is3D, canvasSize, getTransform, geometryMode, resolvedPoints, radius, color, lines, selectedPointId, selectedLineId, wirePreview]);

  const addLineBetween = useCallback((fromId: string, toId: string) => {
    if (fromId === toId) return;
    const from = points.find((p) => p.id === fromId);
    const to = points.find((p) => p.id === toId);
    if (!from || !to) return;
    const exists = lines.some((line) => (line.fromId === fromId && line.toId === toId) || (line.fromId === toId && line.toId === fromId));
    if (exists) {
      const existing = lines.find((line) => (line.fromId === fromId && line.toId === toId) || (line.fromId === toId && line.toId === fromId));
      setSelectedLineId(existing?.id ?? null);
      setSelectedPointId(null);
      setDrawFromId(null);
      setWirePreview(null);
      setContextMenu(null);
      return;
    }
    const newLine = { id: makeId('line'), label: `${from.label}${to.label}`, fromId, toId, color };
    setLines((prev) => [...prev, newLine]);
    setSelectedLineId(newLine.id);
    setSelectedPointId(null);
    setDrawFromId(null);
    setContextMenu(null);
  }, [points, lines, color]);

  const hitPoint = useCallback((clientX: number, clientY: number): string | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { toScreen } = getTransform(rect.width, rect.height);
    let nearest: { id: string; distance: number } | null = null;
    for (const point of resolvedPoints) {
      const pos = toScreen(point.rx, point.ry);
      const distance = Math.hypot(clientX - rect.left - pos.x, clientY - rect.top - pos.y);
      if (distance <= 21 && (!nearest || distance < nearest.distance)) nearest = { id: point.id, distance };
    }
    return nearest?.id ?? null;
  }, [getTransform, resolvedPoints]);

  const hitLine = useCallback((clientX: number, clientY: number): string | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { toScreen } = getTransform(rect.width, rect.height);
    let nearest: { id: string; distance: number } | null = null;
    for (const line of lines) {
      const a = resolvedPoints.find((point) => point.id === line.fromId);
      const b = resolvedPoints.find((point) => point.id === line.toId);
      if (!a || !b) continue;
      const pa = toScreen(a.rx, a.ry);
      const pb = toScreen(b.rx, b.ry);
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const lengthSq = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((px - pa.x) * dx + (py - pa.y) * dy) / lengthSq));
      const distance = Math.hypot(px - (pa.x + t * dx), py - (pa.y + t * dy));
      if (distance <= 10 && (!nearest || distance < nearest.distance)) nearest = { id: line.id, distance };
    }
    return nearest?.id ?? null;
  }, [getTransform, lines, resolvedPoints]);

  const pointerWorld = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return getTransform(rect.width, rect.height).toWorld(clientX - rect.left, clientY - rect.top);
  }, [getTransform]);

  const openPointMenu = (pointId: string, clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    setSelectedPointId(pointId);
    setSelectedLineId(null);
    setContextMenu({ x: clientX - rect.left, y: clientY - rect.top, pointId });
  };

  const startPointDrag = (e: React.PointerEvent<HTMLCanvasElement>, pointId: string) => {
    dragRef.current = { pointerId: e.pointerId, pointId, moved: false, startX: e.clientX, startY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.focus();
    const pointId = hitPoint(e.clientX, e.clientY);
    setContextMenu(null);

    // A double-click arms a wire. Drag from that source point to another point.
    if (drawFromId && pointId) {
      if (pointId === drawFromId) {
        wireDragRef.current = { pointerId: e.pointerId, fromId: drawFromId };
        const rect = e.currentTarget.getBoundingClientRect();
        setWirePreview({ fromId: drawFromId, x: e.clientX - rect.left, y: e.clientY - rect.top });
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      addLineBetween(drawFromId, pointId);
      return;
    }

    if (mode === 'select') {
      if (pointId) {
        setSelectedPointId(pointId);
        setSelectedLineId(null);
        startPointDrag(e, pointId);
        if (e.pointerType === 'touch') {
          if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = window.setTimeout(() => openPointMenu(pointId, e.clientX, e.clientY), 560);
        }
        return;
      }
      const lineId = hitLine(e.clientX, e.clientY);
      if (lineId) {
        setSelectedLineId(lineId);
        setSelectedPointId(null);
        setDrawFromId(null);
        setWirePreview(null);
        lineDragRef.current = { pointerId: e.pointerId, lineId, lastWorld: pointerWorld(e.clientX, e.clientY) };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      setSelectedPointId(null);
      setSelectedLineId(null);
      setDrawFromId(null);
      setWirePreview(null);
      return;
    }

    if (mode === 'points') {
      if (pointId) {
        setSelectedPointId(pointId);
        setSelectedLineId(null);
        startPointDrag(e, pointId);
        return;
      }
      const world = pointerWorld(e.clientX, e.clientY);
      const nextPoint = { id: makeId(), label: String.fromCharCode(65 + (points.length % 26)), x: Number(world.x.toFixed(2)), y: Number(world.y.toFixed(2)) };
      setPoints((prev) => [...prev, nextPoint]);
      setSelectedPointId(nextPoint.id);
      setSelectedLineId(null);
      return;
    }

    if (pointId) {
      setSelectedPointId(pointId);
      setSelectedLineId(null);
      startPointDrag(e, pointId);
      return;
    }

    const world = pointerWorld(e.clientX, e.clientY);
    const round = (n: number) => Number(n.toFixed(2));
    if (mode === 'circle') {
      const p = { id: makeId(), label: 'O', x: round(world.x), y: round(world.y) };
      setPoints([p]); setSelectedPointId(null); setSelectedLineId(null); return;
    }
    if (mode === 'segment' || mode === 'vector') {
      const first = points[0] ?? { id: makeId(), label: 'A', x: round(world.x), y: round(world.y) };
      const second = { id: points[1]?.id ?? makeId(), label: 'B', x: round(world.x), y: round(world.y) };
      setPoints([first, second]); setSelectedPointId(null); setSelectedLineId(null);
      if (!lines.length) setLines([{ id: makeId('line'), label: 'AB', fromId: first.id, toId: second.id, color }]);
      return;
    }
    if (mode === 'angle') {
      const next = [...points];
      if (next.length < 3) next.push({ id: makeId(), label: String.fromCharCode(65 + next.length), x: round(world.x), y: round(world.y) });
      else next[2] = { ...next[2], x: round(world.x), y: round(world.y), varX: undefined, varY: undefined };
      setPoints(next); setSelectedPointId(null); setSelectedLineId(null); return;
    }
    if (mode === 'polygon') {
      const nextPoint = { id: makeId(), label: String.fromCharCode(65 + (points.length % 26)), x: round(world.x), y: round(world.y) };
      setPoints((prev) => [...prev, nextPoint]);
      setSelectedPointId(null); setSelectedLineId(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wire = wireDragRef.current;
    if (wire && wire.pointerId === e.pointerId) {
      const rect = e.currentTarget.getBoundingClientRect();
      setWirePreview({ fromId: wire.fromId, x: e.clientX - rect.left, y: e.clientY - rect.top });
      if (longPressTimerRef.current) { window.clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null; }
      return;
    }

    const lineDrag = lineDragRef.current;
    if (lineDrag && lineDrag.pointerId === e.pointerId) {
      const world = pointerWorld(e.clientX, e.clientY);
      const dx = world.x - lineDrag.lastWorld.x;
      const dy = world.y - lineDrag.lastWorld.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.0001) {
        const line = lines.find((item) => item.id === lineDrag.lineId);
        if (line) {
          setPoints((prev) => prev.map((point) => {
            if (point.id !== line.fromId && point.id !== line.toId) return point;
            return { ...point, x: point.varX ? point.x : Number((point.x + dx).toFixed(2)), y: point.varY ? point.y : Number((point.y + dy).toFixed(2)) };
          }));
          lineDrag.lastWorld = world;
        }
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (moved < 4) return;
    drag.moved = true;
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    const world = pointerWorld(e.clientX, e.clientY);
    setPoints((prev) => prev.map((point) => point.id === drag.pointId ? {
      ...point,
      x: point.varX ? point.x : Number(world.x.toFixed(2)),
      y: point.varY ? point.y : Number(world.y.toFixed(2)),
    } : point));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    const wire = wireDragRef.current;
    if (wire?.pointerId === e.pointerId) {
      const targetId = hitPoint(e.clientX, e.clientY);
      if (targetId && targetId !== wire.fromId) addLineBetween(wire.fromId, targetId);
      wireDragRef.current = null;
      setWirePreview(null);
      return;
    }
    if (lineDragRef.current?.pointerId === e.pointerId) lineDragRef.current = null;
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (wireDragRef.current?.pointerId === e.pointerId) {
      wireDragRef.current = null;
      setWirePreview(null);
      setDrawFromId(null);
    }
    if (lineDragRef.current?.pointerId === e.pointerId) lineDragRef.current = null;
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const targetId = hitPoint(e.clientX, e.clientY);
    if (!targetId) return;
    setSelectedPointId(targetId);
    setSelectedLineId(null);
    setDrawFromId(targetId);
    setWirePreview(null);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pointId = hitPoint(e.clientX, e.clientY);
    if (pointId) openPointMenu(pointId, e.clientX, e.clientY);
  };

  const deleteSelection = () => {
    if (selectedLineId) {
      setLines((prev) => prev.filter((line) => line.id !== selectedLineId));
      setSelectedLineId(null);
      // Preset segments/vectors are rendered from their two endpoint points;
      // switch back to free points when their only connecting line is deleted.
      if (geometryMode === 'segment' || geometryMode === 'vector') {
        setGeometryMode('points');
        setMode('select');
      }
      return;
    }
    if (selectedPointId) {
      const removedId = selectedPointId;
      setPoints((prev) => prev.filter((point) => point.id !== removedId));
      setLines((prev) => prev.filter((line) => line.fromId !== removedId && line.toId !== removedId));
      setSelectedPointId(null);
      setSelectedLineId(null);
    }
  };

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelection();
    } else if (e.key === 'Escape') {
      setDrawFromId(null);
      setWirePreview(null);
      setContextMenu(null);
      setSelectedPointId(null);
      setSelectedLineId(null);
    }
  };

  const updatePoint = (id: string, patch: Partial<DrawPoint>) => setPoints((prev) => prev.map((p) => p.id === id ? { ...p, ...patch } : p));

  const buildCommand = () => {
    const arg = (p: DrawPoint, axis: 'x' | 'y') => axis === 'x' ? p.varX || String(p.x) : p.varY || String(p.y);
    const col = (value = color) => `"${value}"`;
    if (is3D) {
      if (geometryMode === 'points' && lines.length > 0) {
        return lines.map((line) => {
          const a = points.find((point) => point.id === line.fromId);
          const b = points.find((point) => point.id === line.toId);
          return a && b ? `vector3d(${arg(b, 'x')} - ${arg(a, 'x')}, ${arg(b, 'y')} - ${arg(a, 'y')}, 0, ${JSON.stringify(line.label)}, ${col(line.color)})` : '';
        }).filter(Boolean).join('\n');
      }
      if (geometryMode === 'circle') return `cylinder3d(${radius}, ${depth}, ${col()})`;
      if ((geometryMode === 'segment' || geometryMode === 'vector') && points.length >= 2) {
        const lineColor = lines[0]?.color || color;
        return `vector3d(${arg(points[1], 'x')} - ${arg(points[0], 'x')}, ${arg(points[1], 'y')} - ${arg(points[0], 'y')}, 0, ${JSON.stringify(lines[0]?.label || 'AB')}, ${col(lineColor)})`;
      }
      if (geometryMode === 'polygon' && points.length >= 3) {
        const list = points.map((p) => `[${arg(p, 'x')}, ${arg(p, 'y')}]`).join(', ');
        return `prism3d(${depth}, ${list}, ${col()})`;
      }
      if (points.length >= 2) return `vector3d(${arg(points[1], 'x')} - ${arg(points[0], 'x')}, ${arg(points[1], 'y')} - ${arg(points[0], 'y')}, ${depth}, ${col()})`;
      return `sphere3d(${radius}, ${col()})`;
    }
    if (geometryMode === 'circle' && points[0]) return `circle(${arg(points[0], 'x')}, ${arg(points[0], 'y')}, ${radius}, ${col()})`;
    if (geometryMode === 'points') {
      const pointCommands = points.map((p) => `point(${arg(p, 'x')}, ${arg(p, 'y')}, ${JSON.stringify(p.label)}, ${col()})`);
      const lineCommands = lines.map((line) => {
        const a = points.find((p) => p.id === line.fromId);
        const b = points.find((p) => p.id === line.toId);
        return a && b ? `segment(${arg(a, 'x')}, ${arg(a, 'y')}, ${arg(b, 'x')}, ${arg(b, 'y')}, ${JSON.stringify(line.label)}, ${col(line.color)})` : '';
      }).filter(Boolean);
      return [...pointCommands, ...lineCommands].join('\n');
    }
    if ((geometryMode === 'segment' || geometryMode === 'vector') && points.length >= 2) {
      const fn = geometryMode === 'vector' ? 'displacement' : 'segment';
      const lineColor = lines[0]?.color || color;
      return `${fn}(${arg(points[0], 'x')}, ${arg(points[0], 'y')}, ${arg(points[1], 'x')}, ${arg(points[1], 'y')}, ${JSON.stringify(lines[0]?.label || `${points[0].label}${points[1].label}`)}, ${col(lineColor)})`;
    }
    if (geometryMode === 'angle' && points.length >= 3) {
      const [a, vertex, c] = points;
      return `segment(${arg(vertex, 'x')}, ${arg(vertex, 'y')}, ${arg(a, 'x')}, ${arg(a, 'y')}, ${col()})\nsegment(${arg(vertex, 'x')}, ${arg(vertex, 'y')}, ${arg(c, 'x')}, ${arg(c, 'y')}, ${col()})\n// ∠${a.label}${vertex.label}${c.label} = ${metrics.angle?.toFixed(2) ?? '—'}°`;
    }
    if (geometryMode === 'polygon' && points.length === 3) return `triangle(${points.map((p) => `${arg(p, 'x')}, ${arg(p, 'y')}`).join(', ')}, ${col()})`;
    const list = points.map((p) => `[${arg(p, 'x')}, ${arg(p, 'y')}]`).join(', ');
    return `polygon(${list}, ${col()})`;
  };

  const clearSelectionForToolChange = () => {
    setSelectedPointId(null);
    setSelectedLineId(null);
    setDrawFromId(null);
    setWirePreview(null);
    setContextMenu(null);
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    dragRef.current = null;
    wireDragRef.current = null;
    lineDragRef.current = null;
  };

  const toolbarTools = [
    { id: 'select', icon: <MousePointer2 size={15} />, title: isAr ? 'تحديد وتحريك' : 'Select and move', onClick: () => { clearSelectionForToolChange(); setMode('select'); } },
    { id: 'points', icon: <Dot size={17} />, title: isAr ? 'نقطة' : 'Point', onClick: () => { clearSelectionForToolChange(); setMode('points'); setGeometryMode('points'); } },
    { id: 'segment', icon: <Minus size={15} />, title: isAr ? 'خط / قطعة مستقيمة' : 'Line segment', onClick: () => { clearSelectionForToolChange(); setMode('segment'); setGeometryMode('segment'); const next = makeDefaultPoints('segment'); const line = { id: makeId('line'), label: 'AB', fromId: next[0].id, toId: next[1].id, color }; setPoints(next); setLines([line]); } },
    { id: 'vector', icon: <ArrowUpRight size={15} />, title: isAr ? 'متجه / سهم' : 'Vector / Arrow', onClick: () => { clearSelectionForToolChange(); setMode('vector'); setGeometryMode('vector'); const next = makeDefaultPoints('segment'); const line = { id: makeId('line'), label: 'AB', fromId: next[0].id, toId: next[1].id, color }; setPoints(next); setLines([line]); } },
    { id: 'angle', icon: <CornerUpLeft size={15} />, title: isAr ? 'زاوية' : 'Angle', onClick: () => { clearSelectionForToolChange(); setMode('angle'); setGeometryMode('angle'); setPoints(makeDefaultPoints('angle')); setLines([]); } },
    { id: 'triangle', icon: <Triangle size={15} />, title: isAr ? 'مثلث' : 'Triangle', onClick: () => { clearSelectionForToolChange(); setMode('polygon'); setGeometryMode('polygon'); setPoints(makeDefaultPoints('triangle')); setLines([]); } },
    { id: 'rectangle', icon: <Square size={15} />, title: isAr ? 'مستطيل' : 'Rectangle', onClick: () => { clearSelectionForToolChange(); setMode('polygon'); setGeometryMode('polygon'); setPoints(makeDefaultPoints('rect')); setLines([]); } },
    { id: 'polygon', icon: <Pentagon size={15} />, title: isAr ? 'مضلع' : 'Polygon', onClick: () => { clearSelectionForToolChange(); setMode('polygon'); setGeometryMode('polygon'); setPoints(makeDefaultPoints('pentagon')); setLines([]); } },
    { id: 'circle', icon: <Circle size={15} />, title: isAr ? 'دائرة' : 'Circle', onClick: () => { clearSelectionForToolChange(); setMode('circle'); setGeometryMode('circle'); setPoints(makeDefaultPoints('circle')); setLines([]); } },
  ];

  const lineLengthValue = selectedLineFrom && selectedLineTo ? lineLength(selectedLineFrom, selectedLineTo, scope) : 0;
  const activeLineLength = geometryMode === 'segment' || geometryMode === 'vector' ? (points.length >= 2 ? lineLength(points[0], points[1], scope) : 0) : lineLengthValue;

  return (
    <div className="drawing-studio h-full min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--ide-bg-panel)', color: 'var(--ide-text-primary)' }}>
      {/* Wrapping toolbar keeps drawing controls clear of device chrome on narrow screens. */}
      <div className="drawing-studio-toolbar shrink-0 flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 border-b text-[11px] select-none" style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-sidebar)' }}>
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          {toolbarTools.map((tool) => (
            <button key={tool.id} type="button" onClick={tool.onClick} title={tool.title} aria-label={tool.title}
              className="min-w-8 min-h-8 flex items-center justify-center gap-1 px-2 rounded-md cursor-pointer transition-colors"
              style={{ backgroundColor: (tool.id === mode || (tool.id === 'triangle' && mode === 'polygon' && geometryMode === 'polygon' && points.length === 3)) ? 'var(--ide-accent-soft)' : 'transparent', color: (tool.id === mode || (tool.id === 'triangle' && mode === 'polygon' && geometryMode === 'polygon' && points.length === 3)) ? 'var(--ide-accent)' : 'var(--ide-text-primary)' }}>
              {tool.icon}<span className="hidden xl:inline">{tool.title}</span>
            </button>
          ))}
          <span className="w-px h-5 mx-1 opacity-25 bg-current hidden sm:block" />
          <div className="flex items-center gap-1 px-0.5">
            {PALETTE.map((hex) => (
              <button key={hex} type="button" onClick={() => { setColor(hex); if (selectedLineId) setLines((prev) => prev.map((line) => line.id === selectedLineId ? { ...line, color: hex } : line)); }} className="w-4 h-4 sm:w-3.5 sm:h-3.5 rounded-full cursor-pointer shrink-0"
                style={{ backgroundColor: hex, transform: color === hex ? 'scale(1.22)' : undefined, outline: color === hex ? '1.5px solid var(--ide-text-bright)' : undefined, outlineOffset: '2px' }} title={hex} aria-label={`Set drawing color ${hex}`} />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 ms-auto shrink-0">
          <button type="button" onClick={deleteSelection} disabled={!selectedPointId && !selectedLineId}
            className="min-h-8 flex items-center gap-1 px-2 rounded-md border disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            style={{ borderColor: 'var(--ide-border)', color: selectedPointId || selectedLineId ? '#ef4444' : 'var(--ide-text-muted)' }}
            title={isAr ? 'حذف العنصر المحدد' : 'Delete selected object'} aria-label={isAr ? 'حذف العنصر المحدد' : 'Delete selected object'}>
            <Trash2 size={13} /><span className="hidden sm:inline">{isAr ? 'حذف' : 'Delete'}</span>
          </button>
          {is3D && <label className="flex items-center gap-1 text-[11px] math-ltr"><span>h:</span><input type="number" step="0.5" min="0.5" max="10" value={depth} onChange={(e) => setDepth(Math.max(0.5, Number(e.target.value) || 2))} className="w-14 min-h-8 px-1.5 rounded border" style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }} /></label>}
          <button type="button" onClick={() => setIs3D((v) => !v)} className="min-h-8 flex items-center gap-1 px-2 rounded-md border cursor-pointer font-medium" style={{ backgroundColor: is3D ? 'var(--ide-accent)' : 'transparent', borderColor: is3D ? 'var(--ide-accent)' : 'var(--ide-border)', color: is3D ? '#fff' : 'var(--ide-text-primary)' }}><Box size={13} />3D</button>
          <button type="button" onClick={() => setShowDetails((v) => !v)} className="min-h-8 flex items-center gap-1 px-2 rounded-md border cursor-pointer" style={{ backgroundColor: showDetails ? 'var(--ide-accent-soft)' : 'transparent', borderColor: showDetails ? 'var(--ide-border-focus)' : 'var(--ide-border)', color: showDetails ? 'var(--ide-accent)' : 'var(--ide-text-primary)' }}><Info size={13} /><span className="hidden sm:inline">{isAr ? 'تفاصيل' : 'Details'}</span></button>
          <button type="button" onClick={() => onInsertIntoEditor(buildCommand())} className="min-h-8 flex items-center gap-1 px-2.5 rounded-md text-white cursor-pointer font-medium" style={{ backgroundColor: 'var(--ide-accent)' }}><Link2 size={13} /><span>{isAr ? 'إدراج' : 'Insert'}</span></button>
        </div>
      </div>

      {/* Canvas and inspector */}
      <div className="drawing-studio-workspace flex-1 min-h-0 flex overflow-hidden">
        <div className="drawing-studio-canvas-wrap flex-1 min-w-0 min-h-0 relative overflow-hidden">
          {is3D ? <React.Suspense fallback={null}><Geometry3DView shapes={preview3DShapes} scope={scope} /></React.Suspense> : (
            <canvas ref={canvasRef} tabIndex={0} onKeyDown={handleCanvasKeyDown} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerCancel}
              onDoubleClick={handleDoubleClick} onContextMenu={handleContextMenu} className="block w-full h-full outline-none"
              style={{ touchAction: 'none', cursor: mode === 'select' ? 'default' : 'crosshair' }} title={isAr ? 'أداة التحديد لتحريك العناصر. أداة النقطة لإضافة نقاط.' : 'Select to move objects. Choose the Point tool to create points.'} />
          )}

          {contextMenu && !is3D && (
            <div className="absolute z-30 min-w-36 rounded-lg border p-1 shadow-xl" style={{ left: Math.min(contextMenu.x, Math.max(8, canvasSize.width - 150)), top: Math.min(contextMenu.y, Math.max(8, canvasSize.height - 88)), backgroundColor: 'var(--ide-bg-dropdown)', borderColor: 'var(--ide-border)' }}>
              <button type="button" className="w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-start text-[12px] hover:bg-white/10" onClick={() => { setDrawFromId(contextMenu.pointId); setSelectedPointId(contextMenu.pointId); setSelectedLineId(null); setContextMenu(null); }}><Ruler size={14} />{isAr ? 'ارسم خطاً من هذه النقطة' : 'Draw line from here'}</button>
              <button type="button" className="w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-start text-[12px] hover:bg-white/10" onClick={() => { setMode('select'); setSelectedPointId(contextMenu.pointId); setSelectedLineId(null); setDrawFromId(null); setWirePreview(null); setContextMenu(null); }}><MousePointer2 size={14} />{isAr ? 'تحديد النقطة' : 'Select point'}</button>
            </div>
          )}

          {drawFromId && !contextMenu && (
            <div className="absolute top-2 inset-x-2 z-20 flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-[11px] shadow" style={{ backgroundColor: 'var(--ide-bg-dropdown)', borderColor: 'var(--ide-border)' }}>
              <span>{isAr ? `اختر النقطة الثانية للربط مع ${pointById(drawFromId)?.label ?? ''}` : `Choose a second point to connect to ${pointById(drawFromId)?.label ?? ''}`}</span>
              <button type="button" onClick={() => setDrawFromId(null)} className="p-1 rounded hover:bg-white/10" aria-label="Cancel line drawing"><X size={13} /></button>
            </div>
          )}

          {showDetails && (
            <div className="absolute top-2 start-2 w-56 max-w-[calc(100%-16px)] rounded-lg border p-2.5 text-[11px] shadow-xl z-10" style={{ backgroundColor: 'var(--ide-bg-sidebar)', borderColor: 'var(--ide-border)' }}>
              <div className="flex items-center justify-between mb-1.5 pb-1 border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                <span className="font-semibold" style={{ color: 'var(--ide-text-bright)' }}>{isAr ? 'تفاصيل الشكل الهندسي' : 'Geometry details'}</span>
                <button type="button" onClick={() => setShowDetails(false)} className="p-1 rounded hover:bg-white/10"><X size={13} /></button>
              </div>
              <div className="grid grid-cols-2 gap-y-1 font-mono-code tabular-nums">
                <span className="text-muted">{isAr ? 'النقاط:' : 'Points:'}</span><span className="text-end">{metrics.points}</span>
                <span>{isAr ? 'الخطوط:' : 'Lines:'}</span><span className="text-end">{metrics.edges}</span>
                {metrics.angle !== undefined && <><span>{isAr ? 'الزاوية:' : 'Angle:'}</span><span className="text-end">{metrics.angle.toFixed(2)}°</span></>}
                <span>{isAr ? 'العرض:' : 'Width:'}</span><span className="text-end">{metrics.width.toFixed(2)} cm</span>
                <span>{isAr ? 'الارتفاع:' : 'Height:'}</span><span className="text-end">{metrics.height.toFixed(2)} cm</span>
                {is3D && <><span>{isAr ? 'العمق:' : 'Depth:'}</span><span className="text-end">{metrics.depth.toFixed(2)} cm</span></>}
                {metrics.perimeter > 0 && <><span>{isAr ? 'المحيط:' : 'Perimeter:'}</span><span className="text-end">{metrics.perimeter.toFixed(2)} cm</span></>}
                {metrics.area > 0 && <><span>{isAr ? 'المساحة:' : 'Area:'}</span><span className="text-end">{metrics.area.toFixed(2)} cm²</span></>}
                {metrics.volume !== undefined && <><span>{isAr ? 'الحجم:' : 'Volume:'}</span><span className="text-end">{metrics.volume.toFixed(2)} cm³</span></>}
              </div>
              <div className="mt-2 pt-2 border-t text-[10px] opacity-70" style={{ borderColor: 'var(--ide-border-subtle)' }}>{isAr ? 'يفترض أن كل وحدة إحداثية تساوي 1 سم.' : 'Assumption: one coordinate unit equals 1 cm.'}</div>
            </div>
          )}

          {geometryMode === 'segment' || geometryMode === 'vector' ? (
            <div className="absolute bottom-2 start-2 rounded-md border px-2 py-1 text-[10.5px] shadow" style={{ backgroundColor: 'var(--ide-bg-sidebar)', borderColor: 'var(--ide-border)' }}>
              <span className="font-semibold">{points[0]?.label ?? 'A'}{geometryMode === 'vector' ? ' → ' : ' — '}{points[1]?.label ?? 'B'}</span><span className="ms-2 tabular-nums">{activeLineLength.toFixed(2)} cm</span>
            </div>
          ) : null}
        </div>

        <aside className="drawing-studio-inspector w-[280px] shrink-0 border-s overflow-y-auto thin-scroll p-2.5 flex flex-col gap-2 text-[11px]" style={{ borderColor: 'var(--ide-border-subtle)', backgroundColor: 'var(--ide-bg-sidebar)' }}>
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            <span className="font-semibold" style={{ color: 'var(--ide-text-bright)' }}>{isAr ? 'خصائص العنصر المحدد' : 'Selected tool properties'}</span>
            {mode === 'points' && <button type="button" onClick={() => { const next = { id: makeId(), label: String.fromCharCode(65 + (points.length % 26)), x: 1, y: 1 }; setPoints((prev) => [...prev, next]); setSelectedPointId(next.id); setSelectedLineId(null); }} className="min-w-8 min-h-8 flex items-center justify-center rounded-md hover:bg-white/10" title={isAr ? 'إضافة نقطة' : 'Add point'}><Plus size={15} /></button>}
          </div>

          {selectedLine && selectedLineFrom && selectedLineTo ? (
            <div className="rounded-lg border p-2.5 flex flex-col gap-2" style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}>
              <div className="flex items-center justify-between gap-2"><strong>{isAr ? 'خصائص الخط' : 'Line properties'}</strong><button type="button" className="p-1 rounded hover:bg-white/10" onClick={() => { setLines((prev) => prev.filter((line) => line.id !== selectedLine.id)); setSelectedLineId(null); if (geometryMode === 'segment' || geometryMode === 'vector') { setGeometryMode('points'); setMode('select'); } setSelectedPointId(null); }} title={isAr ? 'حذف الخط' : 'Delete line'}><Trash2 size={13} /></button></div>
              <label className="flex items-center justify-between gap-2"><span>{isAr ? 'الاسم' : 'Name'}</span><input value={selectedLine.label} onChange={(e) => setLines((prev) => prev.map((line) => line.id === selectedLine.id ? { ...line, label: e.target.value.slice(0, 10) } : line))} className="w-24 px-2 py-1 rounded border math-ltr" style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }} /></label>
              <div className="flex items-center justify-between"><span>{isAr ? 'يربط بين' : 'Connects'}</span><strong>{selectedLineFrom.label} — {selectedLineTo.label}</strong></div>
              <div className="flex items-center justify-between"><span>{isAr ? 'الطول' : 'Length'}</span><strong className="tabular-nums">{lineLengthValue.toFixed(2)} cm</strong></div>
              <label className="flex items-center justify-between gap-2"><span>{isAr ? 'اللون' : 'Color'}</span><input type="color" value={selectedLine.color} onChange={(e) => setLines((prev) => prev.map((line) => line.id === selectedLine.id ? { ...line, color: e.target.value } : line))} className="w-10 h-7 p-0.5 rounded border" style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }} /></label>
            </div>
          ) : selectedPoint ? (
            <div className="rounded-lg border p-2.5 flex flex-col gap-2" style={{ backgroundColor: 'var(--ide-bg-editor)', borderColor: 'var(--ide-border)' }}>
              <div className="flex items-center justify-between"><strong>{isAr ? 'خصائص النقطة' : 'Point properties'}</strong><span className="text-[10px] opacity-60">{selectedPoint.label}</span></div>
              <label className="flex items-center justify-between gap-2"><span>{isAr ? 'الاسم' : 'Name'}</span><input value={selectedPoint.label} onChange={(e) => updatePoint(selectedPoint.id, { label: e.target.value.slice(0, 8) })} className="w-24 px-2 py-1 rounded border text-center font-semibold math-ltr" style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }} /></label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1"><span className="opacity-70">X</span><input type="number" step="0.1" value={selectedPoint.x} disabled={Boolean(selectedPoint.varX)} onChange={(e) => updatePoint(selectedPoint.id, { x: Number(e.target.value) })} className="w-full min-h-8 px-2 rounded border math-ltr disabled:opacity-45" style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }} /></label>
                <label className="flex flex-col gap-1"><span className="opacity-70">Y</span><input type="number" step="0.1" value={selectedPoint.y} disabled={Boolean(selectedPoint.varY)} onChange={(e) => updatePoint(selectedPoint.id, { y: Number(e.target.value) })} className="w-full min-h-8 px-2 rounded border math-ltr disabled:opacity-45" style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }} /></label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['varX', 'varY'] as const).map((axis) => <label key={axis} className="min-w-0 flex flex-col gap-1"><span className="opacity-70">{axis === 'varX' ? 'X' : 'Y'} {isAr ? 'متغير' : 'variable'}</span><select value={selectedPoint[axis] ?? ''} onChange={(e) => updatePoint(selectedPoint.id, { [axis]: e.target.value || undefined })} className="w-full min-h-8 px-1 rounded border math-ltr" style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }}><option value="">{isAr ? 'قيمة ثابتة' : 'Fixed value'}</option>{numericVars.map((v) => <option key={v.name} value={v.name}>{v.displayName} ({v.numericValue})</option>)}</select></label>)}
              </div>
              <div className="flex items-center justify-between text-[10px] opacity-70"><span>{isAr ? 'الإحداثيات الفعلية' : 'Resolved coordinates'}</span><span className="font-mono-code">({(selectedPoint.varX && typeof scope[selectedPoint.varX] === 'number' ? Number(scope[selectedPoint.varX]) : selectedPoint.x).toFixed(2)}, {(selectedPoint.varY && typeof scope[selectedPoint.varY] === 'number' ? Number(scope[selectedPoint.varY]) : selectedPoint.y).toFixed(2)})</span></div>
              <button type="button" onClick={() => { setPoints((prev) => prev.filter((p) => p.id !== selectedPoint.id)); setLines((prev) => prev.filter((line) => line.fromId !== selectedPoint.id && line.toId !== selectedPoint.id)); setSelectedPointId(null); setSelectedLineId(null); }} className="self-start flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/10 text-red-400"><Trash2 size={12} />{isAr ? 'حذف النقطة' : 'Delete point'}</button>
            </div>
          ) : (
            <div className="rounded-md border border-dashed p-3 text-center leading-relaxed opacity-65" style={{ borderColor: 'var(--ide-border)' }}>
              {isAr ? 'لا يوجد عنصر محدد. اختر نقطة أو خطاً من مساحة الرسم. لا تنشئ أداة التحديد عناصر جديدة.' : 'Nothing selected. Select a point or line on the canvas. The Select tool does not create objects.'}
            </div>
          )}

          {geometryMode === 'circle' && <label className="flex items-center justify-between gap-2 px-1"><span>{isAr ? 'نصف القطر r' : 'Radius r'}</span><input type="number" step="0.5" min="0.1" value={radius} onChange={(e) => setRadius(Math.max(0.1, Number(e.target.value) || 1))} className="w-20 min-h-8 px-2 rounded border math-ltr" style={{ backgroundColor: 'var(--ide-bg-input)', borderColor: 'var(--ide-border)' }} /></label>}

          {geometryMode === 'angle' && metrics.angle !== undefined && <div className="rounded-md border p-2 flex items-center justify-between" style={{ borderColor: 'var(--ide-border)', backgroundColor: 'var(--ide-bg-editor)' }}><span>{isAr ? 'قياس الزاوية' : 'Angle measure'}</span><strong className="tabular-nums">{metrics.angle.toFixed(2)}°</strong></div>}

          {lines.length > 0 && <div className="flex flex-col gap-1.5 pt-1"><div className="flex items-center justify-between"><strong>{isAr ? 'الخطوط المرسومة' : 'Drawn lines'}</strong><span className="opacity-60 tabular-nums">{lines.length}</span></div>{lines.map((line) => {
            const a = pointById(line.fromId); const b = pointById(line.toId);
            return <button key={line.id} type="button" onClick={() => { setMode('select'); setSelectedLineId(line.id); setSelectedPointId(null); setDrawFromId(null); setWirePreview(null); setContextMenu(null); }} className="w-full flex items-center gap-2 rounded-md border px-2 py-2 text-start" style={{ borderColor: selectedLineId === line.id ? 'var(--ide-border-focus)' : 'var(--ide-border)', backgroundColor: selectedLineId === line.id ? 'var(--ide-accent-soft)' : 'var(--ide-bg-editor)' }}><span className="w-3 h-1 rounded-full" style={{ backgroundColor: line.color }} /><span className="flex-1 truncate">{line.label || `${a?.label ?? '?'}–${b?.label ?? '?'}`}</span><span className="tabular-nums opacity-75">{a && b ? `${lineLength(a, b, scope).toFixed(2)} cm` : '—'}</span></button>;
          })}</div>}

          {selectedPointId && points.length > 1 && (mode === 'points' || mode === 'select') && <button type="button" onClick={() => { setDrawFromId(selectedPointId); setContextMenu(null); }} className="min-h-9 flex items-center justify-center gap-2 rounded-md border px-2" style={{ borderColor: 'var(--ide-border)', backgroundColor: 'var(--ide-bg-editor)' }}><Ruler size={13} />{isAr ? 'ارسم خطاً من النقطة المحددة' : 'Draw line from selected point'}</button>}

          <div className="mt-auto pt-2 border-t text-[10px] leading-relaxed opacity-65" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            {mode === 'points' ? (isAr ? 'انقر لإضافة نقاط مستقلة. اسحب نقطة لتحريكها. انقر نقرتين على نقطة لتفعيل الربط، ثم اسحب منها إلى نقطة أخرى.' : 'Click to add free points; drag a point to move it. Double-click a point to arm a connector, then drag from it to another point.') : mode === 'select' ? (isAr ? 'انقر لتحديد نقطة أو خط، واسحب لتحريكه. النقر على مساحة فارغة لا ينشئ عناصر. انقر نقرتين على نقطة ثم اسحب إلى نقطة أخرى للربط.' : 'Click a point or line to select it, then drag to move it. Empty-space clicks create nothing. Double-click a point, then drag to another point to connect them.') : (isAr ? 'هذه الأداة تنشئ الشكل المحدد. استخدم أداة التحديد لتحريك العناصر الموجودة أو حذفها.' : 'This tool creates the selected geometry. Use Select to move or delete existing objects.')}
          </div>
        </aside>
      </div>
    </div>
  );
};
