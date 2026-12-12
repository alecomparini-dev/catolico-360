import { DEFAULT_VELARIO_BOX_DIMENSIONS } from '@domain/entities/InteractiveObject';
import type {
  BoxObjectGeometry,
  CylinderObjectGeometry,
  FaceAxis,
  FaceSign,
  PrismObjectGeometry,
  SceneObjectConfig,
  SceneObjectGeometry,
  SceneObjectTransform,
  SilhouetteAnchorMode,
  SilhouetteExtrudeMode,
  SilhouetteObjectGeometry,
  SphereObjectGeometry,
  WallObjectGeometry,
  WedgeObjectGeometry,
} from '@domain/entities/OccluderBlock';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import type { Vector3D } from '@domain/value-objects/Vector3D';

export type PrimitiveKind = 'box' | 'cylinder' | 'sphere' | 'wedge';

export interface SilhouettePlaneFrame {
  readonly planePoint: Vector3D;
  readonly planeNormal: Vector3D;
  readonly xAxis: Vector3D;
  readonly yAxis: Vector3D;
  readonly zAxis: Vector3D;
  readonly planeConstant: number;
}

export interface FourPointSilhouetteBaseMetrics {
  readonly orderedPoints: readonly Vector3D[];
  readonly frontNormal: Vector3D;
  readonly frontCenter: Vector3D;
  readonly basePerpDist: number;
  readonly thickness: number;
  readonly width: number;
}

export interface SceneObjectPatch {
  readonly name?: string;
  readonly occlude?: boolean;
  readonly collide?: boolean;
  readonly clearanceScale?: number;
  readonly visible?: boolean;
  readonly locked?: boolean;
  readonly transform?: Partial<{
    position: Partial<Vector3D>;
    rotation: Partial<SceneObjectTransform['rotation']>;
    scale: Partial<Vector3D>;
    pivot: SceneObjectTransform['pivot'];
  }>;
  readonly geometry?: Partial<SceneObjectGeometry>;
}

const DEG_TO_RAD = Math.PI / 180;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round(value: number, decimals = 3): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function dot3(a: Vector3D, b: Vector3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross3(a: Vector3D, b: Vector3D): Vector3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize3(v: Vector3D, fallback: Vector3D = { x: 0, y: 0, z: -1 }): Vector3D {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len <= 1e-8) return { ...fallback };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function rotateAroundAxis(v: Vector3D, axis: Vector3D, angleRad: number): Vector3D {
  const k = normalize3(axis, { x: 0, y: 1, z: 0 });
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const kv = cross3(k, v);
  const kDotV = dot3(k, v);
  return {
    x: v.x * cosA + kv.x * sinA + k.x * kDotV * (1 - cosA),
    y: v.y * cosA + kv.y * sinA + k.y * kDotV * (1 - cosA),
    z: v.z * cosA + kv.z * sinA + k.z * kDotV * (1 - cosA),
  };
}

/**
 * Rotates a local vector by YXZ Euler angles (matching Three.js Euler order 'YXZ':
 * yaw around Y, pitch around X, roll around Z).
 */
export function rotateLocalVectorByEuler(v: Vector3D, rotation: SceneObjectTransform['rotation']): Vector3D {
  const yaw = rotation.yaw * DEG_TO_RAD;
  const pitch = rotation.pitch * DEG_TO_RAD;
  const roll = rotation.roll * DEG_TO_RAD;

  // Apply Z (roll) -> X (pitch) -> Y (yaw) for intrinsic YXZ order
  const cosZ = Math.cos(roll);
  const sinZ = Math.sin(roll);
  const x1 = v.x * cosZ - v.y * sinZ;
  const y1 = v.x * sinZ + v.y * cosZ;
  const z1 = v.z;

  const cosX = Math.cos(pitch);
  const sinX = Math.sin(pitch);
  const x2 = x1;
  const y2 = y1 * cosX - z1 * sinX;
  const z2 = y1 * sinX + z1 * cosX;

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  return {
    x: x2 * cosY + z2 * sinY,
    y: y2,
    z: -x2 * sinY + z2 * cosY,
  };
}

export function generateNextObjectId(objects: readonly SceneObjectConfig[]): string {
  const used = new Set(objects.map((o) => o.id));
  let idx = objects.length + 1;
  while (used.has(`object-${idx}`)) {
    idx += 1;
  }
  return `object-${idx}`;
}

export function defaultNameForKind(kind: SceneObjectGeometry['kind'], count: number): string {
  const labels: Record<SceneObjectGeometry['kind'], string> = {
    box: 'Caixa',
    cylinder: 'Cilindro',
    sphere: 'Esfera',
    wedge: 'Rampa',
    wall: 'Parede',
    prism: 'Bloco',
    silhouette: 'Silhueta',
  };
  return `${labels[kind]} ${count}`;
}

/**
 * Orders 4 floor points into a clean non-crossing quad around their XZ centroid,
 * selects the edge most facing the camera origin (0,0,0) so the projection plane is never grazing,
 * and computes exact front plane position, perpendicular distance, depth (thickness), and width.
 */
export function computeFourPointBaseMetrics(
  anchorPoints: readonly Vector3D[],
): FourPointSilhouetteBaseMetrics {
  const pts = anchorPoints.slice(0, 4);
  const count = pts.length;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cy += p.y;
    cz += p.z;
  }
  cx /= count;
  cy /= count;
  cz /= count;

  const orderedPoints = pts
    .slice()
    .sort((a, b) => Math.atan2(a.z - cz, a.x - cx) - Math.atan2(b.z - cz, b.x - cx))
    .map((p) => ({ x: round(p.x), y: round(p.y), z: round(p.z) }));

  const toCam = normalize3({ x: -cx, y: 0, z: -cz }, { x: 0, y: 0, z: 1 });

  let bestNormal: Vector3D | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < orderedPoints.length; i++) {
    const p1 = orderedPoints[i];
    const p2 = orderedPoints[(i + 1) % orderedPoints.length];
    const ex = p2.x - p1.x;
    const ez = p2.z - p1.z;
    const len = Math.hypot(ex, ez);
    if (len <= 1e-4) continue;

    let nx = -ez / len;
    let nz = ex / len;
    const midX = (p1.x + p2.x) * 0.5 - cx;
    const midZ = (p1.z + p2.z) * 0.5 - cz;
    // Ensure edge normal points outward from the quad centroid
    if (midX * nx + midZ * nz < 0) {
      nx = -nx;
      nz = -nz;
    }

    const score = nx * toCam.x + nz * toCam.z;
    if (score > bestScore) {
      bestScore = score;
      bestNormal = { x: nx, y: 0, z: nz };
    }
  }

  let frontNormal: Vector3D = bestNormal ?? toCam;
  if (cx * frontNormal.x + cz * frontNormal.z > 0) {
    frontNormal = { x: -frontNormal.x, y: 0, z: -frontNormal.z };
  }

  let sFront = -Infinity;
  let sBack = Infinity;
  const xAxis = normalize3(cross3({ x: 0, y: 1, z: 0 }, frontNormal), { x: 1, y: 0, z: 0 });
  let minX = Infinity;
  let maxX = -Infinity;

  for (const p of orderedPoints) {
    const s = p.x * frontNormal.x + p.z * frontNormal.z;
    if (s > sFront) sFront = s;
    if (s < sBack) sBack = s;
    const u = (p.x - cx) * xAxis.x + (p.z - cz) * xAxis.z;
    if (u < minX) minX = u;
    if (u > maxX) maxX = u;
  }

  const sCenter = cx * frontNormal.x + cz * frontNormal.z;
  const deltaFront = sFront - sCenter;
  const frontCenter: Vector3D = {
    x: round(cx + frontNormal.x * deltaFront),
    y: round(cy),
    z: round(cz + frontNormal.z * deltaFront),
  };

  const basePerpDist = Math.max(15, round(-sFront, 3));
  const thickness = clamp(round(Math.max(2, sFront - sBack), 1), 2, 1200);
  const width = Math.max(2, round(maxX - minX, 1));

  return {
    orderedPoints,
    frontNormal,
    frontCenter,
    basePerpDist,
    thickness,
    width,
  };
}

