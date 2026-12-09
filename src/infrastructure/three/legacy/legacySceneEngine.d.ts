import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { VisualizationPolicy } from '@domain/value-objects/AppMode';

export interface LegacySceneOptions {
  readonly visualization?: Partial<VisualizationPolicy>;
  readonly environment?: EnvironmentConfig;
}

export function startLegacyScene(options?: LegacySceneOptions): void;
