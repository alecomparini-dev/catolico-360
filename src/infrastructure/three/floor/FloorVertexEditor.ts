import * as THREE from 'three';
import { InsertFloorEdgeVertexUseCase } from '@application/use-cases/floor/InsertFloorEdgeVertexUseCase';
import { MoveFloorVertexUseCase } from '@application/use-cases/floor/MoveFloorVertexUseCase';
import { RemoveFloorPolygonUseCase } from '@application/use-cases/floor/RemoveFloorPolygonUseCase';
import { RemoveFloorVertexUseCase } from '@application/use-cases/floor/RemoveFloorVertexUseCase';
import type { FloorPolygon } from '@domain/entities/FloorPolygon';
import { computeFloorPolygonEdgeMidpoints } from '@domain/services/FloorPolygonEditorService';
import type { Vector3D } from '@domain/value-objects/Vector3D';

type HandleKind = 'polygon-vertex' | 'polygon-midpoint' | 'pending-vertex';

interface HandleUserData {
  readonly kind: HandleKind;
  readonly polygonIndex: number;
  readonly vertexIndex: number;
}

export interface SelectedFloorVertex {
  readonly polygonIndex: number;
  readonly vertexIndex: number;
}

interface ActiveDragState {
  readonly kind: 'polygon-vertex' | 'pending-vertex';
  readonly polygonIndex: number;
  readonly vertexIndex: number;
  readonly pointerId: number;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly insertedOnDown: boolean;
  hasMoved: boolean;
}

export interface FloorVertexEditorDependencies {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly domElement: HTMLElement;
  readonly getFloorPolygons: () => readonly (readonly THREE.Vector3[])[];
  readonly getPendingPoints: () => readonly THREE.Vector3[];
  readonly projectToFloorPlane: (ray: THREE.Ray) => THREE.Vector3 | null;
  readonly onPolygonsChanged: (polygons: FloorPolygon[], rebuildNavMesh: boolean) => void;
  readonly onPendingPointsChanged: (points: Vector3D[]) => void;
  readonly onClosePendingPolygon?: () => void;
  readonly onControlsEnabledChange: (enabled: boolean) => void;
  readonly onSelectionChange?: (selectedPolygonIndex: number, selectedVertex: SelectedFloorVertex | null) => void;
  readonly onFeedback?: (message: string) => void;
}

const DRAG_PIXEL_THRESHOLD = 4;
const HANDLE_Y_OFFSET = 1.6;
const MIN_HANDLE_SCALE = 2.4;
const MAX_HANDLE_SCALE = 14.0;
const DISTANCE_SCALE_FACTOR = 0.015;

function toDomainPolygons(polygons: readonly (readonly THREE.Vector3[])[]): FloorPolygon[] {
  return polygons.map((poly) => poly.map((p) => ({ x: p.x, y: p.y, z: p.z })));
}

function toDomainPoints(points: readonly THREE.Vector3[]): Vector3D[] {
  return points.map((p) => ({ x: p.x, y: p.y, z: p.z }));
}

