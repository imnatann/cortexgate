import * as THREE from "three";

const DPR_CAP = 1.75;
const DURATION = 15;
const STATIC_TIME = 3.4;
const MAX_PHASE_ENERGY = 68.5;
const RING_SIZE = 12;
const GHOST_LAGS = [4, 9] as const;
const STREAK_COUNT = 320;
const SHARD_COUNT = 24;
const INFINITY_COUNT = 5;
const WORMHOLE_RINGS = 10;
const WORMHOLE_FILAMENTS = 6;
const WORMHOLE_STEPS = 10;

export interface HeroState {
  phaseId: number;
  phaseName: string;
  speed: string;
  segmentsLit: number;
  active: boolean;
  playing: boolean;
  act: string;
  time: number;
  duration: number;
  orbit: boolean;
  sfx: boolean;
  reducedMotion: boolean;
}

export interface HeroEngine {
  warp(): void;
  reset(): void;
  setPaused(paused: boolean): void;
  setOrbit(enabled: boolean): void;
  setSfx(enabled: boolean): void;
  dispose(): void;
  onState(listener: (state: HeroState) => void): () => void;
}

export interface HeroEngineOptions {
  onFailure?: () => void;
}

const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutQuint = (t: number): number => 1 - Math.pow(1 - t, 5);
const easeOutExpo = (t: number): number => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeInOutExpo = (t: number): number => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2;
};

interface WarpPhase {
  id: number;
  min: number;
  name: string;
  milestone: boolean;
  speed: (energy: number, clicks: number) => string;
}

const WARP_PHASES: WarpPhase[] = [
  { id: 1, min: 0.0, name: "IGNITION", milestone: false, speed: (e) => `${(1.8 + e * 1.4).toFixed(1)}x` },
  { id: 2, min: 2.0, name: "MACH 5", milestone: false, speed: (e) => `${(4.5 + (e - 2) * 2.8).toFixed(1)}x` },
  { id: 3, min: 3.8, name: "HYPERSONIC", milestone: false, speed: (e) => `${(10 + (e - 3.8) * 6.5).toFixed(0)}x` },
  { id: 4, min: 5.8, name: "ION SLIPSTREAM", milestone: false, speed: (e) => `${(24 + (e - 5.8) * 14).toFixed(0)}x` },
  { id: 5, min: 8.0, name: "RELATIVISTIC", milestone: true, speed: (e) => `${(0.42 + (e - 8) * 0.14).toFixed(2)}c` },
  { id: 6, min: 10.4, name: "LORENTZ SHIFT", milestone: false, speed: (e) => `${(0.76 + (e - 10.4) * 0.06).toFixed(2)}c` },
  { id: 7, min: 13.0, name: "CHERENKOV FLASH", milestone: false, speed: (e) => `${Math.min(0.98, 0.92 + (e - 13) * 0.022).toFixed(3)}c` },
  { id: 8, min: 15.8, name: "PHOTON BARRIER", milestone: false, speed: (e) => `${Math.min(0.9999, 0.988 + (e - 15.8) * 0.004).toFixed(4)}c` },
  { id: 9, min: 18.8, name: "TACHYON BREACH", milestone: true, speed: (e) => `${(1.4 + (e - 18.8) * 0.85).toFixed(1)}c FTL` },
  { id: 10, min: 22.0, name: "WORMHOLE CORE", milestone: false, speed: (e) => `${(4.2 + (e - 22) * 2.2).toFixed(1)}c FTL` },
  { id: 11, min: 25.5, name: "GRAVITY WELL", milestone: false, speed: (e) => `${(12 + (e - 25.5) * 6.8).toFixed(1)}c FTL` },
  { id: 12, min: 29.2, name: "CHRONO SHARDS", milestone: false, speed: (e) => `${(38 + (e - 29.2) * 18).toFixed(0)}c FTL` },
  { id: 13, min: 33.2, name: "EVENT HORIZON", milestone: true, speed: (e) => `${(115 + (e - 33.2) * 68).toFixed(0)}c FTL` },
  { id: 14, min: 37.5, name: "HYPERCUBE 4D", milestone: true, speed: (e) => `${(420 + (e - 37.5) * 210).toFixed(0)}c FTL` },
  { id: 15, min: 42.0, name: "PHASE INVERSION", milestone: true, speed: (e) => `${(1.4 + (e - 42) * 0.9).toFixed(1)}K c` },
  { id: 16, min: 46.8, name: "INFINITE ECHOES", milestone: false, speed: (e) => `${(5.8 + (e - 46.8) * 3.5).toFixed(1)}K c` },
  { id: 17, min: 51.8, name: "DUAL TESSERACT 5D", milestone: true, speed: (e) => `${(24 + (e - 51.8) * 28).toFixed(0)}K c` },
  { id: 18, min: 57.0, name: "QUANTUM PHASE-SPLIT", milestone: false, speed: (e) => `${(180 + (e - 57) * 140).toFixed(0)}K c` },
  { id: 19, min: 62.5, name: "COSMIC SINGULARITY", milestone: true, speed: (e) => `${(1.2 + (e - 62.5) * 1.4).toFixed(1)}M c` },
  { id: 20, min: 68.5, name: "OMEGA", milestone: true, speed: (_e, c) => `inf+${Math.max(0, c - 62)}` },
];

function getWarpPhase(energy: number): WarpPhase {
  for (let i = WARP_PHASES.length - 1; i >= 0; i--) {
    if (energy >= WARP_PHASES[i].min) return WARP_PHASES[i];
  }
  return WARP_PHASES[0];
}

interface PartSpec {
  radius: number;
  pts: [number, number][];
  entryOffset: [number, number, number];
  entryRot: [number, number, number];
  explodeOffset: [number, number, number];
}

const PART_SPECS: PartSpec[] = [
  {
    radius: 0.1,
    pts: [
      [0, 1.55], [1.38, 0.78], [1.38, -0.58], [0.92, -0.84], [0.92, 0.36],
      [0, 0.88], [-0.92, 0.36], [-0.92, -0.84], [-1.38, -0.58], [-1.38, 0.78],
    ],
    entryOffset: [0, 3.6, -18],
    entryRot: [-0.4, 0.8, 0.16],
    explodeOffset: [0, 0.76, -0.74],
  },
  {
    radius: 0.07,
    pts: [[0, 0.6], [0.68, 0.22], [0.68, -0.22], [0, 0.16], [-0.68, -0.22], [-0.68, 0.22]],
    entryOffset: [-3.4, 2.0, -15.5],
    entryRot: [0.35, -0.95, -0.2],
    explodeOffset: [0, 0.34, -0.24],
  },
  {
    radius: 0.06,
    pts: [[0, -0.05], [0.58, -0.34], [0, -0.63], [-0.58, -0.34]],
    entryOffset: [3.5, -0.5, -13.5],
    entryRot: [-0.55, 1.05, 0.14],
    explodeOffset: [0, -0.1, 0.24],
  },
  {
    radius: 0.05,
    pts: [[-0.72, -0.64], [-0.52, -0.53], [0, -0.8], [0.52, -0.53], [0.72, -0.64], [0, -1.03]],
    entryOffset: [-3.0, -2.6, -16],
    entryRot: [0.5, 0.85, -0.22],
    explodeOffset: [0, -0.52, 0.7],
  },
  {
    radius: 0.05,
    pts: [[-0.82, -1.0], [-0.62, -0.89], [0, -1.2], [0.62, -0.89], [0.82, -1.0], [0, -1.43]],
    entryOffset: [2.9, -3.8, -18.5],
    entryRot: [-0.45, -1.0, 0.2],
    explodeOffset: [0, -0.92, 1.14],
  },
];

const EXTRUDE_CFG: THREE.ExtrudeGeometryOptions = {
  depth: 0.34,
  bevelEnabled: true,
  bevelThickness: 0.052,
  bevelSize: 0.042,
  bevelSegments: 3,
  curveSegments: 12,
};

