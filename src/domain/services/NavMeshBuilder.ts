import type {
  NavMesh,
  NavMeshBoundaryEdge,
  NavMeshBridge,
  NavMeshBuildOptions,
  NavMeshTriangle,
  NearestNavPoint,
} from '@domain/entities/NavMesh';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import {
  closestPointOnSegment2D,
  closestPointOnTriangle2D,
  closestPointsBetweenSegments2D,
  dist2D,
  distSq2D,
  pointInTriangle2D,
  segmentsProperlyIntersect2D,
  triArea2,
} from '@shared/math/geometry2d';

interface EdgeRef {
  readonly triId: number;
  readonly a: number;
  readonly b: number;
}

function getEdgeOutwardNormal2D(edge: NavMeshBoundaryEdge, triCentroid: Vector2D): Vector2D | null {
  const dx = edge.b.x - edge.a.x;
  const dz = edge.b.z - edge.a.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return null;

  let nx = -dz / len;
  let nz = dx / len;
  const midX = (edge.a.x + edge.b.x) * 0.5;
  const midZ = (edge.a.z + edge.b.z) * 0.5;

  if (nx * (midX - triCentroid.x) + nz * (midZ - triCentroid.z) < 0) {
    nx = -nx;
    nz = -nz;
  }

  return { x: nx, z: nz };
}

function computeBridgePortal(
  e1: NavMeshBoundaryEdge,
  e2: NavMeshBoundaryEdge,
  t1: NavMeshTriangle,
  t2: NavMeshTriangle,
): { readonly qA: Vector2D; readonly qB: Vector2D } | null {
  const dx1 = e1.b.x - e1.a.x;
  const dz1 = e1.b.z - e1.a.z;
  const len1 = Math.hypot(dx1, dz1);

  const dx2 = e2.b.x - e2.a.x;
  const dz2 = e2.b.z - e2.a.z;
  const len2 = Math.hypot(dx2, dz2);

  if (len1 < 1e-4 || len2 < 1e-4) return null;

  const n1 = getEdgeOutwardNormal2D(e1, t1.centroid);
  const n2 = getEdgeOutwardNormal2D(e2, t2.centroid);
  if (!n1 || !n2 || n1.x * n2.x + n1.z * n2.z > -0.35) return null;

  const u1x = dx1 / len1;
  const u1z = dz1 / len1;

  const projA = (e2.a.x - e1.a.x) * u1x + (e2.a.z - e1.a.z) * u1z;
  const projB = (e2.b.x - e1.a.x) * u1x + (e2.b.z - e1.a.z) * u1z;
  const tMin = Math.max(0, Math.min(projA, projB));
  const tMax = Math.min(len1, Math.max(projA, projB));
  const overlapLen = tMax - tMin;

  if (overlapLen < 2.0) return null;

  const p1A: Vector2D = { x: e1.a.x + u1x * tMin, z: e1.a.z + u1z * tMin };
  const p1B: Vector2D = { x: e1.a.x + u1x * tMax, z: e1.a.z + u1z * tMax };
  const p2A = closestPointOnSegment2D(p1A.x, p1A.z, e2.a.x, e2.a.z, e2.b.x, e2.b.z);
  const p2B = closestPointOnSegment2D(p1B.x, p1B.z, e2.a.x, e2.a.z, e2.b.x, e2.b.z);

  return {
    qA: { x: (p1A.x + p2A.x) * 0.5, z: (p1A.z + p2A.z) * 0.5 },
    qB: { x: (p1B.x + p2B.x) * 0.5, z: (p1B.z + p2B.z) * 0.5 },
  };
}

/**
 * Builds a NavMesh from flat [x, y, z, ...] position and optional index arrays.
 */
