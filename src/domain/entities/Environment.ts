import type { FloorConfig } from '@domain/entities/FloorPolygon';
import type { InteractiveObjectConfig } from '@domain/entities/InteractiveObject';
import type { MirrorConfig } from '@domain/entities/Mirror';
import type { OccluderBlockConfig } from '@domain/entities/OccluderBlock';
import { InvalidEnvironmentError, SpawnPointNotFoundError } from '@domain/errors/DomainError';
import type { AvatarCalibration } from '@domain/value-objects/AvatarCalibration';
import type { CameraConfig } from '@domain/value-objects/CameraConfig';
import type { LightingConfig } from '@domain/value-objects/LightingConfig';
import type { SpawnPoint } from '@domain/value-objects/SpawnPoint';
import { err, ok, type Result } from '@shared/types/Result';

export const ENVIRONMENT_SCHEMA_VERSION = 1;
export const DEFAULT_SPAWN_ID = 'default';

export interface CubemapPanoramaConfig {
  readonly type: 'cubemap';
  readonly path: string;
  readonly format: 'webp' | 'jpg' | 'png';
  readonly sphereRadius: number;
}

export type PanoramaConfig = CubemapPanoramaConfig;

/**
 * Self-contained declarative configuration for a 360° environment.
 * Stored as `public/environments/<id>/environment.json`.
 */
export interface EnvironmentConfig {
  readonly schemaVersion: number;
  readonly id: string;
  readonly name: string;
  readonly panorama: PanoramaConfig;
  readonly camera: CameraConfig;
  readonly lighting: LightingConfig;
  readonly floor: FloorConfig;
  readonly mirrors: readonly MirrorConfig[];
  readonly occluders: readonly OccluderBlockConfig[];
  readonly interactions?: readonly InteractiveObjectConfig[];
  readonly showInteractionHighlights?: boolean;
  readonly avatarCalibration: AvatarCalibration;
  readonly spawnPoints: readonly SpawnPoint[];
}

export function findSpawnPoint(
  env: EnvironmentConfig,
  spawnId: string = DEFAULT_SPAWN_ID,
): Result<SpawnPoint, SpawnPointNotFoundError> {
  const exact = env.spawnPoints.find((s) => s.id === spawnId);
  if (exact) return ok(exact);

  if (spawnId !== DEFAULT_SPAWN_ID) {
    const fallback = env.spawnPoints.find((s) => s.id === DEFAULT_SPAWN_ID);
    if (fallback) return ok(fallback);
  }

  return err(new SpawnPointNotFoundError(env.id, spawnId));
}

export function validateEnvironmentConfig(
  raw: unknown,
): Result<EnvironmentConfig, InvalidEnvironmentError> {
  if (typeof raw !== 'object' || raw === null) {
    return err(new InvalidEnvironmentError('Configuração do ambiente deve ser um objeto JSON.'));
  }

  const candidate = raw as Partial<EnvironmentConfig>;

  if (typeof candidate.id !== 'string' || candidate.id.trim().length === 0) {
    return err(new InvalidEnvironmentError('Campo obrigatório "id" ausente ou vazio.'));
  }

  if (typeof candidate.name !== 'string' || candidate.name.trim().length === 0) {
    return err(new InvalidEnvironmentError('Campo obrigatório "name" ausente ou vazio.'));
  }

  if (
    !candidate.panorama ||
    candidate.panorama.type !== 'cubemap' ||
    typeof candidate.panorama.path !== 'string'
  ) {
    return err(new InvalidEnvironmentError('Configuração de panorama cubemap inválida.'));
  }

  if (!candidate.floor || typeof candidate.floor.y !== 'number' || !Array.isArray(candidate.floor.polygons)) {
    return err(new InvalidEnvironmentError('Configuração de chão (floor) inválida.'));
  }

  if (!Array.isArray(candidate.mirrors)) {
    return err(new InvalidEnvironmentError('Campo "mirrors" deve ser uma lista.'));
  }

  if (!Array.isArray(candidate.occluders)) {
    return err(new InvalidEnvironmentError('Campo "occluders" deve ser uma lista.'));
  }

  if (candidate.interactions !== undefined && !Array.isArray(candidate.interactions)) {
    return err(new InvalidEnvironmentError('Campo "interactions" deve ser uma lista.'));
  }

  if (
    candidate.showInteractionHighlights !== undefined &&
    typeof candidate.showInteractionHighlights !== 'boolean'
  ) {
    return err(new InvalidEnvironmentError('Campo "showInteractionHighlights" deve ser booleano.'));
  }

  if (!Array.isArray(candidate.spawnPoints) || candidate.spawnPoints.length === 0) {
    return err(new InvalidEnvironmentError('Ambiente deve possuir ao menos um spawnPoint.'));
  }

  return ok(candidate as EnvironmentConfig);
}