const TESS_VERTS_4D: [number, number, number, number][] = [];
for (let i = 0; i < 16; i++) {
  TESS_VERTS_4D.push([(i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1]);
}
const TESS_EDGES: [number, number][] = [];
for (let i = 0; i < 16; i++) {
  for (let j = i + 1; j < 16; j++) {
    const d = i ^ j;
    if (d && (d & (d - 1)) === 0) TESS_EDGES.push([i, j]);
  }
}

type Renderable = THREE.Object3D & {
  geometry?: THREE.BufferGeometry;
  material?: THREE.Material | THREE.Material[];
};

function disposeScene(root: THREE.Object3D): void {
  root.traverse((object) => {
    const renderable = object as Renderable;
    if (renderable.geometry) renderable.geometry.dispose();
    const material = renderable.material;
    if (!material) return;
    const materials = Array.isArray(material) ? material : [material];
    for (const entry of materials) {
      const record = entry as unknown as Record<string, unknown>;
      for (const key of Object.keys(record)) {
        const value = record[key];
        if (value instanceof THREE.Texture) value.dispose();
      }
      entry.dispose();
    }
  });
}

function makeRoundedShape(pts: [number, number][], radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const n = pts.length;
  const vP = new THREE.Vector2();
  const vC = new THREE.Vector2();
  const vN = new THREE.Vector2();
  const dA = new THREE.Vector2();
  const dB = new THREE.Vector2();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    vP.set(prev[0], prev[1]);
    vC.set(curr[0], curr[1]);
    vN.set(next[0], next[1]);
    dA.subVectors(vP, vC);
    dB.subVectors(vN, vC);
    const r = Math.min(radius, dA.length() * 0.42, dB.length() * 0.42);
    dA.normalize();
    dB.normalize();
    const sx = vC.x + dA.x * r;
    const sy = vC.y + dA.y * r;
    const ex = vC.x + dB.x * r;
    const ey = vC.y + dB.y * r;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
    shape.quadraticCurveTo(vC.x, vC.y, ex, ey);
  }
  shape.closePath();
  return shape;
}

function makeHexGeometry(radius: number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    points.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

function makeRingGeometry(radius: number, segments: number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

function hasWebGL2(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2");
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return true;
  } catch {
    return false;
  }
}

interface Snapshot {
  pivotPos: THREE.Vector3;
  pivotQuat: THREE.Quaternion;
  pivotScale: THREE.Vector3;
  parts: { pos: THREE.Vector3; quat: THREE.Quaternion }[];
}

export function createHeroEngine(
  canvas: HTMLCanvasElement,
  options: HeroEngineOptions = {},
): HeroEngine {
  if (!hasWebGL2()) throw new Error("WebGL2 is unavailable");

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
      stencil: false,
    });
  } catch {
    throw new Error("WebGL renderer could not be created");
  }

  const scene = new THREE.Scene();
  try {
    return build(canvas, renderer, scene, options);
  } catch (error) {
    disposeScene(scene);
    renderer.dispose();
    throw error;
  }
}

