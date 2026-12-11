import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import type { Vector2D } from '@domain/value-objects/Vector2D';
import { pointInPolygon2D } from '@shared/math/geometry2d';

export interface MinimapObjectFootprint {
  readonly index: number;
  readonly object: SceneObjectConfig;
  readonly footprint: readonly Vector2D[];
  readonly center: Vector2D;
}

export interface MinimapRenderData {
  readonly floorPolygons: readonly (readonly Vector2D[])[];
  readonly objects: readonly MinimapObjectFootprint[];
  readonly selectedIndex: number;
  readonly cameraPos: Vector2D;
  readonly cameraLookDir: Vector2D;
  readonly cameraFovDeg: number;
  readonly avatarPos: Vector2D | null;
  readonly avatarYawRad: number;
}

export interface SceneObjectMinimapDeps {
  readonly canvas: HTMLCanvasElement;
  readonly container: HTMLElement;
  readonly getRenderData: () => MinimapRenderData;
  readonly onSelectObject: (index: number) => void;
  readonly onMoveObjectXZ: (index: number, nextX: number, nextZ: number, isDragging: boolean) => void;
  readonly onMoveSilhouetteAnchorXZ?: (
    index: number,
    which: 'A' | 'B',
    nextX: number,
    nextZ: number,
    isDragging: boolean,
  ) => void;
  readonly onMoveSilhouetteAnchorPointXZ?: (
    index: number,
    pointIndex: number,
    nextX: number,
    nextZ: number,
    isDragging: boolean,
  ) => void;
  readonly onDragFinished?: () => void;
}

interface MinimapDragState {
  readonly pointerId: number;
  readonly objectIndex: number;
  readonly mode: 'object' | 'anchorA' | 'anchorB' | 'anchorQuad';
  readonly anchorIndex?: number;
  readonly offsetX: number;
  readonly offsetZ: number;
  hasMoved: boolean;
}

export class SceneObjectMinimapRenderer {
  private readonly deps: SceneObjectMinimapDeps;
  private readonly ctx: CanvasRenderingContext2D | null;
  private visible = false;
  private worldRange = 460; // half-width in world units
  private dragState: MinimapDragState | null = null;

  constructor(deps: SceneObjectMinimapDeps) {
    this.deps = deps;
    this.ctx = deps.canvas.getContext('2d');
    this.bindEvents();
  }

  isVisible(): boolean {
    return this.visible;
  }

  setVisible(nextVisible: boolean): void {
    this.visible = nextVisible;
    this.deps.container.hidden = !nextVisible;
    if (nextVisible) {
      this.render();
    }
  }

  render(): void {
    if (!this.visible || !this.ctx) return;

    const canvas = this.deps.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssSize = Math.max(180, canvas.clientWidth || 220);
    const pxSize = Math.round(cssSize * dpr);
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize;
      canvas.height = pxSize;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);

    const w = cssSize;
    const h = cssSize;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = (w * 0.46) / this.worldRange;

    const toCanvas = (x: number, z: number): { x: number; y: number } => ({
      x: cx + x * scale,
      y: cy + z * scale,
    });

