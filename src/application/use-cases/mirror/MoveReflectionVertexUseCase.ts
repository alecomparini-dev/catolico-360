import type { MirrorConfig } from '@domain/entities/Mirror';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  movePendingReflectionDir,
  moveReflectionVertex,
} from '@domain/services/ReflectionEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import type { Result } from '@shared/types/Result';

export interface MoveReflectionVertexInput {
  readonly reflections: readonly MirrorConfig[];
  readonly reflectionIndex: number;
  readonly vertexIndex: number;
  readonly newDir: Vector3D;
}

export interface MovePendingReflectionDirInput {
  readonly dirs: readonly Vector3D[];
  readonly dirIndex: number;
  readonly newDir: Vector3D;
}

export class MoveReflectionVertexUseCase {
  executeOnReflection(
    input: MoveReflectionVertexInput,
  ): Result<MirrorConfig[], InvalidPolygonError> {
    return moveReflectionVertex(
      input.reflections,
      input.reflectionIndex,
      input.vertexIndex,
      input.newDir,
    );
  }

  executeOnPending(
    input: MovePendingReflectionDirInput,
  ): Result<Vector3D[], InvalidPolygonError> {
    return movePendingReflectionDir(input.dirs, input.dirIndex, input.newDir);
  }
}
