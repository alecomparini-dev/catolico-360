import { describe, expect, it } from 'vitest';
import {
  clamp,
  closestPointOnSegment2D,
  computeConvexHull2D,
  pointInPolygon2D,
  pointInTriangle2D,
  segmentsProperlyIntersect2D,
  shortestAngleDiff,
  triArea2,
} from '@shared/math/geometry2d';

describe('geometry2d', () => {
  it('calcula área com sinal corretamente no plano XZ', () => {
    const a = { x: 0, z: 0 };
    const b = { x: 10, z: 0 };
    const c = { x: 0, z: 10 };

    expect(triArea2(a, b, c)).toBe(100);
    expect(triArea2(a, c, b)).toBe(-100);
  });

  it('detecta ponto dentro e fora de triângulo', () => {
    const a = { x: 0, z: 0 };
    const b = { x: 10, z: 0 };
    const c = { x: 0, z: 10 };

    expect(pointInTriangle2D(2, 2, a, b, c)).toBe(true);
    expect(pointInTriangle2D(8, 8, a, b, c)).toBe(false);
  });

  it('encontra ponto mais próximo em segmento', () => {
    const p = closestPointOnSegment2D(5, 10, 0, 0, 10, 0);
    expect(p).toEqual({ x: 5, z: 0 });

    const clamped = closestPointOnSegment2D(25, 4, 0, 0, 10, 0);
    expect(clamped).toEqual({ x: 10, z: 0 });
  });

  it('detecta interseção própria entre segmentos', () => {
    expect(
      segmentsProperlyIntersect2D(
        { x: 0, z: 0 },
        { x: 10, z: 10 },
        { x: 0, z: 10 },
        { x: 10, z: 0 },
      ),
    ).toBe(true);

    expect(
      segmentsProperlyIntersect2D(
        { x: 0, z: 0 },
        { x: 10, z: 0 },
        { x: 0, z: 5 },
        { x: 10, z: 5 },
      ),
    ).toBe(false);
  });

  it('detecta ponto dentro de polígono 2D e calcula convex hull', () => {
    const square = [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
      { x: 0, z: 10 },
    ];

    expect(pointInPolygon2D(5, 5, square)).toBe(true);
    expect(pointInPolygon2D(15, 5, square)).toBe(false);

    const hull = computeConvexHull2D([...square, { x: 5, z: 5 }]);
    expect(hull).toHaveLength(4);
  });

  it('calcula clamp e menor diferença angular', () => {
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(shortestAngleDiff(0, Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2, 5);
  });
});
