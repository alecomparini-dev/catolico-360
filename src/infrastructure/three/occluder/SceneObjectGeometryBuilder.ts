import * as THREE from 'three';
import type { NavObstacle2D } from '@domain/entities/NavMesh';
import type {
  BoxObjectGeometry,
  CylinderObjectGeometry,
  ObjectPivotMode,
  PrismObjectGeometry,
  SceneObjectConfig,
  SceneObjectGeometry,
  SilhouetteObjectGeometry,
  SphereObjectGeometry,
  WallObjectGeometry,
  WedgeObjectGeometry,
} from '@domain/entities/OccluderBlock';
import {
  computeSilhouettePlaneFrame,
  projectRayToSilhouettePlane,
} from '@domain/services/SceneObjectEditorService';
import type { Vector2D } from '@domain/value-objects/Vector2D';

const DEG_TO_RAD = Math.PI / 180;

function applyPivotOffsetBox(
  geometry: THREE.BufferGeometry,
  height: number,
  depth: number,
  pivot: ObjectPivotMode,
): void {
  if (pivot === 'bottom') {
    geometry.translate(0, height * 0.5, 0);
  } else if (pivot === 'front') {
    geometry.translate(0, height * 0.5, -depth * 0.5);
  }
}

function buildBoxGeometry(geom: BoxObjectGeometry, pivot: ObjectPivotMode): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(geom.width, geom.height, geom.depth);
  applyPivotOffsetBox(g, geom.height, geom.depth, pivot);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function buildCylinderGeometry(
  geom: CylinderObjectGeometry,
  pivot: ObjectPivotMode,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(
    geom.radiusTop,
    geom.radiusBottom,
    geom.height,
    geom.radialSegments,
  );
  if (pivot === 'bottom') {
    g.translate(0, geom.height * 0.5, 0);
  } else if (pivot === 'front') {
    const r = Math.max(geom.radiusTop, geom.radiusBottom);
    g.translate(0, geom.height * 0.5, -r);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function buildSphereGeometry(
  geom: SphereObjectGeometry,
  pivot: ObjectPivotMode,
): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(geom.radius, 24, 18);
  if (pivot === 'bottom') {
    g.translate(0, geom.radius, 0);
  } else if (pivot === 'front') {
    g.translate(0, geom.radius, -geom.radius);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function buildWedgeGeometry(
  geom: WedgeObjectGeometry,
  pivot: ObjectPivotMode,
): THREE.BufferGeometry {
  // Right triangle in YZ plane extruded along X: slopes from front (+depth/2, y=0) up to back (-depth/2, y=height)
  const halfD = geom.depth * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfD, 0);
  shape.lineTo(halfD, 0);
  shape.lineTo(-halfD, geom.height);
  shape.closePath();

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: geom.width,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Extrude is along +Z; rotate so triangle lies in YZ and width spans [-width/2, +width/2] along X
  g.translate(0, 0, -geom.width * 0.5);
  g.rotateY(-Math.PI / 2);

  if (pivot === 'center') {
    g.translate(0, -geom.height * 0.5, 0);
  } else if (pivot === 'front') {
    g.translate(0, 0, -halfD);
  }

  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Builds a closed 2D polygon offsetting a polyline by +/- halfThickness with clamped miter joins.
 */
export function buildWallFootprintPolygon(
  points: readonly Vector2D[],
  thickness: number,
): Vector2D[] {
  if (points.length < 2) return [];
  const half = Math.max(1, thickness * 0.5);
  const miterLimit = half * 2.2;

  const segNormals: Vector2D[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dz = points[i + 1].z - points[i].z;
    const len = Math.hypot(dx, dz);
    if (len > 1e-6) {
      segNormals.push({ x: -dz / len, z: dx / len });
    } else {
      segNormals.push({ x: 0, z: 1 });
    }
  }

  const leftChain: Vector2D[] = [];
  const rightChain: Vector2D[] = [];

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i === 0) {
      const n = segNormals[0];
      leftChain.push({ x: p.x + n.x * half, z: p.z + n.z * half });
      rightChain.push({ x: p.x - n.x * half, z: p.z - n.z * half });
    } else if (i === points.length - 1) {
      const n = segNormals[segNormals.length - 1];
      leftChain.push({ x: p.x + n.x * half, z: p.z + n.z * half });
      rightChain.push({ x: p.x - n.x * half, z: p.z - n.z * half });
    } else {
      const n1 = segNormals[i - 1];
      const n2 = segNormals[i];
      let mx = n1.x + n2.x;
      let mz = n1.z + n2.z;
      const mLen = Math.hypot(mx, mz);
      if (mLen <= 1e-5) {
        leftChain.push({ x: p.x + n1.x * half, z: p.z + n1.z * half });
        rightChain.push({ x: p.x - n1.x * half, z: p.z - n1.z * half });
      } else {
        mx /= mLen;
        mz /= mLen;
        const cosHalf = Math.max(0.25, mx * n1.x + mz * n1.z);
        const miterLen = Math.min(miterLimit, half / cosHalf);
        leftChain.push({ x: p.x + mx * miterLen, z: p.z + mz * miterLen });
        rightChain.push({ x: p.x - mx * miterLen, z: p.z - mz * miterLen });
      }
    }
  }

  return [...leftChain, ...rightChain.reverse()];
}

function extrudeFloorPolygon2D(
  polygon: readonly Vector2D[],
  height: number,
  baseOffset: number,
  pivot: ObjectPivotMode,
): THREE.BufferGeometry {
  if (polygon.length < 3) {
    return new THREE.BoxGeometry(10, Math.max(1, height), 10);
  }

  const shape = new THREE.Shape();
  shape.moveTo(polygon[0].x, -polygon[0].z);
  for (let i = 1; i < polygon.length; i++) {
    shape.lineTo(polygon[i].x, -polygon[i].z);
  }
  shape.closePath();

  const h = Math.max(1, height);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: false,
    curveSegments: 1,
  });
  g.rotateX(-Math.PI / 2);
  const yShift = pivot === 'center' ? baseOffset - h * 0.5 : baseOffset;
  g.translate(0, yShift, 0);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function buildWallGeometry(geom: WallObjectGeometry, pivot: ObjectPivotMode): THREE.BufferGeometry {
  const footprint = buildWallFootprintPolygon(geom.points, geom.thickness);
  return extrudeFloorPolygon2D(footprint, geom.height, geom.baseOffset, pivot);
}

