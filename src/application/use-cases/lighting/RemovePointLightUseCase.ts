import { removePointLight } from '@domain/services/LightingConfigService';
import type { LightingConfig } from '@domain/value-objects/LightingConfig';

export class RemovePointLightUseCase {
  execute(config: LightingConfig, id: string): LightingConfig {
    return removePointLight(config, id);
  }
}
