import type { NavMesh, NavObstacle2D } from '@domain/entities/NavMesh';
import {
  findNearestPointOnNavMesh,
  isPointInsideUnifiedNavMesh,
} from '@domain/services/NavMeshBuilder';
import { minDistPointToObstacles } from '@domain/services/ObstacleCollisionService';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import {
  closestPointOnSegment2D,
  degToRad,
  dist2D,
  distSq2D,
  pointInPolygon2D,
} from '@shared/math/geometry2d';

export interface FootprintDistanceResult {
  readonly distance: number;
  readonly closestPoint: Vector2D;
  readonly isInside: boolean;
}

export interface ResolveApproachParams {
  readonly avatarPos: Vector2D;
  readonly targetCenter: Vector2D;
  readonly targetFootprint: readonly Vector2D[];
  readonly approachRadius: number;
  readonly navMesh: NavMesh;
  readonly obstacles: readonly NavObstacle2D[];
  readonly obstacleClearance: number;
  readonly alreadyInRangeTolerance?: number;
  readonly cameraZoneCenter?: Vector2D;
  readonly cameraZoneRadius?: number;
}

export interface ResolvedApproachDestination {
  readonly destination: Vector2D;
  readonly faceTarget: Vector2D;
  readonly alreadyInRange: boolean;
  readonly usedFallback: boolean;
}

export interface InteractiveProximityCandidate {
  readonly id: string;
  readonly center: Vector2D;
  readonly footprint: readonly Vector2D[];
  readonly approachRadius: number;
  readonly enabled: boolean;
}

const ANGLE_SEARCH_OFFSETS_DEG = [
  0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90, 110, -110, 135, -135, 160, -160, 180,
] as const;

const RADIAL_SEARCH_MULTIPLIERS = [1.0, 1.2, 1.45, 0.85, 1.75, 2.15, 2.6] as const;

const DEFAULT_IN_RANGE_TOLERANCE = 18;
const DEFAULT_PROXIMITY_MARGIN = 12;
export const DEFAULT_INTERACTION_LEAVE_MARGIN = 25;
export const DEFAULT_PROXIMITY_DISCOVERY_BUFFER = 80;

/**
 * Computes the 2D distance from a point on the XZ plane to an object's 2D footprint polygon.
 * Falls back to the object center if the footprint has fewer than 2 points.
 */
export function computeDistanceToFootprint2D(
  point: Vector2D,
  footprint: readonly Vector2D[],
  fallbackCenter: Vector2D,
): FootprintDistanceResult {
  if (footprint.length === 0) {
    return {
      distance: dist2D(point, fallbackCenter),
      closestPoint: fallbackCenter,
      isInside: false,
    };
  }

  if (footprint.length === 1) {
    return {
      distance: dist2D(point, footprint[0]),
      closestPoint: footprint[0],
      isInside: false,
    };
  }

  const isInside = footprint.length >= 3 && pointInPolygon2D(point.x, point.z, footprint);
  let bestPoint: Vector2D = footprint[0];
  let bestDistSq = Infinity;

  const count = footprint.length;
  for (let i = 0; i < count; i++) {
    const a = footprint[i];
    const b = footprint[(i + 1) % count];
    const cp = closestPointOnSegment2D(point.x, point.z, a.x, a.z, b.x, b.z);
    const dSq = distSq2D(point, cp);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestPoint = cp;
    }
  }

  return {
    distance: isInside ? 0 : Math.sqrt(bestDistSq),
    closestPoint: bestPoint,
    isInside,
  };
}

/**
 * Checks whether the avatar is currently within the proximity/approach radius of an interactive object.
 */
export function isAvatarWithinProximity(
  avatarPos: Vector2D,
  footprint: readonly Vector2D[],
  center: Vector2D,
  approachRadius: number,
  margin = DEFAULT_PROXIMITY_MARGIN,
): boolean {
  const { distance } = computeDistanceToFootprint2D(avatarPos, footprint, center);
  return distance <= approachRadius + margin;
}

export interface ComputeExitThresholdParams {
  readonly approachRadius: number;
  readonly arrivalPoint: Vector2D;
  readonly targetFootprint: readonly Vector2D[];
  readonly targetCenter: Vector2D;
  readonly leaveMargin?: number;
}

/**
 * Computes the exit distance threshold for an arrived interaction.
 * Accounts for fallback approach points that may sit slightly beyond `approachRadius`,
 * plus a hysteresis buffer so standing near the edge does not immediately close the menu.
 */
export function computeInteractionExitThreshold(params: ComputeExitThresholdParams): number {
  const {
    approachRadius,
    arrivalPoint,
    targetFootprint,
    targetCenter,
    leaveMargin = DEFAULT_INTERACTION_LEAVE_MARGIN,
  } = params;
  const { distance } = computeDistanceToFootprint2D(arrivalPoint, targetFootprint, targetCenter);
  return Math.max(approachRadius, distance) + Math.max(0, leaveMargin);
}