/**
 * Computes the exact 3D projection plane frame for a SilhouetteObjectGeometry.
 * - 'four-point-floor': vertical plane on the camera-facing front edge of the 4-point floor base,
 *   with depth/thickness spanning from front to back of the base.
 * - 'two-point-floor': vertical plane passing exactly through anchorA (near) and anchorB (far),
 *   facing the camera origin, with optional fine yawDeg/pitchDeg/distance offset adjustments.
 * - 'single-point': plane facing the camera origin passing through anchorA.
 * - 'free': plane perpendicular to average silhouette ray at `distance`, rotated by yawDeg/pitchDeg.
 */
export function computeSilhouettePlaneFrame(geom: SilhouetteObjectGeometry): SilhouettePlaneFrame {
  const worldUp: Vector3D = { x: 0, y: 1, z: 0 };

  if (
    geom.anchorMode === 'four-point-floor' &&
    Array.isArray(geom.anchorPoints) &&
    geom.anchorPoints.length >= 4
  ) {
    const metrics = computeFourPointBaseMetrics(geom.anchorPoints);
    const baseNormal = metrics.frontNormal;

    let planeNormal = rotateAroundAxis(baseNormal, worldUp, geom.yawDeg * DEG_TO_RAD);
    planeNormal = normalize3(planeNormal, baseNormal);

    const pitchAxis = normalize3(cross3(worldUp, planeNormal), { x: 1, y: 0, z: 0 });
    planeNormal = normalize3(
      rotateAroundAxis(planeNormal, pitchAxis, geom.pitchDeg * DEG_TO_RAD),
      planeNormal,
    );

    const offsetAlongDepth = geom.distance - metrics.basePerpDist;
    const planePoint: Vector3D = {
      x: metrics.frontCenter.x - baseNormal.x * offsetAlongDepth,
      y: metrics.frontCenter.y,
      z: metrics.frontCenter.z - baseNormal.z * offsetAlongDepth,
    };

    const zAxis = planeNormal;
    const xAxis = normalize3(cross3(worldUp, zAxis), { x: 1, y: 0, z: 0 });
    const yAxis = normalize3(cross3(zAxis, xAxis), worldUp);
    const planeConstant = dot3(planePoint, zAxis);

    return { planePoint, planeNormal: zAxis, xAxis, yAxis, zAxis, planeConstant };
  }

  if (geom.anchorMode === 'two-point-floor' && geom.anchorA && geom.anchorB) {
    const mid: Vector3D = {
      x: (geom.anchorA.x + geom.anchorB.x) * 0.5,
      y: (geom.anchorA.y + geom.anchorB.y) * 0.5,
      z: (geom.anchorA.z + geom.anchorB.z) * 0.5,
    };

    const segX = geom.anchorB.x - geom.anchorA.x;
    const segZ = geom.anchorB.z - geom.anchorA.z;
    const segLen = Math.hypot(segX, segZ);

    let baseNormal: Vector3D;
    if (segLen > 1e-4) {
      const tx = segX / segLen;
      const tz = segZ / segLen;
      baseNormal = { x: -tz, y: 0, z: tx };
      // Ensure normal faces camera origin (0,0,0): dot(mid, normal) <= 0
      if (dot3(mid, baseNormal) > 0) {
        baseNormal = { x: -baseNormal.x, y: 0, z: -baseNormal.z };
      }
    } else {
      const h = normalize3({ x: mid.x, y: 0, z: mid.z }, { x: 0, y: 0, z: -1 });
      baseNormal = { x: -h.x, y: 0, z: -h.z };
    }

    let planeNormal = rotateAroundAxis(baseNormal, worldUp, geom.yawDeg * DEG_TO_RAD);
    planeNormal = normalize3(planeNormal, baseNormal);

    const pitchAxis = normalize3(cross3(worldUp, planeNormal), { x: 1, y: 0, z: 0 });
    planeNormal = normalize3(
      rotateAroundAxis(planeNormal, pitchAxis, geom.pitchDeg * DEG_TO_RAD),
      planeNormal,
    );

    // Base perpendicular distance from camera origin to the A-B plane
    const basePerpDist = Math.max(15, -dot3(mid, baseNormal));
    const offsetAlongDepth = geom.distance - basePerpDist;
    const planePoint: Vector3D = {
      x: mid.x - baseNormal.x * offsetAlongDepth,
      y: mid.y,
      z: mid.z - baseNormal.z * offsetAlongDepth,
    };

    const zAxis = planeNormal;
    const xAxis = normalize3(cross3(worldUp, zAxis), { x: 1, y: 0, z: 0 });
    const yAxis = normalize3(cross3(zAxis, xAxis), worldUp);
    const planeConstant = dot3(planePoint, zAxis);

    return { planePoint, planeNormal: zAxis, xAxis, yAxis, zAxis, planeConstant };
  }

  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  for (const d of geom.dirs) {
    sumX += d.x;
    sumY += d.y;
    sumZ += d.z;
  }
  const centerDir = normalize3({ x: sumX, y: sumY, z: sumZ }, { x: 0, y: 0, z: -1 });

  let refHoriz: Vector3D;
  let planePoint: Vector3D;
  if (geom.anchorMode === 'single-point' && geom.anchorA) {
    refHoriz = normalize3({ x: geom.anchorA.x, y: 0, z: geom.anchorA.z }, { x: 0, y: 0, z: -1 });
    const anchorDist = Math.max(15, Math.hypot(geom.anchorA.x, geom.anchorA.z));
    const effDist = geom.distance > 0 ? geom.distance : anchorDist;
    planePoint = {
      x: refHoriz.x * effDist,
      y: geom.anchorA.y,
      z: refHoriz.z * effDist,
    };
  } else {
    refHoriz = normalize3({ x: centerDir.x, y: 0, z: centerDir.z }, { x: 0, y: 0, z: -1 });
    planePoint = {
      x: centerDir.x * geom.distance,
      y: centerDir.y * geom.distance,
      z: centerDir.z * geom.distance,
    };
  }

  let planeNormal: Vector3D = { x: -refHoriz.x, y: 0, z: -refHoriz.z };
  planeNormal = normalize3(rotateAroundAxis(planeNormal, worldUp, geom.yawDeg * DEG_TO_RAD), planeNormal);
  const pitchAxis = normalize3(cross3(worldUp, planeNormal), { x: 1, y: 0, z: 0 });
  planeNormal = normalize3(
    rotateAroundAxis(planeNormal, pitchAxis, geom.pitchDeg * DEG_TO_RAD),
    planeNormal,
  );

  const zAxis = planeNormal;
  const xAxis = normalize3(cross3(worldUp, zAxis), { x: 1, y: 0, z: 0 });
  const yAxis = normalize3(cross3(zAxis, xAxis), worldUp);
  const planeConstant = dot3(planePoint, zAxis);

  return { planePoint, planeNormal: zAxis, xAxis, yAxis, zAxis, planeConstant };
}

