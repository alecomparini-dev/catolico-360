import * as THREE from 'three';
import { LruCache } from '@shared/utils/LruCache';

const CUBEMAP_FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'] as const;
const DEFAULT_MAX_CACHED_CUBEMAPS = 6;

export interface CubemapLoadRequest {
  readonly basePath: string;
  readonly format: string;
  readonly anisotropy: number;
  readonly cacheBuster?: number | string | null;
}

export interface CubemapTextureCacheOptions {
  readonly maxEnvironments?: number;
  readonly textureLoader?: Pick<THREE.TextureLoader, 'load'>;
}

function disposeMaterials(materials: THREE.MeshBasicMaterial[]): void {
  for (const mat of materials) {
    if (mat.map) {
      mat.map.dispose();
    }
    mat.dispose();
  }
}

/**
 * Cache LRU de materiais/texturas de cubemap (6 faces) na GPU.
 * Permite trocar de ambiente com frequência sem baixar, decodificar ou reenviar
 * as 6 texturas WebP para a GPU toda vez que o usuário retorna a uma sala.
 */
export class CubemapTextureCache {
  private readonly cache: LruCache<string, THREE.MeshBasicMaterial[]>;
  private readonly textureLoader: Pick<THREE.TextureLoader, 'load'>;

  constructor(options: CubemapTextureCacheOptions = {}) {
    this.textureLoader = options.textureLoader ?? new THREE.TextureLoader();
    this.cache = new LruCache<string, THREE.MeshBasicMaterial[]>({
      maxEntries: options.maxEnvironments ?? DEFAULT_MAX_CACHED_CUBEMAPS,
      onEvict: (_key, materials) => {
        disposeMaterials(materials);
      },
    });
  }

  static buildKey(basePath: string, format: string): string {
    return `${basePath.replace(/\/+$/, '')}|${format.toLowerCase()}`;
  }

  get size(): number {
    return this.cache.size;
  }

  getOrLoad(request: CubemapLoadRequest): THREE.MeshBasicMaterial[] {
    const normalizedPath = request.basePath.replace(/\/+$/, '');
    const key = CubemapTextureCache.buildKey(normalizedPath, request.format);

    if (request.cacheBuster) {
      this.cache.delete(key);
    } else {
      const cached = this.cache.get(key);
      if (cached) {
        return cached;
      }
    }

    const suffix = request.cacheBuster ? `?v=${request.cacheBuster}` : '';
    const materials = CUBEMAP_FACES.map((face) => {
      const texture = this.textureLoader.load(
        `${normalizedPath}/${face}.${request.format}${suffix}`,
      );
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = request.anisotropy;
      return new THREE.MeshBasicMaterial({ map: texture, depthWrite: false });
    });

    this.cache.set(key, materials);
    return materials;
  }

  invalidate(basePath: string, format: string): void {
    this.cache.delete(CubemapTextureCache.buildKey(basePath, format));
  }

  disposeAll(): void {
    this.cache.clear();
  }
}
