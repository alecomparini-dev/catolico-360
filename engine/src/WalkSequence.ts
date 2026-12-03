import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, type WebGLRenderer } from 'three';
import { loadImageResource, type ImageResource } from './ImageResource';
import { ResourceScope } from './ResourceScope';
import type { WalkRoute } from './WalkData';
import { sampleWalk, type WalkMode } from './WalkMath';

export interface WalkLoadProgress { loaded: number; total: number; bytes: number; }

/** Duas imagens e dois mapas de movimento por frame; todo o trecho é preparado antes da saída. */
export class WalkSequence {
  private readonly resources = new ResourceScope();
  private readonly controller = new AbortController();
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private images: ImageResource[] = [];
  private forward: ImageResource[] = [];
  private backward: ImageResource[] = [];
  private disposed = false;
  private loaded = 0;
  private bytes = 0;

  constructor(readonly route: WalkRoute, private readonly mode: WalkMode) {
    this.material = this.resources.track(new ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true,
      uniforms: {
        imageA: { value: null }, imageB: { value: null }, forwardFlow: { value: null }, backwardFlow: { value: null },
        amount: { value: 0 }, opacity: { value: 1 }, uvScale: { value: new Vector2(1, 1) },
        flowRange: { value: route.flowRange }, useFlow: { value: mode === 'flow' ? 1 : 0 },
      },
      vertexShader: `varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D imageA, imageB, forwardFlow, backwardFlow;
        uniform float amount, opacity, flowRange, useFlow;
        uniform vec2 uvScale;
        varying vec2 vUv;
        vec2 flow(sampler2D map, vec2 uv) {
          vec2 encoded = texture2D(map, clamp(uv, 0.001, 0.999)).rg;
          return (encoded * 255.0 - 128.0) / 127.0 * flowRange * vec2(1.0, -1.0);
        }
        void main() {
          vec2 uv = (vUv - 0.5) * uvScale + 0.5;
          vec2 a = uv;
          vec2 b = uv;
          if (useFlow > 0.5) {
            // Aproxima a inversa do campo nos dois sentidos, preservando os extremos.
            for (int i = 0; i < 3; i++) {
              a = uv - amount * flow(forwardFlow, a);
              b = uv - (1.0 - amount) * flow(backwardFlow, b);
            }
          }
          vec4 ca = texture2D(imageA, clamp(a, 0.001, 0.999));
          vec4 cb = texture2D(imageB, clamp(b, 0.001, 0.999));
          float wa = (1.0 - amount);
          float wb = amount;
          if (useFlow > 0.5) {
            // Reduz duplicações quando um objeto só possui correspondência em uma vista.
            wa *= max(0.02, texture2D(forwardFlow, clamp(a, 0.001, 0.999)).b);
            wb *= max(0.02, texture2D(backwardFlow, clamp(b, 0.001, 0.999)).b);
          }
          gl_FragColor = vec4((ca.rgb * wa + cb.rgb * wb) / max(0.001, wa + wb), opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.scene.add(new Mesh(this.resources.track(new PlaneGeometry(2, 2)), this.material));
  }

  async load(renderer: WebGLRenderer, onProgress: (progress: WalkLoadProgress) => void): Promise<void> {
    const jobs = [
      ...this.route.frames.map((url, i) => ({ url, i, target: this.images, data: false })),
      ...(this.mode === 'flow' ? [
        ...this.route.forwardFlows.map((url, i) => ({ url, i, target: this.forward, data: true })),
        ...this.route.backwardFlows.map((url, i) => ({ url, i, target: this.backward, data: true })),
      ] : []),
    ];
    const report = () => onProgress({ loaded: this.loaded, total: jobs.length, bytes: this.bytes });
    report();
    let cursor = 0;
    const worker = async () => {
      while (cursor < jobs.length && !this.disposed) {
        const job = jobs[cursor++];
        const resource = await loadImageResource(job.url, this.controller.signal, job.data);
        if (this.disposed) { resource.dispose(); return; }
        this.resources.track(resource);
        job.target[job.i] = resource;
        renderer.initTexture(resource.texture);
        this.bytes += resource.bytes;
        this.loaded++;
        report();
      }
    };
    // Observar todas as tarefas evita recursos órfãos quando um pedido falha.
    const results = await Promise.allSettled(Array.from({ length: 3 }, async () => {
      try { await worker(); } catch (cause) { this.controller.abort(); throw cause; }
    }));
    const failure = results.find((result) => result.status === 'rejected');
    if (failure?.status === 'rejected') { this.dispose(); throw failure.reason; }
  }

  render(renderer: WebGLRenderer, progress: number, fov: number, aspect: number, opacity = 1): void {
    const { index, mix } = sampleWalk(progress, this.route.positions);
    const u = this.material.uniforms;
    u.imageA.value = this.images[index].texture;
    u.imageB.value = this.images[index + 1].texture;
    u.forwardFlow.value = this.forward[index]?.texture ?? this.images[index].texture;
    u.backwardFlow.value = this.backward[index]?.texture ?? this.images[index + 1].texture;
    u.amount.value = mix;
    u.opacity.value = opacity;
    const scale = Math.tan(fov * Math.PI / 360) / Math.tan(this.route.verticalFov * Math.PI / 360);
    u.uvScale.value.set(Math.min(1, scale * aspect / this.route.aspect), Math.min(1, scale));
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.scene, this.camera);
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.controller.abort();
    this.scene.clear();
    this.resources.dispose();
    this.images = []; this.forward = []; this.backward = [];
  }
}
