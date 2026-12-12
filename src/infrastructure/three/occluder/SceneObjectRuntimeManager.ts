import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type {
  IStudioObjectsPort,
  ObjectCreateTool,
  ObjectEditToolMode,
  StudioCameraViewMode,
  StudioObjectsSnapshot,
} from '@application/dtos/StudioObjectsDTO';
import { CreateSceneObjectUseCase } from '@application/use-cases/occluder/CreateSceneObjectUseCase';
import { DuplicateSceneObjectUseCase } from '@application/use-cases/occluder/DuplicateSceneObjectUseCase';
import { EditSceneObjectVertexUseCase } from '@application/use-cases/occluder/EditSceneObjectVertexUseCase';
import { RemoveSceneObjectUseCase } from '@application/use-cases/occluder/RemoveSceneObjectUseCase';
import { ResizeSceneObjectFaceUseCase } from '@application/use-cases/occluder/ResizeSceneObjectFaceUseCase';
import { SnapSceneObjectToFloorUseCase } from '@application/use-cases/occluder/SnapSceneObjectToFloorUseCase';
import { UpdateSceneObjectUseCase } from '@application/use-cases/occluder/UpdateSceneObjectUseCase';
import type { NavObstacle2D } from '@domain/entities/NavMesh';
import type {
  FaceAxis,
  FaceSign,
  OccluderBlockConfig,
  SceneObjectConfig,
} from '@domain/entities/OccluderBlock';
import {
  computeFourPointBaseMetrics,
  computeSilhouettePlaneFrame,
  type PrimitiveKind,
  type SceneObjectPatch,
} from '@domain/services/SceneObjectEditorService';
import {
  canRedoSceneObjectHistory,
  canUndoSceneObjectHistory,
  createSceneObjectHistory,
  pushSceneObjectHistory,
  redoSceneObjectHistory,
  undoSceneObjectHistory,
  type SceneObjectHistoryState,
} from '@domain/services/SceneObjectHistoryService';
import { normalizeOccluderList } from '@domain/services/SceneObjectNormalizer';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import { SceneObjectCameraController } from '@infrastructure/three/occluder/SceneObjectCameraController';
import {
  applySceneObjectTransform,
  buildSceneObjectGeometry,
  extractObstacleFromObjectMesh,
  extractWorldFootprint2D,
} from '@infrastructure/three/occluder/SceneObjectGeometryBuilder';
import { SceneObjectGizmoEditor } from '@infrastructure/three/occluder/SceneObjectGizmoEditor';
import {
  SceneObjectMinimapRenderer,
  type MinimapObjectFootprint,
} from '@infrastructure/three/occluder/SceneObjectMinimapRenderer';

export type { ObjectCreateTool, StudioObjectsSnapshot as SceneObjectManagerStateSnapshot };

interface RuntimeObjectEntry {
  config: SceneObjectConfig;
  mesh: THREE.Mesh;
  wireframe: THREE.LineSegments;
  cachedObstacleKey: string | null;
  cachedObstacle: NavObstacle2D | null;
}

export interface SceneObjectVisualTheme {
  readonly defaultColor: number;
  readonly selectedColor: number;
  readonly wireColor: number;
  readonly selectedWireColor: number;
  readonly pendingColor: number;
}

export interface RuntimeObjectGeometryInfo {
  readonly index: number;
  readonly id: string;
  readonly config: SceneObjectConfig;
  readonly mesh: THREE.Mesh;
  readonly center: Vector3D;
  readonly footprint: Vector2D[];
}

const DEFAULT_VISUAL_THEME: SceneObjectVisualTheme = {
  defaultColor: 0xff9f43,
  selectedColor: 0xff7a1a,
  wireColor: 0xffedd5,
  selectedWireColor: 0xfef08a,
  pendingColor: 0xff7a1a,
};

export interface SceneObjectRuntimeManagerDeps {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly domElement: HTMLElement;
  readonly isStudio: boolean;
  readonly initialPreviewEnabled: boolean;
  readonly markerRadius: number;
  readonly closeThreshold: number;
  readonly visualTheme?: SceneObjectVisualTheme;
  readonly getFloorY: () => number;
  readonly getFloorPolygons2D: () => readonly (readonly Vector2D[])[];
  readonly getAvatarState: () => { pos: Vector2D; yawRad: number } | null;
  readonly projectRayToFloor: (ray: THREE.Ray) => THREE.Vector3 | null;
  readonly projectRayToDirection: (ray: THREE.Ray) => THREE.Vector3 | null;
  readonly estimateSilhouetteDistance: (dirs: readonly THREE.Vector3[]) => number;
  readonly onOrbitControlsEnabledChange: (enabled: boolean) => void;
  readonly hasCustom3DVisual?: (objectId: string) => boolean;
  readonly onObjectCreatedWithTool?: (
    createdObject: SceneObjectConfig,
    tool: ObjectCreateTool,
  ) => void;
  readonly onStateChange?: (snapshot: StudioObjectsSnapshot) => void;
}

const PRIMITIVE_TOOLS = new Set<ObjectCreateTool>(['box', 'cylinder', 'sphere', 'wedge']);

function round(value: number, decimals = 3): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

export class SceneObjectRuntimeManager implements IStudioObjectsPort {
  private readonly deps: SceneObjectRuntimeManagerDeps;
  private readonly listeners = new Set<(snapshot: StudioObjectsSnapshot) => void>();
  private readonly createUseCase = new CreateSceneObjectUseCase();
  private readonly updateUseCase = new UpdateSceneObjectUseCase();
  private readonly duplicateUseCase = new DuplicateSceneObjectUseCase();
  private readonly removeUseCase = new RemoveSceneObjectUseCase();
  private readonly snapUseCase = new SnapSceneObjectToFloorUseCase();
  private readonly resizeFaceUseCase = new ResizeSceneObjectFaceUseCase();
  private readonly editVertexUseCase = new EditSceneObjectVertexUseCase();

  private readonly rootGroup = new THREE.Group();
  private readonly pendingGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private readonly gizmoEditor: SceneObjectGizmoEditor;
  private readonly cameraController: SceneObjectCameraController;
  private minimapRenderer: SceneObjectMinimapRenderer | null = null;

  private entries: RuntimeObjectEntry[] = [];
  private history: SceneObjectHistoryState = createSceneObjectHistory([], -1);
  private selectedIndex = -1;
  private active = false;
  private createTool: ObjectCreateTool = 'select';
  private previewEnabled: boolean;
  private previewOpacity = 0.45;
  private occludersEnabled = true;

