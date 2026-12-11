import type { Vector2D } from '@domain/value-objects/Vector2D';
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

export interface EulerDeg {
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
}

export type ObjectPivotMode = 'bottom' | 'center' | 'front';

export interface SceneObjectTransform {
  readonly position: Vector3D;
  readonly rotation: EulerDeg;
  readonly scale: Vector3D;
  readonly pivot: ObjectPivotMode;
}

export interface BoxObjectGeometry {
  readonly kind: 'box';
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

export interface CylinderObjectGeometry {
  readonly kind: 'cylinder';
  readonly radiusTop: number;
  readonly radiusBottom: number;
  readonly height: number;
  readonly radialSegments: number;
}

export interface SphereObjectGeometry {
  readonly kind: 'sphere';
  readonly radius: number;
}

export interface WedgeObjectGeometry {
  readonly kind: 'wedge';
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

export interface WallObjectGeometry {
  readonly kind: 'wall';
  readonly points: readonly Vector2D[];
  readonly height: number;
  readonly thickness: number;
  readonly baseOffset: number;
}

export interface PrismObjectGeometry {
  readonly kind: 'prism';
  readonly points: readonly Vector2D[];
  readonly height: number;
  readonly baseOffset: number;
}

export type SilhouetteAnchorMode =
  | 'four-point-floor'
  | 'two-point-floor'
  | 'single-point'
  | 'free';
export type SilhouetteExtrudeMode = 'back' | 'center' | 'front';

export interface SilhouetteObjectGeometry {
  readonly kind: 'silhouette';
  readonly anchorMode: SilhouetteAnchorMode;
  readonly anchorA?: Vector3D;
  readonly anchorB?: Vector3D;
  readonly anchorPoints?: readonly Vector3D[];
  readonly dirs: readonly Vector3D[];
  readonly holes?: readonly (readonly Vector3D[])[];
  readonly distance: number;
  readonly thickness: number;
  readonly extrudeMode: SilhouetteExtrudeMode;
  readonly lockToPhoto: boolean;
  readonly yawDeg: number;
  readonly pitchDeg: number;
}

export type SceneObjectGeometry =
  | BoxObjectGeometry
  | CylinderObjectGeometry
  | SphereObjectGeometry
  | WedgeObjectGeometry
  | WallObjectGeometry
  | PrismObjectGeometry
  | SilhouetteObjectGeometry;

export type SceneObjectKind = SceneObjectGeometry['kind'];

export type FaceAxis = 'x' | 'y' | 'z';
export type FaceSign = 1 | -1;

export interface SceneObjectConfig {
  readonly id: string;
  readonly name: string;
  readonly type: 'object';
  readonly occlude: boolean;
  readonly collide: boolean;
  readonly clearanceScale: number;
  readonly visible: boolean;
  readonly locked: boolean;
  readonly transform: SceneObjectTransform;
  readonly geometry: SceneObjectGeometry;
}

export type OccluderBlockConfig =
  | FloorOccluderConfig
  | SilhouetteOccluderConfig
  | SceneObjectConfig;