export function projectRayToSilhouettePlane(
  dir: Vector3D,
  frame: SilhouettePlaneFrame,
): Vector3D {
  const u = normalize3(dir);
  let denom = dot3(u, frame.planeNormal);
  if (denom > -0.05) denom = -0.05;
  const t = Math.max(10, Math.min(2500, frame.planeConstant / denom));
  return { x: u.x * t, y: u.y * t, z: u.z * t };
}

export function computeTwoPointPlaneBaseDistance(anchorA: Vector3D, anchorB: Vector3D): number {
  const mid: Vector3D = {
    x: (anchorA.x + anchorB.x) * 0.5,
    y: (anchorA.y + anchorB.y) * 0.5,
    z: (anchorA.z + anchorB.z) * 0.5,
  };
  const segX = anchorB.x - anchorA.x;
  const segZ = anchorB.z - anchorA.z;
  const segLen = Math.hypot(segX, segZ);
  if (segLen <= 1e-4) {
    return Math.max(15, Math.hypot(mid.x, mid.z));
  }
  let nx = -segZ / segLen;
  let nz = segX / segLen;
  if (mid.x * nx + mid.z * nz > 0) {
    nx = -nx;
    nz = -nz;
  }
  return Math.max(15, round(-(mid.x * nx + mid.z * nz), 3));
}

export function createPrimitiveObject(
  objects: readonly SceneObjectConfig[],
  kind: PrimitiveKind,
  floorPoint: Vector3D,
  name?: string,
): SceneObjectConfig {
  const id = generateNextObjectId(objects);
  const label = name?.trim() || defaultNameForKind(kind, objects.length + 1);

  // Face the camera horizontally so local Z aligns nicely with camera sightline
  const yawRad = Math.atan2(floorPoint.x, floorPoint.z);
  const yawDeg = round(yawRad / DEG_TO_RAD, 1);

  let geometry: BoxObjectGeometry | CylinderObjectGeometry | SphereObjectGeometry | WedgeObjectGeometry;
  switch (kind) {
    case 'box':
      geometry = { kind: 'box', width: 80, height: 120, depth: 80 };
      break;
    case 'cylinder':
      geometry = { kind: 'cylinder', radiusTop: 28, radiusBottom: 28, height: 180, radialSegments: 24 };
      break;
    case 'sphere':
      geometry = { kind: 'sphere', radius: 42 };
      break;
    case 'wedge':
      geometry = { kind: 'wedge', width: 90, height: 90, depth: 120 };
      break;
  }

  return {
    id,
    name: label,
    type: 'object',
    occlude: true,
    collide: true,
    clearanceScale: 1,
    visible: true,
    locked: false,
    transform: {
      position: { x: round(floorPoint.x), y: round(floorPoint.y), z: round(floorPoint.z) },
      rotation: { yaw: yawDeg, pitch: 0, roll: 0 },
      scale: { x: 1, y: 1, z: 1 },
      pivot: 'bottom',
    },
    geometry,
  };
}

