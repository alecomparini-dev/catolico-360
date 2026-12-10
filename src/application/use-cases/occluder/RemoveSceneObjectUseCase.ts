import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import { removeSceneObject } from '@domain/services/SceneObjectEditorService';
import { err, ok, type Result } from '@shared/types/Result';

export interface RemoveSceneObjectInput {
  readonly objects: readonly SceneObjectConfig[];
  readonly index: number;
}

export class RemoveSceneObjectUseCase {
  execute(input: RemoveSceneObjectInput): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = removeSceneObject(input.objects, input.index);
    if (!next) {
      return err(new InvalidPolygonError('Índice de objeto inválido para remoção.'));
    }
    return ok(next);
  }
}
