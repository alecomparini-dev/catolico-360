import type {
  EulerDeg,
  FloorOccluderConfig,
  ObjectPivotMode,
  OccluderBlockConfig,
  SceneObjectConfig,
  SceneObjectGeometry,
  SceneObjectTransform,
  SilhouetteAnchorMode,
  SilhouetteExtrudeMode,
  SilhouetteOccluderConfig,
} from '@domain/entities/OccluderBlock';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import type { Vector3D } from '@domain/value-objects/Vector3D';

export const DEFAULT_TRANSFORM: SceneObjectTransform = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { yaw: 0, pitch: 0, roll: 0 },
  scale: { x: 1, y: 1, z: 1 },
  pivot: 'bottom',
};

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeUnitVector(v: Vector3D): Vector3D {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len <= 1e-8) {
    return { x: 0, y: 0, z: -1 };
  }
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function normalizeVector3(raw: unknown, fallback: Vector3D): Vector3D {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const v = raw as Partial<Vector3D>;
  return {
    x: finiteOr(v.x, fallback.x),
    y: finiteOr(v.y, fallback.y),
    z: finiteOr(v.z, fallback.z),
  };
}

function normalizeVector2(raw: unknown, fallback: Vector2D = { x: 0, z: 0 }): Vector2D {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const v = raw as Partial<Vector2D>;
  return {
    x: finiteOr(v.x, fallback.x),
    z: finiteOr(v.z, fallback.z),
  };
}

function normalizeEuler(raw: unknown): EulerDeg {
  if (!raw || typeof raw !== 'object') return { yaw: 0, pitch: 0, roll: 0 };
  const r = raw as Partial<EulerDeg>;
  return {
    yaw: clamp(finiteOr(r.yaw, 0), -180, 180),
    pitch: clamp(finiteOr(r.pitch, 0), -180, 180),
    roll: clamp(finiteOr(r.roll, 0), -180, 180),
  };
}

function normalizePivot(raw: unknown, fallback: ObjectPivotMode = 'bottom'): ObjectPivotMode {
  if (raw === 'bottom' || raw === 'center' || raw === 'front') return raw;
  return fallback;
}

function normalizeAnchorMode(raw: unknown): SilhouetteAnchorMode {
  if (
    raw === 'four-point-floor' ||
    raw === 'two-point-floor' ||
    raw === 'single-point' ||
    raw === 'free'
  ) {
    return raw;
  }
  return 'free';
}

function normalizeExtrudeMode(raw: unknown): SilhouetteExtrudeMode {
  if (raw === 'back' || raw === 'center' || raw === 'front') return raw;
  return 'back';
}

function bakeLegacyFloorPoints(block: FloorOccluderConfig): Vector2D[] {
  const pts = block.points;
  if (pts.length === 0) return [];

  const radial = finiteOr(block.offsetRadial, 0);
  const lateral = finiteOr(block.offsetLateral, 0);
  const scaleW = finiteOr(block.widthScale, 1);

  if (radial === 0 && lateral === 0 && scaleW === 1) {
    return pts.map((p) => ({ x: p.x, z: p.z }));
  }

  let cx = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= pts.length;
  cz /= pts.length;

  const radialLen = Math.hypot(cx, cz);
  const rx = radialLen > 1e-6 ? cx / radialLen : 0;
  const rz = radialLen > 1e-6 ? cz / radialLen : -1;

  const rightX = -rz;
  const rightZ = rx;
  const shiftX = rx * radial + rightX * lateral;
  const shiftZ = rz * radial + rightZ * lateral;
  const scaleDelta = scaleW - 1;

  return pts.map((p) => {
    const dx = p.x - cx;
    const dz = p.z - cz;
    const projRight = dx * rightX + dz * rightZ;
    return {
      x: cx + dx + scaleDelta * projRight * rightX + shiftX,
      z: cz + dz + scaleDelta * projRight * rightZ + shiftZ,
    };
  });
}

