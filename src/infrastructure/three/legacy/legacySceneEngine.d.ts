import type { EnvironmentConfig, PanoramaConfig } from '@domain/entities/Environment';
import type { VisualizationPolicy } from '@domain/value-objects/AppMode';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';

export interface LegacySceneOptions {
  readonly visualization?: Partial<VisualizationPolicy>;
  readonly environment?: EnvironmentConfig;
}

export interface LegacySceneHandle {
  loadEnvironment(environment: EnvironmentConfig, cacheBuster?: number): void;
  reloadPanorama(panorama: PanoramaConfig, cacheBuster?: number): void;
  captureEnvironmentSnapshot(base: EnvironmentConfig): EnvironmentConfig;
  captureCameraOrientation(): SpawnCameraOrientation;
}

export function startLegacyScene(options?: LegacySceneOptions): LegacySceneHandle;
