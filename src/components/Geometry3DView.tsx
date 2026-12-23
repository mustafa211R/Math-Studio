import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Grid3x3, Box, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { Geometry3DShape } from '../types/ide';
import { normalizeArabicMath } from '../engine/arabicInput';
import { create, all } from 'mathjs';
import { useI18n } from '../i18n';

const mathLocal = create(all, { number: 'number' });

interface Geometry3DViewProps {
  shapes: Geometry3DShape[];
  scope: Record<string, unknown>;
}

const _vec3 = new THREE.Vector3();

/** Detect software WebGL (SwiftShader/llvmpipe) to pace rendering safely without changing scene content */
function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildSurfaceGeometry(expression: string, min: number, max: number, scope: Record<string, unknown>): THREE.BufferGeometry {
  const segs = 44;
  const geom = new THREE.BufferGeometry();
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const { normalized } = normalizeArabicMath(expression);
  let compiled: { evaluate: (s?: Record<string, unknown>) => unknown } | null = null;
  try {
    compiled = mathLocal.compile(normalized) as { evaluate: (s?: Record<string, unknown>) => unknown };
  } catch {
    compiled = null;
  }

  let minZ = Infinity;
  let maxZ = -Infinity;
  const zVals: number[] = [];

  for (let iy = 0; iy <= segs; iy++) {
    const v = iy / segs;
    const y = min + v * (max - min);
    for (let ix = 0; ix <= segs; ix++) {
      const u = ix / segs;
      const x = min + u * (max - min);
      let z = 0;
      if (compiled) {
        try {
          const val = compiled.evaluate({ ...scope, x, y });
          z = typeof val === 'number' && Number.isFinite(val) ? val : 0;
          z = Math.max(-8, Math.min(8, z));
        } catch {
          z = 0;
        }
      }
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      zVals.push(z);
      const scale = 6 / Math.max(0.01, max - min);
      positions.push((x - (min + max) / 2) * scale, z * 1.15, (y - (min + max) / 2) * scale);
    }
  }

  const spanZ = Math.max(0.01, maxZ - minZ);
  const color = new THREE.Color();
  for (let i = 0; i < zVals.length; i++) {
    const t = (zVals[i] - minZ) / spanZ;
    color.setHSL(0.62 - t * 0.48, 0.78, 0.52);
    colors.push(color.r, color.g, color.b);
  }

  const row = segs + 1;
  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildCompositeShape(shape: Geometry3DShape, wireframe: boolean): THREE.Group {
  const group = new THREE.Group();
  const baseColor = new THREE.Color(shape.color || '#38bdf8');
  const mainMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.35,
    metalness: 0.18,
    wireframe,
    side: shape.type === 'surface' ? THREE.DoubleSide : THREE.FrontSide,
    vertexColors: shape.type === 'surface',
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.38 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.65,
  });

  let primaryGeom: THREE.BufferGeometry | null = null;
  let yOffset = 0;

  if (shape.type === 'cube') {
    const s = Math.min(4.2, Math.max(0.6, shape.size));
    primaryGeom = new THREE.BoxGeometry(s, s, s);
    yOffset = s / 2;
    const mesh = new THREE.Mesh(primaryGeom, mainMat);
    mesh.position.y = yOffset;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (!wireframe) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(primaryGeom), edgeMat);
      edges.position.y = yOffset;
      group.add(edges);
    }
    // Corner vertex spheres for distinct geometric accent
    const cornerGeom = new THREE.SphereGeometry(Math.max(0.06, s * 0.045), 14, 14);
    for (const sx of [-0.5, 0.5]) {
      for (const sy of [0, 1]) {
        for (const sz of [-0.5, 0.5]) {
          const c = new THREE.Mesh(cornerGeom, accentMat);
          c.position.set(sx * s, sy * s, sz * s);
          group.add(c);
        }
      }
    }
  } else if (shape.type === 'box') {
    const maxD = Math.max(shape.w, shape.h, shape.d, 0.5);
    const scale = maxD > 4.5 ? 4.5 / maxD : 1;
    const w = shape.w * scale, h = shape.h * scale, d = shape.d * scale;
    primaryGeom = new THREE.BoxGeometry(w, h, d);
    yOffset = h / 2;
    const mesh = new THREE.Mesh(primaryGeom, mainMat);
    mesh.position.y = yOffset;
    mesh.castShadow = true;
    group.add(mesh);
    if (!wireframe) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(primaryGeom), edgeMat);
      edges.position.y = yOffset;
      group.add(edges);
    }
  } else if (shape.type === 'sphere') {
    const r = Math.min(2.6, Math.max(0.5, shape.r));
    primaryGeom = new THREE.SphereGeometry(r, 40, 32);
    const mesh = new THREE.Mesh(primaryGeom, mainMat);
    mesh.position.y = r;
    mesh.castShadow = true;
    group.add(mesh);
    // Equator + meridian guide rings
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.5 });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.022, 10, 64), ringMat);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = r;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.022, 10, 64), ringMat);
    ring2.position.y = r;
    group.add(ring1, ring2);
  } else if (shape.type === 'cylinder') {
    const r = Math.min(2.4, Math.max(0.4, shape.r));
    const h = Math.min(4.6, Math.max(0.6, shape.h));
    primaryGeom = new THREE.CylinderGeometry(r, r, h, 36);
    const mesh = new THREE.Mesh(primaryGeom, mainMat);
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    group.add(mesh);
    const capRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 12, 48), accentMat);
    capRing.rotation.x = Math.PI / 2;
    capRing.position.y = h;
    const baseRing = capRing.clone();
    baseRing.position.y = 0.02;
    group.add(capRing, baseRing);
  } else if (shape.type === 'cone') {
    const r = Math.min(2.4, Math.max(0.4, shape.r));
    const h = Math.min(4.6, Math.max(0.6, shape.h));
    primaryGeom = new THREE.ConeGeometry(r, h, 36);
    const mesh = new THREE.Mesh(primaryGeom, mainMat);
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    group.add(mesh);
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 10, 48), accentMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.02;
    const apex = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), accentMat);
    apex.position.y = h;
    group.add(baseRing, apex);
  } else if (shape.type === 'pyramid') {
    const b = Math.min(4, Math.max(0.6, shape.b));
    const h = Math.min(4.6, Math.max(0.6, shape.h));
    primaryGeom = new THREE.ConeGeometry(b / Math.SQRT2, h, 4);
    const mesh = new THREE.Mesh(primaryGeom, mainMat);
    mesh.rotation.y = Math.PI / 4;
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    group.add(mesh);
    if (!wireframe) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(primaryGeom), edgeMat);
      edges.rotation.y = Math.PI / 4;
      edges.position.y = h / 2;
      group.add(edges);
    }
    const apex = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), accentMat);
    apex.position.y = h;
    group.add(apex);
  } else if (shape.type === 'torus') {
    const R = Math.min(2.8, Math.max(0.6, shape.R));
    const r = Math.min(1.1, Math.max(0.2, shape.r));
    primaryGeom = new THREE.TorusGeometry(R, r, 24, 64);
    const mesh = new THREE.Mesh(primaryGeom, mainMat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = r;
    mesh.castShadow = true;
    group.add(mesh);
  } else if (shape.type === 'vector3d') {
    _vec3.set(shape.x, shape.z, shape.y);
    const len = _vec3.length() || 1;
    const dir = _vec3.clone().normalize();
    const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(0, 0, 0), Math.min(len, 5), baseColor.getHex(), 0.45, 0.25);
    const tipSphere = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), accentMat);
    tipSphere.position.copy(dir.multiplyScalar(Math.min(len, 5)));
    const origin = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), accentMat);
    group.add(arrow, tipSphere, origin);
  } else if (shape.type === 'extruded' && shape.points.length >= 3) {
    const xs = shape.points.map((p) => p.x);
    const ys = shape.points.map((p) => p.y);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), shape.depth, 0.5);
    const sc = span > 5.2 ? 5.2 / span : 1;
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;

    const polyShape = new THREE.Shape();
    shape.points.forEach((p, idx) => {
      const px = (p.x - cx) * sc;
      const py = (p.y - cy) * sc;
      if (idx === 0) polyShape.moveTo(px, py);
      else polyShape.lineTo(px, py);
    });
    polyShape.closePath();

    const extrudeDepth = Math.max(0.25, shape.depth * sc);
    primaryGeom = new THREE.ExtrudeGeometry(polyShape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    // Lay base flat on XZ plane and extrude upward along +Y
    primaryGeom.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(primaryGeom, mainMat);
    mesh.castShadow = true;
    group.add(mesh);

    if (!wireframe) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(primaryGeom, 15), edgeMat);
      group.add(edges);
    }

    const vGeom = new THREE.SphereGeometry(0.08, 12, 12);
    shape.points.forEach((p) => {
      const px = (p.x - cx) * sc;
      const pz = -(p.y - cy) * sc;
      const bottomDot = new THREE.Mesh(vGeom, accentMat);
      bottomDot.position.set(px, 0.04, pz);
      const topDot = new THREE.Mesh(vGeom, accentMat);
      topDot.position.set(px, extrudeDepth + 0.04, pz);
      group.add(bottomDot, topDot);
    });
  }

  return group;
}

