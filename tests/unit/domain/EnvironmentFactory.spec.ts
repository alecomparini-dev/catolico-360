import { validateEnvironmentConfig } from '@domain/entities/Environment';
import type { TourConfig } from '@domain/entities/TourGraph';
import {
  buildEnvironmentConfigPath,
  createDefaultEnvironmentConfig,
  slugifyEnvironmentId,
  upsertTourEnvironment,
  validateEnvironmentId,
} from '@domain/services/EnvironmentFactory';
import { describe, expect, it } from 'vitest';

describe('EnvironmentFactory', () => {
  it('slugifies names with accents and spaces', () => {
    expect(slugifyEnvironmentId('Capela São José — Ala Sul!')).toBe('capela-sao-jose-ala-sul');
    expect(slugifyEnvironmentId('  Sala Principal  ')).toBe('sala-principal');
  });

  it('validates environment IDs strictly against path traversal and invalid chars', () => {
    expect(validateEnvironmentId('capela-lateral').ok).toBe(true);
    expect(validateEnvironmentId('../etc').ok).toBe(false);
    expect(validateEnvironmentId('Capela Lateral').ok).toBe(false);
    expect(validateEnvironmentId('').ok).toBe(false);
  });

  it('creates a valid default EnvironmentConfig', () => {
    const env = createDefaultEnvironmentConfig({
      id: 'capela-lateral',
      name: 'Capela Lateral',
    });

    const validated = validateEnvironmentConfig(env);
    expect(validated.ok).toBe(true);
    expect(env.panorama.path).toBe('/environments/capela-lateral/cubemap');
    expect(env.floor.polygons).toEqual([]);
    expect(env.mirrors).toEqual([]);
    expect(env.occluders).toEqual([]);
    expect(env.spawnPoints[0]?.id).toBe('default');
  });

  it('upserts environment entries in TourConfig without mutating original', () => {
    const baseTour: TourConfig = {
      schemaVersion: 1,
      startEnvironmentId: 'sala',
      environments: [
        { id: 'sala', name: 'Sala Principal', configPath: '/environments/sala/environment.json' },
      ],
      transitions: [],
    };

    const withNew = upsertTourEnvironment(baseTour, {
      id: 'capela',
      name: 'Capela',
      configPath: buildEnvironmentConfigPath('capela'),
    });

    expect(baseTour.environments).toHaveLength(1);
    expect(withNew.environments).toHaveLength(2);
    expect(withNew.environments[1]?.configPath).toBe('/environments/capela/environment.json');

    const withUpdated = upsertTourEnvironment(withNew, {
      id: 'capela',
      name: 'Capela Renomeada',
      configPath: buildEnvironmentConfigPath('capela'),
    });

    expect(withUpdated.environments).toHaveLength(2);
    expect(withUpdated.environments[1]?.name).toBe('Capela Renomeada');
  });
});
