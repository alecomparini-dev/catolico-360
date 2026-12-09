import type { AppModeType, VisualizationPolicy } from '@domain/value-objects/AppMode';

export interface AppSessionConfigDTO {
  readonly mode: AppModeType;
  readonly isStudio: boolean;
  readonly isViewer: boolean;
  readonly visualization: VisualizationPolicy;
}
