import * as THREE from 'three';
import { InsertReflectionEdgeVertexUseCase } from '@application/use-cases/mirror/InsertReflectionEdgeVertexUseCase';
import { MoveReflectionVertexUseCase } from '@application/use-cases/mirror/MoveReflectionVertexUseCase';
import { RemoveReflectionUseCase } from '@application/use-cases/mirror/RemoveReflectionUseCase';
import { RemoveReflectionVertexUseCase } from '@application/use-cases/mirror/RemoveReflectionVertexUseCase';
import type { MirrorConfig } from '@domain/entities/Mirror';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import { computeReflectionPlaneProjection } from '@infrastructure/three/mirror/reflectionGeometry';

type HandleKind = 'reflection-vertex' | 'reflection-midpoint' | 'pending-vertex';

interface HandleUserData {
  readonly kind: HandleKind;
  readonly reflectionIndex: number;
  readonly vertexIndex: number;
}

export interface SelectedReflectionVertex {
  readonly reflectionIndex: number;
  readonly vertexIndex: number;
}

interface ActiveDragState {
  readonly kind: 'reflection-vertex' | 'pending-vertex';
  readonly reflectionIndex: number;
  readonly vertexIndex: number;
  readonly pointerId: number;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly insertedOnDown: boolean;
  hasMoved: boolean;
}

export interface ReflectionVertexEditorDependencies {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly domElement: HTMLElement;
  readonly markerRadius: number;
  readonly getReflections: () => readonly MirrorConfig[];
  readonly getPendingDirs: () => readonly THREE.Vector3[];
  readonly projectRayToDirection: (ray: THREE.Ray) => THREE.Vector3 | null;
  readonly onReflectionsChanged: (reflections: MirrorConfig[], isDragging?: boolean) => void;
  readonly onPendingDirsChanged: (dirs: Vector3D[]) => void;
  readonly onClosePendingReflection?: () => void;
  readonly onControlsEnabledChange: (enabled: boolean) => void;
  readonly onSelectionChange?: (
    selectedReflectionIndex: number,
    selectedVertex: SelectedReflectionVertex | null,
  ) => void;
  readonly onFeedback?: (message: string) => void;
}

const DRAG_PIXEL_THRESHOLD = 4;
const MIN_HANDLE_SCALE = 2.0;
const MAX_HANDLE_SCALE = 12.0;
const DISTANCE_SCALE_FACTOR = 0.014;

function toDomainDirs(dirs: readonly THREE.Vector3[]): Vector3D[] {
  return dirs.map((d) => ({ x: d.x, y: d.y, z: d.z }));
}

function isEditableElementFocused(): boolean {
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
}

export class ReflectionVertexEditor {
  private readonly deps: ReflectionVertexEditorDependencies;
  private readonly moveVertexUseCase = new MoveReflectionVertexUseCase();
  private readonly insertEdgeVertexUseCase = new InsertReflectionEdgeVertexUseCase();
  private readonly removeVertexUseCase = new RemoveReflectionVertexUseCase();
  private readonly removeReflectionUseCase = new RemoveReflectionUseCase();

  private readonly rootGroup = new THREE.Group();
  private readonly vertexGroup = new THREE.Group();
  private readonly midpointGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private readonly vertexGeometry = new THREE.SphereGeometry(1, 16, 16);
  private readonly midpointGeometry = new THREE.SphereGeometry(0.72, 12, 12);

