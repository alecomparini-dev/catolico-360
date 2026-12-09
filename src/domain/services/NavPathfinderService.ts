import type {
  NavMesh,
  NavMeshLink,
  NavObstacle2D,
  NavPathOptions,
  NavWaypoint,
} from '@domain/entities/NavMesh';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import {
  findNearestPointOnNavMesh,
  findTriangleAtXZ,
  isPointInsideUnifiedNavMesh,
  isSegmentWalkableUnified,
} from '@domain/services/NavMeshBuilder';
import {
  closestPointOnObstacle2D,
  computeSegmentObstaclePenalty,
  distanceSegmentToObstacle2D,
  getObstacleClearance,
  isSegmentClearOfObstacles,
  minDistPointToObstacles,
  segmentViolatesObstacle,
} from '@domain/services/ObstacleCollisionService';
import {
  closestPointOnSegment2D,
  computeConvexHull2D,
  dist2D,
  pointsEqual2D,
  triArea2,
} from '@shared/math/geometry2d';

interface Waypoint2D extends Vector2D {
  readonly isCurve?: boolean;
}

interface ClearanceRingNode extends Vector2D {
  readonly clearanceRatio: number;
}

function findTriangleChannelAStar(
  navMesh: NavMesh,
  startTriId: number,
  goalTriId: number,
  startPt: Vector2D,
  goalPt: Vector2D,
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): NavMeshLink[] | null {
  const { triangles } = navMesh;
  const n = triangles.length;
  const gScore = new Float64Array(n).fill(Infinity);
  const fScore = new Float64Array(n).fill(Infinity);
  const closed = new Uint8Array(n);
  const parentTri = new Int32Array(n).fill(-1);
  const parentLink = new Array<NavMeshLink | null>(n).fill(null);
  const anchorPts = new Array<Vector2D | null>(n).fill(null);

  gScore[startTriId] = 0;
  fScore[startTriId] = dist2D(startPt, goalPt);
  anchorPts[startTriId] = startPt;

  const openSet: number[] = [startTriId];

  while (openSet.length > 0) {
    let bestIdx = 0;
    let bestF = fScore[openSet[0]];
    for (let i = 1; i < openSet.length; i++) {
      const id = openSet[i];
      if (fScore[id] < bestF) {
        bestF = fScore[id];
        bestIdx = i;
      }
    }

    const currentId = openSet.splice(bestIdx, 1)[0];
    if (currentId === goalTriId) {
      const links: NavMeshLink[] = [];
      let cur = goalTriId;
      while (cur !== startTriId) {
        const link = parentLink[cur];
        if (!link) return null;
        links.push(link);
        cur = parentTri[cur];
      }
      links.reverse();
      return links;
    }

    closed[currentId] = 1;
    const currentTri = triangles[currentId];
    const currentAnchor = anchorPts[currentId]!;

    for (let i = 0; i < currentTri.neighbors.length; i++) {
      const link = currentTri.neighbors[i];
      const nextId = link.neighborId;
      if (closed[nextId]) continue;

      const refX = (currentAnchor.x + goalPt.x) * 0.5;
      const refZ = (currentAnchor.z + goalPt.z) * 0.5;
      const portalPt = closestPointOnSegment2D(
        refX,
        refZ,
        link.left.x,
        link.left.z,
        link.right.x,
        link.right.z,
      );

      let stepCost = dist2D(currentAnchor, portalPt);
      if (obstacles.length > 0 && clearance > 0) {
        stepCost += computeSegmentObstaclePenalty(currentAnchor, portalPt, obstacles, clearance);
      }

      const tentativeG = gScore[currentId] + stepCost;
      if (tentativeG < gScore[nextId]) {
        parentTri[nextId] = currentId;
        parentLink[nextId] = link;
        anchorPts[nextId] = portalPt;
        gScore[nextId] = tentativeG;
        fScore[nextId] = tentativeG + dist2D(portalPt, goalPt);

        if (!openSet.includes(nextId)) {
          openSet.push(nextId);
        }
      }
    }
  }

  return null;
}