export const Geometry3DView: React.FC<Geometry3DViewProps> = ({ shapes, scope }) => {
  const { lang } = useI18n();
  const mountRef = useRef<HTMLDivElement>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [wireframe, setWireframe] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);

  const safeIdx = Math.min(selectedIdx, Math.max(0, shapes.length - 1));
  const activeShape = shapes[safeIdx] ?? null;

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    subjectGroup: THREE.Group;
    grid: THREE.GridHelper;
    axes: THREE.AxesHelper;
    requestRender: () => void;
  } | null>(null);

  // Mount Three.js renderer ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(Math.max(200, container.clientWidth), Math.max(160, container.clientHeight));

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = 0x16181d;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 18, 42);

    // Mandatory Studio Environment Reflections (zero external assets)
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(200, container.clientWidth) / Math.max(160, container.clientHeight),
      0.1,
      100
    );
    camera.position.set(6.5, 5.2, 7.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 1.1, 0);
    controls.update();

    // Warm key / cool fill 3-point studio lighting
    const hemi = new THREE.HemisphereLight(0xcbe0ff, 0x262936, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(8, 12, 7);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.8);
    rimLight.position.set(-7, 5, -8);
    scene.add(rimLight);

    // Floor contact shadow plane + grid + axes
    const grid = new THREE.GridHelper(14, 14, 0x3b82f6, 0x2e3440);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    scene.add(grid);

    const axes = new THREE.AxesHelper(4.5);
    axes.position.y = 0.015;
    scene.add(axes);

    const subjectGroup = new THREE.Group();
    scene.add(subjectGroup);

    // Coalesced on-demand renderer with software-WebGL pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };
    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    controls.addEventListener('change', requestRender);
    sceneRef.current = { scene, camera, controls, subjectGroup, grid, axes, requestRender };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    requestRender();

    return () => {
      ro.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Update active 3D shape, wireframe, and grid visibility
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    // Dispose previous children
    while (ctx.subjectGroup.children.length > 0) {
      const child = ctx.subjectGroup.children[0];
      ctx.subjectGroup.remove(child);
      child.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose?.();
      });
    }

    ctx.grid.visible = showGrid;
    ctx.axes.visible = showGrid;

    if (activeShape) {
      if (activeShape.type === 'surface') {
        const surfGeom = buildSurfaceGeometry(activeShape.expression, activeShape.min, activeShape.max, scope);
        const mat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.35,
          metalness: 0.1,
          side: THREE.DoubleSide,
          wireframe,
        });
        const mesh = new THREE.Mesh(surfGeom, mat);
        mesh.position.y = 1.2;
        ctx.subjectGroup.add(mesh);
      } else {
        ctx.subjectGroup.add(buildCompositeShape(activeShape, wireframe));
      }
    } else {
      // Friendly default polyhedron preview when no 3D command is in the sheet yet
      ctx.subjectGroup.add(
        buildCompositeShape({ id: 'demo', type: 'cube', size: 2.2, color: '#38bdf8', sourceLine: 0 }, wireframe)
      );
    }

    ctx.requestRender();
  }, [activeShape, wireframe, showGrid, scope]);

  const handleResetView = () => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    ctx.camera.position.set(6.5, 5.2, 7.2);
    ctx.controls.target.set(0, 1.1, 0);
    ctx.controls.update();
    ctx.requestRender();
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none" style={{ backgroundColor: '#16181d' }}>
      {/* Dedicated empty mount container for WebGL canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal top-left title badge */}
      <div
        className="absolute top-2.5 left-3 px-2.5 py-1 rounded-[5px] border text-[11.5px] font-medium flex items-center gap-2 pointer-events-none"
        style={{ backgroundColor: 'rgba(22, 24, 29, 0.92)', borderColor: 'rgba(255,255,255,0.12)', color: '#f8fafc' }}
      >
        <Box size={13} style={{ color: '#38bdf8' }} />
        <span>
          {activeShape
            ? activeShape.label || activeShape.type
            : lang === 'ar'
            ? 'معاينة 3D تفاعلية (اسحب للتدوير)'
            : 'Interactive 3D Preview (Drag to orbit)'}
        </span>
      </div>

      {/* Collapsible sleek bottom dock (NO backdrop-filter over WebGL, zero side occlusion) */}
      <div
        className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 max-w-[94%]"
        style={{ pointerEvents: 'none' }}
      >
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="px-2.5 py-0.5 rounded-t-[5px] border border-b-0 text-[10.5px] flex items-center gap-1 cursor-pointer"
          style={{
            pointerEvents: 'auto',
            backgroundColor: 'rgba(30, 34, 42, 0.95)',
            borderColor: 'rgba(255,255,255,0.14)',
            color: '#cbd5e1',
          }}
        >
          {dockOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          <span>{dockOpen ? (lang === 'ar' ? 'إخفاء الأدوات' : 'Hide Controls') : (lang === 'ar' ? 'إظهار الأدوات' : 'Show Controls')}</span>
        </button>

        {dockOpen && (
          <div
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border overflow-x-auto thin-scroll max-w-full"
            style={{
              pointerEvents: 'auto',
              backgroundColor: 'rgba(24, 28, 35, 0.96)',
              borderColor: 'rgba(255,255,255,0.14)',
              color: '#e2e8f0',
            }}
          >
            {shapes.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className="px-2 py-1 rounded-[4px] text-[11px] font-medium cursor-pointer shrink-0 border"
                style={{
                  backgroundColor: safeIdx === idx ? '#007acc' : 'transparent',
                  borderColor: safeIdx === idx ? '#38bdf8' : 'rgba(255,255,255,0.12)',
                  color: safeIdx === idx ? '#ffffff' : '#cbd5e1',
                }}
              >
                {s.label || s.type}
              </button>
            ))}

            <span className="w-[1px] h-4 bg-white/15 shrink-0" />

            <button
              type="button"
              onClick={() => setWireframe((v) => !v)}
              className="px-2 py-1 rounded-[4px] text-[11px] border cursor-pointer shrink-0"
              style={{
                backgroundColor: wireframe ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                borderColor: wireframe ? '#38bdf8' : 'rgba(255,255,255,0.12)',
                color: wireframe ? '#38bdf8' : '#cbd5e1',
              }}
            >
              {lang === 'ar' ? 'شبكي' : 'Wire'}
            </button>

            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className="p-1.5 rounded-[4px] border cursor-pointer shrink-0"
              style={{
                backgroundColor: showGrid ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                borderColor: showGrid ? '#38bdf8' : 'rgba(255,255,255,0.12)',
                color: showGrid ? '#38bdf8' : '#cbd5e1',
              }}
              title={lang === 'ar' ? 'إظهار/إخفاء المحاور' : 'Toggle Grid & Axes'}
            >
              <Grid3x3 size={13} />
            </button>

            <button
              type="button"
              onClick={handleResetView}
              className="p-1.5 rounded-[4px] border cursor-pointer shrink-0 hover:bg-white/10"
              style={{ borderColor: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }}
              title={lang === 'ar' ? 'إعادة ضبط المنظور' : 'Reset Camera'}
            >
              <RotateCcw size={13} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
