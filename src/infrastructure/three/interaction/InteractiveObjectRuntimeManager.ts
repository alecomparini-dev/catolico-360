import * as THREE from 'three';
import type {
  IStudioInteractiveObjectsPort,
  InteractiveObjectPatch,
  StudioInteractiveObjectsSnapshot,
} from '@application/dtos/StudioInteractiveObjectsDTO';
import type {
  ObjectCreateTool,
  ObjectEditToolMode,
  StudioObjectsSnapshot,
} from '@application/dtos/StudioObjectsDTO';
import { EvaluateInteractionLeaveUseCase } from '@application/use-cases/interaction/EvaluateInteractionLeaveUseCase';
import { EvaluateInteractiveProximityUseCase } from '@application/use-cases/interaction/EvaluateInteractiveProximityUseCase';
import { ResolveInteractionApproachUseCase } from '@application/use-cases/interaction/ResolveInteractionApproachUseCase';
import {
  createDefaultInteractiveMetadata,
  DEFAULT_VELARIO_BOX_DIMENSIONS,
  INTERACTION_KIND_VELARIO_DIGITAL,
  type InteractiveObjectArrivalEvent,
  type InteractiveObjectConfig,
  type InteractiveObjectLeaveEvent,
  type InteractiveObjectMetadata,
} from '@domain/entities/InteractiveObject';
import type { NavMesh, NavObstacle2D } from '@domain/entities/NavMesh';
import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import {
  computeDistanceToFootprint2D,
  type InteractiveProximityCandidate,
  type ResolvedApproachDestination,
} from '@domain/services/InteractiveObjectApproachService';
import {
  clampApproachRadius,
  normalizeInteractiveObjectList,
  normalizeInteractionKind,
} from '@domain/services/InteractiveObjectNormalizer';
import type { SceneObjectPatch } from '@domain/services/SceneObjectEditorService';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import {
  SceneObjectRuntimeManager,
  type RuntimeObjectGeometryInfo,
  type SceneObjectRuntimeManagerDeps,
  type SceneObjectVisualTheme,
} from '@infrastructure/three/occluder/SceneObjectRuntimeManager';

export interface PickedInteractiveObject {
  readonly config: InteractiveObjectConfig;
  readonly center: Vector3D;
  readonly footprint: Vector2D[];
  readonly hitPoint: THREE.Vector3;
}

export interface InteractiveObjectRuntimeManagerDeps
  extends Omit<SceneObjectRuntimeManagerDeps, 'visualTheme' | 'onStateChange'> {
  readonly onStateChange?: (snapshot: StudioInteractiveObjectsSnapshot) => void;
  readonly onInteractionArrive?: (event: InteractiveObjectArrivalEvent) => void;
  readonly onInteractionLeave?: (event: InteractiveObjectLeaveEvent) => void;
}

interface ActiveArrivedInteraction {
  readonly objectId: string;
  readonly objectName: string;
  readonly interactionKind: string;
  readonly exitThreshold: number;
}

interface OutlineEntry {
  readonly id: string;
  readonly group: THREE.Group;
  readonly line: THREE.LineSegments;
  readonly lineMaterial: THREE.LineBasicMaterial;
  readonly fillMesh: THREE.Mesh;
  readonly fillMaterial: THREE.MeshBasicMaterial;
  currentIntensity: number;
}

const INTERACTIVE_VISUAL_THEME: SceneObjectVisualTheme = {
  defaultColor: 0x10b981,
  selectedColor: 0x059669,
  wireColor: 0xa7f3d0,
  selectedWireColor: 0xfef08a,
  pendingColor: 0x10b981,
};

const OUTLINE_COLOR_PROXIMITY = 0xe0f2fe;
const OUTLINE_COLOR_HOVER = 0xe0f2fe;

export class InteractiveObjectRuntimeManager implements IStudioInteractiveObjectsPort {
  private readonly deps: InteractiveObjectRuntimeManagerDeps;
  private readonly objectManager: SceneObjectRuntimeManager;
  private readonly listeners = new Set<(snapshot: StudioInteractiveObjectsSnapshot) => void>();
  private readonly metadataById = new Map<string, InteractiveObjectMetadata>();
  private readonly resolveApproachUseCase = new ResolveInteractionApproachUseCase();
  private readonly evaluateProximityUseCase = new EvaluateInteractiveProximityUseCase();
  private readonly evaluateLeaveUseCase = new EvaluateInteractionLeaveUseCase();

