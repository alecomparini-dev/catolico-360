import {
  DEFAULT_SPAWN_ID,
  ENVIRONMENT_SCHEMA_VERSION,
  type CubemapPanoramaConfig,
  type EnvironmentConfig,
} from '@domain/entities/Environment';
import type { TourConfig, TourEnvironmentEntry } from '@domain/entities/TourGraph';
import { InvalidEnvironmentError } from '@domain/errors/DomainError';
import { err, ok, type Result } from '@shared/types/Result';
import { slugify } from '@shared/utils/slugify';

const VALID_ENV_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface CreateDefaultEnvironmentParams {
  readonly id: string;
  readonly name: string;
  readonly panorama?: CubemapPanoramaConfig;
}

/**
 * Converts a human-readable environment name into a URL/filesystem-safe slug.
 */
export function slugifyEnvironmentId(raw: string): string {
  return slugify(raw);
}

export function validateEnvironmentId(
  id: string,
): Result<string, InvalidEnvironmentError> {
  const normalized = id.trim().toLowerCase();
  if (!normalized || !VALID_ENV_ID_REGEX.test(normalized)) {
    return err(
      new InvalidEnvironmentError(
        'ID do ambiente inválido. Use apenas letras minúsculas, números e hífens (ex: capela-lateral).',
      ),
    );
  }
  return ok(normalized);
}

export function buildEnvironmentConfigPath(id: string): string {
  return `/environments/${id}/environment.json`;
}

export function createDefaultEnvironmentConfig(
  params: CreateDefaultEnvironmentParams,
): EnvironmentConfig {
  const panorama: CubemapPanoramaConfig = params.panorama ?? {
    type: 'cubemap',
    path: `/environments/${params.id}/cubemap`,
    format: 'webp',
    sphereRadius: 500,
  };

  return {
    schemaVersion: ENVIRONMENT_SCHEMA_VERSION,
    id: params.id,
    name: params.name.trim(),
    panorama,
    camera: {
      defaultFov: 80,
      minFov: 20,
      maxFov: 90,
      minPolarAngleDeg: 45,
      initialPosition: { x: 1, y: 0.6, z: -1.2 },
      initialTarget: { x: 0, y: 0, z: 0 },
    },
    lighting: {
      hemisphere: {
        skyColor: '#ffffff',
        groundColor: '#8d6e53',
        intensity: 1.5,
      },
      directional: {
        color: '#ffffff',
        intensity: 1.6,
        position: { x: 200, y: 500, z: 250 },
        shadowOpacity: 0.4,
      },
    },
    floor: {
      y: -150,
      polygons: [],
    },
    mirrors: [],
    occluders: [],
    interactions: [],
    showInteractionHighlights: true,
    avatarCalibration: {
      height: 175,
      perspectiveCompPct: 15,
      walkSpeed: 130,
      cameraFollowHeightPct: 75,
    },
    spawnPoints: [
      {
        id: DEFAULT_SPAWN_ID,
        label: 'Ponto Inicial',
        avatar: {
          position: { x: 0, y: -150, z: 80 },
          yawDeg: 0,
        },
        camera: {
          yawDeg: 0,
          pitchDeg: -10,
          fov: 80,
        },
      },
    ],
  };
}

export function upsertTourEnvironment(
  tour: TourConfig,
  entry: TourEnvironmentEntry,
): TourConfig {
  const exists = tour.environments.some((item) => item.id === entry.id);
  const environments = exists
    ? tour.environments.map((item) => (item.id === entry.id ? entry : item))
    : [...tour.environments, entry];

  return {
    ...tour,
    environments,
  };
}