function build(
  canvas: HTMLCanvasElement,
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  options: HeroEngineOptions,
): HeroEngine {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const background = new THREE.Color(0x050507);
  scene.background = background;
  const fog = new THREE.FogExp2(0x050507, 0.022);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 130);
  camera.position.set(0, 0.25, 8.6);

  const pmrem = new THREE.PMREMGenerator(renderer);

  function bakeStudioEnv(isLight: boolean): THREE.WebGLRenderTarget {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(isLight ? 0x2b2d33 : 0x07070a);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(28, 20, 28),
      new THREE.MeshBasicMaterial({ color: isLight ? 0x23252b : 0x09090d, side: THREE.BackSide }),
    );
    envScene.add(wall);

    const hiMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.4, 6.5, 6.8) });
    const midMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.3, 3.6) });

    const topPanel = new THREE.Mesh(new THREE.PlaneGeometry(15, 4.2), hiMat);
    topPanel.position.set(0, 9.2, 1.2);
    topPanel.rotation.x = Math.PI / 2;
    envScene.add(topPanel);

    const leftStrip = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 14), hiMat);
    leftStrip.position.set(-12, 1, 3.2);
    leftStrip.rotation.y = Math.PI / 2.2;
    envScene.add(leftStrip);

    const rightStrip = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 14), hiMat);
    rightStrip.position.set(12, 1, 3.2);
    rightStrip.rotation.y = -Math.PI / 2.2;
    envScene.add(rightStrip);

    const frontCatch = new THREE.Mesh(new THREE.PlaneGeometry(11, 2), midMat);
    frontCatch.position.set(0, 5.8, 11.8);
    frontCatch.rotation.x = Math.PI * 0.85;
    envScene.add(frontCatch);

    const target = pmrem.fromScene(envScene, 0.03);
    disposeScene(envScene);
    return target;
  }

  let themeLight = document.documentElement.getAttribute("data-scheme") !== "dark";
  let envTarget: THREE.WebGLRenderTarget | null = null;

  scene.add(new THREE.AmbientLight(0xffffff, 0.28));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
  keyLight.position.set(4.5, 7.5, 8.5);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xeef2f7, 1.5);
  rimLight.position.set(-7, 2.5, -4);
  scene.add(rimLight);
  const orbitLight = new THREE.PointLight(0xffffff, 22, 22, 1.5);
  scene.add(orbitLight);

  const tintMaterials: (THREE.LineBasicMaterial | THREE.MeshBasicMaterial)[] = [];

  function lineMaterial(opacity = 0): THREE.LineBasicMaterial {
    const material = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    tintMaterials.push(material);
    return material;
  }

  function basicMaterial(opacity = 0): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    tintMaterials.push(material);
    return material;
  }

  const chromeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xd8dde6),
    metalness: 0.96,
    roughness: 0.14,
    envMapIntensity: 2.3,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.02,
  });

  const edgeMat = lineMaterial(0.26);

  const monolithRoot = new THREE.Group();
  scene.add(monolithRoot);
  const monolithPivot = new THREE.Group();
  monolithRoot.add(monolithPivot);

  interface LogoPart {
    group: THREE.Group;
    entryOffset: THREE.Vector3;
    entryRot: THREE.Euler;
    explodeOffset: THREE.Vector3;
  }

  const logoParts: LogoPart[] = [];
  const partEdgeGeoms: THREE.BufferGeometry[] = [];

  for (let i = 0; i < PART_SPECS.length; i++) {
    const spec = PART_SPECS[i];
    const geometry = new THREE.ExtrudeGeometry(makeRoundedShape(spec.pts, spec.radius), EXTRUDE_CFG);
    geometry.translate(0, 0, -0.17);
    geometry.computeVertexNormals();
    const edgeGeometry = new THREE.EdgesGeometry(geometry, 34);
    partEdgeGeoms.push(edgeGeometry);

    const group = new THREE.Group();
    group.add(new THREE.Mesh(geometry, chromeMat));
    group.add(new THREE.LineSegments(edgeGeometry, edgeMat));
    monolithPivot.add(group);
    logoParts.push({
      group,
      entryOffset: new THREE.Vector3(spec.entryOffset[0], spec.entryOffset[1], spec.entryOffset[2]),
      entryRot: new THREE.Euler(spec.entryRot[0], spec.entryRot[1], spec.entryRot[2]),
      explodeOffset: new THREE.Vector3(
        spec.explodeOffset[0],
        spec.explodeOffset[1],
        spec.explodeOffset[2],
      ),
    });
  }

  const ghostMats: THREE.LineBasicMaterial[] = [];
  interface GhostGroup {
    root: THREE.Group;
    pivot: THREE.Group;
    parts: THREE.Group[];
  }
  const ghostGroups: GhostGroup[] = [];
  for (let g = 0; g < GHOST_LAGS.length; g++) {
    const material = lineMaterial(0);
    ghostMats.push(material);
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    root.add(pivot);
    const parts: THREE.Group[] = [];
    for (let i = 0; i < partEdgeGeoms.length; i++) {
      const holder = new THREE.Group();
      holder.add(new THREE.LineSegments(partEdgeGeoms[i], material));
      pivot.add(holder);
      parts.push(holder);
    }
    scene.add(root);
    ghostGroups.push({ root, pivot, parts });
  }

  const snapshots: Snapshot[] = [];
  for (let i = 0; i < RING_SIZE; i++) {
    const parts: Snapshot["parts"] = [];
    for (let p = 0; p < PART_SPECS.length; p++) {
      parts.push({ pos: new THREE.Vector3(), quat: new THREE.Quaternion() });
    }
    snapshots.push({
      pivotPos: new THREE.Vector3(),
      pivotQuat: new THREE.Quaternion(),
      pivotScale: new THREE.Vector3(1, 1, 1),
      parts,
    });
  }
  let snapshotWrite = 0;
  let frameCount = 0;

  function captureSnapshot(): void {
    const snapshot = snapshots[snapshotWrite];
    snapshot.pivotPos.copy(monolithPivot.position);
    snapshot.pivotQuat.copy(monolithPivot.quaternion);
    snapshot.pivotScale.copy(monolithPivot.scale);
    for (let i = 0; i < logoParts.length; i++) {
      snapshot.parts[i].pos.copy(logoParts[i].group.position);
      snapshot.parts[i].quat.copy(logoParts[i].group.quaternion);
    }
    snapshotWrite = (snapshotWrite + 1) % RING_SIZE;
    frameCount += 1;
  }

  const streakPositions = new Float32Array(STREAK_COUNT * 6);
  const streakX = new Float32Array(STREAK_COUNT);
  const streakY = new Float32Array(STREAK_COUNT);
  const streakZ = new Float32Array(STREAK_COUNT);
  const streakSpeed = new Float32Array(STREAK_COUNT);
  for (let i = 0; i < STREAK_COUNT; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 2.6 + Math.pow(Math.random(), 0.72) * 17.5;
    streakX[i] = Math.cos(angle) * radius + 1;
    streakY[i] = Math.sin(angle) * radius + 0.3;
    streakZ[i] = -64 + Math.random() * 82;
    streakSpeed[i] = 0.65 + Math.random() * 0.9;
  }
  const streakGeometry = new THREE.BufferGeometry();
  const streakAttribute = new THREE.BufferAttribute(streakPositions, 3);
  streakAttribute.setUsage(THREE.DynamicDrawUsage);
  streakGeometry.setAttribute("position", streakAttribute);
  const streakMat = lineMaterial(0.22);
  const streakLines = new THREE.LineSegments(streakGeometry, streakMat);
  scene.add(streakLines);

  const tokenStreamGroup = new THREE.Group();
  scene.add(tokenStreamGroup);
  const tokenPathMat = lineMaterial(0.14);
  const tokenPulseMat = basicMaterial(0.9);
  const tokenBeadGeometry = new THREE.SphereGeometry(0.045, 8, 8);
  interface TokenStream {
    curve: THREE.CubicBezierCurve3;
    bead: THREE.Mesh;
    phase: number;
  }
  const tokenStreams: TokenStream[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    const sx = Math.cos(angle) * 5.2;
    const sy = Math.sin(angle) * 3.1;
    const sz = -3.6 + (i % 2) * 2;
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(sx, sy, sz),
      new THREE.Vector3(sx * 0.65, sy * 0.8 + (i % 2 === 0 ? 1 : -1), sz * 0.4),
      new THREE.Vector3(Math.cos(angle + 0.5) * 2, Math.sin(angle + 0.5) * 1.5, 0.7),
      new THREE.Vector3(Math.cos(angle) * 0.3, Math.sin(angle) * 0.3, 0),
    );
    tokenStreamGroup.add(
      new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(32)), tokenPathMat),
    );
    const bead = new THREE.Mesh(tokenBeadGeometry, tokenPulseMat);
    tokenStreamGroup.add(bead);
    tokenStreams.push({ curve, bead, phase: i / 4 });
  }

  const hexGateGroup = new THREE.Group();
  scene.add(hexGateGroup);
  const baseHexGeometry = makeHexGeometry(3.3);
  const hexGates: { mesh: THREE.Line; material: THREE.LineBasicMaterial }[] = [];
  for (let i = 0; i < 5; i++) {
    const material = lineMaterial(0);
    const mesh = new THREE.Line(baseHexGeometry, material);
    mesh.position.set(1.2, 0.35, -34 + (i / 5) * 44);
    hexGateGroup.add(mesh);
    hexGates.push({ mesh, material });
  }

  const shockRingGeometry = new THREE.TorusGeometry(1, 0.015, 6, 42);
  const shockHexGeometry = makeHexGeometry(1.25);
  interface Shock {
    mesh: THREE.Mesh | THREE.Line;
    material: THREE.MeshBasicMaterial | THREE.LineBasicMaterial;
    active: boolean;
    age: number;
    maxAge: number;
    intensity: number;
    maxScale: number;
    spin: number;
  }
  const shockPool: Shock[] = [];
  const hexShockPool: Shock[] = [];
  let shockCursor = 0;
  let hexShockCursor = 0;

  for (let i = 0; i < 5; i++) {
    const material = basicMaterial(0);
    const mesh = new THREE.Mesh(shockRingGeometry, material);
    mesh.visible = false;
    scene.add(mesh);
    shockPool.push({
      mesh, material, active: false, age: 0, maxAge: 0.85, intensity: 1, maxScale: 7, spin: 0,
    });
  }
  for (let i = 0; i < 3; i++) {
    const material = lineMaterial(0);
    const mesh = new THREE.Line(shockHexGeometry, material);
    mesh.visible = false;
    scene.add(mesh);
    hexShockPool.push({
      mesh, material, active: false, age: 0, maxAge: 0.95, intensity: 1, maxScale: 9, spin: 1.5,
    });
  }

  function spawnShockwave(intensity: number, doubleWave: boolean): void {
    if (reduced) return;
    const shock = shockPool[shockCursor];
    shockCursor = (shockCursor + 1) % shockPool.length;
    shock.active = true;
    shock.age = 0;
    shock.intensity = intensity;
    shock.maxScale = 6.4 + intensity * 2;
    shock.mesh.position.copy(monolithRoot.position);
    shock.mesh.scale.setScalar(0.85);
    shock.mesh.visible = true;

    if (doubleWave) {
      const hex = hexShockPool[hexShockCursor];
      hexShockCursor = (hexShockCursor + 1) % hexShockPool.length;
      hex.active = true;
      hex.age = 0;
      hex.intensity = intensity;
      hex.maxScale = 8.6 + intensity * 2.2;
      hex.spin = (Math.random() > 0.5 ? 1 : -1) * 1.6;
      hex.mesh.position.copy(monolithRoot.position);
      hex.mesh.scale.setScalar(0.9);
      hex.mesh.rotation.z = Math.random() * Math.PI;
      hex.mesh.visible = true;
    }
  }

  const wormholeGroup = new THREE.Group();
  wormholeGroup.visible = false;
  scene.add(wormholeGroup);
  const wormholeRingGeometry = makeRingGeometry(5.2, 24);
  const wormholeRings: { mesh: THREE.Line; material: THREE.LineBasicMaterial }[] = [];
  for (let i = 0; i < WORMHOLE_RINGS; i++) {
    const material = lineMaterial(0);
    const ring = new THREE.Line(wormholeRingGeometry, material);
    ring.position.set(1.1, 0.35, -52 + (i / WORMHOLE_RINGS) * 64);
    wormholeGroup.add(ring);
    wormholeRings.push({ mesh: ring, material });
  }
  const wormholeFilamentMat = lineMaterial(0);
  const wormholeFilaments: { attribute: THREE.BufferAttribute; angle: number }[] = [];
  for (let f = 0; f < WORMHOLE_FILAMENTS; f++) {
    const geometry = new THREE.BufferGeometry();
    const attribute = new THREE.BufferAttribute(new Float32Array(WORMHOLE_STEPS * 3), 3);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", attribute);
    wormholeGroup.add(new THREE.Line(geometry, wormholeFilamentMat));
    wormholeFilaments.push({ attribute, angle: (f / WORMHOLE_FILAMENTS) * Math.PI * 2 });
  }

  interface Tesseract {
    lines: THREE.LineSegments;
    attribute: THREE.BufferAttribute;
    material: THREE.LineBasicMaterial;
  }
  function createTesseract(): Tesseract {
    const geometry = new THREE.BufferGeometry();
    const attribute = new THREE.BufferAttribute(new Float32Array(TESS_EDGES.length * 6), 3);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", attribute);
    const material = lineMaterial(0);
    const lines = new THREE.LineSegments(geometry, material);
    lines.visible = false;
    scene.add(lines);
    return { lines, attribute, material };
  }
  const tesseractInner = createTesseract();
  const tesseractOuter = createTesseract();
  const projected4D: THREE.Vector3[] = [];
  for (let i = 0; i < 16; i++) projected4D.push(new THREE.Vector3());

  function updateTesseract(
    target: Tesseract,
    scale: number,
    aXW: number,
    aYW: number,
    aZW: number,
    aXY: number,
  ): void {
    const cXW = Math.cos(aXW);
    const sXW = Math.sin(aXW);
    const cYW = Math.cos(aYW);
    const sYW = Math.sin(aYW);
    const cZW = Math.cos(aZW);
    const sZW = Math.sin(aZW);
    const cXY = Math.cos(aXY);
    const sXY = Math.sin(aXY);
    for (let i = 0; i < 16; i++) {
      const vertex = TESS_VERTS_4D[i];
      let x = vertex[0];
      let y = vertex[1];
      let z = vertex[2];
      let w = vertex[3];
      let nx = x * cXW - w * sXW;
      w = x * sXW + w * cXW;
      x = nx;
      let ny = y * cYW - w * sYW;
      w = y * sYW + w * cYW;
      y = ny;
      const nz = z * cZW - w * sZW;
      w = z * sZW + w * cZW;
      z = nz;
      nx = x * cXY - y * sXY;
      ny = x * sXY + y * cXY;
      x = nx;
      y = ny;
      const p = scale / (2.75 - w);
      projected4D[i].set(x * p, y * p, z * p);
    }
    const array = target.attribute.array as Float32Array;
    for (let e = 0; e < TESS_EDGES.length; e++) {
      const a = projected4D[TESS_EDGES[e][0]];
      const b = projected4D[TESS_EDGES[e][1]];
      const k = e * 6;
      array[k] = a.x;
      array[k + 1] = a.y;
      array[k + 2] = a.z;
      array[k + 3] = b.x;
      array[k + 4] = b.y;
      array[k + 5] = b.z;
    }
    target.attribute.needsUpdate = true;
  }

  const lensingGroup = new THREE.Group();
  lensingGroup.visible = false;
  scene.add(lensingGroup);
  const lensingRings: { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial; index: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const material = basicMaterial(0);
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(2.1 + i * 0.5, 0.011, 6, 44), material);
    lensingGroup.add(mesh);
    lensingRings.push({ mesh, material, index: i });
  }

  const infinityGroup = new THREE.Group();
  infinityGroup.visible = false;
  scene.add(infinityGroup);
  const infinityEchoes: { holder: THREE.Group; material: THREE.LineBasicMaterial; index: number }[] = [];
  for (let k = 0; k < INFINITY_COUNT; k++) {
    const material = lineMaterial(0);
    const holder = new THREE.Group();
    for (let p = 0; p < partEdgeGeoms.length; p++) {
      holder.add(new THREE.LineSegments(partEdgeGeoms[p], material));
    }
    infinityGroup.add(holder);
    infinityEchoes.push({ holder, material, index: k });
  }

  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.9,
    roughness: 0.14,
    transparent: true,
    opacity: 0,
  });
  const shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14, 0), shardMat, SHARD_COUNT);
  shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shards.visible = false;
  shards.frustumCulled = false;
  scene.add(shards);
  const shardDummy = new THREE.Object3D();
  interface TimeShard {
    angle: number;
    radius: number;
    y: number;
    z: number;
    scale: number;
    rx: number;
    ry: number;
    orbitSpeed: number;
    riseSpeed: number;
    rotSpeed: number;
  }
  const timeShards: TimeShard[] = [];
  for (let i = 0; i < SHARD_COUNT; i++) {
    timeShards.push({
      angle: Math.random() * Math.PI * 2,
      radius: 2.8 + Math.random() * 7.5,
      y: -5 + Math.random() * 11,
      z: -15 + Math.random() * 20,
      scale: 0.55 + Math.random() * 1.25,
      rx: Math.random() * Math.PI,
      ry: Math.random() * Math.PI,
      orbitSpeed: (0.45 + Math.random()) * (i % 2 === 0 ? 1 : -1),
      riseSpeed: 0.9 + Math.random() * 1.8,
      rotSpeed: 1.4 + Math.random() * 2.2,
    });
  }

  const orbitalGroup = new THREE.Group();
  monolithRoot.add(orbitalGroup);
  for (let i = 0; i < 3; i++) {
    const material = lineMaterial(0.12 - i * 0.02);
    const ring = new THREE.Line(makeRingGeometry(2.9 + i * 0.55, 96), material);
    ring.rotation.x = 1.18 + i * 0.12;
    ring.rotation.z = -0.22 + i * 0.16;
    orbitalGroup.add(ring);
  }

  const gridPositions: number[] = [];
  for (let i = 0; i <= 20; i++) {
    const x = -20 + i * 2;
    gridPositions.push(x, 0, -52, x, 0, 12);
  }
  for (let i = 0; i <= 15; i++) {
    const z = -52 + i * 4;
    gridPositions.push(-20, 0, z, 20, 0, z);
  }
  const floorGeometry = new THREE.BufferGeometry();
  floorGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(gridPositions), 3),
  );
  const floorMat = lineMaterial(0.14);
  const floorGroup = new THREE.Group();
  floorGroup.position.y = -2.9;
  floorGroup.add(new THREE.LineSegments(floorGeometry, floorMat));
  scene.add(floorGroup);

  const audio = createWarpAudio();

  let viewWidth = 0;
  let elapsed = 0;
  let currentTime = 0;
  let userPaused = false;
  let docHidden = document.hidden;
  let offscreen = false;
  let disposed = false;
  let running = false;
  let rafId = 0;
  let lastFrameMs = 0;
  let actLabel = "ACT I";
  let currentPhaseId = 1;
  let announcedPhase = 1;
  let warpClicks = 0;
  let warpEnergy = 0;
  let warpVisualEnergy = 0;
  let warpImpulse = 0;
  let lastWarpAt = 0;
  let tessAngle = 0;
  let tessJump = 0;
  let smoothVelocity = 0;
  let smoothFov = 42;

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = motionQuery.matches;

  const listeners = new Set<(state: HeroState) => void>();
  let lastEmitMs = 0;
  let lastPhase = -1;
  let lastSecond = -1;
  let lastPlaying: boolean | null = null;
  let lastAct = "";
  let lastActive: boolean | null = null;
  let lastReduced: boolean | null = null;

  const camPosGoal = new THREE.Vector3(0, 0.25, 8.6);
  const camLookGoal = new THREE.Vector3(0, 0.25, 0);
  let camRollGoal = 0;

  const orbitTarget = { yaw: 0.2, pitch: 0.1, dist: 8.4 };
  const orbitCurrent = { yaw: 0.2, pitch: 0.1, dist: 8.4 };
  const pointerTarget = { x: 0, y: 0 };
  const pointerSmooth = { x: 0, y: 0 };
  const previousPointer = { x: 0, y: 0 };
  let orbitEnabled = false;
  let dragging = false;

  const tmpVec = new THREE.Vector3();
  const zeroVec = new THREE.Vector3();

  const firedCues = new Set<string>();
  function cueOnce(key: string, action: () => void): void {
    if (firedCues.has(key)) return;
    firedCues.add(key);
    action();
  }

  function applyTheme(light: boolean, force = false): void {
    if (!force && light === themeLight) return;
    themeLight = light;
    background.setHex(light ? 0xf4f3ef : 0x050507);
    fog.color.copy(background);
    fog.density = light ? 0.016 : 0.022;

    if (envTarget) envTarget.dispose();
    envTarget = bakeStudioEnv(light);
    scene.environment = envTarget.texture;

    chromeMat.color.setHex(light ? 0x4a4e57 : 0xd8dde6);
    chromeMat.envMapIntensity = light ? 1.6 : 2.3;
    shardMat.color.setHex(light ? 0x262930 : 0xffffff);
    floorMat.opacity = light ? 0.1 : 0.14;

    const lineHex = light ? 0x14151a : 0xffffff;
    const blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
    for (let i = 0; i < tintMaterials.length; i++) {
      const material = tintMaterials[i];
      material.color.setHex(lineHex);
      material.blending = blending;
      material.needsUpdate = true;
    }
  }

  function snapshot(): HeroState {
    const phase = WARP_PHASES[currentPhaseId - 1] ?? WARP_PHASES[0];
    return {
      phaseId: phase.id,
      phaseName: phase.name,
      speed: reduced ? "STATIC" : phase.speed(warpVisualEnergy, warpClicks),
      segmentsLit: phase.id - 1,
      active: warpVisualEnergy > 0.25 || warpClicks > 0,
      playing: !userPaused && !reduced,
      act: actLabel,
      time: currentTime,
      duration: DURATION,
      orbit: orbitEnabled,
      sfx: audio.isEnabled(),
      reducedMotion: reduced,
    };
  }

  function emit(force = false): void {
    if (listeners.size === 0) return;
    const nowMs = performance.now();
    const phase = WARP_PHASES[currentPhaseId - 1] ?? WARP_PHASES[0];
    const second = Math.floor(currentTime);
    const playing = !userPaused && !reduced;
    const active = warpVisualEnergy > 0.25 || warpClicks > 0;
    const discrete =
      phase.id !== lastPhase ||
      second !== lastSecond ||
      playing !== lastPlaying ||
      actLabel !== lastAct ||
      active !== lastActive ||
      reduced !== lastReduced;
    if (!force && !discrete) {
      if (!active) return;
      if (nowMs - lastEmitMs < 160) return;
    }
    lastEmitMs = nowMs;
    lastPhase = phase.id;
    lastSecond = second;
    lastPlaying = playing;
    lastAct = actLabel;
    lastActive = active;
    lastReduced = reduced;
    const state = snapshot();
    for (const listener of listeners) listener(state);
  }

  function updateScene(tSec: number, dtSec: number): void {
    const t = ((tSec % DURATION) + DURATION) % DURATION;
    const nowMs = elapsed * 1000;
    const desktopShiftX = viewWidth >= 900 ? 1.45 : 0;
    const basePosY = viewWidth < 680 ? 1.05 : 0.22;

    warpImpulse = Math.max(0, warpImpulse - dtSec * 4.2);
    if (warpEnergy > 0 && elapsed - lastWarpAt > 6.5) {
      warpEnergy = Math.max(0, warpEnergy - dtSec * (warpEnergy > 45 ? 5.2 : 3.2));
      if (warpEnergy <= 0.04) {
        warpEnergy = 0;
        warpClicks = 0;
        currentPhaseId = 1;
        announcedPhase = 1;
      }
    }

    warpVisualEnergy = lerp(warpVisualEnergy, warpEnergy, clamp(dtSec * 8));
    const wEnergy = reduced ? 0 : warpVisualEnergy;
    const pId = getWarpPhase(warpVisualEnergy).id;
    currentPhaseId = pId;

    const pNorm = clamp(wEnergy / MAX_PHASE_ENERGY, 0, 1.5);
    const isOmega = pId >= 20;

    audio.updateHum(wEnergy);

    monolithPivot.position.set(0, 0, 0);
    monolithPivot.rotation.set(0, 0, 0);
    monolithPivot.scale.setScalar(1);
    for (let i = 0; i < logoParts.length; i++) {
      logoParts[i].group.position.set(0, 0, 0);
      logoParts[i].group.rotation.set(0, 0, 0);
    }

    let targetVel = 0.08;
    let targetFov = 42;
    let tokenAlpha = 0.14;
    let hexAlpha = 0.04;
    let edgeAlpha = themeLight ? 0.22 : 0.26;
    let emissiveBoost = 0.02;
    camPosGoal.set(0, 0.25, 8.6);
    camLookGoal.set(desktopShiftX * 0.28, basePosY - 0.05, 0);
    camRollGoal = 0;

    if (t < 3) {
      actLabel = "ACT I";
      if (t < 2.2) {
        const u = t / 2.2;
        targetVel = Math.pow(1 - u, 1.4) * 0.85;
        targetFov = lerp(56, 42, easeOutQuint(u));
        hexAlpha = (1 - u) * 0.36;
        for (let i = 0; i < logoParts.length; i++) {
          const part = logoParts[i];
          const e = easeOutQuint(clamp((u - i * 0.07) / (1 - i * 0.06)));
          part.group.position.lerpVectors(part.entryOffset, zeroVec, e);
          part.group.rotation.set(
            lerp(part.entryRot.x, 0, e),
            lerp(part.entryRot.y, 0, e),
            lerp(part.entryRot.z, 0, e),
          );
        }
      } else {
        cueOnce("act1", () => spawnShockwave(0.95, false));
        const u = (t - 2.2) / 0.8;
        monolithPivot.scale.setScalar(
          u < 0.3 ? lerp(1.02, 0.99, u / 0.3) : lerp(0.99, 1, (u - 0.3) / 0.7),
        );
        emissiveBoost = 0.02 + (1 - u) * 0.1;
      }
    } else if (t < 6.5) {
      actLabel = "ACT II";
      const u = (t - 3) / 3.5;
      const env = Math.sin(u * Math.PI);
      tokenAlpha = 0.16 + env * 0.45;
      const a = lerp(-0.32, 0.36, easeInOutCubic(u));
      camPosGoal.set(Math.sin(a) * 8.4, 0.28 + Math.sin(u * Math.PI * 2) * 0.26, Math.cos(a) * 8.4);
      monolithPivot.rotation.y = env * 0.18;
      const w = u * Math.PI * 4;
      logoParts[2].group.position.y = Math.sin(w) * 0.08 * env;
      logoParts[3].group.position.y = Math.sin(w - 0.75) * 0.11 * env;
      logoParts[4].group.position.y = Math.sin(w - 1.5) * 0.14 * env;
    } else if (t < 10) {
      actLabel = "ACT III";
      const u = (t - 6.5) / 3.5;
      const iso = Math.sin(u * Math.PI);
      const a = lerp(0.36, -0.46, easeInOutCubic(u));
      camPosGoal.set(Math.sin(a) * 8.8, 0.32 + iso * 0.9, Math.cos(a) * 8.8);
      const exp = u < 0.25
        ? easeOutQuint(u / 0.25)
        : u < 0.8
          ? 1
          : 1 - easeInOutExpo((u - 0.8) / 0.2);
      for (let i = 0; i < logoParts.length; i++) {
        logoParts[i].group.position.copy(logoParts[i].explodeOffset).multiplyScalar(exp);
      }
      if (t >= 9.75) cueOnce("act3", () => spawnShockwave(0.9, false));
    } else if (t < 13) {
      actLabel = "ACT IV";
      const u = (t - 10) / 3;
      const surge = Math.pow(Math.sin(u * Math.PI), 0.85);
      targetVel = 0.22 + surge * 1.05;
      targetFov = lerp(42, 60, surge);
      hexAlpha = surge * 0.6;
      cueOnce("act4", () => spawnShockwave(1.05, false));
      monolithPivot.rotation.y = easeInOutExpo(u) * Math.PI * 2;
      camPosGoal.set(Math.sin(u * Math.PI * 2) * 1.7 * surge, 0.28, lerp(8.6, 7.2, surge));
      camRollGoal = Math.sin(u * Math.PI * 2) * 0.11 * surge;
    } else {
      actLabel = "ACT V";
      const u = (t - 13) / 2;
      monolithPivot.position.y = Math.sin(u * Math.PI) * 0.05;
    }

    if (wEnergy > 0.05) {
      targetVel += isOmega
        ? 7.2 + Math.min((wEnergy - MAX_PHASE_ENERGY) * 0.3, 4.5)
        : Math.pow(pNorm, 1.35) * 10.5;
      targetFov = Math.max(targetFov, clamp(44 + pNorm * 76 + warpImpulse * 5, 42, 122));
      if (pId >= 5) {
        monolithPivot.rotation.y += nowMs * 0.001 * (isOmega ? 1.7 : 0.6 + pNorm * 3.8) + tessJump * 0.3;
      }
      if (pId >= 6) {
        const separation = clamp((pId - 5) / 12, 0.15, 1.1);
        for (let i = 0; i < logoParts.length; i++) {
          const part = logoParts[i];
          if (pId === 18 || pId === 19) {
            const qa = nowMs * 0.003 + i * ((Math.PI * 2) / 5);
            part.group.position.set(Math.cos(qa) * 0.52, Math.sin(qa) * 0.4, Math.sin(qa * 2) * 0.44);
          } else if (isOmega) {
            part.group.position.addScaledVector(
              part.explodeOffset,
              0.5 + Math.sin(nowMs * 0.0025 + i * 0.8) * 0.16,
            );
          } else {
            part.group.position.addScaledVector(part.explodeOffset, separation * 0.6);
            part.group.position.y += Math.sin(nowMs * 0.01 + i * 1.3) * 0.06 * separation;
          }
        }
      }
      const shake = (isOmega ? 0.025 : clamp((pId - 3) / 16, 0, 1) * 0.16) + warpImpulse * 0.1;
      camPosGoal.x += Math.sin(nowMs * 0.05) * shake;
      camPosGoal.y += Math.cos(nowMs * 0.06) * shake * 0.8;
      camPosGoal.z -= clamp(pNorm * 1.5, 0, 1.8);
      camRollGoal += Math.sin(nowMs * 0.004) * clamp(pNorm * 0.24, 0, isOmega ? 0.14 : 0.32);
      if (pId >= 3) hexAlpha = Math.max(hexAlpha, clamp((pId - 2) / 8, 0.2, 0.85));
      if (pId >= 4) tokenAlpha = Math.max(tokenAlpha, clamp(0.3 + pNorm * 0.65, 0, 0.95));
      edgeAlpha = clamp(edgeAlpha + pNorm * 0.62, 0.24, 0.96);
      emissiveBoost += clamp(pNorm * 0.24 + warpImpulse * 0.12 + (isOmega ? 0.14 : 0), 0, 0.54);
    }

    smoothVelocity = lerp(smoothVelocity, targetVel, clamp(dtSec * 7));
    smoothFov = lerp(smoothFov, clamp(targetFov, 42, 122), clamp(dtSec * 7.5));
    if (Math.abs(camera.fov - smoothFov) > 0.03) {
      camera.fov = smoothFov;
      camera.updateProjectionMatrix();
    }

    const widthScale = clamp(viewWidth / 1240, 0.72, 1.06);
    monolithRoot.scale.setScalar(widthScale);
    monolithRoot.position.set(desktopShiftX, basePosY + 0.55, 0);
    chromeMat.emissiveIntensity = emissiveBoost;
    edgeMat.opacity = edgeAlpha;

    const lightAngle = t * 0.85 + wEnergy * 0.12;
    orbitLight.position.set(
      desktopShiftX + Math.cos(lightAngle) * 5,
      2 + Math.sin(lightAngle * 0.7) * 1.8,
      3.6,
    );

    captureSnapshot();
    const ghostDrive = clamp((smoothVelocity - 0.25) / 0.7, 0, 1.2);
    for (let g = 0; g < GHOST_LAGS.length; g++) {
      const lag = GHOST_LAGS[g];
      const ghost = ghostGroups[g];
      ghost.root.position.copy(monolithRoot.position);
      ghost.root.scale.copy(monolithRoot.scale);
      if (frameCount <= lag || ghostDrive <= 0.01) {
        ghostMats[g].opacity = 0;
        continue;
      }
      const past = snapshots[(snapshotWrite - 1 - lag + RING_SIZE * 2) % RING_SIZE];
      ghost.pivot.position.copy(past.pivotPos);
      ghost.pivot.position.z -= (g + 1) * (0.16 + Math.min(smoothVelocity, 5) * 0.18);
      ghost.pivot.quaternion.copy(past.pivotQuat);
      ghost.pivot.scale.copy(past.pivotScale).multiplyScalar(1 + (g + 1) * 0.02);
      for (let i = 0; i < logoParts.length; i++) {
        ghost.parts[i].position.copy(past.parts[i].pos);
        ghost.parts[i].quaternion.copy(past.parts[i].quat);
      }
      ghostMats[g].opacity = clamp(
        ghostDrive * (0.48 - g * 0.18) * (themeLight ? 0.65 : 1),
        0,
        0.72,
      );
    }

    const velocity = Math.min(smoothVelocity, 12);
    const streakLength = lerp(0.08, 10.5, clamp(velocity / 6.2));
    const streakSpeedValue = 3 + velocity * 38;
    for (let i = 0; i < STREAK_COUNT; i++) {
      let z = streakZ[i] + dtSec * streakSpeedValue * streakSpeed[i];
      if (z > 18) z -= 82;
      streakZ[i] = z;
      const k = i * 6;
      const x = streakX[i];
      const y = streakY[i];
      streakPositions[k] = x;
      streakPositions[k + 1] = y;
      streakPositions[k + 2] = z;
      streakPositions[k + 3] = x;
      streakPositions[k + 4] = y;
      streakPositions[k + 5] = z - streakLength * streakSpeed[i];
    }
    streakAttribute.needsUpdate = true;
    streakMat.opacity = reduced
      ? 0
      : clamp((themeLight ? 0.1 : 0.18) + smoothVelocity * 0.28, 0.1, 0.82);
    streakLines.visible = !reduced && streakMat.opacity > 0.02;

    tokenStreamGroup.position.copy(monolithRoot.position);
    tokenStreamGroup.scale.copy(monolithRoot.scale);
    tokenStreamGroup.rotation.z = pId >= 4 && !reduced ? nowMs * 0.0012 * (0.5 + pNorm) : 0;
    tokenPathMat.opacity = clamp(tokenAlpha * (themeLight ? 0.24 : 0.34));
    tokenPulseMat.opacity = clamp(tokenAlpha * 1.4, 0.2, 0.95);
    const tokenSpeed = 0.24 + Math.min(smoothVelocity, 7) * 0.45;
    for (let i = 0; i < tokenStreams.length; i++) {
      const stream = tokenStreams[i];
      const u = easeInOutCubic((t * tokenSpeed + stream.phase) % 1);
      stream.curve.getPoint(u, tmpVec);
      stream.bead.position.copy(tmpVec);
    }

    hexGateGroup.visible = hexAlpha > 0.01;
    if (hexGateGroup.visible) {
      const gateSpeed = 8 + Math.min(smoothVelocity, 11) * 24;
      for (let i = 0; i < hexGates.length; i++) {
        const gate = hexGates[i];
        gate.mesh.position.x = desktopShiftX;
        gate.mesh.position.y = basePosY;
        gate.mesh.position.z += dtSec * gateSpeed;
        if (gate.mesh.position.z > 10) gate.mesh.position.z -= 44;
        gate.mesh.rotation.z = t * (0.24 + pNorm * 1.4) * (i % 2 === 0 ? 1 : -1);
        gate.material.opacity =
          Math.sin(clamp((gate.mesh.position.z + 34) / 44) * Math.PI) * hexAlpha * (themeLight ? 0.26 : 0.45);
      }
    }

    const wormholeVisibility = clamp((wEnergy - 17.5) / 4.5, 0, 1);
    wormholeGroup.visible = wormholeVisibility > 0.01;
    if (wormholeGroup.visible) {
      const wormholeSpeed = 18 + Math.min(wEnergy - 17, 52) * 1.15;
      const bend = pId >= 10 ? 2.2 : 1;
      for (let i = 0; i < wormholeRings.length; i++) {
        const ring = wormholeRings[i];
        ring.mesh.position.z += dtSec * wormholeSpeed;
        if (ring.mesh.position.z > 12) ring.mesh.position.z -= 64;
        const nz = clamp((ring.mesh.position.z + 52) / 64);
        ring.mesh.position.x = desktopShiftX + Math.sin(nz * Math.PI * 1.6 + nowMs * 0.002) * bend * (1 - nz);
        ring.mesh.position.y =
          basePosY + Math.cos(nz * Math.PI * 1.4 + nowMs * 0.0018) * bend * 0.7 * (1 - nz);
        ring.mesh.scale.setScalar(0.5 + nz * 0.85);
        ring.material.opacity = Math.sin(nz * Math.PI) * wormholeVisibility * (themeLight ? 0.24 : 0.4);
      }
      wormholeFilamentMat.opacity = wormholeVisibility * (themeLight ? 0.16 : 0.26);
      for (let f = 0; f < wormholeFilaments.length; f++) {
        const filament = wormholeFilaments[f];
        const array = filament.attribute.array as Float32Array;
        const twist = filament.angle + nowMs * 0.0013 * (1 + pNorm * 0.5);
        for (let s = 0; s < WORMHOLE_STEPS; s++) {
          const nz = s / (WORMHOLE_STEPS - 1);
          const r = (0.5 + nz * 0.85) * 5.2;
          const cx = desktopShiftX + Math.sin(nz * Math.PI * 1.6 + nowMs * 0.002) * bend * (1 - nz);
          const cy = basePosY + Math.cos(nz * Math.PI * 1.4 + nowMs * 0.0018) * bend * 0.7 * (1 - nz);
          const a = twist + nz * 1.9;
          const index = s * 3;
          array[index] = cx + Math.cos(a) * r;
          array[index + 1] = cy + Math.sin(a) * r;
          array[index + 2] = lerp(-52, 12, nz);
        }
        filament.attribute.needsUpdate = true;
      }
    }

    const tesseractVisibility = clamp((wEnergy - 36) / 4, 0, 1);
    tesseractInner.lines.visible = tesseractVisibility > 0.01;
    const outerVisibility = clamp((wEnergy - 50.5) / 4, 0, 1);
    tesseractOuter.lines.visible = outerVisibility > 0.01;
    if (tesseractInner.lines.visible) {
      tessAngle += dtSec * (isOmega ? 1.1 : 1 + pNorm * 2.2);
      tessJump = lerp(tessJump, 0, clamp(dtSec * 6));
      const angle = tessAngle + tessJump;
      tesseractInner.lines.position.copy(monolithRoot.position);
      tesseractInner.material.opacity = tesseractVisibility * (themeLight ? 0.5 : 0.78);
      updateTesseract(
        tesseractInner,
        (3.3 + warpImpulse * 0.35) * widthScale,
        angle * 0.9,
        angle * 0.65,
        angle * 0.45,
        angle * 0.3,
      );
      if (tesseractOuter.lines.visible) {
        tesseractOuter.lines.position.copy(monolithRoot.position);
        tesseractOuter.material.opacity = outerVisibility * (themeLight ? 0.32 : 0.54);
        updateTesseract(
          tesseractOuter,
          (6 + (isOmega ? 1.4 : 0.6)) * widthScale,
          -angle * 0.55,
          angle * 0.8,
          -angle * 0.4,
          -angle * 0.25,
        );
      }
    }

    const lensingVisibility = clamp((wEnergy - 24.5) / 4, 0, 1);
    lensingGroup.visible = lensingVisibility > 0.01;
    if (lensingGroup.visible) {
      lensingGroup.position.copy(monolithRoot.position);
      lensingGroup.scale.copy(monolithRoot.scale);
      for (let i = 0; i < lensingRings.length; i++) {
        const ring = lensingRings[i];
        ring.mesh.rotation.x = Math.PI * 0.35 + Math.sin(nowMs * 0.002 + ring.index * 2) * 0.75;
        ring.mesh.rotation.y = nowMs * 0.0024 * (ring.index % 2 === 0 ? 1 : -1);
        ring.material.opacity = lensingVisibility * (0.48 - ring.index * 0.11);
      }
    }

    const infinityVisibility = clamp((wEnergy - 45.5) / 4, 0, 1);
    infinityGroup.visible = infinityVisibility > 0.01;
    if (infinityGroup.visible) {
      infinityGroup.position.copy(monolithRoot.position);
      infinityGroup.scale.copy(monolithRoot.scale);
      for (let i = 0; i < infinityEchoes.length; i++) {
        const echo = infinityEchoes[i];
        const pz = ((echo.index + nowMs * 0.002) % INFINITY_COUNT) / INFINITY_COUNT;
        echo.holder.position.z = -1.6 - Math.pow(pz, 1.3) * 26;
        echo.holder.scale.setScalar(1 + pz * 2.1);
        echo.holder.rotation.z = Math.sin(nowMs * 0.002 - pz * 4) * 0.4;
        echo.holder.rotation.y = monolithPivot.rotation.y * (1 - pz * 0.5);
        echo.material.opacity = Math.sin(pz * Math.PI) * infinityVisibility * 0.54;
      }
    }

    const shardVisibility = clamp((wEnergy - 28) / 4.5, 0, 1);
    shards.visible = shardVisibility > 0.01;
    if (shards.visible) {
      shardMat.opacity = shardVisibility * 0.84;
      const speedScale = isOmega ? 1.1 : 1 + pNorm * 1.3;
      for (let i = 0; i < SHARD_COUNT; i++) {
        const shard = timeShards[i];
        shard.angle += dtSec * shard.orbitSpeed * speedScale;
        shard.y += dtSec * shard.riseSpeed * speedScale;
        if (shard.y > 7) shard.y = -5.5;
        shard.rx += dtSec * shard.rotSpeed;
        shardDummy.position.set(
          desktopShiftX + Math.cos(shard.angle) * shard.radius,
          shard.y,
          shard.z,
        );
        shardDummy.rotation.set(shard.rx, shard.ry, 0);
        shardDummy.scale.set(shard.scale * 0.7, shard.scale * 1.6, shard.scale * 0.7);
        shardDummy.updateMatrix();
        shards.setMatrixAt(i, shardDummy.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < shockPool.length; i++) {
      const shock = shockPool[i];
      if (!shock.active) continue;
      shock.age += dtSec;
      const p = shock.age / shock.maxAge;
      if (p >= 1) {
        shock.active = false;
        shock.mesh.visible = false;
        continue;
      }
      shock.mesh.scale.setScalar(lerp(0.85, shock.maxScale, easeOutExpo(p)));
      shock.material.opacity = (1 - p) * 0.68 * shock.intensity;
    }
    for (let i = 0; i < hexShockPool.length; i++) {
      const shock = hexShockPool[i];
      if (!shock.active) continue;
      shock.age += dtSec;
      const p = shock.age / shock.maxAge;
      if (p >= 1) {
        shock.active = false;
        shock.mesh.visible = false;
        continue;
      }
      shock.mesh.scale.setScalar(lerp(0.9, shock.maxScale, easeOutExpo(p)));
      shock.mesh.rotation.z += dtSec * shock.spin;
      shock.material.opacity = (1 - p) * 0.7 * shock.intensity;
    }

    orbitalGroup.rotation.y = elapsed * 0.16;
    orbitalGroup.rotation.x = 0.32 + Math.sin(elapsed * 0.12) * 0.06;
    floorGroup.position.z = (elapsed * (0.7 + smoothVelocity * 5.5)) % 4;

    if (orbitEnabled) {
      orbitCurrent.yaw = lerp(orbitCurrent.yaw, orbitTarget.yaw, clamp(dtSec * 8));
      orbitCurrent.pitch = lerp(orbitCurrent.pitch, orbitTarget.pitch, clamp(dtSec * 8));
      const cp = Math.cos(orbitCurrent.pitch);
      camera.position.set(
        desktopShiftX + Math.sin(orbitCurrent.yaw) * cp * orbitCurrent.dist,
        Math.sin(orbitCurrent.pitch) * orbitCurrent.dist + basePosY,
        Math.cos(orbitCurrent.yaw) * cp * orbitCurrent.dist,
      );
      camera.lookAt(desktopShiftX, basePosY, 0);
    } else {
      pointerSmooth.x = lerp(pointerSmooth.x, pointerTarget.x * 0.45, clamp(dtSec * 4));
      pointerSmooth.y = lerp(pointerSmooth.y, pointerTarget.y * 0.28, clamp(dtSec * 4));
      camera.position.x = lerp(camera.position.x, camPosGoal.x + pointerSmooth.x, clamp(dtSec * 6.5));
      camera.position.y = lerp(camera.position.y, camPosGoal.y + pointerSmooth.y, clamp(dtSec * 6.5));
      camera.position.z = lerp(camera.position.z, camPosGoal.z, clamp(dtSec * 6.5));
      camera.lookAt(camLookGoal);
      camera.rotation.z += camRollGoal;
    }
  }

  function step(dt: number): void {
    elapsed += dt;
    if (!reduced) {
      const previous = currentTime;
      currentTime = (currentTime + dt) % DURATION;
      if (currentTime < previous) firedCues.clear();
    }
    updateScene(currentTime, dt);
    emit();
  }

  function frame(now: number): void {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min((now - lastFrameMs) / 1000, 0.05);
    lastFrameMs = now;
    if (dt <= 0) return;
    step(dt);
    renderer.render(scene, camera);
  }

  function startLoop(): void {
    if (running || disposed) return;
    running = true;
    lastFrameMs = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop(): void {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function syncLoop(): void {
    const shouldRun = !disposed && !userPaused && !reduced && !docHidden && !offscreen;
    if (shouldRun) startLoop();
    else stopLoop();
  }

  function renderStatic(): void {
    currentTime = STATIC_TIME;
    for (let i = 0; i < 80; i++) {
      elapsed += 1 / 60;
      updateScene(STATIC_TIME, 1 / 60);
    }
    renderer.render(scene, camera);
    emit(true);
  }

  function resize(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    viewWidth = width;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
    renderer.setSize(width, height, false);
  }

  function warp(): void {
    if (disposed) return;
    if (reduced) {
      emit(true);
      return;
    }
    warpClicks += 1;
    const nextIndex = Math.min(getWarpPhase(warpEnergy).id, WARP_PHASES.length - 1);
    warpEnergy = WARP_PHASES[nextIndex].min + 0.01;
    warpImpulse = 1;
    lastWarpAt = elapsed;
    const phase = getWarpPhase(warpEnergy);
    audio.click(warpClicks, phase.id);
    if (phase.id >= 14) tessJump += 0.4;
    if (phase.id > announcedPhase) {
      if (phase.milestone) audio.milestone(phase.id);
      announcedPhase = phase.id;
    }
    spawnShockwave(0.85 + Math.min(phase.id * 0.03, 0.6), phase.id >= 8);
    if (!running) {
      updateScene(currentTime, 0);
      renderer.render(scene, camera);
    }
    emit(true);
  }

  function reset(): void {
    if (disposed) return;
    warpClicks = 0;
    warpEnergy = 0;
    warpVisualEnergy = 0;
    warpImpulse = 0;
    currentPhaseId = 1;
    announcedPhase = 1;
    tessJump = 0;
    currentTime = 0;
    firedCues.clear();
    frameCount = 0;
    snapshotWrite = 0;
    userPaused = false;
    if (reduced) {
      renderStatic();
    } else {
      lastFrameMs = performance.now();
      updateScene(0, 0);
      renderer.render(scene, camera);
      syncLoop();
      emit(true);
    }
  }

  function setPaused(paused: boolean): void {
    userPaused = paused;
    if (!paused) lastFrameMs = performance.now();
    syncLoop();
    emit(true);
  }

  function setOrbit(enabled: boolean): void {
    orbitEnabled = enabled;
    dragging = false;
    if (enabled) {
      orbitTarget.yaw = 0.2;
      orbitTarget.pitch = 0.1;
      orbitCurrent.yaw = 0.2;
      orbitCurrent.pitch = 0.1;
    }
    if (!running) {
      updateScene(currentTime, 0);
      renderer.render(scene, camera);
    }
    emit(true);
  }

  function setSfx(enabled: boolean): void {
    audio.setEnabled(enabled);
    emit(true);
  }

  function onState(listener: (state: HeroState) => void): () => void {
    listeners.add(listener);
    listener(snapshot());
    return () => {
      listeners.delete(listener);
    };
  }

  function onPointerDown(event: PointerEvent): void {
    if (!orbitEnabled) return;
    dragging = true;
    previousPointer.x = event.clientX;
    previousPointer.y = event.clientY;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture can fail on some input devices
    }
  }

  function onPointerMove(event: PointerEvent): void {
    pointerTarget.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointerTarget.y = -(event.clientY / window.innerHeight) * 2 + 1;
    if (!dragging || !orbitEnabled) return;
    orbitTarget.yaw -= (event.clientX - previousPointer.x) * 0.0065;
    orbitTarget.pitch = clamp(
      orbitTarget.pitch + (event.clientY - previousPointer.y) * 0.005,
      -0.9,
      0.9,
    );
    previousPointer.x = event.clientX;
    previousPointer.y = event.clientY;
    if (!running) {
      updateScene(currentTime, 1 / 60);
      renderer.render(scene, camera);
    }
  }

  function onPointerUp(event: PointerEvent): void {
    if (!dragging) return;
    dragging = false;
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
      // capture may already be released
    }
  }

  function onVisibilityChange(): void {
    docHidden = document.hidden;
    if (!docHidden) lastFrameMs = performance.now();
    syncLoop();
  }

  function onMotionChange(event: MediaQueryListEvent): void {
    reduced = event.matches;
    if (reduced) {
      stopLoop();
      renderStatic();
    } else {
      lastFrameMs = performance.now();
      syncLoop();
      emit(true);
    }
  }

  function onWindowResize(): void {
    resize();
    if (!running) renderer.render(scene, camera);
  }

  function onContextLost(event: Event): void {
    event.preventDefault();
    stopLoop();
    options.onFailure?.();
  }

  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (!running) renderer.render(scene, camera);
  });
  resizeObserver.observe(canvas);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[entries.length - 1];
      offscreen = !entry.isIntersecting;
      if (!offscreen) lastFrameMs = performance.now();
      syncLoop();
    },
    { threshold: 0 },
  );
  intersectionObserver.observe(canvas);

  const themeObserver = new MutationObserver(() => {
    applyTheme(document.documentElement.getAttribute("data-scheme") !== "dark");
    if (!running) renderer.render(scene, camera);
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-scheme"],
  });

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("webglcontextlost", onContextLost);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  window.addEventListener("resize", onWindowResize);
  document.addEventListener("visibilitychange", onVisibilityChange);
  motionQuery.addEventListener("change", onMotionChange);

  applyTheme(themeLight, true);
  resize();
  if (reduced) {
    renderStatic();
  } else {
    updateScene(0, 0);
    renderer.render(scene, camera);
    syncLoop();
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    stopLoop();
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    window.removeEventListener("resize", onWindowResize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    motionQuery.removeEventListener("change", onMotionChange);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    themeObserver.disconnect();
    listeners.clear();
    audio.dispose();
    disposeScene(scene);
    scene.environment = null;
    if (envTarget) {
      envTarget.dispose();
      envTarget = null;
    }
    pmrem.dispose();
    renderer.dispose();
  }

  return {
    warp,
    reset,
    setPaused,
    setOrbit,
    setSfx,
    dispose,
    onState,
  };
}

