import { SetInitialCameraViewUseCase } from '@application/use-cases/studio/SetInitialCameraViewUseCase';
import { InvalidEnvironmentError } from '@domain/errors/DomainError';
import type { IEnvironmentWriter } from '@domain/repositories/IEnvironmentRepository';
import { createDefaultEnvironmentConfig } from '@domain/services/EnvironmentFactory';
import { err, ok } from '@shared/types/Result';
import { describe, expect, it, vi } from 'vitest';

describe('SetInitialCameraViewUseCase', () => {
  it('updates both default spawnPoint camera and camera config and persists via writer', async () => {
    const env = createDefaultEnvironmentConfig({ id: 'entrada', name: 'Entrada' });
    const writer: IEnvironmentWriter = {
      save: vi.fn().mockResolvedValue(ok(undefined)),
    };

    const useCase = new SetInitialCameraViewUseCase(writer);
    const result = await useCase.execute({
      environment: env,
      orientation: { yawDeg: 45.25, pitchDeg: -8.5, fov: 76 },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const defaultSpawn = result.value.spawnPoints.find((s) => s.id === 'default');
    expect(defaultSpawn?.camera).toEqual({ yawDeg: 45.25, pitchDeg: -8.5, fov: 76 });
    expect(result.value.camera.defaultFov).toBe(76);
    expect(writer.save).toHaveBeenCalledWith(result.value);
  });

  it('rejects invalid non-finite camera orientation without calling writer', async () => {
    const env = createDefaultEnvironmentConfig({ id: 'entrada', name: 'Entrada' });
    const writer: IEnvironmentWriter = {
      save: vi.fn(),
    };

    const useCase = new SetInitialCameraViewUseCase(writer);
    const result = await useCase.execute({
      environment: env,
      orientation: { yawDeg: Number.NaN, pitchDeg: 0, fov: 80 },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(InvalidEnvironmentError);
    }
    expect(writer.save).not.toHaveBeenCalled();
  });

  it('propagates writer persistence failure', async () => {
    const env = createDefaultEnvironmentConfig({ id: 'entrada', name: 'Entrada' });
    const writer: IEnvironmentWriter = {
      save: vi.fn().mockResolvedValue(err(new InvalidEnvironmentError('Falha ao salvar'))),
    };

    const useCase = new SetInitialCameraViewUseCase(writer);
    const result = await useCase.execute({
      environment: env,
      orientation: { yawDeg: 10, pitchDeg: -5, fov: 80 },
    });

    expect(result.ok).toBe(false);
  });
});
