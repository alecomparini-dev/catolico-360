import type { TourConfig } from '@domain/entities/TourGraph';
import type { DomainError } from '@domain/errors/DomainError';
import type { Result } from '@shared/types/Result';

export interface ITourRepository {
  load(): Promise<Result<TourConfig, DomainError>>;
}
