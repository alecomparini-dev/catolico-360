import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';

export interface SceneObjectSnapshot {
  readonly objects: readonly SceneObjectConfig[];
  readonly selectedIndex: number;
}

export interface SceneObjectHistoryState {
  readonly past: readonly SceneObjectSnapshot[];
  readonly present: SceneObjectSnapshot;
  readonly future: readonly SceneObjectSnapshot[];
  readonly maxDepth: number;
}

function cloneSnapshot(snapshot: SceneObjectSnapshot): SceneObjectSnapshot {
  return {
    objects: structuredClone(snapshot.objects),
    selectedIndex: snapshot.selectedIndex,
  };
}

export function createSceneObjectHistory(
  initialObjects: readonly SceneObjectConfig[] = [],
  initialSelectedIndex = -1,
  maxDepth = 40,
): SceneObjectHistoryState {
  return {
    past: [],
    present: cloneSnapshot({
      objects: initialObjects,
      selectedIndex: initialSelectedIndex,
    }),
    future: [],
    maxDepth: Math.max(1, maxDepth),
  };
}

export function pushSceneObjectHistory(
  state: SceneObjectHistoryState,
  nextSnapshot: SceneObjectSnapshot,
): SceneObjectHistoryState {
  const nextPast = [...state.past, cloneSnapshot(state.present)];
  const trimmedPast =
    nextPast.length > state.maxDepth ? nextPast.slice(nextPast.length - state.maxDepth) : nextPast;

  return {
    ...state,
    past: trimmedPast,
    present: cloneSnapshot(nextSnapshot),
    future: [],
  };
}

export function undoSceneObjectHistory(
  state: SceneObjectHistoryState,
): SceneObjectHistoryState | null {
  if (state.past.length === 0) return null;
  const previous = state.past[state.past.length - 1];
  return {
    ...state,
    past: state.past.slice(0, -1),
    present: cloneSnapshot(previous),
    future: [cloneSnapshot(state.present), ...state.future],
  };
}

export function redoSceneObjectHistory(
  state: SceneObjectHistoryState,
): SceneObjectHistoryState | null {
  if (state.future.length === 0) return null;
  const next = state.future[0];
  return {
    ...state,
    past: [...state.past, cloneSnapshot(state.present)],
    present: cloneSnapshot(next),
    future: state.future.slice(1),
  };
}

export function canUndoSceneObjectHistory(state: SceneObjectHistoryState): boolean {
  return state.past.length > 0;
}

export function canRedoSceneObjectHistory(state: SceneObjectHistoryState): boolean {
  return state.future.length > 0;
}
