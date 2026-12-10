import { validateTourConfig, type TourConfig } from '@domain/entities/TourGraph';
import { InvalidEnvironmentError, type DomainError } from '@domain/errors/DomainError';
import type { ITourRepository } from '@domain/repositories/ITourRepository';
import { err, type Result } from '@shared/types/Result';

export const DEFAULT_TOUR_CONFIG_PATH = '/environments/tour.json';

export class HttpTourRepository implements ITourRepository {
  constructor(
    private readonly tourConfigPath: string = DEFAULT_TOUR_CONFIG_PATH,
    private readonly fetcher: typeof fetch = fetch.bind(globalThis),
    private readonly cacheMode: RequestCache = 'default',
  ) {}

  async load(): Promise<Result<TourConfig, DomainError>> {
    try {
      const response = await this.fetcher(this.tourConfigPath, { cache: this.cacheMode });
      if (!response.ok) {
        return err(
          new InvalidEnvironmentError(
            `Falha ao carregar "${this.tourConfigPath}" (HTTP ${response.status}).`,
          ),
        );
      }

      const raw: unknown = await response.json();
      return validateTourConfig(raw);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return err(
        new InvalidEnvironmentError(
          `Erro de rede ao carregar "${this.tourConfigPath}": ${message}`,
        ),
      );
    }
  }
}
