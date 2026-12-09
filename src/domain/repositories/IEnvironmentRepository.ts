import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { DomainError } from '@domain/errors/DomainError';
import type { Result } from '@shared/types/Result';

/**
 * Read-only contract used by both App and Studio (ISP).
 */
export interface IEnvironmentReader {
  loadByPath(configPath: string): Promise<Result<EnvironmentConfig, DomainError>>;
}

/**
 * Write contract used exclusively by Studio (ISP).
 */
export interface IEnvironmentWriter {
  save(environment: EnvironmentConfig): Promise<Result<void, DomainError>>;
}
