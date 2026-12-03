import { PerspectiveCamera, WebGLRenderer } from 'three';
import { cameraRotationDelta } from './CameraJoystick';
import { FpsMeter } from './FpsMeter';
import { Panorama, type LoadMode, type PanoramaProgress } from './Panorama';
import { getWalkRoute } from './WalkData';
import { fitWalkFov, shortestAngle, smoothstep, WalkTimeline, type WalkMode, type WalkPhase } from './WalkMath';
import { WalkSequence, type WalkLoadProgress } from './WalkSequence';
import {
  TOUR_POINTS,
  getAvailableConnection,
  getConnection,
  getNearestConnection,
  type PointId,
  type TourConnection,
  type TourPoint,
} from './Tour';

export interface EngineMetrics {
  fps: number;
  drawingWidth: number;
  drawingHeight: number;
  drawCalls: number;
  geometries: number;
  textures: number;
}

export interface ViewState {
  pointId: PointId;
  fov: number;
  sensitivity: number;
  heading: number;
  pitch: number;
}

export interface TourState {
  point: TourPoint;
  connection: TourConnection | null;
  nearestConnection: TourConnection | null;
  ready: boolean;
  loading: boolean;
  phase: WalkPhase;
  destination: PointId | null;
  progress: number;
  walkLoad: WalkLoadProgress;
  walkLoadMs: number | null;
}

const MAX_PIXEL_RATIO = 2;
const MOBILE_DEVICE_USER_AGENT = /Android|iPhone|iPad|iPod/i;
const MOBILE_VIEWPORT_MAX_SHORT_SIDE = 600;
const MOBILE_VIEWPORT_MAX_LONG_SIDE = 1200;
const MIN_FOV = 45;
const MAX_FOV = 90;
const MAX_PITCH = Math.PI / 2 - 0.005;
const DRAG_RADIANS_PER_PIXEL = 0.003;

export function isMobileExperience(): boolean {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);
  const phoneSizedViewport = shortSide <= MOBILE_VIEWPORT_MAX_SHORT_SIDE
    && longSide <= MOBILE_VIEWPORT_MAX_LONG_SIDE;

  return window.matchMedia('(pointer: coarse)').matches
    || MOBILE_DEVICE_USER_AGENT.test(navigator.userAgent)
    || phoneSizedViewport;
}

function getDefaultFov(): number {
  if (!isMobileExperience()) return 75;
  return window.innerWidth > window.innerHeight ? 75 : 90;
}

export class Engine {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(getDefaultFov(), 1, 0.1, 100);
  private readonly fpsMeter = new FpsMeter();
  private panorama: Panorama;
  private pendingPanorama: Panorama | null = null;
  private readonly resizeObserver: ResizeObserver;
  private pointId: PointId = 'P0';
  private loadMode: LoadMode = 'visible';
  private yaw = 0;
  private pitch = 0;
  private sensitivity = 1;
  private activePointer: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private joystickX = 0;
  private joystickY = 0;
  private lastFrameTimestamp: number | null = null;
  private activeConnection: TourConnection | null = null;
  private followsDeviceDefaultFov = true;
  private running = false;
  private disposed = false;
  private sequence: WalkSequence | null = null;
  private timeline: WalkTimeline | null = null;
  private walkingConnection: TourConnection | null = null;
  private resolveWalk: (() => void) | null = null;
  private walkSpeed = 1;
  private walkMode: WalkMode = 'flow';
  private startYaw = 0;
  private startPitch = 0;
  private startFov = 75;
  private walkLoad: WalkLoadProgress = { loaded: 0, total: 0, bytes: 0 };
  private walkLoadMs: number | null = null;
  private lastWalkPercent = -1;

