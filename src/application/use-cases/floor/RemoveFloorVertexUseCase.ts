import type { FloorPolygon } from '@domain/entities/FloorPolygon';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  removeFloorPolygonVertex,
  removePendingFloorPoint,
} from '@domain/services/FloorPolygonEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import type { Result } from '@shared/types/Result';

export interface RemovePolygonVertexInput {
  readonly polygons: readonly FloorPolygon[];
  readonly polygonIndex: number;
  readonly vertexIndex: number;
}

export interface RemovePendingPointInput {
  readonly points: readonly Vector3D[];
  readonly pointIndex: number;
}

export class RemoveFloorVertexUseCase {
  executeOnPolygon(input: RemovePolygonVertexInput): Result<FloorPolygon[], InvalidPolygonError> {
    return removeFloorPolygonVertex(input.polygons, input.polygonIndex, input.vertexIndex);
  }

  executeOnPending(input: RemovePendingPointInput): Result<Vector3D[], InvalidPolygonError> {
    return removePendingFloorPoint(input.points, input.pointIndex);
  }
}
