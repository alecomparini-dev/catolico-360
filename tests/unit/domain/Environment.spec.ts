import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  findSpawnPoint,
  validateEnvironmentConfig,
} from '@domain/entities/Environment';
import {
  findTransition,
  resolveInitialEnvironmentEntry,
  validateTourConfig,
  type TourConfig,
} from '@domain/entities/TourGraph';

describe('Environment & TourGraph domain contracts', () => {
  it('valida o arquivo real public/environments/sala/environment.json', () => {
    const filePath = path.resolve(process.cwd(), 'public/environments/sala/environment.json');
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    const result = validateEnvironmentConfig(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.id).toBe('sala');
    expect(result.value.floor.polygons).toHaveLength(1);
    expect(result.value.floor.polygons[0]).toHaveLength(28);
    expect(result.value.mirrors).toHaveLength(1);
    expect(result.value.occluders).toHaveLength(4);

    const spawn = findSpawnPoint(result.value, 'default');
    expect(spawn.ok).toBe(true);
    if (spawn.ok) {
      expect(typeof spawn.value.camera.yawDeg).toBe('number');
      expect(typeof spawn.value.camera.pitchDeg).toBe('number');
    }
  });

  it('valida o arquivo real public/environments/tour.json e resolve ambiente inicial', () => {
    const filePath = path.resolve(process.cwd(), 'public/environments/tour.json');
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));

    const tourResult = validateTourConfig(raw);
    expect(tourResult.ok).toBe(true);
    if (!tourResult.ok) return;

    const initial = resolveInitialEnvironmentEntry(tourResult.value);
    expect(initial.ok).toBe(true);
    if (initial.ok) {
      expect(initial.value.id).toBe('sala');
    }

    const missing = resolveInitialEnvironmentEntry(tourResult.value, 'inexistente');
    expect(missing.ok).toBe(false);
  });

  it('encontra transição entre cenas preservando targetSpawnId e cameraOverride', () => {
    const tour: TourConfig = {
      schemaVersion: 1,
      startEnvironmentId: 'sala',
      environments: [
        { id: 'sala', name: 'Sala', configPath: '/environments/sala/environment.json' },
        { id: 'capela', name: 'Capela', configPath: '/environments/capela/environment.json' },
      ],
      transitions: [
        {
          id: 't1',
          fromEnvironmentId: 'sala',
          triggerId: 'porta-capela',
          toEnvironmentId: 'capela',
          targetSpawnId: 'entrada-principal',
          cameraOverride: { yawDeg: 90, pitchDeg: -5, fov: 75 },
        },
      ],
    };

    const transition = findTransition(tour, 'sala', 'porta-capela');
    expect(transition).not.toBeNull();
    expect(transition?.toEnvironmentId).toBe('capela');
    expect(transition?.targetSpawnId).toBe('entrada-principal');
    expect(transition?.cameraOverride?.yawDeg).toBe(90);
  });
});