export function createVelarioSceneObject(
  objects: readonly SceneObjectConfig[],
  floorPoint: Vector3D,
  name?: string,
): SceneObjectConfig {
  const id = generateNextObjectId(objects);
  const velarioCount = objects.filter((o) => o.name.toLowerCase().includes('velário')).length + 1;
  const label =
    name?.trim() || (velarioCount === 1 ? 'Velário Digital' : `Velário Digital ${velarioCount}`);

  const yawRad = Math.atan2(floorPoint.x, floorPoint.z);
  const yawDeg = round(yawRad / DEG_TO_RAD, 1);

  return {
    id,
    name: label,
    type: 'object',
    occlude: false,
    collide: true,
    clearanceScale: 1,
    visible: true,
    locked: false,
    transform: {
      position: { x: round(floorPoint.x), y: round(floorPoint.y), z: round(floorPoint.z) },
      rotation: { yaw: yawDeg, pitch: 0, roll: 0 },
      scale: { x: 1, y: 1, z: 1 },
      pivot: 'bottom',
    },
    geometry: {
      kind: 'box',
      width: DEFAULT_VELARIO_BOX_DIMENSIONS.width,
      height: DEFAULT_VELARIO_BOX_DIMENSIONS.height,
      depth: DEFAULT_VELARIO_BOX_DIMENSIONS.depth,
    },
  };
}

export function createWallObject(
  objects: readonly SceneObjectConfig[],
  floorPoints: readonly Vector3D[],
  options?: { height?: number; thickness?: number; name?: string },
): SceneObjectConfig | null {
  if (floorPoints.length < 2) return null;

  let cx = 0;
  let cz = 0;
  for (const p of floorPoints) {
    cx += p.x;
    cz += p.z;
  }
  cx /= floorPoints.length;
  cz /= floorPoints.length;

  const localPoints: Vector2D[] = floorPoints.map((p) => ({
    x: round(p.x - cx),
    z: round(p.z - cz),
  }));

  const geometry: WallObjectGeometry = {
    kind: 'wall',
    points: localPoints,
    height: clamp(options?.height ?? 105, 2, 3000),
    thickness: clamp(options?.thickness ?? 18, 2, 500),
    baseOffset: 0,
  };

  return {
    id: generateNextObjectId(objects),
    name: options?.name?.trim() || defaultNameForKind('wall', objects.length + 1),
    type: 'object',
    occlude: true,
    collide: true,
    clearanceScale: 1,
    visible: true,
    locked: false,
    transform: {
      position: { x: round(cx), y: round(floorPoints[0].y), z: round(cz) },
      rotation: { yaw: 0, pitch: 0, roll: 0 },
      scale: { x: 1, y: 1, z: 1 },
      pivot: 'bottom',
    },
    geometry,
  };
}

export function createPrismObject(
  objects: readonly SceneObjectConfig[],
  floorPoints: readonly Vector3D[],
  options?: { height?: number; name?: string },
): SceneObjectConfig | null {
  if (floorPoints.length < 3) return null;

  let cx = 0;
  let cz = 0;
  for (const p of floorPoints) {
    cx += p.x;
    cz += p.z;
  }
  cx /= floorPoints.length;
  cz /= floorPoints.length;

  const localPoints: Vector2D[] = floorPoints.map((p) => ({
    x: round(p.x - cx),
    z: round(p.z - cz),
  }));

  const geometry: PrismObjectGeometry = {
    kind: 'prism',
    points: localPoints,
    height: clamp(options?.height ?? 120, 2, 3000),
    baseOffset: 0,
  };

  return {
    id: generateNextObjectId(objects),
    name: options?.name?.trim() || defaultNameForKind('prism', objects.length + 1),
    type: 'object',
    occlude: true,
    collide: true,
    clearanceScale: 1,
    visible: true,
    locked: false,
    transform: {
      position: { x: round(cx), y: round(floorPoints[0].y), z: round(cz) },
      rotation: { yaw: 0, pitch: 0, roll: 0 },
      scale: { x: 1, y: 1, z: 1 },
      pivot: 'bottom',
    },
    geometry,
  };
}

export function createSilhouetteObject(
  objects: readonly SceneObjectConfig[],
  dirs: readonly Vector3D[],
  options?: {
    anchorMode?: SilhouetteAnchorMode;
    anchorA?: Vector3D;
    anchorB?: Vector3D;
    anchorPoints?: readonly Vector3D[];
    distance?: number;
    thickness?: number;
    extrudeMode?: SilhouetteExtrudeMode;
    name?: string;
  },
): SceneObjectConfig | null {
  if (dirs.length < 3) return null;

  const anchorMode: SilhouetteAnchorMode = options?.anchorMode ?? 'free';
  let distance = options?.distance ?? 180;
  let thickness = options?.thickness ?? 14;
  let orderedAnchorPoints: readonly Vector3D[] | undefined;

  if (
    anchorMode === 'four-point-floor' &&
    Array.isArray(options?.anchorPoints) &&
    options.anchorPoints.length >= 4
  ) {
    const metrics = computeFourPointBaseMetrics(options.anchorPoints);
    orderedAnchorPoints = metrics.orderedPoints;
    distance = metrics.basePerpDist;
    thickness = metrics.thickness;
  } else if (anchorMode === 'two-point-floor' && options?.anchorA && options?.anchorB) {
    distance = computeTwoPointPlaneBaseDistance(options.anchorA, options.anchorB);
  } else if (anchorMode === 'single-point' && options?.anchorA) {
    distance = Math.max(15, Math.round(Math.hypot(options.anchorA.x, options.anchorA.z)));
  }

  const geometry: SilhouetteObjectGeometry = {
    kind: 'silhouette',
    anchorMode,
    anchorA: options?.anchorA ? { ...options.anchorA } : undefined,
    anchorB: options?.anchorB ? { ...options.anchorB } : undefined,
    anchorPoints: orderedAnchorPoints,
    dirs: dirs.map((d) => normalize3(d)),
    holes: [],
    distance: clamp(distance, 15, 2500),
    thickness: clamp(thickness, 0, 1200),
    extrudeMode: options?.extrudeMode ?? 'back',
    lockToPhoto: true,
    yawDeg: 0,
    pitchDeg: 0,
  };

  return {
    id: generateNextObjectId(objects),
    name: options?.name?.trim() || defaultNameForKind('silhouette', objects.length + 1),
    type: 'object',
    occlude: true,
    collide: true,
    clearanceScale: 1,
    visible: true,
    locked: false,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { yaw: 0, pitch: 0, roll: 0 },
      scale: { x: 1, y: 1, z: 1 },
      pivot: 'front',
    },
    geometry,
  };
}

