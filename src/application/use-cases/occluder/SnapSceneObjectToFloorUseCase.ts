import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import { snapSceneObjectToFloor } from '@domain/services/SceneObjectEditorService';
import { err, ok, type Result } from '@shared/types/Result';

export interface SnapSceneObjectToFloorInput {
  readonly objects: readonly SceneObjectConfig[];
  readonly index: number;
  readonly floorY: number;
}

export class SnapSceneObjectToFloorUseCase {
  execute(input: SnapSceneObjectToFloorInput): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = snapSceneObjectToFloor(input.objects, input.index, input.floorY);
    if (!next) {
      return err(new InvalidPolygonError('Nenhum objeto válido selecionado para apoiar no chão.'));
    }
    return ok(next);
  }
}