function funnelStringPull(
  startPt: Vector2D,
  goalPt: Vector2D,
  channelLinks: readonly NavMeshLink[],
): Vector2D[] {
  const portals: { readonly left: Vector2D; readonly right: Vector2D }[] = [];
  for (let i = 0; i < channelLinks.length; i++) {
    portals.push({
      left: { x: channelLinks[i].left.x, z: channelLinks[i].left.z },
      right: { x: channelLinks[i].right.x, z: channelLinks[i].right.z },
    });
  }
  portals.push({
    left: { x: goalPt.x, z: goalPt.z },
    right: { x: goalPt.x, z: goalPt.z },
  });

  let portalApex: Vector2D = { x: startPt.x, z: startPt.z };
  let portalLeft: Vector2D = { x: startPt.x, z: startPt.z };
  let portalRight: Vector2D = { x: startPt.x, z: startPt.z };
  let apexIndex = -1;
  let leftIndex = -1;
  let rightIndex = -1;

  const waypoints: Vector2D[] = [];
  const pushWaypoint = (pt: Vector2D): void => {
    const prev = waypoints.length > 0 ? waypoints[waypoints.length - 1] : startPt;
    if (!pointsEqual2D(prev, pt, 1e-3)) {
      waypoints.push({ x: pt.x, z: pt.z });
    }
  };

  const maxIter = portals.length * portals.length + 100;
  let iter = 0;

  for (let i = 0; i < portals.length && iter < maxIter; i++, iter++) {
    if (i === portals.length - 1) {
      if (!pointsEqual2D(portalApex, portalLeft) && triArea2(portalApex, portalLeft, goalPt) < -1e-6) {
        pushWaypoint(portalLeft);
        portalApex = portalLeft;
        apexIndex = leftIndex;
        portalLeft = portalApex;
        portalRight = portalApex;
        leftIndex = apexIndex;
        rightIndex = apexIndex;
        i = apexIndex;
        continue;
      }

      if (!pointsEqual2D(portalApex, portalRight) && triArea2(portalApex, portalRight, goalPt) > 1e-6) {
        pushWaypoint(portalRight);
        portalApex = portalRight;
        apexIndex = rightIndex;
        portalLeft = portalApex;
        portalRight = portalApex;
        leftIndex = apexIndex;
        rightIndex = apexIndex;
        i = apexIndex;
        continue;
      }

      break;
    }

    const left = portals[i].left;
    const right = portals[i].right;

    if (triArea2(portalApex, portalRight, right) <= 0) {
      if (pointsEqual2D(portalApex, portalRight) || triArea2(portalApex, portalLeft, right) > 0) {
        portalRight = right;
        rightIndex = i;
      } else {
        pushWaypoint(portalLeft);
        portalApex = portalLeft;
        apexIndex = leftIndex;
        portalLeft = portalApex;
        portalRight = portalApex;
        leftIndex = apexIndex;
        rightIndex = apexIndex;
        i = apexIndex;
        continue;
      }
    }

    if (triArea2(portalApex, portalLeft, left) >= 0) {
      if (pointsEqual2D(portalApex, portalLeft) || triArea2(portalApex, portalRight, left) < 0) {
        portalLeft = left;
        leftIndex = i;
      } else {
        pushWaypoint(portalRight);
        portalApex = portalRight;
        apexIndex = rightIndex;
        portalLeft = portalApex;
        portalRight = portalApex;
        leftIndex = apexIndex;
        rightIndex = apexIndex;
        i = apexIndex;
        continue;
      }
    }
  }

  pushWaypoint(goalPt);

  if (waypoints.length === 0 && !pointsEqual2D(startPt, goalPt, 1e-3)) {
    waypoints.push({ x: goalPt.x, z: goalPt.z });
  }

  return waypoints;
}

