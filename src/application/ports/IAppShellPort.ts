import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';

export interface IAppShellPort {
  applySessionConfig(config: AppSessionConfigDTO): void;
}
