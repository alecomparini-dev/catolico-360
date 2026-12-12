import { ResolveAppSessionConfigUseCase } from '@application/use-cases/app/ResolveAppSessionConfigUseCase';
import { LoadInitialEnvironmentUseCase } from '@application/use-cases/navigation/LoadInitialEnvironmentUseCase';
import { CreateEnvironmentUseCase } from '@application/use-cases/studio/CreateEnvironmentUseCase';
import { ReplacePanoramaUseCase } from '@application/use-cases/studio/ReplacePanoramaUseCase';
import { SaveEnvironmentUseCase } from '@application/use-cases/studio/SaveEnvironmentUseCase';
import { SetInitialCameraViewUseCase } from '@application/use-cases/studio/SetInitialCameraViewUseCase';
import { SwitchEnvironmentUseCase } from '@application/use-cases/studio/SwitchEnvironmentUseCase';
import { AdvanceVotiveCandlesTimeUseCase } from '@application/use-cases/velario/AdvanceVotiveCandlesTimeUseCase';
import { LightVotiveCandleUseCase } from '@application/use-cases/velario/LightVotiveCandleUseCase';
import { ResetVotiveStandUseCase } from '@application/use-cases/velario/ResetVotiveStandUseCase';
import { SetVotiveSimulationSpeedUseCase } from '@application/use-cases/velario/SetVotiveSimulationSpeedUseCase';
import type { EnvironmentConfig } from '@domain/entities/Environment';
import type { TourConfig } from '@domain/entities/TourGraph';
import type { IEnvironmentWriter } from '@domain/repositories/IEnvironmentRepository';
import type { ITourWriter } from '@domain/repositories/ITourRepository';
import { buildEnvironmentConfigPath } from '@domain/services/EnvironmentFactory';
import {
  buildStudioEnvironmentPath,
  resolveRequestedEnvironmentId,
} from '@domain/services/EnvironmentRouteResolver';
import type { AppModeType } from '@domain/value-objects/AppMode';
import { CachedEnvironmentRepository } from '@infrastructure/repositories/CachedEnvironmentRepository';
import { CachedTourRepository } from '@infrastructure/repositories/CachedTourRepository';
import { HttpEnvironmentRepository } from '@infrastructure/repositories/HttpEnvironmentRepository';
import { HttpPanoramaProcessor } from '@infrastructure/repositories/HttpPanoramaProcessor';
import { HttpStudioEnvironmentWriter } from '@infrastructure/repositories/HttpStudioEnvironmentWriter';
import {
  DEFAULT_TOUR_CONFIG_PATH,
  HttpTourRepository,
} from '@infrastructure/repositories/HttpTourRepository';
import { HttpTourWriter } from '@infrastructure/repositories/HttpTourWriter';
import { LocalStorageVotiveStandRepository } from '@infrastructure/repositories/LocalStorageVotiveStandRepository';
import { LegacySceneEngineAdapter } from '@infrastructure/three/legacy/LegacySceneEngineAdapter';
import { StudioEnvironmentController } from '@presentation/controllers/StudioEnvironmentController';
import { StudioWorkspaceController } from '@presentation/controllers/StudioWorkspaceController';
import { VelarioInteractionController } from '@presentation/controllers/VelarioInteractionController';
import { AppShellView } from '@presentation/views/AppShellView';
import { StudioEnvironmentView } from '@presentation/views/StudioEnvironmentView';
import { StudioLightingPanelView } from '@presentation/views/StudioLightingPanelView';
import { StudioObjectsPanelView } from '@presentation/views/StudioObjectsPanelView';
import { StudioWorkspaceView } from '@presentation/views/StudioWorkspaceView';
import { VelarioInteractionView } from '@presentation/views/VelarioInteractionView';

