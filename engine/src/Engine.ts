import { PerspectiveCamera, WebGLRenderer } from 'three';
import { createFoundationScene } from './createFoundationScene';
import { FpsMeter } from './FpsMeter';
import { ResourceScope } from './ResourceScope';

export interface EngineMetrics {
  fps: number;
  drawingWidth: number;
  drawingHeight: number;
  drawCalls: number;
  geometries: number;
  textures: number;
}

const MAX_PIXEL_RATIO = 2;

export class Engine {
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(65, 1, 0.1, 100);
  private readonly resources = new ResourceScope();
  private readonly fpsMeter = new FpsMeter();
  private readonly foundationScene;
  private readonly resizeObserver: ResizeObserver;
  private lastFrameAt = 0;
  private running = false;
  private disposed = false;

  constructor(
    private readonly viewport: HTMLElement,
    private readonly onMetrics: (metrics: EngineMetrics) => void,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.foundationScene = createFoundationScene(this.resources);
    this.camera.position.set(0, 0, 4.5);

    this.viewport.appendChild(this.renderer.domElement);
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.viewport);
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.resize();
  }

  start(): void {
    if (this.disposed || this.running || document.hidden) return;
    this.lastFrameAt = 0;
    this.fpsMeter.reset();
    this.renderer.setAnimationLoop(this.frame);
    this.running = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.running = false;
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.foundationScene.scene.clear();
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

  private readonly frame = (timestamp: number): void => {
    const delta = this.lastFrameAt === 0 ? 0 : Math.min((timestamp - this.lastFrameAt) / 1000, 0.05);
    this.lastFrameAt = timestamp;

    const { scene, marker } = this.foundationScene;
    marker.rotation.x += delta * 0.3;
    marker.rotation.y += delta * 0.55;
    this.renderer.render(scene, this.camera);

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