function buildObstacleClearanceRing(
  navMesh: NavMesh,
  obs: NavObstacle2D,
  clearance: number,
): ClearanceRingNode[] {
  const hull = computeConvexHull2D(obs.points);
  if (hull.length === 0) return [];

  const effClearance = getObstacleClearance(obs, clearance);
  const r = effClearance * 1.03;
  const rawCandidates: { readonly x: number; readonly z: number; readonly anchor: Vector2D }[] = [];

  if (hull.length === 1) {
    const c = hull[0];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      rawCandidates.push({
        x: c.x + Math.cos(ang) * r,
        z: c.z + Math.sin(ang) * r,
        anchor: c,
      });
    }
  } else if (hull.length === 2) {
    const p0 = hull[0];
    const p1 = hull[1];
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz);

    if (len < 1e-4) {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        rawCandidates.push({
          x: p0.x + Math.cos(ang) * r,
          z: p0.z + Math.sin(ang) * r,
          anchor: p0,
        });
      }
    } else {
      const ux = dx / len;
      const uz = dz / len;
      const nx = -uz;
      const nz = ux;
      const diag = Math.SQRT1_2;

      rawCandidates.push(
        { x: p0.x + nx * r, z: p0.z + nz * r, anchor: p0 },
        { x: p1.x + nx * r, z: p1.z + nz * r, anchor: p1 },
        { x: p1.x + (ux * diag + nx * diag) * r, z: p1.z + (uz * diag + nz * diag) * r, anchor: p1 },
        { x: p1.x + ux * r, z: p1.z + uz * r, anchor: p1 },
        { x: p1.x + (ux * diag - nx * diag) * r, z: p1.z + (uz * diag - nz * diag) * r, anchor: p1 },
        { x: p1.x - nx * r, z: p1.z - nz * r, anchor: p1 },
        { x: p0.x - nx * r, z: p0.z - nz * r, anchor: p0 },
        { x: p0.x + (-ux * diag - nx * diag) * r, z: p0.z + (-uz * diag - nz * diag) * r, anchor: p0 },
        { x: p0.x - ux * r, z: p0.z - uz * r, anchor: p0 },
        { x: p0.x + (-ux * diag + nx * diag) * r, z: p0.z + (-uz * diag + nz * diag) * r, anchor: p0 },
      );
    }
  } else {
    const m = hull.length;
    for (let i = 0; i < m; i++) {
      const prev = hull[(i - 1 + m) % m];
      const curr = hull[i];
      const next = hull[(i + 1) % m];

      const d1x = curr.x - prev.x;
      const d1z = curr.z - prev.z;
      const l1 = Math.hypot(d1x, d1z) || 1;
      const n1x = d1z / l1;
      const n1z = -d1x / l1;

      const d2x = next.x - curr.x;
      const d2z = next.z - curr.z;
      const l2 = Math.hypot(d2x, d2z) || 1;
      const n2x = d2z / l2;
      const n2z = -d2x / l2;

      let bx = n1x + n2x;
      let bz = n1z + n2z;
      const bLen = Math.hypot(bx, bz);
      if (bLen > 1e-4) {
        bx /= bLen;
        bz /= bLen;
      } else {
        bx = n1x;
        bz = n1z;
      }

      rawCandidates.push(
        { x: curr.x + n1x * r, z: curr.z + n1z * r, anchor: curr },
        { x: curr.x + bx * r, z: curr.z + bz * r, anchor: curr },
        { x: curr.x + n2x * r, z: curr.z + n2z * r, anchor: curr },
      );
    }
  }

  const scales = [1.0, 0.85, 0.7, 0.55, 0.4, 0.25, 0.14];
  const walkableNodes: ClearanceRingNode[] = [];

  for (let i = 0; i < rawCandidates.length; i++) {
    const c = rawCandidates[i];
    const dx = c.x - c.anchor.x;
    const dz = c.z - c.anchor.z;

    for (let s = 0; s < scales.length; s++) {
      const px = c.anchor.x + dx * scales[s];
      const pz = c.anchor.z + dz * scales[s];
      if (isPointInsideUnifiedNavMesh(navMesh, px, pz)) {
        const obsDist = closestPointOnObstacle2D(px, pz, obs).dist;
        if (obsDist >= 1.0) {
          walkableNodes.push({ x: px, z: pz, clearanceRatio: scales[s] });
        }
        break;
      }
    }
  }

  return walkableNodes;
}

