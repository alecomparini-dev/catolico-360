import type { IStudioInteractiveObjectsPort } from '@application/dtos/StudioInteractiveObjectsDTO';
import type { IStudioLightingPort } from '@application/dtos/StudioLightingDTO';
import type { IStudioObjectsPort } from '@application/dtos/StudioObjectsDTO';
import type { EnvironmentConfig, PanoramaConfig } from '@domain/entities/Environment';
import type { VisualizationPolicy } from '@domain/value-objects/AppMode';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';
import type { StudioInteractionMode } from '@domain/value-objects/StudioWorkspace';

export interface LegacySceneOptions {
  readonly visualization?: Partial<VisualizationPolicy>;
  readonly environment?: EnvironmentConfig;
}

export interface LegacySceneHandle {
  loadEnvironment(environment: EnvironmentConfig, cacheBuster?: number): void;
  reloadPanorama(panorama: PanoramaConfig, cacheBuster?: number): void;
  captureEnvironmentSnapshot(base: EnvironmentConfig): EnvironmentConfig;
  captureCameraOrientation(): SpawnCameraOrientation;
  setInteractionMode(mode: StudioInteractionMode): void;
  getObjectsPort(): IStudioObjectsPort | null;
  getInteractionsPort(): IStudioInteractiveObjectsPort | null;
  getLightingPort(): IStudioLightingPort | null;
}

export function startLegacyScene(options?: LegacySceneOptions): LegacySceneHandle;
