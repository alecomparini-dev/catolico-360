import { addPointLight } from '@domain/services/LightingConfigService';
import type {
  LightingConfig,
  PointLightConfig,
  PointLightTemplateKind,
} from '@domain/value-objects/LightingConfig';

export class AddPointLightUseCase {
  execute(
    config: LightingConfig,
    kind: PointLightTemplateKind = 'lamp',
  ): { readonly config: LightingConfig; readonly addedLight: PointLightConfig | null } {
    return addPointLight(config, kind);
  }
}
