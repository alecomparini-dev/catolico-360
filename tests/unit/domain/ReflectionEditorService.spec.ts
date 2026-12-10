import { describe, expect, it } from 'vitest';
import type { MirrorConfig } from '@domain/entities/Mirror';
import {
  computeReflectionEdgeMidpointDirs,
  createReflection,
  insertReflectionVertex,
  MIN_REFLECTION_VERTICES,
  movePendingReflectionDir,
  moveReflectionVertex,
  normalizeReflectionDirection,
  removePendingReflectionDir,
  removeReflection,
  removeReflectionVertex,
  updateReflectionProperties,
} from '@domain/services/ReflectionEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';

function makeQuadDirs(): Vector3D[] {
  return [
    { x: -0.5, y: 0.5, z: -1 },
    { x: 0.5, y: 0.5, z: -1 },
    { x: 0.5, y: -0.5, z: -1 },
    { x: -0.5, y: -0.5, z: -1 },
  ];
}

function makeSampleReflection(overrides: Partial<MirrorConfig> = {}): MirrorConfig {
  return {
    id: 'reflection-1',
    name: 'TV',
    enabled: true,
    dirs: [
      { x: 0, y: 0, z: -1 },
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: -1, y: 0, z: 0 },
    ],
    distance: 220,
    yawDeg: 0,
    opacity: 1,
    ...overrides,
  };
}

describe('ReflectionEditorService', () => {
  it('normalizes valid direction vectors and rejects zero or non-finite vectors', () => {
    const valid = normalizeReflectionDirection({ x: 3, y: 4, z: 0 });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.x).toBeCloseTo(0.6, 6);
      expect(valid.value.y).toBeCloseTo(0.8, 6);
      expect(valid.value.z).toBeCloseTo(0, 6);
    }

    expect(normalizeReflectionDirection({ x: 0, y: 0, z: 0 }).ok).toBe(false);
    expect(normalizeReflectionDirection({ x: Number.NaN, y: 1, z: 0 }).ok).toBe(false);
  });

  it('creates multiple reflections with unique sequential ids and names', () => {
    const first = createReflection([], makeQuadDirs(), { distance: 250 });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    expect(first.value.created.id).toBe('reflection-1');
    expect(first.value.created.name).toBe('Reflexo 1');
    expect(first.value.created.distance).toBe(250);
    expect(first.value.created.dirs).toHaveLength(4);

    const second = createReflection(first.value.reflections, makeQuadDirs(), {
      name: 'Porta de Vidro',
      yawDeg: 15,
      opacity: 0.65,
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    expect(second.value.reflections).toHaveLength(2);
    expect(second.value.createdIndex).toBe(1);
    expect(second.value.created.id).toBe('reflection-2');
    expect(second.value.created.name).toBe('Porta de Vidro');
    expect(second.value.created.yawDeg).toBe(15);
    expect(second.value.created.opacity).toBe(0.65);
  });

  it('rejects creating a reflection with fewer than 3 points', () => {
    const res = createReflection([], [
      { x: 0, y: 0, z: -1 },
      { x: 1, y: 0, z: -1 },
    ]);
    expect(res.ok).toBe(false);
    expect(MIN_REFLECTION_VERTICES).toBe(3);
  });

  it('updates reflection properties with clamping and preserves name when blank', () => {
    const list = [makeSampleReflection()];
    const updated = updateReflectionProperties(list, 0, {
      name: '  TV Sala  ',
      enabled: false,
      distance: 999,
      yawDeg: -120,
      opacity: 0.01,
    });

    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    expect(updated.value[0].name).toBe('TV Sala');
    expect(updated.value[0].enabled).toBe(false);
    expect(updated.value[0].distance).toBe(480);
    expect(updated.value[0].yawDeg).toBe(-70);
    expect(updated.value[0].opacity).toBe(0.1);

    const blankName = updateReflectionProperties(updated.value, 0, { name: '   ' });
    expect(blankName.ok).toBe(true);
    if (blankName.ok) {
      expect(blankName.value[0].name).toBe('TV Sala');
    }
  });

  it('removes a reflection by index and rejects out-of-bounds index', () => {
    const list = [
      makeSampleReflection({ id: 'reflection-1', name: 'TV' }),
      makeSampleReflection({ id: 'reflection-2', name: 'Porta de Vidro' }),
    ];

    const removed = removeReflection(list, 0);
    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(removed.value).toHaveLength(1);
      expect(removed.value[0].name).toBe('Porta de Vidro');
    }

    expect(removeReflection(list, 5).ok).toBe(false);
  });

  it('moves a vertex of an existing reflection and normalizes it', () => {
    const list = [makeSampleReflection()];
    const moved = moveReflectionVertex(list, 0, 1, { x: 0, y: 3, z: 4 });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    expect(moved.value[0].dirs[1].x).toBeCloseTo(0, 6);
    expect(moved.value[0].dirs[1].y).toBeCloseTo(0.6, 6);
    expect(moved.value[0].dirs[1].z).toBeCloseTo(0.8, 6);
  });

  it('inserts a vertex on an edge using normalized midpoint when dir is omitted', () => {
    const list = [makeSampleReflection()];
    const inserted = insertReflectionVertex(list, 0, 0);
    expect(inserted.ok).toBe(true);
    if (!inserted.ok) return;

    expect(inserted.value.insertedIndex).toBe(1);
    expect(inserted.value.reflections[0].dirs).toHaveLength(5);
    const mid = inserted.value.reflections[0].dirs[1];
    expect(Math.hypot(mid.x, mid.y, mid.z)).toBeCloseTo(1, 6);
  });

  it('removes a vertex while enforcing minimum of 3 vertices', () => {
    const list = [makeSampleReflection()];
    const afterFirstRemove = removeReflectionVertex(list, 0, 3);
    expect(afterFirstRemove.ok).toBe(true);
    if (!afterFirstRemove.ok) return;
    expect(afterFirstRemove.value[0].dirs).toHaveLength(3);

    const afterSecondRemove = removeReflectionVertex(afterFirstRemove.value, 0, 0);
    expect(afterSecondRemove.ok).toBe(false);
  });

  it('moves and removes pending reflection direction points', () => {
    const pending: Vector3D[] = [
      { x: 0, y: 0, z: -1 },
      { x: 1, y: 0, z: 0 },
    ];

    const moved = movePendingReflectionDir(pending, 0, { x: 0, y: 0, z: 2 });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.value[0]).toEqual({ x: 0, y: 0, z: 1 });

    const removed = removePendingReflectionDir(moved.value, 1);
    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(removed.value).toHaveLength(1);
    }
  });

  it('computes normalized edge midpoints for a reflection', () => {
    const mids = computeReflectionEdgeMidpointDirs([
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 },
    ]);
    expect(mids).toHaveLength(3);
    for (const m of mids) {
      expect(Math.hypot(m.x, m.y, m.z)).toBeCloseTo(1, 6);
    }
  });
});
