import { PerspectiveCamera, WebGLRenderer } from 'three';
import { Avatar } from './Avatar';
import { cameraRotationDelta } from './CameraJoystick';
import { CorridorWalk } from './CorridorWalk';
import { FpsMeter } from './FpsMeter';
import { Panorama, type LoadMode, type PanoramaProgress } from './Panorama';
import {
  TOUR_POINTS,
  getAvailableConnection,
  getConnection,
  getNearestConnection,
  type PointId,
  type TourConnection,
  type TourPoint,
} from './Tour';
import {
  AVATAR_IDLE_DISTANCE,
  BASE_WALK_SECONDS,
  MAX_ORBIT_PITCH,
  WalkTimeline,
  computeAlignDuration,
  computeOrbitCamera,
  sampleCorridorWalk,
  shortestAngle,
  smoothstep,
  stepAvatarFollow,
  type TransitionStyle,
  type WalkPhase,
} from './WalkMath';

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
  act: 1 | 2 | 3 | null;
  destination: PointId | null;
  progress: number;
  prepareMs: number | null;
}

const MAX_PIXEL_RATIO = 2;
const MOBILE_DEVICE_USER_AGENT = /Android|iPhone|iPad|iPod/i;
const MOBILE_VIEWPORT_MAX_SHORT_SIDE = 600;
const MOBILE_VIEWPORT_MAX_LONG_SIDE = 1200;
const MIN_FOV = 45;
const MAX_FOV = 90;
const MIN_WALK_FOV = 32;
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
  private readonly corridorWalk = new CorridorWalk();
  private readonly avatar = new Avatar();
  private panorama: Panorama;
  private pendingPanorama: Panorama | null = null;
  private readonly resizeObserver: ResizeObserver;
  private pointId: PointId = 'P0';
  private loadMode: LoadMode = 'visible';
  private yaw = 0;
  private pitch = 0;
  private sensitivity = 1;
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private lastPointerX = 0;
  private lastPointerY = 0;
  private lastPinchDistance: number | null = null;
  private joystickX = 0;
  private joystickY = 0;
  private lastFrameTimestamp: number | null = null;
  private idleTime = 0;
  private avatarHeading = TOUR_POINTS.P0.defaultHeading;
  private avatarLeadYaw = 0;
  private avatarTurnWeight = 0;
  private avatarTurnPhase = 0;
  private activeConnection: TourConnection | null = null;
  private followsDeviceDefaultFov = true;
  private running = false;
  private disposed = false;

  private timeline: WalkTimeline | null = null;
  private walkingConnection: TourConnection | null = null;
  private resolveWalk: (() => void) | null = null;
  private walkSpeed = 1;
  private transitionStyle: TransitionStyle = 'corridor';
  private alignStartYaw = 0;
  private alignStartPitch = 0;
  private alignStartAvatarYaw = 0;
  private alignStartLeadYaw = 0;
  private walkBaseFov = 75;
  private prepareMs: number | null = null;
  private lastWalkPercent = -1;
  private currentAct: 1 | 2 | 3 | null = null;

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
    const initialOrbit = computeOrbitCamera(this.yaw, this.pitch);
    this.camera.position.set(initialOrbit.x, initialOrbit.y, initialOrbit.z);
    this.camera.rotation.set(initialOrbit.pitch, initialOrbit.yaw, 0, 'YXZ');
    this.panorama = new Panorama(TOUR_POINTS.P0, this.camera, this.reportPanoramaProgress);
    this.panorama.setActive(true);
    this.syncIdleAvatar();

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

    const targetYaw = -connection.departureHeading * Math.PI / 180;
    const currentAvatarYaw = -this.avatarHeading * Math.PI / 180;
    const alignSeconds = computeAlignDuration(
      shortestAngle(this.yaw, targetYaw),
      this.pitch,
      shortestAngle(currentAvatarYaw, targetYaw),
    );
    const timeline = new WalkTimeline(BASE_WALK_SECONDS / this.walkSpeed, alignSeconds);
    const next = new Panorama(TOUR_POINTS[to], this.camera, this.reportPanoramaProgress);
    next.setLoadMode(this.loadMode);

    this.timeline = timeline;
    this.walkingConnection = connection;
    this.pendingPanorama = next;
    this.alignStartYaw = this.yaw;
    this.alignStartPitch = this.pitch;
    this.alignStartAvatarYaw = currentAvatarYaw;
    this.alignStartLeadYaw = this.avatarLeadYaw;
    this.walkBaseFov = this.camera.fov;
    this.prepareMs = null;
    this.lastWalkPercent = -1;
    this.currentAct = null;
    this.joystickX = 0;
    this.joystickY = 0;

    this.clearPointers();

    this.panorama.setActive(false);
    this.onPanoramaProgress(next.progress);
    this.emitTour();

    try {
      const startedAt = performance.now();
      await next.prepareArrival(this.renderer, connection.arrivalHeading);
      if (this.disposed) {
        next.dispose();
        return;
      }

      for (const tex of this.panorama.getFaceTextures()) {
        this.renderer.initTexture(tex);
      }
      this.prepareMs = performance.now() - startedAt;
      timeline.start();
      this.emitTour();
      await new Promise<void>((resolve) => {
        this.resolveWalk = resolve;
      });
    } catch (cause) {
      next.dispose();
      this.pendingPanorama = null;
      this.timeline = null;
      this.walkingConnection = null;
      this.currentAct = null;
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
    if (this.timeline) {
      this.joystickX = 0;
      this.joystickY = 0;
      return;
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    this.joystickX = x * scale;
    this.joystickY = y * scale;
  }

  setFov(value: number): void {
    if (this.timeline || !Number.isFinite(value)) return;
    this.followsDeviceDefaultFov = false;
    this.updateFov(value, MIN_FOV);
  }

  private updateFov(value: number, minAllowed = MIN_FOV): void {
    if (!Number.isFinite(value)) return;
    this.camera.fov = Math.max(minAllowed, Math.min(MAX_FOV, value));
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

  setWalkSpeed(value: number): void {
    if (!this.timeline && Number.isFinite(value)) {
      this.walkSpeed = Math.max(0.5, Math.min(1.6, value));
    }
  }

  setTransitionStyle(style: TransitionStyle): void {
    if (!this.timeline && (style === 'corridor' || style === 'zoom')) {
      this.transitionStyle = style;
    }
  }

  setAvatarVisible(visible: boolean): void {
    this.avatar.setVisible(visible);
  }

  resetView(): void {
    if (this.timeline) return;
    const defaultHeading = TOUR_POINTS[this.pointId].defaultHeading;
    this.yaw = -defaultHeading * Math.PI / 180;
    this.pitch = 0;
    this.avatarHeading = defaultHeading;
    this.avatarLeadYaw = 0;
    this.avatarTurnWeight = 0;
    this.avatarTurnPhase = 0;
    this.followsDeviceDefaultFov = true;
    this.updateFov(getDefaultFov());
    this.applyView();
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
    this.corridorWalk.dispose();
    this.avatar.dispose();
    this.timeline = null;
    this.walkingConnection = null;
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

  private clearPointers(): void {
    for (const pointerId of this.activePointers.keys()) {
      if (this.renderer.domElement.hasPointerCapture(pointerId)) {
        this.renderer.domElement.releasePointerCapture(pointerId);
      }
    }
    this.activePointers.clear();
    this.lastPinchDistance = null;
  }

  private getPinchDistance(): number | null {
    if (this.activePointers.size !== 2) return null;
    const [first, second] = this.activePointers.values();
    return Math.hypot(second.x - first.x, second.y - first.y);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.timeline || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (this.activePointers.size >= 2 && !this.activePointers.has(event.pointerId)) return;
    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.renderer.domElement.setPointerCapture(event.pointerId);
    if (this.activePointers.size === 1) {
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this.lastPinchDistance = null;
    } else if (this.activePointers.size === 2) {
      this.lastPinchDistance = this.getPinchDistance();
    }
    event.preventDefault();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.timeline || !this.activePointers.has(event.pointerId)) return;
    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.activePointers.size === 2) {
      const distance = this.getPinchDistance();
      if (distance !== null && this.lastPinchDistance !== null) {
        const delta = this.lastPinchDistance - distance;
        this.setFov(this.camera.fov + delta * 0.15);
      }
      this.lastPinchDistance = distance;
      event.preventDefault();
      return;
    }

    if (this.activePointers.size !== 1) return;
    const dx = event.clientX - this.lastPointerX;
    const dy = event.clientY - this.lastPointerY;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.yaw += dx * DRAG_RADIANS_PER_PIXEL * this.sensitivity;
    this.pitch = Math.max(-MAX_ORBIT_PITCH, Math.min(MAX_ORBIT_PITCH, this.pitch + dy * DRAG_RADIANS_PER_PIXEL * this.sensitivity));
    this.applyView();
    event.preventDefault();
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (!this.activePointers.has(event.pointerId)) return;
    this.activePointers.delete(event.pointerId);
    this.lastPinchDistance = null;
    if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    }
    if (this.activePointers.size === 1) {
      const [remaining] = this.activePointers.values();
      this.lastPointerX = remaining.x;
      this.lastPointerY = remaining.y;
    }
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (this.timeline) return;
    const multiplier = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 12 : 1;
    this.setFov(this.camera.fov + event.deltaY * multiplier * 0.03);
  };

  private applyOrbitCamera(distance = AVATAR_IDLE_DISTANCE): void {
    const orbit = computeOrbitCamera(this.yaw, this.pitch, distance);
    this.pitch = orbit.pitch;
    this.camera.position.set(orbit.x, orbit.y, orbit.z);
    this.camera.rotation.set(orbit.pitch, orbit.yaw, 0, 'YXZ');
    this.panorama.syncCamera();
  }

  private syncIdleAvatar(walkWeight = 0, stridePhase = 0, lookYaw = 0, lookPitch = 0): void {
    this.avatar.update({
      x: 0,
      z: 0,
      headingDeg: this.avatarHeading,
      walkWeight,
      stridePhase,
      idleTime: this.idleTime,
      lookYaw,
      lookPitch,
    });
  }

  private applyView(): void {
    this.yaw = ((this.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    this.applyOrbitCamera();
    this.panorama.viewChanged();
    this.emitView();
    if (!this.timeline && getAvailableConnection(this.pointId, this.heading) !== this.activeConnection) {
      this.emitTour();
    }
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
    const phase = this.timeline?.phase ?? 'idle';
    this.onTourChange({
      point,
      connection,
      nearestConnection: getNearestConnection(this.pointId, this.heading),
      ready: this.panorama.isPreviewReady,
      loading: this.pendingPanorama !== null,
      phase,
      act: phase === 'walking' ? this.currentAct : null,
      destination: this.walkingConnection?.to ?? null,
      progress: phase === 'walking' ? this.timeline!.progress : 0,
      prepareMs: this.prepareMs,
    });
  }

  private readonly reportPanoramaProgress = (progress: PanoramaProgress): void => {
    const visibleId = this.pendingPanorama?.point.id ?? this.panorama?.point.id;
    if (!this.disposed && progress.pointId === visibleId) this.onPanoramaProgress(progress);
  };

  private renderAvatarOverlay(): void {
    if (!this.avatar.isVisible) return;
    const previousAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.renderer.clearDepth();
    this.renderer.render(this.avatar.scene, this.camera);
    this.renderer.autoClear = previousAutoClear;
  }

  private readonly frame = (timestamp: number): void => {
    const elapsed = this.lastFrameTimestamp === null ? 0 : Math.min(0.05, (timestamp - this.lastFrameTimestamp) / 1000);
    this.lastFrameTimestamp = timestamp;
    this.idleTime += elapsed;

    if (!this.timeline && (this.joystickX !== 0 || this.joystickY !== 0)) {
      const rotation = cameraRotationDelta(this.joystickX, this.joystickY, elapsed, this.sensitivity);
      this.yaw += rotation.yaw;
      this.pitch = Math.max(-MAX_ORBIT_PITCH, Math.min(MAX_ORBIT_PITCH, this.pitch + rotation.pitch));
      this.applyView();
    }

    this.renderer.info.autoReset = false;
    this.renderer.info.reset();

    if (this.timeline && this.timeline.phase !== 'loading') {
      this.renderWalkFrame(elapsed);
    } else {
      if (!this.timeline) {
        const follow = stepAvatarFollow(
          -this.avatarHeading * Math.PI / 180,
          this.yaw,
          elapsed,
          this.avatarTurnWeight,
          this.avatarTurnPhase,
        );
        this.avatarHeading = ((-follow.avatarYaw * 180 / Math.PI) % 360 + 360) % 360;
        this.avatarLeadYaw = follow.leadYaw;
        this.avatarTurnWeight = follow.turnStepWeight;
        this.avatarTurnPhase = follow.turnStridePhase;
      }
      this.panorama.syncCamera();
      this.syncIdleAvatar(this.avatarTurnWeight, this.avatarTurnPhase, this.avatarLeadYaw, this.pitch);
      this.renderer.render(this.panorama.scene, this.camera);
      this.renderAvatarOverlay();
    }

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

  private renderWalkFrame(elapsed: number): void {
    const timeline = this.timeline!;
    const connection = this.walkingConnection!;
    const next = this.pendingPanorama!;
    const portrait = isMobileExperience() && window.innerWidth <= window.innerHeight;
    const finished = timeline.advance(portrait ? 0 : elapsed);

    if (timeline.phase === 'aligning') {
      const t = smoothstep(timeline.progress);
      const targetYaw = -connection.departureHeading * Math.PI / 180;
      const avatarDelta = shortestAngle(this.alignStartAvatarYaw, targetYaw);
      const avatarYaw = this.alignStartAvatarYaw + avatarDelta * t;
      this.avatarHeading = ((-avatarYaw * 180 / Math.PI) % 360 + 360) % 360;

      this.yaw = this.alignStartYaw + shortestAngle(this.alignStartYaw, targetYaw) * t;
      this.pitch = this.alignStartPitch * (1 - t);
      this.applyView();

      const turnRatio = Math.min(1, Math.abs(avatarDelta) / (Math.PI / 3));
      const pivotWeight = Math.max(
        this.avatarTurnWeight * (1 - t),
        0.34 * turnRatio * Math.sin(Math.PI * timeline.progress),
      );
      this.syncIdleAvatar(pivotWeight, timeline.progress * Math.PI, this.alignStartLeadYaw * (1 - t), this.pitch);
      this.renderer.render(this.panorama.scene, this.camera);
      this.renderAvatarOverlay();

      if (finished) {
        this.avatarHeading = connection.departureHeading;
        this.avatarLeadYaw = 0;
        this.avatarTurnWeight = 0;
        this.avatarTurnPhase = 0;
        timeline.next();
        this.currentAct = 1;
        this.emitTour();
      }
      return;
    }

    // Fase 'walking': coreografia contínua em 3 atos com projeção 3D e avatar articulado no centro (0, 0, 0).
    const sample = sampleCorridorWalk(timeline.progress, this.transitionStyle);
    const depYaw = -connection.departureHeading * Math.PI / 180;
    const arrYaw = -connection.arrivalHeading * Math.PI / 180;
    const currentYaw = depYaw + shortestAngle(depYaw, arrYaw) * sample.blend;
    const currentHeading = ((-currentYaw * 180 / Math.PI) % 360 + 360) % 360;

    const baseFov = this.followsDeviceDefaultFov ? getDefaultFov() : this.walkBaseFov;
    this.updateFov(baseFov + sample.fovDelta, MIN_WALK_FOV);

    const rightX = Math.cos(currentYaw);
    const rightZ = -Math.sin(currentYaw);
    const orbit = computeOrbitCamera(currentYaw, 0, sample.avatarDistance);
    this.camera.position.set(
      orbit.x + rightX * sample.bobX,
      orbit.y + sample.bobY,
      orbit.z + rightZ * sample.bobX,
    );
    this.camera.rotation.set(0, currentYaw, 0, 'YXZ');
    this.yaw = currentYaw;
    this.pitch = 0;

    const yawA = (-connection.departureHeading - this.panorama.point.panoramaYaw) * Math.PI / 180;
    const yawB = (-connection.arrivalHeading - next.point.panoramaYaw) * Math.PI / 180;

    this.corridorWalk.render(this.renderer, {
      facesA: this.panorama.getFaceTextures(),
      facesB: next.getFaceTextures(),
      yawA,
      yawB,
      fov: this.camera.fov,
      aspect: this.camera.aspect,
      style: this.transitionStyle,
      sample,
    });

    this.avatar.update({
      x: 0,
      z: 0,
      headingDeg: currentHeading,
      walkWeight: sample.avatarWalkWeight,
      stridePhase: sample.stridePhase,
      idleTime: this.idleTime,
    });
    this.renderAvatarOverlay();

    const percent = Math.floor(timeline.progress * 100);
    if (percent !== this.lastWalkPercent || sample.act !== this.currentAct) {
      this.lastWalkPercent = percent;
      this.currentAct = sample.act;
      this.emitTour();
    }

    if (!finished) return;

    // Chegada exata em zOffsetB = 0: troca indetectável para o cubemap 360° de destino.
    const previous = this.panorama;
    this.panorama = next;
    this.pendingPanorama = null;
    this.pointId = connection.to;
    this.yaw = arrYaw;
    this.pitch = 0;
    this.avatarHeading = connection.arrivalHeading;
    this.avatarLeadYaw = 0;
    this.avatarTurnWeight = 0;
    this.avatarTurnPhase = 0;
    const restoredFov = this.followsDeviceDefaultFov ? getDefaultFov() : this.walkBaseFov;
    this.updateFov(restoredFov, MIN_FOV);
    this.applyView();
    this.syncIdleAvatar();
    this.panorama.setActive(true);
    previous.dispose();
    this.onPanoramaProgress(this.panorama.progress);

    timeline.next();
    this.timeline = null;
    this.walkingConnection = null;
    this.currentAct = null;
    this.joystickX = 0;
    this.joystickY = 0;
    this.resolveWalk?.();
    this.resolveWalk = null;
    this.emitTour();
  }
}
