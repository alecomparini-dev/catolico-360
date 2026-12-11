import {
  updatePointLight,
  type PointLightPatch,
} from '@domain/services/LightingConfigService';
import type { LightingConfig } from '@domain/value-objects/LightingConfig';

export class UpdatePointLightUseCase {
  execute(config: LightingConfig, id: string, patch: PointLightPatch): LightingConfig {
    return updatePointLight(config, id, patch);
  }
}
