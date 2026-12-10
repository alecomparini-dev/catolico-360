import type { FloorPolygon } from '@domain/entities/FloorPolygon';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  moveFloorPolygonVertex,
  movePendingFloorPoint,
} from '@domain/services/FloorPolygonEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import type { Result } from '@shared/types/Result';

export interface MovePolygonVertexInput {
  readonly polygons: readonly FloorPolygon[];
  readonly polygonIndex: number;
  readonly vertexIndex: number;
  readonly newPosition: Vector3D;
}

export interface MovePendingPointInput {
  readonly points: readonly Vector3D[];
  readonly pointIndex: number;
  readonly newPosition: Vector3D;
}

export class MoveFloorVertexUseCase {
  executeOnPolygon(input: MovePolygonVertexInput): Result<FloorPolygon[], InvalidPolygonError> {
    return moveFloorPolygonVertex(
      input.polygons,
      input.polygonIndex,
      input.vertexIndex,
      input.newPosition,
    );
  }

  executeOnPending(input: MovePendingPointInput): Result<Vector3D[], InvalidPolygonError> {
    return movePendingFloorPoint(input.points, input.pointIndex, input.newPosition);
  }
}
