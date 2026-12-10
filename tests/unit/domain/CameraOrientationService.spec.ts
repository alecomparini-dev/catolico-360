import {
  applyInitialCameraOrientation,
  cameraPositionFromOrientation,
  orientationFromCameraPose,
  resolveInitialCameraPose,
} from '@domain/services/CameraOrientationService';
import { createDefaultEnvironmentConfig } from '@domain/services/EnvironmentFactory';
import { describe, expect, it } from 'vitest';

describe('CameraOrientationService', () => {
  it('converts camera pose to yawDeg/pitchDeg across cardinal directions', () => {
    const target = { x: 0, y: 0, z: 0 };

    // Looking toward -Z (camera at +Z) => yaw = 0, pitch = 0
    expect(orientationFromCameraPose({ x: 0, y: 0, z: 1.5 }, target, 80)).toEqual({
      yawDeg: 0,
      pitchDeg: 0,
      fov: 80,
    });

    // Looking toward +X (camera at -X) => yaw = 90
    expect(orientationFromCameraPose({ x: -1.5, y: 0, z: 0 }, target)).toEqual({
      yawDeg: 90,
      pitchDeg: 0,
    });

    // Looking toward -X (camera at +X) => yaw = -90
    expect(orientationFromCameraPose({ x: 1.5, y: 0, z: 0 }, target)).toEqual({
      yawDeg: -90,
      pitchDeg: 0,
    });

    // Looking toward +Z (camera at -Z) => yaw = 180
    expect(orientationFromCameraPose({ x: 0, y: 0, z: -1.5 }, target)).toEqual({
      yawDeg: 180,
      pitchDeg: 0,
    });
  });

  it('round-trips orientation -> camera position -> orientation accurately', () => {
    const target = { x: 0, y: 0, z: 0 };
    const cases = [
      { yawDeg: 0, pitchDeg: 0, fov: 80 },
      { yawDeg: 140, pitchDeg: -12, fov: 75 },
      { yawDeg: -65.5, pitchDeg: 18.25, fov: 60 },
      { yawDeg: 180, pitchDeg: -30, fov: 90 },
      { yawDeg: -135, pitchDeg: 5, fov: 50 },
    ];

    for (const expected of cases) {
      const pos = cameraPositionFromOrientation(expected, target, 1.5);
      const recovered = orientationFromCameraPose(pos, target, expected.fov);

      expect(recovered.yawDeg).toBeCloseTo(expected.yawDeg, 1);
      expect(recovered.pitchDeg).toBeCloseTo(expected.pitchDeg, 1);
      expect(recovered.fov).toBe(expected.fov);
    }
  });

  it('resolves initial camera pose from default spawnPoint orientation', () => {
    const env = createDefaultEnvironmentConfig({ id: 'capela', name: 'Capela' });
    const updated = applyInitialCameraOrientation(env, {
      yawDeg: 125.5,
      pitchDeg: -14.2,
      fov: 72,
    });

    const pose = resolveInitialCameraPose(updated);
    expect(pose.fov).toBe(72);
    expect(pose.orientation).toEqual({ yawDeg: 125.5, pitchDeg: -14.2, fov: 72 });

    const recovered = orientationFromCameraPose(pose.position, pose.target, pose.fov);
    expect(recovered.yawDeg).toBeCloseTo(125.5, 1);
    expect(recovered.pitchDeg).toBeCloseTo(-14.2, 1);
  });

  it('clamps FOV and pitch to valid bounds when applying initial camera orientation', () => {
    const env = createDefaultEnvironmentConfig({ id: 'altar', name: 'Altar' });
    const updated = applyInitialCameraOrientation(env, {
      yawDeg: 540,
      pitchDeg: -120,
      fov: 150,
    });

    const defaultSpawn = updated.spawnPoints.find((sp) => sp.id === 'default');
    expect(defaultSpawn?.camera.yawDeg).toBe(180);
    expect(defaultSpawn?.camera.pitchDeg).toBe(-89);
    expect(defaultSpawn?.camera.fov).toBe(env.camera.maxFov);
    expect(updated.camera.defaultFov).toBe(env.camera.maxFov);
  });
});
