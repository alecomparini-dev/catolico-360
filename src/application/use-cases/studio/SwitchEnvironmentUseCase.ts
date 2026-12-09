import type { EnvironmentConfig } from '@domain/entities/Environment';
import { resolveInitialEnvironmentEntry, type TourConfig } from '@domain/entities/TourGraph';
import type { DomainError } from '@domain/errors/DomainError';
import type { IEnvironmentReader } from '@domain/repositories/IEnvironmentRepository';
import type { Result } from '@shared/types/Result';

export class SwitchEnvironmentUseCase {
  constructor(private readonly environmentReader: IEnvironmentReader) {}

  async execute(
    tour: TourConfig,
    environmentId: string,
  ): Promise<Result<EnvironmentConfig, DomainError>> {
    const entryResult = resolveInitialEnvironmentEntry(tour, environmentId);
    if (!entryResult.ok) {
      return entryResult;
    }

    return this.environmentReader.loadByPath(entryResult.value.configPath);
  }
}
