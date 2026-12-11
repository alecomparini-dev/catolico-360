import { applyLightingPreset } from '@domain/services/LightingConfigService';
import type { LightingConfig, LightingPresetId } from '@domain/value-objects/LightingConfig';

export class ApplyLightingPresetUseCase {
  execute(presetId: Exclude<LightingPresetId, 'custom'>): LightingConfig {
    return applyLightingPreset(presetId);
  }
}
