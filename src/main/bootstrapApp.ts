import { ResolveAppSessionConfigUseCase } from '@application/use-cases/app/ResolveAppSessionConfigUseCase';
import { LoadInitialEnvironmentUseCase } from '@application/use-cases/navigation/LoadInitialEnvironmentUseCase';
import type { AppModeType } from '@domain/value-objects/AppMode';
import { HttpEnvironmentRepository } from '@infrastructure/repositories/HttpEnvironmentRepository';
import { HttpTourRepository } from '@infrastructure/repositories/HttpTourRepository';
import { LegacySceneEngineAdapter } from '@infrastructure/three/legacy/LegacySceneEngineAdapter';
import { AppShellView } from '@presentation/views/AppShellView';

export async function bootstrapApp(explicitMode?: AppModeType): Promise<void> {
  const resolveSessionConfig = new ResolveAppSessionConfigUseCase();
  const sessionConfig = resolveSessionConfig.execute({
    explicitMode,
    pathname: window.location.pathname,
  });

  const appShellView = new AppShellView(document);
  appShellView.applySessionConfig(sessionConfig);

  const tourRepository = new HttpTourRepository();
  const environmentRepository = new HttpEnvironmentRepository();
  const loadInitialEnvironment = new LoadInitialEnvironmentUseCase(
    tourRepository,
    environmentRepository,
  );

  const requestedEnvId = new URLSearchParams(window.location.search).get('env');
  const environmentResult = await loadInitialEnvironment.execute(requestedEnvId);

  if (!environmentResult.ok) {
    console.error('[Católico 360] Falha ao carregar ambiente:', environmentResult.error.message);
  }

  const sceneRuntime = new LegacySceneEngineAdapter();
  sceneRuntime.start(
    sessionConfig,
    environmentResult.ok ? environmentResult.value : undefined,
  );
}
