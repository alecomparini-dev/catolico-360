import {
  extractInitialCameraOrientation,
  type StudioEnvironmentDTO,
  type StudioTourDTO,
} from '@application/dtos/StudioEnvironmentDTO';
import type { IStudioScenePort } from '@application/ports/ISceneRuntimePort';
import type { CreateEnvironmentUseCase } from '@application/use-cases/studio/CreateEnvironmentUseCase';
import type { ReplacePanoramaUseCase } from '@application/use-cases/studio/ReplacePanoramaUseCase';
import type { SaveEnvironmentUseCase } from '@application/use-cases/studio/SaveEnvironmentUseCase';
import type { SetInitialCameraViewUseCase } from '@application/use-cases/studio/SetInitialCameraViewUseCase';
import type { SwitchEnvironmentUseCase } from '@application/use-cases/studio/SwitchEnvironmentUseCase';
import type {
  CreateEnvironmentFormPayload,
  StudioEnvironmentView,
} from '@presentation/views/StudioEnvironmentView';

export interface StudioEnvironmentControllerDeps {
  readonly view: StudioEnvironmentView;
  readonly sceneRuntime: IStudioScenePort;
  readonly switchEnvironment: SwitchEnvironmentUseCase;
  readonly createEnvironment: CreateEnvironmentUseCase;
  readonly saveEnvironment: SaveEnvironmentUseCase;
  readonly replacePanorama: ReplacePanoramaUseCase;
  readonly setInitialCameraView: SetInitialCameraViewUseCase;
  readonly onUrlEnvironmentChange?: (environmentId: string) => void;
}

export class StudioEnvironmentController {
  private tour: StudioTourDTO | null = null;
  private currentEnvironment: StudioEnvironmentDTO | null = null;

  constructor(private readonly deps: StudioEnvironmentControllerDeps) {}

  init(tour: StudioTourDTO, initialEnvironment: StudioEnvironmentDTO): void {
    this.tour = tour;
    this.currentEnvironment = initialEnvironment;

    this.deps.view.renderEnvironmentOptions(tour.environments, initialEnvironment.id);
    this.deps.view.renderInitialCameraInfo(
      extractInitialCameraOrientation(initialEnvironment),
    );
    this.deps.view.setStatus(`Ambiente ativo: ${initialEnvironment.name}`, 'idle');

    this.deps.view.bind({
      onSelectEnvironment: (id) => void this.handleSelectEnvironment(id),
      onSaveEnvironment: () => void this.handleSaveEnvironment(),
      onCreateEnvironment: (payload) => void this.handleCreateEnvironment(payload),
      onReplacePanorama: (file) => void this.handleReplacePanorama(file),
      onSetInitialCamera: () => void this.handleSetInitialCamera(),
    });
  }

  private async handleSelectEnvironment(environmentId: string): Promise<void> {
    if (!this.tour || this.currentEnvironment?.id === environmentId) return;

    this.deps.view.setBusy(true);
    this.deps.view.setStatus(`Carregando ambiente "${environmentId}"...`, 'loading');

    const result = await this.deps.switchEnvironment.execute(this.tour, environmentId);
    this.deps.view.setBusy(false);

    if (!result.ok) {
      this.deps.view.setStatus(result.error.message, 'error');
      if (this.currentEnvironment) {
        this.deps.view.renderEnvironmentOptions(
          this.tour.environments,
          this.currentEnvironment.id,
        );
      }
      return;
    }

    this.currentEnvironment = result.value;
    this.deps.sceneRuntime.loadEnvironment(result.value, Date.now());
    this.deps.view.renderEnvironmentOptions(this.tour.environments, result.value.id);
    this.deps.view.renderInitialCameraInfo(extractInitialCameraOrientation(result.value));
    this.deps.view.setStatus(`Ambiente "${result.value.name}" carregado.`, 'success');
    this.deps.onUrlEnvironmentChange?.(result.value.id);
  }