function buildPrismGeometry(geom: PrismObjectGeometry, pivot: ObjectPivotMode): THREE.BufferGeometry {
  return extrudeFloorPolygon2D(geom.points, geom.height, geom.baseOffset, pivot);
}

function buildSilhouetteGeometry(geom: SilhouetteObjectGeometry): THREE.BufferGeometry {
  const frame = computeSilhouettePlaneFrame(geom);
  const xAxis = new THREE.Vector3(frame.xAxis.x, frame.xAxis.y, frame.xAxis.z);
  const yAxis = new THREE.Vector3(frame.yAxis.x, frame.yAxis.y, frame.yAxis.z);
  const zAxis = new THREE.Vector3(frame.zAxis.x, frame.zAxis.y, frame.zAxis.z);
  const planePoint = new THREE.Vector3(frame.planePoint.x, frame.planePoint.y, frame.planePoint.z);

  const projectToLocal2D = (dir: { x: number; y: number; z: number }): THREE.Vector2 => {
    const wp = projectRayToSilhouettePlane(dir, frame);
    const rx = wp.x - planePoint.x;
    const ry = wp.y - planePoint.y;
    const rz = wp.z - planePoint.z;
    return new THREE.Vector2(
      rx * xAxis.x + ry * xAxis.y + rz * xAxis.z,
      rx * yAxis.x + ry * yAxis.y + rz * yAxis.z,
    );
  };

  const shape = new THREE.Shape();
  const outer2D = geom.dirs.map(projectToLocal2D);
  if (outer2D.length >= 3) {
    shape.moveTo(outer2D[0].x, outer2D[0].y);
    for (let i = 1; i < outer2D.length; i++) {
      shape.lineTo(outer2D[i].x, outer2D[i].y);
    }
    shape.closePath();
  }

  // Optional cutout holes (e.g. openings between balusters or under a table)
  if (Array.isArray(geom.holes) && geom.holes.length > 0) {
    for (const holeDirs of geom.holes) {
      if (holeDirs.length < 3) continue;
      const hole2D = holeDirs.map(projectToLocal2D);
      const holePath = new THREE.Path();
      holePath.moveTo(hole2D[0].x, hole2D[0].y);
      for (let i = 1; i < hole2D.length; i++) {
        holePath.lineTo(hole2D[i].x, hole2D[i].y);
      }
      holePath.closePath();
      shape.holes.push(holePath);
    }
  }

  const thickness = Math.max(0, geom.thickness);
  let geometry: THREE.BufferGeometry;
  try {
    if (thickness > 0.01) {
      geometry = new THREE.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: false,
        curveSegments: 1,
      });
      if (geom.extrudeMode === 'back') {
        geometry.translate(0, 0, -thickness);
      } else if (geom.extrudeMode === 'center') {
        geometry.translate(0, 0, -thickness * 0.5);
      }
    } else {
      geometry = new THREE.ShapeGeometry(shape);
    }
  } catch {
    // Fallback without holes if user drew an overlapping hole path
    const safeShape = new THREE.Shape();
    if (outer2D.length >= 3) {
      safeShape.moveTo(outer2D[0].x, outer2D[0].y);
      for (let i = 1; i < outer2D.length; i++) safeShape.lineTo(outer2D[i].x, outer2D[i].y);
      safeShape.closePath();
    }
    geometry =
      thickness > 0.01
        ? new THREE.ExtrudeGeometry(safeShape, { depth: thickness, bevelEnabled: false, curveSegments: 1 })
        : new THREE.ShapeGeometry(safeShape);
    if (thickness > 0.01 && geom.extrudeMode === 'back') {
      geometry.translate(0, 0, -thickness);
    } else if (thickness > 0.01 && geom.extrudeMode === 'center') {
      geometry.translate(0, 0, -thickness * 0.5);
    }
  }

  const basisMatrix = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  if (geom.lockToPhoto) {
    const transformMatrix = new THREE.Matrix4()
      .makeTranslation(planePoint.x, planePoint.y, planePoint.z)
      .multiply(basisMatrix);
    geometry.applyMatrix4(transformMatrix);
  } else {
    // Local space centered at planePoint; mesh.position holds world position for free Gizmo editing
    geometry.applyMatrix4(basisMatrix);
  }

  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

