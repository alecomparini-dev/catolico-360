import type { FloorPolygon } from '@domain/entities/FloorPolygon';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import { isFiniteVector3D, type Vector3D } from '@domain/value-objects/Vector3D';
import { err, ok, type Result } from '@shared/types/Result';

export const MIN_FLOOR_POLYGON_VERTICES = 3;

export interface InsertFloorVertexResult {
  readonly polygons: FloorPolygon[];
  readonly insertedIndex: number;
}

function validatePolygonIndex(
  polygons: readonly FloorPolygon[],
  polygonIndex: number,
): InvalidPolygonError | null {
  if (!Number.isInteger(polygonIndex) || polygonIndex < 0 || polygonIndex >= polygons.length) {
    return new InvalidPolygonError(`Índice de polígono inválido: ${polygonIndex}.`);
  }
  return null;
}

function validateVertexIndex(
  vertices: readonly Vector3D[],
  vertexIndex: number,
): InvalidPolygonError | null {
  if (!Number.isInteger(vertexIndex) || vertexIndex < 0 || vertexIndex >= vertices.length) {
    return new InvalidPolygonError(`Índice de vértice inválido: ${vertexIndex}.`);
  }
  return null;
}

/**
 * Computes the midpoint of each edge (i -> (i + 1) % length) of a closed floor polygon.
 */
export function computeFloorPolygonEdgeMidpoints(polygon: FloorPolygon): Vector3D[] {
  if (polygon.length < 2) {
    return [];
  }

  const midpoints: Vector3D[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const current = polygon[i];
    const next = polygon[(i + 1) % polygon.length];
    midpoints.push({
      x: (current.x + next.x) * 0.5,
      y: (current.y + next.y) * 0.5,
      z: (current.z + next.z) * 0.5,
    });
  }

  return midpoints;
}

/**
 * Moves a single vertex of an existing floor polygon, keeping its floor Y coordinate locked.
 */
export function moveFloorPolygonVertex(
  polygons: readonly FloorPolygon[],
  polygonIndex: number,
  vertexIndex: number,
  newPosition: Vector3D,
): Result<FloorPolygon[], InvalidPolygonError> {
  const polyError = validatePolygonIndex(polygons, polygonIndex);
  if (polyError) return err(polyError);

  const polygon = polygons[polygonIndex];
  const vertError = validateVertexIndex(polygon, vertexIndex);
  if (vertError) return err(vertError);

  if (!isFiniteVector3D(newPosition)) {
    return err(new InvalidPolygonError('Nova posição do vértice contém coordenadas inválidas.'));
  }

  const floorY = polygon[vertexIndex].y;
  const updatedPolygon: Vector3D[] = polygon.map((pt, idx) =>
    idx === vertexIndex ? { x: newPosition.x, y: floorY, z: newPosition.z } : { ...pt },
  );

  const updatedPolygons = polygons.map((poly, idx) =>
    idx === polygonIndex ? updatedPolygon : poly,
  );

  return ok(updatedPolygons);
}

/**
 * Moves a pending (not yet closed) floor point, preserving its Y coordinate.
 */
export function movePendingFloorPoint(
  points: readonly Vector3D[],
  pointIndex: number,
  newPosition: Vector3D,
): Result<Vector3D[], InvalidPolygonError> {
  const vertError = validateVertexIndex(points, pointIndex);
  if (vertError) return err(vertError);

  if (!isFiniteVector3D(newPosition)) {
    return err(new InvalidPolygonError('Nova posição do ponto pendente contém coordenadas inválidas.'));
  }

  const floorY = points[pointIndex].y;
  const updated = points.map((pt, idx) =>
    idx === pointIndex ? { x: newPosition.x, y: floorY, z: newPosition.z } : { ...pt },
  );

  return ok(updated);
}

/**
 * Inserts a new vertex on the edge starting at `edgeIndex` (between `edgeIndex` and `edgeIndex + 1`).
 * When `position` is omitted, inserts the exact midpoint of the edge.
 */
