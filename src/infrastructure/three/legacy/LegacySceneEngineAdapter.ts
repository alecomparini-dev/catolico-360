import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';
import type { IStudioInteractiveObjectsPort } from '@application/dtos/StudioInteractiveObjectsDTO';
import type { IStudioLightingPort } from '@application/dtos/StudioLightingDTO';
import type { IStudioObjectsPort } from '@application/dtos/StudioObjectsDTO';
import type { IVotiveStandRuntimePort } from '@application/dtos/VotiveStandDTO';
import type { IStudioScenePort } from '@application/ports/ISceneRuntimePort';
import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import type { EnvironmentConfig, PanoramaConfig } from '@domain/entities/Environment';
import type {
  InteractiveObjectArrivalEvent,
  InteractiveObjectLeaveEvent,
} from '@domain/entities/InteractiveObject';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';
import type { StudioInteractionMode } from '@domain/value-objects/StudioWorkspace';
import { startLegacyScene, type LegacySceneHandle } from './legacySceneEngine.js';

export class LegacySceneEngineAdapter implements IStudioScenePort {
  private handle: LegacySceneHandle | null = null;
  private readonly arrivalListeners = new Set<(event: InteractiveObjectArrivalEvent) => void>();
  private readonly leaveListeners = new Set<(event: InteractiveObjectLeaveEvent) => void>();

  constructor(private readonly votiveStandRepository?: IVotiveStandRepositoryPort) {}

  start(config: AppSessionConfigDTO, environment?: EnvironmentConfig): void {
    this.handle = startLegacyScene({
      visualization: config.visualization,
      environment,
      votiveStandRepository: this.votiveStandRepository,
      onInteractionArrive: (event) => {
        for (const listener of this.arrivalListeners) {
          listener(event);
        }
      },
      onInteractionLeave: (event) => {
        for (const listener of this.leaveListeners) {
          listener(event);
        }
      },
    });
  }

  onInteractionArrive(listener: (event: InteractiveObjectArrivalEvent) => void): () => void {
    this.arrivalListeners.add(listener);
    return () => {
      this.arrivalListeners.delete(listener);
    };
  }

  onInteractionLeave(listener: (event: InteractiveObjectLeaveEvent) => void): () => void {
    this.leaveListeners.add(listener);
    return () => {
      this.leaveListeners.delete(listener);
    };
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

  getVotiveStandPort(): IVotiveStandRuntimePort | null {
    return this.handle?.getVotiveStandPort() ?? null;
  }
}