  // Pending drawing state
  private pendingFloorPoints: THREE.Vector3[] = [];
  private pendingDirs: THREE.Vector3[] = [];
  private pendingAnchors: THREE.Vector3[] = [];
  private dragSnapshotBeforeEdit: { objects: SceneObjectConfig[]; selectedIndex: number } | null = null;

  constructor(deps: SceneObjectRuntimeManagerDeps) {
    this.deps = deps;
    this.previewEnabled = deps.initialPreviewEnabled;

    this.rootGroup.name = 'SceneObjectsGroup';
    this.pendingGroup.name = 'SceneObjectsPendingGroup';
    deps.scene.add(this.rootGroup);
    deps.scene.add(this.pendingGroup);

    this.cameraController = new SceneObjectCameraController({
      scene: deps.scene,
      camera: deps.camera,
      controls: deps.controls,
      getFloorY: deps.getFloorY,
      getFocusTarget: () => this.resolveCameraFocusTarget(),
      onModeChanged: () => this.emitState(),
    });

    this.gizmoEditor = new SceneObjectGizmoEditor({
      scene: deps.scene,
      camera: deps.camera,
      domElement: deps.domElement,
      getSelectedObject: () => {
        if (this.selectedIndex < 0 || this.selectedIndex >= this.entries.length) return null;
        const entry = this.entries[this.selectedIndex];
        return { index: this.selectedIndex, object: entry.config, mesh: entry.mesh };
      },
      getFloorY: deps.getFloorY,
      projectRayToFloor: deps.projectRayToFloor,
      projectRayToDirection: deps.projectRayToDirection,
      onOrbitControlsEnabledChange: deps.onOrbitControlsEnabledChange,
      onGizmoTransformChange: (idx, nextTransform, isDragging) => {
        this.capturePreDragSnapshotIfNeeded();
        this.applyPatchInternal(idx, { transform: nextTransform }, false);
        if (!isDragging) {
          this.commitPreDragSnapshot();
        }
      },
      onFaceResize: (idx, axis, sign, deltaWorld, isDragging) => {
        this.capturePreDragSnapshotIfNeeded();
        this.resizeFaceInternal(idx, axis, sign, deltaWorld, false);
        if (!isDragging) {
          this.commitPreDragSnapshot();
        }
      },
      onMoveFloorVertex: (idx, vertexIdx, nextLocal, isDragging) => {
        this.capturePreDragSnapshotIfNeeded();
        const res = this.editVertexUseCase.moveFloorVertex(this.getConfigs(), idx, vertexIdx, nextLocal);
        if (res.ok) {
          this.applyObjectsList(res.value, idx, false);
        }
        if (!isDragging) {
          this.commitPreDragSnapshot();
        }
      },
      onInsertFloorEdgeVertex: (idx, edgeIdx, newLocal) => {
        this.capturePreDragSnapshotIfNeeded();
        const res = this.editVertexUseCase.insertFloorEdgeVertex(this.getConfigs(), idx, edgeIdx, newLocal);
        if (!res.ok) return null;
        this.applyObjectsList(res.value.objects, idx, false);
        return res.value.insertedVertexIndex;
      },
      onRemoveFloorVertex: (idx, vertexIdx) => {
        const res = this.editVertexUseCase.removeFloorVertex(this.getConfigs(), idx, vertexIdx);
        if (res.ok) {
          this.applyObjectsList(res.value, idx, true);
        }
      },
      onMoveSilhouetteVertex: (idx, vertexIdx, nextDir, holeIndex, isDragging) => {
        this.capturePreDragSnapshotIfNeeded();
        const res = this.editVertexUseCase.moveSilhouetteVertex(
          this.getConfigs(),
          idx,
          vertexIdx,
          nextDir,
          holeIndex,
        );
        if (res.ok) {
          this.applyObjectsList(res.value, idx, false);
        }
        if (!isDragging) {
          this.commitPreDragSnapshot();
        }
      },
      onInsertSilhouetteEdgeVertex: (idx, edgeIdx, newDir, holeIndex) => {
        this.capturePreDragSnapshotIfNeeded();
        const res = this.editVertexUseCase.insertSilhouetteEdgeVertex(
          this.getConfigs(),
          idx,
          edgeIdx,
          newDir,
          holeIndex,
        );
        if (!res.ok) return null;
        this.applyObjectsList(res.value.objects, idx, false);
        return res.value.insertedVertexIndex;
      },
      onRemoveSilhouetteVertex: (idx, vertexIdx, holeIndex) => {
        const res = this.editVertexUseCase.removeSilhouetteVertex(
          this.getConfigs(),
          idx,
          vertexIdx,
          holeIndex,
        );
        if (res.ok) {
          this.applyObjectsList(res.value, idx, true);
        }
      },
      onMoveSilhouetteAnchor: (idx, which, nextPoint, isDragging) => {
        this.capturePreDragSnapshotIfNeeded();
        const res = this.editVertexUseCase.moveSilhouetteAnchor(this.getConfigs(), idx, which, nextPoint);
        if (res.ok) {
          this.applyObjectsList(res.value, idx, false);
        }
        if (!isDragging) {
          this.commitPreDragSnapshot();
        }
      },
      onMoveSilhouetteAnchorPoint: (idx, pointIdx, nextPoint, isDragging) => {
        this.capturePreDragSnapshotIfNeeded();
        const res = this.editVertexUseCase.moveSilhouetteAnchorPoint(
          this.getConfigs(),
          idx,
          pointIdx,
          nextPoint,
        );
        if (res.ok) {
          this.applyObjectsList(res.value, idx, false);
        }
        if (!isDragging) {
          this.commitPreDragSnapshot();
        }
      },
      onDragFinished: () => {
        this.commitPreDragSnapshot();
        this.gizmoEditor.sync();
        this.emitState();
      },
    });
  }

  attachMinimap(container: HTMLElement, canvas: HTMLCanvasElement): void {
    this.minimapRenderer = new SceneObjectMinimapRenderer({
      container,
      canvas,
      getRenderData: () => this.buildMinimapRenderData(),
      onSelectObject: (idx) => this.selectObject(idx),
      onMoveObjectXZ: (idx, nextX, nextZ) => {
        this.capturePreDragSnapshotIfNeeded();
        this.applyPatchInternal(idx, { transform: { position: { x: round(nextX), z: round(nextZ) } } }, false);
      },
      onMoveSilhouetteAnchorXZ: (idx, which, nextX, nextZ) => {
        this.capturePreDragSnapshotIfNeeded();
        const res = this.editVertexUseCase.moveSilhouetteAnchor(
          this.getConfigs(),
          idx,
          which,
          { x: round(nextX), y: round(this.deps.getFloorY()), z: round(nextZ) },
        );
        if (res.ok) {
          this.applyObjectsList(res.value, idx, false);
        }
      },
      onMoveSilhouetteAnchorPointXZ: (idx, pointIdx, nextX, nextZ) => {
        this.capturePreDragSnapshotIfNeeded();
        const res = this.editVertexUseCase.moveSilhouetteAnchorPoint(
          this.getConfigs(),
          idx,
          pointIdx,
          { x: round(nextX), y: round(this.deps.getFloorY()), z: round(nextZ) },
        );
        if (res.ok) {
          this.applyObjectsList(res.value, idx, false);
        }
      },
      onDragFinished: () => {
        this.commitPreDragSnapshot();
        this.gizmoEditor.sync();
        this.emitState();
      },
    });
    this.emitState();
  }