function findDetourAroundObstacle(
  navMesh: NavMesh,
  a: Vector2D,
  b: Vector2D,
  obs: NavObstacle2D,
  allObstacles: readonly NavObstacle2D[],
  clearance: number,
): Vector2D[] | null {
  const ringNodes = buildObstacleClearanceRing(navMesh, obs, clearance);
  if (ringNodes.length === 0) return null;

  const nodes: (Vector2D & { readonly clearanceRatio?: number })[] = [a, b, ...ringNodes];
  const n = nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const visited = new Uint8Array(n);

  dist[0] = 0;

  for (let step = 0; step < n; step++) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i] < bestD) {
        bestD = dist[i];
        u = i;
      }
    }

    if (u === -1 || u === 1) break;
    visited[u] = 1;

    for (let v = 0; v < n; v++) {
      if (visited[v] || v === u) continue;
      if (u === 0 && v === 1) continue;

      const pU = nodes[u];
      const pV = nodes[v];

      if (!isSegmentWalkableUnified(navMesh, pU, pV)) continue;

      const segToObs = distanceSegmentToObstacle2D(pU, pV, obs);
      if (segToObs.dist < 1.0) {
        const endU = closestPointOnObstacle2D(pU.x, pU.z, obs).dist;
        const endV = closestPointOnObstacle2D(pV.x, pV.z, obs).dist;
        if (Math.min(endU, endV) >= 1.0) continue;
      }

      const edgeLen = dist2D(pU, pV);
      let cost = edgeLen + computeSegmentObstaclePenalty(pU, pV, allObstacles, clearance);

      const ratio = nodes[v].clearanceRatio;
      if (v >= 2 && ratio !== undefined && ratio < 1.0) {
        cost += (1.0 - ratio) * getObstacleClearance(obs, clearance) * 2.0;
      }

      if (dist[u] + cost < dist[v]) {
        dist[v] = dist[u] + cost;
        parent[v] = u;
      }
    }
  }

  if (parent[1] === -1) return null;

  const detour: Vector2D[] = [];
  let cur = parent[1];
  while (cur !== 0 && cur !== -1) {
    detour.push({ x: nodes[cur].x, z: nodes[cur].z });
    cur = parent[cur];
  }
  detour.reverse();
  return detour.length > 0 ? detour : null;
}

function pushIntermediateWaypointsFromObstacles(
  navMesh: NavMesh,
  startPt: Vector2D,
  waypoints: readonly Vector2D[],
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): Vector2D[] {
  if (obstacles.length === 0 || clearance <= 0 || waypoints.length <= 1) {
    return waypoints.map((p) => ({ x: p.x, z: p.z }));
  }

  const adjusted = waypoints.map((p) => ({ x: p.x, z: p.z }));

  for (let i = 0; i < adjusted.length - 1; i++) {
    const curr = adjusted[i];
    const closestInfo = minDistPointToObstacles(curr, obstacles);
    const obsClearance = getObstacleClearance(closestInfo.obstacle, clearance);
    if (!closestInfo.obstacle || !closestInfo.closest || closestInfo.dist >= obsClearance - 0.5) {
      continue;
    }

    const obsPt = closestInfo.closest;
    let dx = curr.x - obsPt.x;
    let dz = curr.z - obsPt.z;
    let len = Math.hypot(dx, dz);

    if (len < 1e-4) {
      const prev = i === 0 ? startPt : adjusted[i - 1];
      const next = adjusted[i + 1];
      const dPrev = dist2D(curr, prev) || 1;
      const dNext = dist2D(curr, next) || 1;
      dx = -((prev.x - curr.x) / dPrev + (next.x - curr.x) / dNext);
      dz = -((prev.z - curr.z) / dPrev + (next.z - curr.z) / dNext);
      len = Math.hypot(dx, dz);
    }

    if (len < 1e-4) continue;
    const ux = dx / len;
    const uz = dz / len;

    const scales = [1.04, 0.88, 0.72, 0.56, 0.4, 0.25];
    for (let s = 0; s < scales.length; s++) {
      const targetDist = obsClearance * scales[s];
      if (targetDist <= closestInfo.dist + 0.5) continue;
      const cand: Vector2D = {
        x: obsPt.x + ux * targetDist,
        z: obsPt.z + uz * targetDist,
      };
      if (isPointInsideUnifiedNavMesh(navMesh, cand.x, cand.z)) {
        const candClearance = minDistPointToObstacles(cand, obstacles).dist;
        if (candClearance > closestInfo.dist + 0.5) {
          adjusted[i] = cand;
          break;
        }
      }
    }
  }

  return adjusted;
}

