import { EnvironmentNotFoundError, InvalidEnvironmentError } from '@domain/errors/DomainError';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';
import { err, ok, type Result } from '@shared/types/Result';

export const TOUR_SCHEMA_VERSION = 1;

export interface TourEnvironmentEntry {
  readonly id: string;
  readonly name: string;
  readonly configPath: string;
}

/**
 * Connects a local trigger/portal inside `fromEnvironmentId` to a named SpawnPoint
 * in `toEnvironmentId`, with an optional camera orientation override for immersion continuity.
 */
export interface TourTransition {
  readonly id: string;
  readonly fromEnvironmentId: string;
  readonly triggerId: string;
  readonly toEnvironmentId: string;
  readonly targetSpawnId: string;
  readonly cameraOverride?: SpawnCameraOrientation;
}

export interface TourConfig {
  readonly schemaVersion: number;
  readonly startEnvironmentId: string;
  readonly environments: readonly TourEnvironmentEntry[];
  readonly transitions: readonly TourTransition[];
}

export function resolveInitialEnvironmentEntry(
  tour: TourConfig,
  requestedId?: string | null,
): Result<TourEnvironmentEntry, EnvironmentNotFoundError> {
  const targetId = requestedId?.trim() || tour.startEnvironmentId;
  const entry = tour.environments.find((env) => env.id === targetId);
  if (!entry) {
    return err(new EnvironmentNotFoundError(targetId));
  }
  return ok(entry);
}

export function findTransition(
  tour: TourConfig,
  fromEnvironmentId: string,
  triggerId: string,
): TourTransition | null {
  return (
    tour.transitions.find(
      (t) => t.fromEnvironmentId === fromEnvironmentId && t.triggerId === triggerId,
    ) ?? null
  );
}

export function validateTourConfig(raw: unknown): Result<TourConfig, InvalidEnvironmentError> {
  if (typeof raw !== 'object' || raw === null) {
    return err(new InvalidEnvironmentError('tour.json deve ser um objeto JSON válido.'));
  }

  const candidate = raw as Partial<TourConfig>;
  if (typeof candidate.startEnvironmentId !== 'string' || !candidate.startEnvironmentId.trim()) {
    return err(new InvalidEnvironmentError('tour.json precisa de "startEnvironmentId".'));
  }

  if (!Array.isArray(candidate.environments) || candidate.environments.length === 0) {
    return err(new InvalidEnvironmentError('tour.json precisa listar ao menos um ambiente.'));
  }

  if (!Array.isArray(candidate.transitions)) {
    return err(new InvalidEnvironmentError('tour.json precisa do campo "transitions" (array).'));
  }

  return ok(candidate as TourConfig);
}
