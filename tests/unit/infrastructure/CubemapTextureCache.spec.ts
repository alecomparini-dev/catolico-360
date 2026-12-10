import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CubemapTextureCache } from '@infrastructure/three/panorama/CubemapTextureCache';

function createMockTextureLoader() {
  const createdTextures: THREE.Texture[] = [];
  const load = vi.fn((_url: string) => {
    const texture = new THREE.Texture();
    vi.spyOn(texture, 'dispose');
    createdTextures.push(texture);
    return texture;
  });
  return { load, createdTextures };
}

describe('CubemapTextureCache', () => {
  it('reutiliza os 6 materiais/texturas ao retornar para um ambiente já carregado', () => {
    const loader = createMockTextureLoader();
    const cache = new CubemapTextureCache({ maxEnvironments: 4, textureLoader: loader });

    const first = cache.getOrLoad({
      basePath: '/environments/sala/cubemap',
      format: 'webp',
      anisotropy: 8,
    });
    const second = cache.getOrLoad({
      basePath: '/environments/sala/cubemap/',
      format: 'webp',
      anisotropy: 8,
    });

    expect(first).toBe(second);
    expect(first).toHaveLength(6);
    expect(loader.load).toHaveBeenCalledTimes(6);
  });

  it('invalida e descarta texturas antigas quando cacheBuster é informado', () => {
    const loader = createMockTextureLoader();
    const cache = new CubemapTextureCache({ maxEnvironments: 4, textureLoader: loader });

    const first = cache.getOrLoad({
      basePath: '/environments/sala/cubemap',
      format: 'webp',
      anisotropy: 8,
    });
    const firstTextures = first.map((m) => m.map!);

    const reloaded = cache.getOrLoad({
      basePath: '/environments/sala/cubemap',
      format: 'webp',
      anisotropy: 8,
      cacheBuster: 12345,
    });

    expect(reloaded).not.toBe(first);
    expect(loader.load).toHaveBeenCalledTimes(12);
    for (const tex of firstTextures) {
      expect(tex.dispose).toHaveBeenCalledTimes(1);
    }
  });

  it('descarta o ambiente menos recente (LRU) ao exceder maxEnvironments', () => {
    const loader = createMockTextureLoader();
    const cache = new CubemapTextureCache({ maxEnvironments: 2, textureLoader: loader });

    const sala = cache.getOrLoad({
      basePath: '/environments/sala/cubemap',
      format: 'webp',
      anisotropy: 4,
    });
    cache.getOrLoad({
      basePath: '/environments/capela/cubemap',
      format: 'webp',
      anisotropy: 4,
    });
    cache.getOrLoad({
      basePath: '/environments/sacristia/cubemap',
      format: 'webp',
      anisotropy: 4,
    });

    expect(cache.size).toBe(2);
    for (const mat of sala) {
      expect(mat.map?.dispose).toHaveBeenCalledTimes(1);
    }
  });
});
