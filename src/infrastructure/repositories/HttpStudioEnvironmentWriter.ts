import type { EnvironmentConfig } from '@domain/entities/Environment';
import { InvalidEnvironmentError, type DomainError } from '@domain/errors/DomainError';
import type { IEnvironmentWriter } from '@domain/repositories/IEnvironmentRepository';
import { err, ok, type Result } from '@shared/types/Result';

export class HttpStudioEnvironmentWriter implements IEnvironmentWriter {
  constructor(
    private readonly baseApiPath: string = '/api/studio/environments',
    private readonly fetcher: typeof fetch = fetch.bind(globalThis),
  ) {}

  async save(environment: EnvironmentConfig): Promise<Result<void, DomainError>> {
    try {
      const response = await this.fetcher(
        `${this.baseApiPath}/${encodeURIComponent(environment.id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(environment),
        },
      );

      if (!response.ok) {
        const errorText = await extractErrorMessage(response);
        return err(
          new InvalidEnvironmentError(
            `Falha ao salvar environment.json de "${environment.id}": ${errorText}`,
          ),
        );
      }

      return ok(undefined);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return err(
        new InvalidEnvironmentError(
          `Erro de rede ao salvar ambiente "${environment.id}": ${message}`,
        ),
      );
    }
  }
}

async function extractErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === 'string' && data.error.trim()) {
      return data.error;
    }
  } catch {
    // ignore JSON parse failure
  }
  return `HTTP ${response.status}`;
}
