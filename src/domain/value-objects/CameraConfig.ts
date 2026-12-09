import type { Vector3D } from '@domain/value-objects/Vector3D';

export interface CameraConfig {
  readonly defaultFov: number;
  readonly minFov: number;
  readonly maxFov: number;
  readonly minPolarAngleDeg: number;
  readonly initialPosition: Vector3D;
  readonly initialTarget: Vector3D;
}

export const DEFAULT_CAMERA_CONFIG: CameraConfig = {
  defaultFov: 80,
  minFov: 20,
  maxFov: 90,
  minPolarAngleDeg: 45,
  initialPosition: { x: 1, y: 0.6, z: -1.2 },
  initialTarget: { x: 0, y: 0, z: 0 },
};
