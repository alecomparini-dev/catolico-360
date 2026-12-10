import { describe, expect, it } from 'vitest';
import type { FloorPolygon } from '@domain/entities/FloorPolygon';
import {
  computeFloorPolygonEdgeMidpoints,
  insertFloorPolygonVertex,
  moveFloorPolygonVertex,
  movePendingFloorPoint,
  removeFloorPolygon,
  removeFloorPolygonVertex,
  removePendingFloorPoint,
} from '@domain/services/FloorPolygonEditorService';

const BASE_FLOOR_Y = -120;

function makeSquare(offsetX = 0): FloorPolygon {
  return [
    { x: offsetX + 0, y: BASE_FLOOR_Y, z: 0 },
    { x: offsetX + 100, y: BASE_FLOOR_Y, z: 0 },
    { x: offsetX + 100, y: BASE_FLOOR_Y, z: 100 },
    { x: offsetX + 0, y: BASE_FLOOR_Y, z: 100 },
  ];
}

describe('FloorPolygonEditorService', () => {
  describe('computeFloorPolygonEdgeMidpoints', () => {
    it('computes midpoints for all closed polygon edges', () => {
      const midpoints = computeFloorPolygonEdgeMidpoints(makeSquare());

      expect(midpoints).toEqual([
        { x: 50, y: BASE_FLOOR_Y, z: 0 },
        { x: 100, y: BASE_FLOOR_Y, z: 50 },
        { x: 50, y: BASE_FLOOR_Y, z: 100 },
        { x: 0, y: BASE_FLOOR_Y, z: 50 },
      ]);
    });

    it('returns empty array for fewer than 2 points', () => {
      expect(computeFloorPolygonEdgeMidpoints([{ x: 0, y: 0, z: 0 }])).toEqual([]);
    });
  });

  describe('moveFloorPolygonVertex', () => {
    it('moves a vertex while preserving the polygon floor Y and immutability', () => {
      const polygons = [makeSquare(0), makeSquare(200)];
      const result = moveFloorPolygonVertex(polygons, 0, 1, { x: 140, y: 999, z: -25 });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value[0][1]).toEqual({ x: 140, y: BASE_FLOOR_Y, z: -25 });
      expect(polygons[0][1]).toEqual({ x: 100, y: BASE_FLOOR_Y, z: 0 });
      expect(result.value[1]).toBe(polygons[1]);
    });

    it('fails on out-of-bounds indices or non-finite coordinates', () => {
      const polygons = [makeSquare()];
      expect(moveFloorPolygonVertex(polygons, 2, 0, { x: 1, y: 0, z: 1 }).ok).toBe(false);
      expect(moveFloorPolygonVertex(polygons, 0, 9, { x: 1, y: 0, z: 1 }).ok).toBe(false);
      expect(moveFloorPolygonVertex(polygons, 0, 0, { x: Number.NaN, y: 0, z: 1 }).ok).toBe(false);
    });
  });

  describe('movePendingFloorPoint', () => {
    it('moves a pending point while preserving its Y coordinate', () => {
      const pending = [
        { x: 10, y: BASE_FLOOR_Y, z: 20 },
        { x: 50, y: BASE_FLOOR_Y, z: 60 },
      ];
      const result = movePendingFloorPoint(pending, 0, { x: 30, y: 0, z: 40 });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value[0]).toEqual({ x: 30, y: BASE_FLOOR_Y, z: 40 });
      expect(pending[0]).toEqual({ x: 10, y: BASE_FLOOR_Y, z: 20 });
    });
  });

  describe('insertFloorPolygonVertex', () => {
    it('inserts the edge midpoint when no explicit position is given', () => {
      const polygons = [makeSquare()];
      const result = insertFloorPolygonVertex(polygons, 0, 0);

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value.insertedIndex).toBe(1);
      expect(result.value.polygons[0]).toHaveLength(5);
      expect(result.value.polygons[0][1]).toEqual({ x: 50, y: BASE_FLOOR_Y, z: 0 });
    });

    it('inserts on the closing edge (last vertex -> first vertex)', () => {
      const polygons = [makeSquare()];
      const result = insertFloorPolygonVertex(polygons, 0, 3);

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value.insertedIndex).toBe(4);
      expect(result.value.polygons[0][4]).toEqual({ x: 0, y: BASE_FLOOR_Y, z: 50 });
    });

    it('inserts an explicit position locked to floor Y', () => {
      const polygons = [makeSquare()];
      const result = insertFloorPolygonVertex(polygons, 0, 1, { x: 125, y: 42, z: 55 });

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value.polygons[0][2]).toEqual({ x: 125, y: BASE_FLOOR_Y, z: 55 });
    });
  });

  describe('removeFloorPolygonVertex', () => {
    it('removes a vertex when polygon has more than 3 vertices', () => {
      const polygons = [makeSquare()];
      const result = removeFloorPolygonVertex(polygons, 0, 2);

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value[0]).toHaveLength(3);
      expect(result.value[0][2]).toEqual({ x: 0, y: BASE_FLOOR_Y, z: 100 });
    });

    it('refuses to remove a vertex when polygon has only 3 vertices', () => {
      const triangle: FloorPolygon = [
        { x: 0, y: BASE_FLOOR_Y, z: 0 },
        { x: 100, y: BASE_FLOOR_Y, z: 0 },
        { x: 50, y: BASE_FLOOR_Y, z: 100 },
      ];
      const result = removeFloorPolygonVertex([triangle], 0, 1);

      expect(result.ok).toBe(false);
    });
  });

  describe('removePendingFloorPoint', () => {
    it('removes any pending point by index', () => {
      const points = [
        { x: 0, y: BASE_FLOOR_Y, z: 0 },
        { x: 10, y: BASE_FLOOR_Y, z: 0 },
        { x: 20, y: BASE_FLOOR_Y, z: 0 },
      ];
      const result = removePendingFloorPoint(points, 1);

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value).toHaveLength(2);
      expect(result.value[1].x).toBe(20);
    });
  });

  describe('removeFloorPolygon', () => {
    it('removes only the targeted polygon', () => {
      const polygons = [makeSquare(0), makeSquare(200)];
      const result = removeFloorPolygon(polygons, 0);

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value).toHaveLength(1);
      expect(result.value[0][0].x).toBe(200);
    });

    it('fails on invalid polygon index', () => {
      expect(removeFloorPolygon([makeSquare()], -1).ok).toBe(false);
      expect(removeFloorPolygon([makeSquare()], 1).ok).toBe(false);
    });
  });
});
