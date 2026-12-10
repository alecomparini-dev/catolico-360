import type { MirrorConfig } from '@domain/entities/Mirror';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  createReflection,
  type CreateReflectionOptions,
  type CreateReflectionResult,
} from '@domain/services/ReflectionEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import type { Result } from '@shared/types/Result';

export interface CreateReflectionInput {
  readonly reflections: readonly MirrorConfig[];
  readonly dirs: readonly Vector3D[];
  readonly options?: CreateReflectionOptions;
}

export class CreateReflectionUseCase {
  execute(input: CreateReflectionInput): Result<CreateReflectionResult, InvalidPolygonError> {
    return createReflection(input.reflections, input.dirs, input.options);
  }
}
