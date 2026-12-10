import { describe, expect, it } from 'vitest';
import { CreateSceneObjectUseCase } from '@application/use-cases/occluder/CreateSceneObjectUseCase';
import { DuplicateSceneObjectUseCase } from '@application/use-cases/occluder/DuplicateSceneObjectUseCase';
import { EditSceneObjectVertexUseCase } from '@application/use-cases/occluder/EditSceneObjectVertexUseCase';
import { RemoveSceneObjectUseCase } from '@application/use-cases/occluder/RemoveSceneObjectUseCase';
import { ResizeSceneObjectFaceUseCase } from '@application/use-cases/occluder/ResizeSceneObjectFaceUseCase';
import { SnapSceneObjectToFloorUseCase } from '@application/use-cases/occluder/SnapSceneObjectToFloorUseCase';
import { UpdateSceneObjectUseCase } from '@application/use-cases/occluder/UpdateSceneObjectUseCase';

describe('SceneObject Use Cases', () => {
  const createUC = new CreateSceneObjectUseCase();
  const updateUC = new UpdateSceneObjectUseCase();
  const dupUC = new DuplicateSceneObjectUseCase();
  const removeUC = new RemoveSceneObjectUseCase();
  const snapUC = new SnapSceneObjectToFloorUseCase();
  const resizeUC = new ResizeSceneObjectFaceUseCase();
  const vertexUC = new EditSceneObjectVertexUseCase();

  it('executes full CRUD + face resize + snap + duplicate lifecycle', () => {
    const created = createUC.execute({
      mode: 'primitive',
      objects: [],
      kind: 'cylinder',
      floorPoint: { x: 40, y: -150, z: -180 },
      name: 'Pilastra Redonda',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = updateUC.execute({
      objects: created.value.objects,
      index: 0,
      patch: { transform: { position: { y: -100 } }, collide: false },
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.value[0].collide).toBe(false);

    const snapped = snapUC.execute({ objects: updated.value, index: 0, floorY: -150 });
    expect(snapped.ok).toBe(true);
    if (!snapped.ok) return;
    expect(snapped.value[0].transform.position.y).toBe(-150);

    const resized = resizeUC.execute({
      objects: snapped.value,
      index: 0,
      axis: 'y',
      sign: 1,
      deltaWorld: 40,
    });
    expect(resized.ok).toBe(true);
    if (!resized.ok) return;
    expect(resized.value[0].geometry.kind === 'cylinder' && resized.value[0].geometry.height).toBe(220);

    const dup = dupUC.execute({ objects: resized.value, index: 0 });
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.value.objects).toHaveLength(2);

    const removed = removeUC.execute({ objects: dup.value.objects, index: 1 });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.value).toHaveLength(1);
  });

  it('validates minimum point requirements for wall, prism, and silhouette', () => {
    const badWall = createUC.execute({
      mode: 'wall',
      objects: [],
      floorPoints: [{ x: 0, y: -150, z: -100 }],
    });
    expect(badWall.ok).toBe(false);

    const badPrism = createUC.execute({
      mode: 'prism',
      objects: [],
      floorPoints: [
        { x: 0, y: -150, z: -100 },
        { x: 50, y: -150, z: -100 },
      ],
    });
    expect(badPrism.ok).toBe(false);

    const badSil = createUC.execute({
      mode: 'silhouette',
      objects: [],
      dirs: [{ x: 0, y: 0, z: -1 }],
    });
    expect(badSil.ok).toBe(false);

    const goodSil = createUC.execute({
      mode: 'silhouette',
      objects: [],
      dirs: [
        { x: -0.2, y: 0, z: -1 },
        { x: 0.2, y: 0, z: -1 },
        { x: 0, y: -0.2, z: -1 },
      ],
    });
    expect(goodSil.ok).toBe(true);
    if (!goodSil.ok) return;

    const badHole = vertexUC.addSilhouetteHole(goodSil.value.objects, 0, [{ x: 0, y: 0, z: -1 }]);
    expect(badHole.ok).toBe(false);
  });
});