  isActive(): boolean {
    return this.active;
  }

  isDragging(): boolean {
    return this.gizmoEditor.isDragging();
  }

  isFree3DCamera(): boolean {
    return this.cameraController.isFree3D();
  }

  setActive(nextActive: boolean): void {
    if (this.active === nextActive) return;
    this.active = nextActive;
    this.gizmoEditor.setActive(nextActive);
    if (!nextActive) {
      this.clearPendingDrawing();
      if (this.cameraController.isFree3D()) {
        this.cameraController.setMode('360');
      }
      this.minimapRenderer?.setVisible(false);
    } else if (this.deps.isStudio) {
      // Auto-enable calibration preview when entering Objects section so user sees objects immediately
      if (!this.previewEnabled) {
        this.previewEnabled = true;
      }
      this.gizmoEditor.sync();
    }
    this.refreshAllMaterials();
    this.emitState();
  }

  setCreateTool(tool: ObjectCreateTool): void {
    this.clearPendingDrawing();
    this.createTool = tool;

    // When picking a drawing tool, hide gizmo temporarily so clicks don't fight handles;
    // when returning to 'select', restore gizmo on selected object.
    if (this.active) {
      this.gizmoEditor.setActive(tool === 'select');
    }
    this.emitState();
  }

  setEditTool(mode: ObjectEditToolMode): void {
    this.createTool = 'select';
    this.clearPendingDrawing();
    if (this.active) {
      this.gizmoEditor.setActive(true);
    }
    this.gizmoEditor.setToolMode(mode);
    this.emitState();
  }

  toggleGizmoSpace(): void {
    this.gizmoEditor.toggleSpaceMode();
    this.emitState();
  }

  setCameraMode(mode: StudioCameraViewMode): void {
    this.cameraController.setMode(mode);
    this.emitState();
  }

  toggleCameraMode(): void {
    this.cameraController.toggleMode();
    this.emitState();
  }

  focusTopDownCamera(): void {
    this.cameraController.focusTopDown();
    this.emitState();
  }

  setMinimapVisible(visible: boolean): void {
    this.minimapRenderer?.setVisible(visible);
    this.emitState();
  }

  toggleMinimapVisible(): void {
    if (!this.minimapRenderer) return;
    this.minimapRenderer.setVisible(!this.minimapRenderer.isVisible());
    this.emitState();
  }

  setPreviewEnabled(enabled: boolean): void {
    this.previewEnabled = enabled;
    this.refreshAllMaterials();
    this.emitState();
  }

  setPreviewOpacity(opacity: number): void {
    this.previewOpacity = THREE.MathUtils.clamp(opacity, 0.1, 0.9);
    this.refreshAllMaterials();
    this.emitState();
  }

  setOccludersEnabled(enabled: boolean): void {
    this.occludersEnabled = enabled;
    this.refreshAllMaterials();
    this.emitState();
  }

  getConfigs(): SceneObjectConfig[] {
    return this.entries.map((e) => e.config);
  }

  getSelectedIndex(): number {
    return this.selectedIndex;
  }

  selectObject(index: number): void {
    const clamped =
      this.entries.length === 0 ? -1 : Math.max(-1, Math.min(index, this.entries.length - 1));
    if (clamped !== this.selectedIndex) {
      this.selectedIndex = clamped;
      this.refreshAllMaterials();
      this.gizmoEditor.sync();
      this.emitState();
    }
  }

  updateSelectedObject(patch: SceneObjectPatch, recordHistory = true): void {
    if (this.selectedIndex < 0) return;
    this.applyPatchInternal(this.selectedIndex, patch, recordHistory);
  }

  nudgeSelectedRadial(deltaDistance: number): void {
    if (this.selectedIndex < 0) return;
    const res = this.updateUseCase.nudgeRadial(this.getConfigs(), this.selectedIndex, deltaDistance);
    if (!res.ok) return;
    this.applyObjectsList(res.value, this.selectedIndex, true);
  }

  snapSelectedToFloor(): void {
    if (this.selectedIndex < 0) return;
    const res = this.snapUseCase.execute({
      objects: this.getConfigs(),
      index: this.selectedIndex,
      floorY: this.deps.getFloorY(),
    });
    if (!res.ok) return;
    this.applyObjectsList(res.value, this.selectedIndex, true);
  }

  duplicateSelected(): void {
    if (this.selectedIndex < 0) return;
    const res = this.duplicateUseCase.execute({
      objects: this.getConfigs(),
      index: this.selectedIndex,
    });
    if (!res.ok) return;
    this.applyObjectsList(res.value.objects, res.value.createdIndex, true);
  }

  removeSelected(): void {
    if (this.selectedIndex < 0) return;
    const res = this.removeUseCase.execute({
      objects: this.getConfigs(),
      index: this.selectedIndex,
    });
    if (!res.ok) return;
    const nextSel =
      res.value.length === 0 ? -1 : Math.min(this.selectedIndex, res.value.length - 1);
    this.applyObjectsList(res.value, nextSel, true);
  }

  removeLastHoleFromSelected(): void {
    if (this.selectedIndex < 0) return;
    const res = this.editVertexUseCase.removeLastSilhouetteHole(
      this.getConfigs(),
      this.selectedIndex,
    );
    if (!res.ok) return;
    this.applyObjectsList(res.value, this.selectedIndex, true);
  }

  clearAllObjects(): void {
    this.clearPendingDrawing();
    this.applyObjectsList([], -1, true);
  }

  undo(): void {
    const prev = undoSceneObjectHistory(this.history);
    if (!prev) return;
    this.history = prev;
    this.rebuildEntriesFromConfigs(prev.present.objects, prev.present.selectedIndex);
    this.emitState();
  }

  redo(): void {
    const next = redoSceneObjectHistory(this.history);
    if (!next) return;
    this.history = next;
    this.rebuildEntriesFromConfigs(next.present.objects, next.present.selectedIndex);
    this.emitState();
  }

