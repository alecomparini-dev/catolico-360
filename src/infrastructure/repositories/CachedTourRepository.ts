import type { TourConfig } from '@domain/entities/TourGraph';
import type { DomainError } from '@domain/errors/DomainError';
import type { ITourRepository } from '@domain/repositories/ITourRepository';
import { ok, type Result } from '@shared/types/Result';

/**
 * Decorator de cache em memória para ITourRepository.
 * Evita múltiplos fetches de tour.json durante o boot e trocas de ambiente.
 */
export class CachedTourRepository implements ITourRepository {
  private cachedTour: TourConfig | null = null;
  private inflight: Promise<Result<TourConfig, DomainError>> | null = null;

  constructor(private readonly inner: ITourRepository) {}

  async load(): Promise<Result<TourConfig, DomainError>> {
    if (this.cachedTour) {
      return ok(this.cachedTour);
    }

    if (this.inflight) {
      return this.inflight;
    }

    this.inflight = this.inner.load().then((result) => {
      if (result.ok) {
        this.cachedTour = result.value;
      }
      this.inflight = null;
      return result;
    });

    return this.inflight;
  }

  prime(tour: TourConfig): void {
    this.cachedTour = tour;
  }

  invalidate(): void {
    this.cachedTour = null;
  }
}
