import {
  updateDirectionalLight,
  type DirectionalLightPatch,
} from '@domain/services/LightingConfigService';
import type { LightingConfig } from '@domain/value-objects/LightingConfig';

export class UpdateDirectionalLightUseCase {
  execute(config: LightingConfig, patch: DirectionalLightPatch): LightingConfig {
    return updateDirectionalLight(config, patch);
  }
}