  undoPendingPoint(): void {
    if (this.pendingDirs.length > 0) {
      this.pendingDirs.pop();
    } else if (this.pendingFloorPoints.length > 0) {
      this.pendingFloorPoints.pop();
    } else if (this.pendingAnchors.length > 0) {
      this.pendingAnchors.pop();
    }
    this.rebuildPendingVisuals();
    this.emitState();
  }

  commitPendingDrawing(): boolean {
    if (this.createTool === 'wall' && this.pendingFloorPoints.length >= 2) {
      const pts = this.pendingFloorPoints.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      this.clearPendingDrawing();
      const res = this.createUseCase.execute({
        mode: 'wall',
        objects: this.getConfigs(),
        floorPoints: pts,
      });
      if (res.ok) {
        this.applyObjectsList(res.value.objects, res.value.createdIndex, true);
        this.setCreateTool('select');
        return true;
      }
      return false;
    }

    if (this.createTool === 'prism' && this.pendingFloorPoints.length >= 3) {
      const pts = this.pendingFloorPoints.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      this.clearPendingDrawing();
      const res = this.createUseCase.execute({
        mode: 'prism',
        objects: this.getConfigs(),
        floorPoints: pts,
      });
      if (res.ok) {
        this.applyObjectsList(res.value.objects, res.value.createdIndex, true);
        this.setCreateTool('select');
        return true;
      }
      return false;
    }

    if (this.createTool === 'silhouette-hole' && this.pendingDirs.length >= 3 && this.selectedIndex >= 0) {
      const holeDirs = this.pendingDirs.map((d) => ({ x: d.x, y: d.y, z: d.z }));
      this.clearPendingDrawing();
      const res = this.editVertexUseCase.addSilhouetteHole(
        this.getConfigs(),
        this.selectedIndex,
        holeDirs,
      );
      if (res.ok) {
        this.applyObjectsList(res.value, this.selectedIndex, true);
        this.setCreateTool('select');
        return true;
      }
      return false;
    }

    if (
      (this.createTool === 'silhouette-4pt' ||
        this.createTool === 'silhouette-1pt' ||
        this.createTool === 'silhouette-free') &&
      this.pendingDirs.length >= 3
    ) {
      const dirs = this.pendingDirs.map((d) => ({ x: d.x, y: d.y, z: d.z }));
      const anchorPoints =
        this.createTool === 'silhouette-4pt' && this.pendingAnchors.length >= 4
          ? this.pendingAnchors.slice(0, 4).map((p) => ({ x: p.x, y: p.y, z: p.z }))
          : undefined;
      const anchorA =
        this.createTool === 'silhouette-1pt' && this.pendingAnchors[0]
          ? { x: this.pendingAnchors[0].x, y: this.pendingAnchors[0].y, z: this.pendingAnchors[0].z }
          : undefined;
      const anchorMode =
        this.createTool === 'silhouette-4pt' && anchorPoints
          ? 'four-point-floor'
          : this.createTool === 'silhouette-1pt' && anchorA
            ? 'single-point'
            : 'free';
      const estDist =
        anchorMode === 'free' ? this.deps.estimateSilhouetteDistance(this.pendingDirs) : undefined;

      this.clearPendingDrawing();
      const res = this.createUseCase.execute({
        mode: 'silhouette',
        objects: this.getConfigs(),
        dirs,
        anchorMode,
        anchorA,
        anchorPoints,
        distance: estDist,
        thickness: 14,
        extrudeMode: 'back',
      });
      if (res.ok) {
        this.applyObjectsList(res.value.objects, res.value.createdIndex, true);
        this.setCreateTool('select');
        return true;
      }
      return false;
    }

    return false;
  }

  loadFromConfigs(rawItems: readonly OccluderBlockConfig[] | null | undefined): number {
    this.clearPendingDrawing();
    const normalized = normalizeOccluderList(rawItems, this.deps.getFloorY());
    const initialSel = normalized.length > 0 ? normalized.length - 1 : -1;
    this.history = createSceneObjectHistory(normalized, initialSel);
    this.rebuildEntriesFromConfigs(normalized, initialSel);
    this.emitState();
    return normalized.length;
  }

  serializeConfigs(): OccluderBlockConfig[] {
    return this.entries.map((e, idx) => ({
      ...structuredClone(e.config),
      id: e.config.id || `object-${idx + 1}`,
    }));
  }

  getRuntimeObjectGeometryInfos(): RuntimeObjectGeometryInfo[] {
    const infos: RuntimeObjectGeometryInfo[] = [];
    const box = new THREE.Box3();
    const centerVec = new THREE.Vector3();

    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      entry.mesh.updateMatrixWorld(true);
      box.setFromObject(entry.mesh);
      if (box.isEmpty()) {
        centerVec.set(
          entry.config.transform.position.x,
          entry.config.transform.position.y,
          entry.config.transform.position.z,
        );
      } else {
        box.getCenter(centerVec);
      }
      const footprint = extractWorldFootprint2D(entry.mesh);
      infos.push({
        index: i,
        id: entry.config.id,
        config: entry.config,
        mesh: entry.mesh,
        center: { x: centerVec.x, y: centerVec.y, z: centerVec.z },
        footprint,
      });
    }

