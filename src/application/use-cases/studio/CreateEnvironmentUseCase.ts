import type { IPanoramaProcessorPort } from '@application/ports/IPanoramaProcessorPort';
import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { TourConfig } from '@domain/entities/TourGraph';
import {
  DuplicateEnvironmentError,
  InvalidEnvironmentError,
  type DomainError,
} from '@domain/errors/DomainError';
import type { IEnvironmentWriter } from '@domain/repositories/IEnvironmentRepository';
import type { ITourWriter } from '@domain/repositories/ITourRepository';
import {
  buildEnvironmentConfigPath,
  createDefaultEnvironmentConfig,
  slugifyEnvironmentId,
  upsertTourEnvironment,
  validateEnvironmentId,
} from '@domain/services/EnvironmentFactory';
import { err, ok, type Result } from '@shared/types/Result';

export interface CreateEnvironmentInput {
  readonly tour: TourConfig;
  readonly name: string;
  readonly id?: string;
  readonly panoramaFile: {
    readonly filename: string;
    readonly mimeType: string;
    readonly bytes: Uint8Array;
  };
}

export interface CreateEnvironmentOutput {
  readonly tour: TourConfig;
  readonly environment: EnvironmentConfig;
}

export class CreateEnvironmentUseCase {
  constructor(
    private readonly panoramaProcessor: IPanoramaProcessorPort,
    private readonly environmentWriter: IEnvironmentWriter,
    private readonly tourWriter: ITourWriter,
  ) {}

  async execute(
    input: CreateEnvironmentInput,
  ): Promise<Result<CreateEnvironmentOutput, DomainError>> {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      return err(new InvalidEnvironmentError('Informe o nome do ambiente.'));
    }

    const rawId = input.id?.trim() ? input.id : slugifyEnvironmentId(trimmedName);
    const idResult = validateEnvironmentId(rawId);
    if (!idResult.ok) {
      return idResult;
    }

    const id = idResult.value;
    if (input.tour.environments.some((env) => env.id === id)) {
      return err(new DuplicateEnvironmentError(id));
    }

    if (input.panoramaFile.bytes.byteLength === 0) {
      return err(new InvalidEnvironmentError('Selecione uma imagem equiretangular 360° válida.'));
    }

    const panoramaResult = await this.panoramaProcessor.uploadAndGenerateCubemap({
      environmentId: id,
      filename: input.panoramaFile.filename,
      mimeType: input.panoramaFile.mimeType,
      bytes: input.panoramaFile.bytes,
    });
    if (!panoramaResult.ok) {
      return panoramaResult;
    }

    const environment = createDefaultEnvironmentConfig({
      id,
      name: trimmedName,
      panorama: panoramaResult.value.panorama,
    });

    const saveEnvResult = await this.environmentWriter.save(environment);
    if (!saveEnvResult.ok) {
      return saveEnvResult;
    }

    const updatedTour = upsertTourEnvironment(input.tour, {
      id,
      name: trimmedName,
      configPath: buildEnvironmentConfigPath(id),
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
