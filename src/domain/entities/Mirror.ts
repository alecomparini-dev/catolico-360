import type { Vector3D } from '@domain/value-objects/Vector3D';

export interface MirrorConfig {
  readonly id: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly dirs: readonly Vector3D[];
  readonly distance: number;
  readonly yawDeg: number;
  readonly opacity: number;
}
