import { describe, expect, it } from 'vitest';
import { createPrimitiveObject } from '@domain/services/SceneObjectEditorService';
import {
  canRedoSceneObjectHistory,
  canUndoSceneObjectHistory,
  createSceneObjectHistory,
  pushSceneObjectHistory,
  redoSceneObjectHistory,
  undoSceneObjectHistory,
} from '@domain/services/SceneObjectHistoryService';

describe('SceneObjectHistoryService', () => {
  it('supports undo, redo, branching clear of future, and maxDepth limit', () => {
    const obj1 = createPrimitiveObject([], 'box', { x: 0, y: -150, z: -100 });
    const obj2 = createPrimitiveObject([obj1], 'sphere', { x: 50, y: -150, z: -120 });

    let history = createSceneObjectHistory([], -1, 2);
    expect(canUndoSceneObjectHistory(history)).toBe(false);
    expect(canRedoSceneObjectHistory(history)).toBe(false);

    history = pushSceneObjectHistory(history, { objects: [obj1], selectedIndex: 0 });
    history = pushSceneObjectHistory(history, { objects: [obj1, obj2], selectedIndex: 1 });
    expect(canUndoSceneObjectHistory(history)).toBe(true);
    expect(history.present.objects).toHaveLength(2);

    const undone = undoSceneObjectHistory(history)!;
    expect(undone.present.objects).toHaveLength(1);
    expect(canRedoSceneObjectHistory(undone)).toBe(true);

    const redone = redoSceneObjectHistory(undone)!;
    expect(redone.present.objects).toHaveLength(2);

    // Branching after undo clears future
    const branched = pushSceneObjectHistory(undone, { objects: [obj2], selectedIndex: 0 });
    expect(canRedoSceneObjectHistory(branched)).toBe(false);
    expect(branched.past.length).toBeLessThanOrEqual(2);
  });
});
