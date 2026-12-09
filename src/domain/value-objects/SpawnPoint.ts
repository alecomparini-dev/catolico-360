import type { Vector3D } from '@domain/value-objects/Vector3D';

export interface SpawnCameraOrientation {
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly fov?: number;
}

export interface SpawnAvatarPlacement {
  readonly position: Vector3D;
  readonly yawDeg: number;
}

/**
 * Represents a complete arrival state (avatar placement + camera look direction)
 * for entering an environment (either initially or via a future transition).
 */
export interface SpawnPoint {
  readonly id: string;
  readonly label?: string;
  readonly avatar: SpawnAvatarPlacement;
  readonly camera: SpawnCameraOrientation;
}
