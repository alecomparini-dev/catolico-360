import type { FloorPolygon } from '@domain/entities/FloorPolygon';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  insertFloorPolygonVertex,
  type InsertFloorVertexResult,
} from '@domain/services/FloorPolygonEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import type { Result } from '@shared/types/Result';

export interface InsertFloorEdgeVertexInput {
  readonly polygons: readonly FloorPolygon[];
  readonly polygonIndex: number;
  readonly edgeIndex: number;
  readonly position?: Vector3D;
}

export class InsertFloorEdgeVertexUseCase {
  execute(
    input: InsertFloorEdgeVertexInput,
  ): Result<InsertFloorVertexResult, InvalidPolygonError> {
    return insertFloorPolygonVertex(
      input.polygons,
      input.polygonIndex,
      input.edgeIndex,
      input.position,
    );
  }
}
