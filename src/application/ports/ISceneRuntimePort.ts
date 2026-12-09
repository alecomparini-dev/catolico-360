import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';
import type { EnvironmentConfig } from '@domain/entities/Environment';

export interface ISceneRuntimePort {
  start(config: AppSessionConfigDTO, environment?: EnvironmentConfig): void;
}
