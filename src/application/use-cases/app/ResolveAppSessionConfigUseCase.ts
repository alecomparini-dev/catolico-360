import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';
import { AppMode, type AppModeType } from '@domain/value-objects/AppMode';

export interface ResolveAppSessionConfigInput {
  readonly explicitMode?: AppModeType;
  readonly pathname?: string;
}

export class ResolveAppSessionConfigUseCase {
  execute(input: ResolveAppSessionConfigInput): AppSessionConfigDTO {
    const appMode = input.explicitMode
      ? AppMode.fromType(input.explicitMode)
      : AppMode.fromPathname(input.pathname ?? '/');

    return {
      mode: appMode.type,
      isStudio: appMode.isStudio,
      isViewer: appMode.isViewer,
      visualization: appMode.visualizationPolicy,
    };
  }
}
