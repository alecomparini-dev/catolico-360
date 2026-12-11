import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  addSilhouetteHole,
  createPrimitiveObject,
  createPrismObject,
  createSilhouetteObject,
  createWallObject,
  updateSceneObject,
} from '@domain/services/SceneObjectEditorService';
import {
  applySceneObjectTransform,
  buildSceneObjectGeometry,
  buildWallFootprintPolygon,
  computeConvexHull2D,
  extractObstacleFromObjectMesh,
} from '@infrastructure/three/occluder/SceneObjectGeometryBuilder';

describe('SceneObjectGeometryBuilder', () => {
  it('builds valid non-empty BufferGeometries for all 7 object kinds including silhouette holes', () => {
    const box = createPrimitiveObject([], 'box', { x: 0, y: -150, z: -120 });
    const cyl = createPrimitiveObject([], 'cylinder', { x: 40, y: -150, z: -140 });
    const sph = createPrimitiveObject([], 'sphere', { x: -40, y: -150, z: -140 });
    const wedge = createPrimitiveObject([], 'wedge', { x: 80, y: -150, z: -140 });
    const wall = createWallObject([], [
      { x: 0, y: -150, z: -80 },
      { x: 0, y: -150, z: -240 },
      { x: 120, y: -150, z: -240 },
    ])!;
    const prism = createPrismObject([], [
      { x: -30, y: -150, z: -100 },
      { x: 30, y: -150, z: -100 },
      { x: 0, y: -150, z: -160 },
    ])!;
    const silBase = createSilhouetteObject(
      [],
      [
        { x: -0.3, y: 0.1, z: -1 },
        { x: 0.3, y: 0.1, z: -1 },
        { x: 0.3, y: -0.3, z: -1 },
        { x: -0.3, y: -0.3, z: -1 },
      ],
      {
        anchorMode: 'two-point-floor',
        anchorA: { x: 50, y: -150, z: -90 },
        anchorB: { x: 50, y: -150, z: -280 },
        thickness: 16,
      },
    )!;
    const silWithHole = addSilhouetteHole([silBase], 0, [
      { x: -0.1, y: 0.0, z: -1 },
      { x: 0.1, y: 0.0, z: -1 },
      { x: 0.1, y: -0.15, z: -1 },
      { x: -0.1, y: -0.15, z: -1 },
    ])![0];

    for (const obj of [box, cyl, sph, wedge, wall, prism, silWithHole]) {
      const geo = buildSceneObjectGeometry(obj);
      expect(geo.attributes.position.count).toBeGreaterThan(0);
      geo.dispose();
    }
  });

  it('builds mitered wall footprint polygon and extracts collision obstacles respecting collide flag', () => {
    const fp = buildWallFootprintPolygon(
      [
        { x: 0, z: 0 },
        { x: 0, z: -100 },
        { x: 100, z: -100 },
      ],
      20,
    );
    expect(fp).toHaveLength(6);

    const box = createPrimitiveObject([], 'box', { x: 0, y: -150, z: -160 });
    const geo = buildSceneObjectGeometry(box);
    const mesh = new THREE.Mesh(geo);
    applySceneObjectTransform(box, mesh);

    const obs = extractObstacleFromObjectMesh(box, mesh, -155, 25);
    expect(obs).not.toBeNull();
    expect(obs?.points.length).toBeGreaterThanOrEqual(4);

    // Non-colliding object returns null obstacle
    const noCollide = updateSceneObject([box], 0, { collide: false })![0];
    expect(extractObstacleFromObjectMesh(noCollide, mesh, -155, 25)).toBeNull();

    geo.dispose();
  });

  it('computes 2D convex hull cleanly', () => {
    const hull = computeConvexHull2D([
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
      { x: 0, z: 10 },
      { x: 5, z: 5 },
    ]);
    expect(hull).toHaveLength(4);
  });

  it('extrudes four-point-floor silhouette accurately from front face to back face', () => {
    const sil = createSilhouetteObject(
      [],
      [
        { x: -0.2, y: 0.1, z: -1 },
        { x: 0.2, y: 0.1, z: -1 },
        { x: 0.2, y: -0.2, z: -1 },
        { x: -0.2, y: -0.2, z: -1 },
      ],
      {
        anchorMode: 'four-point-floor',
        anchorPoints: [
          { x: -50, y: -150, z: -150 },
          { x: 50, y: -150, z: -150 },
          { x: 50, y: -150, z: -270 },
          { x: -50, y: -150, z: -270 },
        ],
      },
    )!;

    const geo = buildSceneObjectGeometry(sil);
    geo.computeBoundingBox();
    expect(geo.boundingBox).not.toBeNull();
    expect(geo.boundingBox!.max.z).toBeCloseTo(-150, 1);
    expect(geo.boundingBox!.min.z).toBeCloseTo(-270, 1);
    geo.dispose();
  });
});
