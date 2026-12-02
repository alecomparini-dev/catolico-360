import { PerspectiveCamera, WebGLRenderer } from 'three';
import { FpsMeter } from './FpsMeter';
import { P0Panorama, type LoadMode, type PanoramaProgress } from './P0Panorama';
import { ResourceScope } from './ResourceScope';

export interface EngineMetrics {
  fps: number;
  drawingWidth: number;
  drawingHeight: number;
  drawCalls: number;
  geometries: number;
  textures: number;
}

export interface ViewState {
  fov: number;
  sensitivity: number;
  heading: number;
  pitch: number;
}

const MAX_PIXEL_RATIO = 2;
const MOBILE_DEVICE_USER_AGENT = /Android|iPhone|iPad|iPod/i;
const MOBILE_VIEWPORT_MAX_SHORT_SIDE = 600;
const MOBILE_VIEWPORT_MAX_LONG_SIDE = 1200;
const MIN_FOV = 45;
const MAX_FOV = 90;
const MAX_PITCH = Math.PI / 2 - 0.005;
const DRAG_RADIANS_PER_PIXEL = 0.003;

function isMobileExperience(): boolean {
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
  private readonly resources = new ResourceScope();
  private readonly fpsMeter = new FpsMeter();
  private readonly panorama: P0Panorama;
  private readonly resizeObserver: ResizeObserver;
  private yaw = 0;
  private pitch = 0;
  private sensitivity = 1;
  private activePointer: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private followsDeviceDefaultFov = true;
  private running = false;
  private disposed = false;

  constructor(
    private readonly viewport: HTMLElement,
    private readonly onMetrics: (metrics: EngineMetrics) => void,
    onPanoramaProgress: (progress: PanoramaProgress) => void,
    private readonly onViewChange: (view: ViewState) => void,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.setAttribute('role', 'presentation');
    this.camera.rotation.order = 'YXZ';
    this.panorama = new P0Panorama(this.resources, this.camera, onPanoramaProgress);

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
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  async loadPanorama(): Promise<void> {
    await this.panorama.loadPreview();
  }

  start(): void {
    if (this.disposed || this.running || document.hidden) return;
    this.fpsMeter.reset();
    this.renderer.setAnimationLoop(this.frame);
    this.running = true;
  }

  setFov(value: number): void {
    if (!Number.isFinite(value)) return;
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
    this.panorama.setLoadMode(mode);
  }

  resetView(): void {
    this.yaw = 0;
    this.pitch = 0;
    this.followsDeviceDefaultFov = true;
    this.updateFov(getDefaultFov());
    this.applyView();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.running = false;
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
    this.resources.dispose();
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
    if (this.followsDeviceDefaultFov) {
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
    if (this.activePointer !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    this.activePointer = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    this.renderer.domElement.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointer) return;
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
  }

  private emitView(): void {
    this.onViewChange({
      fov: this.camera.fov,
      sensitivity: this.sensitivity,
      heading: ((-this.yaw * 180 / Math.PI) % 360 + 360) % 360,
      pitch: this.pitch * 180 / Math.PI,
    });
  }

  private readonly frame = (timestamp: number): void => {
    this.renderer.render(this.panorama.scene, this.camera);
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
}
