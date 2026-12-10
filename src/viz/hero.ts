/* The home hero: a slowly turning white wireframe gear pair (three.js, lazy).
 *
 * Gear outlines come from the same rack-generated profiles as the SVG
 * figures, extruded to a face width of 2 m, then reduced to their feature
 * edges (EdgesGeometry) and drawn as anti-aliased 1–1.25 px lines. A
 * depth-only copy of each solid hides the back edges, which are drawn again
 * very faint and dashed, like hidden lines on a drawing.
 *
 * Lines are drawn opaque in dimmed greys rather than with alpha: the page is
 * pure black, and opaque lines don't brighten where segments overlap.
 *
 * Falls back to an animated SVG pair whenever WebGL2 or the chunk is missing.
 * Never throws. */
import type * as ThreeNS from 'three';
import type { LineMaterial as LineMaterialT } from 'three/addons/lines/LineMaterial.js';
import { h } from '../ui/dom';
import type { HeroHandle } from './index';
import {
  centreDistance,
  drivenPhase,
  gearFeatures,
  gearOutline,
  pitchRadius,
  tipRadius,
  trainPhases,
  visualSpeed,
  type Vec2,
} from './gear-geometry';
import { drawGear, setGearAngle, type GearDrawing } from './gear-svg';
import { createLoop, isReduced, watchSize } from './runtime';
import { group, line, svgRoot } from './svg';
import { cleanTeeth } from './figures/gears';

type Three = typeof import('./three-kit');

export interface HeroOptions {
  driverTeeth: number;
  drivenTeeth: number;
  reducedMotion?: boolean;
}

const TILT_X = -0.52; // ≈ 30° down onto the faces
const TILT_Y = 0.36; // a little three-quarter turn
const PARALLAX = (4 * Math.PI) / 180;
const GREY = { line: 0xe8e8e8, detail: 0x8a8a8a, construction: 0x4a4a4a, hidden: 0x262626 };

function heroSpeed(rpm: number | undefined, t1: number, t2: number): number {
  // Driver 3–6 visual RPM (4 by default); the faster gear never above 12.
  return visualSpeed(rpm, [t1, t2], { min: 3, max: 6, fallback: 4, fastest: 12 });
}

function supportsWebGL2(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  try {
    return canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      depth: true,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
  } catch {
    return null;
  }
}

export async function mountHero(container: HTMLElement, opts: HeroOptions): Promise<HeroHandle> {
  const t1 = cleanTeeth(opts.driverTeeth);
  const t2 = cleanTeeth(opts.drivenTeeth);
  const rm = isReduced(opts.reducedMotion);
  const wrap = h('div', { class: 'fig-hero', 'aria-hidden': 'true' });
  container.append(wrap);
  const canvas = h('canvas', { class: 'fig-hero-canvas' });
  const gl = supportsWebGL2(canvas);
  if (!gl) return mountHeroSvg(wrap, t1, t2, rm);
  try {
    const THREE = await import('./three-kit');
    if (!wrap.isConnected && !container.isConnected) {
      // Unmounted while loading: still hand back a working (inert) handle.
      wrap.remove();
      return { setSpeed() {}, pause() {}, resume() {}, destroy() {} };
    }
    return buildThreeHero(THREE, wrap, canvas, gl, t1, t2, rm);
  } catch {
    canvas.remove();
    return mountHeroSvg(wrap, t1, t2, rm);
  }
}

