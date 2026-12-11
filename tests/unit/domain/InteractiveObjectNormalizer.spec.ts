import { describe, expect, it } from 'vitest';
import {
  DEFAULT_INTERACTION_APPROACH_RADIUS,
  DEFAULT_INTERACTION_KIND,
  MAX_INTERACTION_APPROACH_RADIUS,
  MIN_INTERACTION_APPROACH_RADIUS,
} from '@domain/entities/InteractiveObject';
import {
  clampApproachRadius,
  normalizeInteractiveObject,
  normalizeInteractiveObjectList,
} from '@domain/services/InteractiveObjectNormalizer';

describe('InteractiveObjectNormalizer', () => {
  it('clamps approachRadius to allowed domain bounds', () => {
    expect(clampApproachRadius(undefined)).toBe(DEFAULT_INTERACTION_APPROACH_RADIUS);
    expect(clampApproachRadius(5)).toBe(MIN_INTERACTION_APPROACH_RADIUS);
    expect(clampApproachRadius(999)).toBe(MAX_INTERACTION_APPROACH_RADIUS);
    expect(clampApproachRadius(120)).toBe(120);
  });

  it('normalizes an interactive object with defaults and preserves 3D properties', () => {
    const normalized = normalizeInteractiveObject(
      {
        type: 'object',
        name: 'TV Sala',
        occlude: true,
        collide: true,
        interactionKind: '  TV ',
        approachRadius: 110,
        geometry: { kind: 'box', width: 120, height: 70, depth: 12 },
        transform: {
          position: { x: 100, y: -100, z: 50 },
          rotation: { yaw: 0, pitch: 0, roll: 0 },
          scale: { x: 1, y: 1, z: 1 },
          pivot: 'bottom',
        },
      },
      -150,
      0,
    );

    expect(normalized).not.toBeNull();
    expect(normalized!.id).toBe('interaction-1');
    expect(normalized!.name).toBe('TV Sala');
    expect(normalized!.interactionKind).toBe('tv');
    expect(normalized!.approachRadius).toBe(110);
    expect(normalized!.enabled).toBe(true);
    expect(normalized!.occlude).toBe(true);
    expect(normalized!.collide).toBe(true);
  });

  it('falls back to default kind and enabled=true when omitted', () => {
    const list = normalizeInteractiveObjectList(
      [
        {
          id: 'inter-remote',
          name: 'Controle',
          type: 'object',
          occlude: false,
          collide: true,
          clearanceScale: 1,
          visible: true,
          locked: false,
          interactionKind: '',
          approachRadius: Number.NaN,
          enabled: false,
          transform: {
            position: { x: 0, y: -150, z: 0 },
            rotation: { yaw: 0, pitch: 0, roll: 0 },
            scale: { x: 1, y: 1, z: 1 },
            pivot: 'bottom',
          },
          geometry: { kind: 'box', width: 20, height: 5, depth: 8 },
        },
      ],
      -150,
    );

    expect(list).toHaveLength(1);
    expect(list[0].interactionKind).toBe(DEFAULT_INTERACTION_KIND);
    expect(list[0].approachRadius).toBe(DEFAULT_INTERACTION_APPROACH_RADIUS);
    expect(list[0].enabled).toBe(false);
    expect(list[0].occlude).toBe(false);
  });
});