export async function bootstrapApp(explicitMode?: AppModeType): Promise<void> {
  const resolveSessionConfig = new ResolveAppSessionConfigUseCase();
  const sessionConfig = resolveSessionConfig.execute({
    explicitMode,
    pathname: window.location.pathname,
  });

  const appShellView = new AppShellView(document);
  appShellView.applySessionConfig(sessionConfig);

  const fetchCacheMode: RequestCache = sessionConfig.isStudio ? 'no-store' : 'default';
  const tourRepository = new CachedTourRepository(
    new HttpTourRepository(DEFAULT_TOUR_CONFIG_PATH, fetch.bind(globalThis), fetchCacheMode),
  );
  const environmentRepository = new CachedEnvironmentRepository(
    new HttpEnvironmentRepository(fetch.bind(globalThis), fetchCacheMode),
  );
  const loadInitialEnvironment = new LoadInitialEnvironmentUseCase(
    tourRepository,
    environmentRepository,
  );

  const requestedEnvId = resolveRequestedEnvironmentId(
    window.location.pathname,
    window.location.search,
  );
  const environmentResult = await loadInitialEnvironment.execute(requestedEnvId);

  if (!environmentResult.ok) {
    console.error('[Católico 360] Falha ao carregar ambiente:', environmentResult.error.message);
  }

  const votiveStandRepository = new LocalStorageVotiveStandRepository();
  const sceneRuntime = new LegacySceneEngineAdapter(votiveStandRepository);
  sceneRuntime.start(
    sessionConfig,
    environmentResult.ok ? environmentResult.value : undefined,
  );

  const velarioInteractionView = new VelarioInteractionView(document);
  const velarioInteractionController = new VelarioInteractionController({
    view: velarioInteractionView,
    sceneRuntime,
    lightCandleUseCase: new LightVotiveCandleUseCase(votiveStandRepository),
    advanceTimeUseCase: new AdvanceVotiveCandlesTimeUseCase(votiveStandRepository),
    setSimulationSpeedUseCase: new SetVotiveSimulationSpeedUseCase(votiveStandRepository),
    resetStandUseCase: new ResetVotiveStandUseCase(votiveStandRepository),
  });
  velarioInteractionController.init();

  if (sessionConfig.isStudio) {
    const objectsPort = sceneRuntime.getObjectsPort();
    const interactionsPort = sceneRuntime.getInteractionsPort();
    const objectsPanelView = objectsPort || interactionsPort ? new StudioObjectsPanelView(document) : null;
    if (objectsPanelView && objectsPort) {
      objectsPanelView.bind(objectsPort);
    }

    const workspaceView = new StudioWorkspaceView(document);
    const workspaceController = new StudioWorkspaceController({
      view: workspaceView,
      interactionPort: sceneRuntime,
      initialSection: 'floor',
      onSectionChange: (sectionId) => {
        velarioInteractionController.close();
        if (!objectsPanelView) return;
        if (sectionId === 'interactions' && interactionsPort) {
          objectsPanelView.bindInteractive(interactionsPort);
        } else if (sectionId === 'objects' && objectsPort) {
          objectsPanelView.bind(objectsPort);
        }
      },
    });
    workspaceController.init();

    const lightingPort = sceneRuntime.getLightingPort();
    if (lightingPort) {
      const lightingPanelView = new StudioLightingPanelView(document);
      lightingPanelView.bind(lightingPort);
    }
  }

  if (sessionConfig.isStudio && environmentResult.ok) {
    // Atendido pelo CachedTourRepository sem segundo fetch HTTP
    const tourResult = await tourRepository.load();
    if (!tourResult.ok) {
      console.error('[Católico 360] Falha ao carregar tour.json no Studio:', tourResult.error.message);
      return;
    }

    const rawEnvironmentWriter = new HttpStudioEnvironmentWriter();
    const environmentWriter: IEnvironmentWriter = {
      async save(environment: EnvironmentConfig) {
        const result = await rawEnvironmentWriter.save(environment);
        if (result.ok) {
          environmentRepository.prime(buildEnvironmentConfigPath(environment.id), environment);
        }
        return result;
      },
    };

    const rawTourWriter = new HttpTourWriter();
    const tourWriter: ITourWriter = {
      async save(tour: TourConfig) {
        const result = await rawTourWriter.save(tour);
        if (result.ok) {
          tourRepository.prime(tour);
        }
        return result;
      },
    };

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
      setInitialCameraView: new SetInitialCameraViewUseCase(environmentWriter),
      onUrlEnvironmentChange: (envId) => {
        const nextPath = buildStudioEnvironmentPath(envId);
        window.history.replaceState({}, '', nextPath);
      },
    });

    studioController.init(tourResult.value, environmentResult.value);
  }
}
