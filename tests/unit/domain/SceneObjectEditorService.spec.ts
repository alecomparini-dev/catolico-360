import { describe, expect, it } from 'vitest';
import {
  addSilhouetteHole,
  computeSilhouettePlaneFrame,
  createPrimitiveObject,
  createSilhouetteObject,
  createWallObject,
  duplicateSceneObject,
  insertWallOrPrismEdgeVertex,
  moveSilhouetteAnchor,
  nudgeSceneObjectRadial,
  projectRayToSilhouettePlane,
  removeLastSilhouetteHole,
  removeWallOrPrismVertex,
  resizeSceneObjectFace,
  snapSceneObjectToFloor,
  updateSceneObject,
} from '@domain/services/SceneObjectEditorService';

describe('SceneObjectEditorService', () => {
  it('creates primitive objects grounded at the clicked floor point', () => {
    const box = createPrimitiveObject([], 'box', { x: 0, y: -150, z: -180 });
    expect(box.geometry.kind).toBe('box');
    expect(box.transform.position).toEqual({ x: 0, y: -150, z: -180 });
    expect(box.transform.pivot).toBe('bottom');
    expect(box.occlude).toBe(true);
    expect(box.collide).toBe(true);
  });

  it('creates a depth-aligned wall from A (near) to B (far) centered at midpoint', () => {
    const wall = createWallObject([], [
      { x: 60, y: -150, z: -80 },
      { x: 60, y: -150, z: -320 },
    ]);
    expect(wall).not.toBeNull();
    expect(wall?.transform.position).toEqual({ x: 60, y: -150, z: -200 });
    if (wall?.geometry.kind === 'wall') {
      expect(wall.geometry.points).toEqual([
        { x: 0, z: 120 },
        { x: 0, z: -120 },
      ]);
    }
  });

  it('projects rays onto a two-point floor-anchored silhouette plane landing exactly on anchorA and anchorB', () => {
    const anchorA = { x: 80, y: -150, z: -90 };
    const anchorB = { x: 140, y: -150, z: -360 };

    const rayA = {
      x: anchorA.x / Math.hypot(anchorA.x, anchorA.y, anchorA.z),
      y: anchorA.y / Math.hypot(anchorA.x, anchorA.y, anchorA.z),
      z: anchorA.z / Math.hypot(anchorA.x, anchorA.y, anchorA.z),
    };
    const rayB = {
      x: anchorB.x / Math.hypot(anchorB.x, anchorB.y, anchorB.z),
      y: anchorB.y / Math.hypot(anchorB.x, anchorB.y, anchorB.z),
      z: anchorB.z / Math.hypot(anchorB.x, anchorB.y, anchorB.z),
    };
    const rayTop = { x: rayA.x, y: 0, z: rayA.z };

    const sil = createSilhouetteObject([], [rayA, rayB, rayTop], {
      anchorMode: 'two-point-floor',
      anchorA,
      anchorB,
      thickness: 16,
    });
    expect(sil).not.toBeNull();
    if (!sil || sil.geometry.kind !== 'silhouette') return;

    const frame = computeSilhouettePlaneFrame(sil.geometry);
    const projA = projectRayToSilhouettePlane(rayA, frame);
    const projB = projectRayToSilhouettePlane(rayB, frame);

    expect(projA.x).toBeCloseTo(anchorA.x, 1);
    expect(projA.y).toBeCloseTo(anchorA.y, 1);
    expect(projA.z).toBeCloseTo(anchorA.z, 1);

    expect(projB.x).toBeCloseTo(anchorB.x, 1);
    expect(projB.y).toBeCloseTo(anchorB.y, 1);
    expect(projB.z).toBeCloseTo(anchorB.z, 1);
  });

  it('unlocks photo-locked silhouette into free 3D world space at its exact plane position', () => {
    const sil = createSilhouetteObject(
      [],
      [
        { x: -0.1, y: 0, z: -1 },
        { x: 0.1, y: 0, z: -1 },
        { x: 0, y: -0.2, z: -1 },
      ],
      { anchorMode: 'free', distance: 200 },
    )!;

    const updated = updateSceneObject([sil], 0, {
      geometry: { lockToPhoto: false },
    })!;
    expect(updated[0].geometry.kind).toBe('silhouette');
    if (updated[0].geometry.kind === 'silhouette') {
      expect(updated[0].geometry.lockToPhoto).toBe(false);
    }
    expect(Math.hypot(updated[0].transform.position.x, updated[0].transform.position.z)).toBeGreaterThan(150);
  });

  it('pulls only the back face (-Z) of a box keeping the front face pinned', () => {
    const box = createPrimitiveObject([], 'box', { x: 0, y: -150, z: -200 });
    // Reset yaw to 0 so local Z matches world Z
    const aligned = updateSceneObject([box], 0, { transform: { rotation: { yaw: 0 } } })!;
    // Initial: z=-200, depth=80 => front face at -160, back face at -240
    const resized = resizeSceneObjectFace(aligned, 0, 'z', -1, 40)!;
    const obj = resized[0];
    expect(obj.geometry.kind).toBe('box');
    if (obj.geometry.kind === 'box') {
      expect(obj.geometry.depth).toBeCloseTo(120, 2);
      // Center shifts -20 along Z to -220 => front face = -220 + 60 = -160 (pinned!), back face = -280!
      expect(obj.transform.position.z).toBeCloseTo(-220, 2);
    }
  });

  it('snaps centered sphere flush onto floorY and nudges radially', () => {
    const sphere = createPrimitiveObject([], 'sphere', { x: 0, y: -10, z: -100 });
    const centered = updateSceneObject([sphere], 0, { transform: { pivot: 'center' } })!;
    const snapped = snapSceneObjectToFloor(centered, 0, -150)!;
    expect(snapped[0].transform.position.y).toBe(-108); // -150 + radius(42)

    const pushed = nudgeSceneObjectRadial(snapped, 0, 50)!;
    expect(pushed[0].transform.position.z).toBe(-150);
  });

  it('supports duplicating, editing wall vertices, silhouette holes, and moving anchors', () => {
    const wall = createWallObject([], [
      { x: 0, y: -150, z: -100 },
      { x: 0, y: -150, z: -200 },
    ])!;
    const inserted = insertWallOrPrismEdgeVertex([wall], 0, 0, { x: 10, z: 0 })!;
    expect(inserted.insertedVertexIndex).toBe(1);
    const removed = removeWallOrPrismVertex(inserted.objects, 0, 1)!;
    expect(removed[0].geometry.kind === 'wall' && removed[0].geometry.points.length).toBe(2);

    const dup = duplicateSceneObject(removed, 0, 40)!;
    expect(dup.objects).toHaveLength(2);
    expect(dup.createdIndex).toBe(1);
    expect(dup.objects[1].name).toContain('Cópia');

    const sil = createSilhouetteObject(
      [],
      [
        { x: -0.2, y: 0, z: -1 },
        { x: 0.2, y: 0, z: -1 },
        { x: 0, y: -0.3, z: -1 },
      ],
      { anchorMode: 'two-point-floor', anchorA: { x: 20, y: -150, z: -100 }, anchorB: { x: 20, y: -150, z: -260 } },
    )!;
    const withHole = addSilhouetteHole([sil], 0, [
      { x: -0.05, y: -0.05, z: -1 },
      { x: 0.05, y: -0.05, z: -1 },
      { x: 0, y: -0.15, z: -1 },
    ])!;
    expect(withHole[0].geometry.kind === 'silhouette' && withHole[0].geometry.holes?.length).toBe(1);

    const movedAnchor = moveSilhouetteAnchor(withHole, 0, 'B', { x: 40, y: -150, z: -320 })!;
    expect(
      movedAnchor[0].geometry.kind === 'silhouette' && movedAnchor[0].geometry.anchorB?.z,
    ).toBe(-320);

    const holeRemoved = removeLastSilhouetteHole(movedAnchor, 0)!;
    expect(holeRemoved[0].geometry.kind === 'silhouette' && holeRemoved[0].geometry.holes?.length).toBe(0);
  });
});
