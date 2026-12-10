import type { FaceAxis, FaceSign, SceneObjectConfig } from '@domain/entities/OccluderBlock';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import { resizeSceneObjectFace } from '@domain/services/SceneObjectEditorService';
import { err, ok, type Result } from '@shared/types/Result';

export interface ResizeSceneObjectFaceInput {
  readonly objects: readonly SceneObjectConfig[];
  readonly index: number;
  readonly axis: FaceAxis;
  readonly sign: FaceSign;
  readonly deltaWorld: number;
}

export class ResizeSceneObjectFaceUseCase {
  execute(input: ResizeSceneObjectFaceInput): Result<SceneObjectConfig[], InvalidPolygonError> {
    const next = resizeSceneObjectFace(
      input.objects,
      input.index,
      input.axis,
      input.sign,
      input.deltaWorld,
    );
    if (!next) {
      return err(new InvalidPolygonError('Objeto selecionado não suporta redimensionamento direto de face.'));
    }
    return ok(next);
  }
}
