import { describe, expect, it, vi } from 'vitest';
import { LoadInitialEnvironmentUseCase } from '@application/use-cases/navigation/LoadInitialEnvironmentUseCase';
import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { TourConfig } from '@domain/entities/TourGraph';
import { EnvironmentNotFoundError, InvalidEnvironmentError } from '@domain/errors/DomainError';
import type { IEnvironmentReader } from '@domain/repositories/IEnvironmentRepository';
import type { ITourRepository } from '@domain/repositories/ITourRepository';
import { err, ok } from '@shared/types/Result';

const SAMPLE_TOUR: TourConfig = {
  schemaVersion: 1,
  startEnvironmentId: 'sala',
  environments: [
    {
      id: 'sala',
      name: 'Sala Principal',
      configPath: '/environments/sala/environment.json',
    },
    {
      id: 'capela',
      name: 'Capela',
      configPath: '/environments/capela/environment.json',
    },
  ],
  transitions: [],
};

const SAMPLE_ENV: EnvironmentConfig = {
  schemaVersion: 1,
  id: 'sala',
  name: 'Sala Principal',
  panorama: {
    type: 'cubemap',
    path: '/environments/sala/cubemap',
    format: 'webp',
    sphereRadius: 500,
  },
  camera: {
    defaultFov: 80,
    minFov: 20,
    maxFov: 90,
    minPolarAngleDeg: 45,
    initialPosition: { x: 1, y: 0.6, z: -1.2 },
    initialTarget: { x: 0, y: 0, z: 0 },
  },
  lighting: {
    hemisphere: { skyColor: '#ffffff', groundColor: '#8d6e53', intensity: 1.5 },
    directional: {
      color: '#ffffff',
      intensity: 1.6,
      position: { x: 200, y: 500, z: 250 },
      shadowOpacity: 0.4,
    },
  },
  floor: { y: -150, polygons: [] },
  mirrors: [],
  occluders: [],
  avatarCalibration: {
    height: 175,
    perspectiveCompPct: 15,
    walkSpeed: 130,
    cameraFollowHeightPct: 75,
  },
  spawnPoints: [
    {
      id: 'default',
      avatar: { position: { x: 0, y: -150, z: 0 }, yawDeg: 0 },
      camera: { yawDeg: 0, pitchDeg: 0, fov: 80 },
    },
  ],
};

describe('LoadInitialEnvironmentUseCase', () => {
  it('loads the startEnvironmentId ("sala") from tour.json when no id is requested', async () => {
    const tourRepo: ITourRepository = {
      load: vi.fn().mockResolvedValue(ok(SAMPLE_TOUR)),
    };
    const envReader: IEnvironmentReader = {
      loadByPath: vi.fn().mockResolvedValue(ok(SAMPLE_ENV)),
    };

    const useCase = new LoadInitialEnvironmentUseCase(tourRepo, envReader);
    const result = await useCase.execute();

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe('sala');
      expect(result.value.panorama.path).toBe('/environments/sala/cubemap');
    }
    expect(envReader.loadByPath).toHaveBeenCalledWith('/environments/sala/environment.json');
  });

  it('loads a requested environment id when provided', async () => {
    const capelaEnv: EnvironmentConfig = {
      ...SAMPLE_ENV,
      id: 'capela',
      name: 'Capela',
      panorama: { ...SAMPLE_ENV.panorama, path: '/environments/capela/cubemap' },
    };
    const tourRepo: ITourRepository = {
      load: vi.fn().mockResolvedValue(ok(SAMPLE_TOUR)),
    };
    const envReader: IEnvironmentReader = {
      loadByPath: vi.fn().mockResolvedValue(ok(capelaEnv)),
    };

    const useCase = new LoadInitialEnvironmentUseCase(tourRepo, envReader);
    const result = await useCase.execute('capela');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.panorama.path).toBe('/environments/capela/cubemap');
    }
    expect(envReader.loadByPath).toHaveBeenCalledWith('/environments/capela/environment.json');
  });

  it('returns EnvironmentNotFoundError when requested id does not exist in tour', async () => {
    const tourRepo: ITourRepository = {
      load: vi.fn().mockResolvedValue(ok(SAMPLE_TOUR)),
    };
    const envReader: IEnvironmentReader = {
      loadByPath: vi.fn(),
    };

    const useCase = new LoadInitialEnvironmentUseCase(tourRepo, envReader);
    const result = await useCase.execute('inexistente');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(EnvironmentNotFoundError);
    }
    expect(envReader.loadByPath).not.toHaveBeenCalled();
  });

  it('propagates tour loading error without calling environment reader', async () => {
    const tourRepo: ITourRepository = {
      load: vi.fn().mockResolvedValue(err(new InvalidEnvironmentError('tour inválido'))),
    };
    const envReader: IEnvironmentReader = {
      loadByPath: vi.fn(),
    };

    const useCase = new LoadInitialEnvironmentUseCase(tourRepo, envReader);
    const result = await useCase.execute();

    expect(result.ok).toBe(false);
    expect(envReader.loadByPath).not.toHaveBeenCalled();
  });
});