const GEOMETRY_BUILDERS: {
  [K in SceneObjectGeometry['kind']]: (
    geom: Extract<SceneObjectGeometry, { kind: K }>,
    pivot: ObjectPivotMode,
  ) => THREE.BufferGeometry;
} = {
  box: buildBoxGeometry,
  cylinder: buildCylinderGeometry,
  sphere: buildSphereGeometry,
  wedge: buildWedgeGeometry,
  wall: buildWallGeometry,
  prism: buildPrismGeometry,
  silhouette: (geom) => buildSilhouetteGeometry(geom),
};

export function buildSceneObjectGeometry(obj: SceneObjectConfig): THREE.BufferGeometry {
  const builder = GEOMETRY_BUILDERS[obj.geometry.kind] as (
    geom: SceneObjectGeometry,
    pivot: ObjectPivotMode,
  ) => THREE.BufferGeometry;
  return builder(obj.geometry, obj.transform.pivot);
}

export function isSilhouettePhotoLocked(obj: SceneObjectConfig): boolean {
  return obj.geometry.kind === 'silhouette' && obj.geometry.lockToPhoto;
}

export function applySceneObjectTransform(obj: SceneObjectConfig, target: THREE.Object3D): void {
  if (isSilhouettePhotoLocked(obj)) {
    target.position.set(0, 0, 0);
    target.rotation.set(0, 0, 0, 'YXZ');
    target.scale.set(1, 1, 1);
    target.updateMatrixWorld(true);
    return;
  }

  const { position, rotation, scale } = obj.transform;
  target.position.set(position.x, position.y, position.z);
  target.rotation.order = 'YXZ';
  target.rotation.set(
    rotation.pitch * DEG_TO_RAD,
    rotation.yaw * DEG_TO_RAD,
    rotation.roll * DEG_TO_RAD,
    'YXZ',
  );
  target.scale.set(scale.x, scale.y, scale.z);
  target.updateMatrixWorld(true);
}

/**
 * Andrew's monotone chain 2D convex hull in XZ plane.
 */
