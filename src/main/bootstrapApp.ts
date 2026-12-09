import { ResolveAppSessionConfigUseCase } from '@application/use-cases/app/ResolveAppSessionConfigUseCase';
import { LoadInitialEnvironmentUseCase } from '@application/use-cases/navigation/LoadInitialEnvironmentUseCase';
import { CreateEnvironmentUseCase } from '@application/use-cases/studio/CreateEnvironmentUseCase';
import { ReplacePanoramaUseCase } from '@application/use-cases/studio/ReplacePanoramaUseCase';
import { SaveEnvironmentUseCase } from '@application/use-cases/studio/SaveEnvironmentUseCase';
import { SwitchEnvironmentUseCase } from '@application/use-cases/studio/SwitchEnvironmentUseCase';
import type { AppModeType } from '@domain/value-objects/AppMode';
import { HttpEnvironmentRepository } from '@infrastructure/repositories/HttpEnvironmentRepository';
import { HttpPanoramaProcessor } from '@infrastructure/repositories/HttpPanoramaProcessor';
import { HttpStudioEnvironmentWriter } from '@infrastructure/repositories/HttpStudioEnvironmentWriter';
import { HttpTourRepository } from '@infrastructure/repositories/HttpTourRepository';
import { HttpTourWriter } from '@infrastructure/repositories/HttpTourWriter';
import { LegacySceneEngineAdapter } from '@infrastructure/three/legacy/LegacySceneEngineAdapter';
import { StudioEnvironmentController } from '@presentation/controllers/StudioEnvironmentController';
import { AppShellView } from '@presentation/views/AppShellView';
import { StudioEnvironmentView } from '@presentation/views/StudioEnvironmentView';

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

  if (sessionConfig.isStudio && environmentResult.ok) {
    const tourResult = await tourRepository.load();
    if (!tourResult.ok) {
      console.error('[Católico 360] Falha ao carregar tour.json no Studio:', tourResult.error.message);
      return;
    }

    const environmentWriter = new HttpStudioEnvironmentWriter();
    const tourWriter = new HttpTourWriter();
    const panoramaProcessor = new HttpPanoramaProcessor();

    const studioView = new StudioEnvironmentView(document);
    const studioController = new StudioEnvironmentController({
      view: studioView,
      sceneRuntime,
      switchEnvironment: new SwitchEnvironmentUseCase(environmentRepository),
      createEnvironment: new CreateEnvironmentUseCase(
        panoramaProcessor,
        environmentWriter,
        tourWriter,
      ),
      saveEnvironment: new SaveEnvironmentUseCase(environmentWriter, tourWriter),
      replacePanorama: new ReplacePanoramaUseCase(panoramaProcessor, environmentWriter),
      onUrlEnvironmentChange: (envId) => {
        const url = new URL(window.location.href);
        url.searchParams.set('env', envId);
        window.history.replaceState({}, '', url.toString());
      },
    });

    studioController.init(tourResult.value, environmentResult.value);
  }
}
