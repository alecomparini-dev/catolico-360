import type { EnvironmentConfig, PanoramaConfig } from '@domain/entities/Environment';
import type { VisualizationPolicy } from '@domain/value-objects/AppMode';

export interface LegacySceneOptions {
  readonly visualization?: Partial<VisualizationPolicy>;
  readonly environment?: EnvironmentConfig;
}

export interface LegacySceneHandle {
  loadEnvironment(environment: EnvironmentConfig, cacheBuster?: number): void;
  reloadPanorama(panorama: PanoramaConfig, cacheBuster?: number): void;
  captureEnvironmentSnapshot(base: EnvironmentConfig): EnvironmentConfig;
}

export function startLegacyScene(options?: LegacySceneOptions): LegacySceneHandle;
