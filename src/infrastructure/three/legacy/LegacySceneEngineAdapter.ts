import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';
import type { IStudioInteractiveObjectsPort } from '@application/dtos/StudioInteractiveObjectsDTO';
import type { IStudioLightingPort } from '@application/dtos/StudioLightingDTO';
import type { IStudioObjectsPort } from '@application/dtos/StudioObjectsDTO';
import type { IStudioScenePort } from '@application/ports/ISceneRuntimePort';
import type { EnvironmentConfig, PanoramaConfig } from '@domain/entities/Environment';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';
import type { StudioInteractionMode } from '@domain/value-objects/StudioWorkspace';
import { startLegacyScene, type LegacySceneHandle } from './legacySceneEngine.js';

export class LegacySceneEngineAdapter implements IStudioScenePort {
  private handle: LegacySceneHandle | null = null;

  start(config: AppSessionConfigDTO, environment?: EnvironmentConfig): void {
    this.handle = startLegacyScene({
      visualization: config.visualization,
      environment,
    });
  }

  loadEnvironment(environment: EnvironmentConfig, cacheBuster?: number): void {
    this.handle?.loadEnvironment(environment, cacheBuster);
  }

  reloadPanorama(panorama: PanoramaConfig, cacheBuster?: number): void {
    this.handle?.reloadPanorama(panorama, cacheBuster);
  }

  captureEnvironmentSnapshot(base: EnvironmentConfig): EnvironmentConfig {
    if (!this.handle) {
      return base;
    }
    return this.handle.captureEnvironmentSnapshot(base);
  }

  captureCameraOrientation(): SpawnCameraOrientation {
    if (!this.handle) {
      return { yawDeg: 0, pitchDeg: 0 };
    }
    return this.handle.captureCameraOrientation();
  }

  setInteractionMode(mode: StudioInteractionMode): void {
    this.handle?.setInteractionMode(mode);
  }

  getObjectsPort(): IStudioObjectsPort | null {
    return this.handle?.getObjectsPort() ?? null;
  }

  getInteractionsPort(): IStudioInteractiveObjectsPort | null {
    return this.handle?.getInteractionsPort() ?? null;
  }

  getLightingPort(): IStudioLightingPort | null {
    return this.handle?.getLightingPort() ?? null;
  }
}
