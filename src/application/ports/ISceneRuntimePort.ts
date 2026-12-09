import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';
import type { EnvironmentConfig, PanoramaConfig } from '@domain/entities/Environment';

export interface ISceneRuntimePort {
  start(config: AppSessionConfigDTO, environment?: EnvironmentConfig): void;
}

/**
 * Extended runtime controls used exclusively in Studio mode (ISP).
 */
export interface IStudioScenePort extends ISceneRuntimePort {
  loadEnvironment(environment: EnvironmentConfig, cacheBuster?: number): void;
  reloadPanorama(panorama: PanoramaConfig, cacheBuster?: number): void;
  captureEnvironmentSnapshot(base: EnvironmentConfig): EnvironmentConfig;
}
