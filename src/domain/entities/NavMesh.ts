import type { Vector2D } from '@domain/value-objects/Vector2D';
import type { Vector3D } from '@domain/value-objects/Vector3D';

export interface NavMeshLink {
  readonly neighborId: number;
  readonly left: Vector2D;
  readonly right: Vector2D;
  readonly isBridge?: boolean;
}

export interface NavMeshTriangle {
  readonly id: number;
  readonly faceIndex: number;
  readonly v: readonly [number, number, number];
  readonly centroid: Vector2D;
  readonly neighbors: NavMeshLink[];
}

export interface NavMeshBoundaryEdge {
  readonly triId: number;
  readonly a: Vector3D;
  readonly b: Vector3D;
}

export interface NavMeshBridge {
  readonly left: Vector2D;
  readonly right: Vector2D;
}

export interface NavMesh {
  readonly floorY: number;
  readonly maxGapDistance: number;
  readonly vertices: readonly Vector3D[];
  readonly triangles: readonly NavMeshTriangle[];
  readonly faceToTri: ReadonlyMap<number, number>;
  readonly boundaryEdges: readonly NavMeshBoundaryEdge[];
  readonly bridges: readonly NavMeshBridge[];
}

export interface NavObstacle2D {
  readonly points: readonly Vector2D[];
  readonly clearance?: number;
  readonly clearanceScale?: number;
}

export interface NavWaypoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly isCurve?: boolean;
}

export interface NavPathOptions {
  readonly goalFaceIndex?: number;
  readonly cornerInset?: number;
  readonly turnRadius?: number;
  readonly obstacles?: readonly NavObstacle2D[];
  readonly obstacleClearance?: number;
}

export interface NavMeshBuildOptions {
  readonly maxGapDistance?: number;
}

export interface NearestNavPoint {
  readonly tri: NavMeshTriangle;
  readonly x: number;
  readonly z: number;
  readonly distSq: number;
}
