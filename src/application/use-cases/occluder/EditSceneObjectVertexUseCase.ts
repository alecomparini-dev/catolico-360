import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  addSilhouetteHole,
  insertSilhouetteEdgeVertex,
  insertWallOrPrismEdgeVertex,
  moveSilhouetteAnchor,
  moveSilhouetteAnchorPoint,
  moveSilhouetteVertex,
  moveWallOrPrismVertex,
  removeLastSilhouetteHole,
  removeSilhouetteVertex,
  removeWallOrPrismVertex,
} from '@domain/services/SceneObjectEditorService';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import { err, ok, type Result } from '@shared/types/Result';

export class EditSceneObjectVertexUseCase {
  moveFloorVertex(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    vertexIndex: number,
    nextLocalPoint: Vector2D,
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = moveWallOrPrismVertex(objects, objectIndex, vertexIndex, nextLocalPoint);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Não foi possível mover o vértice do objeto.'));
  }

  insertFloorEdgeVertex(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    edgeIndex: number,
    newLocalPoint: Vector2D,
  ): Result<{ objects: SceneObjectConfig[]; insertedVertexIndex: number }, InvalidPolygonError> {
    const next = insertWallOrPrismEdgeVertex(objects, objectIndex, edgeIndex, newLocalPoint);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Não foi possível inserir vértice na aresta.'));
  }

  removeFloorVertex(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    vertexIndex: number,
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = removeWallOrPrismVertex(objects, objectIndex, vertexIndex);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Número mínimo de vértices atingido.'));
  }

  moveSilhouetteVertex(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    vertexIndex: number,
    nextDir: Vector3D,
    holeIndex = -1,
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = moveSilhouetteVertex(objects, objectIndex, vertexIndex, nextDir, holeIndex);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Não foi possível mover vértice da silhueta.'));
  }

  insertSilhouetteEdgeVertex(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    edgeIndex: number,
    newDir: Vector3D,
    holeIndex = -1,
  ): Result<{ objects: SceneObjectConfig[]; insertedVertexIndex: number }, InvalidPolygonError> {
    const next = insertSilhouetteEdgeVertex(objects, objectIndex, edgeIndex, newDir, holeIndex);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Não foi possível inserir vértice na borda da silhueta.'));
  }

  removeSilhouetteVertex(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    vertexIndex: number,
    holeIndex = -1,
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = removeSilhouetteVertex(objects, objectIndex, vertexIndex, holeIndex);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('A silhueta precisa de pelo menos 3 vértices.'));
  }

  addSilhouetteHole(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    holeDirs: readonly Vector3D[],
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = addSilhouetteHole(objects, objectIndex, holeDirs);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Um vão (recorte) requer pelo menos 3 pontos na foto.'));
  }

  removeLastSilhouetteHole(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = removeLastSilhouetteHole(objects, objectIndex);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Esta silhueta não possui vãos para remover.'));
  }

  moveSilhouetteAnchor(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    which: 'A' | 'B',
    nextPoint: Vector3D,
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = moveSilhouetteAnchor(objects, objectIndex, which, nextPoint);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Não foi possível mover a âncora no chão.'));
  }

  moveSilhouetteAnchorPoint(
    objects: readonly SceneObjectConfig[],
    objectIndex: number,
    pointIndex: number,
    nextPoint: Vector3D,
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = moveSilhouetteAnchorPoint(objects, objectIndex, pointIndex, nextPoint);
    return next
      ? ok(next)
      : err(new InvalidPolygonError('Não foi possível mover o canto da base no chão.'));
  }
}