function enforceObstacleClearanceOnPath(
  navMesh: NavMesh,
  startPt: Vector2D,
  waypoints: readonly Vector2D[],
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): Vector2D[] {
  if (obstacles.length === 0 || clearance <= 0 || waypoints.length === 0) {
    return [...waypoints];
  }

  let current = pushIntermediateWaypointsFromObstacles(navMesh, startPt, waypoints, obstacles, clearance);
  const maxIterations = 12;
  const maxWaypoints = 48;

  for (let iter = 0; iter < maxIterations && current.length < maxWaypoints; iter++) {
    let worstSegIdx = -1;
    let worstObs: NavObstacle2D | null = null;
    let worstViolationDist = Infinity;

    for (let i = 0; i < current.length; i++) {
      const a = i === 0 ? startPt : current[i - 1];
      const b = current[i];

      for (let o = 0; o < obstacles.length; o++) {
        const v = segmentViolatesObstacle(a, b, obstacles[o], clearance, 0.96);
        if (v && v.dist < worstViolationDist) {
          worstViolationDist = v.dist;
          worstSegIdx = i;
          worstObs = obstacles[o];
        }
      }
    }

    if (worstSegIdx === -1 || !worstObs) break;

    const segA = worstSegIdx === 0 ? startPt : current[worstSegIdx - 1];
    const segB = current[worstSegIdx];
    const detour = findDetourAroundObstacle(navMesh, segA, segB, worstObs, obstacles, clearance);
    if (!detour || detour.length === 0) break;

    let detourMinDist = Infinity;
    for (let k = 0; k <= detour.length; k++) {
      const p1 = k === 0 ? segA : detour[k - 1];
      const p2 = k === detour.length ? segB : detour[k];
      const d = distanceSegmentToObstacle2D(p1, p2, worstObs).dist;
      if (d < detourMinDist) detourMinDist = d;
    }

    if (detourMinDist <= worstViolationDist + 0.5) break;

    current = [...current.slice(0, worstSegIdx), ...detour, ...current.slice(worstSegIdx)];
  }

  return current;
}

