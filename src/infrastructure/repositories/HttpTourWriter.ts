import type { TourConfig } from '@domain/entities/TourGraph';
import { InvalidEnvironmentError, type DomainError } from '@domain/errors/DomainError';
import type { ITourWriter } from '@domain/repositories/ITourRepository';
import { err, ok, type Result } from '@shared/types/Result';

export class HttpTourWriter implements ITourWriter {
  constructor(
    private readonly apiPath: string = '/api/studio/tour',
    private readonly fetcher: typeof fetch = fetch.bind(globalThis),
  ) {}

  async save(tour: TourConfig): Promise<Result<void, DomainError>> {
    try {
      const response = await this.fetcher(this.apiPath, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tour),
      });

      if (!response.ok) {
        let details = `HTTP ${response.status}`;
        try {
          const data = (await response.json()) as { error?: unknown };
          if (typeof data.error === 'string' && data.error.trim()) {
            details = data.error;
          }
        } catch {
          // ignore
        }
        return err(new InvalidEnvironmentError(`Falha ao salvar tour.json: ${details}`));
      }

      return ok(undefined);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return err(new InvalidEnvironmentError(`Erro de rede ao salvar tour.json: ${message}`));
    }
  }
}
