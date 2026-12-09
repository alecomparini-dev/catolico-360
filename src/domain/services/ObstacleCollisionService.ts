import type { NavObstacle2D } from '@domain/entities/NavMesh';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import {
  closestPointOnSegment2D,
  closestPointsBetweenSegments2D,
  dist2D,
  pointInPolygon2D,
  type Segment2D,
} from '@shared/math/geometry2d';

export interface ClosestObstaclePoint {
  readonly x: number;
  readonly z: number;
  readonly dist: number;
  readonly inside: boolean;
}

export interface MinObstacleDistanceResult {
  readonly dist: number;
  readonly obstacle: NavObstacle2D | null;
  readonly closest: ClosestObstaclePoint | null;
}

export interface SegmentObstacleDistance {
  readonly dist: number;
  readonly pSeg: Vector2D;
  readonly pObs: Vector2D;
}

export interface SegmentObstacleViolation {
  readonly dist: number;
  readonly pSeg: Vector2D;
  readonly pObs: Vector2D;
  readonly distA: number;
  readonly distB: number;
  readonly effClearance: number;
}

export interface ObstacleCollisionResult {
  readonly x: number;
  readonly z: number;
  readonly collided: boolean;
}

export function getObstacleEdges(obs: NavObstacle2D): Segment2D[] {
  const pts = obs.points;
  if (pts.length < 2) return [];
  if (pts.length === 2) return [{ a: pts[0], b: pts[1] }];

  const edges: Segment2D[] = [];
  for (let i = 0; i < pts.length; i++) {
    edges.push({ a: pts[i], b: pts[(i + 1) % pts.length] });
  }
  return edges;
}

export function closestPointOnObstacle2D(
  px: number,
  pz: number,
  obs: NavObstacle2D,
): ClosestObstaclePoint {
  const pts = obs.points;
  if (pts.length === 0) {
    return { x: px, z: pz, dist: Infinity, inside: false };
  }

  if (pts.length === 1) {
    return {
      x: pts[0].x,
      z: pts[0].z,
      dist: Math.hypot(px - pts[0].x, pz - pts[0].z),
      inside: false,
    };
  }

  const edges = getObstacleEdges(obs);
  let bestX = pts[0].x;
  let bestZ = pts[0].z;
  let bestDistSq = Infinity;

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const c = closestPointOnSegment2D(px, pz, e.a.x, e.a.z, e.b.x, e.b.z);
    const dx = px - c.x;
    const dz = pz - c.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = c.x;
      bestZ = c.z;
    }
  }

  const inside = pts.length >= 3 && pointInPolygon2D(px, pz, pts);
  return {
    x: bestX,
    z: bestZ,
    dist: inside ? 0 : Math.sqrt(bestDistSq),
    inside,
  };
}

export function minDistPointToObstacles(
  p: Vector2D,
  obstacles: readonly NavObstacle2D[],
): MinObstacleDistanceResult {
  let bestDist = Infinity;
  let bestObs: NavObstacle2D | null = null;
  let bestClosest: ClosestObstaclePoint | null = null;

  for (let i = 0; i < obstacles.length; i++) {
    const c = closestPointOnObstacle2D(p.x, p.z, obstacles[i]);
    if (c.dist < bestDist) {
      bestDist = c.dist;
      bestObs = obstacles[i];
      bestClosest = c;
    }
  }

  return { dist: bestDist, obstacle: bestObs, closest: bestClosest };
}

export function distanceSegmentToObstacle2D(
  a: Vector2D,
  b: Vector2D,
  obs: NavObstacle2D,
): SegmentObstacleDistance {
  const pts = obs.points;
  if (pts.length === 0) {
    return { dist: Infinity, pSeg: a, pObs: a };
  }

  if (pts.length === 1) {
    const pSeg = closestPointOnSegment2D(pts[0].x, pts[0].z, a.x, a.z, b.x, b.z);
    return {
      dist: dist2D(pSeg, pts[0]),
      pSeg,
      pObs: pts[0],
    };
  }

  if (pts.length >= 3) {
    const mid: Vector2D = { x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5 };
    if (
      pointInPolygon2D(a.x, a.z, pts) ||
      pointInPolygon2D(b.x, b.z, pts) ||
      pointInPolygon2D(mid.x, mid.z, pts)
    ) {
      const cMid = closestPointOnObstacle2D(mid.x, mid.z, obs);
      return { dist: 0, pSeg: mid, pObs: { x: cMid.x, z: cMid.z } };
    }
  }

  const edges = getObstacleEdges(obs);
  let bestDistSq = Infinity;
  let bestP1 = a;
  let bestP2 = pts[0];

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const res = closestPointsBetweenSegments2D(a, b, e.a, e.b);
    if (res.distSq < bestDistSq) {
      bestDistSq = res.distSq;
      bestP1 = res.p1;
      bestP2 = res.p2;
      if (bestDistSq <= 1e-10) break;
    }
  }

  return {
    dist: Math.sqrt(bestDistSq),
    pSeg: bestP1,
    pObs: bestP2,
  };
}

