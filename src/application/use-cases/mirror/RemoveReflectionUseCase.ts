import type { MirrorConfig } from '@domain/entities/Mirror';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import { removeReflection } from '@domain/services/ReflectionEditorService';
import type { Result } from '@shared/types/Result';

export interface RemoveReflectionInput {
  readonly reflections: readonly MirrorConfig[];
  readonly reflectionIndex: number;
}

export class RemoveReflectionUseCase {
  execute(input: RemoveReflectionInput): Result<MirrorConfig[], InvalidPolygonError> {
    return removeReflection(input.reflections, input.reflectionIndex);
  }
}
