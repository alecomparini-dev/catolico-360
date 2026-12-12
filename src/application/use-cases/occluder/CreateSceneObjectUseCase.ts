import type {
  SceneObjectConfig,
  SilhouetteAnchorMode,
  SilhouetteExtrudeMode,
} from '@domain/entities/OccluderBlock';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import {
  createPrimitiveObject,
  createPrismObject,
  createSilhouetteObject,
  createVelarioSceneObject,
  createWallObject,
  type PrimitiveKind,
} from '@domain/services/SceneObjectEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import { err, ok, type Result } from '@shared/types/Result';

export type CreateSceneObjectInput =
  | {
      readonly mode: 'primitive';
      readonly objects: readonly SceneObjectConfig[];
      readonly kind: PrimitiveKind;
      readonly floorPoint: Vector3D;
      readonly name?: string;
    }
  | {
      readonly mode: 'velario';
      readonly objects: readonly SceneObjectConfig[];
      readonly floorPoint: Vector3D;
      readonly name?: string;
    }
  | {
      readonly mode: 'wall';
      readonly objects: readonly SceneObjectConfig[];
      readonly floorPoints: readonly Vector3D[];
      readonly height?: number;
      readonly thickness?: number;
      readonly name?: string;
    }
  | {
      readonly mode: 'prism';
      readonly objects: readonly SceneObjectConfig[];
      readonly floorPoints: readonly Vector3D[];
      readonly height?: number;
      readonly name?: string;
    }
  | {
      readonly mode: 'silhouette';
      readonly objects: readonly SceneObjectConfig[];
      readonly dirs: readonly Vector3D[];
      readonly anchorMode?: SilhouetteAnchorMode;
      readonly anchorA?: Vector3D;
      readonly anchorB?: Vector3D;
      readonly anchorPoints?: readonly Vector3D[];
      readonly distance?: number;
      readonly thickness?: number;
      readonly extrudeMode?: SilhouetteExtrudeMode;
      readonly name?: string;
    };

export interface CreateSceneObjectOutput {
  readonly objects: SceneObjectConfig[];
  readonly createdIndex: number;
  readonly createdObject: SceneObjectConfig;
}

export class CreateSceneObjectUseCase {
  execute(input: CreateSceneObjectInput): Result<CreateSceneObjectOutput, InvalidPolygonError> {
    let created: SceneObjectConfig | null = null;

    if (input.mode === 'primitive') {
      created = createPrimitiveObject(input.objects, input.kind, input.floorPoint, input.name);
    } else if (input.mode === 'velario') {
      created = createVelarioSceneObject(input.objects, input.floorPoint, input.name);
    } else if (input.mode === 'wall') {
      created = createWallObject(input.objects, input.floorPoints, {
        height: input.height,
        thickness: input.thickness,
        name: input.name,
      });
      if (!created) {
        return err(new InvalidPolygonError('Parede requer pelo menos 2 pontos no chão.'));
      }
    } else if (input.mode === 'prism') {
      created = createPrismObject(input.objects, input.floorPoints, {
        height: input.height,
        name: input.name,
      });
      if (!created) {
        return err(new InvalidPolygonError('Bloco poligonal requer pelo menos 3 pontos no chão.'));
      }
    } else {
      created = createSilhouetteObject(input.objects, input.dirs, {
        anchorMode: input.anchorMode,
        anchorA: input.anchorA,
        anchorB: input.anchorB,
        anchorPoints: input.anchorPoints,
        distance: input.distance,
        thickness: input.thickness,
        extrudeMode: input.extrudeMode,
        name: input.name,
      });
      if (!created) {
        return err(new InvalidPolygonError('Silhueta requer pelo menos 3 pontos na foto.'));
      }
    }

    const nextObjects = [...input.objects, created];
    return ok({
      objects: nextObjects,
      createdIndex: nextObjects.length - 1,
      createdObject: created,
    });
  }
}
