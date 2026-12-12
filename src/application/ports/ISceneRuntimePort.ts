import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';
import type { IStudioInteractiveObjectsPort } from '@application/dtos/StudioInteractiveObjectsDTO';
import type { IStudioLightingPort } from '@application/dtos/StudioLightingDTO';
import type { IStudioObjectsPort } from '@application/dtos/StudioObjectsDTO';
import type { IVotiveStandRuntimePort } from '@application/dtos/VotiveStandDTO';
import type { EnvironmentConfig, PanoramaConfig } from '@domain/entities/Environment';
import type {
  InteractiveObjectArrivalEvent,
  InteractiveObjectLeaveEvent,
} from '@domain/entities/InteractiveObject';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';
import type { StudioInteractionMode } from '@domain/value-objects/StudioWorkspace';

export interface ISceneRuntimePort {
  start(config: AppSessionConfigDTO, environment?: EnvironmentConfig): void;
  getVotiveStandPort?(): IVotiveStandRuntimePort | null;
  onInteractionArrive?(listener: (event: InteractiveObjectArrivalEvent) => void): () => void;
  onInteractionLeave?(listener: (event: InteractiveObjectLeaveEvent) => void): () => void;
}

/**
 * Focused port for switching Studio canvas interaction modes (ISP).
 */
export interface IStudioInteractionPort {
  setInteractionMode(mode: StudioInteractionMode): void;
}

/**
 * Extended runtime controls used exclusively in Studio mode (ISP).
 */
export interface IStudioScenePort extends ISceneRuntimePort, IStudioInteractionPort {
  loadEnvironment(environment: EnvironmentConfig, cacheBuster?: number): void;
  reloadPanorama(panorama: PanoramaConfig, cacheBuster?: number): void;
  captureEnvironmentSnapshot(base: EnvironmentConfig): EnvironmentConfig;
  captureCameraOrientation(): SpawnCameraOrientation;
  getObjectsPort?(): IStudioObjectsPort | null;
  getInteractionsPort?(): IStudioInteractiveObjectsPort | null;
  getLightingPort?(): IStudioLightingPort | null;
}
