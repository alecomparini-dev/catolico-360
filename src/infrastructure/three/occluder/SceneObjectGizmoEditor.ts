import * as THREE from 'three';
import { TransformControls, type TransformControlsMode } from 'three/addons/controls/TransformControls.js';
import type { FaceAxis, FaceSign, SceneObjectConfig } from '@domain/entities/OccluderBlock';
import {
  computeFourPointBaseMetrics,
  computeSilhouettePlaneFrame,
  projectRayToSilhouettePlane,
} from '@domain/services/SceneObjectEditorService';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import type { Vector3D } from '@domain/value-objects/Vector3D';
import { isSilhouettePhotoLocked } from '@infrastructure/three/occluder/SceneObjectGeometryBuilder';

export type ObjectEditToolMode = 'translate' | 'rotate' | 'scale' | 'handles';
export type GizmoSpaceMode = 'local' | 'world';

type CustomHandleKind =
  | 'face'
  | 'floor-vertex'
  | 'floor-midpoint'
  | 'silhouette-vertex'
  | 'silhouette-midpoint'
  | 'silhouette-anchor'
  | 'silhouette-quad-anchor';

interface CustomHandleData {
  readonly kind: CustomHandleKind;
  readonly axis?: FaceAxis;
  readonly sign?: FaceSign;
  readonly vertexIndex?: number;
  readonly edgeIndex?: number;
  readonly holeIndex?: number;
  readonly anchorWhich?: 'A' | 'B';
  readonly anchorIndex?: number;
}

interface ActiveCustomDrag {
  readonly data: CustomHandleData;
  readonly pointerId: number;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly axisOriginWorld: THREE.Vector3;
  readonly axisDirWorld: THREE.Vector3;
  readonly dragPlane: THREE.Plane;
  lastAxisProj: number;
  hasMoved: boolean;
  readonly insertedOnDown: boolean;
  vertexIndex: number;
}

export interface SceneObjectGizmoEditorDeps {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly domElement: HTMLElement;
  readonly getSelectedObject: () => { index: number; object: SceneObjectConfig; mesh: THREE.Mesh } | null;
  readonly getFloorY: () => number;
  readonly projectRayToFloor: (ray: THREE.Ray) => THREE.Vector3 | null;
  readonly projectRayToDirection: (ray: THREE.Ray) => THREE.Vector3 | null;
  readonly onOrbitControlsEnabledChange: (enabled: boolean) => void;
  readonly onGizmoTransformChange: (
    objectIndex: number,
    nextTransform: {
      position: Vector3D;
      rotation: { yaw: number; pitch: number; roll: number };
      scale: Vector3D;
    },
    isDragging: boolean,
  ) => void;
  readonly onFaceResize: (
    objectIndex: number,
    axis: FaceAxis,
    sign: FaceSign,
    deltaWorld: number,
    isDragging: boolean,
  ) => void;
  readonly onMoveFloorVertex: (
    objectIndex: number,
    vertexIndex: number,
    nextLocalPoint: Vector2D,
    isDragging: boolean,
  ) => void;
  readonly onInsertFloorEdgeVertex: (
    objectIndex: number,
    edgeIndex: number,
    newLocalPoint: Vector2D,
  ) => number | null;
  readonly onRemoveFloorVertex: (objectIndex: number, vertexIndex: number) => void;
  readonly onMoveSilhouetteVertex: (
    objectIndex: number,
    vertexIndex: number,
    nextDir: Vector3D,
    holeIndex: number,
    isDragging: boolean,
  ) => void;
  readonly onInsertSilhouetteEdgeVertex: (
    objectIndex: number,
    edgeIndex: number,
    newDir: Vector3D,
    holeIndex: number,
  ) => number | null;
  readonly onRemoveSilhouetteVertex: (
    objectIndex: number,
    vertexIndex: number,
    holeIndex: number,
  ) => void;
  readonly onMoveSilhouetteAnchor: (
    objectIndex: number,
    which: 'A' | 'B',
    nextPoint: Vector3D,
    isDragging: boolean,
  ) => void;
  readonly onMoveSilhouetteAnchorPoint: (
    objectIndex: number,
    pointIndex: number,
    nextPoint: Vector3D,
    isDragging: boolean,
  ) => void;
  readonly onDragFinished?: () => void;
}