    return infos;
  }

  getObstaclesForPathfinding(avatarMinY: number, avatarMaxY: number): NavObstacle2D[] {
    if (!this.occludersEnabled || this.entries.length === 0) return [];
    const bandKey = `${Math.round(avatarMinY)}|${Math.round(avatarMaxY)}`;
    const obstacles: NavObstacle2D[] = [];

    for (const entry of this.entries) {
      if (!entry.config.visible || !entry.config.collide) continue;
      if (entry.cachedObstacleKey !== bandKey) {
        entry.cachedObstacleKey = bandKey;
        entry.cachedObstacle = extractObstacleFromObjectMesh(
          entry.config,
          entry.mesh,
          avatarMinY,
          avatarMaxY,
        );
      }
      if (entry.cachedObstacle) {
        obstacles.push(entry.cachedObstacle);
      }
    }

    return obstacles;
  }

  // ---- Input event hooks ----

  handlePointerDown(event: PointerEvent): boolean {
    if (!this.active) return false;
    return this.gizmoEditor.handlePointerDown(event);
  }

  handlePointerMove(event: PointerEvent): boolean {
    if (!this.active) return false;
    return this.gizmoEditor.handlePointerMove(event);
  }

  handlePointerUp(event: PointerEvent): boolean {
    if (!this.active) return false;
    return this.gizmoEditor.handlePointerUp(event);
  }

  handlePointerCancel(): void {
    this.gizmoEditor.cancelCustomDrag();
  }

  handleContextMenu(event: MouseEvent): boolean {
    if (!this.active) return false;
    return this.gizmoEditor.handleContextMenu(event);
  }

  handleCanvasClick(coord: { x: number; y: number }): boolean {
    if (!this.active) return false;
    if (this.gizmoEditor.isDragging()) return true;

    this.pointerNdc.set(coord.x, coord.y);
    this.raycaster.setFromCamera(this.pointerNdc, this.deps.camera);

    // 1. Select existing 3D object by clicking its mesh
    if (this.createTool === 'select') {
      const meshes = this.entries.filter((e) => e.config.visible).map((e) => e.mesh);
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hitMesh = hits[0].object;
        const foundIdx = this.entries.findIndex((e) => e.mesh === hitMesh);
        if (foundIdx >= 0) {
          this.selectObject(foundIdx);
          return true;
        }
      }
      return true;
    }

    // 2. One-click 3D Primitives on the floor
    if (PRIMITIVE_TOOLS.has(this.createTool)) {
      const hitFloor = this.deps.projectRayToFloor(this.raycaster.ray);
      if (!hitFloor) return true;
      const usedTool = this.createTool;
      const res = this.createUseCase.execute({
        mode: 'primitive',
        objects: this.getConfigs(),
        kind: this.createTool as PrimitiveKind,
        floorPoint: { x: hitFloor.x, y: hitFloor.y, z: hitFloor.z },
      });
      if (res.ok) {
        this.deps.onObjectCreatedWithTool?.(res.value.createdObject, usedTool);
        this.applyObjectsList(res.value.objects, res.value.createdIndex, true);
        this.setCreateTool('select');
      }
      return true;
    }

    // 2B. One-click 3D Catholic Velário Digital on the floor
    if (this.createTool === 'velario-digital') {
      const hitFloor = this.deps.projectRayToFloor(this.raycaster.ray);
      if (!hitFloor) return true;
      const res = this.createUseCase.execute({
        mode: 'velario',
        objects: this.getConfigs(),
        floorPoint: { x: hitFloor.x, y: hitFloor.y, z: hitFloor.z },
      });
      if (res.ok) {
        this.deps.onObjectCreatedWithTool?.(res.value.createdObject, 'velario-digital');
        this.applyObjectsList(res.value.objects, res.value.createdIndex, true);
        this.setCreateTool('select');
      }
      return true;
    }

    // 3. Multi-point Wall (A -> B -> C...) on floor
    if (this.createTool === 'wall') {
      const hitFloor = this.deps.projectRayToFloor(this.raycaster.ray);
      if (!hitFloor) return true;
      if (
        this.pendingFloorPoints.length >= 2 &&
        hitFloor.distanceTo(this.pendingFloorPoints[this.pendingFloorPoints.length - 1]) <=
          this.deps.closeThreshold * 0.7
      ) {
        this.commitPendingDrawing();
        return true;
      }
      this.pendingFloorPoints.push(hitFloor);
      this.rebuildPendingVisuals();
      this.emitState();
      return true;
    }

    // 4. Multi-point Prism polygon on floor
    if (this.createTool === 'prism') {
      const hitFloor = this.deps.projectRayToFloor(this.raycaster.ray);
      if (!hitFloor) return true;
      if (
        this.pendingFloorPoints.length >= 3 &&
        hitFloor.distanceTo(this.pendingFloorPoints[0]) <= this.deps.closeThreshold
      ) {
        this.commitPendingDrawing();
        return true;
      }
      this.pendingFloorPoints.push(hitFloor);
      this.rebuildPendingVisuals();
      this.emitState();
      return true;
    }

    // 5. Silhouette with 4-point base or 1-point floor anchor
    if (this.createTool === 'silhouette-4pt' || this.createTool === 'silhouette-1pt') {
      const requiredAnchors = this.createTool === 'silhouette-4pt' ? 4 : 1;
      if (this.pendingAnchors.length < requiredAnchors) {
        const hitFloor = this.deps.projectRayToFloor(this.raycaster.ray);
        if (!hitFloor) return true;
        this.pendingAnchors.push(hitFloor);
        this.rebuildPendingVisuals();
        this.emitState();
        return true;
      }
      return this.handleSilhouetteRayClick();
    }

    // 6. Free silhouette or silhouette hole
    if (this.createTool === 'silhouette-free' || this.createTool === 'silhouette-hole') {
      return this.handleSilhouetteRayClick();
    }

    return true;
  }

  handleKeyDown(event: KeyboardEvent): boolean {
    if (!this.active) return false;

    const isMod = event.ctrlKey || event.metaKey;

    if (isMod && event.code === 'KeyZ') {
      event.preventDefault();
      if (event.shiftKey) this.redo();
      else this.undo();
      return true;
    }

    if (isMod && event.code === 'KeyD') {
      if (this.selectedIndex >= 0) {
        event.preventDefault();
        this.duplicateSelected();
        return true;
      }
    }

    if (event.code === 'Enter') {
      if (this.commitPendingDrawing()) {
        event.preventDefault();
        return true;
      }
    }

    if (event.code === 'Escape') {
      if (
        this.pendingFloorPoints.length > 0 ||
        this.pendingDirs.length > 0 ||
        this.pendingAnchors.length > 0 ||
        this.createTool !== 'select'
      ) {
        event.preventDefault();
        this.setCreateTool('select');
        return true;
      }
    }

    if (!isMod && !event.altKey) {
      if (event.code === 'KeyW') {
        event.preventDefault();
        this.setEditTool('translate');
        return true;
      }
      if (event.code === 'KeyE') {
        event.preventDefault();
        this.setEditTool('rotate');
        return true;
      }
      if (event.code === 'KeyR' || event.code === 'KeyS') {
        event.preventDefault();
        this.setEditTool('scale');
        return true;
      }
      if (event.code === 'KeyF') {
        event.preventDefault();
        this.setEditTool('handles');
        return true;
      }
      if (event.code === 'KeyQ') {
        event.preventDefault();
        this.toggleGizmoSpace();
        return true;
      }
      if (event.code === 'KeyV') {
        event.preventDefault();
        this.toggleCameraMode();
        return true;
      }
      if ((event.code === 'Delete' || event.code === 'Backspace') && this.selectedIndex >= 0) {
        const sel = this.entries[this.selectedIndex]?.config;
        if (sel && !sel.locked) {
          event.preventDefault();
          this.removeSelected();
          return true;
        }
      }
    }

    return false;
  }

  onFrameUpdate(): void {
    this.gizmoEditor.updateHandleScales();
    if (this.cameraController.isFree3D()) {
      this.cameraController.syncFloorHeight();
    }
    if (this.minimapRenderer && this.minimapRenderer.isVisible()) {
      this.minimapRenderer.render();
    }
  }

  subscribe(listener: (snapshot: StudioObjectsSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStateSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getStateSnapshot(): StudioObjectsSnapshot {
    return {
      objects: this.getConfigs(),
      selectedIndex: this.selectedIndex,
      createTool: this.createTool,
      editTool: this.gizmoEditor.getToolMode(),
      gizmoSpace: this.gizmoEditor.getSpaceMode(),
      cameraMode: this.cameraController.getMode(),
      minimapVisible: this.minimapRenderer?.isVisible() ?? false,
      previewEnabled: this.previewEnabled,
      previewOpacity: this.previewOpacity,
      occludersEnabled: this.occludersEnabled,
      canUndo: canUndoSceneObjectHistory(this.history),
      canRedo: canRedoSceneObjectHistory(this.history),
      pendingCount: Math.max(this.pendingFloorPoints.length, this.pendingDirs.length),
      pendingAnchorCount: this.pendingAnchors.length,
      statusMessage: this.computeStatusMessage(),
    };
  }

  // ---- Internal helpers ----

  private handleSilhouetteRayClick(): boolean {
    const dir = this.deps.projectRayToDirection(this.raycaster.ray);
    if (!dir) return true;

    if (this.pendingDirs.length >= 3) {
      const firstPt = this.pendingDirs[0].clone().multiplyScalar(this.deps.markerRadius);
      const curPt = dir.clone().multiplyScalar(this.deps.markerRadius);
      if (curPt.distanceTo(firstPt) <= this.deps.closeThreshold) {
        this.commitPendingDrawing();
        return true;
      }
    }

    this.pendingDirs.push(dir);
    this.rebuildPendingVisuals();
    this.emitState();
    return true;
  }

  private applyPatchInternal(
    index: number,
    patch: SceneObjectPatch,
    recordHistory: boolean,
  ): void {
    const res = this.updateUseCase.execute({
      objects: this.getConfigs(),
      index,
      patch,
    });
    if (!res.ok) return;
    this.applyObjectsList(res.value, index, recordHistory);
  }

  private resizeFaceInternal(
    index: number,
    axis: FaceAxis,
    sign: FaceSign,
    deltaWorld: number,
    recordHistory: boolean,
  ): void {
    const res = this.resizeFaceUseCase.execute({
      objects: this.getConfigs(),
      index,
      axis,
      sign,
      deltaWorld,
    });
    if (!res.ok) return;
    this.applyObjectsList(res.value, index, recordHistory);
  }

  private applyObjectsList(
    nextObjects: readonly SceneObjectConfig[],
    nextSelectedIndex: number,
    recordHistory: boolean,
  ): void {
    if (recordHistory) {
      this.history = pushSceneObjectHistory(this.history, {
        objects: nextObjects,
        selectedIndex: nextSelectedIndex,
      });
    }
    this.rebuildEntriesFromConfigs(nextObjects, nextSelectedIndex);
    this.emitState();
  }

  private capturePreDragSnapshotIfNeeded(): void {
    if (!this.dragSnapshotBeforeEdit) {
      this.dragSnapshotBeforeEdit = {
        objects: structuredClone(this.getConfigs()),
        selectedIndex: this.selectedIndex,
      };
    }
  }

  private commitPreDragSnapshot(): void {
    if (!this.dragSnapshotBeforeEdit) return;
    // Push the post-drag state on top of the saved pre-drag state
    const pre = this.dragSnapshotBeforeEdit;
    this.dragSnapshotBeforeEdit = null;
    this.history = {
      ...this.history,
      present: pre,
    };
    this.history = pushSceneObjectHistory(this.history, {
      objects: this.getConfigs(),
      selectedIndex: this.selectedIndex,
    });
  }

  private rebuildEntriesFromConfigs(
    configs: readonly SceneObjectConfig[],
    nextSelectedIndex: number,
  ): void {
    // Reuse existing entry meshes when array length matches to preserve TransformControls attachment smoothly!
    const sameLength = configs.length === this.entries.length;
    if (sameLength) {
      for (let i = 0; i < configs.length; i++) {
        const prev = this.entries[i];
        const nextCfg = configs[i];
        const geomChanged =
          prev.config.id !== nextCfg.id ||
          JSON.stringify(prev.config.geometry) !== JSON.stringify(nextCfg.geometry) ||
          prev.config.transform.pivot !== nextCfg.transform.pivot;

        prev.config = nextCfg;
        if (geomChanged) {
          const newGeo = buildSceneObjectGeometry(nextCfg);
          prev.mesh.geometry.dispose();
          prev.mesh.geometry = newGeo;
          prev.wireframe.geometry.dispose();
          prev.wireframe.geometry = new THREE.EdgesGeometry(newGeo);
        }
        applySceneObjectTransform(nextCfg, prev.mesh);
        applySceneObjectTransform(nextCfg, prev.wireframe);
        prev.cachedObstacleKey = null;
        prev.cachedObstacle = null;
      }
      this.selectedIndex =
        configs.length === 0 ? -1 : Math.max(-1, Math.min(nextSelectedIndex, configs.length - 1));
      this.refreshAllMaterials();
      if (!this.gizmoEditor.isDragging()) {
        this.gizmoEditor.sync();
      }
      return;
    }

    // Full rebuild when object count changed
    for (const entry of this.entries) {
      this.rootGroup.remove(entry.mesh);
      this.rootGroup.remove(entry.wireframe);
      entry.mesh.geometry.dispose();
      (entry.mesh.material as THREE.Material).dispose();
      entry.wireframe.geometry.dispose();
      (entry.wireframe.material as THREE.Material).dispose();
    }
    this.entries = [];

    for (const cfg of configs) {
      const geometry = buildSceneObjectGeometry(cfg);
      const material = new THREE.MeshBasicMaterial({
        color: 0xff7a1a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: this.previewOpacity,
        depthWrite: true,
      });
      const mesh = new THREE.Mesh(geometry, material);

      const wireGeo = new THREE.EdgesGeometry(geometry);
      const wireMat = new THREE.LineBasicMaterial({ color: 0xffe0b2 });
      const wireframe = new THREE.LineSegments(wireGeo, wireMat);
      wireframe.renderOrder = 3;

      applySceneObjectTransform(cfg, mesh);
      applySceneObjectTransform(cfg, wireframe);

      this.rootGroup.add(mesh);
      this.rootGroup.add(wireframe);

      this.entries.push({
        config: cfg,
        mesh,
        wireframe,
        cachedObstacleKey: null,
        cachedObstacle: null,
      });
    }

    this.selectedIndex =
      configs.length === 0 ? -1 : Math.max(-1, Math.min(nextSelectedIndex, configs.length - 1));
    this.refreshAllMaterials();
    this.gizmoEditor.sync();
  }

  private refreshAllMaterials(): void {
    const showCalibration = this.deps.isStudio && this.active && this.previewEnabled;

    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      const cfg = entry.config;
      const isSelected = i === this.selectedIndex;
      const mat = entry.mesh.material as THREE.MeshBasicMaterial;
      const wireMat = entry.wireframe.material as THREE.LineBasicMaterial;

      const hasCustom3D = Boolean(this.deps.hasCustom3DVisual?.(cfg.id));
      const meshVisible = hasCustom3D
        ? this.occludersEnabled && cfg.visible && showCalibration
        : this.occludersEnabled && cfg.visible && (showCalibration || cfg.occlude);
      entry.mesh.visible = meshVisible;
      entry.wireframe.visible =
        this.occludersEnabled && cfg.visible && showCalibration && (!hasCustom3D || isSelected);

      const theme = this.deps.visualTheme ?? DEFAULT_VISUAL_THEME;
      if (showCalibration) {
        mat.colorWrite = !hasCustom3D || isSelected;
        mat.transparent = true;
        mat.opacity = hasCustom3D
          ? isSelected
            ? 0.07
            : 0
          : isSelected
            ? Math.min(0.85, this.previewOpacity + 0.14)
            : Math.max(0.12, this.previewOpacity - 0.12);
        mat.depthWrite = hasCustom3D ? false : cfg.occlude;
        mat.color.setHex(
          cfg.locked
            ? 0x64748b
            : !cfg.occlude && !hasCustom3D
              ? 0x38bdf8
              : isSelected
                ? theme.selectedColor
                : theme.defaultColor,
        );
        wireMat.color.setHex(isSelected ? theme.selectedWireColor : theme.wireColor);
        entry.mesh.renderOrder = 2;
      } else {
        // Production Z-Buffer Depth Mask (invisible occluder)
        mat.colorWrite = false;
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = hasCustom3D ? false : cfg.occlude;
        entry.mesh.renderOrder = 0;
      }
      mat.needsUpdate = true;
    }
  }

  private clearPendingDrawing(): void {
    this.pendingFloorPoints = [];
    this.pendingDirs = [];
    this.pendingAnchors = [];
    this.disposePendingVisuals();
  }

  private disposePendingVisuals(): void {
    while (this.pendingGroup.children.length > 0) {
      const child = this.pendingGroup.children.pop()!;
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }

  private rebuildPendingVisuals(): void {
    this.disposePendingVisuals();

    // 1. Floor points (wall / prism)
    if (this.pendingFloorPoints.length > 0) {
      for (const p of this.pendingFloorPoints) {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(4, 14, 14),
          new THREE.MeshBasicMaterial({ color: 0xff7a1a, depthTest: false }),
        );
        m.position.set(p.x, p.y + 2, p.z);
        m.renderOrder = 6;
        this.pendingGroup.add(m);
      }
      if (this.pendingFloorPoints.length >= 2) {
        const pts = this.pendingFloorPoints.map((p) => new THREE.Vector3(p.x, p.y + 2, p.z));
        if (this.createTool === 'prism' && pts.length >= 3) {
          pts.push(pts[0].clone());
        }
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0xfacc15, depthTest: false }),
        );
        line.renderOrder = 6;
        this.pendingGroup.add(line);
      }
    }

    // 2. Silhouette floor anchors (4-point base or 1-point) + translucent guide plane!
    if (this.pendingAnchors.length > 0) {
      this.pendingAnchors.forEach((a, idx) => {
        const m = new THREE.Mesh(
          new THREE.OctahedronGeometry(6, 0),
          new THREE.MeshBasicMaterial({
            color: idx < 2 ? 0xfacc15 : 0xfb923c,
            depthTest: false,
          }),
        );
        m.position.set(a.x, a.y + 4, a.z);
        m.renderOrder = 7;
        this.pendingGroup.add(m);
      });

      if (this.createTool === 'silhouette-4pt' && this.pendingAnchors.length >= 2 && this.pendingAnchors.length < 4) {
        const linePts = this.pendingAnchors.map((p) => new THREE.Vector3(p.x, p.y + 3, p.z));
        const partialLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(linePts),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, depthTest: false }),
        );
        partialLine.renderOrder = 7;
        this.pendingGroup.add(partialLine);
      }

      if (this.createTool === 'silhouette-4pt' && this.pendingAnchors.length >= 4) {
        const rawPts = this.pendingAnchors.slice(0, 4).map((p) => ({ x: p.x, y: p.y, z: p.z }));
        const metrics = computeFourPointBaseMetrics(rawPts);

        // Closed 4-point base footprint on the floor
        const quadLoop = metrics.orderedPoints.map((p) => new THREE.Vector3(p.x, p.y + 3, p.z));
        quadLoop.push(quadLoop[0].clone());
        const baseLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(quadLoop),
          new THREE.LineBasicMaterial({ color: 0x38bdf8, depthTest: false }),
        );
        baseLine.renderOrder = 7;
        this.pendingGroup.add(baseLine);

        // Translucent floor quad fill so the user sees exact width & depth immediately
        const baseShape = new THREE.Shape();
        baseShape.moveTo(metrics.orderedPoints[0].x, -metrics.orderedPoints[0].z);
        for (let i = 1; i < metrics.orderedPoints.length; i++) {
          baseShape.lineTo(metrics.orderedPoints[i].x, -metrics.orderedPoints[i].z);
        }
        baseShape.closePath();
        const baseFillGeo = new THREE.ShapeGeometry(baseShape);
        baseFillGeo.rotateX(-Math.PI / 2);
        const baseFill = new THREE.Mesh(
          baseFillGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.22,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        baseFill.position.y = metrics.frontCenter.y + 2;
        baseFill.renderOrder = 5;
        this.pendingGroup.add(baseFill);

        // Translucent vertical front guide plane facing the camera
        const planeH = 260;
        const planeGeo = new THREE.PlaneGeometry(Math.max(40, metrics.width + 30), planeH);
        const planeMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const guide = new THREE.Mesh(planeGeo, planeMat);
        const frame = computeSilhouettePlaneFrame({
          kind: 'silhouette',
          anchorMode: 'four-point-floor',
          anchorPoints: metrics.orderedPoints,
          dirs: [{ x: 0, y: 0, z: -1 }],
          distance: metrics.basePerpDist,
          thickness: metrics.thickness,
          extrudeMode: 'back',
          lockToPhoto: true,
          yawDeg: 0,
          pitchDeg: 0,
        });
        const xAxis = new THREE.Vector3(frame.xAxis.x, frame.xAxis.y, frame.xAxis.z);
        const yAxis = new THREE.Vector3(frame.yAxis.x, frame.yAxis.y, frame.yAxis.z);
        const zAxis = new THREE.Vector3(frame.zAxis.x, frame.zAxis.y, frame.zAxis.z);
        const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
        guide.quaternion.setFromRotationMatrix(basis);
        guide.position.set(
          metrics.frontCenter.x,
          metrics.frontCenter.y + planeH * 0.5,
          metrics.frontCenter.z,
        );
        guide.renderOrder = 5;
        this.pendingGroup.add(guide);
      }
    }

    // 3. Pending silhouette outline / hole ray points
    if (this.pendingDirs.length > 0) {
      const color = this.createTool === 'silhouette-hole' ? 0xf472b6 : 0xff7a1a;
      for (const d of this.pendingDirs) {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(3.2, 12, 12),
          new THREE.MeshBasicMaterial({ color, depthTest: false }),
        );
        m.position.copy(d).multiplyScalar(this.deps.markerRadius);
        m.renderOrder = 7;
        this.pendingGroup.add(m);
      }
      if (this.pendingDirs.length >= 2) {
        const pts = this.pendingDirs.map((d) => d.clone().multiplyScalar(this.deps.markerRadius));
        if (pts.length >= 3) pts.push(pts[0].clone());
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color, depthTest: false }),
        );
        line.renderOrder = 7;
        this.pendingGroup.add(line);
      }
    }
  }

  private resolveCameraFocusTarget(): THREE.Vector3 {
    const floorY = this.deps.getFloorY();
    if (this.selectedIndex >= 0 && this.selectedIndex < this.entries.length) {
      const mesh = this.entries[this.selectedIndex].mesh;
      mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      if (!box.isEmpty()) {
        const center = new THREE.Vector3();
        box.getCenter(center);
        return center;
      }
    }
    const polys = this.deps.getFloorPolygons2D();
    if (polys.length > 0 && polys[0].length > 0) {
      let cx = 0;
      let cz = 0;
      let count = 0;
      for (const poly of polys) {
        for (const p of poly) {
          cx += p.x;
          cz += p.z;
          count += 1;
        }
      }
      if (count > 0) {
        return new THREE.Vector3(cx / count, floorY + 50, cz / count);
      }
    }
    return new THREE.Vector3(0, floorY + 50, -140);
  }

  private buildMinimapRenderData() {
    const objects: MinimapObjectFootprint[] = this.entries.map((entry, index) => {
      const footprint = extractWorldFootprint2D(entry.mesh);
      let cx = entry.config.transform.position.x;
      let cz = entry.config.transform.position.z;
      if (footprint.length > 0) {
        cx = footprint.reduce((s, p) => s + p.x, 0) / footprint.length;
        cz = footprint.reduce((s, p) => s + p.z, 0) / footprint.length;
      }
      return { index, object: entry.config, footprint, center: { x: cx, z: cz } };
    });

    const lookDir = new THREE.Vector3();
    this.deps.camera.getWorldDirection(lookDir);
    const avatar = this.deps.getAvatarState();

    return {
      floorPolygons: this.deps.getFloorPolygons2D(),
      objects,
      selectedIndex: this.selectedIndex,
      cameraPos: { x: 0, z: 0 },
      cameraLookDir: { x: lookDir.x, z: lookDir.z },
      cameraFovDeg: this.deps.camera.fov,
      avatarPos: avatar ? avatar.pos : null,
      avatarYawRad: avatar ? avatar.yawRad : 0,
    };
  }

  private computeStatusMessage(): string {
    switch (this.createTool) {
      case 'box':
        return 'Clique no CHÃO onde deseja posicionar a Caixa / Pilastra.';
      case 'cylinder':
        return 'Clique no CHÃO onde deseja posicionar o Cilindro / Coluna / Vaso.';
      case 'sphere':
        return 'Clique no CHÃO onde deseja posicionar a Esfera / Bola.';
      case 'wedge':
        return 'Clique no CHÃO onde deseja posicionar a Rampa / Cunha.';
      case 'velario-digital':
        return 'Clique no CHÃO onde deseja posicionar o Velário Digital Católico 3D.';
      case 'wall':
        return this.pendingFloorPoints.length === 0
          ? 'Parede A→B: clique no início (perto) e no fim (fundo) no CHÃO.'
          : `Parede: ${this.pendingFloorPoints.length} ponto(s) no chão. Clique mais cantos ou pressione Enter / "Gerar".`;
      case 'prism':
        return `Polígono: ${this.pendingFloorPoints.length} ponto(s) no chão (mín. 3). Feche no 1º ponto ou clique "Gerar".`;
      case 'silhouette-4pt':
        if (this.pendingAnchors.length < 4) {
          return `Silhueta 4 Pts (Base ${this.pendingAnchors.length}/4): clique no CHÃO os 4 pontos da base do objeto (largura e profundidade, em qualquer ordem).`;
        }
        return `Silhueta 4 Pts (Silhueta): base definida! Contorne o objeto na foto (${this.pendingDirs.length} pts, mín. 3) e aperte Enter / "Gerar".`;
      case 'silhouette-1pt':
        if (this.pendingAnchors.length === 0) {
          return 'Silhueta 1-Pt (Passo 1/2): clique no CHÃO a base do objeto (vaso, estátua, cadeira).';
        }
        return `Silhueta 1-Pt (Passo 2/2): contorne o objeto na foto (${this.pendingDirs.length} pts, mín. 3) e aperte Enter / "Gerar".`;
      case 'silhouette-free':
        return `Silhueta Livre: contorne o objeto na foto (${this.pendingDirs.length} pts, mín. 3) e aperte Enter / "Gerar".`;
      case 'silhouette-hole':
        return `Recortar Vão: contorne o buraco/vão na foto (${this.pendingDirs.length} pts, mín. 3) e aperte Enter / "Gerar".`;
      case 'select':
      default: {
        const count = this.entries.length;
        if (count === 0) {
          return 'Escolha uma ferramenta acima para criar objetos 3D ou recortar silhuetas da foto.';
        }
        const sel = this.selectedIndex >= 0 ? this.entries[this.selectedIndex]?.config : null;
        if (sel) {
          return `${sel.name} selecionado — W Mover • E Girar • S Escalar • F Faces/Pontos • V Órbita 3D`;
        }
        return `${count} ${count === 1 ? 'objeto ativo' : 'objetos ativos'} — clique em um objeto na cena para selecionar.`;
      }
    }
  }

  private emitState(): void {
    const snap = this.getStateSnapshot();
    this.deps.onStateChange?.(snap);
    for (const listener of this.listeners) {
      listener(snap);
    }
    if (this.minimapRenderer && this.minimapRenderer.isVisible()) {
      this.minimapRenderer.render();
    }
  }
}
