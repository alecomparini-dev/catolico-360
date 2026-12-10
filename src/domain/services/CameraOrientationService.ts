import {
  DEFAULT_SPAWN_ID,
  findSpawnPoint,
  type EnvironmentConfig,
} from '@domain/entities/Environment';
import {
  DEFAULT_CAMERA_CONFIG,
  type CameraConfig,
} from '@domain/value-objects/CameraConfig';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';
import type { Vector3D } from '@domain/value-objects/Vector3D';

export const DEFAULT_CAMERA_ORBIT_RADIUS = Math.hypot(
  DEFAULT_CAMERA_CONFIG.initialPosition.x - DEFAULT_CAMERA_CONFIG.initialTarget.x,
  DEFAULT_CAMERA_CONFIG.initialPosition.y - DEFAULT_CAMERA_CONFIG.initialTarget.y,
  DEFAULT_CAMERA_CONFIG.initialPosition.z - DEFAULT_CAMERA_CONFIG.initialTarget.z,
);

const MAX_ABS_PITCH_DEG = 89;
const MIN_VECTOR_LENGTH = 1e-6;

export interface ResolvedCameraPose {
  readonly position: Vector3D;
  readonly target: Vector3D;
  readonly fov: number;
  readonly orientation: SpawnCameraOrientation;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function normalizeYawDeg(yawDeg: number): number {
  let normalized = ((yawDeg + 180) % 360 + 360) % 360 - 180;
  if (normalized <= -180) {
    normalized += 360;
  }
  return roundTo(normalized, 2);
}

export function clampPitchDeg(pitchDeg: number): number {
  return roundTo(clamp(pitchDeg, -MAX_ABS_PITCH_DEG, MAX_ABS_PITCH_DEG), 2);
}

export function isValidCameraOrientation(
  orientation: Partial<SpawnCameraOrientation> | null | undefined,
): orientation is SpawnCameraOrientation {
  if (!orientation) return false;
  if (typeof orientation.yawDeg !== 'number' || !Number.isFinite(orientation.yawDeg)) {
    return false;
  }
  if (typeof orientation.pitchDeg !== 'number' || !Number.isFinite(orientation.pitchDeg)) {
    return false;
  }
  if (
    orientation.fov !== undefined &&
    (typeof orientation.fov !== 'number' || !Number.isFinite(orientation.fov) || orientation.fov <= 0)
  ) {
    return false;
  }
  return true;
}

/**
 * Converts a camera position + look-at target into spherical look orientation.
 * Convention:
 * - yawDeg = 0° looks toward -Z, +90° toward +X, ±180° toward +Z, -90° toward -X
 * - pitchDeg = 0° is horizon, +pitch looks up (+Y), -pitch looks down (-Y)
 */
export function orientationFromCameraPose(
  position: Vector3D,
  target: Vector3D,
  fov?: number,
): SpawnCameraOrientation {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const dz = target.z - position.z;
  const length = Math.hypot(dx, dy, dz);

  if (length < MIN_VECTOR_LENGTH) {
    return fov !== undefined
      ? { yawDeg: 0, pitchDeg: 0, fov: Math.round(fov) }
      : { yawDeg: 0, pitchDeg: 0 };
  }

  const nx = dx / length;
  const ny = clamp(dy / length, -1, 1);
  const nz = dz / length;

  const yawDeg = normalizeYawDeg((Math.atan2(nx, -nz) * 180) / Math.PI);
  const pitchDeg = clampPitchDeg((Math.asin(ny) * 180) / Math.PI);

  return fov !== undefined
    ? { yawDeg, pitchDeg, fov: Math.round(fov) }
    : { yawDeg, pitchDeg };
}

/**
 * Computes the camera orbit position around `target` so the camera looks in
 * the direction specified by `orientation` (`yawDeg`, `pitchDeg`).
 */
export function cameraPositionFromOrientation(
  orientation: SpawnCameraOrientation,
  target: Vector3D = DEFAULT_CAMERA_CONFIG.initialTarget,
  orbitRadius: number = DEFAULT_CAMERA_ORBIT_RADIUS,
): Vector3D {
  const safeRadius =
    Number.isFinite(orbitRadius) && orbitRadius > MIN_VECTOR_LENGTH
      ? orbitRadius
      : DEFAULT_CAMERA_ORBIT_RADIUS;
  const yawRad = (orientation.yawDeg * Math.PI) / 180;
  const pitchRad = (clampPitchDeg(orientation.pitchDeg) * Math.PI) / 180;
  const cosPitch = Math.cos(pitchRad);

  const lookDirX = Math.sin(yawRad) * cosPitch;
  const lookDirY = Math.sin(pitchRad);
  const lookDirZ = -Math.cos(yawRad) * cosPitch;

  return {
    x: roundTo(target.x - lookDirX * safeRadius, 4),
    y: roundTo(target.y - lookDirY * safeRadius, 4),
    z: roundTo(target.z - lookDirZ * safeRadius, 4),
  };
}

function resolveOrbitRadius(camera: CameraConfig): number {
  const dist = Math.hypot(
    camera.initialPosition.x - camera.initialTarget.x,
    camera.initialPosition.y - camera.initialTarget.y,
    camera.initialPosition.z - camera.initialTarget.z,
  );
  return dist > MIN_VECTOR_LENGTH ? dist : DEFAULT_CAMERA_ORBIT_RADIUS;
}

/**
 * Resolves the initial camera pose when opening an environment (or arriving at
 * a specific spawn point). Prefers the spawn point's `camera` orientation
 * (`yawDeg`, `pitchDeg`, `fov`), falling back to `env.camera.initialPosition`.
 */
export function resolveInitialCameraPose(
  env: EnvironmentConfig,
  spawnId: string = DEFAULT_SPAWN_ID,
): ResolvedCameraPose {
  const cameraCfg = env.camera ?? DEFAULT_CAMERA_CONFIG;
  const target = cameraCfg.initialTarget ?? DEFAULT_CAMERA_CONFIG.initialTarget;
  const orbitRadius = resolveOrbitRadius(cameraCfg);

  const spawnResult = findSpawnPoint(env, spawnId);
  if (spawnResult.ok && isValidCameraOrientation(spawnResult.value.camera)) {
    const rawOrientation = spawnResult.value.camera;
    const rawFov = rawOrientation.fov ?? cameraCfg.defaultFov;
    const fov = Math.round(clamp(rawFov, cameraCfg.minFov, cameraCfg.maxFov));
    const orientation: SpawnCameraOrientation = {
      yawDeg: normalizeYawDeg(rawOrientation.yawDeg),
      pitchDeg: clampPitchDeg(rawOrientation.pitchDeg),
      fov,
    };
    return {
      position: cameraPositionFromOrientation(orientation, target, orbitRadius),
      target,
      fov,
      orientation,
    };
  }

  const position = cameraCfg.initialPosition ?? DEFAULT_CAMERA_CONFIG.initialPosition;
  const fov = Math.round(clamp(cameraCfg.defaultFov, cameraCfg.minFov, cameraCfg.maxFov));
  const orientation = orientationFromCameraPose(position, target, fov);

  return {
    position,
    target,
    fov,
    orientation,
  };
}

/**
 * Produces a new EnvironmentConfig with the default initial camera orientation
 * applied consistently to both `spawnPoints[default].camera` and `camera`.
 */
export function applyInitialCameraOrientation(
  env: EnvironmentConfig,
  orientation: SpawnCameraOrientation,
  spawnId: string = DEFAULT_SPAWN_ID,
): EnvironmentConfig {
  const cameraCfg = env.camera ?? DEFAULT_CAMERA_CONFIG;
  const target = cameraCfg.initialTarget ?? DEFAULT_CAMERA_CONFIG.initialTarget;
  const orbitRadius = resolveOrbitRadius(cameraCfg);

  const clampedFov = Math.round(
    clamp(orientation.fov ?? cameraCfg.defaultFov, cameraCfg.minFov, cameraCfg.maxFov),
  );
  const normalizedOrientation: SpawnCameraOrientation = {
    yawDeg: normalizeYawDeg(orientation.yawDeg),
    pitchDeg: clampPitchDeg(orientation.pitchDeg),
    fov: clampedFov,
  };

  const nextPosition = cameraPositionFromOrientation(normalizedOrientation, target, orbitRadius);

  const hasTargetSpawn = env.spawnPoints.some((sp) => sp.id === spawnId);
  const updatedSpawnPoints = hasTargetSpawn
    ? env.spawnPoints.map((sp) =>
        sp.id === spawnId
          ? {
              ...sp,
              camera: normalizedOrientation,
            }
          : sp,
      )
    : env.spawnPoints.map((sp, index) =>
        index === 0
          ? {
              ...sp,
              camera: normalizedOrientation,
            }
          : sp,
      );

  const isDefaultSpawn = spawnId === DEFAULT_SPAWN_ID;

  return {
    ...env,
    camera: isDefaultSpawn
      ? {
          ...cameraCfg,
          defaultFov: clampedFov,
          initialPosition: nextPosition,
          initialTarget: target,
        }
      : cameraCfg,
    spawnPoints: updatedSpawnPoints,
  };
}
