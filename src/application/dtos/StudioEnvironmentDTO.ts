import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { TourConfig, TourEnvironmentEntry } from '@domain/entities/TourGraph';
import { resolveInitialCameraPose } from '@domain/services/CameraOrientationService';
import type { SpawnCameraOrientation } from '@domain/value-objects/SpawnPoint';

export type StudioTourDTO = TourConfig;
export type StudioEnvironmentDTO = EnvironmentConfig;
export type StudioEnvironmentOptionDTO = Pick<TourEnvironmentEntry, 'id' | 'name'>;
export type StudioCameraOrientationDTO = SpawnCameraOrientation;

export function extractInitialCameraOrientation(
  environment: StudioEnvironmentDTO,
): StudioCameraOrientationDTO {
  return resolveInitialCameraPose(environment).orientation;
}