function applyCornerInset(
  navMesh: NavMesh,
  startPt: Vector2D,
  rawWaypoints: readonly Vector2D[],
  cornerInset: number,
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): Vector2D[] {
  if (cornerInset <= 0 || rawWaypoints.length <= 1) {
    return rawWaypoints.map((p) => ({ x: p.x, z: p.z }));
  }

  const adjusted = rawWaypoints.map((p) => ({ x: p.x, z: p.z }));

  for (let i = 0; i < adjusted.length - 1; i++) {
    const prev = i === 0 ? startPt : adjusted[i - 1];
    const curr = adjusted[i];
    const next = adjusted[i + 1];

    const dPrev = dist2D(curr, prev);
    const dNext = dist2D(curr, next);
    if (dPrev < 1e-3 || dNext < 1e-3) continue;

    const bx = -((prev.x - curr.x) / dPrev + (next.x - curr.x) / dNext);
    const bz = -((prev.z - curr.z) / dPrev + (next.z - curr.z) / dNext);
    const bLen = Math.hypot(bx, bz);
    if (bLen < 1e-4) continue;

    const ux = bx / bLen;
    const uz = bz / bLen;
    const currObsDist = obstacles.length > 0 ? minDistPointToObstacles(curr, obstacles).dist : Infinity;

    const tryOffsets = [cornerInset, cornerInset * 0.7, cornerInset * 0.45, cornerInset * 0.25, 2.0];
    for (const offset of tryOffsets) {
      if (offset <= 0) continue;
      const cand: Vector2D = { x: curr.x + ux * offset, z: curr.z + uz * offset };
      if (
        findTriangleAtXZ(navMesh, cand.x, cand.z, 1e-4) &&
        isSegmentWalkableUnified(navMesh, prev, cand) &&
        isSegmentWalkableUnified(navMesh, cand, next)
      ) {
        if (obstacles.length > 0 && clearance > 0) {
          const candObsInfo = minDistPointToObstacles(cand, obstacles);
          const candObsClearance = getObstacleClearance(candObsInfo.obstacle, clearance);
          if (candObsInfo.dist < candObsClearance && candObsInfo.dist < currObsDist - 0.5) {
            continue;
          }
        }

        adjusted[i] = cand;
        break;
      }
    }
  }

  return adjusted;
}

