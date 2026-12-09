import type { IPanoramaProcessorPort } from '@application/ports/IPanoramaProcessorPort';
import { CreateEnvironmentUseCase } from '@application/use-cases/studio/CreateEnvironmentUseCase';
import { ReplacePanoramaUseCase } from '@application/use-cases/studio/ReplacePanoramaUseCase';
import { SaveEnvironmentUseCase } from '@application/use-cases/studio/SaveEnvironmentUseCase';
import { SwitchEnvironmentUseCase } from '@application/use-cases/studio/SwitchEnvironmentUseCase';
import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { TourConfig } from '@domain/entities/TourGraph';
import { DuplicateEnvironmentError, EnvironmentNotFoundError } from '@domain/errors/DomainError';
import type {
  IEnvironmentReader,
  IEnvironmentWriter,
} from '@domain/repositories/IEnvironmentRepository';
import type { ITourWriter } from '@domain/repositories/ITourRepository';
import { createDefaultEnvironmentConfig } from '@domain/services/EnvironmentFactory';
import { ok } from '@shared/types/Result';
import { describe, expect, it, vi } from 'vitest';

const BASE_TOUR: TourConfig = {
  schemaVersion: 1,
  startEnvironmentId: 'sala',
  environments: [
    { id: 'sala', name: 'Sala Principal', configPath: '/environments/sala/environment.json' },
  ],
  transitions: [],
};

describe('Studio Environment Use Cases', () => {
  it('CreateEnvironmentUseCase uploads equirectangular, saves environment.json and updates tour.json', async () => {
    const panoramaProcessor: IPanoramaProcessorPort = {
      uploadAndGenerateCubemap: vi.fn().mockResolvedValue(
        ok({
          panorama: {
            type: 'cubemap',
            path: '/environments/capela-lateral/cubemap',
            format: 'webp',
            sphereRadius: 500,
          },
          generatedFiles: ['px.webp', 'nx.webp', 'py.webp', 'ny.webp', 'pz.webp', 'nz.webp'],
        }),
      ),
    };
    const envWriter: IEnvironmentWriter = {
      save: vi.fn().mockResolvedValue(ok(undefined)),
    };
    const tourWriter: ITourWriter = {
      save: vi.fn().mockResolvedValue(ok(undefined)),
    };

    const useCase = new CreateEnvironmentUseCase(panoramaProcessor, envWriter, tourWriter);
    const result = await useCase.execute({
      tour: BASE_TOUR,
      name: 'Capela Lateral',
      panoramaFile: {
        filename: 'capela.jpg',
        mimeType: 'image/jpeg',
        bytes: new Uint8Array([1, 2, 3]),
      },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.environment.id).toBe('capela-lateral');
    expect(result.value.tour.environments).toHaveLength(2);
    expect(panoramaProcessor.uploadAndGenerateCubemap).toHaveBeenCalledOnce();
    expect(envWriter.save).toHaveBeenCalledWith(result.value.environment);
    expect(tourWriter.save).toHaveBeenCalledWith(result.value.tour);
  });

  it('CreateEnvironmentUseCase rejects duplicate environment IDs', async () => {
    const panoramaProcessor: IPanoramaProcessorPort = {
      uploadAndGenerateCubemap: vi.fn(),
    };
    const envWriter: IEnvironmentWriter = { save: vi.fn() };
    const tourWriter: ITourWriter = { save: vi.fn() };

    const useCase = new CreateEnvironmentUseCase(panoramaProcessor, envWriter, tourWriter);
    const result = await useCase.execute({
      tour: BASE_TOUR,
      name: 'Sala',
      id: 'sala',
      panoramaFile: {
        filename: 'sala.webp',
        mimeType: 'image/webp',
        bytes: new Uint8Array([1]),
      },
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBeInstanceOf(DuplicateEnvironmentError);
    expect(panoramaProcessor.uploadAndGenerateCubemap).not.toHaveBeenCalled();
  });

  it('SaveEnvironmentUseCase validates and saves environment without touching tour when name is unchanged', async () => {
    const envWriter: IEnvironmentWriter = {
      save: vi.fn().mockResolvedValue(ok(undefined)),
    };
    const tourWriter: ITourWriter = {
      save: vi.fn().mockResolvedValue(ok(undefined)),
    };
    const env = createDefaultEnvironmentConfig({ id: 'sala', name: 'Sala Principal' });

    const useCase = new SaveEnvironmentUseCase(envWriter, tourWriter);
    const result = await useCase.execute({ tour: BASE_TOUR, environment: env });

    expect(result.ok).toBe(true);
    expect(envWriter.save).toHaveBeenCalledWith(env);
    expect(tourWriter.save).not.toHaveBeenCalled();
  });

  it('SwitchEnvironmentUseCase loads target environment or returns EnvironmentNotFoundError', async () => {
    const salaEnv: EnvironmentConfig = createDefaultEnvironmentConfig({
      id: 'sala',
      name: 'Sala Principal',
    });
    const reader: IEnvironmentReader = {
      loadByPath: vi.fn().mockResolvedValue(ok(salaEnv)),
    };

    const useCase = new SwitchEnvironmentUseCase(reader);
    const found = await useCase.execute(BASE_TOUR, 'sala');
    expect(found.ok).toBe(true);
    expect(reader.loadByPath).toHaveBeenCalledWith('/environments/sala/environment.json');

    const missing = await useCase.execute(BASE_TOUR, 'inexistente');
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toBeInstanceOf(EnvironmentNotFoundError);
    }
  });

  it('ReplacePanoramaUseCase regenerates cubemap and saves updated environment.json', async () => {
    const env = createDefaultEnvironmentConfig({ id: 'sala', name: 'Sala Principal' });
    const panoramaProcessor: IPanoramaProcessorPort = {
      uploadAndGenerateCubemap: vi.fn().mockResolvedValue(
        ok({
          panorama: {
            type: 'cubemap',
            path: '/environments/sala/cubemap',
            format: 'webp',
            sphereRadius: 500,
          },
          generatedFiles: ['px.webp', 'nx.webp', 'py.webp', 'ny.webp', 'pz.webp', 'nz.webp'],
        }),
      ),
    };
    const envWriter: IEnvironmentWriter = {
      save: vi.fn().mockResolvedValue(ok(undefined)),
    };

    const useCase = new ReplacePanoramaUseCase(panoramaProcessor, envWriter);
    const result = await useCase.execute({
      environment: env,
      filename: 'nova-sala.png',
      mimeType: 'image/png',
      bytes: new Uint8Array([9, 8, 7]),
    });

    expect(result.ok).toBe(true);
    expect(panoramaProcessor.uploadAndGenerateCubemap).toHaveBeenCalledOnce();
    expect(envWriter.save).toHaveBeenCalledOnce();
  });
});
