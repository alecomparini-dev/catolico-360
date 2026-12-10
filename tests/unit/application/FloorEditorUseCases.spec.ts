import { describe, expect, it } from 'vitest';
import { InsertFloorEdgeVertexUseCase } from '@application/use-cases/floor/InsertFloorEdgeVertexUseCase';
import { MoveFloorVertexUseCase } from '@application/use-cases/floor/MoveFloorVertexUseCase';
import { RemoveFloorPolygonUseCase } from '@application/use-cases/floor/RemoveFloorPolygonUseCase';
import { RemoveFloorVertexUseCase } from '@application/use-cases/floor/RemoveFloorVertexUseCase';
import type { FloorPolygon } from '@domain/entities/FloorPolygon';

const POLYGONS: readonly FloorPolygon[] = [
  [
    { x: 0, y: -120, z: 0 },
    { x: 100, y: -120, z: 0 },
    { x: 100, y: -120, z: 100 },
    { x: 0, y: -120, z: 100 },
  ],
  [
    { x: 200, y: -120, z: 0 },
    { x: 300, y: -120, z: 0 },
    { x: 250, y: -120, z: 80 },
  ],
];

describe('Floor Editor Use Cases', () => {
  it('MoveFloorVertexUseCase moves polygon and pending vertices', () => {
    const useCase = new MoveFloorVertexUseCase();

    const polyResult = useCase.executeOnPolygon({
      polygons: POLYGONS,
      polygonIndex: 0,
      vertexIndex: 0,
      newPosition: { x: -20, y: 0, z: -10 },
    });
    expect(polyResult.ok).toBe(true);
    if (polyResult.ok) {
      expect(polyResult.value[0][0]).toEqual({ x: -20, y: -120, z: -10 });
    }

    const pendingResult = useCase.executeOnPending({
      points: [{ x: 10, y: -120, z: 10 }],
      pointIndex: 0,
      newPosition: { x: 45, y: 12, z: 55 },
    });
    expect(pendingResult.ok).toBe(true);
    if (pendingResult.ok) {
      expect(pendingResult.value[0]).toEqual({ x: 45, y: -120, z: 55 });
    }
  });

  it('InsertFloorEdgeVertexUseCase inserts a vertex on an edge', () => {
    const useCase = new InsertFloorEdgeVertexUseCase();
    const result = useCase.execute({
      polygons: POLYGONS,
      polygonIndex: 0,
      edgeIndex: 2,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.insertedIndex).toBe(3);
    expect(result.value.polygons[0][3]).toEqual({ x: 50, y: -120, z: 100 });
  });

  it('RemoveFloorVertexUseCase removes polygon vertices when > 3 and blocks on triangle', () => {
    const useCase = new RemoveFloorVertexUseCase();

    const okResult = useCase.executeOnPolygon({
      polygons: POLYGONS,
      polygonIndex: 0,
      vertexIndex: 1,
    });
    expect(okResult.ok).toBe(true);
    if (okResult.ok) {
      expect(okResult.value[0]).toHaveLength(3);
    }

    const errResult = useCase.executeOnPolygon({
      polygons: POLYGONS,
      polygonIndex: 1,
      vertexIndex: 0,
    });
    expect(errResult.ok).toBe(false);
  });

  it('RemoveFloorPolygonUseCase deletes an individual floor polygon', () => {
    const useCase = new RemoveFloorPolygonUseCase();
    const result = useCase.execute({ polygons: POLYGONS, polygonIndex: 1 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0]).toHaveLength(4);
  });
});
