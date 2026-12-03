import {
  BackSide,
  BoxGeometry,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Texture,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { ResourceScope, type DisposableResource } from './ResourceScope';
import type { TourPoint } from './Tour';

type FaceState = 'waiting' | 'preview' | 'loading' | 'full' | 'failed';
export type LoadMode = 'visible' | 'all';

export interface PanoramaProgress {
  pointId: TourPoint['id'];
  previewReady: boolean;
  previewMs: number | null;
  fullFaces: number;
  loadingFaces: number;
  failedFaces: number;
  loadedBytes: number;
  mode: LoadMode;
}

class ImageTexture implements DisposableResource {
  constructor(readonly texture: Texture, private readonly releaseImage: () => void) {}

  dispose(): void {
    this.texture.dispose();
    this.releaseImage();
  }
}

/** Um cubemap de seis faces independentes permite refinar apenas as faces visíveis. */
export class Panorama {
  readonly scene = new Scene();
  private readonly resources = new ResourceScope();
  private readonly materials: MeshBasicMaterial[];
  private readonly mesh: Mesh;
  private readonly controller = new AbortController();
  private readonly states: FaceState[];
  private readonly faceTextures: Array<ImageTexture | null>;
  private readonly ray = new Vector3();
  private readonly inverseOrientation = new Quaternion();
  private mode: LoadMode = 'visible';
  private active = false;
  private previewReady = false;
  private previewMs: number | null = null;
  private loadedBytes = 0;
  private activeLoads = 0;
  private disposed = false;

  constructor(
    readonly point: TourPoint,
    private readonly camera: PerspectiveCamera,
    private readonly onProgress: (progress: PanoramaProgress) => void,
  ) {
    this.states = point.panorama.map(() => 'waiting');
    this.faceTextures = point.panorama.map(() => null);
    this.scene.background = new Color(0x0d1119);
    const geometry = this.resources.track(new BoxGeometry(40, 40, 40));
    this.materials = point.panorama.map(() => this.resources.track(new MeshBasicMaterial({ side: BackSide, depthWrite: false })));
    this.mesh = new Mesh(geometry, this.materials);
    this.mesh.position.copy(this.camera.position);
    this.mesh.rotation.y = point.panoramaYaw * Math.PI / 180;
    this.inverseOrientation.copy(this.mesh.quaternion).invert();
    this.mesh.visible = false;
    this.scene.add(this.mesh);
    this.emitProgress();
  }

  async loadPreview(): Promise<void> {
    const startedAt = performance.now();
    const results = await Promise.allSettled(this.point.panorama.map((face) => this.loadTexture(face.preview)));
    if (this.disposed || results.some((result) => result.status === 'rejected')) {
      for (const result of results) {
        if (result.status === 'fulfilled') result.value.resource.dispose();
      }
      if (!this.disposed) throw new Error(`Não foi possível carregar as seis faces da prévia de ${this.point.id}.`);
      return;
    }

    for (const [index, result] of results.entries()) {
      if (result.status !== 'fulfilled') continue;
      this.faceTextures[index] = this.resources.track(result.value.resource);
      this.materials[index].map = result.value.resource.texture;
      this.materials[index].needsUpdate = true;
      this.loadedBytes += result.value.bytes;
      this.states[index] = 'preview';
    }

    this.mesh.visible = true;
    this.previewReady = true;
    this.previewMs = performance.now() - startedAt;
    this.emitProgress();
    this.pump();
  }

  setLoadMode(mode: LoadMode): void {
    this.mode = mode;
    this.emitProgress();
    this.pump();
  }

  /** Garante a prévia e refina antecipadamente as faces visíveis na direção de chegada para evitar troca borrada. */
  async prepareArrival(renderer: WebGLRenderer, arrivalHeading: number): Promise<void> {
    await this.loadPreview();
    if (this.disposed) return;

    const savedQuaternion = this.camera.quaternion.clone();
    const arrivalYaw = -arrivalHeading * Math.PI / 180;
    this.camera.rotation.set(0, arrivalYaw, 0, 'YXZ');
    const priorityFaces = this.visibleFaces();
    this.camera.quaternion.copy(savedQuaternion);

    const targets = priorityFaces.slice(0, 4);
    for (let i = 0; i < targets.length && !this.disposed; i += 2) {
      const batch: Promise<void>[] = [];
      for (const faceIndex of targets.slice(i, i + 2)) {
        if (this.states[faceIndex] !== 'preview') continue;
        this.states[faceIndex] = 'loading';
        this.activeLoads += 1;
        batch.push(this.loadFullFace(faceIndex));
      }
      await Promise.all(batch);
    }

    if (this.disposed) return;
    for (const face of this.faceTextures) {
      if (face) renderer.initTexture(face.texture);
    }
  }

  getFaceTextures(): readonly Texture[] {
    return this.materials.map((material) => material.map!);
  }

  setActive(active: boolean): void {
    this.active = active;
    this.pump();
  }

  get isPreviewReady(): boolean {
    return this.previewReady;
  }

  get progress(): PanoramaProgress {
    return {
      pointId: this.point.id,
      previewReady: this.previewReady,
      previewMs: this.previewMs,
      fullFaces: this.states.filter((state) => state === 'full').length,
      loadingFaces: this.activeLoads,
      failedFaces: this.states.filter((state) => state === 'failed').length,
      loadedBytes: this.loadedBytes,
      mode: this.mode,
    };
  }

  syncCamera(): void {
    this.mesh.position.copy(this.camera.position);
  }

  viewChanged(): void {
    this.mesh.position.copy(this.camera.position);
    this.pump();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.controller.abort();
    this.scene.clear();
    this.resources.dispose();
  }

  private async loadTexture(url: string): Promise<{ resource: ImageTexture; bytes: number }> {
    const response = await fetch(url, { signal: this.controller.signal });
    if (!response.ok) throw new Error(`Falha HTTP ${response.status} em ${url}`);
    const blob = await response.blob();
    let image: ImageBitmap | HTMLImageElement | null = null;
    let releaseImage = () => {};
    let bitmapFlipped = false;

    if (typeof createImageBitmap === 'function') {
      try {
        // ImageBitmap ignora Texture.flipY no upload WebGL; alinhar com os UV da BoxGeometry.
        const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
        image = bitmap;
        releaseImage = () => bitmap.close();
        bitmapFlipped = true;
      } catch {
        // Alguns WebViews não aceitam imageOrientation; usar a imagem HTML normal.
      }
    }

    if (!image) {
      const objectUrl = URL.createObjectURL(blob);
      const htmlImage = new Image();
      try {
        htmlImage.src = objectUrl;
        await htmlImage.decode();
      } catch (cause) {
        URL.revokeObjectURL(objectUrl);
        throw cause;
      }
      image = htmlImage;
      releaseImage = () => {
        htmlImage.src = '';
        URL.revokeObjectURL(objectUrl);
      };
    }

    const texture = new Texture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.flipY = !bitmapFlipped;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return { resource: new ImageTexture(texture, releaseImage), bytes: blob.size };
  }

  private pump(): void {
    if (this.disposed || !this.previewReady || !this.active) return;
    const prioritized = this.visibleFaces();
    if (this.mode === 'all') {
      for (let index = 0; index < this.point.panorama.length; index += 1) {
        if (!prioritized.includes(index)) prioritized.push(index);
      }
    }

    let started = false;
    for (const index of prioritized) {
      if (this.activeLoads >= 2) break;
      if (this.states[index] !== 'preview') continue;
      this.states[index] = 'loading';
      this.activeLoads += 1;
      started = true;
      void this.loadFullFace(index);
    }
    if (started) this.emitProgress();
  }

  private async loadFullFace(index: number): Promise<void> {
    try {
      const result = await this.loadTexture(this.point.panorama[index].full);
      if (this.disposed) {
        result.resource.dispose();
        return;
      }

      const old = this.faceTextures[index];
      this.faceTextures[index] = this.resources.track(result.resource);
      this.materials[index].map = result.resource.texture;
      this.materials[index].needsUpdate = true;
      if (old) this.resources.release(old);
      this.loadedBytes += result.bytes;
      this.states[index] = 'full';
    } catch (cause) {
      if (!this.disposed) {
        console.warn(`Não foi possível refinar a face ${this.point.panorama[index].name} de ${this.point.id}.`, cause);
        this.states[index] = 'failed';
      }
    } finally {
      this.activeLoads -= 1;
      if (!this.disposed) {
        this.emitProgress();
        this.pump();
      }
    }
  }

  private visibleFaces(): number[] {
    this.camera.updateMatrixWorld();
    const counts = this.point.panorama.map(() => 0);
    for (const y of [-1, -0.5, 0, 0.5, 1]) {
      for (const x of [-1, -0.5, 0, 0.5, 1]) {
        this.ray
          .set(x, y, 0.5)
          .unproject(this.camera)
          .sub(this.camera.position)
          .normalize()
          .applyQuaternion(this.inverseOrientation);
        const { x: dx, y: dy, z: dz } = this.ray;
        const ax = Math.abs(dx);
        const ay = Math.abs(dy);
        const az = Math.abs(dz);
        const index = ax >= ay && ax >= az ? (dx >= 0 ? 0 : 1)
          : ay >= az ? (dy >= 0 ? 2 : 3) : (dz >= 0 ? 4 : 5);
        counts[index] += 1;
      }
    }
    return counts.map((count, index) => ({ count, index }))
      .filter(({ count }) => count > 0)
      .sort((left, right) => right.count - left.count)
      .map(({ index }) => index);
  }

  private emitProgress(): void {
    this.onProgress(this.progress);
  }
}
