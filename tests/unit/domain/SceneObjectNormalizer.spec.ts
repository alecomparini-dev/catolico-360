import { describe, expect, it } from 'vitest';
import type {
  FloorOccluderConfig,
  SceneObjectConfig,
  SilhouetteOccluderConfig,
} from '@domain/entities/OccluderBlock';
import {
  normalizeOccluderList,
  normalizeOccluderToSceneObject,
} from '@domain/services/SceneObjectNormalizer';

describe('SceneObjectNormalizer', () => {
  it('converts legacy floor occluder into unified prism object preserving height and baseOffset', () => {
    const legacy: FloorOccluderConfig = {
      id: 'occluder-1',
      name: 'Balcão',
      type: 'floor',
      height: 110,
      widthScale: 1,
      baseOffset: 10,
      offsetRadial: 0,
      offsetLateral: 0,
      points: [
        { x: 0, y: -150, z: -100 },
        { x: 100, y: -150, z: -100 },
        { x: 100, y: -150, z: -200 },
        { x: 0, y: -150, z: -200 },
      ],
    };

    const result = normalizeOccluderToSceneObject(legacy, -150, 0);
    expect(result).not.toBeNull();
    expect(result?.type).toBe('object');
    expect(result?.name).toBe('Balcão');
    expect(result?.geometry.kind).toBe('prism');
    expect(result?.transform.position).toEqual({ x: 50, y: -140, z: -150 });
    if (result?.geometry.kind === 'prism') {
      expect(result.geometry.height).toBe(110);
      expect(result.geometry.points).toHaveLength(4);
    }
  });

  it('converts legacy silhouette occluder into photo-locked silhouette with back extrusion', () => {
    const legacy: SilhouetteOccluderConfig = {
      id: 'occluder-2',
      name: 'Parapeito',
      type: 'silhouette',
      distance: 210,
      thickness: 16,
      yawDeg: 18,
      pitchDeg: -4,
      dirs: [
        { x: 0, y: 0, z: -1 },
        { x: 0.2, y: 0, z: -0.98 },
        { x: 0.2, y: -0.2, z: -0.96 },
      ],
    };

    const result = normalizeOccluderToSceneObject(legacy, -150, 1);
    expect(result).not.toBeNull();
    expect(result?.geometry.kind).toBe('silhouette');
    if (result?.geometry.kind === 'silhouette') {
      expect(result.geometry.anchorMode).toBe('free');
      expect(result.geometry.lockToPhoto).toBe(true);
      expect(result.geometry.extrudeMode).toBe('back');
      expect(result.geometry.distance).toBe(210);
      expect(result.geometry.thickness).toBe(16);
      expect(result.geometry.yawDeg).toBe(18);
      expect(result.geometry.pitchDeg).toBe(-4);
    }
  });

  it('clamps invalid values and preserves holes when normalizing unified objects', () => {
    const raw: SceneObjectConfig = {
      id: 'obj-9',
      name: 'Parapeito Vazado',
      type: 'object',
      occlude: true,
      collide: false,
      clearanceScale: 9,
      visible: true,
      locked: false,
      transform: {
        position: { x: 10, y: -150, z: -120 },
        rotation: { yaw: 240, pitch: 0, roll: 0 },
        scale: { x: 0.001, y: 1, z: 1 },
        pivot: 'front',
      },
      geometry: {
        kind: 'silhouette',
        anchorMode: 'two-point-floor',
        anchorA: { x: 40, y: -150, z: -80 },
        anchorB: { x: 40, y: -150, z: -320 },
        dirs: [
          { x: 0, y: 0, z: -1 },
          { x: 0.1, y: 0, z: -1 },
          { x: 0.1, y: -0.2, z: -1 },
        ],
        holes: [
          [
            { x: 0.02, y: -0.05, z: -1 },
            { x: 0.06, y: -0.05, z: -1 },
            { x: 0.06, y: -0.12, z: -1 },
          ],
        ],
        distance: 40,
        thickness: 20,
        extrudeMode: 'back',
        lockToPhoto: true,
        yawDeg: 0,
        pitchDeg: 0,
      },
    };

    const list = normalizeOccluderList([raw], -150);
    expect(list).toHaveLength(1);
    expect(list[0].collide).toBe(false);
    expect(list[0].clearanceScale).toBe(3);
    expect(list[0].transform.rotation.yaw).toBe(180);
    expect(list[0].transform.scale.x).toBe(0.05);
    if (list[0].geometry.kind === 'silhouette') {
      expect(list[0].geometry.holes).toHaveLength(1);
    }
  });

  it('preserves four-point-floor silhouette anchorPoints and large thickness up to 1200', () => {
    const raw: SceneObjectConfig = {
      id: 'obj-4pt',
      name: 'Altar Principal',
      type: 'object',
      occlude: true,
      collide: true,
      clearanceScale: 1,
      visible: true,
      locked: false,
      transform: {
        position: { x: 0, y: 0, z: 0 },
        rotation: { yaw: 0, pitch: 0, roll: 0 },
        scale: { x: 1, y: 1, z: 1 },
        pivot: 'front',
      },
      geometry: {
        kind: 'silhouette',
        anchorMode: 'four-point-floor',
        anchorPoints: [
          { x: -80, y: -150, z: -120 },
          { x: 80, y: -150, z: -120 },
          { x: 80, y: -150, z: -600 },
          { x: -80, y: -150, z: -600 },
        ],
        dirs: [
          { x: -0.2, y: 0, z: -1 },
          { x: 0.2, y: 0, z: -1 },
          { x: 0, y: -0.3, z: -1 },
        ],
        holes: [],
        distance: 120,
        thickness: 480,
        extrudeMode: 'back',
        lockToPhoto: true,
        yawDeg: 0,
        pitchDeg: 0,
      },
    };

    const list = normalizeOccluderList([raw], -150);
    expect(list).toHaveLength(1);
    expect(list[0].geometry.kind).toBe('silhouette');
    if (list[0].geometry.kind === 'silhouette') {
      expect(list[0].geometry.anchorMode).toBe('four-point-floor');
      expect(list[0].geometry.anchorPoints).toHaveLength(4);
      expect(list[0].geometry.thickness).toBe(480);
    }
  });
});