  private readonly outlineGroup = new THREE.Group();
  private readonly radiusRingGroup = new THREE.Group();
  private radiusRingMesh: THREE.Mesh | null = null;
  private radiusRingBorder: THREE.LineLoop | null = null;

  private outlineEntries: OutlineEntry[] = [];
  private cachedGeoInfos: RuntimeObjectGeometryInfo[] = [];
  private hoveredObjectId: string | null = null;
  private activeTargetObjectId: string | null = null;
  private arrivedObjectId: string | null = null;
  private activeArrivedInteraction: ActiveArrivedInteraction | null = null;
  private proximityIntensityById = new Map<string, number>();
  private pulseElapsed = 0;
  private showSubtleHighlight = true;
  private active = false;

  constructor(deps: InteractiveObjectRuntimeManagerDeps) {
    this.deps = deps;

    this.outlineGroup.name = 'interactive-object-outlines';
    this.deps.scene.add(this.outlineGroup);

    this.radiusRingGroup.name = 'interactive-approach-radius-ring';
    this.radiusRingGroup.visible = false;
    this.deps.scene.add(this.radiusRingGroup);

    this.objectManager = new SceneObjectRuntimeManager({
      ...deps,
      visualTheme: INTERACTIVE_VISUAL_THEME,
      hasCustom3DVisual: (objectId) =>
        this.getMetadataForId(objectId).interactionKind === INTERACTION_KIND_VELARIO_DIGITAL,
      onObjectCreatedWithTool: (createdObj, tool) => {
        if (tool === 'velario-digital') {
          this.metadataById.set(createdObj.id, {
            interactionKind: INTERACTION_KIND_VELARIO_DIGITAL,
            approachRadius: DEFAULT_VELARIO_BOX_DIMENSIONS.approachRadius,
            enabled: true,
          });
        }
      },
      onStateChange: () => {
        this.syncMetadataWithObjects();
        this.rebuildRuntimeOutlines();
        this.updateStudioRadiusRing();
        this.emitState();
      },
    });
  }

  // ---- Lifecycle & Environment serialization ----

  setActive(active: boolean): void {
    this.active = active;
    this.objectManager.setActive(active);
    this.updateStudioRadiusRing();
  }

  isActive(): boolean {
    return this.active;
  }

  isFree3DCamera(): boolean {
    return this.objectManager.isFree3DCamera();
  }

  attachMinimap(container: HTMLElement, canvas: HTMLCanvasElement): void {
    this.objectManager.attachMinimap(container, canvas);
  }

  loadFromConfigs(rawItems: readonly InteractiveObjectConfig[] | null | undefined): number {
    this.emitLeaveIfActive();
    this.metadataById.clear();
    this.hoveredObjectId = null;
    this.activeTargetObjectId = null;
    this.arrivedObjectId = null;
    this.proximityIntensityById.clear();

    const normalized = normalizeInteractiveObjectList(rawItems, this.deps.getFloorY());
    for (const item of normalized) {
      this.metadataById.set(item.id, {
        interactionKind: item.interactionKind,
        approachRadius: item.approachRadius,
        enabled: item.enabled,
      });
    }

    const count = this.objectManager.loadFromConfigs(normalized);
    this.syncMetadataWithObjects();
    this.rebuildRuntimeOutlines();
    this.updateStudioRadiusRing();
    this.emitState();
    return count;
  }

  serializeConfigs(): InteractiveObjectConfig[] {
    const baseConfigs = this.objectManager.serializeConfigs() as SceneObjectConfig[];
    return baseConfigs.map((cfg, idx) => {
      const id = cfg.id || `interaction-${idx + 1}`;
      const meta = this.metadataById.get(id) ?? createDefaultInteractiveMetadata();
      return {
        ...cfg,
        id,
        interactionKind: meta.interactionKind,
        approachRadius: meta.approachRadius,
        enabled: meta.enabled,
      };
    });
  }

  getObstaclesForPathfinding(avatarMinY: number, avatarMaxY: number): NavObstacle2D[] {
    return this.objectManager.getObstaclesForPathfinding(avatarMinY, avatarMaxY);
  }

  // ---- Walk / Viewer Interaction Runtime ----

