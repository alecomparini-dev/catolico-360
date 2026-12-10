import {
  validateEnvironmentConfig,
  type EnvironmentConfig,
} from '@domain/entities/Environment';
import { InvalidEnvironmentError, type DomainError } from '@domain/errors/DomainError';
import type { IEnvironmentReader } from '@domain/repositories/IEnvironmentRepository';
import { err, type Result } from '@shared/types/Result';

export class HttpEnvironmentRepository implements IEnvironmentReader {
  constructor(
    private readonly fetcher: typeof fetch = fetch.bind(globalThis),
    private readonly cacheMode: RequestCache = 'default',
  ) {}

  async loadByPath(
    configPath: string,
  ): Promise<Result<EnvironmentConfig, DomainError>> {
    try {
      const response = await this.fetcher(configPath, { cache: this.cacheMode });
      if (!response.ok) {
        return err(
          new InvalidEnvironmentError(
            `Falha ao carregar ambiente em "${configPath}" (HTTP ${response.status}).`,
          ),
        );
      }

      const raw: unknown = await response.json();
      return validateEnvironmentConfig(raw);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return err(
        new InvalidEnvironmentError(
          `Erro de rede ao carregar ambiente em "${configPath}": ${message}`,
        ),
      );
    }
  }
}
