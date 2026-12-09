import { describe, expect, it } from 'vitest';
import {
  buildNavMeshFromGeometryData,
  findEdgeSlideTarget,
  findNearestPointOnNavMesh,
  findTriangleAtXZ,
} from '@domain/services/NavMeshBuilder';
import { findNavPath } from '@domain/services/NavPathfinderService';
import { resolveObstacleCollision2D } from '@domain/services/ObstacleCollisionService';

function createSquareNavMesh(size = 200, floorY = -150) {
  const positions = new Float32Array([
    0, floorY, 0,
    size, floorY, 0,
    size, floorY, size,
    0, floorY, size,
  ]);
  const indices = [0, 1, 2, 0, 2, 3];
  return buildNavMeshFromGeometryData(positions, indices, floorY);
}

describe('NavMeshBuilder & NavPathfinderService', () => {
  it('constrói NavMesh com vizinhos internos e arestas de borda', () => {
    const navMesh = createSquareNavMesh(100, -150);

    expect(navMesh.triangles).toHaveLength(2);
    expect(navMesh.boundaryEdges).toHaveLength(4);
    expect(navMesh.triangles[0].neighbors).toHaveLength(1);
    expect(navMesh.triangles[1].neighbors).toHaveLength(1);
    expect(findTriangleAtXZ(navMesh, 50, 50)).not.toBeNull();
    expect(findTriangleAtXZ(navMesh, 150, 50)).toBeNull();
  });

  it('calcula caminho reto quando não há obstáculos', () => {
    const navMesh = createSquareNavMesh(200, -150);
    const path = findNavPath(navMesh, { x: 20, z: 20 }, { x: 180, z: 180 });

    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThanOrEqual(1);
    const last = path![path!.length - 1];
    expect(last.x).toBeCloseTo(180, 2);
    expect(last.y).toBe(-150);
    expect(last.z).toBeCloseTo(180, 2);
  });

  it('desvia de obstáculo 2D no meio do caminho respeitando clearance', () => {
    const navMesh = createSquareNavMesh(200, -150);
    const obstacle = {
      points: [
        { x: 90, z: 90 },
        { x: 110, z: 90 },
        { x: 110, z: 110 },
        { x: 90, z: 110 },
      ],
    };

    const path = findNavPath(
      navMesh,
      { x: 20, z: 100 },
      { x: 180, z: 100 },
      { obstacles: [obstacle], obstacleClearance: 18, turnRadius: 0 },
    );

    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(1);
    const passesAround = path!.some((pt) => Math.abs(pt.z - 100) > 10);
    expect(passesAround).toBe(true);
  });

  it('retorna ponto mais próximo no NavMesh quando o alvo está fora', () => {
    const navMesh = createSquareNavMesh(100, -150);
    const nearest = findNearestPointOnNavMesh(navMesh, 150, 50);

    expect(nearest).not.toBeNull();
    expect(nearest!.x).toBeCloseTo(100, 3);
    expect(nearest!.z).toBeCloseTo(50, 3);
  });

  it('desliza movimento bloqueado ao longo da borda mais próxima', () => {
    const navMesh = createSquareNavMesh(100, -150);
    const slide = findEdgeSlideTarget(navMesh, 50, 2, 10, -10);

    expect(slide).not.toBeNull();
    expect(slide!.x).toBeCloseTo(60, 2);
    expect(slide!.z).toBeCloseTo(2, 2);
  });

  it('resolve colisão 2D empurrando para fora do raio de clearance', () => {
    const obstacle = {
      points: [
        { x: 90, z: 90 },
        { x: 110, z: 90 },
        { x: 110, z: 110 },
        { x: 90, z: 110 },
      ],
    };

    const res = resolveObstacleCollision2D(70, 100, 85, 100, [obstacle], 15);
    expect(res.collided).toBe(true);
    expect(res.x).toBeLessThanOrEqual(75.01);
  });
});
