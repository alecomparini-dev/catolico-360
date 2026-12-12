import { describe, expect, it } from 'vitest';
import type { NavObstacle2D } from '@domain/entities/NavMesh';
import {
  computeDistanceToFootprint2D,
  computeFacingYawRad,
  computeInteractionExitThreshold,
  computeInteractiveProximityIntensity,
  findInteractiveObjectsInProximity,
  hasAvatarLeftInteractionZone,
  isAvatarWithinProximity,
  resolveInteractionApproachDestination,
} from '@domain/services/InteractiveObjectApproachService';
import { buildNavMeshFromGeometryData } from '@domain/services/NavMeshBuilder';

function createSquareNavMesh(halfSize = 300, floorY = -150) {
  const positions = new Float32Array([
    -halfSize, floorY, -halfSize,
    halfSize, floorY, -halfSize,
    halfSize, floorY, halfSize,
    -halfSize, floorY, halfSize,
  ]);
  const indices = [0, 1, 2, 0, 2, 3];
  return buildNavMeshFromGeometryData(positions, indices, floorY);
}

function createBoxFootprint(cx: number, cz: number, halfW: number, halfD: number) {
  return [
    { x: cx - halfW, z: cz - halfD },
    { x: cx + halfW, z: cz - halfD },
    { x: cx + halfW, z: cz + halfD },
    { x: cx - halfW, z: cz + halfD },
  ];
}

