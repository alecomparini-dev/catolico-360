import type { MirrorConfig } from '@domain/entities/Mirror';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  removePendingReflectionDir,
  removeReflectionVertex,
} from '@domain/services/ReflectionEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import type { Result } from '@shared/types/Result';

export interface RemoveReflectionVertexInput {
  readonly reflections: readonly MirrorConfig[];
  readonly reflectionIndex: number;
  readonly vertexIndex: number;
}

export interface RemovePendingReflectionDirInput {
  readonly dirs: readonly Vector3D[];
  readonly dirIndex: number;
}

export class RemoveReflectionVertexUseCase {
  executeOnReflection(
    input: RemoveReflectionVertexInput,
  ): Result<MirrorConfig[], InvalidPolygonError> {
    return removeReflectionVertex(input.reflections, input.reflectionIndex, input.vertexIndex);
  }

  executeOnPending(
    input: RemovePendingReflectionDirInput,
  ): Result<Vector3D[], InvalidPolygonError> {
    return removePendingReflectionDir(input.dirs, input.dirIndex);
  }
}
