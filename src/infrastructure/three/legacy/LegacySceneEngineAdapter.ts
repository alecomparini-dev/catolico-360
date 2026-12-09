import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';
import type { ISceneRuntimePort } from '@application/ports/ISceneRuntimePort';
import type { EnvironmentConfig } from '@domain/entities/Environment';
import { startLegacyScene } from './legacySceneEngine.js';

export class LegacySceneEngineAdapter implements ISceneRuntimePort {
  start(config: AppSessionConfigDTO, environment?: EnvironmentConfig): void {
    startLegacyScene({
      visualization: config.visualization,
      environment,
    });
  }
}
