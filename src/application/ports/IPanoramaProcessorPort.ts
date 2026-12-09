import type { CubemapPanoramaConfig } from '@domain/entities/Environment';
import type { DomainError } from '@domain/errors/DomainError';
import type { Result } from '@shared/types/Result';

export interface PanoramaUploadInput {
  readonly environmentId: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

export interface PanoramaUploadResult {
  readonly panorama: CubemapPanoramaConfig;
  readonly generatedFiles: readonly string[];
}

/**
 * Port responsible for storing an equirectangular image and generating its 6 cubemap faces.
 */
export interface IPanoramaProcessorPort {
  uploadAndGenerateCubemap(
    input: PanoramaUploadInput,
  ): Promise<Result<PanoramaUploadResult, DomainError>>;
}