  constructor(
    private readonly viewport: HTMLElement,
    private readonly onMetrics: (metrics: EngineMetrics) => void,
    private readonly onPanoramaProgress: (progress: PanoramaProgress) => void,
    private readonly onViewChange: (view: ViewState) => void,
    private readonly onTourChange: (tour: TourState) => void,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.setAttribute('role', 'presentation');
    this.camera.rotation.order = 'YXZ';
    this.panorama = new Panorama(TOUR_POINTS.P0, this.camera, this.reportPanoramaProgress);
    this.panorama.setActive(true);

    this.viewport.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerEnd);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerEnd);
    this.renderer.domElement.addEventListener('lostpointercapture', this.onPointerEnd);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.viewport);
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.resize();
    this.emitView();
    this.emitTour();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  async loadPanorama(): Promise<void> {
    await this.panorama.loadPreview();
    if (!this.disposed) this.emitTour();
  }

  async navigate(to: PointId): Promise<void> {
    if (this.disposed || this.timeline || !this.panorama.isPreviewReady) return;
    const connection = getConnection(this.pointId, to);
    if (!connection) throw new Error(`Não há ligação de ${this.pointId} para ${to}.`);
    const route = getWalkRoute(this.pointId, to);
    const next = new Panorama(TOUR_POINTS[to], this.camera, this.reportPanoramaProgress);
    const sequence = new WalkSequence(route, this.walkMode);
    this.sequence = sequence;
    this.timeline = new WalkTimeline(route.seconds / this.walkSpeed);
    this.walkingConnection = connection;
    this.walkLoad = { loaded: 0, total: 0, bytes: 0 };
    this.walkLoadMs = null;
    this.startYaw = this.yaw;
    this.startPitch = this.pitch;
    this.startFov = this.camera.fov;
    this.lastWalkPercent = -1;
    this.joystickX = 0;
    this.joystickY = 0;
    if (this.activePointer !== null) {
      const pointer = this.activePointer;
      this.activePointer = null;
      if (this.renderer.domElement.hasPointerCapture(pointer)) this.renderer.domElement.releasePointerCapture(pointer);
    }
    this.panorama.setActive(false);
    next.setLoadMode(this.loadMode);
    this.pendingPanorama = next;
    this.onPanoramaProgress(next.progress);
    this.emitTour();

    try {
      const started = performance.now();
      await Promise.all([
        next.prepareArrival(),
        sequence.load(this.renderer, (progress) => {
          if (this.disposed) return;
          this.walkLoad = progress;
          this.emitTour();
        }),
      ]);
      if (this.disposed) return;
      this.walkLoadMs = performance.now() - started;
      this.timeline!.start();
      this.emitTour();
      await new Promise<void>((resolve) => { this.resolveWalk = resolve; });
    } catch (cause) {
      sequence.dispose();
      next.dispose();
      this.sequence = null;
      this.timeline = null;
      this.walkingConnection = null;
      this.pendingPanorama = null;
      if (!this.disposed) {
        this.panorama.setActive(true);
        this.onPanoramaProgress(this.panorama.progress);
        this.emitTour();
      }
      throw cause;
    }
  }

  async walk(): Promise<void> {
    if (this.timeline || !this.panorama.isPreviewReady) return;
    const connection = getAvailableConnection(this.pointId, this.heading);
    if (connection) await this.navigate(connection.to);
  }

  start(): void {
    if (this.disposed || this.running || document.hidden) return;
    this.fpsMeter.reset();
    this.lastFrameTimestamp = null;
    this.renderer.setAnimationLoop(this.frame);
    this.running = true;
  }

  setJoystick(x: number, y: number): void {
    if (this.timeline) { this.joystickX = 0; this.joystickY = 0; return; }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    this.joystickX = x * scale;
    this.joystickY = y * scale;
  }

  setFov(value: number): void {
    if (this.timeline || !Number.isFinite(value)) return;
    this.followsDeviceDefaultFov = false;
    this.updateFov(value);
  }

  private updateFov(value: number): void {
    if (!Number.isFinite(value)) return;
    this.camera.fov = Math.max(MIN_FOV, Math.min(MAX_FOV, value));
    this.camera.updateProjectionMatrix();
    this.panorama.viewChanged();
    this.emitView();
  }

  setSensitivity(value: number): void {
    if (!Number.isFinite(value)) return;
    this.sensitivity = Math.max(0.5, Math.min(2, value));
    this.emitView();
  }

  setLoadMode(mode: LoadMode): void {
    this.loadMode = mode;
    this.panorama.setLoadMode(mode);
    this.pendingPanorama?.setLoadMode(mode);
  }

  resetView(): void {
    if (this.timeline) return;
    this.yaw = -TOUR_POINTS[this.pointId].defaultHeading * Math.PI / 180;
    this.pitch = 0;
    this.followsDeviceDefaultFov = true;
    this.updateFov(getDefaultFov());
    this.applyView();
  }

  setWalkSpeed(value: number): void {
    if (!this.timeline && Number.isFinite(value)) this.walkSpeed = Math.max(0.5, Math.min(1.5, value));
  }

  setWalkMode(value: WalkMode): void {
    if (!this.timeline && (value === 'flow' || value === 'dissolve')) this.walkMode = value;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.running = false;
    this.joystickX = 0;
    this.joystickY = 0;
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerEnd);
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerEnd);
    this.renderer.domElement.removeEventListener('lostpointercapture', this.onPointerEnd);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.panorama.dispose();
    this.pendingPanorama?.dispose();
    this.pendingPanorama = null;
    this.sequence?.dispose();
    this.sequence = null;
    this.timeline = null;
    this.resolveWalk?.();
    this.resolveWalk = null;
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly resize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.viewport.clientWidth);
    const height = Math.max(1, this.viewport.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    this.renderer.setSize(width, height, false);
    if (this.followsDeviceDefaultFov && !this.timeline) {
      const defaultFov = getDefaultFov();
      if (this.camera.fov !== defaultFov) this.updateFov(defaultFov);
    }
    this.panorama.viewChanged();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.renderer.setAnimationLoop(null);
      this.running = false;
      this.fpsMeter.reset();
      return;
    }
    this.start();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.timeline || this.activePointer !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    this.activePointer = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.renderer.domElement.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.timeline || event.pointerId !== this.activePointer) return;
    const dx = event.clientX - this.lastPointerX;
    const dy = event.clientY - this.lastPointerY;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.yaw += dx * DRAG_RADIANS_PER_PIXEL * this.sensitivity;
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch + dy * DRAG_RADIANS_PER_PIXEL * this.sensitivity));
    this.applyView();
    event.preventDefault();
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointer) return;
    this.activePointer = null;
    if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    }
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 12 : 1;
    this.setFov(this.camera.fov + event.deltaY * multiplier * 0.03);
  };

  private applyView(): void {
    this.yaw = ((this.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.panorama.viewChanged();
    this.emitView();
    if (getAvailableConnection(this.pointId, this.heading) !== this.activeConnection) this.emitTour();
  }

  private get heading(): number {
    return ((-this.yaw * 180 / Math.PI) % 360 + 360) % 360;
  }

  private emitView(): void {
    this.onViewChange({
      pointId: this.pointId,
      fov: this.camera.fov,
      sensitivity: this.sensitivity,
      heading: this.heading,
      pitch: this.pitch * 180 / Math.PI,
    });
  }

  private emitTour(): void {
    const point = TOUR_POINTS[this.pointId];
    const connection = getAvailableConnection(this.pointId, this.heading);
    this.activeConnection = connection;
    this.onTourChange({
      point,
      connection,
      nearestConnection: getNearestConnection(this.pointId, this.heading),
      ready: this.panorama.isPreviewReady,
      loading: this.pendingPanorama !== null,
      phase: this.timeline?.phase ?? 'idle',
      destination: this.walkingConnection?.to ?? null,
      progress: this.timeline?.phase === 'walking' ? smoothstep(this.timeline.progress) : this.timeline?.phase === 'arriving' ? 1 : 0,
      walkLoad: this.walkLoad,
      walkLoadMs: this.walkLoadMs,
    });
  }

  private readonly reportPanoramaProgress = (progress: PanoramaProgress): void => {
    const visibleId = this.pendingPanorama?.point.id ?? this.panorama?.point.id;
    if (!this.disposed && progress.pointId === visibleId) this.onPanoramaProgress(progress);
  };

  private readonly frame = (timestamp: number): void => {
    const elapsed = this.lastFrameTimestamp === null ? 0 : Math.min(0.05, (timestamp - this.lastFrameTimestamp) / 1000);
    this.lastFrameTimestamp = timestamp;
    if (!this.timeline && (this.joystickX !== 0 || this.joystickY !== 0)) {
      const rotation = cameraRotationDelta(this.joystickX, this.joystickY, elapsed, this.sensitivity);
      this.yaw += rotation.yaw;
      this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH,
        this.pitch + rotation.pitch));
      this.applyView();
    }
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    if (this.timeline && this.timeline.phase !== 'loading') this.renderWalk(elapsed);
    else this.renderer.render(this.panorama.scene, this.camera);
    const fps = this.fpsMeter.frame(timestamp);
    if (fps === null) return;
    this.onMetrics({
      fps,
      drawingWidth: this.renderer.domElement.width,
      drawingHeight: this.renderer.domElement.height,
      drawCalls: this.renderer.info.render.calls,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
    });
  };

  private renderWalk(elapsed: number): void {
    const timeline = this.timeline!;
    const sequence = this.sequence!;
    const connection = this.walkingConnection!;
    // O aviso de retrato cobre o tour: pausar o deslocamento até voltar à horizontal.
    const portrait = isMobileExperience() && window.innerWidth <= window.innerHeight;
    const finished = timeline.advance(portrait ? 0 : elapsed);
    const phaseProgress = smoothstep(timeline.progress);
    const targetFov = fitWalkFov(this.startFov, this.camera.aspect, sequence.route.aspect, sequence.route.verticalFov);
    if (timeline.phase === 'aligning') {
      this.yaw = this.startYaw + shortestAngle(this.startYaw, -connection.departureHeading * Math.PI / 180) * phaseProgress;
      this.pitch = this.startPitch * (1 - phaseProgress);
      this.updateFov(this.startFov + (targetFov - this.startFov) * phaseProgress);
      this.applyView();
      this.renderer.render(this.panorama.scene, this.camera);
      // A imagem entra somente após a câmera estar alinhada.
      if (finished) sequence.render(this.renderer, 0, this.camera.fov, this.camera.aspect);
    } else if (timeline.phase === 'walking') {
      this.updateFov(targetFov);
      this.renderer.clear();
      sequence.render(this.renderer, phaseProgress, targetFov, this.camera.aspect);
      const percent = Math.floor(phaseProgress * 100);
      if (percent !== this.lastWalkPercent) { this.lastWalkPercent = percent; this.emitTour(); }
    } else {
      const fade = smoothstep(timeline.progress * 2);
      const restore = smoothstep((timeline.progress - 0.5) * 2);
      const restoreFov = this.followsDeviceDefaultFov ? getDefaultFov() : this.startFov;
      this.updateFov(targetFov + (restoreFov - targetFov) * restore);
      this.renderer.render(this.panorama.scene, this.camera);
      if (fade < 1) sequence.render(this.renderer, 1, targetFov, this.camera.aspect, 1 - fade);
    }
    if (!finished) return;
    if (timeline.phase === 'walking') {
      const previous = this.panorama;
      this.panorama = this.pendingPanorama!;
      this.pendingPanorama = null;
      this.pointId = connection.to;
      this.yaw = -connection.arrivalHeading * Math.PI / 180;
      this.pitch = 0;
      this.applyView();
      this.panorama.setActive(true);
      previous.dispose();
      this.onPanoramaProgress(this.panorama.progress);
    }
    timeline.next();
    if (timeline.phase === 'idle') {
      sequence.dispose();
      this.sequence = null;
      this.timeline = null;
      this.walkingConnection = null;
      this.joystickX = 0; this.joystickY = 0;
      this.resolveWalk?.();
      this.resolveWalk = null;
    }
    this.emitTour();
  }
}