function smoothPathCorners(
  navMesh: NavMesh,
  startPt: Vector2D,
  waypoints: readonly Vector2D[],
  turnRadius: number,
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): Waypoint2D[] {
  if (turnRadius <= 0 || waypoints.length <= 1) {
    return waypoints.map((p) => ({ x: p.x, z: p.z }));
  }

  const smoothed: Waypoint2D[] = [];
  let prevAnchor: Vector2D = startPt;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const curr = waypoints[i];
    const next = waypoints[i + 1];

    const dPrev = dist2D(curr, prevAnchor);
    const dNext = dist2D(curr, next);
    if (dPrev < 4 || dNext < 4) {
      smoothed.push({ x: curr.x, z: curr.z });
      prevAnchor = curr;
      continue;
    }

    const uxPrev = (prevAnchor.x - curr.x) / dPrev;
    const uzPrev = (prevAnchor.z - curr.z) / dPrev;
    const uxNext = (next.x - curr.x) / dNext;
    const uzNext = (next.z - curr.z) / dNext;

    const dot = Math.max(-1, Math.min(1, uxPrev * uxNext + uzPrev * uzNext));
    if (dot < -0.985) {
      smoothed.push({ x: curr.x, z: curr.z });
      prevAnchor = curr;
      continue;
    }

    const nextLimit = i === waypoints.length - 2 ? dNext * 0.85 : dNext * 0.45;
    const maxDist = Math.min(turnRadius, dPrev * 0.85, nextLimit);
    if (maxDist < 4) {
      smoothed.push({ x: curr.x, z: curr.z });
      prevAnchor = curr;
      continue;
    }

    let acceptedArc: Waypoint2D[] | null = null;
    const scales = [1.0, 0.7, 0.45, 0.25];
    const closestObsInfo =
      obstacles.length > 0
        ? minDistPointToObstacles(curr, obstacles)
        : { dist: Infinity, closest: null, obstacle: null };
    const currObsDist = closestObsInfo.dist;
    const currObsClearance = getObstacleClearance(closestObsInfo.obstacle, clearance);

    let outDirX = 0;
    let outDirZ = 0;
    if (closestObsInfo.closest && currObsDist < currObsClearance * 1.6) {
      const odx = curr.x - closestObsInfo.closest.x;
      const odz = curr.z - closestObsInfo.closest.z;
      const oLen = Math.hypot(odx, odz);
      if (oLen > 1e-4) {
        outDirX = odx / oLen;
        outDirZ = odz / oLen;
      }
    }

    const pushFactors =
      (outDirX !== 0 || outDirZ !== 0) && clearance > 0 ? [0, 0.18, 0.35, 0.52, 0.7] : [0];

    for (const scale of scales) {
      const d = maxDist * scale;
      if (d < 3) continue;

      const pIn: Vector2D = { x: curr.x + uxPrev * d, z: curr.z + uzPrev * d };
      const pOut: Vector2D = { x: curr.x + uxNext * d, z: curr.z + uzNext * d };
      if (!isSegmentWalkableUnified(navMesh, prevAnchor, pIn)) continue;

      let minArcClearance = 0;
      if (obstacles.length > 0 && clearance > 0) {
        const pInObsDist = minDistPointToObstacles(pIn, obstacles).dist;
        const pOutObsDist = minDistPointToObstacles(pOut, obstacles).dist;
        const minEndpointDist = Math.min(currObsDist, pInObsDist, pOutObsDist);
        minArcClearance = Math.min(currObsClearance * 0.92, Math.max(1.0, minEndpointDist - 0.5));
      }

      const segments = Math.max(4, Math.min(10, Math.ceil(d / 6)));

      for (const pushFactor of pushFactors) {
        const pushDist = currObsClearance * pushFactor;
        const ctrlX = curr.x + outDirX * pushDist;
        const ctrlZ = curr.z + outDirZ * pushDist;

        const arcPts: Waypoint2D[] = [];
        let valid = true;

        for (let s = 0; s <= segments; s++) {
          const t = s / segments;
          const inv = 1 - t;
          const x = inv * inv * pIn.x + 2 * inv * t * ctrlX + t * t * pOut.x;
          const z = inv * inv * pIn.z + 2 * inv * t * ctrlZ + t * t * pOut.z;

          if (!isPointInsideUnifiedNavMesh(navMesh, x, z)) {
            valid = false;
            break;
          }

          if (obstacles.length > 0 && clearance > 0) {
            const ptObsDist = minDistPointToObstacles({ x, z }, obstacles).dist;
            if (ptObsDist < minArcClearance) {
              valid = false;
              break;
            }
          }

          const pt: Waypoint2D = { x, z, isCurve: true };
          if (arcPts.length > 0 && !isSegmentWalkableUnified(navMesh, arcPts[arcPts.length - 1], pt)) {
            valid = false;
            break;
          }

          arcPts.push(pt);
        }

        if (valid) {
          acceptedArc = arcPts;
          break;
        }
      }

      if (acceptedArc) break;
    }

    if (acceptedArc) {
      for (const pt of acceptedArc) {
        smoothed.push(pt);
      }
      prevAnchor = acceptedArc[acceptedArc.length - 1];
    } else {
      smoothed.push({ x: curr.x, z: curr.z });
      prevAnchor = curr;
    }
  }

  smoothed.push({
    x: waypoints[waypoints.length - 1].x,
    z: waypoints[waypoints.length - 1].z,
  });

  return smoothed;
}

function shortcutWaypointsWithUnifiedLoS(
  navMesh: NavMesh,
  startPt: Vector2D,
  waypoints: readonly Vector2D[],
  obstacles: readonly NavObstacle2D[],
  clearance: number,
): Vector2D[] {
  if (waypoints.length <= 1) return [...waypoints];

  const simplified: Vector2D[] = [];
  let current = startPt;
  let i = 0;

  while (i < waypoints.length) {
    let furthest = i;
    for (let j = waypoints.length - 1; j > i; j--) {
      if (
        isSegmentWalkableUnified(navMesh, current, waypoints[j]) &&
        isSegmentClearOfObstacles(current, waypoints[j], obstacles, clearance)
      ) {
        furthest = j;
        break;
      }
    }

    simplified.push(waypoints[furthest]);
    current = waypoints[furthest];
    i = furthest + 1;
  }

  return simplified;
}

/**
 * Computes the shortest walkable path inside the NavMesh from startPos to goalPos.
 */