export function updateSceneObject(
  objects: readonly SceneObjectConfig[],
  index: number,
  patch: SceneObjectPatch,
): SceneObjectConfig[] | null {
  if (index < 0 || index >= objects.length) return null;
  const current = objects[index];

  let nextTransform: SceneObjectTransform = current.transform;
  if (patch.transform) {
    nextTransform = {
      position: patch.transform.position
        ? {
            x: patch.transform.position.x ?? current.transform.position.x,
            y: patch.transform.position.y ?? current.transform.position.y,
            z: patch.transform.position.z ?? current.transform.position.z,
          }
        : current.transform.position,
      rotation: patch.transform.rotation
        ? {
            yaw: clamp(patch.transform.rotation.yaw ?? current.transform.rotation.yaw, -180, 180),
            pitch: clamp(patch.transform.rotation.pitch ?? current.transform.rotation.pitch, -180, 180),
            roll: clamp(patch.transform.rotation.roll ?? current.transform.rotation.roll, -180, 180),
          }
        : current.transform.rotation,
      scale: patch.transform.scale
        ? {
            x: clamp(patch.transform.scale.x ?? current.transform.scale.x, 0.05, 50),
            y: clamp(patch.transform.scale.y ?? current.transform.scale.y, 0.05, 50),
            z: clamp(patch.transform.scale.z ?? current.transform.scale.z, 0.05, 50),
          }
        : current.transform.scale,
      pivot: patch.transform.pivot ?? current.transform.pivot,
    };
  }

  let nextGeometry: SceneObjectGeometry = current.geometry;
  if (patch.geometry) {
    nextGeometry = {
      ...current.geometry,
      ...patch.geometry,
      kind: current.geometry.kind,
    } as SceneObjectGeometry;

    // When switching a silhouette from lockToPhoto=true to false, initialize transform.position
    // to the silhouette plane center so the 3D gizmo attaches seamlessly with zero jump.
    if (
      current.geometry.kind === 'silhouette' &&
      nextGeometry.kind === 'silhouette' &&
      current.geometry.lockToPhoto &&
      !nextGeometry.lockToPhoto &&
      !patch.transform?.position
    ) {
      const frame = computeSilhouettePlaneFrame(current.geometry);
      nextTransform = {
        ...nextTransform,
        position: {
          x: round(frame.planePoint.x),
          y: round(frame.planePoint.y),
          z: round(frame.planePoint.z),
        },
        rotation: { yaw: 0, pitch: 0, roll: 0 },
        scale: { x: 1, y: 1, z: 1 },
      };
    }

    // When re-locking a silhouette to photo, reset rigid world transform back to origin.
    if (
      current.geometry.kind === 'silhouette' &&
      nextGeometry.kind === 'silhouette' &&
      !current.geometry.lockToPhoto &&
      nextGeometry.lockToPhoto &&
      !patch.transform?.position
    ) {
      nextTransform = {
        ...nextTransform,
        position: { x: 0, y: 0, z: 0 },
        rotation: { yaw: 0, pitch: 0, roll: 0 },
        scale: { x: 1, y: 1, z: 1 },
      };
    }
  }

  const updated: SceneObjectConfig = {
    ...current,
    name: patch.name !== undefined ? patch.name : current.name,
    occlude: patch.occlude !== undefined ? patch.occlude : current.occlude,
    collide: patch.collide !== undefined ? patch.collide : current.collide,
    clearanceScale:
      patch.clearanceScale !== undefined
        ? clamp(patch.clearanceScale, 0.1, 3)
        : current.clearanceScale,
    visible: patch.visible !== undefined ? patch.visible : current.visible,
    locked: patch.locked !== undefined ? patch.locked : current.locked,
    transform: nextTransform,
    geometry: nextGeometry,
  };

  const next = objects.slice();
  next[index] = updated;
  return next;
}

export function duplicateSceneObject(
  objects: readonly SceneObjectConfig[],
  index: number,
  lateralOffset = 35,
): { objects: SceneObjectConfig[]; createdIndex: number } | null {
  if (index < 0 || index >= objects.length) return null;
  const source = objects[index];
  const copyId = generateNextObjectId(objects);
  const copyName = `${source.name} (Cópia)`;

  // If duplicating a photo-locked silhouette, unlock it so the duplicate can be placed freely!
  let copyGeometry: SceneObjectGeometry = structuredClone(source.geometry);
  let copyTransform: SceneObjectTransform = structuredClone(source.transform);

  if (copyGeometry.kind === 'silhouette' && copyGeometry.lockToPhoto) {
    const frame = computeSilhouettePlaneFrame(copyGeometry);
    copyGeometry = { ...copyGeometry, lockToPhoto: false };
    copyTransform = {
      ...copyTransform,
      position: {
        x: round(frame.planePoint.x + frame.xAxis.x * lateralOffset),
        y: round(frame.planePoint.y),
        z: round(frame.planePoint.z + frame.xAxis.z * lateralOffset),
      },
      rotation: { yaw: 0, pitch: 0, roll: 0 },
      scale: { x: 1, y: 1, z: 1 },
    };
  } else {
    copyTransform = {
      ...copyTransform,
      position: {
        x: round(copyTransform.position.x + lateralOffset),
        y: copyTransform.position.y,
        z: round(copyTransform.position.z + lateralOffset * 0.35),
      },
    };
  }

  const copy: SceneObjectConfig = {
    ...source,
    id: copyId,
    name: copyName,
    locked: false,
    visible: true,
    transform: copyTransform,
    geometry: copyGeometry,
  };

  const next = [...objects, copy];
  return { objects: next, createdIndex: next.length - 1 };
}