  private readonly vertexDefaultMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    depthTest: false,
  });
  private readonly vertexSelectedReflectionMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    depthTest: false,
  });
  private readonly vertexSelectedMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    depthTest: false,
  });
  private readonly vertexDraggingMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    depthTest: false,
  });
  private readonly pendingVertexMat = new THREE.MeshBasicMaterial({
    color: 0xff6b00,
    depthTest: false,
  });
  private readonly pendingVertexActiveMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    depthTest: false,
  });
  private readonly midpointDefaultMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.82,
    depthTest: false,
  });
  private readonly midpointHoverMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 1.0,
    depthTest: false,
  });
  private readonly selectedOutlineMat = new THREE.LineBasicMaterial({
    color: 0xfacc15,
    depthTest: false,
  });

  private selectedOutline: THREE.Line | null = null;
  private active = false;
  private selectedReflectionIndex = -1;
  private selectedVertex: SelectedReflectionVertex | null = null;
  private hoveredHandle: HandleUserData | null = null;
  private dragState: ActiveDragState | null = null;

  constructor(deps: ReflectionVertexEditorDependencies) {
    this.deps = deps;
    this.rootGroup.name = 'ReflectionVertexEditorRoot';
    this.rootGroup.visible = false;
    this.rootGroup.add(this.vertexGroup);
    this.rootGroup.add(this.midpointGroup);
    this.deps.scene.add(this.rootGroup);
  }

  getRootGroup(): THREE.Group {
    return this.rootGroup;
  }

  isActive(): boolean {
    return this.active;
  }

  isDragging(): boolean {
    return this.dragState !== null;
  }

  setActive(nextActive: boolean): void {
    if (this.active === nextActive) return;
    this.active = nextActive;
    this.rootGroup.visible = nextActive;

    if (!nextActive) {
      this.cancelActiveDrag();
      this.hoveredHandle = null;
      this.deps.domElement.style.cursor = '';
      return;
    }

    this.syncHandles();
  }

  getSelectedReflectionIndex(): number {
    return this.selectedReflectionIndex;
  }

  getSelectedVertex(): SelectedReflectionVertex | null {
    return this.selectedVertex;
  }

  setSelectedReflectionIndex(index: number): void {
    const reflections = this.deps.getReflections();
    const clamped =
      reflections.length === 0
        ? -1
        : Math.max(0, Math.min(index, reflections.length - 1));

    if (clamped !== this.selectedReflectionIndex) {
      this.selectedReflectionIndex = clamped;
      if (this.selectedVertex && this.selectedVertex.reflectionIndex !== clamped) {
        this.selectedVertex = null;
      }
      this.syncHandles();
      this.deps.onSelectionChange?.(this.selectedReflectionIndex, this.selectedVertex);
    }
  }

  removeReflection(reflectionIndex: number): boolean {
    const reflections = this.deps.getReflections();
    const result = this.removeReflectionUseCase.execute({
      reflections,
      reflectionIndex,
    });

    if (!result.ok) {
      this.deps.onFeedback?.(result.error.message);
      return false;
    }

    this.selectedVertex = null;
    if (result.value.length === 0) {
      this.selectedReflectionIndex = -1;
    } else if (this.selectedReflectionIndex >= result.value.length) {
      this.selectedReflectionIndex = result.value.length - 1;
    }

    this.deps.onReflectionsChanged(result.value);
    this.syncHandles();
    this.deps.onSelectionChange?.(this.selectedReflectionIndex, this.selectedVertex);
    this.deps.onFeedback?.(`Reflexo ${reflectionIndex + 1} removido.`);
    return true;
  }

  syncHandles(): void {
    const reflections = this.deps.getReflections();
    const pendingDirs = this.deps.getPendingDirs();

    if (reflections.length === 0) {
      this.selectedReflectionIndex = -1;
      this.selectedVertex = null;
    } else if (
      this.selectedReflectionIndex < 0 ||
      this.selectedReflectionIndex >= reflections.length
    ) {
      this.selectedReflectionIndex = reflections.length - 1;
    }

    if (this.selectedVertex) {
      const ref = reflections[this.selectedVertex.reflectionIndex];
      if (!ref || this.selectedVertex.vertexIndex >= ref.dirs.length) {
        this.selectedVertex = null;
      }
    }

    this.clearMeshGroup(this.vertexGroup);
    this.clearMeshGroup(this.midpointGroup);
    this.disposeSelectedOutline();

    if (!this.active) {
      return;
    }

    for (let refIdx = 0; refIdx < reflections.length; refIdx++) {
      const reflection = reflections[refIdx];
      const projection = computeReflectionPlaneProjection(reflection);
      if (!projection) continue;

      const { worldPoints } = projection;
      for (let vertIdx = 0; vertIdx < worldPoints.length; vertIdx++) {
        const pt = worldPoints[vertIdx];
        const handle = new THREE.Mesh(this.vertexGeometry, this.vertexDefaultMat);
        handle.position.copy(pt);
        handle.renderOrder = 6;
        handle.userData = {
          kind: 'reflection-vertex',
          reflectionIndex: refIdx,
          vertexIndex: vertIdx,
        } satisfies HandleUserData;
        this.vertexGroup.add(handle);
      }

      if (refIdx === this.selectedReflectionIndex && worldPoints.length >= 3) {
        for (let edgeIdx = 0; edgeIdx < worldPoints.length; edgeIdx++) {
          const a = worldPoints[edgeIdx];
          const b = worldPoints[(edgeIdx + 1) % worldPoints.length];
          const mid = new THREE.Mesh(this.midpointGeometry, this.midpointDefaultMat);
          mid.position.set(
            (a.x + b.x) * 0.5,
            (a.y + b.y) * 0.5,
            (a.z + b.z) * 0.5,
          );
          mid.renderOrder = 6;
          mid.userData = {
            kind: 'reflection-midpoint',
            reflectionIndex: refIdx,
            vertexIndex: edgeIdx,
          } satisfies HandleUserData;
          this.midpointGroup.add(mid);
        }

        const outlinePts = [...worldPoints, worldPoints[0]];
        const geo = new THREE.BufferGeometry().setFromPoints(outlinePts);
        this.selectedOutline = new THREE.Line(geo, this.selectedOutlineMat);
        this.selectedOutline.renderOrder = 5;
        this.rootGroup.add(this.selectedOutline);
      }
    }

    for (let pendingIdx = 0; pendingIdx < pendingDirs.length; pendingIdx++) {
      const dir = pendingDirs[pendingIdx];
      const handle = new THREE.Mesh(this.vertexGeometry, this.pendingVertexMat);
      handle.position.copy(dir).multiplyScalar(this.deps.markerRadius);
      handle.renderOrder = 7;
      handle.userData = {
        kind: 'pending-vertex',
        reflectionIndex: -1,
        vertexIndex: pendingIdx,
      } satisfies HandleUserData;
      this.vertexGroup.add(handle);
    }

    this.applyHandleVisualStates();
    this.updateHandleScales();
  }

  updateHandleScales(): void {
    if (!this.active) return;

    const camPos = this.deps.camera.position;
    const scaleFor = (obj: THREE.Object3D, multiplier = 1): void => {
      const dist = camPos.distanceTo(obj.position);
      const radius =
        THREE.MathUtils.clamp(
          dist * DISTANCE_SCALE_FACTOR,
          MIN_HANDLE_SCALE,
          MAX_HANDLE_SCALE,
        ) * multiplier;
      obj.scale.setScalar(radius);
    };

    for (const child of this.vertexGroup.children) {
      const data = child.userData as HandleUserData;
      const isEmphasized =
        this.isHandleSelected(data) ||
        this.isHandleDragged(data) ||
        this.isHandleHovered(data);
      scaleFor(child, isEmphasized ? 1.25 : 1.0);
    }

    for (const child of this.midpointGroup.children) {
      const data = child.userData as HandleUserData;
      const isHovered = this.isHandleHovered(data);
      scaleFor(child, isHovered ? 1.2 : 0.9);
    }
  }

  handlePointerDown(event: PointerEvent): boolean {
    if (!this.active) return false;
    if (event.button !== 0 && event.pointerType === 'mouse') return false;

    const hit = this.raycastHandles(event);
    if (!hit) return false;

    if (hit.kind === 'reflection-midpoint') {
      const reflections = this.deps.getReflections();
      this.updateRaycasterFromEvent(event);
      const hitDir = this.deps.projectRayToDirection(this.raycaster.ray);
      const insertResult = this.insertEdgeVertexUseCase.execute({
        reflections,
        reflectionIndex: hit.reflectionIndex,
        edgeIndex: hit.vertexIndex,
        dir: hitDir ? { x: hitDir.x, y: hitDir.y, z: hitDir.z } : undefined,
      });

      if (!insertResult.ok) {
        this.deps.onFeedback?.(insertResult.error.message);
        return true;
      }

      this.selectedReflectionIndex = hit.reflectionIndex;
      this.selectedVertex = {
        reflectionIndex: hit.reflectionIndex,
        vertexIndex: insertResult.value.insertedIndex,
      };
      this.deps.onReflectionsChanged(insertResult.value.reflections);
      this.syncHandles();

      this.dragState = {
        kind: 'reflection-vertex',
        reflectionIndex: hit.reflectionIndex,
        vertexIndex: insertResult.value.insertedIndex,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        insertedOnDown: true,
        hasMoved: false,
      };
      this.capturePointer(event.pointerId);
      this.deps.onControlsEnabledChange(false);
      this.deps.domElement.style.cursor = 'grabbing';
      this.deps.onSelectionChange?.(this.selectedReflectionIndex, this.selectedVertex);
      this.deps.onFeedback?.(
        'Ponto inserido na borda do reflexo. Arraste para ajustar a posição.',
      );
      return true;
    }

    if (hit.kind === 'reflection-vertex') {
      this.selectedReflectionIndex = hit.reflectionIndex;
      this.selectedVertex = {
        reflectionIndex: hit.reflectionIndex,
        vertexIndex: hit.vertexIndex,
      };
      this.dragState = {
        kind: 'reflection-vertex',
        reflectionIndex: hit.reflectionIndex,
        vertexIndex: hit.vertexIndex,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        insertedOnDown: false,
        hasMoved: false,
      };
      this.capturePointer(event.pointerId);
      this.deps.onControlsEnabledChange(false);
      this.deps.domElement.style.cursor = 'grabbing';
      this.syncHandles();
      this.deps.onSelectionChange?.(this.selectedReflectionIndex, this.selectedVertex);
      return true;
    }

    // Pending reflection vertex
    this.dragState = {
      kind: 'pending-vertex',
      reflectionIndex: -1,
      vertexIndex: hit.vertexIndex,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      insertedOnDown: false,
      hasMoved: false,
    };
    this.capturePointer(event.pointerId);
    this.deps.onControlsEnabledChange(false);
    this.deps.domElement.style.cursor = 'grabbing';
    this.applyHandleVisualStates();
    return true;
  }

  handlePointerMove(event: PointerEvent): boolean {
    if (!this.active) return false;

    if (this.dragState) {
      if (event.pointerId !== this.dragState.pointerId) return true;

      const dx = event.clientX - this.dragState.startClientX;
      const dy = event.clientY - this.dragState.startClientY;
      if (!this.dragState.hasMoved && Math.hypot(dx, dy) >= DRAG_PIXEL_THRESHOLD) {
        this.dragState.hasMoved = true;
      }

      if (!this.dragState.hasMoved && !this.dragState.insertedOnDown) {
        return true;
      }

      this.updateRaycasterFromEvent(event);
      const hitDir = this.deps.projectRayToDirection(this.raycaster.ray);
      if (!hitDir) return true;

      const nextDir: Vector3D = { x: hitDir.x, y: hitDir.y, z: hitDir.z };

      if (this.dragState.kind === 'reflection-vertex') {
        const result = this.moveVertexUseCase.executeOnReflection({
          reflections: this.deps.getReflections(),
          reflectionIndex: this.dragState.reflectionIndex,
          vertexIndex: this.dragState.vertexIndex,
          newDir: nextDir,
        });
        if (result.ok) {
          this.deps.onReflectionsChanged(result.value, true);
          this.updateHandlePositionsInPlace();
        }
      } else {
        const result = this.moveVertexUseCase.executeOnPending({
          dirs: toDomainDirs(this.deps.getPendingDirs()),
          dirIndex: this.dragState.vertexIndex,
          newDir: nextDir,
        });
        if (result.ok) {
          this.deps.onPendingDirsChanged(result.value);
          this.updateHandlePositionsInPlace();
        }
      }

      return true;
    }

    const hit = this.raycastHandles(event);
    if (!this.sameHandle(hit, this.hoveredHandle)) {
      this.hoveredHandle = hit;
      this.applyHandleVisualStates();
      this.updateHandleScales();
      if (hit) {
        this.deps.domElement.style.cursor =
          hit.kind === 'reflection-midpoint' ? 'copy' : 'grab';
      } else {
        this.deps.domElement.style.cursor = '';
      }
    }

    return false;
  }

  handlePointerUp(event: PointerEvent): boolean {
    if (!this.dragState) return false;
    if (event.pointerId !== this.dragState.pointerId) return false;

    const finished = this.dragState;
    this.dragState = null;
    this.releasePointer(event.pointerId);
    this.deps.onControlsEnabledChange(true);
    this.deps.domElement.style.cursor = '';

    if (
      finished.kind === 'pending-vertex' &&
      !finished.hasMoved &&
      finished.vertexIndex === 0 &&
      this.deps.getPendingDirs().length >= 3
    ) {
      this.deps.onClosePendingReflection?.();
      this.syncHandles();
      return true;
    }

    this.syncHandles();
    return true;
  }

  handlePointerCancel(): void {
    this.cancelActiveDrag();
  }

  handleContextMenu(event: MouseEvent): boolean {
    if (!this.active) return false;

    const hit = this.raycastVertexHandlesOnly(event);
    if (!hit) return false;

    event.preventDefault();

    if (hit.kind === 'reflection-vertex') {
      const result = this.removeVertexUseCase.executeOnReflection({
        reflections: this.deps.getReflections(),
        reflectionIndex: hit.reflectionIndex,
        vertexIndex: hit.vertexIndex,
      });

      if (!result.ok) {
        this.deps.onFeedback?.(result.error.message);
        return true;
      }

      this.selectedReflectionIndex = hit.reflectionIndex;
      this.selectedVertex = null;
      this.deps.onReflectionsChanged(result.value);
      this.syncHandles();
      this.deps.onSelectionChange?.(this.selectedReflectionIndex, this.selectedVertex);
      this.deps.onFeedback?.('Ponto removido do reflexo.');
      return true;
    }

    if (hit.kind === 'pending-vertex') {
      const result = this.removeVertexUseCase.executeOnPending({
        dirs: toDomainDirs(this.deps.getPendingDirs()),
        dirIndex: hit.vertexIndex,
      });
      if (result.ok) {
        this.deps.onPendingDirsChanged(result.value);
        this.syncHandles();
        this.deps.onFeedback?.('Ponto pendente do reflexo removido.');
      }
      return true;
    }

    return false;
  }

  handleKeyDown(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (isEditableElementFocused()) return false;

    if (event.code === 'Escape') {
      if (this.dragState) {
        this.cancelActiveDrag();
        return true;
      }
      if (this.selectedVertex) {
        this.selectedVertex = null;
        this.applyHandleVisualStates();
        this.deps.onSelectionChange?.(this.selectedReflectionIndex, null);
        return true;
      }
      return false;
    }

    if (
      (event.code === 'Delete' || event.code === 'Backspace') &&
      this.selectedVertex
    ) {
      event.preventDefault();
      const { reflectionIndex, vertexIndex } = this.selectedVertex;
      const result = this.removeVertexUseCase.executeOnReflection({
        reflections: this.deps.getReflections(),
        reflectionIndex,
        vertexIndex,
      });

      if (!result.ok) {
        this.deps.onFeedback?.(result.error.message);
        return true;
      }

      this.selectedVertex = null;
      this.deps.onReflectionsChanged(result.value);
      this.syncHandles();
      this.deps.onSelectionChange?.(this.selectedReflectionIndex, null);
      this.deps.onFeedback?.('Ponto removido do reflexo.');
      return true;
    }

    return false;
  }

  dispose(): void {
    this.cancelActiveDrag();
    this.clearMeshGroup(this.vertexGroup);
    this.clearMeshGroup(this.midpointGroup);
    this.disposeSelectedOutline();
    this.deps.scene.remove(this.rootGroup);
    this.vertexGeometry.dispose();
    this.midpointGeometry.dispose();
    this.vertexDefaultMat.dispose();
    this.vertexSelectedReflectionMat.dispose();
    this.vertexSelectedMat.dispose();
    this.vertexDraggingMat.dispose();
    this.pendingVertexMat.dispose();
    this.pendingVertexActiveMat.dispose();
    this.midpointDefaultMat.dispose();
    this.midpointHoverMat.dispose();
    this.selectedOutlineMat.dispose();
  }

  private updateHandlePositionsInPlace(): void {
    const reflections = this.deps.getReflections();
    const pendingDirs = this.deps.getPendingDirs();
    const projections = reflections.map((r) => computeReflectionPlaneProjection(r));

    for (const child of this.vertexGroup.children) {
      const data = child.userData as HandleUserData;
      if (data.kind === 'reflection-vertex') {
        const pt = projections[data.reflectionIndex]?.worldPoints[data.vertexIndex];
        if (pt) {
          child.position.copy(pt);
        }
      } else if (data.kind === 'pending-vertex') {
        const dir = pendingDirs[data.vertexIndex];
        if (dir) {
          child.position.copy(dir).multiplyScalar(this.deps.markerRadius);
        }
      }
    }

    for (const child of this.midpointGroup.children) {
      const data = child.userData as HandleUserData;
      const worldPoints = projections[data.reflectionIndex]?.worldPoints;
      if (!worldPoints || worldPoints.length < 2) continue;
      const a = worldPoints[data.vertexIndex];
      const b = worldPoints[(data.vertexIndex + 1) % worldPoints.length];
      if (a && b) {
        child.position.set(
          (a.x + b.x) * 0.5,
          (a.y + b.y) * 0.5,
          (a.z + b.z) * 0.5,
        );
      }
    }

    this.disposeSelectedOutline();
    const selectedProj = projections[this.selectedReflectionIndex];
    if (selectedProj && selectedProj.worldPoints.length >= 2) {
      const outlinePts = [...selectedProj.worldPoints, selectedProj.worldPoints[0]];
      const geo = new THREE.BufferGeometry().setFromPoints(outlinePts);
      this.selectedOutline = new THREE.Line(geo, this.selectedOutlineMat);
      this.selectedOutline.renderOrder = 5;
      this.rootGroup.add(this.selectedOutline);
    }

    this.updateHandleScales();
  }

  private disposeSelectedOutline(): void {
    if (!this.selectedOutline) return;
    this.rootGroup.remove(this.selectedOutline);
    this.selectedOutline.geometry.dispose();
    this.selectedOutline = null;
  }

  private applyHandleVisualStates(): void {
    for (const child of this.vertexGroup.children) {
      const mesh = child as THREE.Mesh;
      const data = mesh.userData as HandleUserData;

      if (data.kind === 'pending-vertex') {
        mesh.material =
          this.isHandleDragged(data) || this.isHandleHovered(data)
            ? this.pendingVertexActiveMat
            : this.pendingVertexMat;
        continue;
      }

      if (this.isHandleDragged(data)) {
        mesh.material = this.vertexDraggingMat;
      } else if (this.isHandleSelected(data) || this.isHandleHovered(data)) {
        mesh.material = this.vertexSelectedMat;
      } else if (data.reflectionIndex === this.selectedReflectionIndex) {
        mesh.material = this.vertexSelectedReflectionMat;
      } else {
        mesh.material = this.vertexDefaultMat;
      }
    }

    for (const child of this.midpointGroup.children) {
      const mesh = child as THREE.Mesh;
      const data = mesh.userData as HandleUserData;
      mesh.material = this.isHandleHovered(data)
        ? this.midpointHoverMat
        : this.midpointDefaultMat;
    }
  }

  private updateRaycasterFromEvent(event: MouseEvent): void {
    const rect = this.deps.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.deps.camera);
  }

  private raycastHandles(event: MouseEvent): HandleUserData | null {
    const vertexHit = this.raycastVertexHandlesOnly(event);
    if (vertexHit) return vertexHit;

    const midHits = this.raycaster.intersectObjects(this.midpointGroup.children, false);
    if (midHits.length > 0) {
      return midHits[0].object.userData as HandleUserData;
    }

    return null;
  }

  private raycastVertexHandlesOnly(event: MouseEvent): HandleUserData | null {
    this.updateRaycasterFromEvent(event);
    const vertexHits = this.raycaster.intersectObjects(this.vertexGroup.children, false);
    if (vertexHits.length > 0) {
      return vertexHits[0].object.userData as HandleUserData;
    }
    return null;
  }

  private cancelActiveDrag(): void {
    if (!this.dragState) return;
    const pointerId = this.dragState.pointerId;
    this.dragState = null;
    this.releasePointer(pointerId);
    this.deps.onControlsEnabledChange(true);
    this.deps.domElement.style.cursor = '';
    this.applyHandleVisualStates();
  }

  private capturePointer(pointerId: number): void {
    try {
      this.deps.domElement.setPointerCapture(pointerId);
    } catch {
      // Synthetic or unsupported pointer capture
    }
  }

  private releasePointer(pointerId: number): void {
    try {
      if (this.deps.domElement.hasPointerCapture(pointerId)) {
        this.deps.domElement.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore if already released
    }
  }

  private clearMeshGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      group.remove(group.children[group.children.length - 1]);
    }
  }

  private isHandleDragged(data: HandleUserData): boolean {
    if (!this.dragState) return false;
    return (
      this.dragState.kind === data.kind &&
      this.dragState.reflectionIndex === data.reflectionIndex &&
      this.dragState.vertexIndex === data.vertexIndex
    );
  }

  private isHandleSelected(data: HandleUserData): boolean {
    if (!this.selectedVertex || data.kind !== 'reflection-vertex') return false;
    return (
      this.selectedVertex.reflectionIndex === data.reflectionIndex &&
      this.selectedVertex.vertexIndex === data.vertexIndex
    );
  }

  private isHandleHovered(data: HandleUserData): boolean {
    return this.sameHandle(this.hoveredHandle, data);
  }

  private sameHandle(a: HandleUserData | null, b: HandleUserData | null): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    return (
      a.kind === b.kind &&
      a.reflectionIndex === b.reflectionIndex &&
      a.vertexIndex === b.vertexIndex
    );
  }
}