export function buildNavMeshFromGeometryData(
  positions: ArrayLike<number> | null | undefined,
  indices: ArrayLike<number> | null | undefined,
  floorY = 0,
  options: NavMeshBuildOptions = {},
): NavMesh {
  const maxGapDistance = options.maxGapDistance ?? 24;

  const vertices: Vector3D[] = [];
  const vertexKeyToId = new Map<string, number>();
  const rawVertexCount = Math.floor((positions ? positions.length : 0) / 3);
  const rawToCanon = new Int32Array(rawVertexCount);

  for (let i = 0; i < rawVertexCount; i++) {
    const x = positions![i * 3];
    const y = positions![i * 3 + 1];
    const z = positions![i * 3 + 2];
    const key = `${Math.round(x * 1e4)}_${Math.round(z * 1e4)}`;

    let canonId = vertexKeyToId.get(key);
    if (canonId === undefined) {
      canonId = vertices.length;
      vertices.push({ x, y, z });
      vertexKeyToId.set(key, canonId);
    }

    rawToCanon[i] = canonId;
  }

  const triCount = indices ? Math.floor(indices.length / 3) : Math.floor(rawVertexCount / 3);
  const triangles: NavMeshTriangle[] = [];
  const faceToTri = new Map<number, number>();
  const edgeMap = new Map<string, EdgeRef[]>();

  for (let f = 0; f < triCount; f++) {
    const r0 = indices ? indices[f * 3] : f * 3;
    const r1 = indices ? indices[f * 3 + 1] : f * 3 + 1;
    const r2 = indices ? indices[f * 3 + 2] : f * 3 + 2;

    const c0 = rawToCanon[r0];
    const c1 = rawToCanon[r1];
    const c2 = rawToCanon[r2];

    if (c0 === c1 || c1 === c2 || c0 === c2) continue;

    const v0 = vertices[c0];
    const v1 = vertices[c1];
    const v2 = vertices[c2];

    if (Math.abs(triArea2(v0, v1, v2)) < 1e-4) continue;

    const triId = triangles.length;
    const centroid: Vector2D = {
      x: (v0.x + v1.x + v2.x) / 3,
      z: (v0.z + v1.z + v2.z) / 3,
    };

    const tri: NavMeshTriangle = {
      id: triId,
      faceIndex: f,
      v: [c0, c1, c2],
      centroid,
      neighbors: [],
    };

    triangles.push(tri);
    faceToTri.set(f, triId);

    const edges: [number, number][] = [
      [c0, c1],
      [c1, c2],
      [c2, c0],
    ];

    for (let e = 0; e < 3; e++) {
      const u = edges[e][0];
      const v = edges[e][1];
      const a = Math.min(u, v);
      const b = Math.max(u, v);
      const key = `${a}_${b}`;
      let list = edgeMap.get(key);
      if (!list) {
        list = [];
        edgeMap.set(key, list);
      }
      list.push({ triId, a, b });
    }
  }

  const boundaryEdges: NavMeshBoundaryEdge[] = [];

  for (const list of edgeMap.values()) {
    if (list.length === 1) {
      const { triId, a, b } = list[0];
      boundaryEdges.push({ triId, a: vertices[a], b: vertices[b] });
      continue;
    }

    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const t1 = triangles[list[i].triId];
        const t2 = triangles[list[j].triId];
        const va = vertices[list[i].a];
        const vb = vertices[list[i].b];

        if (triArea2(t1.centroid, va, vb) > 0) {
          t1.neighbors.push({ neighborId: t2.id, left: va, right: vb });
        } else {
          t1.neighbors.push({ neighborId: t2.id, left: vb, right: va });
        }

        if (triArea2(t2.centroid, va, vb) > 0) {
          t2.neighbors.push({ neighborId: t1.id, left: va, right: vb });
        } else {
          t2.neighbors.push({ neighborId: t1.id, left: vb, right: va });
        }
      }
    }
  }

  const bridges: NavMeshBridge[] = [];

  if (maxGapDistance > 0 && boundaryEdges.length > 1) {
    const maxGapSq = maxGapDistance * maxGapDistance;
    for (let i = 0; i < boundaryEdges.length; i++) {
      const e1 = boundaryEdges[i];
      for (let j = i + 1; j < boundaryEdges.length; j++) {
        const e2 = boundaryEdges[j];
        if (e1.triId === e2.triId) continue;

        const t1 = triangles[e1.triId];
        const t2 = triangles[e2.triId];
        if (t1.neighbors.some((n) => n.neighborId === t2.id)) continue;

        const closest = closestPointsBetweenSegments2D(e1.a, e1.b, e2.a, e2.b);
        if (closest.distSq > maxGapSq) continue;

        const portal = computeBridgePortal(e1, e2, t1, t2);
        if (!portal) continue;

        const { qA, qB } = portal;
        bridges.push({ left: qA, right: qB });

        if (triArea2(t1.centroid, qA, qB) >= 0) {
          t1.neighbors.push({ neighborId: t2.id, left: qA, right: qB, isBridge: true });
        } else {
          t1.neighbors.push({ neighborId: t2.id, left: qB, right: qA, isBridge: true });
        }

        if (triArea2(t2.centroid, qA, qB) >= 0) {
          t2.neighbors.push({ neighborId: t1.id, left: qA, right: qB, isBridge: true });
        } else {
          t2.neighbors.push({ neighborId: t1.id, left: qB, right: qA, isBridge: true });
        }
      }
    }
  }

  return {
    floorY,
    maxGapDistance,
    vertices,
    triangles,
    faceToTri,
    boundaryEdges,
    bridges,
  };
}

export function findTriangleAtXZ(
  navMesh: NavMesh | null | undefined,
  x: number,
  z: number,
  tolerance = 1e-4,
): NavMeshTriangle | null {
  if (!navMesh || navMesh.triangles.length === 0) return null;

  const { vertices, triangles } = navMesh;
  for (let i = 0; i < triangles.length; i++) {
    const tri = triangles[i];
    const va = vertices[tri.v[0]];
    const vb = vertices[tri.v[1]];
    const vc = vertices[tri.v[2]];

    if (pointInTriangle2D(x, z, va, vb, vc, tolerance)) {
      return tri;
    }
  }

  return null;
}