interface WarpAudio {
  isEnabled(): boolean;
  setEnabled(enabled: boolean): void;
  click(clicks: number, phaseId: number): void;
  milestone(phaseId: number): void;
  updateHum(energy: number): void;
  dispose(): void;
}

function createWarpAudio(): WarpAudio {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let humOscillator: OscillatorNode | null = null;
  let humFilter: BiquadFilterNode | null = null;
  let humGain: GainNode | null = null;
  let enabled = false;
  let lastClickAt = 0;

  function ensure(): boolean {
    if (!enabled) return false;
    try {
      if (!context) {
        const AudioCtor = window.AudioContext;
        if (!AudioCtor) return false;
        context = new AudioCtor();
        master = context.createGain();
        master.gain.value = 0.32;
        master.connect(context.destination);

        humFilter = context.createBiquadFilter();
        humFilter.type = "bandpass";
        humFilter.frequency.value = 120;
        humFilter.Q.value = 2.6;

        humGain = context.createGain();
        humGain.gain.value = 0.0001;

        humOscillator = context.createOscillator();
        humOscillator.type = "sawtooth";
        humOscillator.frequency.value = 52;
        humOscillator.connect(humFilter);
        humFilter.connect(humGain);
        humGain.connect(master);
        humOscillator.start();
      }
      if (context.state === "suspended") {
        context.resume().catch(() => {
          // resume can reject when the gesture is not trusted
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  function click(clicks: number, phaseId: number): void {
    const now = performance.now();
    if (now - lastClickAt < 40 || !ensure() || !context || !master) return;
    lastClickAt = now;
    try {
      const at = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(110 + Math.min(phaseId * 7, 130), at);
      osc.frequency.exponentialRampToValueAtTime(36, at + 0.13);
      gain.gain.setValueAtTime(0.3, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
      osc.connect(gain);
      gain.connect(master);
      osc.start(at);
      osc.stop(at + 0.18);

      const pitch = 261.63 * Math.pow(2, ((clicks * 0.85) % 12) / 12);
      const ping = context.createOscillator();
      const pingGain = context.createGain();
      ping.type = "triangle";
      ping.frequency.setValueAtTime(pitch, at);
      ping.frequency.exponentialRampToValueAtTime(pitch * 1.04, at + 0.16);
      pingGain.gain.setValueAtTime(0.09, at);
      pingGain.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
      ping.connect(pingGain);
      pingGain.connect(master);
      ping.start(at);
      ping.stop(at + 0.24);
    } catch {
      // audio scheduling is optional
    }
  }

  function milestone(phaseId: number): void {
    if (!ensure() || !context || !master) return;
    try {
      const at = context.currentTime;
      const notes = phaseId >= 20 ? [523.25, 622.25, 783.99, 1046.5] : [392, 523.25, 783.99];
      for (let i = 0; i < notes.length; i++) {
        const offset = at + i * 0.045;
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(notes[i], offset);
        gain.gain.setValueAtTime(0.08, offset);
        gain.gain.exponentialRampToValueAtTime(0.0008, offset + 0.9);
        osc.connect(gain);
        gain.connect(master);
        osc.start(offset);
        osc.stop(offset + 0.95);
      }
    } catch {
      // audio scheduling is optional
    }
  }

  function updateHum(energy: number): void {
    if (!context || !enabled || !humOscillator || !humFilter || !humGain) return;
    const at = context.currentTime;
    const norm = clamp(energy / MAX_PHASE_ENERGY, 0, 1.3);
    humOscillator.frequency.setTargetAtTime(48 + norm * 210, at, 0.09);
    humFilter.frequency.setTargetAtTime(120 + norm * 1400, at, 0.1);
    humGain.gain.setTargetAtTime(energy > 0.3 ? clamp(norm * 0.1, 0, 0.12) : 0.0001, at, 0.1);
  }

  function setEnabled(next: boolean): void {
    enabled = next;
    if (next) ensure();
    if (master && context) {
      master.gain.setTargetAtTime(next ? 0.32 : 0.0001, context.currentTime, 0.05);
    }
  }

  function dispose(): void {
    try {
      if (humOscillator) humOscillator.stop();
    } catch {
      // oscillator may already be stopped
    }
    try {
      if (context) void context.close();
    } catch {
      // closing an already closed context is harmless
    }
    humOscillator = null;
    humFilter = null;
    humGain = null;
    master = null;
    context = null;
    enabled = false;
  }

  return {
    isEnabled: () => enabled,
    setEnabled,
    click,
    milestone,
    updateHum,
    dispose,
  };
}