export function computeConvexHull2D(points: readonly Vector2D[]): Vector2D[] {
  if (points.length <= 2) return points.slice();

  const sorted = points
    .slice()
    .sort((a, b) => (a.x !== b.x ? a.x - b.x : a.z - b.z));

  const deduped: Vector2D[] = [];
  for (const p of sorted) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 1e-3) {
      deduped.push(p);
    }
  }
  if (deduped.length <= 2) return deduped;

  const cross = (o: Vector2D, a: Vector2D, b: Vector2D): number =>
    (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);

  const lower: Vector2D[] = [];
  for (const p of deduped) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Vector2D[] = [];
  for (let i = deduped.length - 1; i >= 0; i--) {
    const p = deduped[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

const tempVertex = new THREE.Vector3();
const tempBox3 = new THREE.Box3();

export function extractWorldFootprint2D(
  mesh: THREE.Mesh,
  minY = -Infinity,
  maxY = Infinity,
): Vector2D[] {
  const geom = mesh.geometry;
  const posAttr = geom.attributes.position;
  if (!posAttr || posAttr.count < 2) return [];

  mesh.updateMatrixWorld(true);
  if (!geom.boundingBox) geom.computeBoundingBox();
  if (geom.boundingBox) {
    tempBox3.copy(geom.boundingBox).applyMatrix4(mesh.matrixWorld);
    if (tempBox3.max.y < minY || tempBox3.min.y > maxY) {
      return [];
    }
  }

  const bandPts: Vector2D[] = [];
  const allPts: Vector2D[] = [];
  const step = Math.max(1, Math.floor(posAttr.count / 240));

  for (let i = 0; i < posAttr.count; i += step) {
    tempVertex.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
    const p = { x: tempVertex.x, z: tempVertex.z };
    allPts.push(p);
    if (tempVertex.y >= minY && tempVertex.y <= maxY) {
      bandPts.push(p);
    }
  }

  const source = bandPts.length >= 2 ? bandPts : allPts;
  if (source.length < 2) return [];

  const hull = computeConvexHull2D(source);
  if (hull.length >= 3) {
    // Check if hull is nearly collinear (thin 2D silhouette) -> return segment endpoints
    let maxDistSq = -1;
    let pA = hull[0];
    let pB = hull[1];
    for (let i = 0; i < hull.length; i++) {
      for (let j = i + 1; j < hull.length; j++) {
        const dSq = (hull[j].x - hull[i].x) ** 2 + (hull[j].z - hull[i].z) ** 2;
        if (dSq > maxDistSq) {
          maxDistSq = dSq;
          pA = hull[i];
          pB = hull[j];
        }
      }
    }
    // Area check
    let area2 = 0;
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i];
      const b = hull[(i + 1) % hull.length];
      area2 += a.x * b.z - b.x * a.z;
    }
    const len = Math.sqrt(Math.max(1e-6, maxDistSq));
    if (Math.abs(area2) * 0.5 / len < 1.5) {
      return [pA, pB];
    }
    return hull;
  }

  return hull;
}

export function extractObstacleFromObjectMesh(
  obj: SceneObjectConfig,
  mesh: THREE.Mesh,
  avatarMinY: number,
  avatarMaxY: number,
): NavObstacle2D | null {
  if (!obj.visible || !obj.collide) return null;

  // For non-rotated multi-segment L-shaped walls, preserve concave L-shape by emitting
  // one tight segment/polygon per wall segment rather than convex-hulling across the L!
  if (
    obj.geometry.kind === 'wall' &&
    obj.geometry.points.length >= 3 &&
    Math.abs(obj.transform.rotation.pitch) < 1 &&
    Math.abs(obj.transform.rotation.roll) < 1
  ) {
    mesh.updateMatrixWorld(true);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox) {
      tempBox3.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      if (tempBox3.max.y < avatarMinY || tempBox3.min.y > avatarMaxY) {
        return null;
      }
    }
    const footprint = buildWallFootprintPolygon(obj.geometry.points, obj.geometry.thickness);
    const worldPoly = footprint.map((p) => {
      tempVertex.set(p.x, 0, p.z).applyMatrix4(mesh.matrixWorld);
      return { x: tempVertex.x, z: tempVertex.z };
    });
    return {
      points: worldPoly,
      clearanceScale: obj.clearanceScale,
    };
  }

  const footprint = extractWorldFootprint2D(mesh, avatarMinY, avatarMaxY);
  if (footprint.length < 2) return null;

  return {
    points: footprint,
    clearanceScale: obj.clearanceScale,
  };
}
