import { InvalidPolygonError } from '@domain/errors/DomainError';
import { isFiniteVector3D, type Vector3D } from '@domain/value-objects/Vector3D';
import { err, ok, type Result } from '@shared/types/Result';

export type FloorPolygon = readonly Vector3D[];

export interface FloorConfig {
  readonly y: number;
  readonly polygons: readonly FloorPolygon[];
}

export function validateFloorPolygon(
  points: readonly Vector3D[],
): Result<FloorPolygon, InvalidPolygonError> {
  if (!Array.isArray(points) || points.length < 3) {
    return err(new InvalidPolygonError('Um polígono de chão precisa ter pelo menos 3 vértices.'));
  }

  for (let i = 0; i < points.length; i++) {
    if (!isFiniteVector3D(points[i])) {
      return err(new InvalidPolygonError(`Vértice inválido no índice ${i} do polígono de chão.`));
    }
  }

  return ok(points);
}