export function removeSceneObject(
  objects: readonly SceneObjectConfig[],
  index: number,
): SceneObjectConfig[] | null {
  if (index < 0 || index >= objects.length) return null;
  return objects.filter((_, i) => i !== index);
}

export function getObjectBaseHalfHeight(obj: SceneObjectConfig): number {
  const sy = obj.transform.scale.y;
  switch (obj.geometry.kind) {
    case 'box':
    case 'wedge':
      return obj.transform.pivot === 'center' ? (obj.geometry.height * sy) * 0.5 : 0;
    case 'cylinder':
      return obj.transform.pivot === 'center' ? (obj.geometry.height * sy) * 0.5 : 0;
    case 'sphere':
      return obj.transform.pivot === 'center' ? obj.geometry.radius * sy : 0;
    case 'wall':
    case 'prism':
      return obj.transform.pivot === 'center' ? (obj.geometry.height * sy) * 0.5 : 0;
    case 'silhouette':
      return 0;
  }
}

export function snapSceneObjectToFloor(
  objects: readonly SceneObjectConfig[],
  index: number,
  floorY: number,
): SceneObjectConfig[] | null {
  if (index < 0 || index >= objects.length) return null;
  const obj = objects[index];

  if (obj.geometry.kind === 'silhouette' && obj.geometry.lockToPhoto) {
    const geom = obj.geometry;
    if (geom.anchorMode === 'four-point-floor' && Array.isArray(geom.anchorPoints) && geom.anchorPoints.length >= 4) {
      return updateSceneObject(objects, index, {
        geometry: {
          anchorPoints: geom.anchorPoints.map((p) => ({ ...p, y: floorY })),
        },
      });
    }
    if (geom.anchorA && geom.anchorB) {
      return updateSceneObject(objects, index, {
        geometry: {
          anchorA: { ...geom.anchorA, y: floorY },
          anchorB: { ...geom.anchorB, y: floorY },
        },
      });
    }
    if (geom.anchorA) {
      return updateSceneObject(objects, index, {
        geometry: {
          anchorA: { ...geom.anchorA, y: floorY },
        },
      });
    }
    return objects.slice();
  }

  const yOffset = getObjectBaseHalfHeight(obj);
  const nextY = round(floorY + yOffset);
  const geomPatch =
    obj.geometry.kind === 'wall' || obj.geometry.kind === 'prism'
      ? { baseOffset: 0 }
      : undefined;

  return updateSceneObject(objects, index, {
    transform: { position: { y: nextY } },
    geometry: geomPatch,
  });
}

export function nudgeSceneObjectRadial(
  objects: readonly SceneObjectConfig[],
  index: number,
  deltaDistance: number,
): SceneObjectConfig[] | null {
  if (index < 0 || index >= objects.length) return null;
  const obj = objects[index];

  if (obj.geometry.kind === 'silhouette' && obj.geometry.lockToPhoto) {
    return updateSceneObject(objects, index, {
      geometry: {
        distance: clamp(round(obj.geometry.distance + deltaDistance, 1), 15, 2500),
      },
    });
  }

  const pos = obj.transform.position;
  const radialLen = Math.hypot(pos.x, pos.z);
  const rx = radialLen > 1e-4 ? pos.x / radialLen : 0;
  const rz = radialLen > 1e-4 ? pos.z / radialLen : -1;

  return updateSceneObject(objects, index, {
    transform: {
      position: {
        x: round(pos.x + rx * deltaDistance),
        z: round(pos.z + rz * deltaDistance),
      },
    },
  });
}

/**
 * Direct Face-Pulling: stretches ONLY one face (+X/-X/+Y/-Y/+Z/-Z) of a box, wedge,
 * cylinder, or sphere, shifting position by half-delta along the rotated local axis
 * so the opposite face stays fixed in world space!
 */