/**
 * Checks whether the avatar has moved outside the active interaction's exit threshold.
 */
export function hasAvatarLeftInteractionZone(
  avatarPos: Vector2D,
  targetFootprint: readonly Vector2D[],
  targetCenter: Vector2D,
  exitThreshold: number,
): boolean {
  const { distance } = computeDistanceToFootprint2D(avatarPos, targetFootprint, targetCenter);
  return distance > exitThreshold;
}

/**
 * Returns a normalized proximity highlight intensity in [0, 1] for an interactive object.
 * Works naturally on both mobile (touch/joystick) and desktop (no mouse hover required):
 * - Inside `approachRadius + 20`: full subtle highlight (1.0)
 * - Within `discoveryBuffer` beyond that (handles wall-mounted TVs and tabletop items):
 *   smoothly ramps from 0.35 up to 1.0 as the avatar gets closer
 * - Beyond that: 0 (invisible)
 */
export function computeInteractiveProximityIntensity(
  avatarPos: Vector2D,
  footprint: readonly Vector2D[],
  center: Vector2D,
  approachRadius: number,
  discoveryBuffer = DEFAULT_PROXIMITY_DISCOVERY_BUFFER,
): number {
  const { distance } = computeDistanceToFootprint2D(avatarPos, footprint, center);
  const fullZone = approachRadius + 20;
  if (distance <= fullZone) {
    return 1;
  }

  const maxZone = fullZone + Math.max(0, discoveryBuffer);
  if (distance >= maxZone || discoveryBuffer <= 0) {
    return 0;
  }

  const t = 1 - (distance - fullZone) / discoveryBuffer;
  return 0.35 + t * 0.65;
}

/**
 * Returns the IDs of all enabled interactive objects whose proximity radius contains the avatar.
 */
export function findInteractiveObjectsInProximity(
  avatarPos: Vector2D,
  candidates: readonly InteractiveProximityCandidate[],
  margin = DEFAULT_PROXIMITY_MARGIN,
): string[] {
  const result: string[] = [];
  for (const candidate of candidates) {
    if (!candidate.enabled) continue;
    if (
      isAvatarWithinProximity(
        avatarPos,
        candidate.footprint,
        candidate.center,
        candidate.approachRadius,
        margin,
      )
    ) {
      result.push(candidate.id);
    }
  }
  return result;
}

/**
 * Computes the avatar yaw angle (radians) to face `targetPos` from `fromPos`.
 * Matches Three.js avatar forward (+Z) convention: atan2(dx, dz).
 */
export function computeFacingYawRad(fromPos: Vector2D, targetPos: Vector2D): number {
  const dx = targetPos.x - fromPos.x;
  const dz = targetPos.z - fromPos.z;
  if (dx * dx + dz * dz < 1e-8) return 0;
  return Math.atan2(dx, dz);
}

function isInsideCameraZone(
  point: Vector2D,
  cameraZoneCenter?: Vector2D,
  cameraZoneRadius?: number,
): boolean {
  if (!cameraZoneCenter || !cameraZoneRadius || cameraZoneRadius <= 0) {
    return false;
  }
  return distSq2D(point, cameraZoneCenter) < cameraZoneRadius * cameraZoneRadius;
}

function isCandidateWalkable(
  point: Vector2D,
  navMesh: NavMesh,
  obstacles: readonly NavObstacle2D[],
  minObstacleMargin: number,
  cameraZoneCenter?: Vector2D,
  cameraZoneRadius?: number,
): boolean {
  if (!isPointInsideUnifiedNavMesh(navMesh, point.x, point.z)) {
    return false;
  }
  if (isInsideCameraZone(point, cameraZoneCenter, cameraZoneRadius)) {
    return false;
  }
  if (obstacles.length > 0 && minObstacleMargin > 0) {
    const obstacleDist = minDistPointToObstacles(point, obstacles);
    if (obstacleDist.dist < minObstacleMargin) {
      return false;
    }
  }
  return true;
}

function rotateDirection2D(dir: Vector2D, angleRad: number): Vector2D {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: dir.x * c - dir.z * s,
    z: dir.x * s + dir.z * c,
  };
}

/**
 * Resolves the walkable destination point on the floor for an avatar approaching an interactive object.
 *
 * Preserves the avatar's incoming angle toward the object, keeping a breathing space ("suspiro")
 * of `approachRadius` from the object's footprint edge. If that ideal point falls outside the floor
 * polygon or inside another obstacle (e.g. a TV on the wall or a remote control on a table),
 * searches angular and radial offsets prioritizing the smallest deviation from the avatar's angle.
 */