  private async handleSaveEnvironment(): Promise<void> {
    if (!this.tour || !this.currentEnvironment) return;

    this.deps.view.setBusy(true);
    this.deps.view.setStatus('Salvando environment.json...', 'loading');

    const snapshot = this.deps.sceneRuntime.captureEnvironmentSnapshot(
      this.currentEnvironment,
    );

    const result = await this.deps.saveEnvironment.execute({
      tour: this.tour,
      environment: snapshot,
    });
    this.deps.view.setBusy(false);

    if (!result.ok) {
      this.deps.view.setStatus(result.error.message, 'error');
      return;
    }

    this.tour = result.value.tour;
    this.currentEnvironment = result.value.environment;
    this.deps.view.renderEnvironmentOptions(
      this.tour.environments,
      this.currentEnvironment.id,
    );
    this.deps.view.setStatus(
      `Salvo em public/environments/${this.currentEnvironment.id}/environment.json`,
      'success',
    );
  }

  private async handleCreateEnvironment(
    payload: CreateEnvironmentFormPayload,
  ): Promise<void> {
    if (!this.tour) return;

    this.deps.view.setBusy(true);
    this.deps.view.setModalFeedback(
      'Enviando equiretangular e gerando 6 faces do cubemap via Python...',
      false,
    );

    const bytes = new Uint8Array(await payload.file.arrayBuffer());
    const result = await this.deps.createEnvironment.execute({
      tour: this.tour,
      name: payload.name,
      id: payload.id,
      panoramaFile: {
        filename: payload.file.name,
        mimeType: payload.file.type,
        bytes,
      },
    });

    this.deps.view.setBusy(false);

    if (!result.ok) {
      this.deps.view.setModalFeedback(result.error.message, true);
      return;
    }

    this.tour = result.value.tour;
    this.currentEnvironment = result.value.environment;
    this.deps.sceneRuntime.loadEnvironment(this.currentEnvironment, Date.now());
    this.deps.view.renderEnvironmentOptions(
      this.tour.environments,
      this.currentEnvironment.id,
    );
    this.deps.view.renderInitialCameraInfo(
      extractInitialCameraOrientation(this.currentEnvironment),
    );
    this.deps.view.closeCreateModal();
    this.deps.view.setStatus(
      `Ambiente "${this.currentEnvironment.name}" criado e cubemap gerado!`,
      'success',
    );
    this.deps.onUrlEnvironmentChange?.(this.currentEnvironment.id);
  }

  private async handleReplacePanorama(file: File): Promise<void> {
    if (!this.currentEnvironment) return;

    this.deps.view.setBusy(true);
    this.deps.view.setStatus(
      'Substituindo imagem 360° e regenerando cubemap via Python...',
      'loading',
    );

    const snapshot = this.deps.sceneRuntime.captureEnvironmentSnapshot(
      this.currentEnvironment,
    );
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await this.deps.replacePanorama.execute({
      environment: snapshot,
      filename: file.name,
      mimeType: file.type,
      bytes,
    });

    this.deps.view.setBusy(false);

    if (!result.ok) {
      this.deps.view.setStatus(result.error.message, 'error');
      return;
    }

    this.currentEnvironment = result.value;
    this.deps.sceneRuntime.reloadPanorama(result.value.panorama, Date.now());
    this.deps.view.setStatus(
      `Cubemap de "${result.value.name}" atualizado com sucesso!`,
      'success',
    );
  }

  private async handleSetInitialCamera(): Promise<void> {
    if (!this.currentEnvironment) return;

    this.deps.view.setBusy(true);
    this.deps.view.setStatus('Salvando câmera inicial...', 'loading');

    const snapshot = this.deps.sceneRuntime.captureEnvironmentSnapshot(
      this.currentEnvironment,
    );
    const orientation = this.deps.sceneRuntime.captureCameraOrientation();
    const result = await this.deps.setInitialCameraView.execute({
      environment: snapshot,
      orientation,
    });

    this.deps.view.setBusy(false);

    if (!result.ok) {
      this.deps.view.setStatus(result.error.message, 'error');
      return;
    }

    this.currentEnvironment = result.value;
    const savedOrientation = extractInitialCameraOrientation(result.value);
    this.deps.view.renderInitialCameraInfo(savedOrientation);
    this.deps.view.setStatus(
      `Câmera inicial salva (Yaw ${savedOrientation.yawDeg}°, Pitch ${savedOrientation.pitchDeg}°, FOV ${savedOrientation.fov ?? ''}°).`,
      'success',
    );
  }
}