function buildThreeHero(
  THREE: Three,
  wrap: HTMLElement,
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  t1: number,
  t2: number,
  rm: boolean,
): HeroHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  wrap.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 1000);
  const assembly = new THREE.Group();
  assembly.rotation.set(TILT_X, TILT_Y, 0, 'XYZ');
  scene.add(assembly);

  const materials: LineMaterialT[] = [];
  const disposables: { dispose(): void }[] = [];
  const mat = (color: number, width: number, extra: Partial<{ dashed: boolean; hidden: boolean; dash: number }> = {}) => {
    const m = new THREE.LineMaterial({
      color,
      linewidth: width,
      worldUnits: false,
      dashed: !!extra.dashed,
      dashSize: extra.dash ?? 0.9,
      gapSize: (extra.dash ?? 0.9) * 0.6,
      transparent: false,
      depthTest: true,
      depthWrite: false,
    });
    if (extra.hidden) m.depthFunc = THREE.GreaterDepth;
    materials.push(m);
    return m;
  };
  const matLine = mat(GREY.line, 1.25);
  const matDetail = mat(GREY.detail, 1);
  const matConstruction = mat(GREY.construction, 1, { dashed: true, dash: 1.1 });
  const matHidden = mat(GREY.hidden, 1, { dashed: true, dash: 0.5 });
  // Depth-only solids that hide back edges. Pushed back enough that edges lying
  // on a face (half their width spills over the face) never flicker.
  const occluder = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 2.5,
    polygonOffsetUnits: 6,
  });
  disposables.push(occluder);

  const toShape = (pts: Vec2[]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const toPath = (pts: Vec2[]) => new THREE.Path(pts.map(([x, y]) => new THREE.Vector2(x, y)));

  const edges = (geom: ThreeNS.BufferGeometry, material: LineMaterialT, threshold = 18) => {
    const eg = new THREE.EdgesGeometry(geom, threshold);
    const lg = new THREE.LineSegmentsGeometry().fromEdgesGeometry(eg);
    eg.dispose();
    disposables.push(lg);
    const ls = new THREE.LineSegments2(lg, material);
    if (material.dashed) ls.computeLineDistances();
    // Hidden lines first, visible lines over them (lines don't write depth).
    ls.renderOrder = material === matHidden ? 1 : 2;
    return ls;
  };

  const circlePoints = (r: number, n = 128): ThreeNS.Vector3[] => {
    const out: ThreeNS.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      out.push(new THREE.Vector3(r * Math.cos(a0), r * Math.sin(a0), 0), new THREE.Vector3(r * Math.cos(a1), r * Math.sin(a1), 0));
    }
    return out;
  };
  const segments = (pts: ThreeNS.Vector3[], material: LineMaterialT) => {
    const lg = new THREE.LineSegmentsGeometry();
    const arr: number[] = [];
    for (const p of pts) arr.push(p.x, p.y, p.z);
    lg.setPositions(arr);
    disposables.push(lg);
    const ls = new THREE.LineSegments2(lg, material);
    if (material.dashed) ls.computeLineDistances();
    ls.renderOrder = 2;
    return ls;
  };

  /** One gear: body (web + teeth), hub boss, shaft stub, pitch circle and axis. */
  const buildGear = (T: number) => {
    const m = 1;
    const face = 2 * m;
    const f = gearFeatures(T, m);
    const outer = toShape(gearOutline(T, m, 0));
    const holeR = f.hubR ?? null;
    if (holeR !== null) {
      const hub = new THREE.Path();
      hub.absarc(0, 0, holeR, 0, Math.PI * 2, true);
      outer.holes.push(hub);
    } else {
      outer.holes.push(toPath(f.bore));
    }
    for (const c of f.holes) {
      const p = new THREE.Path();
      p.absarc(c.x, c.y, c.r, 0, Math.PI * 2, true);
      outer.holes.push(p);
    }
    for (const w of f.windows) outer.holes.push(toPath(w));
    const body = new THREE.ExtrudeGeometry(outer, { depth: face, bevelEnabled: false, curveSegments: 40, steps: 1 });
    body.translate(0, 0, -face / 2);
    disposables.push(body);

    const spin = new THREE.Group();
    spin.add(new THREE.Mesh(body, occluder));
    spin.add(edges(body, matLine));
    const hiddenBody = edges(body, matHidden);
    spin.add(hiddenBody);

    if (holeR !== null) {
      // Hub boss standing a little proud of the web on both sides.
      const hubShape = new THREE.Shape();
      hubShape.absarc(0, 0, holeR, 0, Math.PI * 2, false);
      hubShape.holes.push(toPath(f.bore));
      const hubLen = face + 1.1 * m;
      const hubGeom = new THREE.ExtrudeGeometry(hubShape, { depth: hubLen, bevelEnabled: false, curveSegments: 40, steps: 1 });
      hubGeom.translate(0, 0, -hubLen / 2);
      disposables.push(hubGeom);
      spin.add(new THREE.Mesh(hubGeom, occluder));
      spin.add(edges(hubGeom, matDetail));
    }
    const fixed = new THREE.Group();
    // Shaft axis: a chain line through the bore, out past both faces.
    const axisLen = face / 2 + 3.2 * m;
    fixed.add(segments([new THREE.Vector3(0, 0, -axisLen), new THREE.Vector3(0, 0, axisLen)], matConstruction));
    // Pitch circle on the front face.
    const pitch = segments(circlePoints(pitchRadius(T, m)), matConstruction);
    pitch.position.z = face / 2 + 0.02;
    fixed.add(pitch);
    const g = new THREE.Group();
    g.add(spin, fixed);
    return { g, spin, faceHalf: face / 2, axisLen };
  };

  const g1 = buildGear(t1);
  const g2 = buildGear(t2);
  const C = centreDistance(t1, t2, 1);
  const ra1 = tipRadius(t1, 1);
  const ra2 = tipRadius(t2, 1);
  // Centre the pair's outline on the origin: driver left, driven right.
  g1.g.position.x = (ra1 - C - ra2) / 2;
  g2.g.position.x = g1.g.position.x + C;
  assembly.add(g1.g, g2.g);

  // Corners of the (unrotated) bounding box, for fitting the camera.
  const rMax = Math.max(ra1, ra2);
  const xL = g1.g.position.x - ra1;
  const xR = g2.g.position.x + ra2;
  const corners: ThreeNS.Vector3[] = [];
  for (const x of [xL, xR]) for (const y of [-rMax, rMax]) for (const z of [-g1.faceHalf * 1.8, g1.faceHalf * 1.8]) corners.push(new THREE.Vector3(x, y, z));

  const tmpM = new THREE.Matrix4();
  const tmpE = new THREE.Euler();
  const fit = (aspect: number) => {
    tmpE.set(TILT_X, TILT_Y, 0, 'XYZ');
    tmpM.makeRotationFromEuler(tmpE);
    const tv = Math.tan((camera.fov * Math.PI) / 360);
    const th = tv * aspect;
    const margin = 0.84;
    let d = 0;
    for (const c of corners) {
      const p = c.clone().applyMatrix4(tmpM);
      d = Math.max(d, p.z + Math.abs(p.x) / (th * margin), p.z + Math.abs(p.y) / (tv * margin));
    }
    camera.aspect = aspect;
    camera.position.set(0, 0, d);
    camera.near = Math.max(0.1, d / 30);
    camera.far = d * 4;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };

  let cssW = 1;
  let cssH = 1;
  const resize = (w: number, hh: number) => {
    cssW = Math.max(1, Math.round(w));
    cssH = Math.max(1, Math.round(hh));
    renderer.setSize(cssW, cssH, false);
    for (const m of materials) m.resolution.set(cssW, cssH);
    fit(cssW / cssH);
  };
  const r0 = wrap.getBoundingClientRect();
  resize(r0.width || 320, r0.height || 240);

  // Intro: the wireframe scans in left to right while it brightens (skipped under reduced motion).
  const clip = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  const span = (xR - xL) / 2 + 2.5;
  const lineMats = materials.map((m) => ({ m, base: m.color.clone() }));
  let introT = rm ? Infinity : 0;
  const INTRO = 1.25;
  const setIntro = (p: number) => {
    if (p >= 1) {
      for (const { m, base } of lineMats) {
        m.color.copy(base);
        m.clippingPlanes = null;
      }
      occluder.clippingPlanes = null;
      renderer.localClippingEnabled = false;
      return;
    }
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    clip.constant = -span + 2 * span * e;
    const k = 1 - Math.pow(1 - Math.min(1, p * 1.25), 3);
    for (const { m, base } of lineMats) {
      m.color.copy(base).multiplyScalar(k);
      if (m.clippingPlanes === null || m.clippingPlanes.length === 0) m.clippingPlanes = [clip];
    }
    if (!occluder.clippingPlanes?.length) occluder.clippingPlanes = [clip];
    renderer.localClippingEnabled = true;
  };
  setIntro(rm ? 1 : 0);

  // State.
  let phi = 0.12;
  let speed = rm ? 0 : heroSpeed(undefined, t1, t2);
  let target = speed;
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

  const pose = () => {
    g1.spin.rotation.z = phi;
    g2.spin.rotation.z = drivenPhase(t1, t2, phi, 0);
    assembly.rotation.set(TILT_X + tilt.x, TILT_Y + tilt.y, 0, 'XYZ');
  };
  const render = () => {
    pose();
    renderer.render(scene, camera);
  };

  const loop = createLoop(wrap, (dt) => {
    if (introT < INTRO) {
      introT += dt;
      setIntro(Math.min(1, introT / INTRO));
    }
    speed += (target - speed) * (1 - Math.exp(-dt / 0.6));
    phi -= speed * dt; // driver turns clockwise as seen
    tilt.x += (tilt.tx - tilt.x) * (1 - Math.exp(-dt / 0.45));
    tilt.y += (tilt.ty - tilt.y) * (1 - Math.exp(-dt / 0.45));
    render();
  });

  const unwatch = watchSize(wrap, (w, hh) => {
    if (w < 1 || hh < 1) return;
    resize(w, hh);
    render(); // same frame: no stretched flash while the shell animates the box
  });

  // Subtle parallax toward the pointer (hover-capable devices only).
  const fine = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
  const onPointer = (e: PointerEvent) => {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    tilt.ty = Math.max(-1, Math.min(1, nx)) * PARALLAX;
    tilt.tx = Math.max(-1, Math.min(1, ny)) * PARALLAX;
  };
  if (fine && !rm) window.addEventListener('pointermove', onPointer, { passive: true });

  const onLost = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', onLost);

  render();
  if (!rm) loop.start();

  let dead = false;
  return {
    setSpeed(rpm: number) {
      if (dead) return;
      target = rm || !(rpm > 0) ? 0 : heroSpeed(rpm, t1, t2);
      if (rm) render();
    },
    pause() {
      loop.stop();
    },
    resume() {
      if (dead) return;
      if (!rm) loop.start();
      else render();
    },
    destroy() {
      if (dead) return;
      dead = true;
      loop.destroy();
      unwatch();
      window.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('webglcontextlost', onLost);
      scene.traverse((o) => {
        const any = o as ThreeNS.Object3D & { geometry?: ThreeNS.BufferGeometry };
        any.geometry?.dispose();
      });
      for (const d of disposables) d.dispose();
      for (const m of materials) m.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        /* context already gone */
      }
      canvas.remove();
      wrap.remove();
    },
  };
}