export function resolveInteractionApproachDestination(
  params: ResolveApproachParams,
): ResolvedApproachDestination | null {
  const {
    avatarPos,
    targetCenter,
    targetFootprint,
    approachRadius,
    navMesh,
    obstacles,
    obstacleClearance,
    alreadyInRangeTolerance = DEFAULT_IN_RANGE_TOLERANCE,
    cameraZoneCenter,
    cameraZoneRadius,
  } = params;

  const footprintDist = computeDistanceToFootprint2D(avatarPos, targetFootprint, targetCenter);

  // If the avatar is already close enough and standing on valid walkable floor, stay put and face the object.
  if (
    !footprintDist.isInside &&
    footprintDist.distance <= approachRadius + alreadyInRangeTolerance &&
    isPointInsideUnifiedNavMesh(navMesh, avatarPos.x, avatarPos.z)
  ) {
    return {
      destination: { x: avatarPos.x, z: avatarPos.z },
      faceTarget: targetCenter,
      alreadyInRange: true,
      usedFallback: false,
    };
  }

  // Primary approach direction: from object edge/center toward the avatar's current position.
  let dirX = avatarPos.x - footprintDist.closestPoint.x;
  let dirZ = avatarPos.z - footprintDist.closestPoint.z;
  let dirLen = Math.hypot(dirX, dirZ);

  if (dirLen < 1e-4) {
    dirX = avatarPos.x - targetCenter.x;
    dirZ = avatarPos.z - targetCenter.z;
    dirLen = Math.hypot(dirX, dirZ);
  }

  const baseDir: Vector2D =
    dirLen >= 1e-4 ? { x: dirX / dirLen, z: dirZ / dirLen } : { x: 0, z: 1 };

  const effectiveRadius = Math.max(approachRadius, obstacleClearance * 0.85);
  const strictObstacleMargin = Math.max(8, obstacleClearance * 0.55);

  // Anchor from the object's closest footprint edge along the avatar's incoming direction.
  const anchor = footprintDist.closestPoint;

  // 1. Direct ideal point along the avatar's exact angle
  const idealPoint: Vector2D = {
    x: anchor.x + baseDir.x * effectiveRadius,
    z: anchor.z + baseDir.z * effectiveRadius,
  };

  if (
    isCandidateWalkable(
      idealPoint,
      navMesh,
      obstacles,
      strictObstacleMargin,
      cameraZoneCenter,
      cameraZoneRadius,
    )
  ) {
    return {
      destination: idealPoint,
      faceTarget: targetCenter,
      alreadyInRange: false,
      usedFallback: false,
    };
  }

  // 2. Angular + radial ring search around the object, scoring minimal angle deviation + close radius
  let bestCandidate: Vector2D | null = null;
  let bestScore = Infinity;

  for (const mult of RADIAL_SEARCH_MULTIPLIERS) {
    const radius = effectiveRadius * mult;
    for (const angleDeg of ANGLE_SEARCH_OFFSETS_DEG) {
      const dir = angleDeg === 0 ? baseDir : rotateDirection2D(baseDir, degToRad(angleDeg));
      // When searching around the object at non-zero angles, anchor from the edge in that direction
      // by projecting a probe outward from targetCenter and finding its footprint edge point.
      const probe: Vector2D = {
        x: targetCenter.x + dir.x * (radius + 200),
        z: targetCenter.z + dir.z * (radius + 200),
      };
      const edgeForDir =
        angleDeg === 0
          ? anchor
          : computeDistanceToFootprint2D(probe, targetFootprint, targetCenter).closestPoint;

      const candidate: Vector2D = {
        x: edgeForDir.x + dir.x * radius,
        z: edgeForDir.z + dir.z * radius,
      };

      if (
        !isCandidateWalkable(
          candidate,
          navMesh,
          obstacles,
          strictObstacleMargin,
          cameraZoneCenter,
          cameraZoneRadius,
        )
      ) {
        continue;
      }

      const anglePenalty = Math.abs(angleDeg) * 1.4;
      const radialPenalty = Math.abs(mult - 1.0) * 120;
      const travelPenalty = dist2D(avatarPos, candidate) * 0.08;
      const score = anglePenalty + radialPenalty + travelPenalty;

      if (score < bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }
  }

  if (bestCandidate) {
    return {
      destination: bestCandidate,
      faceTarget: targetCenter,
      alreadyInRange: false,
      usedFallback: true,
    };
  }

  // 3. Last-resort fallback: nearest valid walkable point on the NavMesh to the ideal point
  const nearest = findNearestPointOnNavMesh(navMesh, idealPoint.x, idealPoint.z);
  if (!nearest) {
    return null;
  }

  return {
    destination: { x: nearest.x, z: nearest.z },
    faceTarget: targetCenter,
    alreadyInRange: false,
    usedFallback: true,
  };
}