export function insertFloorPolygonVertex(
  polygons: readonly FloorPolygon[],
  polygonIndex: number,
  edgeIndex: number,
  position?: Vector3D,
): Result<InsertFloorVertexResult, InvalidPolygonError> {
  const polyError = validatePolygonIndex(polygons, polygonIndex);
  if (polyError) return err(polyError);

  const polygon = polygons[polygonIndex];
  if (polygon.length < MIN_FLOOR_POLYGON_VERTICES) {
    return err(
      new InvalidPolygonError(
        `Um polígono precisa ter pelo menos ${MIN_FLOOR_POLYGON_VERTICES} vértices para inserir pontos.`,
      ),
    );
  }

  const edgeError = validateVertexIndex(polygon, edgeIndex);
  if (edgeError) return err(edgeError);

  const current = polygon[edgeIndex];
  const next = polygon[(edgeIndex + 1) % polygon.length];

  let pointToInsert: Vector3D;
  if (position !== undefined) {
    if (!isFiniteVector3D(position)) {
      return err(new InvalidPolygonError('Posição do vértice inserido contém coordenadas inválidas.'));
    }
    pointToInsert = { x: position.x, y: current.y, z: position.z };
  } else {
    pointToInsert = {
      x: (current.x + next.x) * 0.5,
      y: current.y,
      z: (current.z + next.z) * 0.5,
    };
  }

  const insertedIndex = edgeIndex + 1;
  const updatedPolygon: Vector3D[] = [
    ...polygon.slice(0, insertedIndex).map((pt) => ({ ...pt })),
    pointToInsert,
    ...polygon.slice(insertedIndex).map((pt) => ({ ...pt })),
  ];

  const updatedPolygons = polygons.map((poly, idx) =>
    idx === polygonIndex ? updatedPolygon : poly,
  );

  return ok({ polygons: updatedPolygons, insertedIndex });
}

/**
 * Removes a vertex from an existing floor polygon, enforcing the minimum of 3 vertices.
 */
export function removeFloorPolygonVertex(
  polygons: readonly FloorPolygon[],
  polygonIndex: number,
  vertexIndex: number,
): Result<FloorPolygon[], InvalidPolygonError> {
  const polyError = validatePolygonIndex(polygons, polygonIndex);
  if (polyError) return err(polyError);

  const polygon = polygons[polygonIndex];
  const vertError = validateVertexIndex(polygon, vertexIndex);
  if (vertError) return err(vertError);

  if (polygon.length <= MIN_FLOOR_POLYGON_VERTICES) {
    return err(
      new InvalidPolygonError(
        `Um polígono de chão precisa manter pelo menos ${MIN_FLOOR_POLYGON_VERTICES} vértices.`,
      ),
    );
  }

  const updatedPolygon = polygon
    .filter((_, idx) => idx !== vertexIndex)
    .map((pt) => ({ ...pt }));

  const updatedPolygons = polygons.map((poly, idx) =>
    idx === polygonIndex ? updatedPolygon : poly,
  );

  return ok(updatedPolygons);
}

/**
 * Removes a pending point by index.
 */
export function removePendingFloorPoint(
  points: readonly Vector3D[],
  pointIndex: number,
): Result<Vector3D[], InvalidPolygonError> {
  const vertError = validateVertexIndex(points, pointIndex);
  if (vertError) return err(vertError);

  return ok(points.filter((_, idx) => idx !== pointIndex).map((pt) => ({ ...pt })));
}

/**
 * Removes an entire floor polygon by index.
 */
export function removeFloorPolygon(
  polygons: readonly FloorPolygon[],
  polygonIndex: number,
): Result<FloorPolygon[], InvalidPolygonError> {
  const polyError = validatePolygonIndex(polygons, polygonIndex);
  if (polyError) return err(polyError);

  return ok(polygons.filter((_, idx) => idx !== polygonIndex));
}
