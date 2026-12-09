/**
 * Pure 2D geometry utilities on the horizontal XZ plane.
 * Agnostic to Three.js, DOM, and domain rules.
 */

export interface Point2D {
  readonly x: number;
  readonly z: number;
}

export interface Segment2D {
  readonly a: Point2D;
  readonly b: Point2D;
}

export interface ClosestPointResult {
  readonly x: number;
  readonly z: number;
  readonly distSq: number;
}

export interface ClosestSegmentsResult {
  readonly p1: Point2D;
  readonly p2: Point2D;
  readonly distSq: number;
}

const EPS = 1e-5;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function shortestAngleDiff(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

/**
 * Signed 2D area * 2 of triangle (a, b, c) in the XZ plane.
 * Positive when (a -> b -> c) winds counter-clockwise in (x, z).
 */
export function triArea2(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
}

export function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function distSq2D(a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return dx * dx + dz * dz;
}

export function pointsEqual2D(a: Point2D, b: Point2D, eps = 1e-4): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.z - b.z) <= eps;
}

export function signedDistToEdge2D(a: Point2D, b: Point2D, p: Point2D): number {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 1e-8) return 0;
  return triArea2(a, b, p) / len;
}

export function pointInTriangle2D(
  x: number,
  z: number,
  a: Point2D,
  b: Point2D,
  c: Point2D,
  tolerance = 1e-4,
): boolean {
  const p: Point2D = { x, z };
  const d0 = signedDistToEdge2D(a, b, p);
  const d1 = signedDistToEdge2D(b, c, p);
  const d2 = signedDistToEdge2D(c, a, p);

  const allPos = d0 >= -tolerance && d1 >= -tolerance && d2 >= -tolerance;
  const allNeg = d0 <= tolerance && d1 <= tolerance && d2 <= tolerance;
  return allPos || allNeg;
}

export function closestPointOnSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): Point2D {
  const abx = bx - ax;
  const abz = bz - az;
  const abLenSq = abx * abx + abz * abz;
  if (abLenSq < 1e-10) return { x: ax, z: az };

  const t = clamp(((px - ax) * abx + (pz - az) * abz) / abLenSq, 0, 1);
  return { x: ax + abx * t, z: az + abz * t };
}

export function closestPointOnTriangle2D(
  px: number,
  pz: number,
  a: Point2D,
  b: Point2D,
  c: Point2D,
): ClosestPointResult {
  if (pointInTriangle2D(px, pz, a, b, c, 1e-4)) {
    return { x: px, z: pz, distSq: 0 };
  }

  const candidates: Point2D[] = [
    closestPointOnSegment2D(px, pz, a.x, a.z, b.x, b.z),
    closestPointOnSegment2D(px, pz, b.x, b.z, c.x, c.z),
    closestPointOnSegment2D(px, pz, c.x, c.z, a.x, a.z),
  ];

  const target: Point2D = { x: px, z: pz };
  let best = candidates[0];
  let bestDistSq = distSq2D(target, best);

  for (let i = 1; i < candidates.length; i++) {
    const dSq = distSq2D(target, candidates[i]);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = candidates[i];
    }
  }

  return { x: best.x, z: best.z, distSq: bestDistSq };
}

export function segmentsProperlyIntersect2D(
  a: Point2D,
  b: Point2D,
  c: Point2D,
  d: Point2D,
): boolean {
  const d1 = triArea2(c, d, a);
  const d2 = triArea2(c, d, b);
  const d3 = triArea2(a, b, c);
  const d4 = triArea2(a, b, d);

  return (
    ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
    ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))
  );
}

export function closestPointsBetweenSegments2D(
  a1: Point2D,
  b1: Point2D,
  a2: Point2D,
  b2: Point2D,
): ClosestSegmentsResult {
  if (segmentsProperlyIntersect2D(a1, b1, a2, b2)) {
    const mid: Point2D = {
      x: (a1.x + b1.x + a2.x + b2.x) * 0.25,
      z: (a1.z + b1.z + a2.z + b2.z) * 0.25,
    };
    return { p1: mid, p2: mid, distSq: 0 };
  }

  const c1FromA2 = closestPointOnSegment2D(a2.x, a2.z, a1.x, a1.z, b1.x, b1.z);
  const c1FromB2 = closestPointOnSegment2D(b2.x, b2.z, a1.x, a1.z, b1.x, b1.z);
  const c2FromA1 = closestPointOnSegment2D(a1.x, a1.z, a2.x, a2.z, b2.x, b2.z);
  const c2FromB1 = closestPointOnSegment2D(b1.x, b1.z, a2.x, a2.z, b2.x, b2.z);

  const pairs: ClosestSegmentsResult[] = [
    { p1: a1, p2: c2FromA1, distSq: distSq2D(a1, c2FromA1) },
    { p1: b1, p2: c2FromB1, distSq: distSq2D(b1, c2FromB1) },
    { p1: c1FromA2, p2: a2, distSq: distSq2D(c1FromA2, a2) },
    { p1: c1FromB2, p2: b2, distSq: distSq2D(c1FromB2, b2) },
  ];

  let best = pairs[0];
  for (let i = 1; i < pairs.length; i++) {
    if (pairs[i].distSq < best.distSq) {
      best = pairs[i];
    }
  }

  return best;
}

export function pointInPolygon2D(px: number, pz: number, pts: readonly Point2D[]): boolean {
  if (pts.length < 3) return false;

  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const zi = pts[i].z;
    const xj = pts[j].x;
    const zj = pts[j].z;

    const intersect =
      (zi > pz) !== (zj > pz) &&
      px < ((xj - xi) * (pz - zi)) / (zj - zi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

export function computeConvexHull2D(rawPts: readonly Point2D[]): Point2D[] {
  if (rawPts.length <= 1) {
    return rawPts.map((p) => ({ x: p.x, z: p.z }));
  }

  const pts = rawPts
    .map((p) => ({ x: p.x, z: p.z }))
    .sort((p1, p2) => (Math.abs(p1.x - p2.x) > 1e-5 ? p1.x - p2.x : p1.z - p2.z));

  const unique: Point2D[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (!pointsEqual2D(pts[i], unique[unique.length - 1], 1e-4)) {
      unique.push(pts[i]);
    }
  }

  if (unique.length <= 2) return unique;

  const lower: Point2D[] = [];
  for (let i = 0; i < unique.length; i++) {
    const p = unique[i];
    while (lower.length >= 2 && triArea2(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-5) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Point2D[] = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    const p = unique[i];
    while (upper.length >= 2 && triArea2(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-5) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}