describe('InteractiveObjectApproachService', () => {
  it('computes 2D distance to footprint edge and detects inside points', () => {
    const footprint = createBoxFootprint(0, 0, 20, 20);

    const outside = computeDistanceToFootprint2D({ x: 50, z: 0 }, footprint, { x: 0, z: 0 });
    expect(outside.isInside).toBe(false);
    expect(outside.distance).toBeCloseTo(30, 3);
    expect(outside.closestPoint.x).toBeCloseTo(20, 3);
    expect(outside.closestPoint.z).toBeCloseTo(0, 3);

    const inside = computeDistanceToFootprint2D({ x: 5, z: 5 }, footprint, { x: 0, z: 0 });
    expect(inside.isInside).toBe(true);
    expect(inside.distance).toBe(0);
  });

  it('approaches an object from the avatar incoming angle with breathing space', () => {
    const navMesh = createSquareNavMesh(400);
    const tvFootprint = createBoxFootprint(0, 0, 30, 10);

    // Avatar approaching from the East (+X)
    const fromEast = resolveInteractionApproachDestination({
      avatarPos: { x: 250, z: 0 },
      targetCenter: { x: 0, z: 0 },
      targetFootprint: tvFootprint,
      approachRadius: 90,
      navMesh,
      obstacles: [],
      obstacleClearance: 24,
    });

    expect(fromEast).not.toBeNull();
    expect(fromEast!.alreadyInRange).toBe(false);
    expect(fromEast!.usedFallback).toBe(false);
    // Edge is at x=30, + 90 radius => x=120, z=0
    expect(fromEast!.destination.x).toBeCloseTo(120, 2);
    expect(fromEast!.destination.z).toBeCloseTo(0, 2);

    // Avatar approaching from the South (+Z)
    const fromSouth = resolveInteractionApproachDestination({
      avatarPos: { x: 0, z: 220 },
      targetCenter: { x: 0, z: 0 },
      targetFootprint: tvFootprint,
      approachRadius: 90,
      navMesh,
      obstacles: [],
      obstacleClearance: 24,
    });

    expect(fromSouth).not.toBeNull();
    expect(fromSouth!.destination.x).toBeCloseTo(0, 2);
    // Edge is at z=10, + 90 radius => z=100
    expect(fromSouth!.destination.z).toBeCloseTo(100, 2);
  });

  it('keeps avatar in place and returns alreadyInRange when already within approachRadius', () => {
    const navMesh = createSquareNavMesh(400);
    const tvFootprint = createBoxFootprint(0, 0, 20, 10);

    const result = resolveInteractionApproachDestination({
      avatarPos: { x: 0, z: 80 }, // 70cm from edge, within 90cm radius
      targetCenter: { x: 0, z: 0 },
      targetFootprint: tvFootprint,
      approachRadius: 90,
      navMesh,
      obstacles: [],
      obstacleClearance: 24,
    });

    expect(result).not.toBeNull();
    expect(result!.alreadyInRange).toBe(true);
    expect(result!.destination.x).toBeCloseTo(0, 3);
    expect(result!.destination.z).toBeCloseTo(80, 3);
  });

  it('resolves a valid walkable point for a TV mounted on a wall outside the floor polygon', () => {
    const navMesh = createSquareNavMesh(200);
    // TV is mounted on the north wall at z = -220 (outside the [-200, 200] floor)
    const tvFootprint = createBoxFootprint(0, -220, 40, 8);

    const result = resolveInteractionApproachDestination({
      avatarPos: { x: 50, z: 100 },
      targetCenter: { x: 0, z: -220 },
      targetFootprint: tvFootprint,
      approachRadius: 90,
      navMesh,
      obstacles: [],
      obstacleClearance: 24,
    });

    expect(result).not.toBeNull();
    expect(result!.alreadyInRange).toBe(false);
    expect(result!.destination.z).toBeGreaterThanOrEqual(-200);
    expect(result!.destination.z).toBeLessThanOrEqual(200);
  });

  it('avoids a parent table obstacle when approaching a smaller interactive object on top of it', () => {
    const navMesh = createSquareNavMesh(400);
    // Remote control is small (10x10) sitting at center of a larger table (80x80)
    const remoteFootprint = createBoxFootprint(0, 0, 5, 5);
    const tableObstacle: NavObstacle2D = {
      points: createBoxFootprint(0, 0, 60, 60),
      clearanceScale: 1,
    };

    const result = resolveInteractionApproachDestination({
      avatarPos: { x: 240, z: 0 },
      targetCenter: { x: 0, z: 0 },
      targetFootprint: remoteFootprint,
      approachRadius: 40, // 40cm from remote would still be INSIDE the 60cm half-width table!
      navMesh,
      obstacles: [tableObstacle],
      obstacleClearance: 25,
    });

    expect(result).not.toBeNull();
    expect(result!.alreadyInRange).toBe(false);
    // Destination must be outside the table's x=60 edge!
    expect(result!.destination.x).toBeGreaterThan(60);
  });

  it('detects proximity for multiple interactive objects and ignores disabled ones', () => {
    const tvFootprint = createBoxFootprint(0, 0, 20, 10);
    const lampFootprint = createBoxFootprint(120, 0, 15, 15);
    const disabledFootprint = createBoxFootprint(40, 0, 10, 10);

    expect(isAvatarWithinProximity({ x: 0, z: 80 }, tvFootprint, { x: 0, z: 0 }, 90)).toBe(true);
    expect(isAvatarWithinProximity({ x: 0, z: 250 }, tvFootprint, { x: 0, z: 0 }, 90)).toBe(false);

    const nearIds = findInteractiveObjectsInProximity(
      { x: 55, z: 0 },
      [
        { id: 'tv', center: { x: 0, z: 0 }, footprint: tvFootprint, approachRadius: 60, enabled: true },
        { id: 'lamp', center: { x: 120, z: 0 }, footprint: lampFootprint, approachRadius: 60, enabled: true },
        { id: 'disabled-obj', center: { x: 40, z: 0 }, footprint: disabledFootprint, approachRadius: 90, enabled: false },
      ],
    );

    expect(nearIds).toEqual(['tv', 'lamp']);
  });

  it('computes smooth proximity highlight intensity for wall-mounted or tabletop objects without hover', () => {
    // TV on a wall with small approachRadius (25cm), closest walkable floor ~83cm away
    const tvFootprint = createBoxFootprint(184, 116, 10, 10);
    const center = { x: 184, z: 116 };

    // Inside approachRadius + 20 -> full intensity (1.0)
    expect(computeInteractiveProximityIntensity({ x: 150, z: 116 }, tvFootprint, center, 25)).toBe(1);

    // Standing at the closest walkable floor point (~83cm from edge) -> visible smooth glow (> 0.35)
    const atFloorEdge = computeInteractiveProximityIntensity({ x: 91, z: 116 }, tvFootprint, center, 25);
    expect(atFloorEdge).toBeGreaterThan(0.35);
    expect(atFloorEdge).toBeLessThan(1);

    // Across the room (~250cm away) -> completely invisible (0)
    expect(computeInteractiveProximityIntensity({ x: -80, z: 116 }, tvFootprint, center, 25)).toBe(0);
  });

  it('computes facing yaw angle using Three.js forward (+Z) convention', () => {
    expect(computeFacingYawRad({ x: 0, z: 0 }, { x: 0, z: 100 })).toBeCloseTo(0, 5);
    expect(computeFacingYawRad({ x: 0, z: 0 }, { x: 100, z: 0 })).toBeCloseTo(Math.PI / 2, 5);
    expect(computeFacingYawRad({ x: 0, z: 0 }, { x: -100, z: 0 })).toBeCloseTo(-Math.PI / 2, 5);
  });

  it('computes exit threshold and detects when avatar leaves the interaction zone', () => {
    const footprint = createBoxFootprint(0, 0, 20, 10);
    const center = { x: 0, z: 0 };

    // Normal arrival at 95cm from edge (approachRadius = 95, leaveMargin = 25 => exitThreshold = 120)
    const threshold = computeInteractionExitThreshold({
      approachRadius: 95,
      arrivalPoint: { x: 0, z: 105 },
      targetFootprint: footprint,
      targetCenter: center,
    });
    expect(threshold).toBeCloseTo(120, 3);

    // Still inside exit threshold
    expect(hasAvatarLeftInteractionZone({ x: 0, z: 110 }, footprint, center, threshold)).toBe(false);
    expect(hasAvatarLeftInteractionZone({ x: 0, z: 130 }, footprint, center, threshold)).toBe(false);

    // Moved past 120cm from edge (z = 10 + 125 = 135)
    expect(hasAvatarLeftInteractionZone({ x: 0, z: 135 }, footprint, center, threshold)).toBe(true);

    // Fallback arrival slightly beyond approachRadius (e.g. 130cm from edge) preserves buffer
    const fallbackThreshold = computeInteractionExitThreshold({
      approachRadius: 95,
      arrivalPoint: { x: 0, z: 140 },
      targetFootprint: footprint,
      targetCenter: center,
    });
    expect(fallbackThreshold).toBeCloseTo(155, 3);
    expect(hasAvatarLeftInteractionZone({ x: 0, z: 145 }, footprint, center, fallbackThreshold)).toBe(false);
    expect(hasAvatarLeftInteractionZone({ x: 0, z: 170 }, footprint, center, fallbackThreshold)).toBe(true);
  });
});
