import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import { duplicateSceneObject } from '@domain/services/SceneObjectEditorService';
import { err, ok, type Result } from '@shared/types/Result';

export interface DuplicateSceneObjectInput {
  readonly objects: readonly SceneObjectConfig[];
  readonly index: number;
  readonly lateralOffset?: number;
}

export interface DuplicateSceneObjectOutput {
  readonly objects: SceneObjectConfig[];
  readonly createdIndex: number;
}

export class DuplicateSceneObjectUseCase {
  execute(input: DuplicateSceneObjectInput): Result<DuplicateSceneObjectOutput, InvalidPolygonError> {
    const result = duplicateSceneObject(input.objects, input.index, input.lateralOffset);
    if (!result) {
      return err(new InvalidPolygonError('Nenhum objeto válido selecionado para duplicar.'));
    }
    return ok(result);
  }
}
