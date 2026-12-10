import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  nudgeSceneObjectRadial,
  updateSceneObject,
  type SceneObjectPatch,
} from '@domain/services/SceneObjectEditorService';
import { err, ok, type Result } from '@shared/types/Result';

export interface UpdateSceneObjectInput {
  readonly objects: readonly SceneObjectConfig[];
  readonly index: number;
  readonly patch: SceneObjectPatch;
}

export class UpdateSceneObjectUseCase {
  execute(input: UpdateSceneObjectInput): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = updateSceneObject(input.objects, input.index, input.patch);
    if (!next) {
      return err(new InvalidPolygonError('Índice de objeto inválido para atualização.'));
    }
    return ok(next);
  }

  nudgeRadial(
    objects: readonly SceneObjectConfig[],
    index: number,
    deltaDistance: number,
  ): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = nudgeSceneObjectRadial(objects, index, deltaDistance);
    if (!next) {
      return err(new InvalidPolygonError('Índice de objeto inválido para ajuste radial.'));
    }
    return ok(next);
  }
}
