import { describe, expect, it } from 'vitest';
import { CreateReflectionUseCase } from '@application/use-cases/mirror/CreateReflectionUseCase';
import { InsertReflectionEdgeVertexUseCase } from '@application/use-cases/mirror/InsertReflectionEdgeVertexUseCase';
import { MoveReflectionVertexUseCase } from '@application/use-cases/mirror/MoveReflectionVertexUseCase';
import { RemoveReflectionUseCase } from '@application/use-cases/mirror/RemoveReflectionUseCase';
import { RemoveReflectionVertexUseCase } from '@application/use-cases/mirror/RemoveReflectionVertexUseCase';
import { UpdateReflectionUseCase } from '@application/use-cases/mirror/UpdateReflectionUseCase';
import type { Vector3D } from '@domain/value-objects/Vector3D';

const SAMPLE_DIRS: Vector3D[] = [
  { x: -0.5, y: 0.5, z: -1 },
  { x: 0.5, y: 0.5, z: -1 },
  { x: 0.5, y: -0.5, z: -1 },
  { x: -0.5, y: -0.5, z: -1 },
];

describe('Reflection Editor Use Cases', () => {
  it('orchestrates create, update, vertex editing, and removal of multiple reflections', () => {
    const createUseCase = new CreateReflectionUseCase();
    const updateUseCase = new UpdateReflectionUseCase();
    const moveVertexUseCase = new MoveReflectionVertexUseCase();
    const insertVertexUseCase = new InsertReflectionEdgeVertexUseCase();
    const removeVertexUseCase = new RemoveReflectionVertexUseCase();
    const removeReflectionUseCase = new RemoveReflectionUseCase();

    // Create reflection 1 (TV)
    const createdTv = createUseCase.execute({
      reflections: [],
      dirs: SAMPLE_DIRS,
      options: { name: 'TV', distance: 210 },
    });
    expect(createdTv.ok).toBe(true);
    if (!createdTv.ok) return;

    // Create reflection 2 (Porta de Vidro)
    const createdDoor = createUseCase.execute({
      reflections: createdTv.value.reflections,
      dirs: SAMPLE_DIRS,
      options: { name: 'Porta de Vidro', distance: 260, opacity: 0.7 },
    });
    expect(createdDoor.ok).toBe(true);
    if (!createdDoor.ok) return;
    expect(createdDoor.value.reflections).toHaveLength(2);

    // Update reflection 2 properties
    const updated = updateUseCase.execute({
      reflections: createdDoor.value.reflections,
      reflectionIndex: 1,
      patch: { yawDeg: 12, opacity: 0.55 },
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.value[1].yawDeg).toBe(12);
    expect(updated.value[1].opacity).toBe(0.55);

    // Insert vertex on reflection 1 edge 0
    const inserted = insertVertexUseCase.execute({
      reflections: updated.value,
      reflectionIndex: 0,
      edgeIndex: 0,
    });
    expect(inserted.ok).toBe(true);
    if (!inserted.ok) return;
    expect(inserted.value.reflections[0].dirs).toHaveLength(5);

    // Move inserted vertex
    const moved = moveVertexUseCase.executeOnReflection({
      reflections: inserted.value.reflections,
      reflectionIndex: 0,
      vertexIndex: inserted.value.insertedIndex,
      newDir: { x: 0, y: 1, z: -1 },
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;

    // Remove inserted vertex
    const removedVert = removeVertexUseCase.executeOnReflection({
      reflections: moved.value,
      reflectionIndex: 0,
      vertexIndex: inserted.value.insertedIndex,
    });
    expect(removedVert.ok).toBe(true);
    if (!removedVert.ok) return;
    expect(removedVert.value[0].dirs).toHaveLength(4);

    // Remove reflection 1, leaving Porta de Vidro
    const removedRef = removeReflectionUseCase.execute({
      reflections: removedVert.value,
      reflectionIndex: 0,
    });
    expect(removedRef.ok).toBe(true);
    if (!removedRef.ok) return;
    expect(removedRef.value).toHaveLength(1);
    expect(removedRef.value[0].name).toBe('Porta de Vidro');
  });
});