  pickInteractiveObject(raycaster: THREE.Raycaster): PickedInteractiveObject | null {
    if (this.cachedGeoInfos.length === 0) return null;

    const candidates: {
      info: RuntimeObjectGeometryInfo;
      config: InteractiveObjectConfig;
      prevVisible: boolean;
    }[] = [];

    for (const info of this.cachedGeoInfos) {
      const meta = this.getMetadataForId(info.id);
      if (!meta.enabled || !info.config.visible) continue;
      candidates.push({
        info,
        config: this.mergeConfigWithMeta(info.config, meta),
        prevVisible: info.mesh.visible,
      });
      info.mesh.visible = true;
    }

    if (candidates.length === 0) return null;

    const meshes = candidates.map((c) => c.info.mesh);
    const hits = raycaster.intersectObjects(meshes, false);

    // Restore exact previous visibility immediately after raycasting
    for (const c of candidates) {
      c.info.mesh.visible = c.prevVisible;
    }

    if (hits.length === 0) return null;

    const firstHit = hits[0];
    const matched = candidates.find((c) => c.info.mesh === firstHit.object);
    if (!matched) return null;

    return {
      config: matched.config,
      center: matched.info.center,
      footprint: matched.info.footprint,
      hitPoint: firstHit.point.clone(),
    };
  }

  resolveApproachDestination(
    picked: PickedInteractiveObject,
    avatarPos: Vector2D,
    navMesh: NavMesh,
    obstacles: readonly NavObstacle2D[],
    obstacleClearance: number,
    cameraZoneCenter?: Vector2D,
    cameraZoneRadius?: number,
  ): ResolvedApproachDestination | null {
    return this.resolveApproachUseCase.execute({
      avatarPos,
      targetCenter: { x: picked.center.x, z: picked.center.z },
      targetFootprint: picked.footprint,
      approachRadius: picked.config.approachRadius,
      navMesh,
      obstacles,
      obstacleClearance,
      cameraZoneCenter,
      cameraZoneRadius,
    });
  }

  setHoveredObjectId(objectId: string | null): void {
    this.hoveredObjectId = objectId;
  }

  getHoveredObjectId(): string | null {
    return this.hoveredObjectId;
  }

  setActiveTargetObjectId(objectId: string | null): void {
    this.activeTargetObjectId = objectId;
    if (objectId === null || objectId !== this.arrivedObjectId) {
      this.arrivedObjectId = null;
    }
  }