export function getObstacleClearance(
  obs: NavObstacle2D | null | undefined,
  defaultClearance: number,
): number {
  if (obs && typeof obs.clearance === 'number' && obs.clearance > 0) return obs.clearance;
  if (obs && typeof obs.clearanceScale === 'number' && obs.clearanceScale > 0) {
    return defaultClearance * obs.clearanceScale;
  }
  return defaultClearance;
}

export function segmentViolatesObstacle(
  a: Vector2D,
  b: Vector2D,
  obs: NavObstacle2D,
  clearance: number,
  toleranceScale = 1,
): SegmentObstacleViolation | null {
  const effClearance = getObstacleClearance(obs, clearance) * toleranceScale;
  if (effClearance <= 0) return null;

  const res = distanceSegmentToObstacle2D(a, b, obs);
  if (res.dist >= effClearance - 1e-3) return null;

  const distA = closestPointOnObstacle2D(a.x, a.z, obs).dist;
  const distB = closestPointOnObstacle2D(b.x, b.z, obs).dist;
  const minEndDist = Math.min(distA, distB);

  const hitsObstacle = res.dist < 1.0 && minEndDist >= 1.0;
  const dipsCloser = res.dist < minEndDist - 0.5;
  const bothClear = distA >= effClearance - 0.5 && distB >= effClearance - 0.5;

  if (hitsObstacle || dipsCloser || bothClear) {
    return {
      dist: res.dist,
      pSeg: res.pSeg,
      pObs: res.pObs,
      distA,
      distB,
      effClearance,
    };
  }

  return null;
}

export function computeSegmentObstaclePenalty(
  a: Vector2D,
  b: Vector2D,
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): number {
  if (obstacles.length === 0 || clearance <= 0) return 0;

  let penalty = 0;
  for (let i = 0; i < obstacles.length; i++) {
    const v = segmentViolatesObstacle(a, b, obstacles[i], clearance);
    if (!v) continue;

    const effClearance = v.effClearance;
    const deficit = Math.max(0, effClearance - v.dist);
    if (v.dist < 1.0) {
      penalty += effClearance * 12 + deficit * 8;
    } else {
      penalty += deficit * 4.5;
    }
  }

  return penalty;
}

export function isSegmentClearOfObstacles(
  a: Vector2D,
  b: Vector2D,
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): boolean {
  if (obstacles.length === 0 || clearance <= 0) return true;

  for (let i = 0; i < obstacles.length; i++) {
    if (segmentViolatesObstacle(a, b, obstacles[i], clearance, 0.96)) {
      return false;
    }
  }

  return true;
}

/**
 * Resolves 2D XZ collision against occluder obstacles, pushing/sliding the target point
 * outside the obstacle clearance radius.
 */
export function resolveObstacleCollision2D(
  curX: number,
  curZ: number,
  nextX: number,
  nextZ: number,
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): ObstacleCollisionResult {
  if (obstacles.length === 0 || clearance <= 0) {
    return { x: nextX, z: nextZ, collided: false };
  }

  let resX = nextX;
  let resZ = nextZ;
  let collided = false;

  for (let pass = 0; pass < 2; pass++) {
    let passAdjusted = false;

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const effClearance = getObstacleClearance(obs, clearance);
      const c = closestPointOnObstacle2D(resX, resZ, obs);

      if (c.inside) {
        const outX = c.x - resX;
        const outZ = c.z - resZ;
        const outLen = Math.hypot(outX, outZ);

        if (outLen > 1e-6) {
          resX = c.x + (outX / outLen) * effClearance;
          resZ = c.z + (outZ / outLen) * effClearance;
        } else {
          resX = curX;
          resZ = curZ;
        }

        collided = true;
        passAdjusted = true;
      } else if (c.dist < effClearance) {
        const ox = resX - c.x;
        const oz = resZ - c.z;
        const oLen = Math.hypot(ox, oz);

        if (oLen > 1e-6) {
          resX = c.x + (ox / oLen) * effClearance;
          resZ = c.z + (oz / oLen) * effClearance;
        } else {
          const backX = curX - c.x;
          const backZ = curZ - c.z;
          const backLen = Math.hypot(backX, backZ);
          if (backLen > 1e-6) {
            resX = c.x + (backX / backLen) * effClearance;
            resZ = c.z + (backZ / backLen) * effClearance;
          } else {
            resX = curX;
            resZ = curZ;
          }
        }

        collided = true;
        passAdjusted = true;
      }
    }

    if (!passAdjusted) break;
  }

  return { x: resX, z: resZ, collided };
}