export class FloorVertexEditor {
  private readonly deps: FloorVertexEditorDependencies;
  private readonly moveVertexUseCase = new MoveFloorVertexUseCase();
  private readonly insertEdgeVertexUseCase = new InsertFloorEdgeVertexUseCase();
  private readonly removeVertexUseCase = new RemoveFloorVertexUseCase();
  private readonly removePolygonUseCase = new RemoveFloorPolygonUseCase();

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
  private readonly vertexSelectedPolygonMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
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
    color: 0xff3b30,
    depthTest: false,
  });
  private readonly pendingVertexActiveMat = new THREE.MeshBasicMaterial({
    color: 0xff9500,
    depthTest: false,
  });
  private readonly midpointDefaultMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.78,
    depthTest: false,
  });
  private readonly midpointHoverMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 1.0,
    depthTest: false,
  });
  private readonly selectedPolygonOutlineMat = new THREE.LineBasicMaterial({
    color: 0xfacc15,
    depthTest: false,
  });

  private selectedPolygonOutline: THREE.Line | null = null;
  private active = false;
  private selectedPolygonIndex = -1;
  private selectedVertex: SelectedFloorVertex | null = null;
  private hoveredHandle: HandleUserData | null = null;
  private dragState: ActiveDragState | null = null;

  constructor(deps: FloorVertexEditorDependencies) {
    this.deps = deps;
    this.rootGroup.name = 'FloorVertexEditorRoot';
    this.rootGroup.visible = false;
    this.rootGroup.add(this.midpointGroup);
    this.rootGroup.add(this.vertexGroup);
    this.deps.scene.add(this.rootGroup);
  }

  setActive(isActive: boolean): void {
    if (this.active === isActive) return;
    this.active = isActive;
    this.rootGroup.visible = isActive;

    if (!isActive) {
      this.cancelActiveDrag();
      this.hoveredHandle = null;
      this.deps.domElement.style.cursor = '';
    } else {
      this.syncHandles();
    }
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

  getSelectedPolygonIndex(): number {
    return this.selectedPolygonIndex;
  }

  setSelectedPolygonIndex(index: number): void {
    const polygons = this.deps.getFloorPolygons();
    if (index < 0 || index >= polygons.length) {
      this.selectedPolygonIndex = polygons.length > 0 ? 0 : -1;
      this.selectedVertex = null;
    } else {
      this.selectedPolygonIndex = index;
      if (this.selectedVertex && this.selectedVertex.polygonIndex !== index) {
        this.selectedVertex = null;
      }
    }
    this.syncSelectedPolygonOutline();
    this.applyHandleVisualStates();
    this.deps.onSelectionChange?.(this.selectedPolygonIndex, this.selectedVertex);
  }

  removePolygon(polygonIndex: number): boolean {
    const polygons = toDomainPolygons(this.deps.getFloorPolygons());
    const result = this.removePolygonUseCase.execute({ polygons, polygonIndex });
    if (!result.ok) {
      this.deps.onFeedback?.(result.error.message);
      return false;
    }

    const nextCount = result.value.length;
    if (nextCount === 0) {
      this.selectedPolygonIndex = -1;
    } else {
      this.selectedPolygonIndex = Math.min(polygonIndex, nextCount - 1);
    }
    this.selectedVertex = null;
    this.hoveredHandle = null;

    this.deps.onPolygonsChanged(result.value, true);
    this.syncHandles();
    this.deps.onSelectionChange?.(this.selectedPolygonIndex, this.selectedVertex);
    return true;
  }

  syncHandles(): void {
    this.clearMeshGroup(this.vertexGroup);
    this.clearMeshGroup(this.midpointGroup);

    const polygons = this.deps.getFloorPolygons();
    const pendingPoints = this.deps.getPendingPoints();

    if (polygons.length === 0) {
      this.selectedPolygonIndex = -1;
      this.selectedVertex = null;
    } else {
      if (this.selectedPolygonIndex < 0 || this.selectedPolygonIndex >= polygons.length) {
        this.selectedPolygonIndex = polygons.length - 1;
      }
      if (
        this.selectedVertex &&
        (this.selectedVertex.polygonIndex >= polygons.length ||
          this.selectedVertex.vertexIndex >= polygons[this.selectedVertex.polygonIndex].length)
      ) {
        this.selectedVertex = null;
      }
    }

    for (let pIdx = 0; pIdx < polygons.length; pIdx++) {
      const poly = polygons[pIdx];
      for (let vIdx = 0; vIdx < poly.length; vIdx++) {
        const pt = poly[vIdx];
        const mesh = new THREE.Mesh(this.vertexGeometry, this.vertexDefaultMat);
        mesh.position.set(pt.x, pt.y + HANDLE_Y_OFFSET, pt.z);
        mesh.renderOrder = 7;
        mesh.userData = {
          kind: 'polygon-vertex',
          polygonIndex: pIdx,
          vertexIndex: vIdx,
        } satisfies HandleUserData;
        this.vertexGroup.add(mesh);
      }

      const midpoints = computeFloorPolygonEdgeMidpoints(
        poly.map((p) => ({ x: p.x, y: p.y, z: p.z })),
      );
      for (let eIdx = 0; eIdx < midpoints.length; eIdx++) {
        const mid = midpoints[eIdx];
        const mesh = new THREE.Mesh(this.midpointGeometry, this.midpointDefaultMat);
        mesh.position.set(mid.x, mid.y + HANDLE_Y_OFFSET, mid.z);
        mesh.renderOrder = 6;
        mesh.userData = {
          kind: 'polygon-midpoint',
          polygonIndex: pIdx,
          vertexIndex: eIdx,
        } satisfies HandleUserData;
        this.midpointGroup.add(mesh);
      }
    }

    for (let idx = 0; idx < pendingPoints.length; idx++) {
      const pt = pendingPoints[idx];
      const mesh = new THREE.Mesh(this.vertexGeometry, this.pendingVertexMat);
      mesh.position.set(pt.x, pt.y + HANDLE_Y_OFFSET, pt.z);
      mesh.renderOrder = 8;
      mesh.userData = {
        kind: 'pending-vertex',
        polygonIndex: -1,
        vertexIndex: idx,
      } satisfies HandleUserData;
      this.vertexGroup.add(mesh);
    }

    this.syncSelectedPolygonOutline();
    this.applyHandleVisualStates();
    this.updateHandleScales();
    this.deps.onSelectionChange?.(this.selectedPolygonIndex, this.selectedVertex);
  }

  updateHandleScales(): void {
    if (!this.active) return;

    const camPos = this.deps.camera.position;

    for (const child of this.vertexGroup.children) {
      const data = child.userData as HandleUserData;
      const dist = camPos.distanceTo(child.position);
      let scale = THREE.MathUtils.clamp(
        dist * DISTANCE_SCALE_FACTOR,
        MIN_HANDLE_SCALE,
        MAX_HANDLE_SCALE,
      );

      if (this.isHandleDragged(data) || this.isHandleHovered(data)) {
        scale *= 1.35;
      } else if (this.isHandleSelected(data)) {
        scale *= 1.2;
      }

      child.scale.setScalar(scale);
    }

    for (const child of this.midpointGroup.children) {
      const data = child.userData as HandleUserData;
      const dist = camPos.distanceTo(child.position);
      let scale = THREE.MathUtils.clamp(
        dist * DISTANCE_SCALE_FACTOR,
        MIN_HANDLE_SCALE,
        MAX_HANDLE_SCALE,
      );

      if (this.isHandleHovered(data)) {
        scale *= 1.2;
      }

      child.scale.setScalar(scale);
    }
  }

  handlePointerDown(event: PointerEvent): boolean {
    if (!this.active) return false;
    if (event.button !== 0 && event.pointerType === 'mouse') return false;

    const hit = this.raycastHandles(event);
    if (!hit) return false;

    if (hit.kind === 'polygon-vertex') {
      this.selectedPolygonIndex = hit.polygonIndex;
      this.selectedVertex = {
        polygonIndex: hit.polygonIndex,
        vertexIndex: hit.vertexIndex,
      };
      this.dragState = {
        kind: 'polygon-vertex',
        polygonIndex: hit.polygonIndex,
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
      this.syncSelectedPolygonOutline();
      this.applyHandleVisualStates();
      this.deps.onSelectionChange?.(this.selectedPolygonIndex, this.selectedVertex);
      return true;
    }

    if (hit.kind === 'pending-vertex') {
      this.dragState = {
        kind: 'pending-vertex',
        polygonIndex: -1,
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

    if (hit.kind === 'polygon-midpoint') {
      const polygons = toDomainPolygons(this.deps.getFloorPolygons());
      const result = this.insertEdgeVertexUseCase.execute({
        polygons,
        polygonIndex: hit.polygonIndex,
        edgeIndex: hit.vertexIndex,
      });

      if (!result.ok) {
        this.deps.onFeedback?.(result.error.message);
        return true;
      }

      const insertedIndex = result.value.insertedIndex;
      this.selectedPolygonIndex = hit.polygonIndex;
      this.selectedVertex = {
        polygonIndex: hit.polygonIndex,
        vertexIndex: insertedIndex,
      };
      this.deps.onPolygonsChanged(result.value.polygons, false);
      this.syncHandles();

      this.dragState = {
        kind: 'polygon-vertex',
        polygonIndex: hit.polygonIndex,
        vertexIndex: insertedIndex,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        insertedOnDown: true,
        hasMoved: false,
      };
      this.capturePointer(event.pointerId);
      this.deps.onControlsEnabledChange(false);
      this.deps.domElement.style.cursor = 'grabbing';
      this.applyHandleVisualStates();
      return true;
    }

    return false;
  }

  handlePointerMove(event: PointerEvent): boolean {
    if (!this.active) return false;

    if (this.dragState) {
      const dx = event.clientX - this.dragState.startClientX;
      const dy = event.clientY - this.dragState.startClientY;
      if (!this.dragState.hasMoved && Math.hypot(dx, dy) >= DRAG_PIXEL_THRESHOLD) {
        this.dragState.hasMoved = true;
      }

      if (!this.dragState.hasMoved) {
        return true;
      }

      this.updateRaycasterFromEvent(event);
      const target = this.deps.projectToFloorPlane(this.raycaster.ray);
      if (!target) return true;

      const newPos: Vector3D = { x: target.x, y: target.y, z: target.z };

      if (this.dragState.kind === 'polygon-vertex') {
        const polygons = toDomainPolygons(this.deps.getFloorPolygons());
        const result = this.moveVertexUseCase.executeOnPolygon({
          polygons,
          polygonIndex: this.dragState.polygonIndex,
          vertexIndex: this.dragState.vertexIndex,
          newPosition: newPos,
        });

        if (result.ok) {
          this.deps.onPolygonsChanged(result.value, false);
          this.updateHandlePositionsInPlace();
        }
      } else {
        const points = toDomainPoints(this.deps.getPendingPoints());
        const result = this.moveVertexUseCase.executeOnPending({
          points,
          pointIndex: this.dragState.vertexIndex,
          newPosition: newPos,
        });

        if (result.ok) {
          this.deps.onPendingPointsChanged(result.value);
          this.updateHandlePositionsInPlace();
        }
      }

      return true;
    }

    const hit = this.raycastHandles(event);
    const changed = !this.sameHandle(this.hoveredHandle, hit);
    this.hoveredHandle = hit;

    if (hit) {
      this.deps.domElement.style.cursor = hit.kind === 'polygon-midpoint' ? 'copy' : 'grab';
    } else if (changed) {
      this.deps.domElement.style.cursor = '';
    }

    if (changed) {
      this.applyHandleVisualStates();
      this.updateHandleScales();
    }

    return false;
  }

  handlePointerUp(event: PointerEvent): boolean {
    if (!this.dragState) return false;

    const finished = this.dragState;
    this.dragState = null;
    this.releasePointer(event.pointerId);
    this.deps.onControlsEnabledChange(true);
    this.deps.domElement.style.cursor = this.hoveredHandle ? 'grab' : '';

    if (finished.kind === 'polygon-vertex') {
      if (finished.hasMoved || finished.insertedOnDown) {
        const polygons = toDomainPolygons(this.deps.getFloorPolygons());
        this.deps.onPolygonsChanged(polygons, true);
        this.syncHandles();
      } else {
        this.applyHandleVisualStates();
      }
    } else if (finished.kind === 'pending-vertex') {
      if (!finished.hasMoved && finished.vertexIndex === 0 && this.deps.getPendingPoints().length >= 3) {
        this.deps.onClosePendingPolygon?.();
      } else {
        this.applyHandleVisualStates();
      }
    }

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

    if (hit.kind === 'polygon-vertex') {
      const polygons = toDomainPolygons(this.deps.getFloorPolygons());
      const result = this.removeVertexUseCase.executeOnPolygon({
        polygons,
        polygonIndex: hit.polygonIndex,
        vertexIndex: hit.vertexIndex,
      });

      if (!result.ok) {
        this.deps.onFeedback?.(result.error.message);
        return true;
      }

      this.selectedPolygonIndex = hit.polygonIndex;
      this.selectedVertex = null;
      this.hoveredHandle = null;
      this.deps.onPolygonsChanged(result.value, true);
      this.syncHandles();
      return true;
    }

    if (hit.kind === 'pending-vertex') {
      const points = toDomainPoints(this.deps.getPendingPoints());
      const result = this.removeVertexUseCase.executeOnPending({
        points,
        pointIndex: hit.vertexIndex,
      });

      if (result.ok) {
        this.hoveredHandle = null;
        this.deps.onPendingPointsChanged(result.value);
        this.syncHandles();
      }
      return true;
    }

    return false;
  }

  handleKeyDown(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (event.key !== 'Delete' && event.key !== 'Backspace') return false;
    if (!this.selectedVertex) return false;

    event.preventDefault();

    const polygons = toDomainPolygons(this.deps.getFloorPolygons());
    const result = this.removeVertexUseCase.executeOnPolygon({
      polygons,
      polygonIndex: this.selectedVertex.polygonIndex,
      vertexIndex: this.selectedVertex.vertexIndex,
    });

    if (!result.ok) {
      this.deps.onFeedback?.(result.error.message);
      return true;
    }

    this.selectedVertex = null;
    this.hoveredHandle = null;
    this.deps.onPolygonsChanged(result.value, true);
    this.syncHandles();
    return true;
  }

  dispose(): void {
    this.cancelActiveDrag();
    this.clearMeshGroup(this.vertexGroup);
    this.clearMeshGroup(this.midpointGroup);
    this.disposeSelectedPolygonOutline();
    this.deps.scene.remove(this.rootGroup);
    this.vertexGeometry.dispose();
    this.midpointGeometry.dispose();
    this.vertexDefaultMat.dispose();
    this.vertexSelectedPolygonMat.dispose();
    this.vertexSelectedMat.dispose();
    this.vertexDraggingMat.dispose();
    this.pendingVertexMat.dispose();
    this.pendingVertexActiveMat.dispose();
    this.midpointDefaultMat.dispose();
    this.midpointHoverMat.dispose();
    this.selectedPolygonOutlineMat.dispose();
  }

  private updateHandlePositionsInPlace(): void {
    const polygons = this.deps.getFloorPolygons();
    const pendingPoints = this.deps.getPendingPoints();

    for (const child of this.vertexGroup.children) {
      const data = child.userData as HandleUserData;
      if (data.kind === 'polygon-vertex') {
        const pt = polygons[data.polygonIndex]?.[data.vertexIndex];
        if (pt) {
          child.position.set(pt.x, pt.y + HANDLE_Y_OFFSET, pt.z);
        }
      } else if (data.kind === 'pending-vertex') {
        const pt = pendingPoints[data.vertexIndex];
        if (pt) {
          child.position.set(pt.x, pt.y + HANDLE_Y_OFFSET, pt.z);
        }
      }
    }

    for (const child of this.midpointGroup.children) {
      const data = child.userData as HandleUserData;
      const poly = polygons[data.polygonIndex];
      if (!poly || poly.length < 2) continue;
      const a = poly[data.vertexIndex];
      const b = poly[(data.vertexIndex + 1) % poly.length];
      if (a && b) {
        child.position.set(
          (a.x + b.x) * 0.5,
          (a.y + b.y) * 0.5 + HANDLE_Y_OFFSET,
          (a.z + b.z) * 0.5,
        );
      }
    }

    this.syncSelectedPolygonOutline();
    this.updateHandleScales();
  }

  private syncSelectedPolygonOutline(): void {
    this.disposeSelectedPolygonOutline();

    const polygons = this.deps.getFloorPolygons();
    const poly = polygons[this.selectedPolygonIndex];
    if (!poly || poly.length < 2) return;

    const pts = [
      ...poly.map((p) => new THREE.Vector3(p.x, p.y + HANDLE_Y_OFFSET * 0.5, p.z)),
      new THREE.Vector3(poly[0].x, poly[0].y + HANDLE_Y_OFFSET * 0.5, poly[0].z),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    this.selectedPolygonOutline = new THREE.Line(geo, this.selectedPolygonOutlineMat);
    this.selectedPolygonOutline.renderOrder = 5;
    this.rootGroup.add(this.selectedPolygonOutline);
  }

  private disposeSelectedPolygonOutline(): void {
    if (!this.selectedPolygonOutline) return;
    this.rootGroup.remove(this.selectedPolygonOutline);
    this.selectedPolygonOutline.geometry.dispose();
    this.selectedPolygonOutline = null;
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
      } else if (data.polygonIndex === this.selectedPolygonIndex) {
        mesh.material = this.vertexSelectedPolygonMat;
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
      this.dragState.polygonIndex === data.polygonIndex &&
      this.dragState.vertexIndex === data.vertexIndex
    );
  }

  private isHandleSelected(data: HandleUserData): boolean {
    if (!this.selectedVertex || data.kind !== 'polygon-vertex') return false;
    return (
      this.selectedVertex.polygonIndex === data.polygonIndex &&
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
      a.polygonIndex === b.polygonIndex &&
      a.vertexIndex === b.vertexIndex
    );
  }
}
