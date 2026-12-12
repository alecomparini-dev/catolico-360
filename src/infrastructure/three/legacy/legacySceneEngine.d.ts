import type { IStudioInteractiveObjectsPort } from '@application/dtos/StudioInteractiveObjectsDTO';
import type { IStudioLightingPort } from '@application/dtos/StudioLightingDTO';
import type { IStudioObjectsPort } from '@application/dtos/StudioObjectsDTO';
import type { IVotiveStandRuntimePort } from '@application/dtos/VotiveStandDTO';
import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import type { EnvironmentConfig, PanoramaConfig } from '@domain/entities/Environment';
import type {
  InteractiveObjectArrivalEvent,
  InteractiveObjectLeaveEvent,
} from '@domain/entities/InteractiveObject';
import type { VisualizationPolicy } from '@domain/value-objects/AppMode';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';
import type { StudioInteractionMode } from '@domain/value-objects/StudioWorkspace';

export interface LegacySceneOptions {
  readonly visualization?: Partial<VisualizationPolicy>;
  readonly environment?: EnvironmentConfig;
  readonly votiveStandRepository?: IVotiveStandRepositoryPort;
  readonly onInteractionArrive?: (event: InteractiveObjectArrivalEvent) => void;
  readonly onInteractionLeave?: (event: InteractiveObjectLeaveEvent) => void;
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
  getVotiveStandPort(): IVotiveStandRuntimePort | null;
}

export function startLegacyScene(options?: LegacySceneOptions): LegacySceneHandle;