const RAD_TO_DEG = 180 / Math.PI;
const DRAG_PIXEL_THRESHOLD = 3;

function round(v: number, decimals = 3): number {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

export class SceneObjectGizmoEditor {
  private readonly deps: SceneObjectGizmoEditorDeps;
  private readonly transformControls: TransformControls;
  private readonly transformHelper: THREE.Object3D;

  private readonly handlesGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private readonly faceGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
  private readonly vertexGeo = new THREE.SphereGeometry(1.0, 14, 14);
  private readonly midpointGeo = new THREE.SphereGeometry(0.72, 12, 12);
  private readonly anchorGeo = new THREE.OctahedronGeometry(1.45, 0);

  private readonly faceMatX = new THREE.MeshBasicMaterial({ color: 0xf87171, depthTest: false });
  private readonly faceMatY = new THREE.MeshBasicMaterial({ color: 0x4ade80, depthTest: false });
  private readonly faceMatZ = new THREE.MeshBasicMaterial({ color: 0x60a5fa, depthTest: false });
  private readonly vertexMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false });
  private readonly holeVertexMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, depthTest: false });
  private readonly midpointMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  });
  private readonly anchorMatA = new THREE.MeshBasicMaterial({ color: 0xfacc15, depthTest: false });
  private readonly anchorMatB = new THREE.MeshBasicMaterial({ color: 0xfb923c, depthTest: false });

  private active = false;
  private toolMode: ObjectEditToolMode = 'translate';
  private spaceMode: GizmoSpaceMode = 'local';
  private isGizmoDragging = false;
  private customDrag: ActiveCustomDrag | null = null;
  private suppressObjectChange = false;

  constructor(deps: SceneObjectGizmoEditorDeps) {
    this.deps = deps;

    this.transformControls = new TransformControls(deps.camera, deps.domElement);
    this.transformControls.setMode('translate');
    this.transformControls.setSpace('local');
    this.transformControls.setSize(0.85);
    this.transformControls.enabled = false;

    this.transformHelper = this.transformControls.getHelper();
    this.transformHelper.visible = false;
    this.transformHelper.renderOrder = 10;
    deps.scene.add(this.transformHelper);

    this.handlesGroup.name = 'SceneObjectHandlesGroup';
    this.handlesGroup.visible = false;
    this.handlesGroup.renderOrder = 11;
    deps.scene.add(this.handlesGroup);

    this.transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as { value?: unknown }).value);
      this.isGizmoDragging = dragging;
      this.deps.onOrbitControlsEnabledChange(!dragging);
      if (!dragging) {
        this.emitTransform(false);
        this.deps.onDragFinished?.();
      }
    });

    this.transformControls.addEventListener('objectChange', () => {
      if (this.suppressObjectChange || !this.active || !this.isGizmoDragging) return;
      this.emitTransform(true);
    });
  }

  isActive(): boolean {
    return this.active;
  }

  isDragging(): boolean {
    return this.isGizmoDragging || this.customDrag !== null;
  }

  getToolMode(): ObjectEditToolMode {
    return this.toolMode;
  }

  getSpaceMode(): GizmoSpaceMode {
    return this.spaceMode;
  }

  setActive(nextActive: boolean): void {
    if (this.active === nextActive) return;
    this.active = nextActive;
    if (!nextActive) {
      this.cancelCustomDrag();
      this.detachGizmo();
      this.clearHandles();
      this.handlesGroup.visible = false;
      return;
    }
    this.sync();
  }

  setToolMode(mode: ObjectEditToolMode): void {
    this.toolMode = mode;
    if (mode !== 'handles') {
      this.transformControls.setMode(mode as TransformControlsMode);
    }
    this.sync();
  }

  setSpaceMode(space: GizmoSpaceMode): void {
    this.spaceMode = space;
    this.transformControls.setSpace(space);
    this.sync();
  }

  toggleSpaceMode(): GizmoSpaceMode {
    const next: GizmoSpaceMode = this.spaceMode === 'local' ? 'world' : 'local';
    this.setSpaceMode(next);
    return next;
  }

  sync(): void {
    this.clearHandles();

    if (!this.active) {
      this.detachGizmo();
      this.handlesGroup.visible = false;
      return;
    }

    const sel = this.deps.getSelectedObject();
    if (!sel || !sel.object.visible || sel.object.locked) {
      this.detachGizmo();
      this.handlesGroup.visible = false;
      return;
    }

    const photoLockedSil = isSilhouettePhotoLocked(sel.object);
    const shouldAttachGizmo = this.toolMode !== 'handles' && !photoLockedSil;

    if (shouldAttachGizmo) {
      this.suppressObjectChange = true;
      this.transformControls.attach(sel.mesh);
      this.transformControls.enabled = true;
      this.transformHelper.visible = true;
      this.suppressObjectChange = false;
    } else {
      this.detachGizmo();
    }

    // Build custom handles in 'handles' mode, OR always show A/B anchor handles on photo-locked silhouettes!
    if (this.toolMode === 'handles' || photoLockedSil) {
      this.buildCustomHandles(sel.object, sel.mesh, this.toolMode === 'handles');
      this.handlesGroup.visible = this.handlesGroup.children.length > 0;
      this.updateHandleScales();
    } else {
      this.handlesGroup.visible = false;
    }
  }

  updateHandleScales(): void {
    if (!this.handlesGroup.visible) return;
    const camPos = this.deps.camera.position;
    for (const child of this.handlesGroup.children) {
      const dist = Math.max(20, camPos.distanceTo(child.position));
      const scale = THREE.MathUtils.clamp(dist * 0.014, 2.2, 11.5);
      child.scale.setScalar(scale);
    }
  }

  handlePointerDown(event: PointerEvent): boolean {
    if (!this.active) return false;
    if (this.isGizmoDragging) return true;
    if (event.button !== 0 && event.pointerType === 'mouse') return false;
    if (!this.handlesGroup.visible || this.handlesGroup.children.length === 0) return false;

    const hit = this.pickHandle(event);
    if (!hit) return false;

    const sel = this.deps.getSelectedObject();
    if (!sel || sel.object.locked) return false;

    const data = hit.object.userData as CustomHandleData;
    const handlePos = hit.object.position.clone();

    let vertexIndex = data.vertexIndex ?? -1;
    let insertedOnDown = false;

    if (data.kind === 'floor-midpoint' && typeof data.edgeIndex === 'number') {
      const localPt = this.worldToLocalXZ(sel.mesh, handlePos);
      const inserted = this.deps.onInsertFloorEdgeVertex(sel.index, data.edgeIndex, localPt);
      if (inserted === null) return false;
      vertexIndex = inserted;
      insertedOnDown = true;
    } else if (data.kind === 'silhouette-midpoint' && typeof data.edgeIndex === 'number') {
      const dir = handlePos.clone().normalize();
      const inserted = this.deps.onInsertSilhouetteEdgeVertex(
        sel.index,
        data.edgeIndex,
        { x: dir.x, y: dir.y, z: dir.z },
        data.holeIndex ?? -1,
      );
      if (inserted === null) return false;
      vertexIndex = inserted;
      insertedOnDown = true;
    }

    const axisDirWorld = new THREE.Vector3(0, 1, 0);
    const dragPlane = new THREE.Plane();
    const camDir = new THREE.Vector3();
    this.deps.camera.getWorldDirection(camDir);

    if (data.kind === 'face' && data.axis && data.sign) {
      const localAxis = new THREE.Vector3(
        data.axis === 'x' ? data.sign : 0,
        data.axis === 'y' ? data.sign : 0,
        data.axis === 'z' ? data.sign : 0,
      );
      sel.mesh.updateMatrixWorld(true);
      const rotMat = new THREE.Matrix4().extractRotation(sel.mesh.matrixWorld);
      axisDirWorld.copy(localAxis).applyMatrix4(rotMat).normalize();

      // Plane containing axisDirWorld and as perpendicular to camera view as possible
      const side = new THREE.Vector3().crossVectors(axisDirWorld, camDir);
      let planeNormal = new THREE.Vector3().crossVectors(side, axisDirWorld);
      if (planeNormal.lengthSq() < 1e-6) {
        planeNormal = camDir.clone().negate();
      } else {
        planeNormal.normalize();
      }
      dragPlane.setFromNormalAndCoplanarPoint(planeNormal, handlePos);
    }

    const initProj = this.intersectRayAxisProj(event, dragPlane, handlePos, axisDirWorld);
    this.customDrag = {
      data:
        data.kind === 'floor-midpoint'
          ? { kind: 'floor-vertex', vertexIndex }
          : data.kind === 'silhouette-midpoint'
            ? { kind: 'silhouette-vertex', vertexIndex, holeIndex: data.holeIndex }
            : data,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      axisOriginWorld: handlePos.clone(),
      axisDirWorld,
      dragPlane,
      lastAxisProj: initProj ?? 0,
      hasMoved: false,
      insertedOnDown,
      vertexIndex,
    };

    try {
      this.deps.domElement.setPointerCapture(event.pointerId);
    } catch {
      // ignore if capture not supported
    }
    this.deps.onOrbitControlsEnabledChange(false);
    this.deps.domElement.style.cursor = 'grabbing';
    return true;
  }

  handlePointerMove(event: PointerEvent): boolean {
    if (!this.active) return false;
    if (this.isGizmoDragging) return false;

    if (!this.customDrag) {
      if (this.handlesGroup.visible && this.handlesGroup.children.length > 0) {
        const hover = this.pickHandle(event);
        this.deps.domElement.style.cursor = hover ? 'grab' : '';
      }
      return false;
    }

    if (event.pointerId !== this.customDrag.pointerId) return true;

    const sel = this.deps.getSelectedObject();
    if (!sel) {
      this.cancelCustomDrag();
      return true;
    }

    const distPx = Math.hypot(
      event.clientX - this.customDrag.startClientX,
      event.clientY - this.customDrag.startClientY,
    );
    if (!this.customDrag.hasMoved && distPx < DRAG_PIXEL_THRESHOLD) {
      return true;
    }
    this.customDrag.hasMoved = true;

    const { data } = this.customDrag;

    if (data.kind === 'face' && data.axis && data.sign) {
      const proj = this.intersectRayAxisProj(
        event,
        this.customDrag.dragPlane,
        this.customDrag.axisOriginWorld,
        this.customDrag.axisDirWorld,
      );
      if (proj !== null) {
        const delta = proj - this.customDrag.lastAxisProj;
        if (Math.abs(delta) > 0.15) {
          this.customDrag.lastAxisProj = proj;
          this.deps.onFaceResize(sel.index, data.axis, data.sign, delta, true);
        }
      }
      return true;
    }

    this.updateRaycaster(event);

    if (data.kind === 'floor-vertex') {
      const hitFloor = this.deps.projectRayToFloor(this.raycaster.ray);
      if (hitFloor) {
        const localPt = this.worldToLocalXZ(sel.mesh, hitFloor);
        this.deps.onMoveFloorVertex(sel.index, this.customDrag.vertexIndex, localPt, true);
      }
      return true;
    }

    if (data.kind === 'silhouette-anchor' && data.anchorWhich) {
      const hitFloor = this.deps.projectRayToFloor(this.raycaster.ray);
      if (hitFloor) {
        this.deps.onMoveSilhouetteAnchor(
          sel.index,
          data.anchorWhich,
          { x: round(hitFloor.x), y: round(hitFloor.y), z: round(hitFloor.z) },
          true,
        );
      }
      return true;
    }

    if (data.kind === 'silhouette-quad-anchor' && typeof data.anchorIndex === 'number') {
      const hitFloor = this.deps.projectRayToFloor(this.raycaster.ray);
      if (hitFloor) {
        this.deps.onMoveSilhouetteAnchorPoint(
          sel.index,
          data.anchorIndex,
          { x: round(hitFloor.x), y: round(hitFloor.y), z: round(hitFloor.z) },
          true,
        );
      }
      return true;
    }

    if (data.kind === 'silhouette-vertex') {
      const dir = this.deps.projectRayToDirection(this.raycaster.ray);
      if (dir) {
        this.deps.onMoveSilhouetteVertex(
          sel.index,
          this.customDrag.vertexIndex,
          { x: dir.x, y: dir.y, z: dir.z },
          data.holeIndex ?? -1,
          true,
        );
      }
      return true;
    }

    return true;
  }

  handlePointerUp(event: PointerEvent): boolean {
    if (!this.customDrag) return false;
    if (event.pointerId !== this.customDrag.pointerId) return true;

    const finished = this.customDrag;
    this.cancelCustomDrag();
    if (finished.hasMoved || finished.insertedOnDown) {
      this.deps.onDragFinished?.();
    }
    return true;
  }

  handleContextMenu(event: MouseEvent): boolean {
    if (!this.active || !this.handlesGroup.visible) return false;
    const hit = this.pickHandle(event);
    if (!hit) return false;

    const sel = this.deps.getSelectedObject();
    if (!sel || sel.object.locked) return false;

    const data = hit.object.userData as CustomHandleData;
    if (data.kind === 'floor-vertex' && typeof data.vertexIndex === 'number') {
      event.preventDefault();
      this.deps.onRemoveFloorVertex(sel.index, data.vertexIndex);
      return true;
    }
    if (data.kind === 'silhouette-vertex' && typeof data.vertexIndex === 'number') {
      event.preventDefault();
      this.deps.onRemoveSilhouetteVertex(sel.index, data.vertexIndex, data.holeIndex ?? -1);
      return true;
    }
    return false;
  }

  cancelCustomDrag(): void {
    if (!this.customDrag) return;
    try {
      if (this.deps.domElement.hasPointerCapture(this.customDrag.pointerId)) {
        this.deps.domElement.releasePointerCapture(this.customDrag.pointerId);
      }
    } catch {
      // ignore
    }
    this.customDrag = null;
    this.deps.onOrbitControlsEnabledChange(true);
    this.deps.domElement.style.cursor = '';
  }

  dispose(): void {
    this.cancelCustomDrag();
    this.detachGizmo();
    this.clearHandles();
    this.deps.scene.remove(this.transformHelper);
    this.deps.scene.remove(this.handlesGroup);
    this.transformControls.dispose();
    this.faceGeo.dispose();
    this.vertexGeo.dispose();
    this.midpointGeo.dispose();
    this.anchorGeo.dispose();
    this.faceMatX.dispose();
    this.faceMatY.dispose();
    this.faceMatZ.dispose();
    this.vertexMat.dispose();
    this.holeVertexMat.dispose();
    this.midpointMat.dispose();
    this.anchorMatA.dispose();
    this.anchorMatB.dispose();
  }

  private detachGizmo(): void {
    this.transformControls.detach();
    this.transformControls.enabled = false;
    this.transformHelper.visible = false;
  }

  private emitTransform(isDragging: boolean): void {
    const sel = this.deps.getSelectedObject();
    if (!sel || isSilhouettePhotoLocked(sel.object)) return;

    const euler = new THREE.Euler().setFromQuaternion(sel.mesh.quaternion, 'YXZ');
    this.deps.onGizmoTransformChange(
      sel.index,
      {
        position: {
          x: round(sel.mesh.position.x),
          y: round(sel.mesh.position.y),
          z: round(sel.mesh.position.z),
        },
        rotation: {
          yaw: round(euler.y * RAD_TO_DEG, 1),
          pitch: round(euler.x * RAD_TO_DEG, 1),
          roll: round(euler.z * RAD_TO_DEG, 1),
        },
        scale: {
          x: round(THREE.MathUtils.clamp(sel.mesh.scale.x, 0.05, 50), 3),
          y: round(THREE.MathUtils.clamp(sel.mesh.scale.y, 0.05, 50), 3),
          z: round(THREE.MathUtils.clamp(sel.mesh.scale.z, 0.05, 50), 3),
        },
      },
      isDragging,
    );
  }

  private clearHandles(): void {
    while (this.handlesGroup.children.length > 0) {
      this.handlesGroup.remove(this.handlesGroup.children[0]);
    }
  }

  private addHandleMesh(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    worldPos: THREE.Vector3,
    data: CustomHandleData,
  ): void {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(worldPos);
    m.renderOrder = 12;
    m.userData = data;
    this.handlesGroup.add(m);
  }

  private buildCustomHandles(
    obj: SceneObjectConfig,
    mesh: THREE.Mesh,
    showFullHandles: boolean,
  ): void {
    mesh.updateMatrixWorld(true);
    const geom = obj.geometry;

    // 1. Box / Wedge: 6 direct face-pulling handles (+X, -X, +Y, -Y, +Z, -Z)
    if (showFullHandles && (geom.kind === 'box' || geom.kind === 'wedge')) {
      const yMin = obj.transform.pivot === 'center' ? -geom.height * 0.5 : 0;
      const yMax = obj.transform.pivot === 'center' ? geom.height * 0.5 : geom.height;
      const yMid = (yMin + yMax) * 0.5;
      const zMin = obj.transform.pivot === 'front' ? -geom.depth : -geom.depth * 0.5;
      const zMax = obj.transform.pivot === 'front' ? 0 : geom.depth * 0.5;
      const zMid = (zMin + zMax) * 0.5;

      const faces: Array<{ axis: FaceAxis; sign: FaceSign; local: THREE.Vector3; mat: THREE.Material }> = [
        { axis: 'x', sign: 1, local: new THREE.Vector3(geom.width * 0.5, yMid, zMid), mat: this.faceMatX },
        { axis: 'x', sign: -1, local: new THREE.Vector3(-geom.width * 0.5, yMid, zMid), mat: this.faceMatX },
        { axis: 'y', sign: 1, local: new THREE.Vector3(0, yMax, zMid), mat: this.faceMatY },
        { axis: 'y', sign: -1, local: new THREE.Vector3(0, yMin, zMid), mat: this.faceMatY },
        { axis: 'z', sign: 1, local: new THREE.Vector3(0, yMid, zMax), mat: this.faceMatZ },
        { axis: 'z', sign: -1, local: new THREE.Vector3(0, yMid, zMin), mat: this.faceMatZ },
      ];
      for (const f of faces) {
        const wp = f.local.applyMatrix4(mesh.matrixWorld);
        this.addHandleMesh(this.faceGeo, f.mat, wp, {
          kind: 'face',
          axis: f.axis,
          sign: f.sign,
        });
      }
      return;
    }

    // 2. Cylinder: Top/Bottom height + Radial handle
    if (showFullHandles && geom.kind === 'cylinder') {
      const yMin = obj.transform.pivot === 'center' ? -geom.height * 0.5 : 0;
      const yMax = obj.transform.pivot === 'center' ? geom.height * 0.5 : geom.height;
      const yMid = (yMin + yMax) * 0.5;
      const r = Math.max(geom.radiusTop, geom.radiusBottom);

      this.addHandleMesh(
        this.faceGeo,
        this.faceMatY,
        new THREE.Vector3(0, yMax, 0).applyMatrix4(mesh.matrixWorld),
        { kind: 'face', axis: 'y', sign: 1 },
      );
      this.addHandleMesh(
        this.faceGeo,
        this.faceMatX,
        new THREE.Vector3(r, yMid, 0).applyMatrix4(mesh.matrixWorld),
        { kind: 'face', axis: 'x', sign: 1 },
      );
      this.addHandleMesh(
        this.faceGeo,
        this.faceMatZ,
        new THREE.Vector3(0, yMid, r).applyMatrix4(mesh.matrixWorld),
        { kind: 'face', axis: 'z', sign: 1 },
      );
      return;
    }

    // 3. Sphere: Radius handle
    if (showFullHandles && geom.kind === 'sphere') {
      const yMid = obj.transform.pivot === 'center' ? 0 : geom.radius;
      this.addHandleMesh(
        this.faceGeo,
        this.faceMatY,
        new THREE.Vector3(0, yMid + geom.radius, 0).applyMatrix4(mesh.matrixWorld),
        { kind: 'face', axis: 'y', sign: 1 },
      );
      this.addHandleMesh(
        this.faceGeo,
        this.faceMatX,
        new THREE.Vector3(geom.radius, yMid, 0).applyMatrix4(mesh.matrixWorld),
        { kind: 'face', axis: 'x', sign: 1 },
      );
      return;
    }

    // 4. Wall & Prism: Base vertex handles + green edge midpoint handles + top height handle
    if (showFullHandles && (geom.kind === 'wall' || geom.kind === 'prism')) {
      const pts = geom.points;
      const yBase = obj.transform.pivot === 'center' ? geom.baseOffset - geom.height * 0.5 : geom.baseOffset;
      const yTop = yBase + geom.height;
      let cx = 0;
      let cz = 0;

      for (let i = 0; i < pts.length; i++) {
        cx += pts[i].x;
        cz += pts[i].z;
        const wp = new THREE.Vector3(pts[i].x, yBase + 2, pts[i].z).applyMatrix4(mesh.matrixWorld);
        this.addHandleMesh(this.vertexGeo, this.vertexMat, wp, {
          kind: 'floor-vertex',
          vertexIndex: i,
        });
      }

      const edgeCount = geom.kind === 'wall' ? pts.length - 1 : pts.length;
      for (let i = 0; i < edgeCount; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const mp = new THREE.Vector3((a.x + b.x) * 0.5, yBase + 2, (a.z + b.z) * 0.5).applyMatrix4(
          mesh.matrixWorld,
        );
        this.addHandleMesh(this.midpointGeo, this.midpointMat, mp, {
          kind: 'floor-midpoint',
          edgeIndex: i,
        });
      }

      if (pts.length > 0) {
        const topCenter = new THREE.Vector3(cx / pts.length, yTop, cz / pts.length).applyMatrix4(
          mesh.matrixWorld,
        );
        this.addHandleMesh(this.faceGeo, this.faceMatY, topCenter, {
          kind: 'face',
          axis: 'y',
          sign: 1,
        });
      }
      return;
    }

    // 5. Silhouette: Floor Anchor handles (4-pt base or legacy A/B) + outline & hole vertices + green edge midpoints
    if (geom.kind === 'silhouette') {
      if (geom.lockToPhoto) {
        if (
          geom.anchorMode === 'four-point-floor' &&
          Array.isArray(geom.anchorPoints) &&
          geom.anchorPoints.length >= 4
        ) {
          for (let i = 0; i < 4; i++) {
            const pt = geom.anchorPoints[i];
            this.addHandleMesh(
              this.anchorGeo,
              i < 2 ? this.anchorMatA : this.anchorMatB,
              new THREE.Vector3(pt.x, pt.y + 3, pt.z),
              { kind: 'silhouette-quad-anchor', anchorIndex: i },
            );
          }

          const metrics = computeFourPointBaseMetrics(geom.anchorPoints);
          const loopPts = metrics.orderedPoints.map((p) => new THREE.Vector3(p.x, p.y + 2, p.z));
          if (loopPts.length >= 3) {
            loopPts.push(loopPts[0].clone());
            const quadLine = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(loopPts),
              new THREE.LineBasicMaterial({ color: 0x38bdf8, depthTest: false }),
            );
            quadLine.renderOrder = 6;
            this.handlesGroup.add(quadLine);
          }
        } else {
          if (geom.anchorA) {
            this.addHandleMesh(
              this.anchorGeo,
              this.anchorMatA,
              new THREE.Vector3(geom.anchorA.x, geom.anchorA.y + 3, geom.anchorA.z),
              { kind: 'silhouette-anchor', anchorWhich: 'A' },
            );
          }
          if (geom.anchorMode === 'two-point-floor' && geom.anchorB) {
            this.addHandleMesh(
              this.anchorGeo,
              this.anchorMatB,
              new THREE.Vector3(geom.anchorB.x, geom.anchorB.y + 3, geom.anchorB.z),
              { kind: 'silhouette-anchor', anchorWhich: 'B' },
            );
          }
        }
      }

      if (showFullHandles && geom.lockToPhoto) {
        const frame = computeSilhouettePlaneFrame(geom);
        const worldOuter = geom.dirs.map((d) => {
          const wp = projectRayToSilhouettePlane(d, frame);
          return new THREE.Vector3(wp.x, wp.y, wp.z);
        });

        for (let i = 0; i < worldOuter.length; i++) {
          this.addHandleMesh(this.vertexGeo, this.vertexMat, worldOuter[i], {
            kind: 'silhouette-vertex',
            vertexIndex: i,
            holeIndex: -1,
          });
          const next = worldOuter[(i + 1) % worldOuter.length];
          const mid = worldOuter[i].clone().add(next).multiplyScalar(0.5);
          this.addHandleMesh(this.midpointGeo, this.midpointMat, mid, {
            kind: 'silhouette-midpoint',
            edgeIndex: i,
            holeIndex: -1,
          });
        }

        const holes = geom.holes ?? [];
        for (let hIdx = 0; hIdx < holes.length; hIdx++) {
          const hWorld = holes[hIdx].map((d) => {
            const wp = projectRayToSilhouettePlane(d, frame);
            return new THREE.Vector3(wp.x, wp.y, wp.z);
          });
          for (let i = 0; i < hWorld.length; i++) {
            this.addHandleMesh(this.vertexGeo, this.holeVertexMat, hWorld[i], {
              kind: 'silhouette-vertex',
              vertexIndex: i,
              holeIndex: hIdx,
            });
            const next = hWorld[(i + 1) % hWorld.length];
            const mid = hWorld[i].clone().add(next).multiplyScalar(0.5);
            this.addHandleMesh(this.midpointGeo, this.midpointMat, mid, {
              kind: 'silhouette-midpoint',
              edgeIndex: i,
              holeIndex: hIdx,
            });
          }
        }
      }
    }
  }

  private updateRaycaster(event: MouseEvent | PointerEvent): void {
    const rect = this.deps.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.deps.camera);
  }

  private pickHandle(event: MouseEvent | PointerEvent): THREE.Intersection | null {
    this.updateRaycaster(event);
    const hits = this.raycaster.intersectObjects(this.handlesGroup.children, false);
    return hits.length > 0 ? hits[0] : null;
  }

  private intersectRayAxisProj(
    event: PointerEvent,
    plane: THREE.Plane,
    origin: THREE.Vector3,
    axisDir: THREE.Vector3,
  ): number | null {
    this.updateRaycaster(event);
    const pt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(plane, pt)) return null;
    return pt.sub(origin).dot(axisDir);
  }

  private worldToLocalXZ(mesh: THREE.Mesh, worldPt: THREE.Vector3): Vector2D {
    mesh.updateMatrixWorld(true);
    const inv = mesh.matrixWorld.clone().invert();
    const local = worldPt.clone().applyMatrix4(inv);
    return { x: round(local.x), z: round(local.z) };
  }
}