    // Background
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10, 14, 22, 0.92)';
    ctx.fillRect(0, 0, w, h);

    // Depth rings around 360 camera origin (0,0)
    const rings = [100, 200, 300, 450, 650];
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    for (const r of rings) {
      const pr = r * scale;
      if (pr > w * 0.8) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshair axes
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.stroke();

    const data = this.deps.getRenderData();

    // Floor polygons
    for (const poly of data.floorPolygons) {
      if (poly.length < 3) continue;
      ctx.beginPath();
      const first = toCanvas(poly[0].x, poly[0].z);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < poly.length; i++) {
        const pt = toCanvas(poly[i].x, poly[i].z);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 360° Camera FOV cone
    const camPt = toCanvas(data.cameraPos.x, data.cameraPos.z);
    const lookLen = Math.hypot(data.cameraLookDir.x, data.cameraLookDir.z);
    if (lookLen > 1e-4) {
      const baseAngle = Math.atan2(data.cameraLookDir.z, data.cameraLookDir.x);
      const halfFov = ((data.cameraFovDeg || 75) * Math.PI) / 360;
      const coneR = 90 * scale;
      ctx.beginPath();
      ctx.moveTo(camPt.x, camPt.y);
      ctx.arc(camPt.x, camPt.y, Math.max(26, coneR), baseAngle - halfFov, baseAngle + halfFov);
      ctx.closePath();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Objects footprints
    for (const item of data.objects) {
      if (!item.object.visible) continue;
      const isSelected = item.index === data.selectedIndex;
      const fp = item.footprint;
      if (fp.length >= 2) {
        ctx.beginPath();
        const p0 = toCanvas(fp[0].x, fp[0].z);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < fp.length; i++) {
          const pi = toCanvas(fp[i].x, fp[i].z);
          ctx.lineTo(pi.x, pi.y);
        }
        if (fp.length >= 3) {
          ctx.closePath();
          ctx.fillStyle = isSelected ? 'rgba(255, 122, 26, 0.55)' : 'rgba(255, 159, 67, 0.30)';
          ctx.fill();
        }
        ctx.strokeStyle = isSelected ? '#fde047' : '#ff9f43';
        ctx.lineWidth = isSelected ? 2 : 1.25;
        ctx.stroke();
      }

      // Draw floor anchors on selected silhouette (4-pt base or legacy A/B)
      if (isSelected && item.object.geometry.kind === 'silhouette') {
        const { anchorMode, anchorPoints, anchorA, anchorB } = item.object.geometry;
        if (anchorMode === 'four-point-floor' && Array.isArray(anchorPoints) && anchorPoints.length >= 4) {
          anchorPoints.slice(0, 4).forEach((pt, idx) => {
            const cPt = toCanvas(pt.x, pt.z);
            ctx.fillStyle = idx < 2 ? '#facc15' : '#fb923c';
            ctx.beginPath();
            ctx.arc(cPt.x, cPt.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
          });
        } else {
          if (anchorA) {
            const aPt = toCanvas(anchorA.x, anchorA.z);
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.arc(aPt.x, aPt.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
          if (anchorB) {
            const bPt = toCanvas(anchorB.x, anchorB.z);
            ctx.fillStyle = '#fb923c';
            ctx.beginPath();
            ctx.arc(bPt.x, bPt.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Avatar marker
    if (data.avatarPos) {
      const avPt = toCanvas(data.avatarPos.x, data.avatarPos.z);
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(avPt.x, avPt.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Camera dot at origin
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(camPt.x, camPt.y, 4, 0, Math.PI * 2);
    ctx.fill();

    // Scale label
    ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillText(`Planta 2D • ±${Math.round(this.worldRange)}`, 8, h - 8);

    ctx.restore();
  }

  private canvasToWorld(event: PointerEvent): Vector2D {
    const rect = this.deps.canvas.getBoundingClientRect();
    const cssSize = Math.max(180, rect.width);
    const scale = (cssSize * 0.46) / this.worldRange;
    const lx = event.clientX - rect.left - cssSize * 0.5;
    const ly = event.clientY - rect.top - cssSize * 0.5;
    return { x: lx / scale, z: ly / scale };
  }

  private bindEvents(): void {
    const canvas = this.deps.canvas;

    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        const factor = event.deltaY > 0 ? 1.12 : 0.89;
        this.worldRange = Math.max(140, Math.min(1400, this.worldRange * factor));
        this.render();
      },
      { passive: false },
    );

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      event.stopPropagation();

      const worldPt = this.canvasToWorld(event);
      const data = this.deps.getRenderData();
      const pickRadius = this.worldRange * 0.08;

      // 1. Check floor anchors (4-pt base or A/B) on currently selected silhouette first
      if (data.selectedIndex >= 0) {
        const selItem = data.objects.find((o) => o.index === data.selectedIndex);
        if (selItem && selItem.object.geometry.kind === 'silhouette' && !selItem.object.locked) {
          const { anchorMode, anchorPoints, anchorA, anchorB } = selItem.object.geometry;
          if (anchorMode === 'four-point-floor' && Array.isArray(anchorPoints) && anchorPoints.length >= 4) {
            for (let i = 0; i < 4; i++) {
              const pt = anchorPoints[i];
              if (Math.hypot(worldPt.x - pt.x, worldPt.z - pt.z) <= pickRadius) {
                this.startDrag(event, selItem.index, 'anchorQuad', 0, 0, i);
                return;
              }
            }
          } else {
            if (anchorA && Math.hypot(worldPt.x - anchorA.x, worldPt.z - anchorA.z) <= pickRadius) {
              this.startDrag(event, selItem.index, 'anchorA', 0, 0);
              return;
            }
            if (anchorB && Math.hypot(worldPt.x - anchorB.x, worldPt.z - anchorB.z) <= pickRadius) {
              this.startDrag(event, selItem.index, 'anchorB', 0, 0);
              return;
            }
          }
        }
      }

      // 2. Check object footprints (selected first, then nearest)
      let hitItem: MinimapObjectFootprint | null = null;
      for (let i = data.objects.length - 1; i >= 0; i--) {
        const item = data.objects[i];
        if (!item.object.visible) continue;
        const inside =
          item.footprint.length >= 3 && pointInPolygon2D(worldPt.x, worldPt.z, item.footprint);
        const nearCenter =
          Math.hypot(worldPt.x - item.center.x, worldPt.z - item.center.z) <= pickRadius;
        if (inside || nearCenter) {
          hitItem = item;
          break;
        }
      }

      if (!hitItem) return;

      this.deps.onSelectObject(hitItem.index);

      if (
        !hitItem.object.locked &&
        !(hitItem.object.geometry.kind === 'silhouette' && hitItem.object.geometry.lockToPhoto)
      ) {
        this.startDrag(
          event,
          hitItem.index,
          'object',
          hitItem.object.transform.position.x - worldPt.x,
          hitItem.object.transform.position.z - worldPt.z,
        );
      }
    });

    canvas.addEventListener('pointermove', (event) => {
      if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
      event.stopPropagation();

      const worldPt = this.canvasToWorld(event);
      this.dragState.hasMoved = true;

      if (this.dragState.mode === 'anchorQuad' && typeof this.dragState.anchorIndex === 'number') {
        this.deps.onMoveSilhouetteAnchorPointXZ?.(
          this.dragState.objectIndex,
          this.dragState.anchorIndex,
          worldPt.x,
          worldPt.z,
          true,
        );
      } else if (this.dragState.mode === 'anchorA') {
        this.deps.onMoveSilhouetteAnchorXZ?.(
          this.dragState.objectIndex,
          'A',
          worldPt.x,
          worldPt.z,
          true,
        );
      } else if (this.dragState.mode === 'anchorB') {
        this.deps.onMoveSilhouetteAnchorXZ?.(
          this.dragState.objectIndex,
          'B',
          worldPt.x,
          worldPt.z,
          true,
        );
      } else {
        this.deps.onMoveObjectXZ(
          this.dragState.objectIndex,
          worldPt.x + this.dragState.offsetX,
          worldPt.z + this.dragState.offsetZ,
          true,
        );
      }
      this.render();
    });

    const finishDrag = (event: PointerEvent) => {
      if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
      const hadMove = this.dragState.hasMoved;
      try {
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // ignore
      }
      this.dragState = null;
      canvas.style.cursor = '';
      if (hadMove) {
        this.deps.onDragFinished?.();
      }
    };

    canvas.addEventListener('pointerup', finishDrag);
    canvas.addEventListener('pointercancel', finishDrag);
  }

  private startDrag(
    event: PointerEvent,
    objectIndex: number,
    mode: MinimapDragState['mode'],
    offsetX: number,
    offsetZ: number,
    anchorIndex?: number,
  ): void {
    this.dragState = {
      pointerId: event.pointerId,
      objectIndex,
      mode,
      anchorIndex,
      offsetX,
      offsetZ,
      hasMoved: false,
    };
    try {
      this.deps.canvas.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    this.deps.canvas.style.cursor = 'grabbing';
  }
}
