import { updateHemisphereLight } from '@domain/services/LightingConfigService';
import type { HemisphereLightConfig, LightingConfig } from '@domain/value-objects/LightingConfig';

export class UpdateHemisphereLightUseCase {
  execute(config: LightingConfig, patch: Partial<HemisphereLightConfig>): LightingConfig {
    return updateHemisphereLight(config, patch);
  }
}
