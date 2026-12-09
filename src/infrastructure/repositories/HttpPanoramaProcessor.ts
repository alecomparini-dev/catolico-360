import type {
  IPanoramaProcessorPort,
  PanoramaUploadInput,
  PanoramaUploadResult,
} from '@application/ports/IPanoramaProcessorPort';
import { PanoramaProcessingError, type DomainError } from '@domain/errors/DomainError';
import { err, ok, type Result } from '@shared/types/Result';

export class HttpPanoramaProcessor implements IPanoramaProcessorPort {
  constructor(
    private readonly baseApiPath: string = '/api/studio/environments',
    private readonly fetcher: typeof fetch = fetch.bind(globalThis),
  ) {}

  async uploadAndGenerateCubemap(
    input: PanoramaUploadInput,
  ): Promise<Result<PanoramaUploadResult, DomainError>> {
    try {
      const bodyBuffer = input.bytes.buffer.slice(
        input.bytes.byteOffset,
        input.bytes.byteOffset + input.bytes.byteLength,
      ) as ArrayBuffer;

      const response = await this.fetcher(
        `${this.baseApiPath}/${encodeURIComponent(input.environmentId)}/panorama`,
        {
          method: 'POST',
          headers: {
            'Content-Type': input.mimeType || 'application/octet-stream',
            'X-Filename': encodeURIComponent(input.filename),
          },
          body: bodyBuffer,
        },
      );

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
        return err(
          new PanoramaProcessingError(`Falha ao gerar cubemap: ${details}`),
        );
      }

      const payload = (await response.json()) as PanoramaUploadResult;
      return ok(payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return err(
        new PanoramaProcessingError(
          `Erro de rede ao enviar imagem 360°: ${message}`,
        ),
      );
    }
  }
}
