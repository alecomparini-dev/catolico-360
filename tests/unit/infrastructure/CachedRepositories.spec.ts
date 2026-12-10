import { describe, expect, it, vi } from 'vitest';
import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { TourConfig } from '@domain/entities/TourGraph';
import { InvalidEnvironmentError } from '@domain/errors/DomainError';
import type { IEnvironmentReader } from '@domain/repositories/IEnvironmentRepository';
import type { ITourRepository } from '@domain/repositories/ITourRepository';
import { createDefaultEnvironmentConfig } from '@domain/services/EnvironmentFactory';
import { CachedEnvironmentRepository } from '@infrastructure/repositories/CachedEnvironmentRepository';
import { CachedTourRepository } from '@infrastructure/repositories/CachedTourRepository';
import { err, ok } from '@shared/types/Result';

const SAMPLE_TOUR: TourConfig = {
  schemaVersion: 1,
  startEnvironmentId: 'sala',
  environments: [
    { id: 'sala', name: 'Sala', configPath: '/environments/sala/environment.json' },
  ],
  transitions: [],
};

const SAMPLE_ENV: EnvironmentConfig = createDefaultEnvironmentConfig({
  id: 'sala',
  name: 'Sala',
  panorama: {
    type: 'cubemap',
    path: '/environments/sala/cubemap',
    format: 'webp',
    sphereRadius: 500,
  },
});

describe('CachedTourRepository', () => {
  it('faz cache da resposta de load() e evita chamadas duplicadas', async () => {
    const inner: ITourRepository = {
      load: vi.fn(async () => ok(SAMPLE_TOUR)),
    };

    const cached = new CachedTourRepository(inner);
    const first = await cached.load();
    const second = await cached.load();

    expect(first.ok && first.value).toEqual(SAMPLE_TOUR);
    expect(second.ok && second.value).toEqual(SAMPLE_TOUR);
    expect(inner.load).toHaveBeenCalledTimes(1);
  });

  it('recarrega após invalidate() e não cacheia falhas', async () => {
    const loadMock = vi
      .fn<ITourRepository['load']>()
      .mockResolvedValueOnce(err(new InvalidEnvironmentError('erro temporário')))
      .mockResolvedValueOnce(ok(SAMPLE_TOUR))
      .mockResolvedValueOnce(ok(SAMPLE_TOUR));

    const cached = new CachedTourRepository({ load: loadMock });

    const failed = await cached.load();
    expect(failed.ok).toBe(false);

    const loaded = await cached.load();
    expect(loaded.ok).toBe(true);

    cached.invalidate();
    await cached.load();

    expect(loadMock).toHaveBeenCalledTimes(3);
  });
});

describe('CachedEnvironmentRepository', () => {
  it('retorna ambiente em cache ao revisitar o mesmo configPath', async () => {
    const inner: IEnvironmentReader = {
      loadByPath: vi.fn(async () => ok(SAMPLE_ENV)),
    };

    const cached = new CachedEnvironmentRepository(inner, 4);
    const first = await cached.loadByPath('/environments/sala/environment.json');
    const second = await cached.loadByPath('/environments/sala/environment.json');

    expect(first.ok && first.value.id).toBe('sala');
    expect(second.ok && second.value.id).toBe('sala');
    expect(inner.loadByPath).toHaveBeenCalledTimes(1);
  });

  it('atualiza o cache via prime() sem disparar novo fetch', async () => {
    const inner: IEnvironmentReader = {
      loadByPath: vi.fn(async () => ok(SAMPLE_ENV)),
    };

    const cached = new CachedEnvironmentRepository(inner, 4);
    const updated: EnvironmentConfig = { ...SAMPLE_ENV, name: 'Sala Atualizada' };
    cached.prime('/environments/sala/environment.json', updated);

    const result = await cached.loadByPath('/environments/sala/environment.json');
    expect(result.ok && result.value.name).toBe('Sala Atualizada');
    expect(inner.loadByPath).not.toHaveBeenCalled();
  });
});
