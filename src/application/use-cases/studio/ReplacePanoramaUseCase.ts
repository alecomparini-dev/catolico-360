import type { IPanoramaProcessorPort } from '@application/ports/IPanoramaProcessorPort';
import type { EnvironmentConfig } from '@domain/entities/Environment';
import { InvalidEnvironmentError, type DomainError } from '@domain/errors/DomainError';
import type { IEnvironmentWriter } from '@domain/repositories/IEnvironmentRepository';
import { err, ok, type Result } from '@shared/types/Result';

export interface ReplacePanoramaInput {
  readonly environment: EnvironmentConfig;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

export class ReplacePanoramaUseCase {
  constructor(
    private readonly panoramaProcessor: IPanoramaProcessorPort,
    private readonly environmentWriter: IEnvironmentWriter,
  ) {}

  async execute(
    input: ReplacePanoramaInput,
  ): Promise<Result<EnvironmentConfig, DomainError>> {
    if (input.bytes.byteLength === 0) {
      return err(new InvalidEnvironmentError('Selecione uma imagem equiretangular 360° válida.'));
    }

    const panoramaResult = await this.panoramaProcessor.uploadAndGenerateCubemap({
      environmentId: input.environment.id,
      filename: input.filename,
      mimeType: input.mimeType,
      bytes: input.bytes,
    });

    if (!panoramaResult.ok) {
      return panoramaResult;
    }

    const updatedEnvironment: EnvironmentConfig = {
      ...input.environment,
      panorama: panoramaResult.value.panorama,
    };

    const saveResult = await this.environmentWriter.save(updatedEnvironment);
    if (!saveResult.ok) {
      return saveResult;
    }

    return ok(updatedEnvironment);
  }
}
