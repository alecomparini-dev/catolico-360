import type { IStudioObjectsPort, StudioObjectsSnapshot } from '@application/dtos/StudioObjectsDTO';
import type { InteractiveObjectConfig } from '@domain/entities/InteractiveObject';
import type { SceneObjectPatch } from '@domain/services/SceneObjectEditorService';

export interface InteractiveObjectPatch extends SceneObjectPatch {
  readonly approachRadius?: number;
  readonly interactionKind?: string;
  readonly enabled?: boolean;
}

export interface StudioInteractiveObjectsSnapshot
  extends Omit<StudioObjectsSnapshot, 'objects'> {
  readonly objects: readonly InteractiveObjectConfig[];
  readonly showSubtleHighlight: boolean;
}

export interface IStudioInteractiveObjectsPort
  extends Omit<IStudioObjectsPort, 'getStateSnapshot' | 'subscribe'> {
  getStateSnapshot(): StudioInteractiveObjectsSnapshot;
  subscribe(listener: (snapshot: StudioInteractiveObjectsSnapshot) => void): () => void;
  updateSelectedInteraction(patch: InteractiveObjectPatch, recordHistory?: boolean): void;
  setShowSubtleHighlight(enabled: boolean): void;
}
