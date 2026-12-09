import type { TourConfig } from '@domain/entities/TourGraph';
import type { DomainError } from '@domain/errors/DomainError';
import type { Result } from '@shared/types/Result';

export interface ITourRepository {
  load(): Promise<Result<TourConfig, DomainError>>;
}

/**
 * Write contract for tour.json used exclusively by Studio (ISP).
 */
export interface ITourWriter {
  save(tour: TourConfig): Promise<Result<void, DomainError>>;
}
