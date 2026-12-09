import {
  validateEnvironmentConfig,
  type EnvironmentConfig,
} from '@domain/entities/Environment';
import type { TourConfig } from '@domain/entities/TourGraph';
import type { DomainError } from '@domain/errors/DomainError';
import type { IEnvironmentWriter } from '@domain/repositories/IEnvironmentRepository';
import type { ITourWriter } from '@domain/repositories/ITourRepository';
import {
  buildEnvironmentConfigPath,
  upsertTourEnvironment,
} from '@domain/services/EnvironmentFactory';
import { ok, type Result } from '@shared/types/Result';

export interface SaveEnvironmentInput {
  readonly tour: TourConfig;
  readonly environment: EnvironmentConfig;
}

export interface SaveEnvironmentOutput {
  readonly tour: TourConfig;
  readonly environment: EnvironmentConfig;
}

export class SaveEnvironmentUseCase {
  constructor(
    private readonly environmentWriter: IEnvironmentWriter,
    private readonly tourWriter: ITourWriter,
  ) {}

  async execute(
    input: SaveEnvironmentInput,
  ): Promise<Result<SaveEnvironmentOutput, DomainError>> {
    const validated = validateEnvironmentConfig(input.environment);
    if (!validated.ok) {
      return validated;
    }

    const environment = validated.value;
    const saveEnvResult = await this.environmentWriter.save(environment);
    if (!saveEnvResult.ok) {
      return saveEnvResult;
    }

    const existingEntry = input.tour.environments.find((e) => e.id === environment.id);
    const expectedPath = existingEntry?.configPath ?? buildEnvironmentConfigPath(environment.id);
    const needsTourUpdate = !existingEntry || existingEntry.name !== environment.name;

    if (!needsTourUpdate) {
      return ok({ tour: input.tour, environment });
    }

    const updatedTour = upsertTourEnvironment(input.tour, {
      id: environment.id,
      name: environment.name,
      configPath: expectedPath,
    });

    const saveTourResult = await this.tourWriter.save(updatedTour);
    if (!saveTourResult.ok) {
      return saveTourResult;
    }

    return ok({
      tour: updatedTour,
      environment,
    });
  }
}
