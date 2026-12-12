import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import type { SceneObjectPatch } from '@domain/services/SceneObjectEditorService';
import type { CustomObjectToolId } from '@domain/value-objects/CustomObjectCatalog';

export type ObjectCreateTool =
  | 'select'
  | 'box'
  | 'cylinder'
  | 'sphere'
  | 'wedge'
  | CustomObjectToolId
  | 'wall'
  | 'prism'
  | 'silhouette-4pt'
  | 'silhouette-1pt'
  | 'silhouette-free'
  | 'silhouette-hole';

export type ObjectEditToolMode = 'translate' | 'rotate' | 'scale' | 'handles';
export type GizmoSpaceMode = 'local' | 'world';
export type StudioCameraViewMode = '360' | 'free3d';

export interface StudioObjectsSnapshot {
  readonly objects: readonly SceneObjectConfig[];
  readonly selectedIndex: number;
  readonly createTool: ObjectCreateTool;
  readonly editTool: ObjectEditToolMode;
  readonly gizmoSpace: GizmoSpaceMode;
  readonly cameraMode: StudioCameraViewMode;
  readonly minimapVisible: boolean;
  readonly previewEnabled: boolean;
  readonly previewOpacity: number;
  readonly occludersEnabled: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly pendingCount: number;
  readonly pendingAnchorCount: number;
  readonly statusMessage: string;
}

export interface IStudioObjectsPort {
  getStateSnapshot(): StudioObjectsSnapshot;
  subscribe(listener: (snapshot: StudioObjectsSnapshot) => void): () => void;
  setCreateTool(tool: ObjectCreateTool): void;
  setEditTool(mode: ObjectEditToolMode): void;
  toggleGizmoSpace(): void;
  toggleCameraMode(): void;
  focusTopDownCamera(): void;
  setMinimapVisible(visible: boolean): void;
  toggleMinimapVisible(): void;
  setPreviewEnabled(enabled: boolean): void;
  setPreviewOpacity(opacity: number): void;
  setOccludersEnabled(enabled: boolean): void;
  selectObject(index: number): void;
  updateSelectedObject(patch: SceneObjectPatch, recordHistory?: boolean): void;
  nudgeSelectedRadial(deltaDistance: number): void;
  snapSelectedToFloor(): void;
  duplicateSelected(): void;
  removeSelected(): void;
  removeLastHoleFromSelected(): void;
  clearAllObjects(): void;
  undo(): void;
  redo(): void;
  undoPendingPoint(): void;
  commitPendingDrawing(): boolean;
}
