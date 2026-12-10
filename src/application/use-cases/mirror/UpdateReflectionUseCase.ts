import type { MirrorConfig } from '@domain/entities/Mirror';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  updateReflectionProperties,
  type ReflectionPropertiesPatch,
} from '@domain/services/ReflectionEditorService';
import type { Result } from '@shared/types/Result';

export interface UpdateReflectionInput {
  readonly reflections: readonly MirrorConfig[];
  readonly reflectionIndex: number;
  readonly patch: ReflectionPropertiesPatch;
}

export class UpdateReflectionUseCase {
  execute(input: UpdateReflectionInput): Result<MirrorConfig[], InvalidPolygonError> {
    return updateReflectionProperties(input.reflections, input.reflectionIndex, input.patch);
  }
}