export function findNavPath(
  navMesh: NavMesh | null | undefined,
  startPos: Vector2D,
  goalPos: Vector2D,
  options: NavPathOptions = {},
): NavWaypoint[] | null {
  if (!navMesh || navMesh.triangles.length === 0) return null;

  const {
    goalFaceIndex = -1,
    cornerInset = 2.0,
    turnRadius = 48.0,
    obstacles = [],
    obstacleClearance = 0,
  } = options;

  const validObstacles = obstacles.filter((o) => o.points.length > 0);
  const clearance = validObstacles.length > 0 ? Math.max(0, obstacleClearance) : 0;

  const startInside = findTriangleAtXZ(navMesh, startPos.x, startPos.z, 1e-2);
  const startInfo = startInside
    ? { tri: startInside, x: startPos.x, z: startPos.z }
    : findNearestPointOnNavMesh(navMesh, startPos.x, startPos.z);

  if (!startInfo) return null;

  let goalTri = null;
  let goalPt: Vector2D = { x: goalPos.x, z: goalPos.z };

  if (goalFaceIndex >= 0 && navMesh.faceToTri.has(goalFaceIndex)) {
    goalTri = navMesh.triangles[navMesh.faceToTri.get(goalFaceIndex)!];
  } else {
    const goalInside = findTriangleAtXZ(navMesh, goalPos.x, goalPos.z, 1e-2);
    if (goalInside) {
      goalTri = goalInside;
    } else {
      const nearestGoal = findNearestPointOnNavMesh(navMesh, goalPos.x, goalPos.z);
      if (nearestGoal) {
        goalTri = nearestGoal.tri;
        goalPt = { x: nearestGoal.x, z: nearestGoal.z };
      }
    }
  }

  if (!goalTri) return null;

  const startPt: Vector2D = { x: startInfo.x, z: startInfo.z };

  if (pointsEqual2D(startPt, goalPt, 1e-3)) {
    return [{ x: goalPt.x, y: navMesh.floorY, z: goalPt.z }];
  }

  let baseWaypoints: Vector2D[];

  if (isSegmentWalkableUnified(navMesh, startPt, goalPt) || startInfo.tri.id === goalTri.id) {
    if (isSegmentClearOfObstacles(startPt, goalPt, validObstacles, clearance)) {
      return [{ x: goalPt.x, y: navMesh.floorY, z: goalPt.z }];
    }

    baseWaypoints = [{ x: goalPt.x, z: goalPt.z }];
  } else {
    const channelLinks = findTriangleChannelAStar(
      navMesh,
      startInfo.tri.id,
      goalTri.id,
      startPt,
      goalPt,
      validObstacles,
      clearance,
    );
    if (!channelLinks) return null;

    const rawWaypoints = funnelStringPull(startPt, goalPt, channelLinks);
    const simplifiedWaypoints = shortcutWaypointsWithUnifiedLoS(
      navMesh,
      startPt,
      rawWaypoints,
      validObstacles,
      clearance,
    );
    baseWaypoints = applyCornerInset(
      navMesh,
      startPt,
      simplifiedWaypoints,
      cornerInset,
      validObstacles,
      clearance,
    );
  }

  let clearedWaypoints = baseWaypoints;
  if (validObstacles.length > 0 && clearance > 0) {
    clearedWaypoints = enforceObstacleClearanceOnPath(
      navMesh,
      startPt,
      baseWaypoints,
      validObstacles,
      clearance,
    );
    clearedWaypoints = shortcutWaypointsWithUnifiedLoS(
      navMesh,
      startPt,
      clearedWaypoints,
      validObstacles,
      clearance,
    );
  }

  const finalWaypoints = smoothPathCorners(
    navMesh,
    startPt,
    clearedWaypoints,
    turnRadius,
    validObstacles,
    clearance,
  );

  return finalWaypoints.map((pt) => ({
    x: pt.x,
    y: navMesh.floorY,
    z: pt.z,
    isCurve: Boolean(pt.isCurve),
  }));
}