export function resizeSceneObjectFace(
  objects: readonly SceneObjectConfig[],
  index: number,
  axis: FaceAxis,
  sign: FaceSign,
  deltaWorld: number,
): SceneObjectConfig[] | null {
  if (index < 0 || index >= objects.length) return null;
  const obj = objects[index];
  const g = obj.geometry;

  if (g.kind === 'box' || g.kind === 'wedge') {
    const scaleAxis = axis === 'x' ? obj.transform.scale.x : axis === 'y' ? obj.transform.scale.y : obj.transform.scale.z;
    const localDelta = deltaWorld / Math.max(0.05, scaleAxis);

    const currentDim = axis === 'x' ? g.width : axis === 'y' ? g.height : g.depth;
    const nextDim = clamp(currentDim + localDelta, 4, 3000);
    const appliedLocalDelta = nextDim - currentDim;
    const appliedWorldDelta = appliedLocalDelta * scaleAxis;

    // Determine how much the object origin must shift to keep the opposite face pinned
    let localShiftFactor = 0.5 * sign;
    if (axis === 'y' && obj.transform.pivot === 'bottom') {
      // Bottom face is pinned at local y = 0; top (+1) needs 0 shift, bottom (-1) shifts full -delta
      localShiftFactor = sign === 1 ? 0 : -1;
    } else if (axis === 'z' && obj.transform.pivot === 'front') {
      localShiftFactor = sign === -1 ? 0 : 1;
    }

    const localShift: Vector3D = {
      x: axis === 'x' ? appliedWorldDelta * localShiftFactor : 0,
      y: axis === 'y' ? appliedWorldDelta * localShiftFactor : 0,
      z: axis === 'z' ? appliedWorldDelta * localShiftFactor : 0,
    };
    const worldShift = rotateLocalVectorByEuler(localShift, obj.transform.rotation);

    return updateSceneObject(objects, index, {
      transform: {
        position: {
          x: round(obj.transform.position.x + worldShift.x),
          y: round(obj.transform.position.y + worldShift.y),
          z: round(obj.transform.position.z + worldShift.z),
        },
      },
      geometry: {
        width: axis === 'x' ? round(nextDim, 2) : g.width,
        height: axis === 'y' ? round(nextDim, 2) : g.height,
        depth: axis === 'z' ? round(nextDim, 2) : g.depth,
      },
    });
  }

  if (g.kind === 'cylinder') {
    if (axis === 'y') {
      const localDelta = deltaWorld / Math.max(0.05, obj.transform.scale.y);
      const nextHeight = clamp(g.height + localDelta, 4, 3000);
      const appliedWorldDelta = (nextHeight - g.height) * obj.transform.scale.y;
      const shiftFactor = obj.transform.pivot === 'bottom' ? (sign === 1 ? 0 : -1) : 0.5 * sign;
      const worldShift = rotateLocalVectorByEuler(
        { x: 0, y: appliedWorldDelta * shiftFactor, z: 0 },
        obj.transform.rotation,
      );
      return updateSceneObject(objects, index, {
        transform: {
          position: {
            x: round(obj.transform.position.x + worldShift.x),
            y: round(obj.transform.position.y + worldShift.y),
            z: round(obj.transform.position.z + worldShift.z),
          },
        },
        geometry: { height: round(nextHeight, 2) },
      });
    }
    const scaleAxis = axis === 'x' ? obj.transform.scale.x : obj.transform.scale.z;
    const localDelta = deltaWorld / Math.max(0.05, scaleAxis);
    return updateSceneObject(objects, index, {
      geometry: {
        radiusTop: clamp(round(g.radiusTop + localDelta, 2), 2, 1500),
        radiusBottom: clamp(round(g.radiusBottom + localDelta, 2), 2, 1500),
      },
    });
  }

  if (g.kind === 'sphere') {
    const scaleAvg = (obj.transform.scale.x + obj.transform.scale.y + obj.transform.scale.z) / 3;
    const nextRadius = clamp(round(g.radius + deltaWorld / Math.max(0.05, scaleAvg), 2), 2, 1500);
    return updateSceneObject(objects, index, {
      geometry: { radius: nextRadius },
    });
  }

  if (g.kind === 'wall' || g.kind === 'prism') {
    if (axis === 'y') {
      const nextHeight = clamp(round(g.height + deltaWorld / Math.max(0.05, obj.transform.scale.y), 2), 4, 3000);
      return updateSceneObject(objects, index, {
        geometry: { height: nextHeight },
      });
    }
  }

  return null;
}

export function moveWallOrPrismVertex(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  vertexIndex: number,
  nextLocalPoint: Vector2D,
): SceneObjectConfig[] | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'wall' && obj.geometry.kind !== 'prism') return null;
  if (vertexIndex < 0 || vertexIndex >= obj.geometry.points.length) return null;

  const nextPoints = obj.geometry.points.map((p, idx) =>
    idx === vertexIndex ? { x: round(nextLocalPoint.x), z: round(nextLocalPoint.z) } : p,
  );
  return updateSceneObject(objects, objectIndex, {
    geometry: { points: nextPoints },
  });
}

export function insertWallOrPrismEdgeVertex(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  edgeIndex: number,
  newLocalPoint: Vector2D,
): { objects: SceneObjectConfig[]; insertedVertexIndex: number } | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'wall' && obj.geometry.kind !== 'prism') return null;

  const maxEdge = obj.geometry.kind === 'wall' ? obj.geometry.points.length - 1 : obj.geometry.points.length;
  if (edgeIndex < 0 || edgeIndex >= maxEdge) return null;

  const insertAt = edgeIndex + 1;
  const nextPoints = obj.geometry.points.slice();
  nextPoints.splice(insertAt, 0, { x: round(newLocalPoint.x), z: round(newLocalPoint.z) });

  const next = updateSceneObject(objects, objectIndex, {
    geometry: { points: nextPoints },
  });
  if (!next) return null;
  return { objects: next, insertedVertexIndex: insertAt };
}

export function removeWallOrPrismVertex(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  vertexIndex: number,
): SceneObjectConfig[] | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'wall' && obj.geometry.kind !== 'prism') return null;

  const minPoints = obj.geometry.kind === 'wall' ? 2 : 3;
  if (obj.geometry.points.length <= minPoints) return null;
  if (vertexIndex < 0 || vertexIndex >= obj.geometry.points.length) return null;

  const nextPoints = obj.geometry.points.filter((_, idx) => idx !== vertexIndex);
  return updateSceneObject(objects, objectIndex, {
    geometry: { points: nextPoints },
  });
}

export function moveSilhouetteVertex(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  vertexIndex: number,
  nextDir: Vector3D,
  holeIndex = -1,
): SceneObjectConfig[] | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'silhouette') return null;

  const unit = normalize3(nextDir);
  if (holeIndex < 0) {
    if (vertexIndex < 0 || vertexIndex >= obj.geometry.dirs.length) return null;
    const nextDirs = obj.geometry.dirs.map((d, idx) => (idx === vertexIndex ? unit : d));
    return updateSceneObject(objects, objectIndex, { geometry: { dirs: nextDirs } });
  }

  const holes = obj.geometry.holes ?? [];
  if (holeIndex >= holes.length) return null;
  const targetHole = holes[holeIndex];
  if (vertexIndex < 0 || vertexIndex >= targetHole.length) return null;

  const nextHoles = holes.map((h, hIdx) =>
    hIdx === holeIndex ? h.map((d, vIdx) => (vIdx === vertexIndex ? unit : d)) : h,
  );
  return updateSceneObject(objects, objectIndex, { geometry: { holes: nextHoles } });
}

