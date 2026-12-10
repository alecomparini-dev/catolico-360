import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export type StudioCameraViewMode = '360' | 'free3d';

interface Saved360CameraPose {
  readonly position: THREE.Vector3;
  readonly target: THREE.Vector3;
  readonly fov: number;
  readonly minPolarAngle: number;
  readonly maxPolarAngle: number;
  readonly rotateSpeed: number;
  readonly enableZoom: boolean;
  readonly enablePan: boolean;
}

export interface SceneObjectCameraControllerDeps {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly getFloorY: () => number;
  readonly getFocusTarget: () => THREE.Vector3;
  readonly onModeChanged?: (mode: StudioCameraViewMode) => void;
}

export class SceneObjectCameraController {
  private readonly deps: SceneObjectCameraControllerDeps;
  private readonly helperGroup = new THREE.Group();
  private readonly ringsGroup = new THREE.Group();
  private mode: StudioCameraViewMode = '360';
  private savedPose: Saved360CameraPose | null = null;
  private lastHelperFloorY = Number.NaN;

  constructor(deps: SceneObjectCameraControllerDeps) {
    this.deps = deps;
    this.helperGroup.name = 'StudioFree3DCameraHelpers';
    this.helperGroup.visible = false;
    this.buildHelpers();
    this.deps.scene.add(this.helperGroup);
  }

  getMode(): StudioCameraViewMode {
    return this.mode;
  }

  isFree3D(): boolean {
    return this.mode === 'free3d';
  }

  toggleMode(): StudioCameraViewMode {
    const next: StudioCameraViewMode = this.mode === '360' ? 'free3d' : '360';
    this.setMode(next);
    return next;
  }

  setMode(nextMode: StudioCameraViewMode): void {
    if (this.mode === nextMode) return;

    if (nextMode === 'free3d') {
      this.enterFree3D();
    } else {
      this.exitFree3D();
    }

    this.mode = nextMode;
    this.deps.onModeChanged?.(this.mode);
  }

  focusTopDown(): void {
    if (this.mode !== 'free3d') {
      this.setMode('free3d');
    }
    const target = this.deps.getFocusTarget();
    this.deps.controls.target.copy(target);
    this.deps.camera.position.set(target.x, target.y + 620, target.z + 18);
    this.deps.controls.update();
  }

  syncFloorHeight(): void {
    const floorY = this.deps.getFloorY();
    if (Math.abs(floorY - this.lastHelperFloorY) < 0.01) return;
    this.lastHelperFloorY = floorY;
    this.ringsGroup.position.y = floorY + 0.8;
  }

  dispose(): void {
    if (this.mode === 'free3d') {
      this.exitFree3D();
    }
    this.helperGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.deps.scene.remove(this.helperGroup);
  }

  private enterFree3D(): void {
    const { camera, controls } = this.deps;
    this.savedPose = {
      position: camera.position.clone(),
      target: controls.target.clone(),
      fov: camera.fov,
      minPolarAngle: controls.minPolarAngle,
      maxPolarAngle: controls.maxPolarAngle,
      rotateSpeed: controls.rotateSpeed,
      enableZoom: controls.enableZoom,
      enablePan: controls.enablePan,
    };

    const target = this.deps.getFocusTarget();
    camera.fov = 52;
    camera.updateProjectionMatrix();

    controls.target.copy(target);
    camera.position.set(target.x + 260, target.y + 280, target.z + 260);
    controls.rotateSpeed = 0.65;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.minPolarAngle = 0.06;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    this.syncFloorHeight();
    this.helperGroup.visible = true;
  }

  private exitFree3D(): void {
    const { camera, controls } = this.deps;
    this.helperGroup.visible = false;

    if (this.savedPose) {
      camera.position.copy(this.savedPose.position);
      controls.target.copy(this.savedPose.target);
      camera.fov = this.savedPose.fov;
      camera.updateProjectionMatrix();
      controls.minPolarAngle = this.savedPose.minPolarAngle;
      controls.maxPolarAngle = this.savedPose.maxPolarAngle;
      controls.rotateSpeed = this.savedPose.rotateSpeed;
      controls.enableZoom = this.savedPose.enableZoom;
      controls.enablePan = this.savedPose.enablePan;
      controls.update();
      this.savedPose = null;
    }
  }

  private buildHelpers(): void {
    // 1. Camera 360° optical origin marker at (0, 0, 0)
    const camSphere = new THREE.Mesh(
      new THREE.SphereGeometry(9, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    camSphere.renderOrder = 5;
    this.helperGroup.add(camSphere);

    // Vertical drop line from camera origin to floor
    const dropGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -180, 0),
    ]);
    const dropLine = new THREE.Line(
      dropGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 }),
    );
    this.helperGroup.add(dropLine);

    // 2. Concentric depth rings + subtle floor grid on floor plane
    const radii = [100, 200, 300, 450, 600];
    const ringMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
    });

    for (const r of radii) {
      const pts: THREE.Vector3[] = [];
      const segments = 64;
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat);
      this.ringsGroup.add(ring);
    }

    const grid = new THREE.GridHelper(1200, 24, 0x38bdf8, 0x334155);
    const gridMat = grid.material;
    if (Array.isArray(gridMat)) {
      gridMat.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.25;
      });
    } else {
      gridMat.transparent = true;
      gridMat.opacity = 0.25;
    }
    this.ringsGroup.add(grid);
    this.helperGroup.add(this.ringsGroup);
  }
}
