import type { Vector3D } from '@domain/value-objects/Vector3D';

export interface FloorOccluderConfig {
  readonly id: string;
  readonly name: string;
  readonly type: 'floor';
  readonly height: number;
  readonly widthScale: number;
  readonly baseOffset: number;
  readonly offsetRadial: number;
  readonly offsetLateral: number;
  readonly points: readonly Vector3D[];
}

export interface SilhouetteOccluderConfig {
  readonly id: string;
  readonly name: string;
  readonly type: 'silhouette';
  readonly distance: number;
  readonly thickness: number;
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly dirs: readonly Vector3D[];
}

export type OccluderBlockConfig = FloorOccluderConfig | SilhouetteOccluderConfig;
