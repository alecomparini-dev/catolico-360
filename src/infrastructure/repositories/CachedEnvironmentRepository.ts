import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { DomainError } from '@domain/errors/DomainError';
import type { IEnvironmentReader } from '@domain/repositories/IEnvironmentRepository';
import { ok, type Result } from '@shared/types/Result';
import { LruCache } from '@shared/utils/LruCache';

const DEFAULT_MAX_CACHED_ENVIRONMENTS = 16;

/**
 * Decorator de cache LRU em memória para IEnvironmentReader.
 * Permite alternar rapidamente entre ambientes já visitados sem novo fetch HTTP nem revalidação.
 */
export class CachedEnvironmentRepository implements IEnvironmentReader {
  private readonly cache: LruCache<string, EnvironmentConfig>;
  private readonly inflight = new Map<string, Promise<Result<EnvironmentConfig, DomainError>>>();

  constructor(
    private readonly inner: IEnvironmentReader,
    maxEntries: number = DEFAULT_MAX_CACHED_ENVIRONMENTS,
  ) {
    this.cache = new LruCache<string, EnvironmentConfig>({ maxEntries });
  }

  async loadByPath(
    configPath: string,
  ): Promise<Result<EnvironmentConfig, DomainError>> {
    const cached = this.cache.get(configPath);
    if (cached) {
      return ok(cached);
    }

    const pending = this.inflight.get(configPath);
    if (pending) {
      return pending;
    }

    const request = this.inner.loadByPath(configPath).then((result) => {
      if (result.ok) {
        this.cache.set(configPath, result.value);
      }
      this.inflight.delete(configPath);
      return result;
    });

    this.inflight.set(configPath, request);
    return request;
  }

  prime(configPath: string, environment: EnvironmentConfig): void {
    this.cache.set(configPath, environment);
  }

  invalidate(configPath: string): void {
    this.cache.delete(configPath);
  }

  clear(): void {
    this.cache.clear();
  }
}
