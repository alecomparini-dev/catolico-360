import type { EnvironmentConfig } from '@domain/entities/Environment';
import { resolveInitialEnvironmentEntry } from '@domain/entities/TourGraph';
import type { DomainError } from '@domain/errors/DomainError';
import type { IEnvironmentReader } from '@domain/repositories/IEnvironmentRepository';
import type { ITourRepository } from '@domain/repositories/ITourRepository';
import type { Result } from '@shared/types/Result';

export class LoadInitialEnvironmentUseCase {
  constructor(
    private readonly tourRepository: ITourRepository,
    private readonly environmentReader: IEnvironmentReader,
  ) {}

  async execute(
    requestedEnvironmentId?: string | null,
  ): Promise<Result<EnvironmentConfig, DomainError>> {
    const tourResult = await this.tourRepository.load();
    if (!tourResult.ok) {
      return tourResult;
    }

    const entryResult = resolveInitialEnvironmentEntry(
      tourResult.value,
      requestedEnvironmentId,
    );
    if (!entryResult.ok) {
      return entryResult;
    }

    return this.environmentReader.loadByPath(entryResult.value.configPath);
  }
}
