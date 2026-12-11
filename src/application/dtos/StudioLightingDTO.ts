import type {
  DirectionalLightPatch,
  DirectionalSphericalCoords,
  PointLightPatch,
} from '@domain/services/LightingConfigService';
import type {
  HemisphereLightConfig,
  LightingConfig,
  LightingPresetId,
  PointLightTemplateKind,
} from '@domain/value-objects/LightingConfig';

export interface StudioLightingSnapshot {
  readonly config: LightingConfig;
  readonly directionalSpherical: DirectionalSphericalCoords;
  readonly selectedPointLightId: string | null;
  readonly showHelpers: boolean;
}

/**
 * Focused port for real-time Studio lighting controls (ISP).
 */
export interface IStudioLightingPort {
  getStateSnapshot(): StudioLightingSnapshot;
  subscribe(listener: (snapshot: StudioLightingSnapshot) => void): () => void;
  applyPreset(presetId: Exclude<LightingPresetId, 'custom'>): void;
  updateHemisphere(patch: Partial<HemisphereLightConfig>): void;
  updateDirectional(patch: DirectionalLightPatch): void;
  addPointLight(kind?: PointLightTemplateKind): void;
  selectPointLight(id: string | null): void;
  updatePointLight(id: string, patch: PointLightPatch): void;
  removePointLight(id: string): void;
  setShowHelpers(visible: boolean): void;
  resetToDefault(): void;
}