export function findNearestPointOnNavMesh(
  navMesh: NavMesh | null | undefined,
  x: number,
  z: number,
): NearestNavPoint | null {
  if (!navMesh || navMesh.triangles.length === 0) return null;

  const insideTri = findTriangleAtXZ(navMesh, x, z, 1e-3);
  if (insideTri) {
    return { tri: insideTri, x, z, distSq: 0 };
  }

  const { vertices, triangles } = navMesh;
  let bestTri: NavMeshTriangle | null = null;
  let bestX = x;
  let bestZ = z;
  let bestDistSq = Infinity;

  for (let i = 0; i < triangles.length; i++) {
    const tri = triangles[i];
    const res = closestPointOnTriangle2D(
      x,
      z,
      vertices[tri.v[0]],
      vertices[tri.v[1]],
      vertices[tri.v[2]],
    );

    if (res.distSq < bestDistSq) {
      bestDistSq = res.distSq;
      bestTri = tri;
      bestX = res.x;
      bestZ = res.z;
    }
  }

  if (!bestTri) return null;
  return { tri: bestTri, x: bestX, z: bestZ, distSq: bestDistSq };
}

export function isPointInsideUnifiedNavMesh(navMesh: NavMesh, x: number, z: number): boolean {
  if (findTriangleAtXZ(navMesh, x, z, 1e-2)) return true;

  if (navMesh.bridges.length === 0) return false;

  const maxBridgeDist = (navMesh.maxGapDistance || 24) * 0.6;
  const maxBridgeDistSq = maxBridgeDist * maxBridgeDist;

  for (const bridge of navMesh.bridges) {
    const closest = closestPointOnSegment2D(
      x,
      z,
      bridge.left.x,
      bridge.left.z,
      bridge.right.x,
      bridge.right.z,
    );
    if (distSq2D({ x, z }, closest) <= maxBridgeDistSq) {
      return true;
    }
  }

  return false;
}

export function isSegmentInsideNavMesh(
  navMesh: NavMesh | null | undefined,
  a: Vector2D,
  b: Vector2D,
): boolean {
  if (!navMesh || navMesh.triangles.length === 0) return false;

  const midX = (a.x + b.x) * 0.5;
  const midZ = (a.z + b.z) * 0.5;
  if (!findTriangleAtXZ(navMesh, midX, midZ, 1e-3)) return false;

  for (const edge of navMesh.boundaryEdges) {
    if (segmentsProperlyIntersect2D(a, b, edge.a, edge.b)) {
      return false;
    }
  }

  for (const t of [0.25, 0.75]) {
    const sx = a.x + (b.x - a.x) * t;
    const sz = a.z + (b.z - a.z) * t;
    if (!findTriangleAtXZ(navMesh, sx, sz, 1e-3)) return false;
  }

  return true;
}

export function isSegmentWalkableUnified(navMesh: NavMesh, a: Vector2D, b: Vector2D): boolean {
  const dist = dist2D(a, b);
  if (dist < 1e-4) return true;

  const steps = Math.max(8, Math.ceil(dist / 3));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = a.x + (b.x - a.x) * t;
    const sz = a.z + (b.z - a.z) * t;
    if (!isPointInsideUnifiedNavMesh(navMesh, sx, sz)) {
      return false;
    }
  }

  return true;
}

export function findEdgeSlideTarget(
  navMesh: NavMesh | null | undefined,
  curX: number,
  curZ: number,
  dx: number,
  dz: number,
): Vector2D | null {
  if (!navMesh || navMesh.boundaryEdges.length === 0) return null;

  let bestEdge: NavMeshBoundaryEdge | null = null;
  let bestDistSq = Infinity;

  for (const edge of navMesh.boundaryEdges) {
    const closest = closestPointOnSegment2D(curX, curZ, edge.a.x, edge.a.z, edge.b.x, edge.b.z);
    const dSq = distSq2D({ x: curX, z: curZ }, closest);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestEdge = edge;
    }
  }

  if (!bestEdge) return null;

  const ex = bestEdge.b.x - bestEdge.a.x;
  const ez = bestEdge.b.z - bestEdge.a.z;
  const eLenSq = ex * ex + ez * ez;
  if (eLenSq < 1e-8) return null;

  const dot = (dx * ex + dz * ez) / eLenSq;
  const slideX = ex * dot;
  const slideZ = ez * dot;
  if (slideX * slideX + slideZ * slideZ < 1e-8) return null;

  const candX = curX + slideX;
  const candZ = curZ + slideZ;

  if (findTriangleAtXZ(navMesh, candX, candZ, 1e-3)) {
    return { x: candX, z: candZ };
  }

  return null;
}