  emitArrivalEvent(picked: PickedInteractiveObject, approachPoint: Vector3D): void {
    if (this.activeArrivedInteraction && this.activeArrivedInteraction.objectId !== picked.config.id) {
      this.emitLeaveIfActive();
    }

    const exitThreshold = this.evaluateLeaveUseCase.computeExitThreshold({
      approachRadius: picked.config.approachRadius,
      arrivalPoint: { x: approachPoint.x, z: approachPoint.z },
      targetFootprint: picked.footprint,
      targetCenter: { x: picked.center.x, z: picked.center.z },
    });

    this.arrivedObjectId = picked.config.id;
    this.activeArrivedInteraction = {
      objectId: picked.config.id,
      objectName: picked.config.name,
      interactionKind: picked.config.interactionKind,
      exitThreshold,
    };

    const event: InteractiveObjectArrivalEvent = {
      objectId: picked.config.id,
      objectName: picked.config.name,
      interactionKind: picked.config.interactionKind,
      approachPoint,
      objectCenter: picked.center,
    };

    this.deps.onInteractionArrive?.(event);

    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<InteractiveObjectArrivalEvent>('catolico360:interaction-ready', {
          detail: event,
        }),
      );
    }
  }

  private checkActiveInteractionLeave(avatarPos: Vector2D | null, isWalkMode: boolean): void {
    if (!this.activeArrivedInteraction) return;

    if (!isWalkMode || this.active || !avatarPos) {
      this.emitLeaveIfActive();
      return;
    }

    const info = this.cachedGeoInfos.find((item) => item.id === this.activeArrivedInteraction?.objectId);
    if (!info) {
      this.emitLeaveIfActive();
      return;
    }

    const meta = this.getMetadataForId(info.id);
    if (!meta.enabled || !info.config.visible) {
      this.emitLeaveIfActive();
      return;
    }

    const hasLeft = this.evaluateLeaveUseCase.hasLeftZone({
      avatarPos,
      targetFootprint: info.footprint,
      targetCenter: { x: info.center.x, z: info.center.z },
      exitThreshold: this.activeArrivedInteraction.exitThreshold,
    });
    if (hasLeft) {
      this.emitLeaveIfActive();
    }
  }

  private emitLeaveIfActive(): void {
    const leaving = this.activeArrivedInteraction;
    if (!leaving) return;

    this.activeArrivedInteraction = null;
    if (this.arrivedObjectId === leaving.objectId) {
      this.arrivedObjectId = null;
    }

    const event: InteractiveObjectLeaveEvent = {
      objectId: leaving.objectId,
      objectName: leaving.objectName,
      interactionKind: leaving.interactionKind,
    };

    this.deps.onInteractionLeave?.(event);

    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<InteractiveObjectLeaveEvent>('catolico360:interaction-leave', {
          detail: event,
        }),
      );
    }
  }

  /**
   * Called each animation frame to update subtle proximity & hover outlines
   * in Viewer / Walk-Test mode, and keep Studio helpers in sync.
   */
  updateRuntimeVisuals(
    avatarPos: Vector2D | null,
    delta: number,
    isWalkMode: boolean,
  ): void {
    this.objectManager.onFrameUpdate();
    this.checkActiveInteractionLeave(avatarPos, isWalkMode);

    const showRuntimeOutlines = isWalkMode && !this.active && this.showSubtleHighlight;
    this.outlineGroup.visible = showRuntimeOutlines;

    if (!showRuntimeOutlines || this.outlineEntries.length === 0) {
      return;
    }

    // Evaluate which interactive objects are currently within the avatar's proximity zone
    // (works identically on mobile touch/joystick and desktop without requiring mouse hover).
    const nextProximity = new Map<string, number>();
    if (avatarPos) {
      const candidates: InteractiveProximityCandidate[] = [];
      for (const info of this.cachedGeoInfos) {
        const meta = this.getMetadataForId(info.id);
        if (!meta.enabled || !info.config.visible) continue;
        candidates.push({
          id: info.id,
          center: { x: info.center.x, z: info.center.z },
          footprint: info.footprint,
          approachRadius: meta.approachRadius,
          enabled: meta.enabled,
        });
      }
      const matches = this.evaluateProximityUseCase.executeWithIntensity({
        avatarPos,
        candidates,
      });
      for (const match of matches) {
        nextProximity.set(match.id, match.intensity);
      }
    }
    this.proximityIntensityById = nextProximity;
    this.pulseElapsed += Math.max(0.001, delta);

    const pulse = 0.84 + 0.16 * Math.sin(this.pulseElapsed * 3.2);
    const fadeFactor = 1 - Math.exp(-10 * Math.max(0.001, delta));

    for (const entry of this.outlineEntries) {
      const isHovered = entry.id === this.hoveredObjectId;
      const proximityIntensity = this.proximityIntensityById.get(entry.id) ?? 0;
      const isNear = proximityIntensity > 0;
      const isArrived = entry.id === this.arrivedObjectId;
      const isActiveTarget = (entry.id === this.activeTargetObjectId && isNear) || isArrived;

      let targetIntensity = proximityIntensity * 0.9;
      if (isActiveTarget) {
        targetIntensity = Math.max(targetIntensity, 1.0);
      } else if (isHovered && isNear) {
        targetIntensity = Math.max(targetIntensity, 0.95);
      } else if (isHovered) {
        targetIntensity = Math.max(targetIntensity, 0.8);
      }

      entry.currentIntensity += (targetIntensity - entry.currentIntensity) * fadeFactor;

      if (entry.currentIntensity < 0.01) {
        entry.currentIntensity = 0;
        entry.group.visible = false;
      } else {
        entry.group.visible = true;
        const effective = entry.currentIntensity * (isNear || isArrived ? pulse : 1);
        const accentHex = isHovered ? OUTLINE_COLOR_HOVER : OUTLINE_COLOR_PROXIMITY;

        const isVelario =
          this.getMetadataForId(entry.id).interactionKind === INTERACTION_KIND_VELARIO_DIGITAL;
        entry.lineMaterial.opacity = Math.min(isVelario ? 0.45 : 0.95, effective * (isVelario ? 0.42 : 0.92));
        entry.lineMaterial.color.setHex(isVelario ? 0xfde68a : accentHex);

        entry.fillMaterial.opacity = isVelario ? 0 : Math.min(0.22, effective * 0.16);
        entry.fillMaterial.color.setHex(accentHex);
      }
    }
  }

  // ---- Input forwarding (Studio edit mode) ----

  handlePointerDown(event: PointerEvent): boolean {
    return this.objectManager.handlePointerDown(event);
  }

  handlePointerMove(event: PointerEvent): boolean {
    return this.objectManager.handlePointerMove(event);
  }

  handlePointerUp(event: PointerEvent): boolean {
    return this.objectManager.handlePointerUp(event);
  }

  handlePointerCancel(): void {
    this.objectManager.handlePointerCancel();
  }

  handleContextMenu(event: MouseEvent): boolean {
    return this.objectManager.handleContextMenu(event);
  }

  handleCanvasClick(coord: { x: number; y: number }): void {
    this.objectManager.handleCanvasClick(coord);
  }

  handleKeyDown(event: KeyboardEvent): boolean {
    return this.objectManager.handleKeyDown(event);
  }

  // ---- IStudioInteractiveObjectsPort implementation ----

  getStateSnapshot(): StudioInteractiveObjectsSnapshot {
    const base: StudioObjectsSnapshot = this.objectManager.getStateSnapshot();
    const objects: InteractiveObjectConfig[] = base.objects.map((cfg) =>
      this.mergeConfigWithMeta(cfg, this.getMetadataForId(cfg.id)),
    );
    return {
      ...base,
      objects,
      showSubtleHighlight: this.showSubtleHighlight,
    };
  }

  getShowSubtleHighlight(): boolean {
    return this.showSubtleHighlight;
  }

  setShowSubtleHighlight(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.showSubtleHighlight === next) return;
    this.showSubtleHighlight = next;
    if (!next) {
      this.outlineGroup.visible = false;
    }
    this.emitState();
  }

  subscribe(listener: (snapshot: StudioInteractiveObjectsSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStateSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  updateSelectedInteraction(patch: InteractiveObjectPatch, recordHistory = true): void {
    const snap = this.objectManager.getStateSnapshot();
    const selected = snap.objects[snap.selectedIndex];
    if (!selected) return;

    const currentMeta = this.getMetadataForId(selected.id);
    const hasMetaChange =
      patch.approachRadius !== undefined ||
      patch.interactionKind !== undefined ||
      patch.enabled !== undefined;

    if (hasMetaChange) {
      this.metadataById.set(selected.id, {
        approachRadius:
          patch.approachRadius !== undefined
            ? clampApproachRadius(patch.approachRadius)
            : currentMeta.approachRadius,
        interactionKind:
          patch.interactionKind !== undefined
            ? normalizeInteractionKind(patch.interactionKind)
            : currentMeta.interactionKind,
        enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : currentMeta.enabled,
      });
    }

    const hasBasePatch =
      patch.name !== undefined ||
      patch.occlude !== undefined ||
      patch.collide !== undefined ||
      patch.clearanceScale !== undefined ||
      patch.visible !== undefined ||
      patch.locked !== undefined ||
      patch.transform !== undefined ||
      patch.geometry !== undefined;

    if (hasBasePatch) {
      this.objectManager.updateSelectedObject(patch, recordHistory);
    } else if (hasMetaChange) {
      this.objectManager.updateSelectedObject({}, false);
    }
  }

  setCreateTool(tool: ObjectCreateTool): void {
    this.objectManager.setCreateTool(tool);
  }

  setEditTool(mode: ObjectEditToolMode): void {
    this.objectManager.setEditTool(mode);
  }

  toggleGizmoSpace(): void {
    this.objectManager.toggleGizmoSpace();
  }

  toggleCameraMode(): void {
    this.objectManager.toggleCameraMode();
  }

  focusTopDownCamera(): void {
    this.objectManager.focusTopDownCamera();
  }

  setMinimapVisible(visible: boolean): void {
    this.objectManager.setMinimapVisible(visible);
  }

  toggleMinimapVisible(): void {
    this.objectManager.toggleMinimapVisible();
  }

  setPreviewEnabled(enabled: boolean): void {
    this.objectManager.setPreviewEnabled(enabled);
    this.updateStudioRadiusRing();
  }

  setPreviewOpacity(opacity: number): void {
    this.objectManager.setPreviewOpacity(opacity);
  }

  setOccludersEnabled(enabled: boolean): void {
    this.objectManager.setOccludersEnabled(enabled);
  }

  selectObject(index: number): void {
    this.objectManager.selectObject(index);
    this.updateStudioRadiusRing();
  }

  updateSelectedObject(patch: SceneObjectPatch, recordHistory = true): void {
    this.objectManager.updateSelectedObject(patch, recordHistory);
  }

  nudgeSelectedRadial(deltaDistance: number): void {
    this.objectManager.nudgeSelectedRadial(deltaDistance);
  }

  snapSelectedToFloor(): void {
    this.objectManager.snapSelectedToFloor();
  }

  duplicateSelected(): void {
    const before = this.objectManager.getStateSnapshot();
    const source = before.objects[before.selectedIndex];
    const sourceMeta = source ? this.getMetadataForId(source.id) : null;

    this.objectManager.duplicateSelected();

    if (sourceMeta) {
      const after = this.objectManager.getStateSnapshot();
      const created = after.objects[after.selectedIndex];
      if (created && created.id !== source?.id) {
        this.metadataById.set(created.id, { ...sourceMeta });
        this.objectManager.updateSelectedObject({}, false);
      }
    }
  }

  removeSelected(): void {
    this.objectManager.removeSelected();
  }

  removeLastHoleFromSelected(): void {
    this.objectManager.removeLastHoleFromSelected();
  }

  clearAllObjects(): void {
    this.metadataById.clear();
    this.objectManager.clearAllObjects();
  }

  undo(): void {
    this.objectManager.undo();
  }

  redo(): void {
    this.objectManager.redo();
  }

  undoPendingPoint(): void {
    this.objectManager.undoPendingPoint();
  }

  commitPendingDrawing(): boolean {
    return this.objectManager.commitPendingDrawing();
  }

  dispose(): void {
    this.clearOutlines();
    this.clearRadiusRing();
    this.deps.scene.remove(this.outlineGroup);
    this.deps.scene.remove(this.radiusRingGroup);
  }

  // ---- Internal helpers ----

  private getMetadataForId(id: string): InteractiveObjectMetadata {
    const existing = this.metadataById.get(id);
    if (existing) return existing;
    const created = createDefaultInteractiveMetadata();
    this.metadataById.set(id, created);
    return created;
  }

  private mergeConfigWithMeta(
    cfg: SceneObjectConfig,
    meta: InteractiveObjectMetadata,
  ): InteractiveObjectConfig {
    return {
      ...cfg,
      interactionKind: meta.interactionKind,
      approachRadius: meta.approachRadius,
      enabled: meta.enabled,
    };
  }

  private syncMetadataWithObjects(): void {
    const snap = this.objectManager.getStateSnapshot();
    for (const obj of snap.objects) {
      if (!this.metadataById.has(obj.id)) {
        this.metadataById.set(obj.id, createDefaultInteractiveMetadata());
      }
    }
  }

  private rebuildRuntimeOutlines(): void {
    this.clearOutlines();
    this.cachedGeoInfos = this.objectManager.getRuntimeObjectGeometryInfos();

    for (const info of this.cachedGeoInfos) {
      const group = new THREE.Group();
      group.position.copy(info.mesh.position);
      group.quaternion.copy(info.mesh.quaternion);
      group.scale.copy(info.mesh.scale);
      group.visible = false;

      // Subtle translucent highlight shell with negative polygonOffset so it never Z-fights
      // with the invisible occluder depth mask, while still being occluded by the avatar in front.
      const fillGeo = info.mesh.geometry.clone();
      const fillMaterial = new THREE.MeshBasicMaterial({
        color: OUTLINE_COLOR_PROXIMITY,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const fillMesh = new THREE.Mesh(fillGeo, fillMaterial);
      fillMesh.renderOrder = 4;
      group.add(fillMesh);

      // Crisp edge wireframe slightly expanded from its local bounding center so it never
      // Z-fights with the occluder depth buffer.
      const edgesGeo = new THREE.EdgesGeometry(info.mesh.geometry, 22);
      edgesGeo.computeBoundingBox();
      if (edgesGeo.boundingBox) {
        const localCenter = new THREE.Vector3();
        edgesGeo.boundingBox.getCenter(localCenter);
        edgesGeo.translate(-localCenter.x, -localCenter.y, -localCenter.z);
        edgesGeo.scale(1.012, 1.012, 1.012);
        edgesGeo.translate(localCenter.x, localCenter.y, localCenter.z);
      }

      const lineMaterial = new THREE.LineBasicMaterial({
        color: OUTLINE_COLOR_PROXIMITY,
        transparent: true,
        opacity: 0,
        depthTest: true,
        depthWrite: false,
      });
      const line = new THREE.LineSegments(edgesGeo, lineMaterial);
      line.renderOrder = 5;
      group.add(line);

      this.outlineGroup.add(group);
      this.outlineEntries.push({
        id: info.id,
        group,
        line,
        lineMaterial,
        fillMesh,
        fillMaterial,
        currentIntensity: 0,
      });
    }
  }

  private clearOutlines(): void {
    for (const entry of this.outlineEntries) {
      this.outlineGroup.remove(entry.group);
      entry.line.geometry.dispose();
      entry.lineMaterial.dispose();
      entry.fillMesh.geometry.dispose();
      entry.fillMaterial.dispose();
    }
    this.outlineEntries = [];
  }

  private updateStudioRadiusRing(): void {
    this.clearRadiusRing();

    if (!this.deps.isStudio || !this.active) {
      this.radiusRingGroup.visible = false;
      return;
    }

    const snap = this.objectManager.getStateSnapshot();
    const selectedInfo = this.cachedGeoInfos[snap.selectedIndex];
    if (!selectedInfo) {
      this.radiusRingGroup.visible = false;
      return;
    }

    const meta = this.getMetadataForId(selectedInfo.id);
    if (!meta.enabled) {
      this.radiusRingGroup.visible = false;
      return;
    }

    // Approximate visual radius from center = object horizontal half-span + approachRadius
    let maxFootprintR = 0;
    const center2D: Vector2D = { x: selectedInfo.center.x, z: selectedInfo.center.z };
    for (const pt of selectedInfo.footprint) {
      const d = Math.hypot(pt.x - center2D.x, pt.z - center2D.z);
      if (d > maxFootprintR) maxFootprintR = d;
    }
    // Ensure we account for footprint distance cleanly
    const outerRadius = Math.max(
      meta.approachRadius,
      maxFootprintR + meta.approachRadius,
    );
    const innerRadius = Math.max(4, outerRadius - 3.5);

    const floorY = this.deps.getFloorY() + 2.5;
    const ringGeo = new THREE.RingGeometry(innerRadius, outerRadius, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.radiusRingMesh = new THREE.Mesh(ringGeo, ringMat);
    this.radiusRingMesh.position.set(center2D.x, floorY, center2D.z);
    this.radiusRingMesh.renderOrder = 3;
    this.radiusRingGroup.add(this.radiusRingMesh);

    // Subtle outer border line
    const segs = 64;
    const borderPts: THREE.Vector3[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      borderPts.push(
        new THREE.Vector3(
          center2D.x + Math.cos(a) * outerRadius,
          floorY + 0.5,
          center2D.z + Math.sin(a) * outerRadius,
        ),
      );
    }
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0xa7f3d0,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    this.radiusRingBorder = new THREE.LineLoop(borderGeo, borderMat);
    this.radiusRingBorder.renderOrder = 4;
    this.radiusRingGroup.add(this.radiusRingBorder);

    // Unused helper check to ensure center proximity calculation stays consistent
    void computeDistanceToFootprint2D;

    this.radiusRingGroup.visible = true;
  }

  private clearRadiusRing(): void {
    if (this.radiusRingMesh) {
      this.radiusRingGroup.remove(this.radiusRingMesh);
      this.radiusRingMesh.geometry.dispose();
      (this.radiusRingMesh.material as THREE.Material).dispose();
      this.radiusRingMesh = null;
    }
    if (this.radiusRingBorder) {
      this.radiusRingGroup.remove(this.radiusRingBorder);
      this.radiusRingBorder.geometry.dispose();
      (this.radiusRingBorder.material as THREE.Material).dispose();
      this.radiusRingBorder = null;
    }
  }

  private emitState(): void {
    const snap = this.getStateSnapshot();
    this.deps.onStateChange?.(snap);
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
