import type { FloorPolygon } from '@domain/entities/FloorPolygon';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import { removeFloorPolygon } from '@domain/services/FloorPolygonEditorService';
import type { Result } from '@shared/types/Result';

export interface RemoveFloorPolygonInput {
  readonly polygons: readonly FloorPolygon[];
  readonly polygonIndex: number;
}

export class RemoveFloorPolygonUseCase {
  execute(input: RemoveFloorPolygonInput): Result<FloorPolygon[], InvalidPolygonError> {
    return removeFloorPolygon(input.polygons, input.polygonIndex);
  }
}
