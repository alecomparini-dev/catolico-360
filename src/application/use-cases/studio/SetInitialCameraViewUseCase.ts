import {
  DEFAULT_SPAWN_ID,
  validateEnvironmentConfig,
  type EnvironmentConfig,
} from '@domain/entities/Environment';
import { InvalidEnvironmentError, type DomainError } from '@domain/errors/DomainError';
import type { IEnvironmentWriter } from '@domain/repositories/IEnvironmentRepository';
import {
  applyInitialCameraOrientation,
  isValidCameraOrientation,
} from '@domain/services/CameraOrientationService';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';
import { err, ok, type Result } from '@shared/types/Result';

export interface SetInitialCameraViewInput {
  readonly environment: EnvironmentConfig;
  readonly orientation: SpawnCameraOrientation;
  readonly spawnId?: string;
}

export class SetInitialCameraViewUseCase {
  constructor(private readonly environmentWriter: IEnvironmentWriter) {}

  async execute(
    input: SetInitialCameraViewInput,
  ): Promise<Result<EnvironmentConfig, DomainError>> {
    if (!isValidCameraOrientation(input.orientation)) {
      return err(
        new InvalidEnvironmentError(
          'Orientação inicial de câmera inválida (yawDeg, pitchDeg ou fov).',
        ),
      );
    }

    const updated = applyInitialCameraOrientation(
      input.environment,
      input.orientation,
      input.spawnId ?? DEFAULT_SPAWN_ID,
    );

    const validated = validateEnvironmentConfig(updated);
    if (!validated.ok) {
      return validated;
    }

    const saveResult = await this.environmentWriter.save(validated.value);
    if (!saveResult.ok) {
      return saveResult;
    }

    return ok(validated.value);
  }
}