function convertLegacyFloorToSceneObject(
  block: FloorOccluderConfig,
  floorY: number,
  fallbackIndex: number,
): SceneObjectConfig | null {
  if (!Array.isArray(block.points) || block.points.length < 3) {
    return null;
  }

  const worldPts = bakeLegacyFloorPoints(block);
  let cx = 0;
  let cz = 0;
  for (const p of worldPts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= worldPts.length;
  cz /= worldPts.length;

  const localPts = worldPts.map((p) => ({ x: p.x - cx, z: p.z - cz }));
  const baseY = Number.isFinite(floorY) ? floorY : finiteOr(block.points[0]?.y, -150);

  return {
    id: block.id?.trim() || `object-${fallbackIndex + 1}`,
    name: block.name?.trim() || `Bloco ${fallbackIndex + 1}`,
    type: 'object',
    occlude: true,
    collide: true,
    clearanceScale: 1,
    visible: true,
    locked: false,
    transform: {
      position: { x: cx, y: baseY + finiteOr(block.baseOffset, 0), z: cz },
      rotation: { yaw: 0, pitch: 0, roll: 0 },
      scale: { x: 1, y: 1, z: 1 },
      pivot: 'bottom',
    },
    geometry: {
      kind: 'prism',
      points: localPts,
      height: Math.max(1, finiteOr(block.height, 120)),
      baseOffset: 0,
    },
  };
}

function convertLegacySilhouetteToSceneObject(
  block: SilhouetteOccluderConfig,
  fallbackIndex: number,
): SceneObjectConfig | null {
  if (!Array.isArray(block.dirs) || block.dirs.length < 3) {
    return null;
  }

  return {
    id: block.id?.trim() || `object-${fallbackIndex + 1}`,
    name: block.name?.trim() || `Silhueta ${fallbackIndex + 1}`,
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
    geometry: {
      kind: 'silhouette',
      anchorMode: 'free',
      dirs: block.dirs.map(normalizeUnitVector),
      holes: [],
      distance: clamp(finiteOr(block.distance, 180), 15, 2000),
      thickness: clamp(finiteOr(block.thickness, 0), 0, 400),
      extrudeMode: 'back',
      lockToPhoto: true,
      yawDeg: clamp(finiteOr(block.yawDeg, 0), -85, 85),
      pitchDeg: clamp(finiteOr(block.pitchDeg, 0), -85, 85),
    },
  };
}

function normalizeGeometry(raw: SceneObjectGeometry): SceneObjectGeometry | null {
  switch (raw.kind) {
    case 'box':
      return {
        kind: 'box',
        width: clamp(finiteOr(raw.width, 80), 2, 3000),
        height: clamp(finiteOr(raw.height, 120), 2, 3000),
        depth: clamp(finiteOr(raw.depth, 80), 2, 3000),
      };
    case 'cylinder':
      return {
        kind: 'cylinder',
        radiusTop: clamp(finiteOr(raw.radiusTop, 30), 1, 1500),
        radiusBottom: clamp(finiteOr(raw.radiusBottom, 30), 1, 1500),
        height: clamp(finiteOr(raw.height, 160), 2, 3000),
        radialSegments: Math.round(clamp(finiteOr(raw.radialSegments, 24), 6, 48)),
      };
    case 'sphere':
      return {
        kind: 'sphere',
        radius: clamp(finiteOr(raw.radius, 45), 2, 1500),
      };
    case 'wedge':
      return {
        kind: 'wedge',
        width: clamp(finiteOr(raw.width, 100), 2, 3000),
        height: clamp(finiteOr(raw.height, 100), 2, 3000),
        depth: clamp(finiteOr(raw.depth, 120), 2, 3000),
      };
    case 'wall': {
      if (!Array.isArray(raw.points) || raw.points.length < 2) return null;
      return {
        kind: 'wall',
        points: raw.points.map((p) => normalizeVector2(p)),
        height: clamp(finiteOr(raw.height, 110), 2, 3000),
        thickness: clamp(finiteOr(raw.thickness, 18), 2, 500),
        baseOffset: clamp(finiteOr(raw.baseOffset, 0), -500, 1000),
      };
    }
    case 'prism': {
      if (!Array.isArray(raw.points) || raw.points.length < 3) return null;
      return {
        kind: 'prism',
        points: raw.points.map((p) => normalizeVector2(p)),
        height: clamp(finiteOr(raw.height, 120), 2, 3000),
        baseOffset: clamp(finiteOr(raw.baseOffset, 0), -500, 1000),
      };
    }
    case 'silhouette': {
      if (!Array.isArray(raw.dirs) || raw.dirs.length < 3) return null;
      const holes = Array.isArray(raw.holes)
        ? raw.holes
            .filter((h): h is readonly Vector3D[] => Array.isArray(h) && h.length >= 3)
            .map((h) => h.map((d: unknown) => normalizeUnitVector(normalizeVector3(d, { x: 0, y: 0, z: -1 }))))
        : [];
      const anchorPoints =
        Array.isArray(raw.anchorPoints) && raw.anchorPoints.length >= 4
          ? raw.anchorPoints
              .slice(0, 4)
              .map((p) => normalizeVector3(p, { x: 0, y: 0, z: -150 }))
          : undefined;
      return {
        kind: 'silhouette',
        anchorMode: normalizeAnchorMode(raw.anchorMode),
        anchorA: raw.anchorA ? normalizeVector3(raw.anchorA, { x: 0, y: 0, z: -100 }) : undefined,
        anchorB: raw.anchorB ? normalizeVector3(raw.anchorB, { x: 0, y: 0, z: -200 }) : undefined,
        anchorPoints,
        dirs: raw.dirs.map((d) => normalizeUnitVector(normalizeVector3(d, { x: 0, y: 0, z: -1 }))),
        holes,
        distance: clamp(finiteOr(raw.distance, 180), 15, 2500),
        thickness: clamp(finiteOr(raw.thickness, 0), 0, 1200),
        extrudeMode: normalizeExtrudeMode(raw.extrudeMode),
        lockToPhoto: raw.lockToPhoto !== false,
        yawDeg: clamp(finiteOr(raw.yawDeg, 0), -85, 85),
        pitchDeg: clamp(finiteOr(raw.pitchDeg, 0), -85, 85),
      };
    }
    default:
      return null;
  }
}

export function normalizeOccluderToSceneObject(
  raw: OccluderBlockConfig | null | undefined,
  floorY: number,
  fallbackIndex = 0,
): SceneObjectConfig | null {
  if (!raw || typeof raw !== 'object') return null;

  if (raw.type === 'floor') {
    return convertLegacyFloorToSceneObject(raw, floorY, fallbackIndex);
  }

  if (raw.type === 'silhouette') {
    return convertLegacySilhouetteToSceneObject(raw, fallbackIndex);
  }

  if (raw.type === 'object' && raw.geometry) {
    const geometry = normalizeGeometry(raw.geometry);
    if (!geometry) return null;

    const rawTransform = raw.transform ?? DEFAULT_TRANSFORM;
    const rawScale = normalizeVector3(rawTransform.scale, { x: 1, y: 1, z: 1 });
    return {
      id: typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id.trim() : `object-${fallbackIndex + 1}`,
      name:
        typeof raw.name === 'string' && raw.name.trim().length > 0
          ? raw.name.trim()
          : `Objeto ${fallbackIndex + 1}`,
      type: 'object',
      occlude: raw.occlude !== false,
      collide: raw.collide !== false,
      clearanceScale: clamp(finiteOr(raw.clearanceScale, 1), 0.1, 3),
      visible: raw.visible !== false,
      locked: raw.locked === true,
      transform: {
        position: normalizeVector3(rawTransform.position, { x: 0, y: floorY, z: 0 }),
        rotation: normalizeEuler(rawTransform.rotation),
        scale: {
          x: clamp(rawScale.x, 0.05, 50),
          y: clamp(rawScale.y, 0.05, 50),
          z: clamp(rawScale.z, 0.05, 50),
        },
        pivot: normalizePivot(
          rawTransform.pivot,
          geometry.kind === 'silhouette' ? 'front' : 'bottom',
        ),
      },
      geometry,
    };
  }

  return null;
}

export function normalizeOccluderList(
  items: readonly OccluderBlockConfig[] | null | undefined,
  floorY: number,
): SceneObjectConfig[] {
  if (!Array.isArray(items)) return [];
  const result: SceneObjectConfig[] = [];
  for (let i = 0; i < items.length; i++) {
    const normalized = normalizeOccluderToSceneObject(items[i], floorY, i);
    if (normalized) {
      result.push(normalized);
    }
  }
  return result;
}
