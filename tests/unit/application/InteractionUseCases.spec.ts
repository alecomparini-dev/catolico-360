import { describe, expect, it } from 'vitest';
import { EvaluateInteractionLeaveUseCase } from '@application/use-cases/interaction/EvaluateInteractionLeaveUseCase';
import { EvaluateInteractiveProximityUseCase } from '@application/use-cases/interaction/EvaluateInteractiveProximityUseCase';
import { ResolveInteractionApproachUseCase } from '@application/use-cases/interaction/ResolveInteractionApproachUseCase';
import { buildNavMeshFromGeometryData } from '@domain/services/NavMeshBuilder';

describe('Interaction Use Cases', () => {
  it('ResolveInteractionApproachUseCase delegates approach calculation cleanly', () => {
    const floorY = -150;
    const positions = new Float32Array([
      -300, floorY, -300,
      300, floorY, -300,
      300, floorY, 300,
      -300, floorY, 300,
    ]);
    const navMesh = buildNavMeshFromGeometryData(positions, [0, 1, 2, 0, 2, 3], floorY);

    const useCase = new ResolveInteractionApproachUseCase();
    const res = useCase.execute({
      avatarPos: { x: 0, z: 220 },
      targetCenter: { x: 0, z: 0 },
      targetFootprint: [
        { x: -20, z: -10 },
        { x: 20, z: -10 },
        { x: 20, z: 10 },
        { x: -20, z: 10 },
      ],
      approachRadius: 80,
      navMesh,
      obstacles: [],
      obstacleClearance: 20,
    });

    expect(res).not.toBeNull();
    expect(res!.destination.x).toBeCloseTo(0, 2);
    expect(res!.destination.z).toBeCloseTo(90, 2);
  });

  it('EvaluateInteractiveProximityUseCase returns nearby enabled interactive object IDs', () => {
    const useCase = new EvaluateInteractiveProximityUseCase();
    const nearby = useCase.execute({
      avatarPos: { x: 0, z: 75 },
      candidates: [
        {
          id: 'tv',
          center: { x: 0, z: 0 },
          footprint: [
            { x: -20, z: -10 },
            { x: 20, z: -10 },
            { x: 20, z: 10 },
            { x: -20, z: 10 },
          ],
          approachRadius: 80,
          enabled: true,
        },
        {
          id: 'far-door',
          center: { x: 250, z: 250 },
          footprint: [],
          approachRadius: 80,
          enabled: true,
        },
      ],
    });

    expect(nearby).toEqual(['tv']);
  });

  it('EvaluateInteractionLeaveUseCase detects when avatar leaves active interaction zone', () => {
    const useCase = new EvaluateInteractionLeaveUseCase();
    const footprint = [
      { x: -20, z: -10 },
      { x: 20, z: -10 },
      { x: 20, z: 10 },
      { x: -20, z: 10 },
    ];
    const center = { x: 0, z: 0 };

    const exitThreshold = useCase.computeExitThreshold({
      approachRadius: 95,
      arrivalPoint: { x: 0, z: 105 },
      targetFootprint: footprint,
      targetCenter: center,
    });

    expect(
      useCase.hasLeftZone({
        avatarPos: { x: 0, z: 115 },
        targetFootprint: footprint,
        targetCenter: center,
        exitThreshold,
      }),
    ).toBe(false);

    expect(
      useCase.hasLeftZone({
        avatarPos: { x: 0, z: 150 },
        targetFootprint: footprint,
        targetCenter: center,
        exitThreshold,
      }),
    ).toBe(true);
  });
});