export function insertSilhouetteEdgeVertex(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  edgeIndex: number,
  newDir: Vector3D,
  holeIndex = -1,
): { objects: SceneObjectConfig[]; insertedVertexIndex: number } | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'silhouette') return null;

  const unit = normalize3(newDir);
  if (holeIndex < 0) {
    if (edgeIndex < 0 || edgeIndex >= obj.geometry.dirs.length) return null;
    const insertAt = edgeIndex + 1;
    const nextDirs = obj.geometry.dirs.slice();
    nextDirs.splice(insertAt, 0, unit);
    const next = updateSceneObject(objects, objectIndex, { geometry: { dirs: nextDirs } });
    return next ? { objects: next, insertedVertexIndex: insertAt } : null;
  }

  const holes = obj.geometry.holes ?? [];
  if (holeIndex >= holes.length) return null;
  const targetHole = holes[holeIndex];
  if (edgeIndex < 0 || edgeIndex >= targetHole.length) return null;

  const insertAt = edgeIndex + 1;
  const nextHoles = holes.map((h, idx) => {
    if (idx !== holeIndex) return h;
    const copy = h.slice();
    copy.splice(insertAt, 0, unit);
    return copy;
  });
  const next = updateSceneObject(objects, objectIndex, { geometry: { holes: nextHoles } });
  return next ? { objects: next, insertedVertexIndex: insertAt } : null;
}

export function removeSilhouetteVertex(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  vertexIndex: number,
  holeIndex = -1,
): SceneObjectConfig[] | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'silhouette') return null;

  if (holeIndex < 0) {
    if (obj.geometry.dirs.length <= 3) return null;
    if (vertexIndex < 0 || vertexIndex >= obj.geometry.dirs.length) return null;
    const nextDirs = obj.geometry.dirs.filter((_, idx) => idx !== vertexIndex);
    return updateSceneObject(objects, objectIndex, { geometry: { dirs: nextDirs } });
  }

  const holes = obj.geometry.holes ?? [];
  if (holeIndex >= holes.length) return null;
  const targetHole = holes[holeIndex];
  if (vertexIndex < 0 || vertexIndex >= targetHole.length) return null;

  if (targetHole.length <= 3) {
    // Removing a vertex from a 3-point hole removes the hole cleanly
    const nextHoles = holes.filter((_, idx) => idx !== holeIndex);
    return updateSceneObject(objects, objectIndex, { geometry: { holes: nextHoles } });
  }

  const nextHoles = holes.map((h, idx) =>
    idx === holeIndex ? h.filter((_, vIdx) => vIdx !== vertexIndex) : h,
  );
  return updateSceneObject(objects, objectIndex, { geometry: { holes: nextHoles } });
}

export function addSilhouetteHole(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  holeDirs: readonly Vector3D[],
): SceneObjectConfig[] | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  if (holeDirs.length < 3) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'silhouette') return null;

  const existing = obj.geometry.holes ?? [];
  const nextHoles = [...existing, holeDirs.map((d) => normalize3(d))];
  return updateSceneObject(objects, objectIndex, {
    geometry: { holes: nextHoles },
  });
}

export function removeLastSilhouetteHole(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
): SceneObjectConfig[] | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'silhouette') return null;
  const existing = obj.geometry.holes ?? [];
  if (existing.length === 0) return null;

  return updateSceneObject(objects, objectIndex, {
    geometry: { holes: existing.slice(0, -1) },
  });
}

export function moveSilhouetteAnchor(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  which: 'A' | 'B',
  nextPoint: Vector3D,
): SceneObjectConfig[] | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (obj.geometry.kind !== 'silhouette') return null;

  const nextA = which === 'A' ? { ...nextPoint } : obj.geometry.anchorA;
  const nextB = which === 'B' ? { ...nextPoint } : obj.geometry.anchorB;

  let nextDistance = obj.geometry.distance;
  if (obj.geometry.anchorMode === 'two-point-floor' && nextA && nextB) {
    nextDistance = computeTwoPointPlaneBaseDistance(nextA, nextB);
  } else if (obj.geometry.anchorMode === 'single-point' && nextA) {
    nextDistance = Math.max(15, Math.round(Math.hypot(nextA.x, nextA.z)));
  }

  return updateSceneObject(objects, objectIndex, {
    geometry: {
      anchorA: nextA,
      anchorB: nextB,
      distance: nextDistance,
    },
  });
}

export function moveSilhouetteAnchorPoint(
  objects: readonly SceneObjectConfig[],
  objectIndex: number,
  pointIndex: number,
  nextPoint: Vector3D,
): SceneObjectConfig[] | null {
  if (objectIndex < 0 || objectIndex >= objects.length) return null;
  const obj = objects[objectIndex];
  if (
    obj.geometry.kind !== 'silhouette' ||
    obj.geometry.anchorMode !== 'four-point-floor' ||
    !Array.isArray(obj.geometry.anchorPoints) ||
    obj.geometry.anchorPoints.length < 4
  ) {
    return null;
  }
  if (pointIndex < 0 || pointIndex >= obj.geometry.anchorPoints.length) return null;

  const nextAnchorPoints = obj.geometry.anchorPoints.map((p, idx) =>
    idx === pointIndex
      ? { x: round(nextPoint.x), y: round(nextPoint.y), z: round(nextPoint.z) }
      : p,
  );
  const metrics = computeFourPointBaseMetrics(nextAnchorPoints);

  return updateSceneObject(objects, objectIndex, {
    geometry: {
      anchorPoints: nextAnchorPoints,
      distance: metrics.basePerpDist,
      thickness: metrics.thickness,
    },
  });
}