/* ──────────────────────────────────────────────────────────────────────────
 * SVG fallback (no WebGL2, or the three chunk failed to load)
 * ────────────────────────────────────────────────────────────────────────── */

function mountHeroSvg(wrap: HTMLElement, t1: number, t2: number, rm: boolean): HeroHandle {
  const m = 10;
  const C = centreDistance(t1, t2, m);
  const ra1 = tipRadius(t1, m);
  const ra2 = tipRadius(t2, m);
  const rMax = Math.max(ra1, ra2);
  const ext = 1.4 * m;
  const vb = { x: -ra1 - ext, y: -rMax - ext, w: ra1 + C + ra2 + 2 * ext, h: 2 * (rMax + ext) };
  const svg = svgRoot(vb, 'fig-hero-svg');
  const centres = group('fig-centres');
  centres.append(
    line(vb.x, 0, vb.x + vb.w, 0, 'fig-ln fig-ln--4 fig-chain'),
    line(0, -ra1 - ext, 0, ra1 + ext, 'fig-ln fig-ln--4 fig-chain'),
    line(C, -ra2 - ext, C, ra2 + ext, 'fig-ln fig-ln--4 fig-chain'),
  );
  const gears: GearDrawing[] = [drawGear(t1, m, 0, 0), drawGear(t2, m, C, 0)];
  svg.append(centres, ...gears.map((g) => g.base));
  wrap.append(svg);
  let phi = 0.12;
  let speed = rm ? 0 : heroSpeed(undefined, t1, t2);
  let target = speed;
  const apply = () => {
    const ph = trainPhases([t1, t2], phi);
    gears.forEach((g, i) => setGearAngle(g, ph[i]));
  };
  apply();
  const loop = createLoop(wrap, (dt) => {
    speed += (target - speed) * (1 - Math.exp(-dt / 0.6));
    phi += speed * dt;
    apply();
  });
  if (!rm) loop.start();
  return {
    setSpeed(rpm: number) {
      target = rm || !(rpm > 0) ? 0 : heroSpeed(rpm, t1, t2);
    },
    pause() {
      loop.stop();
    },
    resume() {
      if (!rm) loop.start();
    },
    destroy() {
      loop.destroy();
      wrap.remove();
    },
  };
}
