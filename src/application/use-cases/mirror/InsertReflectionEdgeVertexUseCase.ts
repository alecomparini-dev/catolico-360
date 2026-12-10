import type { MirrorConfig } from '@domain/entities/Mirror';
import type { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  insertReflectionVertex,
  type InsertReflectionVertexResult,
} from '@domain/services/ReflectionEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import type { Result } from '@shared/types/Result';

export interface InsertReflectionEdgeVertexInput {
  readonly reflections: readonly MirrorConfig[];
  readonly reflectionIndex: number;
  readonly edgeIndex: number;
  readonly dir?: Vector3D;
}

export class InsertReflectionEdgeVertexUseCase {
  execute(
    input: InsertReflectionEdgeVertexInput,
  ): Result<InsertReflectionVertexResult, InvalidPolygonError> {
    return insertReflectionVertex(
      input.reflections,
      input.reflectionIndex,
      input.edgeIndex,
      input.dir,
    );
  }
}
